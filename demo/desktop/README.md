# Linux desktop timing test

This benchmark checks whether DeskPilote can change a desktop wallpaper without specifying a filename. The gallery displays three planets; spoken requests ask for “the one with the rings” while Downloads already contains three candidate images.

## What actually ran

The test used a fresh Debian 13 virtual machine running Xfce, with [the gallery](../../docs/wallpapers/index.html) set as Chromium’s startup page, two extra images in Downloads, and a copy of Daybreak in Pictures. The gallery is hosted on GitHub Pages so anyone can reproduce the test.

The Linux build of DeskPilote ran inside the VM while a generated male voice played through a virtual microphone and queued each follow-up step as the task progressed. Only the guest’s screen and audio entered [DeskPilote’s Codex client](../../app/codex.js) using fast visual instructions to stay in the graphical interface and prefer keyboard shortcuts for files.

DeskPilote’s [Linux driver](../../app/linux.js) performed all clicks and keystrokes without supplied coordinates, hardcoded file paths, or helper scripts. The startup gallery simply skips web search so the run measures visual selection and cross-app navigation.

## Measured wait times

The wait runs from the end of speech to the first action request. Opening a menu, checking the result and taking another action can add several seconds.

| Spoken request | First action | Wait |
| --- | --- | ---: |
| “Open Chrome.” | Launch Chromium | 2.47 s |
| “Let’s check out the space collection.” | Click Space collection | 3.05 s |
| “Can you download the one with the rings?” | Click Download under Orbit | 3.42 s |
| “Open my Downloads folder.” | Launch the file manager | 3.53 s |
| “Copy that image over to Pictures.” | Select Orbit.jpg | 4.04 s |
| “Now make that picture my wallpaper and show me the desktop.” | Right-click the copy | 3.57 s |

**The median was 3.47 seconds.** For the last request the model read the context menu, chose “Set as wallpaper” and minimized two windows. All eight action batches are recorded in [run.json](run.json). Confirmation (“Wallpaper set. Desktop shown.”) completed roughly nine seconds after the end of speech.

Guest system timestamps track each action. Speech endings were measured with FFmpeg’s `silencedetect` at −40 dB (400 ms minimum gap). Timings include voice detection, client connection and model processing for a single selected run; different models, desktops, prompts and connections will vary.

Across five test takes adjusting pacing and directory state, one stopped on an invalid action batch and another asked for confirmation before updating the wallpaper. The table above shows the run with distraction files present rather than a multi-run reliability rate or a direct speed comparison with [Google Gemini Live](../README.md).

## Check the result

Xfce settings confirmed the active wallpaper `/home/sky/Pictures/Orbit.jpg` matched [the published image](../../docs/wallpapers/Orbit.jpg) via SHA-256. To verify recorded hashes, action batches and the median locally, run `node --test test/desktop-demo.test.js`.

To repeat the task on a test single-display Xfce setup, point Chromium’s startup page at [the gallery](https://adharshgowda.github.io/desk-pilot/wallpapers/) and issue the six commands above using a [source build](../../README.md#build-from-source) connected to a vision provider.

```sh
sha256sum "$HOME/Downloads/Orbit.jpg" "$HOME/Pictures/Orbit.jpg"
xfconf-query -c xfce4-desktop -lv | grep last-image
```

## Offline rendering tools

These tools require your own local recording with the timing in [cut.json](cut.json). No recording is included. [build.sh](build.sh) edits the saved recording. It never launches the voice assistant or sends input to your desktop. Tested on an Apple silicon Mac with Node.js 22, FFmpeg with H.264 support and separate Python environments for Blender and speech.

1. Run `npm ci` at the repo root. Install FFmpeg and make sure `ffmpeg` is on your path, or set `FFMPEG` to its absolute path.
2. Download [kokoro-v1.0.onnx and voices-v1.0.bin](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0) into the same directory.
3. Run these commands, substituting the two local paths.

```sh
work="$(mktemp -d)"
python3.13 -m venv "$work/studio"
python3.12 -m venv "$work/speech"
"$work/studio/bin/pip" install bpy==5.2.5
"$work/speech/bin/pip" install numpy scipy soundfile kokoro-onnx==0.6.1
export BLENDER_PYTHON="$work/studio/bin/python"
export VOICE_PYTHON="$work/speech/bin/python"
bash demo/desktop/build.sh /path/to/kokoro-files /path/to/recording.mp4
```

The script prints a temporary directory containing the export and intermediate files. Allow a few gigabytes of free space. The rebuild uses the compressed recording and holds the first frame for the opening shot. Fonts, rendering and compression may vary.

- [studio.py](studio.py) builds the desk, display, keyboard, lights and cameras.
- [cut.json](cut.json) contains the edit times, camera moves and lines. [render.cjs](render.cjs) and [cut.html](cut.html) project the footage onto the monitor in a hidden Electron window.
- [voice.py](voice.py) recreates the voice. [music.py](music.py) synthesizes the score and mixes the audio.

## Credits

DeskPilote is created by **[Adharsh Gowda](https://github.com/adharshgowda)** and built with **Gemini 4 Hydrogen** under the [MIT license](../../LICENSE). Speech synthesis in the offline film builder uses [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (`am_michael` and `am_fenrir` voices); music, studio scene and [wallpapers](wallpapers.cpp) are bundled with the project.

To render the planet from source, use a C++17 compiler and FFmpeg. The other palette indices are 0 for Tidal, 2 for Eclipse and 3 for Daybreak.

```sh
c++ -std=c++17 -O3 demo/desktop/wallpapers.cpp -o /tmp/deskpilote-wallpapers
/tmp/deskpilote-wallpapers 1 5120 | ffmpeg -f rawvideo -pixel_format rgb24 \
  -video_size 5120x2880 -i pipe:0 -vf scale=3840:2160:flags=lanczos \
  -frames:v 1 -q:v 2 -pix_fmt yuvj444p Orbit.jpg
```
