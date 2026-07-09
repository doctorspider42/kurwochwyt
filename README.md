# ☄ Kurwochwyt

Realtime, **offline** detektor przekleństw. Słucha mikrofonu i gdy wykryje
przekleństwo — odpala złowieszczy brzęk, fajerwerki i kosmiczną szok-falę.
Działa dla **różnych głosów** (model trenowany na tysiącach mówców), bez chmury
i bez API-key.

## Jak to działa

- **Silnik:** [vosk-browser](https://github.com/ccoreilly/vosk-browser) (Kaldi
  skompilowany do WASM) + mały polski model `vosk-model-small-pl-0.22`.
- **Audio:** `getUserMedia` → `AudioContext` → `AudioWorklet` przekazuje ramki
  mono float do recognizera (`acceptWaveformFloat`). Osobny `AnalyserNode`
  zasila wizualizacje (widmo + oscyloskop + tarcza poziomu).
- **Detekcja:** pełne rozpoznawanie polskiego, dopasowanie po **rdzeniach**
  (`kurw`, `jeb`, `pierdol`…). Jeden rdzeń łapie całą rodzinę odmian
  (`kurwa`, `wkurwiać`, `skurwysyn`…), a strukturalnie tnie fałszywki — „kura"
  jest rozpoznawana jako „kura", więc rdzeń `kurw` jej nie łapie.
- **Audio:** auto-gain (AGC) normalizuje cichy/odległy mikrofon → lepsza
  skuteczność; sample-rate recognizera dopinany do realnego rate'u urządzenia.
- **Reakcja:** brzęk syntezowany w Web Audio (dron + opadający sweep + uderzenie
  szumu), fajerwerki na canvasie 2D, szok-fala WebGL (three.js), glitchowy napis.
- **Poziom rozmowy:** skumulowany miernik kultury wypowiedzi liczony
  **od startu aplikacji** (cała sesja, nie chwilowe tempo). Zlicza wszystkie
  rozpoznane słowa i przekleństwa wśród nich, po czym pokazuje **% przekleństw**
  oraz ten sam wynik w jednostce **µkurw/słowo** (1 kurwa = 1 000 000 µkurw).
  Skala od **WYSOKI** (czysto, <1 %) przez KULTURALNY · SWOBODNY · PODWÓRKOWY aż
  po **RYNSZTOK** (≥15 %, dno). Z założenia bardziej zabawa niż nauka.

## Uruchomienie (dev)

```bash
npm install
npm start          # buduje renderer (esbuild) i odpala Electron
```

Pierwszy start ładuje model offline (~50 MB) — chwilę zajmuje. Potem klik
**START NASŁUCHU** i zgódź się na mikrofon.

> Debug logów renderera w konsoli: `set SD_LOG=1 && npx electron .`
> DevTools: `set SD_DEVTOOLS=1 && npx electron .`

## Build portable .exe

```bash
npm run fix-7za    # jednorazowo po npm install (patrz niżej)
npm run dist       # -> release/SwearingDetector-portable.exe  (~122 MB)
```

Jeden plik `.exe` (`Kurwochwyt-portable.exe`), nie wymaga instalacji. Model jest
w środku — działa offline.

> **Dlaczego `fix-7za`?** electron-builder na Windows pobiera pakiet
> `winCodeSign`, który zawiera *linki symboliczne* macOS. Tworzenie symlinków na
> Windows wymaga uprawnień admina / trybu deweloperskiego, więc `7za` kończy z
> kodem 2 i przerywa build — mimo że te pliki macOS są nieistotne dla Windows.
> `npm run fix-7za` podmienia `7za.exe` na cienki wrapper mapujący kod 2 → 0.
> Alternatywnie: włącz **Tryb deweloperski** w Ustawieniach Windows albo
> uruchom `npm run dist` w terminalu **jako administrator** — wtedy `fix-7za`
> nie jest potrzebny.

## Silnik rozpoznawania

**Vosk** — Kaldi w WASM, w pełni offline, strumieniowy, na **CPU**. Lekki, niska
latencja, zero zależności sieciowych. To jedyny silnik — żadnego pobierania
modeli z sieci.

## Ustawienia audio (⚙ w prawym górnym rogu)

- **Źródło dźwięku** — wybór mikrofonu (enumeracja urządzeń; etykiety pojawiają
  się po pierwszym nadaniu uprawnień do mikrofonu).
- **Wzmocnienie (gain)** — programowy `GainNode` 0–4×, działa **na żywo**.
- **Filtry** — AGC (zalecane), redukcja szumu, echo cancellation. Zmiana
  źródła/filtrów automatycznie restartuje nasłuch.

## Ikona

`build/icon.ico` + `build/icon.png` są generowane z `assets/icon.svg`:

```bash
npm run icon       # SVG -> PNG/ICO (sharp + png-to-ico); wołane też przez `npm run dist`
```

## Strojenie

- **⚡ Reaguj natychmiast** (domyślnie wł.) — boom strzela z **wyników
  częściowych**, w momencie wypowiedzenia słowa (mid-zdania), bez czekania na
  koniec wypowiedzi. Wyniki częściowe nie niosą confidence, więc próg pewności
  jest wtedy ignorowany — precyzję daje dopasowanie po rdzeniach („kura" jest
  rozpoznawana jako „kura" i rdzeń `kurw` jej nie łapie).
- **Siła dopasowania (próg pewności — tryb dokładny)** — działa, gdy „Reaguj
  natychmiast" jest **wyłączone**. Wtedy wyzwalanie dzieje się na **wyniku
  finalnym** (po słowie + krótkiej ciszy), z bramką pewności, która odrzuca
  akustycznie bliskie pudła (np. „kura" → „kurwa"). Pod licznikiem widać
  `ostatnio` (trafione + %) i `odrzucone` (+ %), by ustawić próg pomiędzy nimi.
- **Odstęp (cooldown)** — minimalny czas między trafieniami tego samego
  wyzwalacza (tłumi powtórki).
- **Lista wyzwalaczy** — edytowalna w UI; to **rdzenie** (dopasowanie „zawiera").
- Uwaga: rdzeń `jeb` trafi też w `zajebisty`, a `kurw` w `wkurzać`? nie — ale
  w `skurwysyn` i `wkurwiać` tak. Dostosuj listę do gustu.

## Struktura

```
main.js                     proces główny Electron, IPC do odczytu modelu
preload.js                  bezpieczny most (contextBridge) → window.sd.readModel()
build.js                    esbuild: src/renderer/* -> dist/renderer.js
model/model.tar.gz          polski model vosk (pliki w korzeniu archiwum)
src/index.html, styles.css  UI (kosmiczny VST)
src/renderer/
  index.js                  orchestrator (spina wszystko)
  detector.js               vosk: model, rozpoznawanie, dopasowanie rdzeni
  audio-capture.js          mikrofon + AudioWorklet + AnalyserNode
  buzz.js                   syntezowany złowieszczy brzęk
  visuals/cosmos.js         tło WebGL (gwiazdy, mgławice, szok-fala)
  visuals/fireworks.js      fajerwerki 2D + błysk
  visuals/meters.js         widmo + oscyloskop
```
