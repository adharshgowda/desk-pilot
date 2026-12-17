const { quickCommand } = require("./languages");
const { shortcut } = require("./shortcuts");
const folders = ["desktop", "downloads", "documents", "pictures", "videos"];
const programs = {
  calendar: ["Calendar", "outlookcal:"],
  mail: ["Mail", "mailto:"],
  email: ["Mail", "mailto:"],
  calculator: ["Calculator", "calc.exe"],
  notes: ["Notes", "notepad.exe"],
  files: ["Finder", "explorer.exe"],
  browser: ["Safari", "https://www.google.com"],
  settings: ["System Settings", "ms-settings:"],
  music: ["Music", "spotify:"],
  camera: ["Photo Booth", "microsoft.windows.camera:"],
  spotify: ["Spotify", "spotify:"],
  chrome: ["Google Chrome", "chrome.exe"],
  slack: ["Slack", "slack:"],
  textedit: ["TextEdit", "notepad.exe"],
  notepad: ["TextEdit", "notepad.exe"],
  whatsapp: ["WhatsApp", "https://web.whatsapp.com"],
  gmail: ["Mail", "https://mail.google.com"],
  outlook: ["Microsoft Outlook", "mailto:"],
  edge: ["Microsoft Edge", "msedge.exe"],
  terminal: ["Terminal", "wt.exe"],
  vscode: ["Visual Studio Code", "code.cmd"],
  telegram: ["Telegram", "https://web.telegram.org"],
  discord: ["Discord", "https://discord.com/app"],
  teams: ["Microsoft Teams", "msteams:"],
  zoom: ["zoom.us", "zoommtg:"],
  word: ["Microsoft Word", "winword.exe"],
  excel: ["Microsoft Excel", "excel.exe"],
  paint: ["Preview", "mspaint.exe"],
  taskmanager: ["Activity Monitor", "taskmgr.exe"],
};
const appNames = [...Object.keys(programs), ...folders];
// Names models often use for the same programs.
const aliases = {
  safari: "browser",
  "web browser": "browser",
  "default browser": "browser",
  "google chrome": "chrome",
  finder: "files",
  "file explorer": "files",
  "system settings": "settings",
  "system preferences": "settings",
  "photo booth": "camera",
  "apple music": "music",
  "vs code": "vscode",
  "visual studio code": "vscode",
  "whatsapp desktop": "whatsapp",
  "google mail": "gmail",
  "microsoft edge": "edge",
  "windows terminal": "terminal",
  "task manager": "taskmanager",
};
// "Chrome", "Google Chrome.app" and "Safari" mean listed programs.
function appName(text) {
  const name = text
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/\.app$/, "");
  return Object.hasOwn(aliases, name) ? aliases[name] : name;
}
// Every desktop driver accepts these chords.
const chordPattern =
  "(?:(?:primary|ctrl|alt|shift|meta)\\s*\\+\\s*){0,4}(?:[a-z0-9,./=[\\]-]|space|enter|tab|escape|backspace|delete|home|end|left|right|up|down|pageup|pagedown)";
const chordOnly = new RegExp("^" + chordPattern + "$", "i");

function spoken(input) {
  return input
    .trim()
    .toLowerCase()
    .replace(/[.!?]+$/, "")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^(?:hey,? )?desk ?pilote?,? /, "")
    .replace(/^(?:can you |could you )/, "")
    .replace(/^please,? /, "")
    .replace(/,? please$/, "");
}
function isSafeOpenTarget(raw) {
  const value = String(raw || "").trim();
  if (!value || value.length > 500 || /[\u0000-\u001f]/.test(value))
    return false;
  const lower = value.toLowerCase();
  if (["__proto__", "constructor", "prototype"].includes(lower)) return false;
  if (/^(?:javascript|vbscript|data):/i.test(lower)) return false;
  return true;
}

