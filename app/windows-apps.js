const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFile, spawn } = require("node:child_process");
const { promisify } = require("node:util");

const execFileAsync = promisify(execFile);

const webShortcuts = {
  gmail: "https://mail.google.com",
  "google mail": "https://mail.google.com",
  "outlook web": "https://outlook.live.com",
  "whatsapp web": "https://web.whatsapp.com",
  youtube: "https://www.youtube.com",
  google: "https://www.google.com",
  github: "https://github.com",
  chatgpt: "https://chatgpt.com",
  drive: "https://drive.google.com",
  "google drive": "https://drive.google.com",
  maps: "https://maps.google.com",
  "google maps": "https://maps.google.com",
};

const appSynonyms = {
  email: ["outlook", "mail", "thunderbird", "gmail"],
  mail: ["outlook", "mail", "thunderbird", "gmail"],
  vscode: ["visual studio code", "code"],
  "vs code": ["visual studio code", "code"],
  whatsapp: ["whatsapp", "whatsapp desktop"],
  edge: ["microsoft edge", "msedge"],
  terminal: ["windows terminal", "terminal", "powershell", "command prompt"],
  cmd: ["command prompt", "cmd"],
  powershell: ["windows powershell", "powershell"],
  word: ["microsoft word", "word"],
  excel: ["microsoft excel", "excel"],
  powerpoint: ["microsoft powerpoint", "powerpoint"],
  teams: ["microsoft teams", "teams"],
  "task manager": ["task manager", "taskmgr"],
  taskmanager: ["task manager", "taskmgr"],
  paint: ["paint", "mspaint"],
  store: ["microsoft store"],
};

const fallbackTargets = {
  whatsapp: "https://web.whatsapp.com",
  email: "mailto:",
  telegram: "https://web.telegram.org",
  discord: "https://discord.com/app",
};

const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9\p{L}\p{N}]+/gu, " ")
    .trim();

const compact = (s) => norm(s).replace(/\s+/g, "");

function findAppMatches(query, apps, limit = 4) {
  if (!Array.isArray(apps) || !apps.length) return [];
  const qNorm = norm(query);
  const qCompact = compact(query);
  if (!qNorm) return [];
  const terms = appSynonyms[qNorm] || [qNorm];

  for (const term of terms) {
    const tNorm = norm(term);
    const tCompact = compact(term);
    const exact = apps.find(
      (a) => norm(a?.Name) === tNorm || compact(a?.Name) === tCompact,
    );
    if (exact) return [exact];
  }
  const found = [];
  const seen = new Set();
  for (const term of terms) {
    const tNorm = norm(term);
    const tCompact = compact(term);
    for (const a of apps) {
      if (!a?.Name || !a?.AppID || seen.has(a.AppID)) continue;
      const n = norm(a.Name);
      const c = compact(a.Name);
      if (
        n.startsWith(tNorm + " ") ||
        c.startsWith(tCompact) ||
        (tNorm.length >= 3 && n.includes(tNorm))
      ) {
        seen.add(a.AppID);
        found.push(a);
        if (found.length >= limit) return found;
      }
    }
  }
  return found;
}

function matchApp(query, apps) {
  return findAppMatches(query, apps, 1)[0] || null;
}

let cache = { at: 0, apps: [] };
async function getStartApps() {
  if (process.platform !== "win32") return [];
  if (Date.now() - cache.at < 60000 && cache.apps.length) return cache.apps;
  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; Get-StartApps | Select-Object Name,AppID | ConvertTo-Json -Compress",
      ],
      { timeout: 6000, windowsHide: true, maxBuffer: 2 * 1024 * 1024 },
    );
    const parsed = JSON.parse(stdout || "[]");
    const list = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
    cache = {
      at: Date.now(),
      apps: list.filter((a) => a && typeof a.Name === "string" && a.AppID),
    };
  } catch {
    return cache.apps;
  }
  return cache.apps;
}

