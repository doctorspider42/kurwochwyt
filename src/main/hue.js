// Philips Hue integration (main process).
//
// When a swear is detected the renderer asks us to flash() — we snapshot the
// current state of every selected light, blink them red a few times and then
// put each light back exactly how it was (on/off, brightness, colour mode,
// colour, effect). Talks to the bridge over the local CLIP v1 REST API.
//
// Setup is "click + press the bridge button": bridges are found on the LAN via
// mDNS (no internet needed), with the Hue cloud discovery endpoint queried in
// parallel as a fallback. Pairing is attempted on every bridge found, so the
// one whose button gets pressed simply wins. The bridge id is remembered, so
// if the router later hands the bridge a new IP we find it again on our own.
//
// Deliberately free of `electron` imports so it can be unit-tested with plain
// Node against a mock bridge.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { browseHue } = require('./mdns');

// Deep "danger" red, well inside the gamut of every Hue colour bulb (A/B/C).
const RED_XY = [0.675, 0.322];
const REQUEST_TIMEOUT_MS = 2500;
const DEFAULT_CONFIG = {
  enabled: false,
  bridgeIp: '',
  bridgeId: '',
  username: '',
  excluded: [],    // light ids the user opted out of (new lights join by default)
  flashes: 4,         // how many red pulses (the last one is the finale)
  durationMs: 2500,   // whole show, from the first hit to being back to normal
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class HueError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

class HueController {
  /**
   * @param {object} opts
   * @param {string} opts.configPath  where to persist bridge IP / app key
   * @param {typeof fetch} [opts.fetch]
   * @param {() => Promise<string[]>} [opts.mdns]  LAN browser (injectable for tests)
   */
  constructor({ configPath, fetch: fetchImpl = globalThis.fetch, mdns = browseHue } = {}) {
    this.configPath = configPath;
    this.fetch = fetchImpl;
    this.mdns = mdns;
    this.candidates = [];   // bridges found by the last discover(), tried by pair()
    this.config = { ...DEFAULT_CONFIG };
    this.flashing = null;   // in-flight flash promise (one at a time)
    this.load();
  }

  // ---------- config ----------
  load() {
    if (!this.configPath) return;
    try {
      const raw = JSON.parse(fs.readFileSync(this.configPath, 'utf8'));
      const { flashMs, ...rest } = raw; // flashMs: pre-choreography setting, superseded by durationMs
      this.config = { ...DEFAULT_CONFIG, ...rest };
    } catch { /* first run / unreadable → defaults */ }
  }

  save() {
    if (!this.configPath) return;
    fs.mkdirSync(path.dirname(this.configPath), { recursive: true });
    fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2));
  }

  /** Public view of the config (never leaks the app key itself). */
  getConfig() {
    const { username, bridgeId, ...rest } = this.config;
    return { ...rest, paired: Boolean(username && rest.bridgeIp) };
  }

  setConfig(patch = {}) {
    const next = { ...this.config };
    if ('enabled' in patch) next.enabled = Boolean(patch.enabled);
    if ('excluded' in patch && Array.isArray(patch.excluded)) next.excluded = patch.excluded.map(String);
    if ('flashes' in patch) next.flashes = clampInt(patch.flashes, 1, 12);
    if ('durationMs' in patch) next.durationMs = clampInt(patch.durationMs, 500, 10000);
    if ('bridgeIp' in patch) {
      const ip = String(patch.bridgeIp).trim();
      // A different bridge invalidates the stored app key.
      if (ip !== next.bridgeIp) { next.username = ''; next.bridgeId = ''; }
      next.bridgeIp = ip;
    }
    this.config = next;
    this.save();
    return this.getConfig();
  }

  unpair() {
    this.config.username = '';
    this.config.bridgeId = '';
    this.config.enabled = false;
    this.save();
    return this.getConfig();
  }

  // ---------- HTTP ----------
  static base(ip) {
    if (!ip) throw new HueError('Nie znaleziono mostka', 'no-bridge');
    // Accept "192.168.1.2", "192.168.1.2:8080" or a full "http://…" URL.
    return /^https?:\/\//i.test(ip) ? ip.replace(/\/+$/, '') : `http://${ip}`;
  }

  async request(method, urlPath, body, ip = this.config.bridgeIp) {
    const url = HueController.base(ip) + urlPath;
    let res;
    try {
      res = await this.fetch(url, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new HueError(`Mostek nie odpowiada (${ip}): ${err.message}`, 'unreachable');
    }
    if (!res.ok) throw new HueError(`Mostek zwrócił HTTP ${res.status}`, 'http');
    const json = await res.json();
    // v1 API reports errors as 200 + [{ error: { type, description } }]
    const err = Array.isArray(json) && json.find((x) => x && x.error)?.error;
    if (err) {
      if (err.type === 1) throw new HueError('Mostek odrzucił klucz — sparuj ponownie', 'unauthorized');
      if (err.type === 101) throw new HueError('Naciśnij przycisk na mostku Hue', 'link-button');
      // Partial failures on PUT (e.g. "not reachable") are not fatal for us.
      if (method !== 'PUT') throw new HueError(err.description || 'Błąd mostka', 'api');
    }
    return json;
  }

  authed() {
    if (!this.config.username) throw new HueError('Mostek nie jest sparowany', 'not-paired');
    return `/api/${encodeURIComponent(this.config.username)}`;
  }

  // ---------- discovery & pairing ----------
  /** Public, unauthenticated bridge info — also proves "this IP is a Hue bridge". */
  async bridgeInfo(ip) {
    const c = await this.request('GET', '/api/config', undefined, ip);
    if (!c || !c.bridgeid) throw new HueError('To nie jest mostek Hue', 'api');
    return { id: String(c.bridgeid).toUpperCase(), ip, name: c.name || 'Hue Bridge' };
  }

  async cloudDiscovery() {
    try {
      const res = await this.fetch('https://discovery.meethue.com/', { signal: AbortSignal.timeout(4000) });
      if (!res.ok) return [];
      const list = await res.json();
      return (Array.isArray(list) ? list : []).map((b) => b.internalipaddress).filter(Boolean);
    } catch {
      return []; // offline / rate-limited — mDNS is the primary path anyway
    }
  }

  /**
   * Finds Hue bridges: LAN mDNS + Hue cloud in parallel, every hit verified
   * against /api/config and de-duplicated by bridge id. `manualIp` is the
   * hidden last-resort fallback for networks that block multicast.
   */
  async discover({ manualIp } = {}) {
    const ips = new Set();
    if (manualIp) ips.add(String(manualIp).trim());
    const [lan, cloud] = await Promise.all([
      manualIp ? [] : this.mdns().catch(() => []),
      manualIp ? [] : this.cloudDiscovery(),
    ]);
    [...lan, ...cloud].forEach((ip) => ips.add(ip));

    const checked = await Promise.allSettled([...ips].map((ip) => this.bridgeInfo(ip)));
    const byId = new Map();
    for (const r of checked) {
      if (r.status === 'fulfilled' && !byId.has(r.value.id)) byId.set(r.value.id, r.value);
    }
    this.candidates = [...byId.values()];
    if (!this.candidates.length) {
      throw new HueError(
        manualIp
          ? `Pod adresem ${manualIp} nie ma mostka Hue`
          : 'Nie widzę mostka Hue. Komputer i mostek muszą być w tej samej sieci domowej.',
        'not-found',
      );
    }
    return this.candidates;
  }

  /**
   * One pairing round across every discovered bridge. Throws 'link-button'
   * until the user presses the physical button on one of them — the renderer
   * polls this for ~30 s. Whichever bridge accepts first is the one we keep.
   */
  async pair() {
    if (!this.candidates.length) await this.discover();
    const host = os.hostname().replace(/[^a-z0-9-]/gi, '').slice(0, 19) || 'pc';
    const attempts = await Promise.allSettled(this.candidates.map(async (b) => {
      const json = await this.request('POST', '/api', { devicetype: `kurwochwyt#${host}` }, b.ip);
      const username = Array.isArray(json) && json.find((x) => x && x.success)?.success?.username;
      if (!username) throw new HueError('Nieoczekiwana odpowiedź mostka przy parowaniu', 'api');
      return { bridge: b, username };
    }));
    const win = attempts.find((a) => a.status === 'fulfilled');
    if (win) {
      const { bridge, username } = win.value;
      Object.assign(this.config, { bridgeIp: bridge.ip, bridgeId: bridge.id, username });
      this.candidates = [];
      this.save();
      return { ...this.getConfig(), bridgeName: bridge.name };
    }
    const errors = attempts.map((a) => a.reason);
    if (errors.some((e) => e && e.code === 'link-button')) {
      throw new HueError('Naciśnij przycisk na mostku Hue', 'link-button');
    }
    throw errors[0] || new HueError('Parowanie nie powiodło się', 'api');
  }

  /**
   * DHCP may hand the bridge a new address. If the saved IP stops answering,
   * look the bridge up again by its id and move over. Returns true if moved.
   */
  async relocate() {
    if (!this.config.bridgeId) return false;
    let found;
    try { found = await this.discover(); } catch { return false; }
    this.candidates = [];
    const same = found.find((b) => b.id === this.config.bridgeId);
    if (!same || same.ip === this.config.bridgeIp) return false;
    this.config.bridgeIp = same.ip;
    this.save();
    return true;
  }

  /** Runs fn; on "unreachable" tries to find the bridge at a new IP and retries once. */
  async withRelocate(fn) {
    try {
      return await fn();
    } catch (err) {
      if (err.code === 'unreachable' && (await this.relocate())) return fn();
      throw err;
    }
  }

  // ---------- lights ----------
  async rawLights() {
    const json = await this.request('GET', `${this.authed()}/lights`);
    return json && typeof json === 'object' && !Array.isArray(json) ? json : {};
  }

  /** Light list for the UI. */
  async listLights() {
    const lights = await this.withRelocate(() => this.rawLights());
    const excluded = new Set(this.config.excluded);
    return Object.entries(lights).map(([id, l]) => ({
      id,
      name: l.name,
      type: l.type,
      reachable: l.state?.reachable !== false,
      color: supportsColor(l),
      selected: !excluded.has(id),
    }));
  }

  // ---------- the main event ----------
  /**
   * Blink selected lights red, then restore their previous state.
   * Concurrent calls while a flash is running are coalesced into it — that
   * way we never snapshot our own red and "restore" to it.
   */
  flash({ force = false } = {}) {
    if (!force && !this.config.enabled) return Promise.resolve({ skipped: 'disabled' });
    if (!this.config.username || !this.config.bridgeIp) return Promise.resolve({ skipped: 'not-paired' });
    if (this.flashing) return this.flashing;
    this.flashing = this.runFlash().finally(() => { this.flashing = null; });
    return this.flashing;
  }

  async runFlash() {
    const lights = await this.withRelocate(() => this.rawLights());
    const excluded = new Set(this.config.excluded);
    const targets = Object.entries(lights)
      .filter(([id, l]) => !excluded.has(id) && l.state && l.state.reachable !== false)
      .map(([id, l]) => ({ id, color: supportsColor(l), snapshot: { ...l.state } }));
    if (!targets.length) return { flashed: 0 };

    const timeline = buildTimeline(targets, this.config);
    const put = (id, body) => this.request('PUT', `${this.authed()}/lights/${id}/state`, body);

    // One promise chain per light: commands to the same light are strictly
    // ordered (a hit can never overtake its fade), while different lights run
    // independently. Each command is released at its scheduled time; a slow
    // or failing request never stops the rest — and the restore at the end of
    // every chain always runs.
    const chains = new Map(targets.map((t) => [t.id, Promise.resolve()]));
    const start = Date.now();
    for (const ev of timeline) {
      const wait = start + ev.at - Date.now();
      if (wait > 0) await sleep(wait);
      const prev = chains.get(ev.id);
      chains.set(ev.id, prev.then(() => put(ev.id, ev.body)).catch(() => {}));
    }
    await Promise.all(chains.values());
    return { flashed: targets.length, durationMs: timeline.at(-1).at };
  }
}

