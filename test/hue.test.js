// Tests for the Philips Hue controller against an in-memory mock of the
// bridge's CLIP v1 API. Run: npm test
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { HueController, RED_XY, buildTimeline } = require('../src/main/hue');

const KEY = 'test-app-key';

/** Minimal Hue bridge: lights, pairing with link button, v1 error semantics. */
function mockBridge(initialLights, id = 'ECB5FAFFFE000001') {
  const lights = structuredClone(initialLights);
  const bridge = { id, lights, linkPressed: false, log: [], rejected: 0 };

  bridge.fetch = async (url, opts = {}) => {
    const { pathname } = new URL(url);
    const method = opts.method || 'GET';
    const body = opts.body ? JSON.parse(opts.body) : undefined;
    bridge.log.push({ method, pathname, body });
    const reply = (json) => ({ ok: true, status: 200, json: async () => json });

    if (method === 'GET' && pathname === '/api/config') {
      return reply({ name: 'Hue Bridge', bridgeid: id, modelid: 'BSB002', apiversion: '1.78.0' });
    }
    if (method === 'POST' && pathname === '/api') {
      return bridge.linkPressed
        ? reply([{ success: { username: KEY } }])
        : reply([{ error: { type: 101, address: '', description: 'link button not pressed' } }]);
    }
    const m = pathname.match(/^\/api\/([^/]+)\/lights(?:\/(\w+)\/state)?$/);
    if (!m) return { ok: false, status: 404, json: async () => ({}) };
    if (m[1] !== KEY) return reply([{ error: { type: 1, description: 'unauthorized user' } }]);
    if (method === 'GET') return reply(structuredClone(lights));

    const st = lights[m[2]].state;
    // Real bridges refuse colour/brightness writes to a light that is (and
    // stays) off — unless the same request turns it on/off.
    if (!st.on && body.on === undefined) {
      bridge.rejected++;
      return reply([{ error: { type: 201, description: 'parameter, bri, is not modifiable. Device is set to off.' } }]);
    }
    for (const [k, v] of Object.entries(body)) {
      if (k === 'transitiontime') continue;
      st[k] = v;
      if (k === 'xy') st.colormode = 'xy';
      if (k === 'ct') st.colormode = 'ct';
      if (k === 'hue' || k === 'sat') st.colormode = 'hs';
    }
    return reply([{ success: {} }]);
  };
  return bridge;
}

const LIGHTS = {
  1: { name: 'Salon', type: 'Extended color light',
       state: { on: true, bri: 120, colormode: 'ct', ct: 366, xy: [0.45, 0.41], hue: 8000, sat: 140, effect: 'none', alert: 'none', reachable: true } },
  2: { name: 'Sypialnia', type: 'Extended color light',
       state: { on: false, bri: 40, colormode: 'xy', xy: [0.17, 0.05], effect: 'none', alert: 'none', reachable: true } },
  3: { name: 'Kuchnia', type: 'Dimmable light',
       state: { on: true, bri: 200, alert: 'none', reachable: true } },
  4: { name: 'Lampka', type: 'Color light',
       state: { on: true, bri: 254, colormode: 'hs', hue: 46000, sat: 254, xy: [0.2, 0.1], effect: 'colorloop', alert: 'none', reachable: true } },
  5: { name: 'Garaż', type: 'Extended color light',
       state: { on: true, bri: 10, colormode: 'xy', xy: [0.3, 0.3], effect: 'none', alert: 'none', reachable: false } },
};

function tmpConfig() {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kurwochwyt-hue-')), 'hue.json');
}

/**
 * A fake home network: IP → bridge. Unknown hosts time out like a dead
 * address would; the Hue cloud is "offline" unless given.
 */
function network(hosts, { cloud } = {}) {
  return async (url, opts) => {
    const { host } = new URL(url);
    if (host === 'discovery.meethue.com') {
      if (!cloud) throw new Error('getaddrinfo ENOTFOUND');
      return { ok: true, status: 200, json: async () => cloud.map((ip) => ({ id: 'x', internalipaddress: ip })) };
    }
    if (!hosts[host]) throw new Error('connect ETIMEDOUT');
    return hosts[host].fetch(url, opts);
  };
}

