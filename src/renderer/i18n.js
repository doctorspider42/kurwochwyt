const copy = {
  tag: ["offline · vosk · radar przekleństw", "offline · vosk · real-time profanity radar"],
  initializing: ["Inicjalizacja…", "Initializing…"],
  level: ["POZIOM", "LEVEL"],
  micGain: ["Wzmocnienie mikrofonu (gain)", "Microphone gain"],
  agc: ["Auto-gain (AGC)", "Auto gain (AGC)"],
  hitCount: ["ŚWIĘTOŚCI ZBEZCZESZCZONYCH", "SACRED THINGS DESECRATED"],
  cleanSince: ["CZYSTO OD", "CLEAN FOR"],
  sessionLevel: ["POZIOM ROZMOWY (CAŁA SESJA)", "CONVERSATION LEVEL (SESSION)"],
  swearRate: ["% przekleństw ·", "% swearing ·"],
  swearUnit: ["µkurw/słowo", "µkurw/word"],
  wordUnit: [" słów", " words"],
  last: ["ostatnio:", "latest:"],
  rejected: ["odrzucone:", "rejected:"],
  spectrum: ["ANALIZA WIDMOWA", "SPECTRUM ANALYZER"],
  scope: ["OSCYLOSKOP", "OSCILLOSCOPE"],
  transcript: ["nasłuch:", "transcript:"],
  controls: ["STEROWANIE", "CONTROLS"],
  start: ["▶ START NASŁUCHU", "▶ START LISTENING"],
  instant: ["⚡ Reaguj natychmiast (nie czekaj na koniec zdania)", "⚡ React instantly (before the end of the sentence)"],
  threshold: ["Siła dopasowania (próg pewności — tryb dokładny)", "Match confidence (accurate mode)"],
  cooldown: ["Odstęp między trafieniami (cooldown)", "Time between hits (cooldown)"],
  buzzVolume: ["Głośność brzęku", "Buzzer volume"],
  testFx: ["🔊 Testuj brzęk + fajerwerki", "🔊 Test buzzer + fireworks"],
  triggers: ["Rdzenie-wyzwalacze (po przecinku)", "Trigger stems (comma-separated)"],
  apply: ["Zastosuj", "Apply"],
  audioSettings: ["⚙ USTAWIENIA AUDIO", "⚙ AUDIO SETTINGS"],
  audioSource: ["Źródło dźwięku (mikrofon)", "Audio source (microphone)"],
  filters: ["Filtry mikrofonu", "Microphone filters"],
  noise: ["Redukcja szumu (może gubić mowę)", "Noise suppression (may drop speech)"],
  echo: ["Redukcja echa", "Echo cancellation"],
  audioHint: ["Zmiana źródła lub filtrów restartuje nasłuch automatycznie. Wzmocnienie działa na żywo.", "Changing the source or filters restarts listening. Gain changes take effect live."],
  hueConnect: ["🔗 POŁĄCZ Z HUE", "🔗 CONNECT TO HUE"],
  hueDisconnect: ["✕ Rozłącz", "✕ Disconnect"],
  pressStart: ["Naciśnij", "Press the"],
  pressButton: ["okrągły przycisk", "round button"],
  pressEnd: ["na mostku Hue", "on the Hue Bridge"],
  hueSetup: ["Kliknij, a potem naciśnij przycisk na mostku. Apka sama znajdzie mostek w sieci.", "Click Connect, then press the button on your bridge. The app finds the bridge on your network."],
  manual: ["Nie znajduje mostka?", "Can’t find your bridge?"],
  connect: ["Połącz", "Connect"],
  ipHint: ["IP znajdziesz w aplikacji Hue → Ustawienia → Mostki Hue → ⓘ.", "Find the IP in the Hue app → Settings → Hue Bridges → ⓘ."],
  flashEnabled: ["🚨 Mrugaj światłami na czerwono przy każdym przekleństwie", "🚨 Flash lights red on every swear"],
  flashLights: ["Światła do mrugania", "Lights to flash"],
  refresh: ["⟳ odśwież", "⟳ refresh"],
  pairFirst: ["Sparuj mostek, żeby zobaczyć światła.", "Pair a bridge to see your lights."],
  flashCount: ["Liczba mrugnięć", "Number of flashes"],
  flashDuration: ["Czas całego mrugania", "Total flash duration"],
  flashTest: ["🚨 Testuj mruganie", "🚨 Test flashes"],
  hueHint: ["Po alarmie światła wracają do swojego stanu. Aplikacja steruje mostkiem przez sieć lokalną.", "After the alert, lights return to their previous state. The app controls the bridge over your local network."],
  settings: ["Ustawienia", "Settings"],
  close: ["Zamknij", "Close"],
  refreshList: ["Odśwież listę", "Refresh list"],
  forgetBridge: ["Zapomnij ten mostek", "Forget this bridge"],
  bridgeIp: ["IP mostka, np. 192.168.1.23", "Bridge IP, e.g. 192.168.1.23"],
  language: ["Język interfejsu i rozpoznawania mowy", "Interface and speech recognition language"],
  loadingModel: ["Ładowanie modelu Vosk…", "Loading the Vosk model…"],
  modelError: ["Nie udało się załadować modelu Vosk.", "Could not load the Vosk model."],
  modelReady: ["Vosk gotowy. Oba modele działają offline.", "Vosk is ready. Both models run offline."],
  ready: ["Gotowy — kliknij START", "Ready — click START"],
  listening: ["NASŁUCH AKTYWNY 👂", "LISTENING 👂"],
  stop: ["■ STOP", "■ STOP"],
  stopped: ["Zatrzymano", "Stopped"],
  micError: ["Błąd mikrofonu:", "Microphone error:"],
  audioError: ["Błąd zmiany audio:", "Could not change audio settings:"],
  defaultDevice: ["Domyślny systemowy", "System default"],
  microphone: ["Mikrofon", "Microphone"],
  input: ["WEJŚCIE", "INPUT"],
  tier0: ["WYSOKI", "POSH"],
  tier1: ["KULTURALNY", "CIVIL"],
  tier2: ["SWOBODNY", "CASUAL"],
  tier3: ["PODWÓRKOWY", "LOCKER ROOM"],
  tier4: ["RYNSZTOK", "GUTTER"],
  hueConnected: ["✅ POŁĄCZONO Z HUE", "✅ CONNECTED TO HUE"],
  hueArmed: ["uzbrojone 🚨", "armed 🚨"],
  hueOff: ["wyłączone", "off"],
  hueUnpaired: ["nie sparowano", "not paired"],
  hueRemembered: ["Mostek zapamiętany. Apka znajdzie go nawet po zmianie adresu.", "Bridge saved. The app will find it even if its address changes."],
  hueSearching: ["🔍 Szukam mostka w Twojej sieci…", "🔍 Searching your network for a bridge…"],
  hueTooFast: ["Lampy mogą nie nadążyć. Daj więcej czasu albo zmniejsz liczbę mrugnięć.", "Lights may struggle to keep up. Increase the duration or use fewer flashes."],
  huePace: ["Pulsy przyspieszają, a na koniec lampy razem walą czerwienią i wracają do swojego stanu.", "Pulses speed up. All lights flash red together for the finale, then return to their previous state."],
  hueTimedOut: ["Minęło 30 s. Kliknij „Połącz” i wciśnij przycisk na mostku.", "30 seconds are up. Click Connect and press the button on the bridge."],
  hueNeedPair: ["Najpierw sparuj mostek.", "Pair a bridge first."],
  hueLoadingLights: ["Wczytuję światła…", "Loading lights…"],
  hueNoLights: ["Mostek nie ma żadnych świateł.", "The bridge has no lights."],
  hueColor: ["🎨 kolor", "🎨 color"],
  hueWhite: ["⚪ biała", "⚪ white"],
  hueBridge: ["mostkiem Hue", "Hue Bridge"],
  hueFlashError: ["Mruganie nie wyszło.", "Could not flash the lights."],
  hueError: ["Błąd mostka Hue.", "Hue Bridge error."],
  hueNotFound: ["Nie widać mostka Hue. Sprawdź, czy komputer i mostek są w tej samej sieci.", "Hue Bridge not found. Check that the computer and bridge are on the same network."],
  hueUnreachable: ["Mostek Hue nie odpowiada.", "The Hue Bridge is unreachable."],
  hueUnauthorized: ["Mostek odrzucił klucz. Sparuj go ponownie.", "The bridge rejected the key. Pair it again."],
  hueLinkButton: ["Naciśnij przycisk na mostku Hue.", "Press the button on the Hue Bridge."],
};

export function setLanguage(language) {
  document.documentElement.lang = language;
  for (const el of document.querySelectorAll('[data-copy]')) {
    el.textContent = t(el.dataset.copy);
  }
  for (const [key, attribute] of [['title', 'title'], ['placeholder', 'placeholder'], ['label', 'aria-label']]) {
    for (const el of document.querySelectorAll(`[data-${key}]`)) {
      el.setAttribute(attribute, t(el.dataset[key]));
    }
  }
}

export function isEnglish() {
  return document.documentElement.lang === 'en';
}

export function t(key) {
  return copy[key][isEnglish() ? 1 : 0];
}

export function formatNumber(value, digits = 0) {
  return value.toLocaleString(isEnglish() ? 'en-US' : 'pl-PL', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}