// ---------- the blink choreography ----------
const DIM_BRI = 25;          // bottom of a pulse: deep, still clearly red
const ACCEL = 0.8;           // each pulse is 20% shorter than the previous one

/**
 * Turns "N blinks in T ms" into a list of timed light commands:
 *  - every blink = instant full-red hit, then a bridge-side fade down to a dim red
 *  - pulses accelerate (geometric), like an escalating alarm
 *  - with ≥2 lights, every other light pulses in counter-phase (ping-pong)
 *  - the last blink is a finale: all lights hit together, then fade back to
 *    exactly their original state, finishing at T
 * Pure function — exported for tests.
 */
function buildTimeline(targets, { flashes = 4, durationMs = 2500 } = {}) {
  const n = Math.max(1, flashes);
  // Pulses speed up; the finale gets a long slot again so the fade back to
  // the original look is smooth, not a snap.
  const raw = Array.from({ length: n }, (_, i) => (n > 1 && i === n - 1 ? 1 : ACCEL ** i));
  const scale = durationMs / raw.reduce((a, b) => a + b, 0);
  const periods = raw.map((r) => r * scale);
  const pingPong = targets.length > 1;
  const events = [];

  let t = 0;
  periods.forEach((p, i) => {
    const finale = i === n - 1;
    const hold = Math.min(150, p * 0.3);          // how long the full-red hit stays
    targets.forEach((target, idx) => {
      const offset = pingPong && !finale && idx % 2 === 1 ? p / 2 : 0;
      const at = Math.round(t + offset);
      events.push({ at, id: target.id, body: hitBody(target, i === 0) });
      events.push({
        at: Math.round(at + hold),
        id: target.id,
        body: finale
          ? restoreBody(target.snapshot, toTransition(p - hold))
          // fade to dim red, landing just before this light's next hit
          : { bri: DIM_BRI, transitiontime: toTransition(p - hold - 40) },
      });
    });
    t += p;
  });
  return events.sort((a, b) => a.at - b.at);
}