function pairedController(bridge, extra = {}) {
  const configPath = tmpConfig();
  fs.writeFileSync(configPath, JSON.stringify({
    enabled: true, bridgeIp: '10.0.0.2', bridgeId: bridge.id, username: KEY, flashes: 3, durationMs: 30, ...extra,
  }));
  return new HueController({ configPath, fetch: bridge.fetch, mdns: async () => [] });
}

test('flash blinks red and restores every light exactly', async () => {
  const bridge = mockBridge(LIGHTS);
  const hue = pairedController(bridge);
  const res = await hue.flash();
  assert.equal(res.flashed, 4); // garage is unreachable → untouched

  // Each light went red (colour bulbs) at some point.
  const redWrites = bridge.log.filter((r) => r.method === 'PUT' && r.body?.xy?.[0] === RED_XY[0]);
  assert.deepEqual(new Set(redWrites.map((r) => r.pathname.split('/')[4])), new Set(['1', '2', '4']));

  // Final state == original state for the fields that matter.
  for (const id of ['1', '2', '3', '4', '5']) {
    const before = LIGHTS[id].state;
    const after = bridge.lights[id].state;
    assert.equal(after.on, before.on, `light ${id} on`);
    assert.equal(after.bri, before.bri, `light ${id} bri`);
    assert.equal(after.colormode, before.colormode, `light ${id} colormode`);
    if (before.colormode === 'ct') assert.equal(after.ct, before.ct);
    if (before.colormode === 'xy') assert.deepEqual(after.xy, before.xy);
    if (before.colormode === 'hs') assert.deepEqual([after.hue, after.sat], [before.hue, before.sat]);
    assert.equal(after.effect, before.effect, `light ${id} effect`);
  }

  // No write was rejected by the "device is off" rule.
  assert.equal(bridge.rejected, 0);
});

test('light that was off gets its original colour back, not red', async () => {
  const bridge = mockBridge(LIGHTS);
  await pairedController(bridge).flash();
  assert.equal(bridge.lights[2].state.on, false);
  assert.deepEqual(bridge.lights[2].state.xy, [0.17, 0.05]);
});

test('per light: N red hits, each followed by a fade, the last one being the restore', async () => {
  const bridge = mockBridge({ 1: LIGHTS[1] });
  await pairedController(bridge, { flashes: 5 }).flash();
  const puts = bridge.log.filter((r) => r.method === 'PUT').map((r) => r.body);
  assert.equal(puts.length, 10);
  puts.forEach((b, i) => {
    if (i % 2 === 0) assert.deepEqual([b.on, b.bri, b.xy], [true, 254, RED_XY], `hit ${i / 2}`);
  });
  puts.slice(1, -1).filter((_, i) => i % 2 === 0)
    .forEach((b) => assert.ok(b.bri < 254 && !b.xy && b.on === undefined, 'fade = dim red, stays on'));
  assert.equal(puts.at(-1).ct, 366); // finale fades straight back to the original
});

const T = (n) => Array.from({ length: n }, (_, i) => ({ id: String(i + 1), color: true, snapshot: { on: true, bri: 100, colormode: 'ct', ct: 300 } }));

test('choreography: pulses accelerate, finale is long, show ends at the requested time', () => {
  const tl = buildTimeline(T(1), { flashes: 5, durationMs: 4000 });
  const hits = tl.filter((e) => e.body.bri === 254).map((e) => e.at);
  assert.equal(hits.length, 5);
  const gaps = hits.slice(1).map((t, i) => t - hits[i]);
  for (let i = 1; i < gaps.length; i++) assert.ok(gaps[i] < gaps[i - 1], `pulse ${i} faster than ${i - 1}`);
  const finaleSlot = 4000 - hits.at(-1);
  assert.ok(finaleSlot > gaps.at(-1), 'finale slot is longer than the last fast pulse');
  // restore starts after the finale hit and its fade lands at ~T
  const restore = tl.at(-1);
  assert.equal(restore.body.ct, 300);
  assert.ok(Math.abs(restore.at + restore.body.transitiontime * 100 - 4000) <= 100);
});

