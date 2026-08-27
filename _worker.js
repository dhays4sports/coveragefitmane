/* 408-LIFE-1.7 — Cloudflare Pages Advanced Mode LIFE secure intake + producer application queue. */

const BUILD = '408-LIFE-1.7';
const SCHEMA = '408-life-application-init-v1';
const API_PATH = '/api/life/application-init';
const CONVERSION_PATH = '/api/life/conversion';
const LEAD_PROXY_PATH = '/api/lead';
const LOCAL_MERCHANT_APPLICATION_PATH = '/api/local/merchant-application';
const LOCAL_MERCHANT_BUILD = '408-LOCAL-1.5';
const LOCAL_EVENT_PATH = '/api/local/event';
const LOCAL_ATTRIBUTION_BUILD = '408-LOCAL-1.6';
const LOCAL_EVENT_SCHEMA = '408-local-event-v1';
const DEFAULT_FORMSPREE_ENDPOINT = 'https://formspree.io/f/mojgnegn';
const MAX_LEAD_BODY_BYTES = 64 * 1024;
const TECH_PVX_BUILD = 'TECH-PVX-1.10';
const TECH_LEAD_CHECKPOINT_PATTERN = /^techlc_[A-Za-z0-9_-]{20,80}$/;
const TECH_LEAD_STAGES = new Set(['started']);
const TECH_ROLES = new Set(['software_engineering','it_cybersecurity','data_analytics','product_program','design_ux','tech_operations_support','other_tech']);
const TECH_HOUSING = new Set(['owner','renter']);
const TECH_LEAD_ALLOWED_FIELDS = new Set([
  '_subject','form_type','program_build','lead_checkpoint_id','tech_lead_checkpoint_id','lead_stage',
  'first_name','mobile','phone','agency_contact_consent','agency_contact_consent_version',
  'agency_contact_consent_timestamp','agency_contact_consent_text','sms_consent','call_consent',
  'email_consent','campaign','landing_page','submitted_at','submission_timestamp','entry_context',
  'entry_type','professional_program','professional_role','professional_role_label','housing_context',
  'occupancy','review_track','customer_selection','campaign_id','campaign_variant','creative',
  'utm_source','utm_medium','utm_campaign','utm_content','utm_term'
]);
const TECH_LEAD_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS tech_lead_deliveries (
  checkpoint_id TEXT PRIMARY KEY,
  lead_stage TEXT NOT NULL,
  status TEXT NOT NULL,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tech_lead_status_updated
  ON tech_lead_deliveries(status, updated_at DESC);
`;
const SMS_TEXT_NUMBER = '+14083276377';
const SMS_TEXT_MESSAGES = Object.freeze({
  '/text/home': "HOME: Hi Dylan, I'd like help reviewing my home insurance.",
  '/text/auto': "AUTO: Hi Dylan, I'd like help reviewing my auto insurance.",
  '/text/life': "LIFE: Hi Dylan, I'd like help reviewing my life insurance options.",
  '/text/business': "BUSINESS: Hi Dylan, I'd like help reviewing insurance for my business."
});
const MAX_LOCAL_MERCHANT_BODY_BYTES = 32 * 1024;
const MAX_LOCAL_EVENT_BODY_BYTES = 6 * 1024;
const LOCAL_MERCHANT_CATEGORIES = new Set(['eat-drink','home','auto','other']);
const LOCAL_EVENT_NAMES = new Set(['local_view','merchant_view','perk_open','perk_redeem_intent','insurance_cta_click']);
const LOCAL_INSURANCE_DESTINATIONS = new Set(['insurance_root','home','auto_bundle','life','other']);
const OPS_QUEUE_PATH = '/api/life/producer/queue';
const OPS_ITEM_PATH = '/api/life/producer/item';
const OPS_STATUS_PATH = '/api/life/producer/status';
const OPS_CONVERSIONS_PATH = '/api/life/producer/conversions';
const OPS_READINESS_PATH = '/api/life/producer/readiness';
const MAX_BODY_BYTES = 16 * 1024;
const OPS_MAX_BODY_BYTES = 4 * 1024;
const QUEUE_LIMIT = 100;
const PROTECTION = new Set(['family_income','home_mortgage','children','debt_final_expenses','business','coverage_in_place','not_sure']);
const RUNWAY = new Set(['under_3_months','3_to_6_months','6_to_12_months','over_1_year','income_not_primary']);
const COVERAGE = new Set(['none','work','personal','both','not_sure']);
const GENDER = new Set(['female','male','discuss']);
const QUEUE_STATUSES = new Set(['new','initiated','emailed','follow_up','completed','archived']);
const CONVERSION_EVENTS = new Set(['landing_view','start_clicked','quick_questions_complete','application_details_started','application_start_submitted']);
const LIFE_VARIANTS = new Set(['before_anything_changes','20_minutes','this_is_the_time','financial_picture']);
const LIFE_CREATIVE_CODES = new Set(['A','B','C','D']);
const LIFE_VARIANT_CODES = Object.freeze({ before_anything_changes:'A', '20_minutes':'B', this_is_the_time:'C', financial_picture:'D' });

const LOCAL_EVENT_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS local_attribution_events (
  event_id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  event_name TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  received_at TEXT NOT NULL,
  source TEXT NOT NULL,
  partner_id TEXT NOT NULL,
  perk_id TEXT NOT NULL,
  merchant_slug TEXT NOT NULL,
  surface TEXT NOT NULL,
  campaign TEXT NOT NULL,
  variant TEXT NOT NULL,
  utm_source TEXT NOT NULL,
  utm_medium TEXT NOT NULL,
  utm_campaign TEXT NOT NULL,
  utm_content TEXT NOT NULL,
  utm_term TEXT NOT NULL,
  origin_partner_id TEXT NOT NULL,
  origin_perk_id TEXT NOT NULL,
  origin_merchant_slug TEXT NOT NULL,
  origin_surface TEXT NOT NULL,
  route TEXT NOT NULL,
  destination TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_local_events_name_received
  ON local_attribution_events(event_name, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_local_events_partner_received
  ON local_attribution_events(partner_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_local_events_surface_received
  ON local_attribution_events(surface, received_at DESC);
`;

const encoder = new TextEncoder();
const decoder = new TextDecoder();
let jwksCache = { domain: '', expiresAt: 0, value: null };

const QUEUE_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS life_application_queue (
  request_id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  iv TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_life_application_queue_status_created
  ON life_application_queue(status, created_at DESC);
CREATE TABLE IF NOT EXISTS life_application_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  actor_email TEXT,
  from_status TEXT,
  to_status TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_life_application_events_request
  ON life_application_events(request_id, created_at DESC);
CREATE TABLE IF NOT EXISTS life_conversion_events (
  event_id TEXT PRIMARY KEY,
  journey_id TEXT NOT NULL,
  event_name TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  landing_variant TEXT NOT NULL,
  creative_code TEXT NOT NULL,
  utm_source TEXT NOT NULL,
  utm_medium TEXT NOT NULL,
  utm_campaign TEXT NOT NULL,
  utm_content TEXT NOT NULL,
  campaign_id TEXT NOT NULL,
  campaign_variant TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_life_conversion_journey_event
  ON life_conversion_events(journey_id, event_name);
CREATE INDEX IF NOT EXISTS idx_life_conversion_event_creative
  ON life_conversion_events(event_name, creative_code, occurred_at DESC);
`;

function securityHeaders(extra) {
  return Object.assign({
    'Cache-Control': 'no-store, max-age=0',
    'Pragma': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Cross-Origin-Resource-Policy': 'same-origin'
  }, extra || {});
}

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: securityHeaders({ 'Content-Type': 'application/json; charset=utf-8' })
  });
}

function fail(status) {
  return jsonResponse(status, { ok: false, error: 'request_not_completed' });
}

function messageComposeUrl(pathname, userAgent) {
  const normalizedPath = String(pathname || '').replace(/\/$/, '');
  const message = SMS_TEXT_MESSAGES[normalizedPath];
  if (!message) return '';

  // Apple's documented sms: scheme guarantees the recipient; current iPhone
  // Messages clients use &body= while Android messaging clients use ?body=.
  const appleMobile = /(?:iPhone|iPad|iPod)/i.test(String(userAgent || ''));
  const bodySeparator = appleMobile ? '&body=' : '?body=';
  return `sms:${SMS_TEXT_NUMBER}${bodySeparator}${encodeURIComponent(message)}`;
}

function messageComposeRedirect(location) {
  return new Response(null, {
    status: 302,
    headers: securityHeaders({
      'Location': location,
      'X-Robots-Tag': 'noindex, nofollow, noarchive'
    })
  });
}

function text(value, max) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function exactKeys(value, allowed) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.keys(value).every((key) => allowed.includes(key));
}

function allowedOrigins(env) {
  return String((env && env.LIFE_ALLOWED_ORIGIN) || 'https://408farmers.com')
    .split(',')
    .map((value) => value.trim().replace(/\/$/, ''))
    .filter(Boolean);
}

function validOrigin(request, env) {
  const origin = String(request.headers.get('Origin') || '').replace(/\/$/, '');
  if (!origin || !allowedOrigins(env).includes(origin)) return false;
  const fetchSite = String(request.headers.get('Sec-Fetch-Site') || '').toLowerCase();
  return !fetchSite || fetchSite === 'same-origin';
}

function validUuid(value) {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function validDob(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return false;
  const now = new Date();
  const oldest = new Date(Date.UTC(now.getUTCFullYear() - 120, now.getUTCMonth(), now.getUTCDate()));
  return date < now && date >= oldest;
}

function validEmail(value) {
  return value.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function validPhone(value) {
  if (!value) return true;
  const digits = value.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

function normalizeAttribution(value) {
  const direct = {
    channel: 'life_campaign', landing_variant: 'before_anything_changes', creative_code: 'A',
    utm_source: 'direct', utm_medium: 'direct', utm_campaign: 'life_insurability', utm_content: 'before_anything_changes',
    utm_term: '', campaign_id: '', campaign_variant: 'A'
  };
  if (value === undefined) return direct;
  const keys = ['channel','landing_variant','creative_code','utm_source','utm_medium','utm_campaign','utm_content','utm_term','campaign_id','campaign_variant'];
  if (!exactKeys(value, keys)) return null;
  const out = {
    channel: text(value.channel, 40),
    landing_variant: text(value.landing_variant, 80),
    creative_code: text(value.creative_code, 8).toUpperCase(),
    utm_source: text(value.utm_source, 120),
    utm_medium: text(value.utm_medium, 120),
    utm_campaign: text(value.utm_campaign, 120),
    utm_content: text(value.utm_content, 120),
    utm_term: text(value.utm_term, 160),
    campaign_id: text(value.campaign_id, 120),
    campaign_variant: text(value.campaign_variant, 40)
  };
  if (out.channel !== 'life_campaign') return null;
  if (!LIFE_VARIANTS.has(out.landing_variant) || !LIFE_CREATIVE_CODES.has(out.creative_code)) return null;
  if (LIFE_VARIANT_CODES[out.landing_variant] !== out.creative_code) return null;
  if (!out.utm_source || !out.utm_medium || !out.utm_campaign || !out.utm_content) return null;
  return out;
}


function normalizeConversionAttribution(value) {
  const keys = ['channel','landing_variant','creative_code','utm_source','utm_medium','utm_campaign','utm_content','campaign_id','campaign_variant'];
  if (!exactKeys(value, keys)) return null;
  const full = normalizeAttribution(Object.assign({ utm_term: '' }, value || {}));
  if (!full) return null;
  return {
    channel: full.channel,
    landing_variant: full.landing_variant,
    creative_code: full.creative_code,
    utm_source: full.utm_source,
    utm_medium: full.utm_medium,
    utm_campaign: full.utm_campaign,
    utm_content: full.utm_content,
    campaign_id: full.campaign_id,
    campaign_variant: full.campaign_variant
  };
}

function normalizeConversion(payload) {
  if (!exactKeys(payload, ['schema_version','event_id','journey_id','event_name','attribution'])) return null;
  if (payload.schema_version !== '408-life-conversion-v1' || !validUuid(payload.event_id) || !validUuid(payload.journey_id)) return null;
  const eventName = text(payload.event_name, 48);
  if (!CONVERSION_EVENTS.has(eventName)) return null;
  const attribution = normalizeConversionAttribution(payload.attribution);
  if (!attribution) return null;
  return { event_id: payload.event_id, journey_id: payload.journey_id, event_name: eventName, attribution };
}

function normalize(payload) {
  if (!exactKeys(payload, ['schema_version','submission_id','attribution','engagement','applicant','acknowledgement','anti_bot'])) return null;
  if (payload.schema_version !== SCHEMA || !validUuid(payload.submission_id)) return null;
  if (!exactKeys(payload.engagement, ['protection_priority','income_runway','existing_life_coverage'])) return null;
  if (!exactKeys(payload.applicant, ['first_name','middle_name','last_name','gender','date_of_birth','residential_address','residential_address_2','residential_city','residential_state','residential_zip','email','phone','ssn_last4'])) return null;
  if (!exactKeys(payload.anti_bot, ['website','elapsed_ms'])) return null;

  const attribution = normalizeAttribution(payload.attribution);
  if (!attribution) return null;

  if (text(payload.anti_bot.website, 200)) return null;
  if (!Number.isFinite(payload.anti_bot.elapsed_ms) || payload.anti_bot.elapsed_ms < 1200 || payload.anti_bot.elapsed_ms > 21600000) return null;

  const priorities = Array.isArray(payload.engagement.protection_priority)
    ? [...new Set(payload.engagement.protection_priority)]
    : [];
  if (!priorities.length || priorities.length > 6 || priorities.some((value) => !PROTECTION.has(value))) return null;
  if (priorities.includes('not_sure') && priorities.length !== 1) return null;

  const incomeRunway = text(payload.engagement.income_runway, 40);
  const existingCoverage = text(payload.engagement.existing_life_coverage, 40);
  if (!RUNWAY.has(incomeRunway) || !COVERAGE.has(existingCoverage)) return null;

  if (typeof payload.applicant.ssn_last4 !== 'string' || !/^\d{4}$/.test(payload.applicant.ssn_last4)) return null;
  if (typeof payload.applicant.residential_zip !== 'string' || !/^\d{5}(?:-\d{4})?$/.test(payload.applicant.residential_zip)) return null;

  const applicant = {
    first_name: text(payload.applicant.first_name, 80),
    middle_name: text(payload.applicant.middle_name, 80),
    last_name: text(payload.applicant.last_name, 100),
    gender: text(payload.applicant.gender, 20),
    date_of_birth: text(payload.applicant.date_of_birth, 10),
    residential_address: text(payload.applicant.residential_address, 160),
    residential_address_2: text(payload.applicant.residential_address_2, 80),
    residential_city: text(payload.applicant.residential_city, 100),
    residential_state: text(payload.applicant.residential_state, 40),
    residential_zip: text(payload.applicant.residential_zip, 10),
    email: text(payload.applicant.email, 160).toLowerCase(),
    phone: text(payload.applicant.phone, 24),
    ssn_last4: text(payload.applicant.ssn_last4, 4)
  };

  if (!applicant.first_name || !applicant.last_name || !GENDER.has(applicant.gender) || !validDob(applicant.date_of_birth)) return null;
  if (!applicant.residential_address || !applicant.residential_city || !applicant.residential_state) return null;
  if (!/^\d{5}(?:-\d{4})?$/.test(applicant.residential_zip) || !validEmail(applicant.email) || !validPhone(applicant.phone)) return null;
  if (!/^\d{4}$/.test(applicant.ssn_last4) || payload.acknowledgement !== true) return null;

  const now = new Date().toISOString();
  return {
    schema_version: SCHEMA,
    request_id: payload.submission_id,
    received_at: now,
    source: '408farmers.com/life',
    attribution,
    engagement: {
      protection_priority: priorities,
      income_runway: incomeRunway,
      existing_life_coverage: existingCoverage
    },
    applicant,
    acknowledgement: { application_preparation: true }
  };
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + chunk, bytes.length)));
  }
  return btoa(binary);
}

function base64ToBytes(value) {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

function base64UrlToBytes(value) {
  const normalized = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return base64ToBytes(padded);
}

function base64UrlToJson(value) {
  try {
    return JSON.parse(decoder.decode(base64UrlToBytes(value)));
  } catch (_) {
    return null;
  }
}

async function queueCryptoKey(env) {
  const encoded = String((env && env.LIFE_QUEUE_ENCRYPTION_KEY_B64) || '').trim();
  if (!encoded) throw new Error('queue_key_missing');
  let raw;
  try { raw = base64ToBytes(encoded); } catch (_) { throw new Error('queue_key_invalid'); }
  if (raw.byteLength !== 32) throw new Error('queue_key_invalid');
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt','decrypt']);
}

async function encryptQueuePayload(normalized, env) {
  const key = await queueCryptoKey(env);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const additionalData = encoder.encode(SCHEMA + '.' + normalized.request_id);
  const plaintext = encoder.encode(JSON.stringify(normalized));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, key, plaintext);
  return { ciphertext: bytesToBase64(new Uint8Array(encrypted)), iv: bytesToBase64(iv) };
}

async function decryptQueuePayload(row, env) {
  const key = await queueCryptoKey(env);
  const iv = base64ToBytes(row.iv);
  const ciphertext = base64ToBytes(row.ciphertext);
  const additionalData = encoder.encode(SCHEMA + '.' + row.request_id);
  const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData }, key, ciphertext);
  return JSON.parse(decoder.decode(plaintext));
}

function queueDb(env) {
  const db = env && env.LIFE_QUEUE_DB;
  if (!db || typeof db.prepare !== 'function' || typeof db.exec !== 'function') throw new Error('queue_db_missing');
  return db;
}

async function ensureQueueSchema(env) {
  await queueDb(env).exec(QUEUE_SCHEMA_SQL);
}

async function queueInsert(normalized, env) {
  const db = queueDb(env);
  await ensureQueueSchema(env);
  const sealed = await encryptQueuePayload(normalized, env);
  const now = normalized.received_at;
  const result = await db.prepare(`
    INSERT INTO life_application_queue (request_id, status, created_at, updated_at, ciphertext, iv)
    VALUES (?1, 'new', ?2, ?2, ?3, ?4)
    ON CONFLICT(request_id) DO NOTHING
  `).bind(normalized.request_id, now, sealed.ciphertext, sealed.iv).run();

  const changes = Number(result && result.meta && result.meta.changes);
  if (!Number.isFinite(changes) || changes > 0) {
    await db.prepare(`
      INSERT INTO life_application_events (request_id, event_type, actor_email, from_status, to_status, created_at)
      VALUES (?1, 'created', NULL, NULL, 'new', ?2)
    `).bind(normalized.request_id, now).run();
  }
  return true;
}

function normalizeTeamDomain(value) {
  let domain = String(value || '').trim().toLowerCase();
  domain = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');
  if (!domain) return '';
  if (!domain.includes('.')) domain += '.cloudflareaccess.com';
  return domain;
}

async function loadAccessJwks(domain) {
  const now = Date.now();
  if (jwksCache.domain === domain && jwksCache.value && jwksCache.expiresAt > now) return jwksCache.value;
  const response = await fetch('https://' + domain + '/cdn-cgi/access/certs', {
    method: 'GET', headers: { 'Accept': 'application/json' }, cache: 'no-store', redirect: 'error'
  });
  if (!response.ok) throw new Error('access_jwks_unavailable');
  const data = await response.json();
  if (!data || !Array.isArray(data.keys)) throw new Error('access_jwks_invalid');
  jwksCache = { domain, value: data.keys, expiresAt: now + 5 * 60 * 1000 };
  return data.keys;
}

async function verifyAccessJwt(token, env) {
  const domain = normalizeTeamDomain(env && env.LIFE_ACCESS_TEAM_DOMAIN);
  const expectedAud = String((env && env.LIFE_ACCESS_AUD) || '').trim();
  if (!domain || !expectedAud || !token) return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const header = base64UrlToJson(parts[0]);
  const payload = base64UrlToJson(parts[1]);
  if (!header || !payload || header.alg !== 'RS256' || !header.kid) return null;

  const now = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(payload.exp) || payload.exp <= now) return null;
  if (Number.isFinite(payload.nbf) && payload.nbf > now + 30) return null;
  if (payload.iss !== 'https://' + domain) return null;
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(expectedAud)) return null;

  const keys = await loadAccessJwks(domain);
  const jwk = keys.find((candidate) => candidate && candidate.kid === header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey(
    'jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']
  );
  const valid = await crypto.subtle.verify(
    { name: 'RSASSA-PKCS1-v1_5' }, key, base64UrlToBytes(parts[2]), encoder.encode(parts[0] + '.' + parts[1])
  );
  return valid ? payload : null;
}

function producerAllowlist(env) {
  return String((env && env.LIFE_PRODUCER_EMAILS) || '')
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
}

async function authorizedProducer(request, env) {
  const allowlist = producerAllowlist(env);
  if (!allowlist.length) return null;
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) return null;
  let payload;
  try { payload = await verifyAccessJwt(token, env); } catch (_) { return null; }
  const email = text(payload && payload.email, 160).toLowerCase();
  if (!email || !allowlist.includes(email)) return null;
  return { email, payload };
}

function safeQueueStatus(value) {
  const status = text(value, 32);
  return QUEUE_STATUSES.has(status) ? status : '';
}

function formatQueueListItem(row, payload) {
  const applicant = payload && payload.applicant ? payload.applicant : {};
  const engagement = payload && payload.engagement ? payload.engagement : {};
  const attribution = payload && payload.attribution ? payload.attribution : {};
  return {
    request_id: row.request_id,
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
    name: [applicant.first_name, applicant.middle_name, applicant.last_name].filter(Boolean).join(' '),
    email: applicant.email || '',
    phone: applicant.phone || '',
    protection_priority: Array.isArray(engagement.protection_priority) ? engagement.protection_priority : [],
    existing_life_coverage: engagement.existing_life_coverage || '',
    landing_variant: attribution.landing_variant || '',
    creative_code: attribution.creative_code || '',
    utm_source: attribution.utm_source || '',
    utm_campaign: attribution.utm_campaign || '',
    utm_content: attribution.utm_content || '',
    campaign_id: attribution.campaign_id || '',
    campaign_variant: attribution.campaign_variant || ''
  };
}

async function handleQueueList(request, env, producer) {
  if (request.method !== 'GET') return fail(405);
  const db = queueDb(env);
  await ensureQueueSchema(env);
  const url = new URL(request.url);
  const requestedStatus = text(url.searchParams.get('status'), 32);
  let statement;
  if (requestedStatus && requestedStatus !== 'all') {
    const status = safeQueueStatus(requestedStatus);
    if (!status) return fail(400);
    statement = db.prepare(`
      SELECT request_id, status, created_at, updated_at, ciphertext, iv
      FROM life_application_queue WHERE status = ?1 ORDER BY created_at DESC LIMIT ?2
    `).bind(status, QUEUE_LIMIT);
  } else {
    statement = db.prepare(`
      SELECT request_id, status, created_at, updated_at, ciphertext, iv
      FROM life_application_queue ORDER BY created_at DESC LIMIT ?1
    `).bind(QUEUE_LIMIT);
  }
  const result = await statement.all();
  const rows = Array.isArray(result && result.results) ? result.results : [];
  const items = [];
  for (const row of rows) {
    try {
      const payload = await decryptQueuePayload(row, env);
      items.push(formatQueueListItem(row, payload));
    } catch (_) {
      items.push({ request_id: row.request_id, status: row.status, created_at: row.created_at, updated_at: row.updated_at, name: 'Unable to decrypt record', email: '', phone: '', protection_priority: [], existing_life_coverage: '', landing_variant:'', creative_code:'', utm_source:'', utm_campaign:'', utm_content:'', campaign_id:'', campaign_variant:'' });
    }
  }
  return jsonResponse(200, { ok: true, build: BUILD, producer: producer.email, items });
}

async function loadQueueRow(requestId, env) {
  const db = queueDb(env);
  await ensureQueueSchema(env);
  return db.prepare(`
    SELECT request_id, status, created_at, updated_at, ciphertext, iv
    FROM life_application_queue WHERE request_id = ?1 LIMIT 1
  `).bind(requestId).first();
}

async function handleQueueItemGet(request, env, producer) {
  if (request.method !== 'GET') return fail(405);
  const url = new URL(request.url);
  const requestId = text(url.searchParams.get('id'), 64);
  if (!validUuid(requestId)) return fail(400);
  const row = await loadQueueRow(requestId, env);
  if (!row) return fail(404);
  let payload;
  try { payload = await decryptQueuePayload(row, env); } catch (_) { return fail(500); }
  return jsonResponse(200, {
    ok: true,
    producer: producer.email,
    item: {
      request_id: row.request_id,
      status: row.status,
      created_at: row.created_at,
      updated_at: row.updated_at,
      attribution: payload.attribution || normalizeAttribution(undefined),
      engagement: payload.engagement,
      applicant: payload.applicant,
      acknowledgement: payload.acknowledgement
    }
  });
}

async function readOpsJson(request) {
  const lengthHeader = Number(request.headers.get('Content-Length') || 0);
  if (Number.isFinite(lengthHeader) && lengthHeader > OPS_MAX_BODY_BYTES) return null;
  let raw;
  try { raw = await request.text(); } catch (_) { return null; }
  if (encoder.encode(raw).byteLength > OPS_MAX_BODY_BYTES) return null;
  try { return JSON.parse(raw); } catch (_) { return null; }
}

async function handleQueueStatus(request, env, producer) {
  if (request.method !== 'POST') return fail(405);
  if (!validOrigin(request, env) || request.headers.get('X-Life-Ops-Action') !== '1') return fail(403);
  if (!/^application\/json(?:\s*;|$)/i.test(String(request.headers.get('Content-Type') || ''))) return fail(415);
  const body = await readOpsJson(request);
  if (!body || !exactKeys(body, ['request_id','status']) || !validUuid(body.request_id)) return fail(400);
  const status = safeQueueStatus(body.status);
  if (!status) return fail(400);

  const db = queueDb(env);
  await ensureQueueSchema(env);
  const current = await db.prepare('SELECT status FROM life_application_queue WHERE request_id = ?1 LIMIT 1').bind(body.request_id).first();
  if (!current) return fail(404);
  const fromStatus = safeQueueStatus(current.status);
  if (!fromStatus) return fail(500);
  if (fromStatus === status) return jsonResponse(200, { ok: true, status });

  const now = new Date().toISOString();
  await db.prepare('UPDATE life_application_queue SET status = ?1, updated_at = ?2 WHERE request_id = ?3').bind(status, now, body.request_id).run();
  await db.prepare(`
    INSERT INTO life_application_events (request_id, event_type, actor_email, from_status, to_status, created_at)
    VALUES (?1, 'status_changed', ?2, ?3, ?4, ?5)
  `).bind(body.request_id, producer.email, fromStatus, status, now).run();
  return jsonResponse(200, { ok: true, status });
}

async function handleQueueDelete(request, env, producer) {
  if (request.method !== 'DELETE') return fail(405);
  if (!validOrigin(request, env) || request.headers.get('X-Life-Ops-Action') !== '1') return fail(403);
  const url = new URL(request.url);
  const requestId = text(url.searchParams.get('id'), 64);
  if (!validUuid(requestId)) return fail(400);

  const db = queueDb(env);
  await ensureQueueSchema(env);
  const current = await db.prepare('SELECT status FROM life_application_queue WHERE request_id = ?1 LIMIT 1').bind(requestId).first();
  if (!current) return fail(404);
  const now = new Date().toISOString();
  await db.prepare('DELETE FROM life_application_queue WHERE request_id = ?1').bind(requestId).run();
  await db.prepare(`
    INSERT INTO life_application_events (request_id, event_type, actor_email, from_status, to_status, created_at)
    VALUES (?1, 'deleted', ?2, ?3, NULL, ?4)
  `).bind(requestId, producer.email, safeQueueStatus(current.status) || '', now).run();
  return jsonResponse(200, { ok: true });
}


async function insertConversionEvent(normalized, env) {
  const db = queueDb(env);
  await ensureQueueSchema(env);
  const a = normalized.attribution;
  await db.prepare(`
    INSERT INTO life_conversion_events (
      event_id, journey_id, event_name, occurred_at, landing_variant, creative_code,
      utm_source, utm_medium, utm_campaign, utm_content, campaign_id, campaign_variant
    ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
    ON CONFLICT DO NOTHING
  `).bind(
    normalized.event_id, normalized.journey_id, normalized.event_name, new Date().toISOString(),
    a.landing_variant, a.creative_code, a.utm_source, a.utm_medium, a.utm_campaign,
    a.utm_content, a.campaign_id, a.campaign_variant
  ).run();
}

async function handleConversion(request, env) {
  if (request.method !== 'POST') return fail(405);
  if (!validOrigin(request, env)) return fail(403);
  if (String(request.headers.get('X-Life-Conversion-Version') || '') !== '1') return fail(400);
  if (!/^application\/json(?:\s*;|$)/i.test(String(request.headers.get('Content-Type') || ''))) return fail(415);
  const lengthHeader = Number(request.headers.get('Content-Length') || 0);
  if (Number.isFinite(lengthHeader) && lengthHeader > OPS_MAX_BODY_BYTES) return fail(413);
  let raw;
  try { raw = await request.text(); } catch (_) { return fail(400); }
  if (encoder.encode(raw).byteLength > OPS_MAX_BODY_BYTES) return fail(413);
  let parsed;
  try { parsed = JSON.parse(raw); } catch (_) { raw = ''; return fail(400); }
  raw = '';
  const normalized = normalizeConversion(parsed);
  parsed = null;
  if (!normalized) return fail(400);
  try { await insertConversionEvent(normalized, env); } catch (_) { return fail(503); }
  return jsonResponse(202, { ok: true });
}

function funnelShape(rows) {
  const events = ['landing_view','start_clicked','quick_questions_complete','application_details_started','application_start_submitted'];
  const totals = Object.fromEntries(events.map((name) => [name, 0]));
  const creatives = {};
  for (const row of rows) {
    const event = text(row.event_name, 48);
    const code = text(row.creative_code, 8).toUpperCase() || 'A';
    const count = Number(row.event_count) || 0;
    if (Object.prototype.hasOwnProperty.call(totals, event)) totals[event] += count;
    if (!creatives[code]) creatives[code] = Object.fromEntries(events.map((name) => [name, 0]));
    if (Object.prototype.hasOwnProperty.call(creatives[code], event)) creatives[code][event] += count;
  }
  function rates(values) {
    const landing = values.landing_view || 0;
    const started = values.start_clicked || 0;
    const submitted = values.application_start_submitted || 0;
    return {
      landing_to_start: landing ? Number((started / landing).toFixed(4)) : 0,
      landing_to_submission: landing ? Number((submitted / landing).toFixed(4)) : 0,
      start_to_submission: started ? Number((submitted / started).toFixed(4)) : 0
    };
  }
  return {
    totals: Object.assign({}, totals, { rates: rates(totals) }),
    creatives: Object.fromEntries(Object.entries(creatives).sort().map(([code, values]) => [code, Object.assign({}, values, { rates: rates(values) })]))
  };
}

async function handleConversionSummary(request, env, producer) {
  if (request.method !== 'GET') return fail(405);
  const db = queueDb(env);
  await ensureQueueSchema(env);
  const result = await db.prepare(`
    SELECT event_name, creative_code, COUNT(*) AS event_count
    FROM life_conversion_events
    GROUP BY event_name, creative_code
    ORDER BY creative_code, event_name
  `).all();
  const rows = Array.isArray(result && result.results) ? result.results : [];
  return jsonResponse(200, { ok: true, build: BUILD, producer: producer.email, funnel: funnelShape(rows) });
}

async function productionReadiness(env) {
  const checks = {
    assets_binding: !!(env && env.ASSETS && typeof env.ASSETS.fetch === 'function'),
    queue_db_binding: false,
    queue_schema: false,
    encryption_key: false,
    allowed_origin: allowedOrigins(env).includes('https://408farmers.com'),
    access_team_domain: !!normalizeTeamDomain(env && env.LIFE_ACCESS_TEAM_DOMAIN),
    access_audience: !!text(env && env.LIFE_ACCESS_AUD, 200),
    producer_allowlist: producerAllowlist(env).length > 0
  };
  try { queueDb(env); checks.queue_db_binding = true; } catch (_) {}
  if (checks.queue_db_binding) {
    try { await ensureQueueSchema(env); checks.queue_schema = true; } catch (_) {}
  }
  try { await queueCryptoKey(env); checks.encryption_key = true; } catch (_) {}
  return { ready: Object.values(checks).every(Boolean), checks };
}

async function handleReadiness(request, env, producer) {
  if (request.method !== 'GET') return fail(405);
  const report = await productionReadiness(env);
  return jsonResponse(200, { ok: true, build: BUILD, producer: producer.email, ready: report.ready, checks: report.checks });
}

async function handleProducerApi(request, env, pathname) {
  let producer;
  try { producer = await authorizedProducer(request, env); } catch (_) { producer = null; }
  if (!producer) return fail(403);
  try {
    if (pathname === OPS_QUEUE_PATH) return handleQueueList(request, env, producer);
    if (pathname === OPS_ITEM_PATH && request.method === 'DELETE') return handleQueueDelete(request, env, producer);
    if (pathname === OPS_ITEM_PATH) return handleQueueItemGet(request, env, producer);
    if (pathname === OPS_STATUS_PATH) return handleQueueStatus(request, env, producer);
    if (pathname === OPS_CONVERSIONS_PATH) return handleConversionSummary(request, env, producer);
    if (pathname === OPS_READINESS_PATH) return handleReadiness(request, env, producer);
  } catch (_) {
    return fail(503);
  }
  return fail(404);
}

function validLeadOrigin(request) {
  const origin = String(request.headers.get('Origin') || '').replace(/\/$/, '');
  const requestOrigin = new URL(request.url).origin.replace(/\/$/, '');
  const fetchSite = String(request.headers.get('Sec-Fetch-Site') || '').toLowerCase();
  if (origin && origin !== requestOrigin) return false;
  return !fetchSite || fetchSite === 'same-origin' || fetchSite === 'none';
}

function techLeadDb(env) {
  const db = env && (env.TECH_LEAD_DB || env.LIFE_QUEUE_DB);
  return db && typeof db.prepare === 'function' && typeof db.exec === 'function' ? db : null;
}

function normalizeTechStartedLead(fields) {
  if (text(fields.get('form_type'), 40) !== 'tech_pvx_started') return null;
  const seen = new Set();
  for (const [key, value] of fields.entries()) {
    if (seen.has(key) || !TECH_LEAD_ALLOWED_FIELDS.has(key) || typeof value !== 'string') return false;
    seen.add(key);
  }
  const checkpointId = text(fields.get('tech_lead_checkpoint_id'), 90);
  const stage = text(fields.get('lead_stage'), 30);
  const role = text(fields.get('professional_role'), 80);
  const housing = text(fields.get('housing_context'), 20);
  const firstName = text(fields.get('first_name'), 80);
  const mobile = text(fields.get('mobile'), 40);
  const digits = mobile.replace(/\D/g, '');
  const consentAt = text(fields.get('agency_contact_consent_timestamp'), 40);
  const roleLabels = {
    software_engineering:'Software / Engineering', it_cybersecurity:'IT / Cybersecurity',
    data_analytics:'Data / Analytics', product_program:'Product / Program', design_ux:'Design / UX',
    tech_operations_support:'Tech Operations / Support', other_tech:'Other Tech'
  };
  if (!TECH_LEAD_CHECKPOINT_PATTERN.test(checkpointId) || text(fields.get('lead_checkpoint_id'), 90) !== checkpointId) return false;
  if (!TECH_LEAD_STAGES.has(stage) || !TECH_ROLES.has(role) || !TECH_HOUSING.has(housing)) return false;
  if (!firstName || digits.length !== 11 || digits.charAt(0) !== '1') return false;
  if (text(fields.get('program_build'), 40) !== TECH_PVX_BUILD || text(fields.get('professional_program'), 40) !== 'technology') return false;
  if (text(fields.get('professional_role_label'), 80) !== roleLabels[role]) return false;
  if (text(fields.get('occupancy'), 20) !== housing) return false;
  if (text(fields.get('review_track'), 40) !== (housing === 'renter' ? 'renter_snapshot' : 'home_snapshot')) return false;
  if (text(fields.get('agency_contact_consent'), 10) !== 'true' || text(fields.get('agency_contact_consent_version'), 80) !== 'tech-pvx-early-agency-contact-v1') return false;
  if (!Number.isFinite(Date.parse(consentAt)) || text(fields.get('sms_consent'), 10) !== 'false' || text(fields.get('call_consent'), 10) !== 'false' || text(fields.get('email_consent'), 10) !== 'false') return false;
  if (text(fields.get('landing_page'), 500) !== 'https://408farmers.com/tech/') return false;
  if (text(fields.get('utm_source'), 120) === 'puesto') {
    if (text(fields.get('campaign_id'), 180) !== 'occupation_tech_meta_v1') return false;
    if (!new Set(['puesto_a','puesto_b','puesto_c']).has(text(fields.get('campaign_variant'), 80))) return false;
    if (text(fields.get('utm_medium'), 120) !== 'windshield_card' || text(fields.get('utm_campaign'), 160) !== 'santa_clara_tech') return false;
  }
  return { checkpointId, stage };
}

async function claimTechLeadDelivery(db, normalized, now = new Date()) {
  if (!db) return { status: 'unavailable' };
  await db.exec(TECH_LEAD_SCHEMA_SQL);
  const existing = await db.prepare('SELECT status, updated_at FROM tech_lead_deliveries WHERE checkpoint_id = ?1').bind(normalized.checkpointId).first();
  if (existing && existing.status === 'confirmed') return { status: 'confirmed', deduplicated: true };
  const leaseBefore = new Date(now.getTime() - 30 * 1000).toISOString();
  const at = now.toISOString();
  const result = await db.prepare(`
    INSERT INTO tech_lead_deliveries (checkpoint_id, lead_stage, status, attempt_count, created_at, updated_at)
    VALUES (?1, ?2, 'pending', 1, ?3, ?3)
    ON CONFLICT(checkpoint_id) DO UPDATE SET
      status='pending', attempt_count=tech_lead_deliveries.attempt_count+1, updated_at=excluded.updated_at
    WHERE tech_lead_deliveries.status='failed' OR tech_lead_deliveries.updated_at < ?4
  `).bind(normalized.checkpointId, normalized.stage, at, leaseBefore).run();
  const changes = Number(result && result.meta && result.meta.changes);
  if (Number.isFinite(changes) && changes === 0) return { status: 'pending', deduplicated: true };
  return { status: 'claimed', deduplicated: false };
}

async function markTechLeadDelivery(db, checkpointId, status, now = new Date()) {
  if (!db) return;
  await db.prepare('UPDATE tech_lead_deliveries SET status=?2, updated_at=?3 WHERE checkpoint_id=?1')
    .bind(checkpointId, status, now.toISOString()).run();
}

async function handleLeadProxy(request, env) {
  if (request.method !== 'POST') return fail(405);
  if (!validLeadOrigin(request)) return fail(403);

  const contentType = String(request.headers.get('Content-Type') || '');
  if (!/^(multipart\/form-data|application\/x-www-form-urlencoded)(?:\s*;|$)/i.test(contentType)) return fail(415);

  const lengthHeader = Number(request.headers.get('Content-Length') || 0);
  if (Number.isFinite(lengthHeader) && lengthHeader > MAX_LEAD_BODY_BYTES) return fail(413);

  let fields;
  try { fields = await request.formData(); } catch (_) { return fail(400); }

  const techLead = normalizeTechStartedLead(fields);
  if (techLead === false) return fail(400);
  const db = techLead ? techLeadDb(env) : null;
  let claim = null;
  if (techLead) {
    if (!db) return jsonResponse(503, { ok: false, error: 'tech_lead_idempotency_unavailable' });
    try { claim = await claimTechLeadDelivery(db, techLead); } catch (_) { return fail(503); }
    if (claim.status === 'confirmed') return jsonResponse(200, { ok: true, delivery: 'formspree', deduplicated: true, lead_checkpoint_id: techLead.checkpointId });
    if (claim.status !== 'claimed') return jsonResponse(409, { ok: false, error: 'tech_lead_delivery_in_progress', retryable: true });
  }

  // Formspree's Restrict-to-Domain feature uses the Referer header. Rebuild a
  // conventional URL-encoded HTML-form request and supply the canonical site
  // referrer so Cloudflare's server-side relay behaves like the production form.
  const outbound = new URLSearchParams();
  for (const [key, value] of fields.entries()) {
    if (typeof value === 'string') outbound.append(key, value);
  }

  const endpoint = String((env && env.FORMSPREE_ENDPOINT) || DEFAULT_FORMSPREE_ENDPOINT).trim();
  if (!/^https:\/\/formspree\.io\/f\/[A-Za-z0-9_-]+$/.test(endpoint)) return fail(503);

  let upstream;
  try {
    upstream = await fetch(endpoint, {
      method: 'POST',
      body: outbound,
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'Referer': 'https://408farmers.com/'
      },
      redirect: 'manual'
    });
  } catch (_) {
    if (techLead) await markTechLeadDelivery(db, techLead.checkpointId, 'failed').catch(() => {});
    return fail(502);
  }

  if (!upstream.ok) {
    if (techLead) await markTechLeadDelivery(db, techLead.checkpointId, 'failed').catch(() => {});
    return jsonResponse(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502, {
      ok: false,
      error: 'lead_delivery_failed'
    });
  }
  if (techLead) await markTechLeadDelivery(db, techLead.checkpointId, 'confirmed').catch(() => {});
  return jsonResponse(200, { ok: true, delivery: 'formspree', deduplicated: Boolean(claim && claim.deduplicated), lead_checkpoint_id: techLead ? techLead.checkpointId : undefined });
}


async function handleLocalMerchantApplication(request, env) {
  if (request.method !== 'POST') return fail(405);
  if (!validLeadOrigin(request)) return fail(403);

  const contentType = String(request.headers.get('Content-Type') || '');
  if (!/^(multipart\/form-data|application\/x-www-form-urlencoded)(?:\s*;|$)/i.test(contentType)) return fail(415);

  const lengthHeader = Number(request.headers.get('Content-Length') || 0);
  if (Number.isFinite(lengthHeader) && lengthHeader > MAX_LOCAL_MERCHANT_BODY_BYTES) return fail(413);

  let fields;
  try { fields = await request.formData(); } catch (_) { return fail(400); }

  // Quiet honeypot. Legitimate users never see or fill this field.
  if (text(fields.get('_gotcha'), 80)) return fail(400);

  const application = {
    business_name: text(fields.get('business_name'), 120),
    category: text(fields.get('category'), 30),
    business_location: text(fields.get('business_location'), 180),
    website_social: text(fields.get('website_social'), 240),
    contact_name: text(fields.get('contact_name'), 120),
    email: text(fields.get('email'), 160),
    phone: text(fields.get('phone'), 30),
    proposed_perk: text(fields.get('proposed_perk'), 700),
    notes: text(fields.get('notes'), 1200),
    authorized_ack: text(fields.get('authorized_ack'), 10),
    separation_ack: text(fields.get('separation_ack'), 10),
    source: text(fields.get('source'), 120) || '408farmers.com/local/join',
    campaign: text(fields.get('campaign'), 120) || '408FARMERS Local Merchant Pilot',
    landing_page: text(fields.get('landing_page'), 500),
    submitted_at: text(fields.get('submitted_at'), 60),
    utm_source: text(fields.get('utm_source'), 120),
    utm_medium: text(fields.get('utm_medium'), 120),
    utm_campaign: text(fields.get('utm_campaign'), 120),
    utm_content: text(fields.get('utm_content'), 120),
    utm_term: text(fields.get('utm_term'), 160)
  };

  if (!application.business_name || !application.business_location || !application.contact_name || !application.email || !application.phone || !application.proposed_perk) return fail(400);
  if (!LOCAL_MERCHANT_CATEGORIES.has(application.category)) return fail(400);
  if (!validEmail(application.email) || !validPhone(application.phone)) return fail(400);
  if (application.authorized_ack !== 'yes' || application.separation_ack !== 'yes') return fail(400);
  if (application.website_social && !/^https?:\/\//i.test(application.website_social)) return fail(400);

  const outbound = new URLSearchParams();
  outbound.set('_subject', '408FARMERS Local Merchant Application');
  outbound.set('form_type', 'local_merchant_application');
  outbound.set('application_build', LOCAL_MERCHANT_BUILD);
  for (const [key, value] of Object.entries(application)) outbound.set(key, value);

  const endpoint = String(
    (env && env.LOCAL_MERCHANT_FORMSPREE_ENDPOINT) ||
    (env && env.FORMSPREE_ENDPOINT) ||
    DEFAULT_FORMSPREE_ENDPOINT
  ).trim();
  if (!/^https:\/\/formspree\.io\/f\/[A-Za-z0-9_-]+$/.test(endpoint)) return fail(503);

  let upstream;
  try {
    upstream = await fetch(endpoint, {
      method: 'POST',
      body: outbound,
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'Referer': 'https://408farmers.com/local/join/'
      },
      redirect: 'manual'
    });
  } catch (_) { return fail(502); }

  if (!upstream.ok) {
    return jsonResponse(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502, {
      ok: false,
      error: 'merchant_application_delivery_failed'
    });
  }

  return jsonResponse(200, { ok: true, delivery: 'formspree', build: LOCAL_MERCHANT_BUILD });
}


function localToken(value, max) {
  const normalized = text(value, max || 120).toLowerCase();
  return /^[a-z0-9][a-z0-9._-]*$/.test(normalized) ? normalized : '';
}

function localRoute(value) {
  const normalized = text(value, 160);
  if (normalized === '/local' || normalized === '/local/') return '/local/';
  return /^\/local\/[a-z0-9]+(?:-[a-z0-9]+)*\/?$/.test(normalized) ? normalized : '';
}

function normalizeLocalEvent(payload) {
  if (!exactKeys(payload, ['schema_version','event_id','session_id','event_name','occurred_at','context'])) return null;
  if (payload.schema_version !== LOCAL_EVENT_SCHEMA || !validUuid(payload.event_id) || !validUuid(payload.session_id)) return null;
  const eventName = localToken(payload.event_name, 48);
  if (!LOCAL_EVENT_NAMES.has(eventName)) return null;
  const occurredAt = text(payload.occurred_at, 40);
  const occurredMs = Date.parse(occurredAt);
  if (!Number.isFinite(occurredMs)) return null;
  const contextKeys = [
    'source','partner_id','perk_id','merchant_slug','surface','campaign','variant',
    'utm_source','utm_medium','utm_campaign','utm_content','utm_term',
    'origin_partner_id','origin_perk_id','origin_merchant_slug','origin_surface',
    'route','destination'
  ];
  if (!exactKeys(payload.context, contextKeys)) return null;
  const c = payload.context;
  const tokenLimits = {
    source:20, partner_id:64, perk_id:64, merchant_slug:80, surface:60, campaign:100, variant:80,
    utm_source:120, utm_medium:120, utm_campaign:120, utm_content:120, utm_term:160,
    origin_partner_id:64, origin_perk_id:64, origin_merchant_slug:80, origin_surface:60, destination:40
  };
  const normalized = {
    source: localToken(c.source, 20),
    partner_id: localToken(c.partner_id, 64),
    perk_id: localToken(c.perk_id, 64),
    merchant_slug: localToken(c.merchant_slug, 80),
    surface: localToken(c.surface, 60),
    campaign: localToken(c.campaign, 100),
    variant: localToken(c.variant, 80),
    utm_source: localToken(c.utm_source, 120),
    utm_medium: localToken(c.utm_medium, 120),
    utm_campaign: localToken(c.utm_campaign, 120),
    utm_content: localToken(c.utm_content, 120),
    utm_term: localToken(c.utm_term, 160),
    origin_partner_id: localToken(c.origin_partner_id, 64),
    origin_perk_id: localToken(c.origin_perk_id, 64),
    origin_merchant_slug: localToken(c.origin_merchant_slug, 80),
    origin_surface: localToken(c.origin_surface, 60),
    route: localRoute(c.route),
    destination: localToken(c.destination, 40)
  };
  for (const [key, limit] of Object.entries(tokenLimits)) {
    if (text(c[key], limit) && !normalized[key]) return null;
  }
  if (text(c.route, 160) && !normalized.route) return null;
  if (normalized.source !== 'local' || !normalized.surface || !normalized.campaign || !normalized.variant || !normalized.route) return null;
  if (!LOCAL_INSURANCE_DESTINATIONS.has(normalized.destination || 'other')) return null;
  if (eventName === 'insurance_cta_click' && normalized.destination === 'other') return null;
  return {
    event_id: payload.event_id,
    session_id: payload.session_id,
    event_name: eventName,
    occurred_at: new Date(occurredMs).toISOString(),
    context: normalized
  };
}

function localAnalyticsDb(env) {
  const db = env && (env.LOCAL_ANALYTICS_DB || env.LIFE_QUEUE_DB);
  if (!db || typeof db.prepare !== 'function' || typeof db.exec !== 'function') return null;
  return db;
}

async function ensureLocalEventSchema(env) {
  const db = localAnalyticsDb(env);
  if (!db) return false;
  await db.exec(LOCAL_EVENT_SCHEMA_SQL);
  return true;
}

async function insertLocalEvent(normalized, env) {
  const db = localAnalyticsDb(env);
  if (!db) return { persisted: false };
  await ensureLocalEventSchema(env);
  const c = normalized.context;
  const result = await db.prepare(`
    INSERT INTO local_attribution_events (
      event_id, session_id, event_name, occurred_at, received_at,
      source, partner_id, perk_id, merchant_slug, surface, campaign, variant,
      utm_source, utm_medium, utm_campaign, utm_content, utm_term,
      origin_partner_id, origin_perk_id, origin_merchant_slug, origin_surface,
      route, destination
    ) VALUES (
      ?1, ?2, ?3, ?4, ?5,
      ?6, ?7, ?8, ?9, ?10, ?11, ?12,
      ?13, ?14, ?15, ?16, ?17,
      ?18, ?19, ?20, ?21,
      ?22, ?23
    ) ON CONFLICT(event_id) DO NOTHING
  `).bind(
    normalized.event_id, normalized.session_id, normalized.event_name, normalized.occurred_at, new Date().toISOString(),
    c.source, c.partner_id, c.perk_id, c.merchant_slug, c.surface, c.campaign, c.variant,
    c.utm_source, c.utm_medium, c.utm_campaign, c.utm_content, c.utm_term,
    c.origin_partner_id, c.origin_perk_id, c.origin_merchant_slug, c.origin_surface,
    c.route, c.destination
  ).run();
  const changes = Number(result && result.meta && result.meta.changes);
  return { persisted: !Number.isFinite(changes) || changes > 0 };
}

async function handleLocalEvent(request, env) {
  if (request.method !== 'POST') return fail(405);
  if (!validLeadOrigin(request)) return fail(403);
  if (String(request.headers.get('X-Local-Event-Version') || '') !== '1') return fail(400);
  if (!/^application\/json(?:\s*;|$)/i.test(String(request.headers.get('Content-Type') || ''))) return fail(415);
  const lengthHeader = Number(request.headers.get('Content-Length') || 0);
  if (Number.isFinite(lengthHeader) && lengthHeader > MAX_LOCAL_EVENT_BODY_BYTES) return fail(413);
  let raw;
  try { raw = await request.text(); } catch (_) { return fail(400); }
  if (encoder.encode(raw).byteLength > MAX_LOCAL_EVENT_BODY_BYTES) return fail(413);
  let parsed;
  try { parsed = JSON.parse(raw); } catch (_) { return fail(400); }
  raw = '';
  const normalized = normalizeLocalEvent(parsed);
  parsed = null;
  if (!normalized) return fail(400);
  try {
    const result = await insertLocalEvent(normalized, env);
    return jsonResponse(202, { ok: true, build: LOCAL_ATTRIBUTION_BUILD, persisted: result.persisted });
  } catch (_) {
    // Analytics must never block Local discovery, perk use, or insurance navigation.
    return jsonResponse(202, { ok: true, build: LOCAL_ATTRIBUTION_BUILD, persisted: false });
  }
}

async function handleApplicationInit(request, env) {
  if (request.method !== 'POST') return fail(405);
  if (!validOrigin(request, env)) return fail(403);
  if (String(request.headers.get('X-Life-Request-Version') || '') !== '1') return fail(400);
  if (!/^application\/json(?:\s*;|$)/i.test(String(request.headers.get('Content-Type') || ''))) return fail(415);

  const lengthHeader = Number(request.headers.get('Content-Length') || 0);
  if (Number.isFinite(lengthHeader) && lengthHeader > MAX_BODY_BYTES) return fail(413);

  let rawBody;
  try { rawBody = await request.text(); } catch (_) { return fail(400); }
  if (encoder.encode(rawBody).byteLength > MAX_BODY_BYTES) return fail(413);

  let parsed;
  try { parsed = JSON.parse(rawBody); } catch (_) { rawBody = ''; return fail(400); }
  rawBody = '';

  const normalized = normalize(parsed);
  parsed = null;
  if (!normalized) return fail(400);

  try {
    await queueInsert(normalized, env);
  } catch (_) {
    return fail(503);
  }
  return jsonResponse(202, { ok: true });
}


function pageAssetRoute(pathname) {
  const path = String(pathname || '');

  // Stable mobile contact-import endpoint. The public URL remains
  // /save-contact while the asset response supplies the vCard media type and
  // download filename declared in _headers.
  if (path === '/save-contact' || path === '/save-contact/') {
    return { asset: '/dylan-haysbert.vcf' };
  }

  // Cloudflare Pages Advanced Mode (_worker.js) owns all requests. For
  // wildcard campaign/referral paths, serve the canonical *pretty* Pages
  // route through env.ASSETS.fetch(). Cloudflare explicitly requires pretty
  // paths here (for example /home/ rather than /home/index.html); requesting
  // index.html causes the asset layer to redirect back to the pretty path and
  // can create a Worker/asset redirect loop.
  if (path === '/home/Wowindex.html') {
    return { redirect: '/home/', status: 301 };
  }

  // Canonical no-trailing-slash entry points are normalized here rather than
  // through _redirects. This keeps all application routing in Advanced Mode
  // and prevents ASSETS.fetch() from reapplying index.html rewrite rules.
  const canonicalDirectories = new Set(['/home','/contact','/buyer','/life','/life-ops','/neighbor','/score','/auto-bundle','/healthcare','/teachers','/tech','/engineers','/local']);
  if (canonicalDirectories.has(path)) return { redirect: path + '/', status: 308 };

  if (path.startsWith('/neighbor/r/')) return { asset: '/neighbor/' };

  // 408-LOCAL-1.6 canonical Local routes. Merchant routing from 1.4 remains intact; the public URL remains
  // /local/{merchant-slug}/ while one reusable detail shell resolves the
  // validated catalog client-side. Reserved Local infrastructure paths are
  // never treated as merchant slugs.
  if (path === '/local/detail' || path === '/local/detail/') return { redirect: '/local/', status: 308 };
  if (path === '/local/join') return { redirect: '/local/join/', status: 308 };
  const localMerchantNoSlash = path.match(/^\/local\/([a-z0-9]+(?:-[a-z0-9]+)*)$/);
  if (localMerchantNoSlash && !['data','detail','join'].includes(localMerchantNoSlash[1])) {
    return { redirect: path + '/', status: 308 };
  }
  const localMerchantRoute = path.match(/^\/local\/([a-z0-9]+(?:-[a-z0-9]+)*)\/$/);
  if (localMerchantRoute && !['data','detail','join'].includes(localMerchantRoute[1])) {
    return { asset: '/local/detail/' };
  }

  if (path.startsWith('/home/qr/') || path.startsWith('/home/campaign/')) return { asset: '/home/' };
  if (path.startsWith('/home/') && path !== '/home/' && path !== '/home/index.html') return { asset: '/home/' };

  if (path.startsWith('/auto-bundle/') && path !== '/auto-bundle/' && path !== '/auto-bundle/index.html') return { asset: '/auto-bundle/' };
  if (path.startsWith('/healthcare/') && path !== '/healthcare/' && path !== '/healthcare/index.html') return { asset: '/healthcare/' };
  if (path.startsWith('/teachers/') && path !== '/teachers/' && path !== '/teachers/index.html') return { asset: '/teachers/' };
  if (path.startsWith('/tech/') && path !== '/tech/' && path !== '/tech/index.html') return { asset: '/tech/' };
  if (path.startsWith('/engineers/') && path !== '/engineers/' && path !== '/engineers/index.html') return { asset: '/engineers/' };

  // Canonical routes such as /home/, /contact/, /buyer/, /life/, /score/
  // already are Pages pretty paths, so let the asset server handle them
  // directly without a second internal rewrite.
  return null;
}

function assetRequestFor(request, pathname) {
  const target = new URL(request.url);
  target.pathname = pathname;
  return new Request(target.toString(), request);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === LEAD_PROXY_PATH) return handleLeadProxy(request, env);
    if (url.pathname === LOCAL_MERCHANT_APPLICATION_PATH) return handleLocalMerchantApplication(request, env);
    if (url.pathname === LOCAL_EVENT_PATH) return handleLocalEvent(request, env);
    if (url.pathname === API_PATH) return handleApplicationInit(request, env);
    if (url.pathname === CONVERSION_PATH) return handleConversion(request, env);
    if (url.pathname.startsWith('/api/life/producer/')) return handleProducerApi(request, env, url.pathname);

    if (request.method === 'GET' || request.method === 'HEAD') {
      const messageUrl = messageComposeUrl(url.pathname, request.headers.get('User-Agent'));
      if (messageUrl) return messageComposeRedirect(messageUrl);

      const pageRoute = pageAssetRoute(url.pathname);
      if (pageRoute && pageRoute.redirect) {
        const destination = new URL(pageRoute.redirect, url);
        return Response.redirect(destination.toString(), pageRoute.status || 302);
      }
      if (pageRoute && pageRoute.asset) {
        return env.ASSETS.fetch(assetRequestFor(request, pageRoute.asset));
      }
    }

    return env.ASSETS.fetch(request);
  }
};

export {
  normalizeTechStartedLead,
  claimTechLeadDelivery,
  markTechLeadDelivery,
  handleLeadProxy,
  messageComposeUrl,
  SMS_TEXT_MESSAGES,
  SMS_TEXT_NUMBER,
  TECH_LEAD_CHECKPOINT_PATTERN,
  TECH_LEAD_SCHEMA_SQL
};