function findLocalPath(raw, exists = fs.existsSync, home = os.homedir()) {
  const cleaned = String(raw || "")
    .trim()
    .replace(/^["']|["']$/g, "");
  if (!cleaned) return null;
  const expanded =
    cleaned.startsWith("~/") || cleaned.startsWith("~\\")
      ? path.join(home, cleaned.slice(2))
      : cleaned;
  if (
    (path.isAbsolute(expanded) || /^[a-zA-Z]:[\\/]/.test(expanded)) &&
    exists(expanded)
  )
    return expanded;
  const cleanName = cleaned.replace(/^the\s+|\s+folder$/gi, "").trim();
  if (!cleanName || cleanName.includes("..")) return null;
  for (const base of [
    home,
    path.join(home, "Desktop"),
    path.join(home, "Documents"),
    path.join(home, "Downloads"),
    path.join(home, "OneDrive"),
    path.join(home, "OneDrive", "Desktop"),
    path.join(home, "OneDrive", "Documents"),
  ]) {
    const candidate = path.join(base, cleanName);
    if (exists(candidate)) return candidate;
  }
  return null;
}

function resolveUrl(raw) {
  const trimmed = String(raw || "").trim();
  const key = trimmed.toLowerCase();
  if (Object.hasOwn(webShortcuts, key)) return webShortcuts[key];
  if (/^(?:https?|mailto):/i.test(trimmed)) return trimmed;
  if (/^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s]*)?$/i.test(trimmed))
    return "https://" + trimmed;
  return null;
}

async function resolveTarget(
  raw,
  {
    fullAccess = false,
    appsLoader = getStartApps,
    exists = fs.existsSync,
    home = os.homedir(),
  } = {},
) {
  const text = String(raw || "").trim();
  if (!text) return null;

  if (fullAccess) {
    const localPath = findLocalPath(text, exists, home);
    if (localPath) return { type: "path", target: localPath };
  }

  const key = norm(text);
  if (Object.hasOwn(webShortcuts, key) && (fullAccess || key === "gmail"))
    return { type: "url", target: webShortcuts[key] };

  if (fullAccess) {
    const url = resolveUrl(text);
    if (url) return { type: "url", target: url };
  }

  const apps = await appsLoader();
  const app = matchApp(text, apps);
  if (app) return { type: "appId", target: app.AppID, name: app.Name };

  if (Object.hasOwn(fallbackTargets, key))
    return { type: "url", target: fallbackTargets[key] };

  if (fullAccess) return { type: "shell", target: text };
  return null;
}

async function launchTarget(resolved, shell) {
  if (!resolved) throw Error("Could not find that app or location.");
  if (resolved.type === "url") {
    await shell.openExternal(resolved.target);
    return;
  }
  if (resolved.type === "path") {
    const err = await shell.openPath(resolved.target);
    if (err) throw Error(err);
    return;
  }
  if (resolved.type === "appId") {
    const target = resolved.target;
    if (/^[a-zA-Z]:\\/.test(target) && fs.existsSync(target)) {
      const err = await shell.openPath(target);
      if (!err) return;
    }
    await new Promise((resolve, reject) => {
      const child = spawn("explorer.exe", [`shell:AppsFolder\\${target}`], {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
      });
      child.once("error", reject);
      child.once("spawn", () => {
        child.unref();
        resolve();
      });
    });
    return;
  }
  if (resolved.type === "shell") {
    await new Promise((resolve, reject) => {
      const child = spawn("cmd.exe", ["/c", "start", "", resolved.target], {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
      });
      child.once("error", reject);
      child.once("spawn", () => {
        child.unref();
        resolve();
      });
    });
  }
}

module.exports = {
  webShortcuts,
  findAppMatches,
  matchApp,
  getStartApps,
  findLocalPath,
  resolveUrl,
  resolveTarget,
  launchTarget,
};
