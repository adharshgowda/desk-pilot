[Guides in 74 languages](docs/languages/README.md) · [Documentation](docs/commands.md) · [Security](SECURITY.md) · [License](LICENSE)

<p align="center">
  <a href="https://adharshgowda.github.io/desk-pilot/"><img src="docs/banner.png" width="600" alt="DeskPilote"></a>
</p>

# DeskPilote

**Control your desktop by voice or text — locally or with your choice of AI model.**

DeskPilote is a free, MIT-licensed desktop AI agent created by **[Adharsh Gowda](https://github.com/adharshgowda)** and built with **Gemini 4 Hydrogen**. Give DeskPilote natural instructions by voice or typing to launch installed apps and web shortcuts, scroll, click, type across windows, inspect the screen, and clarify ambiguous requests before taking action.

**[Download](#download)** · [Quick start](#quick-start) · [Key features](#key-features) · [Local commands](#local-commands) · [Choose a connection](#choose-a-connection) · [Build from source](#build-from-source)

<p align="center">
  <a href="https://adharshgowda.github.io/desk-pilot/#demo"><img src="docs/demo/deskpilote.gif" width="640" alt="DeskPilote desktop demo · 33 s"></a>
</p>

Built-in commands execute immediately on your machine with zero screenshot or cloud overhead, while visual requests route seamlessly to local vision models (**Ollama**, **MonstarX Studio**, **MiniCPM Live**) or cloud models (**Google Gemini Live**, **ChatGPT via Codex**, **OpenRouter**, **Vercel AI Gateway**, **DeepSeek**, **OpenAI Realtime**).

<a id="download"></a>

## Download

[DeskPilote 0.7.0](https://github.com/adharshgowda/desk-pilot/releases/tag/v0.7.0) · [SHA-256](https://github.com/adharshgowda/desk-pilot/releases/download/v0.7.0/SHA256SUMS) · [Linux / Omarchy guide](docs/linux.md)

| Platform | Package | Notes |
| --- | --- | --- |
| macOS · Apple Silicon | [**DMG**](https://github.com/adharshgowda/desk-pilot/releases/download/v0.7.0/DeskPilote-0.7.0-mac-arm64.dmg) · [ZIP](https://github.com/adharshgowda/desk-pilot/releases/download/v0.7.0/DeskPilote-0.7.0-mac-arm64.zip) | Drag DeskPilote from the DMG into **Applications**. |
| Windows · x64 | [**Setup.exe**](https://github.com/adharshgowda/desk-pilot/releases/download/v0.7.0/DeskPilote-0.7.0-win-x64-Setup.exe) · [ZIP](https://github.com/adharshgowda/desk-pilot/releases/download/v0.7.0/DeskPilote-0.7.0-win-x64.zip) | Run `Setup.exe`, or extract the full ZIP folder before launching `DeskPilote.exe`. |
| Linux · x64 | [AppImage](https://github.com/adharshgowda/desk-pilot/releases/download/v0.7.0/DeskPilote-0.7.0-linux-x64.AppImage) · [**tar.gz**](https://github.com/adharshgowda/desk-pilot/releases/download/v0.7.0/DeskPilote-0.7.0-linux-x64.tar.gz) | For AppImage: `chmod +x DeskPilote-0.7.0-linux-x64.AppImage && ./DeskPilote-0.7.0-linux-x64.AppImage`. Install `xdotool` on X11; see [Linux / Omarchy](docs/linux.md) for Hyprland and Wayland. |

- Check **Tray → Check for Updates** or **Settings → Preferences** to update packaged Windows, macOS, and AppImage builds from [GitHub Releases](https://github.com/adharshgowda/desk-pilot/releases).
- **Windows pointer tuning:** configure [Settings → Preferences → Pointer tolerance](docs/commands.md#gamepads-and-pointer-drift) (`Standard`, `Sensitive`, or `Controller`).

## Preview recordings

[![Shopping demo with captions](docs/demo/shopping-preview.jpg)](https://adharshgowda.github.io/desk-pilot/#demo)

[**Shopping by voice · 0:33**](https://adharshgowda.github.io/desk-pilot/#demo)

[![2048 to LibreOffice, Excalidraw and desktop wallpaper · 3:40](docs/demo/stargazing-preview.jpg)](https://adharshgowda.github.io/desk-pilot/#stargazing)

[**Multi-app desktop workflow · 3:40**](https://adharshgowda.github.io/desk-pilot/#stargazing)

<a id="quick-start"></a>

## Quick start

You can test DeskPilote without any account or API key:

1. Launch DeskPilote and pick **Skip for now** in setup.
2. Type `label Hello` and press <kbd>Enter</kbd> to render a translucent overlay label on screen.
3. Type `open downloads` to open your Downloads folder, or `open whatsapp` / `open gmail` to launch desktop and web shortcuts.

To enable AI and voice control:

1. Open **Settings → Connection** and choose **Google Gemini Live**, **Ollama**, **MonstarX Studio**, **OpenRouter**, **Vercel AI Gateway**, **DeepSeek**, **OpenAI Realtime**, or **ChatGPT via Codex**.
2. Open **Settings → Permissions** to verify **Desktop control**, **Screen capture**, and optional **Microphone** access.
3. Press <kbd>Ctrl</kbd> + <kbd>Space</kbd> (customizable in **Settings → Preferences**) anytime to toggle the floating bar, and press **Stop** or double-tap <kbd>Esc</kbd> to stop active listening.

| Command bar | Voice mode |
| --- | --- |
| ![Command bar](docs/screenshots/command.png) | ![Voice listening](docs/screenshots/listening.png) |
| **Connection setup** | **Permissions & controls** |
| ![Connection settings](docs/screenshots/connect.png) | ![Permissions panel](docs/screenshots/permissions.png) |

<a id="key-features"></a>

## Key features

- **Floating command pill UI** — Compact obsidian-teal bar with a **Quick Actions** deck (`⚡`), **Command History** navigation (`↑` / `↓`), one-click **Copy Reply**, **Hide (`×`)**, and **Quit app** controls.
- **Full Windows Desktop & App Discovery** ([`app/windows-apps.js`](app/windows-apps.js)) — Searches installed Start Menu apps, UWP packages, system utilities, and common web shortcuts (`WhatsApp`, `Email` / `Gmail` / `Outlook`, `VS Code`, `Terminal`, `Discord`, `Spotify`, `Chrome`, `Edge`, `Files`) without needing cloud vision just to open an app.
- **Interactive Clarification & Talk Back** ([`app/clarify.js`](app/clarify.js)) — When an instruction is ambiguous (for example, `open` or `click` without a target), DeskPilote pauses to ask a concise clarifying question with quick-pick chips and optional spoken voice feedback (`Talk Back`).
- **Offline Windows Speech Recognition** ([`app/windows-speech.js`](app/windows-speech.js)) — Uses Windows built-in `System.Speech` alongside bundled Whisper support (`app/speech.js`) and echo-resilient audio resampling (`app/audio.js`) for low-latency spoken shortcuts.
- **DPI-Aware Windows Pointer & Admin Relaunch** — Handles mixed-DPI Windows displays with `SendInput` fallback (`app/native.js`) and lets Windows users cleanly relaunch DeskPilote as Administrator when interacting with elevated windows (`Task Manager`, installers, admin terminals) — plus clean one-click tray/bar exit so nothing stays stuck on screen.
- **Safety Guard & Review** — Model-proposed actions validate against strict action bounds (up to 8 actions per batch) and optional confirmation prompts before execution.

> [!IMPORTANT]
> **Live microphone and screen sharing:** Pressing **Stop** (or double-pressing <kbd>Esc</kbd> globally) immediately halts capture and pending turns. Providers such as Gemini Live and MiniCPM Live stream audio and screen changes while listening is active — close sensitive windows before starting live sessions and review [SECURITY.md](SECURITY.md).

<a id="local-commands"></a>

## Local commands

Exact built-in commands run directly on your computer without calling an external model ([full command reference](docs/commands.md)):

| Command | Action |
| --- | --- |
| `open chrome` · `open whatsapp` · `open email` · `open calculator` | Launch apps, folders, or web shortcuts ([74-language phrase table](app/phrases.json)). |
| `scroll down` · `scroll up 400` · `a little more` | Scroll under the cursor locally ([scroll latency notes](docs/fast-voice.md)). |
| `click` · `double click` · `right click` | Click at the current pointer position. |
| `show numbers` · `click 2` · `hide numbers` | Number visible accessible controls on screen and select by number. |
| `new tab` · `next tab` · `zoom in` · `find on page` | Trigger common browser shortcuts immediately. |
| `type Hello, world!` · `press primary+a` | Type literal text or send modifier key combos. |
| `label Look here` · `screenshot` · `record 3` | Show on-screen labels, copy screenshots, or record a short clip. |

<a id="choose-a-connection"></a>

## Choose a connection

| Provider in Settings | Requirement | How it runs |
| --- | --- | --- |
| **Google Gemini Live** | `GEMINI_API_KEY` ([Google AI Studio](https://aistudio.google.com/apikey)) | Streams microphone audio and screen updates over WebSocket (`gemini-4-live`). |
| **Ollama** | Local [Ollama](https://ollama.com/download) (`127.0.0.1:11434`) | Offline vision models (e.g. `qwen3-vl:2b-instruct`) + optional Whisper. |
| **MonstarX Studio** | Local server (`127.0.0.1:8080`) | Runs locally loaded GGUF/MLX vision models. |
| **MiniCPM Live** | Local server (`127.0.0.1:9060`) | Local continuous audio + 1 fps frame understanding. |
| **OpenRouter · Gemini / Models** | `OPENROUTER_API_KEY` | Live WebSocket (`google/gemini-3.8-live`) or chat-vision models (`google/gemini-4-neon`). |
| **ChatGPT via Codex** | Local Codex CLI (`codex login`) | Sends voice clips (or local Whisper transcripts) + screenshots using your plan allowance. |
| **OpenAI Realtime** | `OPENAI_API_KEY` | Streams audio and screenshots (`gpt-realtime-2.1`). |
| **Vercel AI Gateway · DeepSeek** | `AI_GATEWAY_API_KEY` / DeepSeek key | Vision chat with local Whisper voice transcription. |

Guides: [Offline local setup](docs/local.md) · [Voice latency architecture](docs/fast-voice.md) · [Benchmarks & methodology](docs/latency.md) · [API cost estimates](docs/costs.md) · [Engineering deep dive](docs/inside-deskpilote/README.md)

<a id="frequently-asked-questions"></a>

## Frequently asked questions

**Do I need an account or API key to try DeskPilote?**
No. Choose **Skip for now** and test `label Hello`, `open downloads`, `open calculator`, `scroll down`, and `show numbers` completely offline.

**Can DeskPilote run offline with voice and vision?**
Yes. On Windows, built-in `System.Speech` handles core spoken commands locally without external installs, or you can pair Whisper with [Ollama](docs/local.md#ollama) or Studio (`qwen3-vl:2b-instruct`) so audio and screenshots stay on your device.

**Can DeskPilote control apps running as Administrator on Windows?**
Standard Windows apps cannot inject input into elevated Administrator windows. DeskPilote detects elevated targets and offers a one-click option to relaunch with Administrator privileges when needed.

**How do I exit DeskPilote completely?**
Click **Quit app** inside the bar or right-click the **DeskPilote** system tray icon and choose **Quit DeskPilote**.

<a id="build-from-source"></a>

## Build from source

Requires **Node.js 22+** (Node 24 recommended) and npm.

```sh
git clone https://github.com/adharshgowda/desk-pilot.git
cd desk-pilot
npm ci
npm start
```

| Script | Purpose |
| --- | --- |
| `npm start` | Launch DeskPilote locally from source. |
| `npm run check` | Verify formatting (`prettier`) and run the offline unit test suite. |
| `npm run smoke` | Run the synthetic UI smoke test inside Electron. |
| `npm run pack` | Build an unpacked desktop bundle in `dist/`. |
| `npm run dist` | Package distributable installers with `electron-builder`. |
| `npm run audit:deps` | Run lockfile integrity and npm advisory audits. |

## Author & Credits

- **Author:** [Adharsh Gowda](https://github.com/adharshgowda) (`adharshgowda40@gmail.com`)
- **Built with:** **Gemini 4 Hydrogen**
- **License:** Released under the [MIT License](LICENSE). Contributions welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) and [demo methodology](demo/README.md).
