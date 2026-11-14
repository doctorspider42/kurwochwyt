<div align="center">

<img src="assets/icon.svg" width="120" alt="Kurwochwyt logo" />

# ☄ KURWOCHWYT

**Realtime, w 100% offline radar przekleństw.**
Słucha mikrofonu, a gdy padnie „kurwa" — odpala złowieszczy brzęk, fajerwerki, kosmiczną szok-falę
i (nowość!) **mruga Ci światłami Philips Hue na czerwono**. Potem grzecznie przywraca je do stanu sprzed grzechu.

[![Electron](https://img.shields.io/badge/Electron-45-47848F?logo=electron&logoColor=white)](https://www.electronjs.org/)
[![Node](https://img.shields.io/badge/Node-26_LTS-5FA04E?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Vosk](https://img.shields.io/badge/ASR-Vosk_WASM-ff2c7a)](https://github.com/ccoreilly/vosk-browser)
[![three.js](https://img.shields.io/badge/three.js-r187-000000?logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Philips Hue](https://img.shields.io/badge/Philips_Hue-integracja-0065D3?logo=philipshue&logoColor=white)](#-philips-hue--czerwony-alarm)
[![Offline](https://img.shields.io/badge/chmura-zero-2cffe1)](#-jak-to-działa)
[![Platform](https://img.shields.io/badge/platforma-Windows-0078D6?logo=windows&logoColor=white)](#-build-portable-exe)
[![License: MIT](https://img.shields.io/badge/licencja-MIT-b06bff)](#-licencja)

<img src="docs/screenshots/main.png" alt="Kurwochwyt — ekran główny w momencie trafienia" width="860" />

</div>

---

## ✨ Co potrafi

| | |
|---|---|
| 🎙 **Rozpoznawanie mowy offline** | Kaldi/Vosk skompilowany do WASM + polski model `vosk-model-small-pl-0.22`. Zero chmury, zero API-key, zero wysyłania Twoich bluzgów w świat. |
| ⚡ **Reakcja natychmiastowa** | Trafienie z wyników częściowych — boom w momencie wypowiedzenia słowa, w środku zdania. |
| 🧬 **Dopasowanie po rdzeniach** | `kurw` łapie `kurwa`, `wkurwiać`, `skurwysyn`… a „kura" zostaje kurą. |
| 💡 **Philips Hue** | Światła mrugają na czerwono i wracają dokładnie do poprzedniego ustawienia. [Szczegóły ↓](#-philips-hue--czerwony-alarm) |
| 🌌 **Kosmiczny VST-UI** | WebGL (three.js) szok-fala, fajerwerki 2D, widmo, oscyloskop, glitchowy napis. |
| 📊 **Poziom rozmowy** | Skumulowany miernik kultury od WYSOKI do RYNSZTOK, w % i w **µkurw/słowo**. |

## 💡 Philips Hue — czerwony alarm

<img src="docs/screenshots/hue.png" alt="Okno ustawień Philips Hue" width="620" align="right" />

Jak poleci przekleństwo, wybrane światła odpalają **czerwony alarm**, a potem **każde wraca do swojego stanu**:
włączone/wyłączone, jasność, tryb koloru (`xy` / temperatura barwy `ct` / `hue+sat`) i efekt (np. colorloop).
Zgaszona lampa zostaje zgaszona i przy następnym włączeniu zaświeci swoim kolorem, nie czerwienią.

**Choreografia** (ustawiasz tylko liczbę mrugnięć i czas całości, domyślnie 4× w 2,5 s):

```
pełna czerwień ─┐╲___ bordo   ─┐╲__   ─┐╲_   ─┐ FINAŁ ╲________ powrót do oryginału
                 pulsy przyspieszają jak narastający alarm    wszystkie lampy razem
lampy parzyste grają w kontrfazie (ping-pong jak koguty) ─────┘
```

- każdy puls = błysk pełnej czerwieni i **płynne przygaszenie do bordo** (fade liczy sam mostek, więc jest gładki),
- pulsy **przyspieszają**, przy ≥2 lampach co druga lampa gra **w kontrfazie**,
- **finał**: wszystkie lampy razem walą czerwienią i płynnie wracają do oryginału — dokładnie w ustawionym czasie.

**Setup — jak w apce Hue, zero IP:**

1. Kliknij **💡** w prawym górnym rogu → **🔗 POŁĄCZ Z HUE**.
2. Apka sama znajduje mostek w Twojej sieci i prosi: **naciśnij okrągły przycisk na mostku**. Wciskasz — gotowe.
   Mruganie uzbraja się od razu (kropka przy 💡 robi się czerwona).
3. Opcjonalnie: odhacz światła, których nie chcesz ruszać, ustaw liczbę mrugnięć i czas całego mrugania.

Masz w domu kilka mostków? Nic nie wybierasz — apka czeka na guzik na wszystkich naraz i bierze ten, który wciśniesz.

<br clear="right" />

**Pod maską:**

- **Wykrywanie lokalne przez mDNS** (`_hue._tcp.local`, własna implementacja na `dgram`, zero zależności) — działa bez
  internetu. Równolegle pytamy `discovery.meethue.com`; każdy trafiony adres jest weryfikowany przez `/api/config`
  i deduplikowany po `bridgeid`. Ręczne IP zostało tylko jako zwinięte „Nie znajduje mostka?" na sieci z zablokowanym multicastem.
- **Mostek jest zapamiętany po ID, nie po IP.** Jak router przydzieli mu nowy adres, apka sama go znajdzie i przepnie się
  przy najbliższym przekleństwie — i nigdy nie przeskoczy na cudzy mostek.

- Cała komunikacja z mostkiem idzie z **procesu głównego** Electrona po lokalnym API CLIP v1. Renderer zostaje odizolowany
  (`contextIsolation`, bez node integration, bez luzowania CSP) i dostaje tylko wąskie IPC `window.sd.hue.*`.
- Klucz aplikacji mostka jest zapisany w `%APPDATA%/kurwochwyt/hue.json` i **nigdy nie trafia do renderera**.
- Przekleństwa w trakcie mrugania są **sklejane w jedno mruganie** — nie zrobimy snapshotu własnej czerwieni i nie „przywrócimy" do niej.
- Lampa przez cały alarm świeci (bordo zamiast zgaszenia), bo mostek odrzuca zmianę koloru na zgaszonej lampie — dzięki temu restore zawsze przechodzi.
- Komendy do jednej lampy idą w ścisłej kolejności (osobny łańcuch na lampę), a wolny mostek nie rozjeżdża harmonogramu reszty.
- Restore leci w bloku `finally` — nawet jak mostek czknie w połowie, światła wracają.
- Lampy offline są pomijane; białe (bez koloru) też mrugają, tylko bez czerwieni.

## 🧠 Jak to działa

```
mikrofon ─► AudioWorklet ─► Vosk (WASM, offline) ─► dopasowanie rdzeni ─► 💥 reakcja
                │                                                         ├─ brzęk (Web Audio)
                └─► AnalyserNode ─► widmo / oscyloskop / tarcza           ├─ szok-fala (three.js)
                                                                          ├─ fajerwerki (canvas 2D)
                                                   IPC ─► proces główny ──┴─ 💡 Hue: mrug × N ─► restore
```

- **Audio:** `getUserMedia` → `AudioContext` → `AudioWorklet` przekazuje ramki mono float do recognizera
  (`acceptWaveformFloat`). Auto-gain (AGC) normalizuje cichy/odległy mikrofon, sample-rate recognizera jest dopinany
  do realnego rate'u urządzenia.
- **Detekcja:** pełne rozpoznawanie polskiego i dopasowanie po **rdzeniach** (`kurw`, `jeb`, `pierdol`…). Rdzeń łapie
  całą rodzinę odmian, a strukturalnie tnie fałszywki — „kura" jest rozpoznawana jako „kura".
- **Reakcja:** brzęk syntezowany w Web Audio (dron + opadający sweep + uderzenie szumu), fajerwerki 2D, szok-fala WebGL,
  glitchowy napis i — jeśli uzbrojone — Hue.
- **Poziom rozmowy:** liczony **od startu aplikacji**: % przekleństw wśród wszystkich rozpoznanych słów oraz to samo
  w **µkurw/słowo** (1 kurwa = 1 000 000 µkurw). Skala WYSOKI → KULTURALNY → SWOBODNY → PODWÓRKOWY → **RYNSZTOK** (≥15 %).
  Bardziej zabawa niż nauka.

## 🚀 Szybki start

Wymagany **Node 26 LTS** (jest `.nvmrc`):

```bash
nvm use
```

```bash
npm install
```

```bash
npm start
```

Pierwszy start ładuje model offline (~50 MB) i — przy pierwszym uruchomieniu po instalacji — pobiera binarkę Electrona.
Potem klik **▶ START NASŁUCHU** i zgoda na mikrofon.

> **npm ≥ 11.20** domyślnie blokuje skrypty instalacyjne. Projekt ma w `package.json` (`allowScripts`) zatwierdzony
> tylko `esbuild` (pobiera natywną binarkę); `electron-winstaller` jest celowo zablokowany — build portable go nie potrzebuje.

Debug:

```bash
SD_LOG=1 npx electron .
```

```bash
SD_DEVTOOLS=1 npx electron .
```

(w `cmd.exe`: `set SD_LOG=1 && npx electron .`)

## 🧪 Testy

```bash
npm test
```

`node --test` z mockiem mostka Hue odwzorowującym semantykę API v1 (łącznie z odrzucaniem zapisów do zgaszonej lampy):
sprawdza mruganie, dokładny restore każdego trybu koloru, wykluczone i offline lampy, sklejanie nakładających się trafień,
parowanie samym guzikiem (też przy kilku mostkach), wykrywanie mDNS + chmura z deduplikacją, odnajdywanie mostka po zmianie IP,
restore po awarii w połowie sekwencji i to, że klucz nie wycieka do renderera.

## 📦 Build portable .exe

```bash
npm run fix-7za
```

```bash
npm run dist
```

Jeden plik `release/Kurwochwyt-portable.exe`, bez instalacji. Model jest w środku — działa offline.

> **Dlaczego `fix-7za`?** electron-builder na Windows pobiera `winCodeSign`, który zawiera *symlinki* macOS. Tworzenie
> symlinków na Windows wymaga admina / trybu deweloperskiego, więc `7za` kończy z kodem 2 i przerywa build — mimo że te
> pliki są dla Windows bez znaczenia. `npm run fix-7za` podmienia `7za.exe` na wrapper mapujący kod 2 → 0.
> Alternatywa: **Tryb deweloperski** w Windows albo `npm run dist` w terminalu **jako administrator**.

## 🎛 Strojenie

- **⚡ Reaguj natychmiast** (domyślnie wł.) — trafienie z **wyników częściowych**, bez czekania na koniec wypowiedzi.
  Wyniki częściowe nie niosą confidence, więc próg pewności jest wtedy ignorowany — precyzję daje dopasowanie po rdzeniach.
- **Siła dopasowania** (tryb dokładny, gdy „Reaguj natychmiast" jest wyłączone) — wyzwalanie na **wyniku finalnym**
  z bramką pewności, która odrzuca akustycznie bliskie pudła. Pod licznikiem widać `ostatnio` i `odrzucone` (z %),
  żeby ustawić próg pomiędzy nimi.
- **Cooldown** — minimalny odstęp między trafieniami tego samego wyzwalacza.
- **Lista wyzwalaczy** — edytowalna w UI; to **rdzenie** (dopasowanie „zawiera"). Uwaga: `jeb` trafi też w `zajebisty`,
  a `kurw` w `wkurwiać`. Dostosuj do gustu.
- **⚙ Ustawienia audio** — wybór mikrofonu, gain 0–4× (na żywo), AGC, redukcja szumu, echo cancellation
  (zmiana źródła/filtrów restartuje nasłuch).

## 🗂 Struktura

```
main.js                     proces główny Electron: okno, IPC (model + Hue)
preload.js                  contextBridge → window.sd.readModel(), window.sd.hue.*
build.js                    esbuild: src/renderer/* -> dist/renderer.js
model/model.tar.gz          polski model vosk
src/main/hue.js             kontroler Philips Hue: discovery, parowanie guzikiem, mruganie + restore
src/main/mdns.js            mini-przeglądarka mDNS (_hue._tcp) bez zależności
src/index.html, styles.css  UI (kosmiczny VST)
src/renderer/
  index.js                  orchestrator (spina wszystko)
  detector.js               vosk: model, rozpoznawanie, dopasowanie rdzeni
  audio-capture.js          mikrofon + AudioWorklet + AnalyserNode
  buzz.js                   syntezowany złowieszczy brzęk
  hue-ui.js                 modal Hue + hook „mrugnij przy przekleństwie"
  visuals/cosmos.js         tło WebGL (gwiazdy, mgławice, szok-fala)
  visuals/fireworks.js      fajerwerki 2D + błysk
  visuals/meters.js         widmo + oscyloskop
test/hue.test.js            testy kontrolera Hue na mocku mostka
```

## 🎨 Ikona

`build/icon.ico` + `build/icon.png` generowane z `assets/icon.svg`:

```bash
npm run icon
```

## 📜 Licencja

MIT © doctorspider42