test('choreography: with several lights every other one pulses in counter-phase, finale together', () => {
  const tl = buildTimeline(T(4), { flashes: 4, durationMs: 3000 });
  const hitsOf = (id) => tl.filter((e) => e.id === id && e.body.bri === 254).map((e) => e.at);
  const [a, b, c, d] = ['1', '2', '3', '4'].map(hitsOf);
  assert.deepEqual(a, c);
  assert.deepEqual(b, d);
  for (let i = 0; i < 3; i++) assert.ok(b[i] > a[i] && b[i] < a[i + 1], `pulse ${i}: B between A hits`);
  assert.equal(a.at(-1), b.at(-1), 'finale hits all lights at once');
});

test('choreography: a single light never gets a counter-phase offset', () => {
  const tl = buildTimeline(T(1), { flashes: 1, durationMs: 1000 });
  assert.equal(tl.length, 2);
  assert.equal(tl[0].at, 0);
  assert.equal(tl[1].body.ct, 300);
});

test('legacy flashMs config is dropped, durationMs defaults in', () => {
  const configPath = tmpConfig();
  fs.writeFileSync(configPath, JSON.stringify({ flashes: 3, flashMs: 300 }));
  const cfg = new HueController({ configPath, mdns: async () => [] }).getConfig();
  assert.equal(cfg.flashMs, undefined);
  assert.equal(cfg.durationMs, 2500);
  assert.equal(cfg.flashes, 3);
});

test('excluded lights are left alone', async () => {
  const bridge = mockBridge(LIGHTS);
  await pairedController(bridge, { excluded: ['1', '4'] }).flash();
  const touched = new Set(bridge.log.filter((r) => r.method === 'PUT').map((r) => r.pathname.split('/')[4]));
  assert.deepEqual(touched, new Set(['2', '3']));
});

test('overlapping swears coalesce into one flash (never snapshot our own red)', async () => {
  const bridge = mockBridge({ 1: LIGHTS[1] });
  const hue = pairedController(bridge, { durationMs: 80 });
  const a = hue.flash();
  const b = hue.flash();
  assert.equal(a, b);
  await a;
  assert.equal(bridge.log.filter((r) => r.method === 'GET').length, 1);
  assert.equal(bridge.lights[1].state.colormode, 'ct');
});

test('disabled → no requests; force (test button) still works', async () => {
  const bridge = mockBridge({ 1: LIGHTS[1] });
  const hue = pairedController(bridge, { enabled: false });
  assert.deepEqual(await hue.flash(), { skipped: 'disabled' });
  assert.equal(bridge.log.length, 0);
  assert.equal((await hue.flash({ force: true })).flashed, 1);
});

test('restore still happens if a blink step blows up mid-way', async () => {
  const bridge = mockBridge({ 1: LIGHTS[1] });
  const realFetch = bridge.fetch;
  let puts = 0;
  bridge.fetch = async (url, opts = {}) => {
    if (opts.method === 'PUT' && ++puts === 2) throw new Error('ECONNRESET');
    return realFetch(url, opts);
  };
  const hue = pairedController(bridge);
  await hue.flash();
  assert.equal(bridge.lights[1].state.ct, 366);
  assert.equal(bridge.lights[1].state.colormode, 'ct');
});

test('button-only pairing: bridge found via mDNS, no IP typed anywhere', async () => {
  const bridge = mockBridge(LIGHTS);
  const configPath = tmpConfig();
  const hue = new HueController({
    configPath,
    fetch: network({ '192.168.100.19': bridge }),
    mdns: async () => ['192.168.100.19'],
  });

  const found = await hue.discover();
  assert.deepEqual(found.map((b) => b.ip), ['192.168.100.19']);
  await assert.rejects(hue.pair(), (e) => e.code === 'link-button');
  bridge.linkPressed = true;
  const cfg = await hue.pair();
  assert.equal(cfg.paired, true);
  assert.equal(cfg.bridgeIp, '192.168.100.19');
  assert.equal(cfg.username, undefined, 'app key is never exposed to the renderer');
  assert.equal(cfg.bridgeId, undefined);
  const saved = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  assert.equal(saved.username, KEY);
  assert.equal(saved.bridgeId, bridge.id);
});

