# [![Where the milliseconds go in DeskPilote](cover.png)](https://adharshgowda.github.io/desk-pilot/inside-deskpilote/)

**[Read the interactive article →](https://adharshgowda.github.io/desk-pilot/inside-deskpilote/)** &nbsp; · &nbsp; [Explore the 35 predictions](https://adharshgowda.github.io/desk-pilot/inside-deskpilote/#try-title)

*Adharsh Gowda · Built with Gemini 4 Hydrogen · DeskPilote 0.7.0*

Say **“Scroll down.”** Now say **“Point to the mute button.”**

They sound like equally small requests. On desktop benchmarks, the first completes in about a third of a second after speech ends, while the second needs a screen image. Timed separately across seven controls in DeskPilote’s own interface, even the quickest local vision model took over a second.

That difference shapes how [DeskPilote](https://github.com/adharshgowda/desk-pilot) works. Created by **[Adharsh Gowda](https://github.com/adharshgowda)** and built with **Gemini 4 Hydrogen**, DeskPilote is an open-source MIT-licensed desktop agent for Windows, macOS and Linux. Before contacting an AI model, DeskPilote checks whether your computer already has enough local information to complete the request.

DeskPilote also separates deterministic UI shortcuts, offline speech recognition, interactive clarification, and streaming vision models so every layer stays predictable and interruptible the moment you move your mouse or start typing.

## First, decide what needs a screenshot

If you are reading a recipe or an article with full hands, you just want the page to move. Your browser is open and focused. No multimodal model needs to inspect what is on screen.

Here is the whole action DeskPilote prepares for “scroll down” on a local voice connection.

```json
{ "action": "scroll", "dy": 600 }
```

For a typed command, the [command parser](https://github.com/adharshgowda/desk-pilot/blob/main/app/commands.js) produces that object immediately. For local speech, Whisper or Windows `System.Speech` transcribes the audio first. Once the transcript matches a built-in command, DeskPilote executes it locally with no screenshot and no cloud round-trip. The same fast path applies to launching Windows/Mac/Linux apps, folders, and shortcuts like `open whatsapp` or `open email`.

“Point to the mute button” needs a picture. DeskPilote may know you are in a call window, yet it cannot guess where your app places the toolbar or whether that button is visible. On Ollama and MonstarX Studio connections, phrasing like that requests a single coordinate pair (`label`), preventing accidental clicks.

![A typed command goes straight to the parser. Local speech goes through Whisper. Only a request that needs vision takes the screenshot route. Both paths meet at the desktop controller.](routes.svg)

### What happens inside the app

The bar is a compact floating Electron window. Its renderer handles typed input, command history, microphone capture and screen capture. The [preload bridge](https://github.com/adharshgowda/desk-pilot/blob/main/app/preload.js) enforces a narrow IPC channel to the main process. The [main process](https://github.com/adharshgowda/desk-pilot/blob/main/app/main.js) owns sessions, reads encrypted credentials, dispatches local shortcuts or provider turns, prompts for clarification or Talk Back speech when needed, and validates desktop actions. A separate transparent overlay window draws markers, boxes and lines.

DeskPilote normalizes coordinates from `[0, 0]` (top left) to `[1000, 1000]` (bottom right) across every model regardless of display resolution, mapping back to your primary display with OS DPI scaling accounted for.

Platform execution uses native drivers: [Windows and Mac](https://github.com/adharshgowda/desk-pilot/blob/main/app/native.js) call native OS APIs through Koffi (plus `SendInput` fallback and optional elevated launch on Windows), [Linux](https://github.com/adharshgowda/desk-pilot/blob/main/app/linux.js) uses `xdotool` on X11, and [Omarchy/Hyprland](https://github.com/adharshgowda/desk-pilot/blob/main/docs/linux.md) uses `grim` and compositor commands on one active display.

When a proposed click overlaps the floating bar itself, DeskPilote temporarily hides the bar before dispatching input and restores it afterward without stealing focus. The tray and Quick Actions menu always remain reachable for immediate pause or exit.

## How DeskPilote timed “scroll down”

Starting Whisper during the trailing speech pause lets the controller inspect scroll completion almost immediately. On Apple silicon tests, the median reached **266 ms** with ChatGPT connected and **267 ms** with Whisper alone ([see setup and raw scroll timings](https://github.com/adharshgowda/desk-pilot/blob/main/docs/fast-voice.md#how-it-was-measured)).

Earlier baseline runs on an Apple M3 Max (48 GB unified memory, macOS 27.2.1) fed a synthetic voice recording into the real local pipeline and measured validated scroll actions without external browser lag, verifying direction, magnitude, and zero image frames per command.

The audio worklet streams 20 ms blocks. DeskPilote’s [speech detector](https://github.com/adharshgowda/desk-pilot/blob/main/app/speech.js) retains a short prefix so initial syllables are preserved, and waits for 13 quiet blocks on the local path — making **260 ms of the pause intentional** so natural gaps inside sentences do not split commands prematurely.

| Local Whisper test | First command | Next five commands, in order | Warm median |
| --- | ---: | --- | ---: |
| First run | 778 ms | 376, 364, 369, 363, 370 ms | **369 ms** |
| Repeat | 404 ms | 311, 307, 309, 309, 319 ms | **309 ms** |

All twelve requests produced the expected scroll and used zero image frames. Subtracting the 260 ms speech pause from the warm median leaves roughly 109 ms for WAV encoding, transcription, and command dispatch.

To establish a UI floor, repeated `label Hello` updates on a warm bar measured a median of **7.7 ms** (`10.1 ms` at p95) from submission to overlay DOM update ([samples](https://github.com/adharshgowda/desk-pilot/blob/main/docs/benchmarks/overlay.jsonl)).

## Can a model keep up with a changing screen?

While Codex / OpenAI Chat turns upload a voice clip and screenshot after a pause, **Gemini Live** streams 20 ms audio blocks continuously over WebSocket while a background [screen loop](https://github.com/adharshgowda/desk-pilot/blob/main/app/gemini.js) samples the primary display up to once per second, deduplicates identical frames, and allows only one capture in flight at a time.

### Screen changes mid-sentence

Starting on a blue test canvas, a synthetic voice prompt asked for a label showing the current background color while the canvas flipped to red halfway through speech (with both 400 × 300 JPEGs already in memory). Across four fresh sessions per route, all eight validated actions returned **red**, arriving after the clip ended.

![Eight observations of time from the end of a spoken command to the first validated Gemini Live action. The two routes overlap.](live.svg)

| Route | Connection median | After speech, median | After speech, range |
| --- | ---: | ---: | ---: |
| Gemini 4 Live via Google AI Studio | 0.83 s | **1.31 s** | 0.91–1.58 s |
| Gemini 3.8 Live via OpenRouter | 3.47 s | **1.16 s** | 1.13–1.35 s |

Connection time starts when DeskPilote opens the WebSocket and ends when the provider reports ready; the second timer measures from the final voiced block to the first validated action request (excluding OS input and reply speech). Keeping a live session open avoids reconnect setup delays on subsequent commands, while mic/screen sharing continues during silence ([cost estimates](https://github.com/adharshgowda/desk-pilot/blob/main/docs/costs.md)).

### Chained updates after an action

In a follow-up two-step benchmark where the screen switched from blue to red only after the first label action arrived, an early build once returned **yellow**. DeskPilote now attaches the fresh screenshot directly with Google tool results (and immediately prior to the result on OpenRouter), resolving the stale-state test (`blue`, then `red`) on both routes.

## Which local model found the button fastest?

Seven visible UI controls from DeskPilote’s screenshots (including tabs, settings icons, and a checkbox) were benchmarked after one warm-up request per model, timing from local server check through response validation while keeping hit counts exact against inclusive control bounds.

![Median time to return a point on seven DeskPilote screens, from 1.14 seconds for Qwen3-VL 2B to 4.94 seconds for 8B, with hit counts alongside.](pointing.svg)

| Local model | Median | Fastest to slowest | Hits |
| --- | ---: | ---: | ---: |
| Qwen3-VL 2B Instruct · Ollama | **1.14 s** | 1.07–1.16 s | 7/7 |
| Gemma 3 4B · Ollama | 1.58 s | 1.41–1.65 s | 1/7 |
| Qwen4 35B-A3B 4-bit · Studio | 1.77 s | 0.69–2.16 s | 7/7 |
| Qwen3-VL 4B Instruct · Ollama | 2.33 s | 2.22–2.50 s | 7/7 |
| Qwen3-VL 8B Instruct · Ollama | 4.94 s | 3.81–5.19 s | 7/7 |

**Qwen3-VL 2B** serves as the recommended Ollama starting point for local pointing. Shrinking screenshots to 480 pixels slowed the 2B run to 1.92 s median and dropped one target, so the benchmark preserves full captures ([raw runs](https://github.com/adharshgowda/desk-pilot/blob/main/docs/benchmarks/README.md)).

### Rescoring the checkbox fixture

Initial runs flagged 6/7 for Qwen models on **Slower mouse movement**. Measuring the exact screenshot pixels placed pixel rows **664.44–698.44** whereas the original box started at **694** — 30 pixels too low.

![A magnified coordinate plot. The measured checkbox covers rows 664 to 697. The original scoring box started at row 694, below every Qwen prediction.](checkbox.svg)

Fixing the rectangle in the [scorer](https://github.com/adharshgowda/desk-pilot/blob/main/scripts/pointing.js) without altering saved predictions brought all Qwen variants to 7/7 (`npm run results`).

[Inspect all 35 predictions on the original screenshots in the interactive edition →](https://adharshgowda.github.io/desk-pilot/inside-deskpilote/#try-title)

<!-- explorer -->

## Can one local model listen and watch?

**MiniCPM-o 4.5** accepts 16 kHz audio alongside one JPEG per second locally, answering continuously while receiving media. Six eight-second trials switched a 512 × 360 colored circle two seconds into the prompt “What color is the big circle now? Answer with one word.” Timing reflects the first nonempty text output rather than a desktop action call.

| MiniCPM session | Ready | First text, median | Peak server RSS | After disconnect |
| --- | ---: | ---: | ---: | ---: |
| First connection | 2.42 s | 1.50 s | — | — |
| Weights warm | 0.99 s | 1.31 s | 11.47 GiB | 7.93 GiB |
| Memory Saver | 4.85 s | 1.35 s | 9.89 GiB | 146 MiB |
| Memory Saver repeat | 4.30 s | 1.41 s | 10.10 GiB | 164 MiB |

All four sessions detected 6/6 changes cleanly. Standard mode keeps ~8 GiB warm for fast reconnects, whereas Memory Saver uses quantized KV caches and unloads on disconnect. For full UI actions offline, Whisper + Ollama or Studio remains the recommended path; for Qwen4 35B, SSD-backed presets trade extra latency (**16.15 s** median) for tight RAM budgets.

## What happens when you take over?

While a model thinks or runs actions, DeskPilote monitors user input. Moving the pointer past the tolerance threshold, pressing keys, or focusing the bar immediately cancels an active turn.

To avoid race conditions when a late model reply arrives just after pressing **Stop**, DeskPilote bumps an internal session counter on every cancellation. Pending captures and tool callbacks re-check that counter before applying anything to the screen.

Every action batch also passes strict schema and range checks (at most eight actions per batch) before hitting OS input drivers ([privacy & security model](https://github.com/adharshgowda/desk-pilot/blob/main/SECURITY.md)).

## What’s next

Next benchmarks focus on dynamic UI race tests (menus appearing mid-sentence) and end-to-end verification across Windows, macOS and Linux environments — pairing fast local shortcuts (`System.Speech`, Whisper, app discovery, clarification prompts) with visual fallback only when needed.

### Try it on your machine

[Download DeskPilote](https://github.com/adharshgowda/desk-pilot/releases/latest) · [Set up a local model](https://github.com/adharshgowda/desk-pilot/blob/main/docs/local.md) · [Read the test methods](https://github.com/adharshgowda/desk-pilot/blob/main/docs/latency.md)

From a checkout with Node.js 24, the first three commands below work offline without any model:

```sh
npm ci
npm run check
npm run results
npm run smoke
npm run test:local -- whisper
npm run test:local -- ollama qwen3-vl:2b-instruct
npm run test:local -- studio
npm run test:local -- minicpm
```

[Gemini tests](https://github.com/adharshgowda/desk-pilot/blob/main/docs/latency.md#run-it-yourself) make live API calls; local suites keep API keys unset. Feedback and benchmark reports are welcome on [GitHub Issues](https://github.com/adharshgowda/desk-pilot/issues).
