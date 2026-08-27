/* TECH-PVX-1.10 — role → housing → progressive identity checkpoint → secure POST */
(function (root) {
  'use strict';
  var api = root.TechPVXContract;
  if (!api || !root.document) return;

  var MILESTONES = new Set([
    'landing_viewed', 'role_selected', 'housing_selected', 'early_capture_presented',
    'early_lead_confirmed', 'early_capture_skipped', 'coveragefit_started'
  ]);
  var state = { busy: false, role: '', housing: '', journey: null };

  function track(name, result) {
    if (!MILESTONES.has(name)) return;
    var attribution = api.readAttribution(root.location.href);
    var detail = {
      event: 'tech_pvx_' + name,
      milestone: name,
      build: api.BUILD,
      campaign_id: attribution.campaign_id || '',
      campaign_variant: attribution.campaign_variant || '',
      utm_content: attribution.utm_content || '',
      professional_role: state.role || '',
      housing_context: state.housing || '',
      result: result || 'recorded'
    };
    root.dataLayer = root.dataLayer || [];
    root.dataLayer.push(detail);
    try { root.dispatchEvent(new CustomEvent('408farmers:tech-pvx-milestone', { detail: detail })); } catch (_) {}
  }

  function trackOnce(name) {
    var key = 'tech_pvx_1_10_event:' + name;
    try { if (root.sessionStorage.getItem(key)) return; root.sessionStorage.setItem(key, '1'); } catch (_) {}
    track(name);
  }

  function storage() {
    return root.localStorage || root.sessionStorage;
  }

  function updateJourney(values) {
    state.journey = Object.assign({}, state.journey, values || {});
    api.saveJourney(storage(), state.journey);
  }

  function setPressed(selector, value) {
    document.querySelectorAll(selector).forEach(function (button) {
      var selected = button.getAttribute(selector.indexOf('tech-role') !== -1 ? 'data-tech-role' : 'data-tech-housing') === value;
      button.setAttribute('aria-pressed', selected ? 'true' : 'false');
    });
  }

  function announce(rootNode, message, error) {
    var status = rootNode.querySelector('[data-tech-status]');
    status.textContent = message || '';
    status.classList.toggle('is-error', Boolean(error));
  }

  function showHousing(rootNode, moveFocus) {
    var panel = rootNode.querySelector('[data-tech-housing-step]');
    panel.hidden = false;
    if (moveFocus) panel.querySelector('h3').focus();
  }

  function showCapture(rootNode, moveFocus) {
    var panel = rootNode.querySelector('[data-tech-capture-step]');
    panel.hidden = false;
    rootNode.querySelector('[data-tech-failure]').hidden = true;
    if (state.journey.early_capture_status === 'not_presented') {
      updateJourney({ early_capture_status: 'presented' });
      track('early_capture_presented');
    }
    if (moveFocus) panel.querySelector('[name="first_name"]').focus();
  }

  function showConfirmed(rootNode) {
    var panel = rootNode.querySelector('[data-tech-capture-step]');
    panel.hidden = false;
    panel.querySelector('form').hidden = true;
    rootNode.querySelector('[data-tech-saved]').hidden = false;
    rootNode.querySelector('[data-tech-failure]').hidden = true;
    announce(rootNode, 'Your review is connected. Continue whenever you are ready.');
  }

  function bootstrap(rootNode, captureStatus) {
    if (state.busy) return;
    state.busy = true;
    var confirmed = captureStatus === 'confirmed';
    var payload = api.bootstrapPayload({
      role: state.role,
      housing: state.housing,
      techLeadCheckpointId: state.journey.tech_lead_checkpoint_id,
      bootstrapId: state.journey.bootstrap_id,
      earlyCaptureStatus: captureStatus,
      firstName: confirmed ? state.journey.first_name : '',
      mobile: confirmed ? state.journey.mobile : '',
      consentAt: confirmed ? state.journey.consent_at : '',
      sourceUrl: root.location.href
    });
    var meta = document.querySelector('meta[name="coveragefit-pvx-bootstrap-action"]');
    var action = meta && api.validateBootstrapAction(meta.content) ? meta.content : api.BOOTSTRAP_ENDPOINT;
    var form = document.createElement('form');
    form.method = 'POST';
    form.action = action;
    form.hidden = true;
    form.acceptCharset = 'UTF-8';
    Object.keys(payload).forEach(function (key) {
      var value = api.clean(payload[key], 800);
      if (!value) return;
      var input = document.createElement('input');
      input.type = 'hidden';
      input.name = key;
      input.value = value;
      form.appendChild(input);
    });
    document.body.appendChild(form);
    track('coveragefit_started', captureStatus);
    announce(rootNode, 'Securely opening your CoverageFit Snapshot…');
    form.submit();
  }

  async function submitCapture(rootNode, form) {
    if (state.busy) return;
    var firstName = api.clean(form.elements.first_name.value, 80);
    var mobile = api.normalizePhone(form.elements.mobile.value);
    var consent = Boolean(form.elements.agency_contact_consent.checked);
    if (!firstName) {
      announce(rootNode, 'Add your first name to keep the review connected.', true);
      form.elements.first_name.focus();
      return;
    }
    if (!mobile) {
      announce(rootNode, 'Add a valid 10-digit mobile number.', true);
      form.elements.mobile.focus();
      return;
    }
    if (!consent) {
      announce(rootNode, 'Choose the contact-permission checkbox to save this fallback checkpoint.', true);
      form.elements.agency_contact_consent.focus();
      return;
    }
    state.busy = true;
    var buttons = rootNode.querySelectorAll('button');
    buttons.forEach(function (button) { button.disabled = true; });
    announce(rootNode, 'Connecting your review…');
    var now = new Date();
    var payload = api.leadPayload({
      firstName: firstName,
      mobile: mobile,
      contactConsent: true,
      role: state.role,
      housing: state.housing,
      techLeadCheckpointId: state.journey.tech_lead_checkpoint_id,
      sourceUrl: root.location.href,
      now: now
    });
    var delivery = await api.deliverLead(payload);
    state.busy = false;
    buttons.forEach(function (button) { button.disabled = false; });
    if (delivery.confirmed) {
      updateJourney({
        early_capture_status: 'confirmed',
        lead_delivery: delivery.transport,
        first_name: firstName,
        mobile: mobile,
        consent_at: payload.agency_contact_consent_timestamp,
        consent_version: api.CONSENT_VERSION
      });
      track('early_lead_confirmed', delivery.transport);
      showConfirmed(rootNode);
      bootstrap(rootNode, 'confirmed');
      return;
    }
    updateJourney({ early_capture_status: 'delivery_failed', lead_delivery: 'unconfirmed' });
    form.hidden = true;
    var failure = rootNode.querySelector('[data-tech-failure]');
    failure.hidden = false;
    failure.querySelector('[data-tech-retry]').focus();
    announce(rootNode, 'We could not confirm that your fallback lead was saved. Nothing has been marked saved.', true);
  }

  function template() {
    return '<section class="tech-pvx-entry" data-tech-pvx-entry="1.10" aria-labelledby="tech-pvx-title">' +
      '<div class="tech-pvx-card">' +
        '<p class="tech-pvx-eyebrow">CoverageFit · personally reviewed by Dylan</p>' +
        '<h2 id="tech-pvx-title">Let’s connect your tech context to a useful review.</h2>' +
        '<p class="tech-pvx-intro">Two quick selections first. Your role is context for Dylan—not a determination that you qualify for a discount.</p>' +
        '<section class="tech-pvx-step" aria-labelledby="tech-role-label">' +
          '<p class="tech-pvx-step-number">1 of 2</p><h3 id="tech-role-label">What best describes your work?</h3>' +
          '<div class="tech-pvx-roles" role="group" aria-labelledby="tech-role-label">' +
            Object.keys(api.ROLE_LABELS).map(function (role) { return '<button class="tech-pvx-role" type="button" data-tech-role="' + role + '" aria-pressed="false">' + api.ROLE_LABELS[role] + '</button>'; }).join('') +
          '</div>' +
        '</section>' +
        '<section class="tech-pvx-step" data-tech-housing-step hidden aria-labelledby="tech-housing-label">' +
          '<p class="tech-pvx-step-number">2 of 2</p><h3 id="tech-housing-label" tabindex="-1">Which review fits you today?</h3>' +
          '<div class="tech-pvx-housing" role="group" aria-labelledby="tech-housing-label">' +
            '<button class="tech-pvx-path" type="button" data-tech-housing="owner" aria-pressed="false"><strong>I own a home</strong><span>Build my personalized home Snapshot</span></button>' +
            '<button class="tech-pvx-path secondary" type="button" data-tech-housing="renter" aria-pressed="false"><strong>I rent</strong><span>Build my auto + renters Snapshot</span></button>' +
          '</div>' +
        '</section>' +
        '<section class="tech-pvx-capture" data-tech-capture-step hidden aria-labelledby="tech-capture-title">' +
          '<p class="tech-pvx-eyebrow">Optional fallback checkpoint</p>' +
          '<h3 id="tech-capture-title">Keep your review connected.</h3>' +
          '<p>If you leave later, Dylan can recover this started review. We only need the minimum useful information.</p>' +
          '<form novalidate>' +
            '<div class="tech-pvx-fields"><label><span>First name</span><input name="first_name" autocomplete="given-name" maxlength="80" required></label>' +
            '<label><span>Mobile number</span><input name="mobile" type="tel" autocomplete="tel" inputmode="tel" maxlength="40" placeholder="(408) 555-1234" required></label></div>' +
            '<label class="tech-pvx-consent"><input name="agency_contact_consent" type="checkbox" required><span>' + api.CONSENT_TEXT + '</span></label>' +
            '<div class="tech-pvx-actions"><button class="tech-pvx-primary" type="submit">Continue to my Snapshot</button><button class="tech-pvx-skip" type="button" data-tech-skip>Continue without saving</button></div>' +
          '</form>' +
          '<div class="tech-pvx-saved" data-tech-saved hidden><p><strong>Review connected.</strong> Your fallback checkpoint was confirmed.</p><button class="tech-pvx-primary" type="button" data-tech-confirmed-continue>Continue to my Snapshot</button></div>' +
          '<div class="tech-pvx-failure" data-tech-failure hidden><h4>We could not confirm the save.</h4><p>You can retry, or continue anonymously without saving this fallback lead.</p><div class="tech-pvx-actions"><button class="tech-pvx-primary" type="button" data-tech-retry>Retry save</button><button class="tech-pvx-skip" type="button" data-tech-failure-skip>Continue without saving</button></div></div>' +
        '</section>' +
        '<p class="tech-pvx-status" data-tech-status role="status" aria-live="polite" aria-atomic="true"></p>' +
        '<p class="tech-pvx-note">Professional-program availability, documentation, eligibility, discounts, coverage, and pricing require producer and carrier verification.</p>' +
      '</div></section>';
  }

  function install() {
    if (!/^\/tech\/?$/i.test(root.location.pathname)) return null;
    var mount = document.querySelector('[data-pvx-native-mount]');
    if (!mount || mount.querySelector('[data-tech-pvx-entry]')) return null;
    var legacy = document.getElementById('leadForm');
    if (legacy) { legacy.hidden = true; legacy.inert = true; legacy.dataset.techPvxRecovery = 'true'; }
    mount.innerHTML = template();
    var rootNode = mount.querySelector('[data-tech-pvx-entry]');
    state.journey = api.journeyRecord(storage());
    state.role = api.normalizeRole(state.journey.role);
    state.housing = api.normalizeHousing(state.journey.housing);
    trackOnce('landing_viewed');

    rootNode.querySelectorAll('[data-tech-role]').forEach(function (button) {
      button.addEventListener('click', function () {
        state.role = api.normalizeRole(button.dataset.techRole);
        updateJourney({ role: state.role });
        setPressed('[data-tech-role]', state.role);
        track('role_selected');
        showHousing(rootNode, true);
      });
    });
    rootNode.querySelectorAll('[data-tech-housing]').forEach(function (button) {
      button.addEventListener('click', function () {
        state.housing = api.normalizeHousing(button.dataset.techHousing);
        updateJourney({ housing: state.housing });
        setPressed('[data-tech-housing]', state.housing);
        track('housing_selected');
        showCapture(rootNode, true);
      });
    });
    var captureForm = rootNode.querySelector('[data-tech-capture-step] form');
    captureForm.addEventListener('submit', function (event) { event.preventDefault(); submitCapture(rootNode, captureForm); });
    rootNode.querySelector('[data-tech-skip]').addEventListener('click', function () {
      updateJourney({ early_capture_status: 'skipped', first_name: undefined, mobile: undefined, consent_at: undefined });
      track('early_capture_skipped', 'voluntary');
      bootstrap(rootNode, 'skipped');
    });
    rootNode.querySelector('[data-tech-retry]').addEventListener('click', function () {
      rootNode.querySelector('[data-tech-failure]').hidden = true;
      captureForm.hidden = false;
      announce(rootNode, 'Review the two fields and try again.');
      submitCapture(rootNode, captureForm);
    });
    rootNode.querySelector('[data-tech-failure-skip]').addEventListener('click', function () {
      updateJourney({ early_capture_status: 'skipped_after_failure', first_name: undefined, mobile: undefined, consent_at: undefined });
      track('early_capture_skipped', 'after_delivery_failure');
      bootstrap(rootNode, 'skipped_after_failure');
    });
    rootNode.querySelector('[data-tech-confirmed-continue]').addEventListener('click', function () { bootstrap(rootNode, 'confirmed'); });

    if (state.role) { setPressed('[data-tech-role]', state.role); showHousing(rootNode, false); }
    if (state.role && state.housing) { setPressed('[data-tech-housing]', state.housing); showCapture(rootNode, false); }
    if (state.journey.early_capture_status === 'confirmed') showConfirmed(rootNode);

    root.addEventListener('pageshow', function (event) {
      if (!event.persisted) return;
      state.busy = false;
      state.journey = api.journeyRecord(storage());
      if (state.journey.early_capture_status === 'confirmed') showConfirmed(rootNode);
    });
    return rootNode;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once: true });
  else install();
})(window);
