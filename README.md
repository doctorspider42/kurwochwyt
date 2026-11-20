<div align="center">

<img src="docs/banner.svg" width="100%" alt="Kurwochwyt — offline Polish and English profanity radar" />

**You swear. Your living room goes to DEFCON 1.**

![Windows](https://img.shields.io/badge/Windows-portable-6951bd?style=flat-square)
![Speech recognition](https://img.shields.io/badge/Vosk-WASM%20%2F%20offline-187e76?style=flat-square)
![Philips Hue](https://img.shields.io/badge/Philips%20Hue-red%20alert-c33664?style=flat-square)
![MIT](https://img.shields.io/badge/app%20license-MIT-6951bd?style=flat-square)

**English** · [Polski 🇵🇱](README.pl.md)

<img src="docs/screenshots/main-en.png" width="960" alt="Kurwochwyt in English detecting a swear word and setting off fireworks" />

</div>

## What the fuck is a Kurwochwyt?

In Polish, **kurwa** is the all-purpose “fuck” and **kulochwyt** is a bullet trap. Mash them together and you get **Kurwochwyt**, a swear trap with a spectacularly excessive alarm.

Pick **PL / EN**, hit **Start listening** and give it a swear. You get a buzzer, fireworks, a cosmic shockwave and a running count in **µkurw/word**. Pair a Philips Hue Bridge from the 💡 menu and your lights will flash red, then return to their previous state.

<details>
<summary>Philips Hue red alert settings</summary>

<img src="docs/screenshots/hue-en.png" width="860" alt="Philips Hue pairing and flash controls in English" />

</details>

## Fire it up

Use Node.js **26**.

```sh
npm ci
npm start
```

`npm run dist` builds `release/Kurwochwyt-portable.exe` with both models bundled. `npm test` runs the Hue bridge tests.

**Under the hood** — Electron streams mic audio through an AudioWorklet into Vosk WASM. Editable trigger stems match partial transcripts for instant reactions or final transcripts with a confidence threshold. Web Audio powers the buzzer, and three.js draws the shockwave.

MIT © doctorspider42 · [Bundled Vosk models and licenses](model/README.md)
