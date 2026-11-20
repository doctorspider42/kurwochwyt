<div align="center">

<img src="docs/banner.svg" width="100%" alt="Kurwochwyt — polski i angielski radar przekleństw offline" />

**Rzuć kurwą. Salon przejdzie w stan wyjątkowy.**

![Windows](https://img.shields.io/badge/Windows-portable-6951bd?style=flat-square)
![Rozpoznawanie mowy](https://img.shields.io/badge/Vosk-WASM%20%2F%20offline-187e76?style=flat-square)
![Philips Hue](https://img.shields.io/badge/Philips%20Hue-czerwony%20alarm-c33664?style=flat-square)
![MIT](https://img.shields.io/badge/licencja%20apki-MIT-6951bd?style=flat-square)

[English 🇬🇧](README.md) · **Polski**

<img src="docs/screenshots/main.png" width="960" alt="Kurwochwyt wykrywa przekleństwo i odpala fajerwerki" />

</div>

## Co to za ustrojstwo?

Radar przekleństw z mikrofonu. Wybierz **PL / EN**, kliknij **Start nasłuchu** i zaklnij. Będzie brzęk, będą fajerwerki, będzie kosmiczna fala uderzeniowa. Poziom rozmowy zmierzysz w **µkurw/słowo**.

Sparuj mostek Philips Hue w menu 💡, a przy trafieniu salon zamiga na czerwono. Po alarmie lampy wrócą do poprzednich ustawień.

<details>
<summary>Ustawienia czerwonego alarmu Philips Hue</summary>

<img src="docs/screenshots/hue.png" width="860" alt="Polski ekran parowania Philips Hue i ustawień alarmu" />

</details>

## Odpalanie

Potrzebujesz Node.js **26**.

```sh
npm ci
npm start
```

`npm run dist` buduje `release/Kurwochwyt-portable.exe` z oboma modelami. `npm test` odpala testy mostka Hue.

**Pod maską** — Electron podaje dźwięk z mikrofonu przez AudioWorklet do Vosk WASM. Edytowalne rdzenie wyzwalają alarm już podczas transkrypcji albo po wypowiedzi z progiem pewności. Za oprawę odpowiadają Web Audio i three.js.

MIT © doctorspider42 · [Modele Vosk i licencje](model/README.md)