function local(
  input,
  language,
  platform = process.platform,
  { fullAccess = false } = {},
) {
  const typed = /^type ([\s\S]+)$/i.exec(input.trimStart());
  if (typed && typed[1].trim()) return { action: "type", text: typed[1] };
  const label = /^label ([\s\S]+)$/i.exec(input.trim());
  if (label) return { action: "label", text: label[1], x: 500, y: 400 };
  const text = spoken(input);
  const open =
    /^open (?:(?:my|the) )?([a-z]+(?: [a-z]+){0,3}?)( folder)?$/.exec(text);
  if (open) {
    const resolved = appName(open[1]);
    if (
      folders.includes(resolved) ||
      (!open[2] && Object.hasOwn(programs, resolved))
    )
      return { action: "open", text: resolved };
  }
  if (fullAccess) {
    const anyOpen = /^(?:open|launch|start|go to) (.+)$/i.exec(
      input.trim().replace(/[.!?]+$/, ""),
    );
    const target = anyOpen?.[1]?.trim();
    if (
      target &&
      isSafeOpenTarget(target) &&
      !/\b(?:and|then)\b|[;&|`$]/i.test(target)
    )
      return { action: "open", text: target };
  }
  const step = shortcut(text, platform);
  if (step) return step;
  // Keep punctuation keys (press primary+.) intact.
  const key = new RegExp("^press (" + chordPattern + ")$", "i");
  const chord = key.exec(input.trim()) || key.exec(text);
  if (chord) return { action: "press", text: chord[1] };
  if (text === "click") return { action: "click" };
  const record = /^record (\d+)(?: seconds?)?$/.exec(text);
  if (record) return { action: "record", seconds: +record[1] };
  return quickCommand(input, language);
}

// Resolve a short follow-up only after a successful local scroll. Never infer
// clicks, target coordinates, or a direction from a model's previous actions.
class LocalCommands {
  constructor(now = () => performance.now()) {
    this.now = now;
  }
  reset() {
    this.previous = null;
  }
  match(input, language = "auto", options) {
    const previous = this.previous;
    this.reset();
    if (
      previous &&
      this.now() - previous.at < 15000 &&
      (/^(?:a little more|a bit more|scroll a little more)$/.test(
        spoken(input),
      ) ||
        (["auto", "zh", "zh-Hans", "zh-Hant"].includes(language) &&
          /^(?:再滚动一点|再滾動一點|再捲動一點)[。！？.!?]?$/.test(
            input.trim(),
          )))
    )
      return { action: "scroll", dy: previous.direction * 200 };
    return local(input, language, process.platform, options);
  }
  completed(step) {
    if (step.action === "scroll" && step.dy)
      this.previous = { at: this.now(), direction: Math.sign(step.dy) };
  }
}
const actions = [
  "open",
  "move",
  "click",
  "double_click",
  "right_click",
  "scroll",
  "press",
  "type",
  "label",
  "box",
  "line",
  "copy_region",
  "record",
  "wait",
];
const number = { type: "number", minimum: 0, maximum: 1000 };
const maxSteps = 8;
const tool = {
  type: "function",
  name: "desktop",
  description: `Perform 1–${maxSteps} ordered actions per call, including waits. All positions and dimensions use 0 to 1000 on each axis. Inspect the new screen before the next batch.`,
  parameters: {
    type: "object",
    required: ["steps"],
    properties: {
      steps: {
        type: "array",
        minItems: 1,
        maxItems: maxSteps,
        items: {
          type: "object",
          required: ["action"],
          properties: {
            action: { type: "string", enum: actions },
            x: number,
            y: number,
            w: number,
            h: number,
            text: {
              type: "string",
              description:
                "Literal typing, label, shortcut or app name: " +
                appNames.join(", "),
            },
            dy: {
              type: "integer",
              description: "Scroll amount. Positive down.",
            },
            seconds: {
              type: "number",
              description: "Recording length, 1–15 seconds",
            },
          },
        },
      },
    },
  },
};
function validate(steps, { fullAccess = false } = {}) {
  if (!Array.isArray(steps) || !steps.length || steps.length > maxSteps)
    throw Error(`Expected 1–${maxSteps} actions`);
  for (const s of steps) {
    if (s?.action === "move_by") {
      if (
        !Number.isFinite(s.dx) ||
        !Number.isFinite(s.dy) ||
        Math.abs(s.dx) > 1000 ||
        Math.abs(s.dy) > 1000
      )
        throw Error("Invalid move offset");
      continue;
    }
    if (!s || !actions.includes(s.action)) throw Error("Unsupported action");
    const { action: a, x, y, w, h } = s;
    if (
      ["open", "type", "press", "label"].includes(a) &&
      (typeof s.text !== "string" || !s.text || s.text.length > 5000)
    )
      throw Error("Invalid text");
    if (a === "open") {
      const name = appName(s.text);
      if (appNames.includes(name)) {
        s.text = name;
      } else if (fullAccess && isSafeOpenTarget(s.text)) {
        s.text = s.text.trim();
      } else {
        throw Error("Unsupported app");
      }
    }
    if (a === "press" && !chordOnly.test(s.text.trim()))
      throw Error("Unsupported shortcut");
    if (a === "scroll" && (!Number.isInteger(s.dy) || Math.abs(s.dy) > 3000))
      throw Error("Invalid scroll amount");
    if (
      a === "record" &&
      (!Number.isInteger(s.seconds) || s.seconds < 1 || s.seconds > 15)
    )
      throw Error("Record 1–15 seconds");
    if (
      ["move", "label", "line", "box", "copy_region"].includes(a) ||
      x != null ||
      y != null
    ) {
      if (![x, y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1000))
        throw Error("Invalid position");
    }
    if (
      ["box", "line", "copy_region"].includes(a) &&
      (![w, h].every((n) => Number.isFinite(n) && n > 0) ||
        x + w > 1000 ||
        y + h > 1000)
    )
      throw Error("Invalid region");
  }
  return steps;
}
module.exports = {
  spoken,
  local,
  LocalCommands,
  programs,
  folders,
  validate,
  tool,
  maxSteps,
};
