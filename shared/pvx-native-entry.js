(function (root, factory) {
  'use strict';
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Farmers408PVXNativeEntry = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const VERSION = '1.1.0';
  const BUILD = '408-CF-PVX-HOOK-1.3';
  const RELEVANCE_BUILD = '408-CF-PVX-RELEVANCE-1.2';
  const CONTRACT_ID = '408farmers-native-pvx-entry-v1';
  const DEFAULT_ACTION = 'https://review.408farmers.com/api/pvx/web-bootstrap';
  const FALLBACK_ACTION = 'https://coveragefit.com/api/pvx/web-bootstrap';
  const ATTRIBUTION_KEYS = ['campaign','campaign_id','campaign_variant','campaign_zip','creative','utm_source','utm_medium','utm_campaign','utm_content','utm_term','partner_id','partner_name','realtor_id'];
  const RELEVANCE_LABELS = Object.freeze({renewal_approaching:'My renewal is approaching.',premium_increase:'My price recently changed.',buying_home:'I’m buying a home.',nonrenewal_concern:'I have a nonrenewal concern.',coverage_concern:'I have a coverage question.',service_concern:'I want a different service experience.',bundle_review:'I want to review home and auto together.',long_relationship:'I want to keep what works and check the fit.',general_exploration:'I’m simply exploring.'});
  const clean = (value, max = 160) => String(value ?? '').trim().replace(/[<>\u0000-\u001f\u007f]/g, '').slice(0, max);

  const ROUTES = Object.freeze({
    homepage: Object.freeze({ title: 'See what may be worth reviewing before your next insurance decision.', intro: 'Choose the closest reason and see your personal CoverageFit Snapshot before any contact request.', choices: [['general_exploration','I’m exploring — show me my Snapshot','primary'],['renewal_approaching','My renewal is approaching'],['premium_increase','My price recently changed'],['buying_home','I’m buying a home'],['contact_dylan','Talk with Dylan instead']] }),
    home: Object.freeze({ title: 'Renewal coming up or something changed? Start with what deserves attention.', intro: 'Keep what works. Choose the closest reason; CoverageFit will start with the first question you have not answered.', choices: [['renewal_approaching','My renewal is approaching','primary'],['premium_increase','My price recently changed'],['nonrenewal_concern','I have a nonrenewal concern'],['coverage_concern','I have a coverage question'],['service_concern','I want a different service experience'],['long_relationship','Keep what works and check the fit'],['general_exploration','I’m simply exploring'],['buying_home','I’m buying a home'],['renter','I rent'],['contact_dylan','Talk with Dylan instead']] }),
    buyer: Object.freeze({ title: 'See what deserves attention before closing.', intro: 'We’ll remember the purchase context and begin with the first question you have not already answered.', choices: [['buying_home','Show me my Buyer Snapshot','primary'],['contact_dylan','Talk with Dylan instead']] }),
    home_auto: Object.freeze({ title: 'See what may be worth coordinating across the household—your home and auto context.', intro: 'Homeowners get a personal Home + Auto Snapshot while bundle interest stays available to Dylan. Renters continue directly with Dylan.', choices: [['bundle_review','I own — show my home + auto Snapshot','primary'],['renter','I rent'],['contact_dylan','Talk with Dylan instead']] }),
    professional: Object.freeze({ title: 'See what may be worth reviewing around the home you own.', intro: 'Your profession stays context for Dylan. Eligibility and any discount require producer verification.', choices: [['review_professional_home','Yes — show my home Snapshot','primary'],['renter','I rent'],['contact_dylan','Ask Dylan about the program']] }),
    flyer: Object.freeze({ title: 'Turn this invitation into your own personal Snapshot.', intro: 'Your answers—not the flyer—determine which areas appear.', choices: [['start_snapshot','Show me my Snapshot','primary'],['contact_dylan','Talk with Dylan instead']] }),
    qr: Object.freeze({ title: 'Turn this invitation into your own personal Snapshot.', intro: 'The scan provides context only. Your answers determine the result.', choices: [['start_snapshot','Show me my Snapshot','primary'],['contact_dylan','Talk with Dylan instead']] }),
    neighbor: Object.freeze({ title: 'A neighbor invited you to start your own CoverageFit.', intro: 'The referral opens a private path. It does not assume your home or coverage is similar.', choices: [['start_snapshot','Build my Snapshot','primary'],['contact_dylan','Talk with Dylan instead']] }),
    score: Object.freeze({ title: 'Start with your personal Snapshot.', intro: 'See what may be worth reviewing before any contact request or policy-based score.', choices: [['start_snapshot','Build my CoverageFit Snapshot','primary']] })
  });

  function routeKey(pathname = '/') {
    const path = clean(pathname, 200).toLowerCase();
    if (path.startsWith('/buyer')) return 'buyer';
    if (path.startsWith('/auto-bundle')) return 'home_auto';
    if (/^\/(healthcare|teachers|tech|engineers)(?:\/|$)/.test(path)) return 'professional';
    if (path.startsWith('/score')) return 'score';
    if (path.startsWith('/home')) return 'home';
    return 'homepage';
  }

  function entryType(pathname = '/', params = new URLSearchParams()) {
    const key = routeKey(pathname);
    if (key === 'home' && /\/home\/qr\//i.test(pathname)) return 'qr';
    if (key === 'home' && /\/home\/campaign\//i.test(pathname)) return 'flyer';
    return key;
  }

  function routeCampaign(pathname = '/') {
    const match = clean(pathname, 200).match(/^\/home\/(qr|campaign)\/(\d{5})\/(rate|fit)\/?$/i);
    if (!match) return null;
    return Object.freeze({ channel: match[1].toLowerCase(), zip: match[2], variant: match[3].toLowerCase(), id: `home_${match[2]}_${match[3].toLowerCase()}` });
  }

  function professionalProgram(pathname = '/') {
    const match = clean(pathname, 160).toLowerCase().match(/^\/(healthcare|teachers|tech|engineers)(?:\/|$)/);
    return match ? ({ tech: 'technology', ...Object.fromEntries(['healthcare','teachers','engineers'].map(value => [value,value])) })[match[1]] : '';
  }

  function context(locationRef = root.location) {
    const pathname = clean(locationRef?.pathname || '/', 200) || '/';
    let params;
    try { params = new URLSearchParams(locationRef?.search || ''); } catch (_) { params = new URLSearchParams(); }
    const values = { source: '408farmers_web', route_path: pathname, entry_type: entryType(pathname, params), host_mode: '408farmers' };
    const routedCampaign = routeCampaign(pathname);
    if (routedCampaign) {
      values.campaign_id = routedCampaign.id;
      values.campaign_variant = routedCampaign.variant;
      values.campaign_zip = routedCampaign.zip;
      values.creative = routedCampaign.channel;
    }
    const program = professionalProgram(pathname);
    if (program) values.professional_program = program;
    for (const key of ATTRIBUTION_KEYS) {
      const all = params.getAll(key);
      if (all.length === 1 && clean(all[0])) values[key] = clean(all[0], key.includes('campaign') ? 180 : 120);
    }
    // Reuse only compatible customer-reported journey context. Contact details and
    // prior consent are deliberately not copied into the PVX bootstrap.
    try {
      const profile = JSON.parse(root.sessionStorage?.getItem?.('coveragefit_prospect_profile_v1') || 'null');
      if (profile && typeof profile === 'object') {
        const address = clean(profile.propertyAddress || profile.address?.formattedAddress, 240);
        if (address) values.property_address = address;
        if (clean(profile.address?.street, 120)) values.property_street = clean(profile.address.street, 120);
        if (clean(profile.address?.city, 80)) values.property_city = clean(profile.address.city, 80);
        if (clean(profile.address?.state, 2)) values.property_state = clean(profile.address.state, 2);
        if (clean(profile.address?.postalCode, 10)) values.property_zip = clean(profile.address.postalCode, 10);
        if (clean(profile.closingDate, 40)) values.closing_date = clean(profile.closingDate, 40);
        if (clean(profile.occupancy, 40)) values.occupancy = clean(profile.occupancy, 40);
        if (clean(profile.closingUrgency, 40) === 'rush') values.rush = 'true';
      }
    } catch (_) {}
    return Object.freeze(values);
  }

  function bootstrapId(storage = root.sessionStorage, cryptoApi = root.crypto, key = root.location?.pathname || '/') {
    const storageKey = `408farmers_pvx_bootstrap:${clean(key, 160)}`;
    try { const existing = clean(storage?.getItem?.(storageKey), 90); if (/^pvxb_[A-Za-z0-9_-]{16,80}$/.test(existing)) return existing; } catch (_) {}
    const bytes = new Uint8Array(18);
    cryptoApi?.getRandomValues?.(bytes);
    const encoded = Array.from(bytes).map(value => value.toString(36).padStart(2, '0')).join('').slice(0, 36);
    const value = `pvxb_${encoded || `fallback${Date.now().toString(36)}abcdef`}`;
    try { storage?.setItem?.(storageKey, value); } catch (_) {}
    return value;
  }

  function fields(selection, routeContext = context(), options = {}) {
    const choice = clean(selection, 60);
    const definition = ROUTES[routeContext.entry_type] || ROUTES[routeKey(routeContext.route_path)] || ROUTES.homepage;
    const label = definition.choices.find(item => item[0] === choice)?.[1] || RELEVANCE_LABELS[choice] || '';
    const contextual = {};
    if (choice === 'review_home_auto' || choice === 'bundle_review') contextual.bundle_context = 'home_auto';
    if (['renewal_approaching','premium_increase','buying_home','nonrenewal_concern','coverage_concern','service_concern','bundle_review','long_relationship','general_exploration'].includes(choice)) contextual.relevance_reason = choice;
    return {
      ...routeContext,
      ...contextual,
      bootstrap_id: clean(options.bootstrapId || bootstrapId(options.storage, options.cryptoApi, routeContext.route_path), 90),
      customer_selection: choice,
      customer_words: clean(label, 240)
    };
  }

  function validateAction(value) {
    try {
      const url = new URL(clean(value, 300));
      return url.protocol === 'https:' && !url.search && !url.hash && ['/api/pvx/web-bootstrap'].includes(url.pathname);
    } catch (_) { return false; }
  }

  function safeEvent(name, detail = {}) {
    const allowed = {};
    for (const key of ['build','entryType','routeKey','campaignKey','selection','result']) if (detail[key] != null) allowed[key] = clean(detail[key], 80);
    try { root.dispatchEvent?.(new CustomEvent(`408farmers:${name}`, { detail: allowed })); } catch (_) {}
    return allowed;
  }

  function submit(selection, options = {}) {
    const documentRef = options.document || root.document;
    const locationRef = options.location || root.location;
    const routeContext = options.context || context(locationRef);
    if (selection === 'renter' || selection === 'contact_dylan') {
      const target = selection === 'renter' ? '/contact/?intent=renters' : '/contact/';
      if (typeof options.navigate === 'function') options.navigate(target); else locationRef?.assign?.(target);
      return { destination: target, producerSafe: true };
    }
    const actionCandidate = clean(options.action || documentRef?.querySelector?.('meta[name="coveragefit-pvx-bootstrap-action"]')?.content || DEFAULT_ACTION, 300);
    const action = validateAction(actionCandidate) ? actionCandidate : FALLBACK_ACTION;
    const payload = fields(selection, routeContext, options);
    const form = documentRef.createElement('form');
    form.method = 'POST'; form.action = action; form.hidden = true; form.acceptCharset = 'UTF-8';
    for (const [name, value] of Object.entries(payload)) {
      if (!clean(value)) continue;
      const input = documentRef.createElement('input'); input.type = 'hidden'; input.name = name; input.value = clean(value, 800); form.appendChild(input);
    }
    documentRef.body.appendChild(form);
    safeEvent('pvx-bootstrap-submitted', { build: BUILD, entryType: routeContext.entry_type, routeKey: routeKey(routeContext.route_path), campaignKey: routeContext.campaign_id, selection, result: 'submitted' });
    form.submit();
    return { action, payload, producerSafe: false };
  }

  function render(mount, options = {}) {
    const documentRef = options.document || root.document;
    const routeContext = options.context || context(options.location || root.location);
    const key = routeKey(routeContext.route_path);
    const definition = ROUTES[routeContext.entry_type] || ROUTES[key] || ROUTES.homepage;
    const section = documentRef.createElement('section');
    section.className = 'pvx-native-entry'; section.setAttribute('aria-labelledby', 'pvxNativeEntryTitle'); section.dataset.pvxNativeComponent = BUILD; section.dataset.pvxRelevanceComponent = RELEVANCE_BUILD;
    const kicker = documentRef.createElement('span'); kicker.className = 'pvx-native-entry__kicker'; kicker.textContent = 'CoverageFit · personally reviewed by Dylan';
    const title = documentRef.createElement('h2'); title.id = 'pvxNativeEntryTitle'; title.textContent = definition.title;
    const intro = documentRef.createElement('p'); intro.textContent = definition.intro;
    const choices = documentRef.createElement('div'); choices.className = 'pvx-native-entry__choices'; choices.setAttribute('role', 'group'); choices.setAttribute('aria-label', definition.title);
    for (const [value,label,kind] of definition.choices) { const button = documentRef.createElement('button'); button.type = 'button'; button.className = `pvx-native-entry__choice${kind === 'primary' ? ' is-primary' : ''}`; button.dataset.pvxSelection = value; button.textContent = label; button.addEventListener('click', () => submit(value, { ...options, document: documentRef, context: routeContext })); choices.appendChild(button); }
    const boundary = documentRef.createElement('p'); boundary.className = 'pvx-native-entry__boundary'; boundary.textContent = 'See your personalized Snapshot before any contact request. No account required.';
    section.append(kicker, title, intro, choices, boundary); mount.replaceChildren(section);
    safeEvent('pvx-native-entry-viewed', { build: BUILD, entryType: routeContext.entry_type, routeKey: key, campaignKey: routeContext.campaign_id, result: 'rendered' });
    return { section, routeContext, definition };
  }

  function install() {
    const doc = root.document;
    if (!doc?.body?.hasAttribute('data-pvx-native-entry')) return null;
    const mount = doc.querySelector('[data-pvx-native-mount]');
    if (!mount) return null;
    const legacy = doc.getElementById('leadForm');
    let legacyRecovery = false;
    try { legacyRecovery = new URLSearchParams(root.location?.search || '').get('legacy_session') === '1'; } catch (_) {}
    if (legacyRecovery && legacy) {
      legacy.hidden = false; legacy.inert = false; mount.hidden = true; doc.body.dataset.pvxLegacyRecovery = 'true';
      return { legacyRecovery: true, legacy };
    }
    if (legacy) { legacy.hidden = true; legacy.inert = true; legacy.dataset.pvxLegacyRecovery = 'true'; }
    return render(mount);
  }

  if (root.document) root.addEventListener('DOMContentLoaded', install, { once: true });
  return Object.freeze({ VERSION, BUILD, RELEVANCE_BUILD, CONTRACT_ID, DEFAULT_ACTION, FALLBACK_ACTION, ATTRIBUTION_KEYS, ROUTES, routeKey, entryType, routeCampaign, professionalProgram, context, bootstrapId, fields, validateAction, safeEvent, submit, render, install });
});
