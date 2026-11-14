// Philips Hue settings modal + the "flash on swear" hook.
// All bridge IO happens in the main process (window.sd.hue → IPC); this module
// only drives the UI and forwards swear events.

const PAIR_TIMEOUT_MS = 30_000;
const PAIR_POLL_MS = 1_500;

export class HueUI {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.api = window.sd?.hue;
    this.el = {
      open: $('open-hue'),
      close: $('close-hue'),
      modal: $('hue'),
      led: $('hue-led'),
      enabled: $('hue-enabled'),
      ip: $('hue-ip'),
      pairIp: $('hue-pair-ip'),
      manual: $('hue-manual'),
      pair: $('hue-pair'),
      unpair: $('hue-unpair'),
      press: $('hue-press'),
      countdown: $('hue-countdown'),
      status: $('hue-status'),
      refresh: $('hue-refresh'),
      lights: $('hue-lights'),
      flashes: $('hue-flashes'),
      flashesOut: $('hue-flashes-out'),
      duration: $('hue-duration'),
      durationOut: $('hue-duration-out'),
      pace: $('hue-pace'),
      test: $('hue-test'),
    };
    this.config = null;
    this.pairing = false;
    if (!this.api) {
      this.el.open.hidden = true;
      return;
    }
    this.bind();
    this.refreshConfig();
  }

  // ---------- public: called by the orchestrator on every detected swear ----------
  onSwear() {
    if (!this.config?.enabled || !this.config?.paired) return;
    this.blinkLed();
    // Fire-and-forget: a slow bridge must never delay the on-screen reaction.
    this.api.flash().then((r) => {
      if (!r.ok) this.setStatus(`Mruganie nie wyszło: ${r.error}`, 'err');
    });
  }

  // ---------- wiring ----------
  bind() {
    const { el } = this;
    el.open.addEventListener('click', () => this.openModal());
    el.close.addEventListener('click', () => this.closeModal());
    el.modal.addEventListener('click', (e) => { if (e.target === el.modal) this.closeModal(); });

    el.enabled.addEventListener('change', () => this.patch({ enabled: el.enabled.checked }));
    el.pair.addEventListener('click', () => this.connect());
    el.pairIp.addEventListener('click', () => this.connect(el.ip.value.trim()));
    el.ip.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.connect(el.ip.value.trim()); });
    el.unpair.addEventListener('click', async () => {
      const r = await this.api.unpair();
      if (r.ok) this.applyConfig(r.data);
      this.renderLights();
    });
    el.refresh.addEventListener('click', (e) => { e.preventDefault(); this.renderLights(); });

    el.flashes.addEventListener('input', () => this.renderTiming());
    el.flashes.addEventListener('change', () => this.patch({ flashes: +el.flashes.value }));
    el.duration.addEventListener('input', () => this.renderTiming());
    el.duration.addEventListener('change', () => this.patch({ durationMs: +el.duration.value }));

    el.test.addEventListener('click', async () => {
      el.test.disabled = true;
      this.blinkLed();
      const r = await this.api.flash({ force: true });
      el.test.disabled = false;
      if (!r.ok) return this.setStatus(r.error, 'err');
      if (r.data?.skipped === 'not-paired') return this.setStatus('Najpierw sparuj mostek.', 'err');
      this.setStatus(`Zamrugano ${r.data?.flashed ?? 0} świateł i przywrócono ich stan.`, 'ok');
    });
  }

  openModal() {
    this.el.modal.classList.add('open');
    this.renderLights();
  }
  closeModal() { this.el.modal.classList.remove('open'); }

  // ---------- config ----------
  async refreshConfig() {
    const r = await this.api.getConfig();
    if (r.ok) this.applyConfig(r.data);
  }

  async patch(p) {
    const r = await this.api.setConfig(p);
    if (r.ok) this.applyConfig(r.data);
    else this.setStatus(r.error, 'err');
    return r;
  }

  applyConfig(c) {
    this.config = c;
    const { el } = this;
    el.enabled.checked = c.enabled;
    el.enabled.disabled = !c.paired;
    el.test.disabled = !c.paired;
    el.flashes.value = c.flashes;
    el.duration.value = c.durationMs;
    this.renderTiming();
    el.unpair.hidden = !c.paired;
    el.pair.textContent = c.paired ? '✅ POŁĄCZONO Z HUE' : '🔗 POŁĄCZ Z HUE';
    el.pair.classList.toggle('paired', c.paired);
    el.manual.hidden = c.paired;
    el.led.classList.toggle('paired', c.paired);
    el.led.classList.toggle('armed', c.paired && c.enabled);
    el.open.title = c.paired
      ? `Philips Hue — ${c.enabled ? 'uzbrojone 🚨' : 'wyłączone'} (${c.bridgeIp})`
      : 'Philips Hue — nie sparowano';
    if (!this.pairing) {
      this.setStatus(
        c.paired
          ? 'Mostek zapamiętany — nawet jak zmieni adres w sieci, apka sama go znajdzie.'
          : 'Kliknij, a potem naciśnij przycisk na mostku. Apka sama znajdzie mostek w sieci.',
        c.paired ? 'ok' : '',
      );
    }
  }

  /** Live slider labels + a heads-up when pulses get faster than Zigbee likes. */
  renderTiming() {
    const { el } = this;
    const n = +el.flashes.value;
    const ms = +el.duration.value;
    el.flashesOut.textContent = n + '×';
    el.durationOut.textContent = (ms / 1000).toFixed(1).replace('.', ',') + ' s';
    const avg = ms / n;
    el.pace.classList.toggle('err', avg < 250);
    el.pace.textContent = avg < 250
      ? `≈ ${Math.round(avg)} ms na mrugnięcie — za szybko, lampy mogą nie nadążyć. Daj więcej czasu albo mniej mrugnięć.`
      : `≈ ${Math.round(avg)} ms na mrugnięcie. Pulsy przyspieszają jak alarm, przy kilku lampach grają w kontrfazie, `
        + 'a na koniec wszystkie razem walą czerwienią i płynnie wracają do swojego stanu.';
  }

  setStatus(text, kind = '') {
    this.el.status.textContent = text;
    this.el.status.className = 'hint ' + kind;
  }

  blinkLed() {
    const led = this.el.led;
    led.classList.remove('blink');
    void led.offsetWidth;
    led.classList.add('blink');
  }

  // ---------- discovery / pairing ----------
  /**
   * The whole setup: find bridge(s) on the LAN, then wait for the physical
   * push-link button. `manualIp` is only used by the hidden fallback.
   */
  async connect(manualIp) {
    if (this.pairing) return;
    const { el } = this;
    this.pairing = true;
    el.pair.disabled = el.pairIp.disabled = true;
    let tick;
    try {
      this.setStatus('🔍 Szukam mostka w Twojej sieci…', 'wait');
      const found = await this.api.discover(manualIp ? { manualIp } : undefined);
      if (!found.ok) {
        if (!manualIp) el.manual.open = true;
        return this.setStatus(found.error, 'err');
      }
      const n = found.data.length;
      this.setStatus(n > 1 ? `Widzę ${n} mostki — naciśnij przycisk na tym, którego chcesz użyć.` : `Znaleziono: ${found.data[0].name}.`, 'ok');

      const deadline = Date.now() + PAIR_TIMEOUT_MS;
      const showLeft = () => { el.countdown.textContent = Math.max(0, Math.ceil((deadline - Date.now()) / 1000)); };
      showLeft();
      el.press.hidden = false;
      tick = setInterval(showLeft, 250);

      while (Date.now() < deadline) {
        const r = await this.api.pair();
        if (r.ok) {
          // Pairing is a clear "I want this" — arm the red alert right away.
          await this.patch({ enabled: true });
          this.setStatus(`Połączono z ${r.data.bridgeName || 'mostkiem Hue'}! 🎉 Mruganie uzbrojone.`, 'ok');
          el.manual.open = false;
          this.renderLights();
          return;
        }
        if (r.code !== 'link-button') return this.setStatus(r.error, 'err');
        await new Promise((res) => setTimeout(res, PAIR_POLL_MS));
      }
      this.setStatus('Nie wciśnięto przycisku na mostku w ciągu 30 s. Kliknij „Połącz" jeszcze raz.', 'err');
    } finally {
      clearInterval(tick);
      el.press.hidden = true;
      this.pairing = false;
      el.pair.disabled = el.pairIp.disabled = false;
    }
  }

  // ---------- lights ----------
  async renderLights() {
    const box = this.el.lights;
    if (!this.config?.paired) {
      box.innerHTML = '<span class="hint">Sparuj mostek, żeby zobaczyć światła.</span>';
      return;
    }
    box.innerHTML = '<span class="hint">Wczytuję światła…</span>';
    const r = await this.api.lights();
    if (!r.ok) {
      box.innerHTML = '';
      const msg = document.createElement('span');
      msg.className = 'hint';
      msg.textContent = r.error;
      box.append(msg);
      return;
    }
    box.innerHTML = '';
    if (!r.data.length) {
      box.innerHTML = '<span class="hint">Mostek nie ma żadnych świateł.</span>';
      return;
    }
    for (const l of r.data) {
      const row = document.createElement('label');
      row.className = 'check' + (l.reachable ? '' : ' off');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = l.selected;
      cb.dataset.id = l.id;
      cb.addEventListener('change', () => this.saveSelection());
      const name = document.createElement('span');
      name.textContent = l.name;
      const meta = document.createElement('span');
      meta.className = 'meta';
      meta.textContent = (l.color ? '🎨 kolor' : '⚪ biała') + (l.reachable ? '' : ' · offline');
      row.append(cb, name, meta);
      box.append(row);
    }
  }

  saveSelection() {
    const excluded = [...this.el.lights.querySelectorAll('input[type=checkbox]')]
      .filter((cb) => !cb.checked)
      .map((cb) => cb.dataset.id);
    this.patch({ excluded });
  }
}