/** ms → Hue transitiontime (deciseconds), never negative. */
function toTransition(ms) {
  return Math.max(0, Math.round(ms / 100));
}

// ---------- helpers ----------
function supportsColor(light) {
  const t = String(light.type || '').toLowerCase();
  if (t.includes('color light') || t.includes('extended color')) return true;
  return Array.isArray(light.state?.xy);
}

function hitBody(target, first) {
  const body = { on: true, bri: 254, transitiontime: 0 };
  if (target.color) {
    body.xy = RED_XY;
    // A running colour loop would override our red.
    if (first && target.snapshot.effect && target.snapshot.effect !== 'none') body.effect = 'none';
  }
  if (first && target.snapshot.alert && target.snapshot.alert !== 'none') body.alert = 'none';
  return body;
}

// ---------- helpers ----------
function supportsColor(light) {
  const t = String(light.type || '').toLowerCase();
  if (t.includes('color light') || t.includes('extended color')) return true;
  return Array.isArray(light.state?.xy);
}

function redOn(target, first) {
  const body = { on: true, bri: 254, transitiontime: 0 };
  if (target.color) {
    body.xy = RED_XY;
    // A running colour loop would override our red.
    if (first && target.snapshot.effect && target.snapshot.effect !== 'none') body.effect = 'none';
  }
  if (first && target.snapshot.alert && target.snapshot.alert !== 'none') body.alert = 'none';
  return body;
}

/**
 * Builds the PUT body that returns a light to its snapshot. Colour/brightness
 * are written even when the light was off, in the same request as on:false,
 * so its "next time it turns on" colour is the original one — not our red.
 */
function restoreBody(s, transitiontime = 4) {
  const body = { on: Boolean(s.on), transitiontime };
  if (typeof s.bri === 'number') body.bri = s.bri;
  switch (s.colormode) {
    case 'xy': if (Array.isArray(s.xy)) body.xy = s.xy; break;
    case 'ct': if (typeof s.ct === 'number') body.ct = s.ct; break;
    case 'hs':
      if (typeof s.hue === 'number') body.hue = s.hue;
      if (typeof s.sat === 'number') body.sat = s.sat;
      break;
    default: if (Array.isArray(s.xy)) body.xy = s.xy;
  }
  if (s.on && s.effect && s.effect !== 'none') body.effect = s.effect;
  return body;
}

function clampInt(v, min, max) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
}

module.exports = { HueController, HueError, restoreBody, buildTimeline, RED_XY };
