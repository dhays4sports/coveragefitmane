/* TECH-PVX-1.10 — Progressive Capture + Zero-Repeat contract.
 * Professional role is customer-supplied context. It never establishes
 * eligibility, underwriting approval, carrier fit, or a discount.
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.TechPVXContract = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var VERSION = '1.10.0';
  var BUILD = 'TECH-PVX-1.10';
  var DIRECT_FORMSPREE_ENDPOINT = 'https://formspree.io/f/mojgnegn';
  var LEAD_PROXY_ENDPOINT = '/api/lead';
  var BOOTSTRAP_ENDPOINT = 'https://review.408farmers.com/api/pvx/web-bootstrap';
  var CONSENT_VERSION = 'tech-pvx-early-agency-contact-v1';
  var CONSENT_TEXT = 'I agree that Dylan Haysbert and Virginia Tam Insurance Agency, Inc. may contact me personally about this review. This does not enroll me in automated text messages.';
  var JOURNEY_STORAGE_KEY = 'tech_pvx_1_10_journey';
  var JOURNEY_TTL_MS = 30 * 24 * 60 * 60 * 1000;
  var ROLE_LABELS = Object.freeze({
    software_engineering: 'Software / Engineering',
    it_cybersecurity: 'IT / Cybersecurity',
    data_analytics: 'Data / Analytics',
    product_program: 'Product / Program',
    design_ux: 'Design / UX',
    tech_operations_support: 'Tech Operations / Support',
    other_tech: 'Other Tech'
  });
  var ATTRIBUTION_KEYS = Object.freeze([
    'campaign', 'campaign_id', 'campaign_variant', 'creative',
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'
  ]);
  var CHECKPOINT_PATTERN = /^techlc_[A-Za-z0-9_-]{20,80}$/;
  var BOOTSTRAP_PATTERN = /^pvxb_[A-Za-z0-9_-]{16,80}$/;

  function clean(value, max) {
    return String(value == null ? '' : value)
      .trim()
      .replace(/[<>\u0000-\u001f\u007f]/g, '')
      .slice(0, max || 160);
  }

  function normalizeRole(value) {
    var candidate = clean(value, 80).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    return Object.prototype.hasOwnProperty.call(ROLE_LABELS, candidate) ? candidate : '';
  }

  function roleLabel(value) {
    var role = normalizeRole(value);
    return role ? ROLE_LABELS[role] : '';
  }

  function normalizeHousing(value) {
    var candidate = clean(value, 20).toLowerCase();
    return candidate === 'owner' || candidate === 'renter' ? candidate : '';
  }

  function normalizePhone(value) {
    var digits = clean(value, 40).replace(/\D/g, '');
    if (digits.length === 11 && digits.charAt(0) === '1') digits = digits.slice(1);
    return digits.length === 10 ? '+1' + digits : '';
  }

  function validFirstName(value) {
    var name = clean(value, 80);
    return name.length >= 1 && name.length <= 80;
  }

  function randomId(prefix, cryptoApi) {
    var bytes = new Uint8Array(24);
    try { (cryptoApi || root.crypto).getRandomValues(bytes); } catch (_) {
      for (var i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    var encoded = Array.prototype.map.call(bytes, function (value) {
      return value.toString(36).padStart(2, '0');
    }).join('').slice(0, 48);
    return prefix + encoded;
  }

  function freshJourney(options) {
    options = options || {};
    var now = options.now instanceof Date ? options.now : new Date(options.now || Date.now());
    return {
      schema_version: '1.0',
      build: BUILD,
      tech_lead_checkpoint_id: randomId('techlc_', options.cryptoApi),
      bootstrap_id: randomId('pvxb_', options.cryptoApi),
      role: '',
      housing: '',
      early_capture_status: 'not_presented',
      lead_delivery: '',
      created_at: now.toISOString(),
      expires_at: new Date(now.getTime() + JOURNEY_TTL_MS).toISOString()
    };
  }

  function journeyRecord(storage, options) {
    options = options || {};
    var now = options.now instanceof Date ? options.now : new Date(options.now || Date.now());
    try {
      var parsed = JSON.parse(storage && storage.getItem(JOURNEY_STORAGE_KEY) || 'null');
      if (parsed && parsed.build === BUILD && CHECKPOINT_PATTERN.test(parsed.tech_lead_checkpoint_id || '') &&
          BOOTSTRAP_PATTERN.test(parsed.bootstrap_id || '') && Date.parse(parsed.expires_at || '') > now.getTime()) {
        parsed.role = normalizeRole(parsed.role);
        parsed.housing = normalizeHousing(parsed.housing);
        return parsed;
      }
    } catch (_) {}
    var created = freshJourney(options);
    saveJourney(storage, created);
    return created;
  }

  function saveJourney(storage, record) {
    try { storage && storage.setItem(JOURNEY_STORAGE_KEY, JSON.stringify(record)); return true; } catch (_) { return false; }
  }

  function readAttribution(input) {
    var url;
    try { url = input instanceof URL ? new URL(input.href) : new URL(input || 'https://408farmers.com/tech/'); }
    catch (_) { url = new URL('https://408farmers.com/tech/'); }
    var out = {};
    ATTRIBUTION_KEYS.forEach(function (key) {
      var values = url.searchParams.getAll(key);
      if (values.length !== 1) return;
      var value = clean(values[0], key === 'campaign' || key === 'utm_campaign' ? 160 : 120);
      if (value) out[key] = value;
    });
    return out;
  }

  function professionalContext(role, housing) {
    var normalizedRole = normalizeRole(role);
    var normalizedHousing = normalizeHousing(housing);
    if (!normalizedRole || !normalizedHousing) return null;
    return {
      entry_context: 'professional',
      entry_type: 'professional',
      professional_program: 'technology',
      professional_role: normalizedRole,
      professional_role_label: ROLE_LABELS[normalizedRole],
      housing_context: normalizedHousing,
      occupancy: normalizedHousing,
      review_track: normalizedHousing === 'renter' ? 'renter_snapshot' : 'home_snapshot',
      customer_selection: 'secure_continue'
    };
  }

  function leadPayload(input) {
    input = input || {};
    var context = professionalContext(input.role, input.housing);
    var firstName = clean(input.firstName, 80);
    var mobile = normalizePhone(input.mobile);
    var checkpointId = clean(input.techLeadCheckpointId, 90);
    var submittedAt = input.now instanceof Date ? input.now.toISOString() : new Date(input.now || Date.now()).toISOString();
    if (!context || !validFirstName(firstName) || !mobile || input.contactConsent !== true || !CHECKPOINT_PATTERN.test(checkpointId)) {
      throw new TypeError('The TECH lead checkpoint is incomplete.');
    }
    var attribution = readAttribution(input.sourceUrl);
    return Object.assign({
      _subject: 'TECH CoverageFit started — ' + firstName,
      form_type: 'tech_pvx_started',
      program_build: BUILD,
      lead_checkpoint_id: checkpointId,
      tech_lead_checkpoint_id: checkpointId,
      lead_stage: 'started',
      first_name: firstName,
      mobile: mobile,
      phone: mobile,
      agency_contact_consent: 'true',
      agency_contact_consent_version: CONSENT_VERSION,
      agency_contact_consent_timestamp: submittedAt,
      agency_contact_consent_text: CONSENT_TEXT,
      sms_consent: 'false',
      call_consent: 'false',
      email_consent: 'false',
      campaign: attribution.campaign || 'TECH CoverageFit',
      landing_page: 'https://408farmers.com/tech/',
      submitted_at: submittedAt,
      submission_timestamp: submittedAt
    }, context, attribution);
  }

  function bootstrapPayload(input) {
    input = input || {};
    var context = professionalContext(input.role, input.housing);
    var checkpointId = clean(input.techLeadCheckpointId, 90);
    var bootstrapId = clean(input.bootstrapId, 90);
    if (!context || !CHECKPOINT_PATTERN.test(checkpointId) || !BOOTSTRAP_PATTERN.test(bootstrapId)) {
      throw new TypeError('The secure TECH continuation is incomplete.');
    }
    var status = ['confirmed', 'skipped', 'skipped_after_failure'].includes(input.earlyCaptureStatus)
      ? input.earlyCaptureStatus : 'skipped';
    var attribution = readAttribution(input.sourceUrl);
    var payload = Object.assign({
      source: '408farmers_tech',
      route_path: '/tech/',
      bootstrap_id: bootstrapId,
      tech_lead_checkpoint_id: checkpointId,
      lead_stage: status === 'confirmed' ? 'started' : '',
      early_capture_status: status,
      early_lead_confirmed: status === 'confirmed' ? 'true' : 'false'
    }, context, attribution);
    if (status === 'confirmed') {
      var firstName = clean(input.firstName, 80);
      var mobile = normalizePhone(input.mobile);
      var consentAt = clean(input.consentAt, 40);
      if (!validFirstName(firstName) || !mobile || !consentAt) throw new TypeError('Confirmed identity evidence is incomplete.');
      Object.assign(payload, {
        first_name: firstName,
        mobile: mobile,
        agency_contact_consent: 'true',
        agency_contact_consent_version: CONSENT_VERSION,
        agency_contact_consent_timestamp: consentAt,
        sms_consent: 'false',
        call_consent: 'false',
        email_consent: 'false'
      });
    }
    return payload;
  }

  function validateBootstrapAction(value) {
    try {
      var url = new URL(clean(value, 300));
      return url.protocol === 'https:' && url.hostname === 'review.408farmers.com' &&
        url.pathname === '/api/pvx/web-bootstrap' && !url.search && !url.hash;
    } catch (_) { return false; }
  }

  function objectToFormData(value, FormDataCtor) {
    var form = new (FormDataCtor || root.FormData)();
    Object.keys(value || {}).forEach(function (key) {
      var item = clean(value[key], key === 'agency_contact_consent_text' ? 500 : 800);
      if (item) form.append(key, item);
    });
    return form;
  }

  async function postLead(endpoint, payload, options) {
    options = options || {};
    if (endpoint !== LEAD_PROXY_ENDPOINT && endpoint !== DIRECT_FORMSPREE_ENDPOINT) throw new TypeError('Unsupported lead destination.');
    var response = await options.fetchImpl(endpoint, {
      method: 'POST',
      body: objectToFormData(payload, options.FormDataCtor),
      headers: { Accept: 'application/json' },
      credentials: endpoint === LEAD_PROXY_ENDPOINT ? 'same-origin' : 'omit'
    });
    if (!response || !response.ok) {
      var error = new Error('lead_delivery_failed');
      error.status = response ? Number(response.status) : 0;
      throw error;
    }
    return response;
  }

  async function deliverLead(payload, options) {
    options = options || {};
    var fetchImpl = options.fetchImpl || root.fetch;
    if (typeof fetchImpl !== 'function') return { confirmed: false, transport: '', attempts: ['unavailable'] };
    var common = { fetchImpl: fetchImpl, FormDataCtor: options.FormDataCtor };
    var attempts = [];
    try {
      await postLead(LEAD_PROXY_ENDPOINT, payload, common);
      return { confirmed: true, transport: 'same_origin_relay', attempts: ['same_origin_relay'] };
    } catch (proxyError) {
      attempts.push('same_origin_relay_failed');
      if (proxyError && proxyError.status === 409) return { confirmed: false, transport: '', attempts: attempts, retryable: true };
    }
    try {
      await postLead(DIRECT_FORMSPREE_ENDPOINT, payload, common);
      return { confirmed: true, transport: 'direct_formspree', attempts: attempts.concat('direct_formspree') };
    } catch (_) { attempts.push('direct_formspree_failed'); }
    return { confirmed: false, transport: '', attempts: attempts };
  }

  function canonicalPuestoUrl(variant, origin) {
    var value = clean(variant, 20).toLowerCase();
    if (!/^[abc]$/.test(value)) throw new TypeError('Variant must be a, b, or c.');
    var url = new URL('/tech/', origin || 'https://408farmers.com');
    url.searchParams.set('campaign_id', 'occupation_tech_meta_v1');
    url.searchParams.set('campaign_variant', 'puesto_' + value);
    url.searchParams.set('utm_source', 'puesto');
    url.searchParams.set('utm_medium', 'windshield_card');
    url.searchParams.set('utm_campaign', 'santa_clara_tech');
    url.searchParams.set('utm_content', 'variant_' + value);
    return url;
  }

  return Object.freeze({
    VERSION: VERSION,
    BUILD: BUILD,
    ROLE_LABELS: ROLE_LABELS,
    ATTRIBUTION_KEYS: ATTRIBUTION_KEYS,
    LEAD_PROXY_ENDPOINT: LEAD_PROXY_ENDPOINT,
    DIRECT_FORMSPREE_ENDPOINT: DIRECT_FORMSPREE_ENDPOINT,
    BOOTSTRAP_ENDPOINT: BOOTSTRAP_ENDPOINT,
    CONSENT_VERSION: CONSENT_VERSION,
    CONSENT_TEXT: CONSENT_TEXT,
    JOURNEY_STORAGE_KEY: JOURNEY_STORAGE_KEY,
    CHECKPOINT_PATTERN: CHECKPOINT_PATTERN,
    BOOTSTRAP_PATTERN: BOOTSTRAP_PATTERN,
    clean: clean,
    normalizeRole: normalizeRole,
    roleLabel: roleLabel,
    normalizeHousing: normalizeHousing,
    normalizePhone: normalizePhone,
    freshJourney: freshJourney,
    journeyRecord: journeyRecord,
    saveJourney: saveJourney,
    readAttribution: readAttribution,
    professionalContext: professionalContext,
    leadPayload: leadPayload,
    bootstrapPayload: bootstrapPayload,
    validateBootstrapAction: validateBootstrapAction,
    objectToFormData: objectToFormData,
    postLead: postLead,
    deliverLead: deliverLead,
    canonicalPuestoUrl: canonicalPuestoUrl
  });
});
