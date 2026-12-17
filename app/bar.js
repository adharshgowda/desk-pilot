const $ = (id) => document.getElementById(id);
const input = $("prompt");
const defaultPrompt = input.placeholder;
let wording;
function applyLanguage(settings) {
  const entry = settings.languages.find((l) => l.id === settings.language);
  wording = entry?.status;
  input.lang = $("answer").lang = entry?.id || "";
  input.placeholder =
    entry?.examples && entry.id !== "en"
      ? "“" + entry.examples[0] + "”"
      : tr(defaultPrompt);
  refresh();
}
let voice = false,
  busy = false,
  stream,
  context,
  recorder,
  display,
  opening,
  displayVersion = 0,
  version = 0;
const video = document.createElement("video");
video.muted = true;
const panel = document.querySelector("main");
function resizeBar() {
  const style = getComputedStyle(panel);
  const settings = $("settings");
  let height =
    panel.offsetHeight +
    parseFloat(style.marginTop) +
    parseFloat(style.marginBottom);
  if (!settings.hidden) {
    // Ask for the full page even when it is squeezed into the compact window.
    const limit = parseFloat(getComputedStyle(settings).maxHeight);
    height += Math.min(settings.scrollHeight, limit) - settings.offsetHeight;
  }
  sky.send("resize", height, !settings.hidden);
}
const barObserver = new ResizeObserver(resizeBar);
barObserver.observe(panel);
// Switching tabs can change the content height without resizing the panel.
for (const child of $("settings").children) barObserver.observe(child);

// The live state already has a dedicated line. Avoid opening an answer
// panel for a second copy of "Listening" on every quiet turn.
let listeningMessage = false;
const commandHistory = [];
let historyIndex = -1;
let historyDraft = "";
let copyTimer = null;

