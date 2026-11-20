import { Detector } from './detector.js';
import { DEFAULT_STEMS } from './base-detector.js';
import { formatNumber, isEnglish, setLanguage, t } from './i18n.js';
import { AudioCapture } from './audio-capture.js';
import { Buzzer } from './buzz.js';
import { Cosmos } from './visuals/cosmos.js';
import { Fireworks } from './visuals/fireworks.js';
import { Meters } from './visuals/meters.js';
import { HueUI } from './hue-ui.js';

const $ = (id) => document.getElementById(id);

const ui = {
  language: $('language'),
  statusDot: $('status-dot'),
  statusText: $('status-text'),
  bootMsg: $('boot-msg'),
  toggle: $('toggle'),
  test: $('test'),
  cooldown: $('cooldown'),
  cooldownOut: $('cooldown-out'),
  volume: $('volume'),
  volumeOut: $('volume-out'),
  triggers: $('triggers'),
  applyTriggers: $('apply-triggers'),
  count: $('count'),
  lastWord: $('last-word'),
  rejectedWord: $('rejected-word'),
  threshold: $('threshold'),
  thresholdOut: $('threshold-out'),
  instant: $('instant'),
  partial: $('partial'),
  sinceLast: $('since-last'),
  hit: $('hit'),
  hitWord: $('hit-word'),
  dial: $('dial'),
  // settings modal
  openSettings: $('open-settings'),
  closeSettings: $('close-settings'),
  settings: $('settings'),
  setDevice: $('set-device'),
  refreshDevices: $('refresh-devices'),
  micGain: $('mic-gain'),
  micGainOut: $('mic-gain-out'),
  micAgc: $('mic-agc'),
  setNs: $('set-ns'),
  setEc: $('set-ec'),
  registerTier: $('register-tier'),
  registerPct: $('register-pct'),
  registerUkurw: $('register-ukurw'),
  registerSwears: $('register-swears'),
  registerTotal: $('register-total'),
  registerFill: $('register-fill'),
};

// --- visuals (start immediately so the cosmos is alive while the model loads)
const cosmos = new Cosmos($('cosmos'));
const fireworks = new Fireworks($('fx'));

// --- core
let language = localStorage.getItem('language') === 'en' ? 'en' : 'pl';
const triggers = {
  pl: DEFAULT_STEMS.join(', '),
  en: 'fuck, shit, bitch, asshole, goddamn, bastard',
};
const triggerDrafts = { ...triggers };
let detector = null;

setLanguage(language);
ui.language.value = language;
ui.triggers.value = triggerDrafts[language];

const audio = new AudioCapture();
const buzzer = new Buzzer();
const hue = new HueUI();
const meters = new Meters($('spectrum'), $('scope'), () => audio.analyser);

let swearCount = 0;
let lastSwearAt = performance.now();   // "clean since" timer baseline

// ---------- conversation-level meter (cumulative purity) ----------
// Measured continuously since the app launched: how dirty is the whole
// conversation? We accumulate every recognized word (denominator) and the
// swears among them (numerator), then express the ratio two ways — a plain
// percentage and the playful "mikrokurwy na słowo" unit (1 kurwa = 1e6 µkurw).
// The exact number is deliberately rough, not science.
let totalWords = 0;     // all recognized words since launch
let totalSwears = 0;    // swear words among them
const REG_TIERS = [
  { min: 0,  name: 'tier0',     color: '#2cffe1' }, // < 1%  — czysto, kulturalnie
  { min: 1,  name: 'tier1', color: '#7cff6b' }, // 1–3%
  { min: 3,  name: 'tier2',   color: '#ffd23c' }, // 3–7%
  { min: 7,  name: 'tier3', color: '#ff9a3c' }, // 7–15%
  { min: 15, name: 'tier4',   color: '#ff2c4d' }, // ≥ 15% — dno, czysty rynsztok
];
const REG_FULL_PCT = 20;               // % of swears that fills the bar to 100%

function updateRegister() {
  const ratio = totalWords > 0 ? totalSwears / totalWords : 0;
  const pct = ratio * 100;
  const ukurw = ratio * 1e6;           // µkurw / słowo
  let tier = REG_TIERS[0];
  for (const t of REG_TIERS) if (pct >= t.min) tier = t;

  ui.registerTier.textContent = t(tier.name);
  ui.registerTier.style.color = tier.color;
  ui.registerTier.style.textShadow = `0 0 18px ${tier.color}`;
  ui.registerPct.textContent = formatNumber(pct, 1);
  ui.registerUkurw.textContent = formatNumber(Math.round(ukurw));
  ui.registerSwears.textContent = formatNumber(totalSwears);
  ui.registerTotal.textContent = formatNumber(totalWords);
  ui.registerFill.style.width = Math.min(100, (pct / REG_FULL_PCT) * 100) + '%';
  ui.registerFill.style.background = tier.color;
}

function fmtElapsed(ms) {
  let s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (d > 0) return `${d}d ${pad(h)}:${pad(m)}:${pad(s)}`;
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}