test('two bridges in the house → the one whose button gets pressed wins', async () => {
  const a = mockBridge(LIGHTS, 'AAAAAAAAAAAAAAAA');
  const b = mockBridge(LIGHTS, 'BBBBBBBBBBBBBBBB');
  const hue = new HueController({
    configPath: tmpConfig(),
    fetch: network({ '10.0.0.10': a, '10.0.0.11': b }),
    mdns: async () => ['10.0.0.10', '10.0.0.11'],
  });
  await hue.discover();
  b.linkPressed = true;
  const cfg = await hue.pair();
  assert.equal(cfg.bridgeIp, '10.0.0.11');
});

test('discovery: mDNS + cloud merged, deduped by bridge id, non-Hue junk dropped', async () => {
  const bridge = mockBridge(LIGHTS);
  const hue = new HueController({
    configPath: tmpConfig(),
    fetch: network({ '10.0.0.2': bridge }, { cloud: ['10.0.0.2', '10.0.0.99'] }),
    mdns: async () => ['10.0.0.2', '10.0.0.50'],
  });
  const found = await hue.discover();
  assert.equal(found.length, 1);
  assert.equal(found[0].id, bridge.id);
});

test('no bridge anywhere → friendly not-found error', async () => {
  const hue = new HueController({ configPath: tmpConfig(), fetch: network({}), mdns: async () => [] });
  await assert.rejects(hue.discover(), (e) => e.code === 'not-found');
});

test('hidden manual-IP fallback still works when multicast is blocked', async () => {
  const bridge = mockBridge(LIGHTS);
  let mdnsCalled = false;
  const hue = new HueController({
    configPath: tmpConfig(),
    fetch: network({ '10.1.1.5': bridge }),
    mdns: async () => { mdnsCalled = true; return []; },
  });
  const found = await hue.discover({ manualIp: '10.1.1.5' });
  assert.equal(found[0].ip, '10.1.1.5');
  assert.equal(mdnsCalled, false);
});

test('router gave the bridge a new IP → found again by id, flash still works', async () => {
  const bridge = mockBridge({ 1: LIGHTS[1] });
  const configPath = tmpConfig();
  fs.writeFileSync(configPath, JSON.stringify({
    enabled: true, bridgeIp: '192.168.1.20', bridgeId: bridge.id, username: KEY, durationMs: 30,
  }));
  const hue = new HueController({
    configPath,
    fetch: network({ '192.168.1.57': bridge }),   // old .20 is dead now
    mdns: async () => ['192.168.1.57'],
  });
  const res = await hue.flash();
  assert.equal(res.flashed, 1);
  assert.equal(JSON.parse(fs.readFileSync(configPath, 'utf8')).bridgeIp, '192.168.1.57');
  assert.equal(bridge.lights[1].state.ct, 366);
});

test('relocate never jumps to a different bridge', async () => {
  const other = mockBridge({ 1: LIGHTS[1] }, 'FFFFFFFFFFFFFFFF');
  const configPath = tmpConfig();
  fs.writeFileSync(configPath, JSON.stringify({
    enabled: true, bridgeIp: '192.168.1.20', bridgeId: 'AAAAAAAAAAAAAAAA', username: KEY, durationMs: 30,
  }));
  const hue = new HueController({ configPath, fetch: network({ '192.168.1.30': other }), mdns: async () => ['192.168.1.30'] });
  await assert.rejects(hue.flash(), (e) => e.code === 'unreachable');
  assert.equal(other.log.filter((r) => r.method === 'PUT').length, 0);
});

test('bad key surfaces as unauthorized', async () => {
  const bridge = mockBridge(LIGHTS);
  const hue = pairedController(bridge, { username: 'nope' });
  await assert.rejects(hue.listLights(), (e) => e.code === 'unauthorized');
});

test('listLights reports colour capability, reachability and selection', async () => {
  const bridge = mockBridge(LIGHTS);
  const lights = await pairedController(bridge, { excluded: ['3'] }).listLights();
  const byId = Object.fromEntries(lights.map((l) => [l.id, l]));
  assert.equal(byId[1].color, true);
  assert.equal(byId[3].color, false);
  assert.equal(byId[3].selected, false);
  assert.equal(byId[5].reachable, false);
});