function renderRecent() {
  const wrap = $("recentWrap");
  const list = $("recentList");
  if (!wrap || !list) return;
  const recent = [];
  for (let i = commandHistory.length - 1; i >= 0 && recent.length < 3; i--) {
    if (!recent.includes(commandHistory[i])) recent.push(commandHistory[i]);
  }
  wrap.hidden = !recent.length;
  list.replaceChildren(
    ...recent.map((cmd) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip recent";
      btn.dataset.cmd = cmd;
      btn.title = cmd;
      btn.textContent = cmd;
      return btn;
    }),
  );
}
function syncFullAccess(enabled) {
  if (prefs) prefs.fullAccess = !!enabled;
  const chip = $("quickFullAccess");
  if (chip) {
    chip.setAttribute("aria-pressed", String(!!enabled));
    chip.classList.toggle("on", !!enabled);
    chip.textContent = enabled ? "Full Access: ON" : "Full Access: OFF";
  }
  const box = $("fullAccess");
  if (box) box.checked = !!enabled;
}
function syncTalkBack(enabled) {
  const on = enabled !== false;
  if (prefs) prefs.talkBack = on;
  const chip = $("quickTalkBack");
  if (chip) {
    chip.setAttribute("aria-pressed", String(on));
    chip.classList.toggle("on", on);
    chip.textContent = on ? "Speak: ON" : "Speak: OFF";
  }
  const box = $("talkBack");
  if (box) box.checked = on;
}
function cancelSpeech() {
  try {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  } catch {}
  sky.send("speaking", false);
}
function speakText(text) {
  const clean = String(text || "").trim();
  if (!clean) {
    cancelSpeech();
    return;
  }
  if (!("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(clean);
    utter.rate = 1.04;
    utter.onstart = () => sky.send("speaking", true);
    utter.onend = () => sky.send("speaking", false);
    utter.onerror = () => sky.send("speaking", false);
    sky.send("speaking", true);
    window.speechSynthesis.speak(utter);
  } catch {
    sky.send("speaking", false);
  }
}
function renderClarify(payload) {
  const resp = $("response");
  const list = $("clarifyOptions");
  if (!payload) {
    resp.classList.remove("clarify");
    list.hidden = true;
    list.replaceChildren();
    input.placeholder = tr(defaultPrompt);
    return;
  }
  status(payload.question || "");
  resp.classList.add("clarify");
  const opts = Array.isArray(payload.options) ? payload.options : [];
  list.hidden = !opts.length;
  list.replaceChildren(
    ...opts.map((opt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip clarifyChip" + (opt.cancel ? " cancelChip" : "");
      btn.dataset.reply = opt.cancel ? "cancel" : opt.label;
      btn.textContent = opt.label;
      return btn;
    }),
  );
  input.placeholder = tr("Reply to clarify…");
  input.focus();
  if (payload.speak) speakText(payload.question);
}
function toggleQuick(show) {
  const panelEl = $("quickActions");
  const btn = $("quickToggle");
  if (!panelEl || !btn) return;
  const next = typeof show === "boolean" ? show : panelEl.hidden;
  panelEl.hidden = !next;
  btn.setAttribute("aria-expanded", String(next));
  btn.classList.toggle("active", next);
  if (next) {
    syncFullAccess(prefs?.fullAccess);
    syncTalkBack(prefs?.talkBack);
    renderRecent();
  }
}
function runTypedCommand(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return;
  if (commandHistory[commandHistory.length - 1] !== trimmed) {
    commandHistory.push(trimmed);
    if (commandHistory.length > 50) commandHistory.shift();
  }
  historyIndex = -1;
  historyDraft = "";
  toggleQuick(false);
  sky.send("command", raw);
  input.value = "";
  refresh();
}
function syncResponse() {
  $("response").hidden =
    !$("answer").textContent ||
    (listeningMessage && voice && !$("identity").hidden);
}
function refresh() {
  const text = !!input.value.trim();
  $("go").hidden = !!prefs?.wayland && !text;
  $("go").classList.toggle("text", text);
  $("go").classList.toggle("voice", voice);
  $("go").title = text
    ? tr("Run command")
    : voice
      ? tr("End voice")
      : tr("Start voice");
  $("go").setAttribute("aria-label", $("go").title);
  $("stop").hidden = !busy && !voice;
  $("state").textContent = voice
    ? prefs?.liveModels?.[prefs.provider] || prefs?.provider === "minicpm"
      ? tr("Sharing mic + screen")
      : wording?.listening || tr("Listening")
    : busy
      ? wording?.working || tr("Working")
      : "";
  $("identity").classList.toggle("listening", voice);
  syncResponse();
}
function status(text) {
  const answer = $("answer");
  const { scrollTop, scrollHeight, clientHeight, textContent } = answer;
  const atBottom = scrollHeight - clientHeight - scrollTop <= 1;
  listeningMessage = text === "Listening…" || text === tr("Listening…");
  answer.textContent =
    wording && text === "Listening…"
      ? wording.listening + "…"
      : wording && text === "Done"
        ? wording.done
        : text;
  syncResponse();
  // Keep the reader's place only while the same reply is growing or finishing.
  answer.scrollTop =
    !atBottom && answer.textContent.startsWith(textContent)
      ? scrollTop
      : answer.scrollHeight;
}
function fail(e) {
  status(
    tr(e.message.replace(/^Error invoking remote method '[^']+': Error: /, "")),
  );
}
input.oninput = () => {
  cancelSpeech();
  refresh();
  if (!prefs?.wayland && input.value.length === 1 && $("settings").hidden)
    sky.send("warm");
};
$("dismiss").onclick = () => {
  cancelSpeech();
  renderClarify(null);
  status("");
};
$("clarifyOptions").onclick = (e) => {
  const btn = e.target.closest("[data-reply]");
  if (!btn) return;
  cancelSpeech();
  runTypedCommand(btn.dataset.reply);
};
$("copyAnswer").onclick = async () => {
  const text = $("answer").textContent;
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    const btn = $("copyAnswer");
    btn.classList.add("copied");
    btn.title = tr("Copied");
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      btn.classList.remove("copied");
      btn.title = tr("Copy reply");
    }, 1400);
  } catch {}
};
$("quickToggle").onclick = () => {
  if (!$("settings").hidden) return;
  toggleQuick();
  input.focus();
};
$("hideBar").onclick = () => {
  cancelSpeech();
  toggleQuick(false);
  sky.send("hide");
};
$("quickActions").onclick = async (e) => {
  if (e.target.closest("#quickFullAccess")) {
    try {
      const enabled = await sky.invoke("fullAccess", !prefs?.fullAccess);
      syncFullAccess(enabled);
      status(
        enabled
          ? "Full access enabled · Can open any app, email, file, or URL"
          : "Full access disabled",
      );
    } catch (err) {
      fail(err);
    }
    return;
  }
  if (e.target.closest("#quickTalkBack")) {
    try {
      const enabled = await sky.invoke(
        "talkBack",
        !(prefs?.talkBack !== false),
      );
      syncTalkBack(enabled);
      if (enabled) speakText("Voice replies enabled");
      else cancelSpeech();
    } catch (err) {
      fail(err);
    }
    return;
  }
  if (e.target.closest("#quickQuit")) {
    cancelSpeech();
    sky.send("quit");
    return;
  }
  const chip = e.target.closest("[data-cmd]");
  if (!chip) return;
  runTypedCommand(chip.dataset.cmd);
};
input.onkeydown = (e) => {
  if (e.isComposing || !$("settings").hidden) return;
  if (e.key === "ArrowUp" && commandHistory.length) {
    if (historyIndex === -1 && input.value.trim()) return;
    e.preventDefault();
    if (historyIndex === -1) {
      historyDraft = input.value;
      historyIndex = commandHistory.length - 1;
    } else if (historyIndex > 0) {
      historyIndex--;
    }
    input.value = commandHistory[historyIndex];
    input.setSelectionRange(input.value.length, input.value.length);
    refresh();
  } else if (e.key === "ArrowDown" && historyIndex !== -1) {
    e.preventDefault();
    if (historyIndex < commandHistory.length - 1) {
      historyIndex++;
      input.value = commandHistory[historyIndex];
    } else {
      historyIndex = -1;
      input.value = historyDraft;
    }
    input.setSelectionRange(input.value.length, input.value.length);
    refresh();
  }
};
function release() {
  version++;
  releaseDisplay();
}
function releaseDisplay() {
  displayVersion++;
  if (recorder?.state === "recording") recorder.stop();
  display?.getTracks().forEach((t) => t.stop());
  display = null;
  video.srcObject = null;
  frameCanvas.width = 0;
  opening = null;
}
function reset() {
  release();
  context?.close();
  context = null;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  voice = busy = false;
  refresh();
}
async function startVoice(automatic) {
  const v = version;
  const session = await sky.invoke("voice", automatic);
  if (v !== version || !session) return;
  voice = true;
  refresh();
  const mic = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });
  if (v !== version) {
    mic.getTracks().forEach((t) => t.stop());
    return;
  }
  stream = mic;
  stream.getAudioTracks()[0].onended = () => {
    if (stream === mic) sky.send("stop");
  };
  const targetRate = session.rate || 24000;
  try {
    context = new AudioContext({ sampleRate: targetRate });
  } catch {
    context = new AudioContext();
  }
  await context.audioWorklet.addModule("audio.js");
  if (v !== version) return;
  const processor = new AudioWorkletNode(context, "pcm", {
    processorOptions: { targetRate },
  });
  processor.port.onmessage = (e) => {
    if (voice && v === version) sky.send("audio", e.data);
  };
  const silent = context.createGain();
  silent.gain.value = 0;
  context
    .createMediaStreamSource(stream)
    .connect(processor)
    .connect(silent)
    .connect(context.destination);
  await context.resume();
  if (v === version && session.capture) await capture();
}
$("command").onsubmit = async (e) => {
  e.preventDefault();
  if (!$("settings").hidden) return;
  if (input.value.trim()) {
    runTypedCommand(input.value);
  } else if (prefs?.wayland) return;
  else if (voice) sky.send("stop");
  else await beginVoice();
};
async function beginVoice(automatic = false) {
  const requested = version;
  try {
    if (!prefs?.onboarded && !prefs?.canLocalVoice) {
      await openSettings();
      return;
    }
    await startVoice(automatic);
  } catch (e) {
    // Stop can close the AudioContext while addModule is still loading.
    // A cancelled start must never shut down the next recording.
    if (requested !== version) return;
    sky.send("stop");
    setTimeout(() => fail(e), 60);
  }
}
$("stop").onclick = () => sky.send("stop");
document.onkeydown = (e) => {
  if (e.isComposing) return;
  if (e.key === "Escape") {
    if (!$("settings").hidden) $("back").click();
    else if (!$("quickActions").hidden) toggleQuick(false);
    else sky.send("hide");
  }
};
function capture() {
  if (opening) return opening;
  const v = displayVersion;
  opening = (async () => {
    const s = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 24 },
      audio: false,
    });
    if (v !== displayVersion) {
      s.getTracks().forEach((t) => t.stop());
      throw Error("Cancelled");
    }
    display = s;
    s.getVideoTracks()[0].onended = () => {
      if (s === display) sky.send("stop");
    };
    video.srcObject = s;
    await video.play();
  })();
  return opening;
}
const frameCanvas = document.createElement("canvas");
async function media(kind, arg, fresh = false) {
  if (fresh) {
    // Bind every GNOME recording to a new verified source. Leave the voice
    // session and any newer recording alone on failure or cancellation.
    releaseDisplay();
    const current = displayVersion;
    try {
      return await media(kind, arg);
    } finally {
      if (current === displayVersion) releaseDisplay();
    }
  }
  await capture();
  if (kind === "record") {
    const parts = [];
    const blob = await new Promise((resolve, reject) => {
      recorder = new MediaRecorder(display, { mimeType: "video/webm" });
      const current = recorder;
      current.ondataavailable = (e) => parts.push(e.data);
      current.onerror = () => reject(Error("Recording failed"));
      current.onstop = () => resolve(new Blob(parts));
      current.start();
      setTimeout(() => {
        if (current.state === "recording") current.stop();
      }, arg * 1000);
    });
    return blob.arrayBuffer();
  }
  const { videoWidth: w, videoHeight: h } = video;
  const c = kind === "crop" ? document.createElement("canvas") : frameCanvas;
  const r = kind === "crop" ? arg : { x: 0, y: 0, w: 1000, h: 1000 };
  const scale = kind === "crop" ? 1 : Math.min(1, 1440 / Math.max(w, h));
  const width = Math.max(1, Math.round(((w * r.w) / 1000) * scale));
  const height = Math.max(1, Math.round(((h * r.h) / 1000) * scale));
  if (c.width !== width) c.width = width;
  if (c.height !== height) c.height = height;
  c.getContext("2d").drawImage(
    video,
    (w * r.x) / 1000,
    (h * r.y) / 1000,
    (w * r.w) / 1000,
    (h * r.h) / 1000,
    0,
    0,
    c.width,
    c.height,
  );
  return kind === "crop" ? c.toDataURL() : c.toDataURL("image/jpeg", 0.78);
}
sky.on("ui", async (name, data) => {
  if (name === "updateProgress") {
    $("checkUpdates").disabled = !!data;
    $("updateStatus").textContent = data || tr("Updates from GitHub");
    return;
  }
  switch (name) {
    case "setup":
      input.value = data;
      refresh();
      if ($("settings").hidden) $("gear").click();
      break;
    case "reconnect":
      if ($("settings").hidden) openSettings(null, true);
      break;
    case "model":
      displayModel(prefs.provider, data);
      break;
    case "focus":
      input.focus();
      break;
    case "clarify":
      renderClarify(data);
      break;
    case "speak":
      speakText(data);
      break;
    case "status":
      status(data);
      break;
    case "busy":
      busy = data;
      refresh();
      break;
    case "reset":
      reset();
      break;
    case "release":
      release();
      break;
    case "cancel":
      if (recorder?.state === "recording") recorder.stop();
      break;
    case "media":
      try {
        sky.send(
          "result",
          data.id,
          await media(data.kind, data.arg, data.fresh),
        );
      } catch (e) {
        sky.send("result", data.id, null, e.message);
      }
  }
});
input.focus();