// ---------- status helpers ----------
function setStatus(state, text) {
  ui.statusDot.className = 'dot ' + (state || '');
  ui.statusText.textContent = text;
}

// ---------- detection reaction ----------
function reactToSwear(word, conf) {
  swearCount++;
  lastSwearAt = performance.now();    // reset the "clean since" timer
  ui.count.textContent = formatNumber(swearCount);
  ui.lastWord.textContent =
    word + (typeof conf === 'number' ? ` (${Math.round(conf * 100)}%)` : '');

  buzzer.buzz();
  hue.onSwear();                      // 🚨 real-world red alert (if armed)
  cosmos.shockwave();
  fireworks.blast();

  ui.hitWord.textContent = word;
  ui.hit.classList.remove('show');
  void ui.hit.offsetWidth;            // restart animation
  ui.hit.classList.add('show');

  document.body.classList.remove('shake');
  void document.body.offsetWidth;
  document.body.classList.add('shake');
}

function wireDetector(d) {
  d.addEventListener('swear', (e) => reactToSwear(e.detail.word, e.detail.conf));
  d.addEventListener('partial', (e) => {
    ui.partial.textContent = e.detail.text || '—';
  });
  d.addEventListener('rejected', (e) => {
    // Near-miss below the confidence threshold — surfaced so the user can tune.
    ui.rejectedWord.textContent = `${e.detail.word} (${Math.round(e.detail.conf * 100)}%)`;
  });
  d.addEventListener('words', (e) => {
    // Cumulative purity counters — feed the conversation-level meter.
    totalWords += e.detail.total;
    totalSwears += e.detail.swears;
    updateRegister();
  });
}
updateRegister();

// ---------- dial (level meter) ----------
const dctx = ui.dial.getContext('2d');
function drawDial() {
  const W = ui.dial.width, H = ui.dial.height;
  const cx = W / 2, cy = H / 2, r = 92;
  const level = audio.running ? audio.getLevel() : 0;
  cosmos.setLevel(level);

  ui.sinceLast.textContent = fmtElapsed(performance.now() - lastSwearAt);

  dctx.clearRect(0, 0, W, H);
  // track
  dctx.lineWidth = 14;
  dctx.strokeStyle = 'rgba(255,255,255,0.07)';
  dctx.beginPath();
  dctx.arc(cx, cy, r, 0.75 * Math.PI, 2.25 * Math.PI);
  dctx.stroke();
  // value arc
  const end = 0.75 * Math.PI + level * 1.5 * Math.PI;
  const grad = dctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#2cffe1');
  grad.addColorStop(0.6, '#b06bff');
  grad.addColorStop(1, '#ff2c4d');
  dctx.strokeStyle = grad;
  dctx.shadowBlur = 18;
  dctx.shadowColor = '#b06bff';
  dctx.beginPath();
  dctx.arc(cx, cy, r, 0.75 * Math.PI, end);
  dctx.stroke();
  dctx.shadowBlur = 0;
  // center text
  dctx.fillStyle = '#e9e3ff';
  dctx.font = '700 30px Segoe UI';
  dctx.textAlign = 'center';
  dctx.textBaseline = 'middle';
  dctx.fillText(Math.round(level * 100) + '%', cx, cy - 6);
  dctx.font = '10px Segoe UI';
  dctx.fillStyle = '#8d83b8';
  dctx.fillText(t('input'), cx, cy + 20);

  requestAnimationFrame(drawDial);
}
drawDial();

// ---------- controls ----------
function parseTriggers(value) {
  return value.split(/[,\n]/).map((word) => word.trim()).filter(Boolean);
}

ui.applyTriggers.addEventListener('click', () => {
  triggers[language] = ui.triggers.value;
  const list = parseTriggers(triggers[language]);
  detector?.setStems(list);
  ui.bootMsg.textContent = isEnglish()
    ? `Triggers updated (${list.length}).`
    : `Wyzwalacze zaktualizowane (${list.length}).`;
});

function updateListeningButton() {
  ui.toggle.textContent = t(audio.running ? 'stop' : 'start');
  ui.toggle.classList.toggle('live', audio.running);
}

ui.toggle.addEventListener('click', async () => {
  ui.toggle.disabled = ui.language.disabled = true;
  try {
    await buzzer.resume();
    if (audio.running) {
      await audio.stop();
      setStatus('ready', t('stopped'));
    } else {
      await audio.start((samples, sr) => detector.accept(samples, sr));
      detector.setSampleRate(audio.sampleRate);
      setStatus('live', t('listening'));
    }
  } catch (err) {
    setStatus('', `${t('micError')} ${err.message}`);
  } finally {
    updateListeningButton();
    ui.toggle.disabled = ui.language.disabled = false;
  }
});

ui.test.addEventListener('click', async () => {
  await buzzer.resume();
  reactToSwear('TEST');
});

ui.threshold.addEventListener('input', () => {
  const v = +ui.threshold.value;
  ui.thresholdOut.textContent = Math.round(v * 100) + '%';
  detector?.setMatchThreshold(v);
});

ui.instant.addEventListener('change', () => detector?.setInstant(ui.instant.checked));

ui.cooldown.addEventListener('input', () => {
  const ms = +ui.cooldown.value;
  ui.cooldownOut.textContent = ms + ' ms';
  detector?.setCooldown(ms);
});

ui.volume.addEventListener('input', () => {
  const v = +ui.volume.value;
  ui.volumeOut.textContent = Math.round(v * 100) + '%';
  buzzer.setVolume(v);
});

// ---------- settings modal ----------
async function populateDevices() {
  let devices = await audio.listDevices();
  // Labels are blank until mic permission is granted at least once. Trigger a
  // transient permission prompt so the dropdown is meaningful.
  if (devices.length && devices.every((d) => !d.label) && !audio.running) {
    try {
      const tmp = await navigator.mediaDevices.getUserMedia({ audio: true });
      tmp.getTracks().forEach((t) => t.stop());
      devices = await audio.listDevices();
    } catch { /* user denied — keep generic labels */ }
  }
  ui.setDevice.replaceChildren(
    new Option(t('defaultDevice'), ''),
    ...devices.map((d) => new Option(d.label || t('microphone'), d.deviceId)),
  );
  ui.setDevice.value = audio.settings.deviceId;
}

function openSettings() {
  // reflect current settings into the controls (AGC lives on the main screen)
  ui.setNs.checked = audio.settings.noiseSuppression;
  ui.setEc.checked = audio.settings.echoCancellation;
  ui.settings.classList.add('open');
  populateDevices();
}
function closeSettings() { ui.settings.classList.remove('open'); }

ui.openSettings.addEventListener('click', openSettings);
ui.closeSettings.addEventListener('click', closeSettings);
ui.settings.addEventListener('click', (e) => { if (e.target === ui.settings) closeSettings(); });

ui.refreshDevices.addEventListener('click', populateDevices);

ui.micGain.addEventListener('input', () => {
  const v = +ui.micGain.value;
  ui.micGainOut.textContent = formatNumber(v, 2) + '×';
  audio.setGain(v);           // live, no restart
});

// Device / filter changes need a stream restart to take effect.
async function applyAudioConstraints() {
  audio.applySettings({
    deviceId: ui.setDevice.value,
    autoGainControl: ui.micAgc.checked,
    noiseSuppression: ui.setNs.checked,
    echoCancellation: ui.setEc.checked,
  });
  if (audio.running) {
    try {
      await audio.restart();
      detector?.setSampleRate(audio.sampleRate);
    } catch (err) {
      updateListeningButton();
      setStatus('', `${t('audioError')} ${err.message}`);
    }
  }
}
ui.setDevice.addEventListener('change', applyAudioConstraints);
ui.micAgc.addEventListener('change', applyAudioConstraints);
ui.setNs.addEventListener('change', applyAudioConstraints);
ui.setEc.addEventListener('change', applyAudioConstraints);

// Reflect the initial AGC state (main screen control).
ui.micAgc.checked = audio.settings.autoGainControl;

// Keep the current recognizer fed until the replacement is ready.
async function loadLanguage(nextLanguage) {
  ui.language.disabled = ui.toggle.disabled = true;
  setStatus('loading', t('loadingModel'));
  ui.bootMsg.textContent = t('loadingModel');
  const next = new Detector();
  try {
    const bytes = await window.sd.readModel(nextLanguage);
    const probe = new AudioContext();
    const sampleRate = probe.sampleRate;
    await probe.close();
    await next.load(bytes, sampleRate);
    if (audio.running) next.setSampleRate(audio.sampleRate);
  } catch (err) {
    next.dispose();
    console.error(err);
    setStatus('', t('modelError'));
    ui.bootMsg.textContent = t('modelError');
    ui.language.value = language;
    ui.language.disabled = false;
    ui.toggle.disabled = !detector;
    return;
  }

  next.setStems(parseTriggers(triggers[nextLanguage]));
  next.setMatchThreshold(+ui.threshold.value);
  next.setInstant(ui.instant.checked);
  next.setCooldown(+ui.cooldown.value);
  wireDetector(next);
  detector?.dispose();
  detector = next;

  triggerDrafts[language] = ui.triggers.value;
  language = nextLanguage;
  localStorage.setItem('language', language);
  setLanguage(language);
  ui.triggers.value = triggerDrafts[language];
  ui.partial.textContent = ui.lastWord.textContent = ui.rejectedWord.textContent = '—';
  ui.count.textContent = formatNumber(swearCount);
  ui.micGainOut.textContent = formatNumber(+ui.micGain.value, 2) + '×';
  updateRegister();
  updateListeningButton();
  hue.updateLanguage();
  setStatus(audio.running ? 'live' : 'ready', t(audio.running ? 'listening' : 'ready'));
  ui.bootMsg.textContent = t('modelReady');
  ui.language.disabled = ui.toggle.disabled = false;
}

ui.language.addEventListener('change', () => loadLanguage(ui.language.value));
loadLanguage(language);
