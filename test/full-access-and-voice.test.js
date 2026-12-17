const test = require("node:test");
const assert = require("node:assert/strict");
const { local, validate } = require("../app/commands");
const { matchApp, resolveTarget } = require("../app/windows-apps");
const { Guard } = require("../app/controls/guard");
const { LocalVoiceClient } = require("../app/windows-speech");
const { saveConfig } = require("../app/providers");

test("built-in apps include whatsapp and email, and fullAccess opens anything safely", () => {
  assert.deepEqual(local("open whatsapp"), {
    action: "open",
    text: "whatsapp",
  });
  assert.deepEqual(local("open email"), { action: "open", text: "email" });
  assert.deepEqual(local("open gmail"), { action: "open", text: "gmail" });
  assert.deepEqual(local("open vs code"), { action: "open", text: "vscode" });

  assert.equal(local("open youtube.com"), undefined);
  assert.deepEqual(
    local("open youtube.com", "auto", "win32", { fullAccess: true }),
    {
      action: "open",
      text: "youtube.com",
    },
  );
  assert.deepEqual(
    local("launch Telegram", "auto", "win32", { fullAccess: true }),
    {
      action: "open",
      text: "Telegram",
    },
  );
  assert.equal(
    local("open downloads and erase them", "auto", "win32", {
      fullAccess: true,
    }),
    undefined,
  );

  assert.throws(
    () => validate([{ action: "open", text: "My Custom App" }]),
    /Unsupported app/,
  );
  assert.deepEqual(
    validate([{ action: "open", text: "My Custom App" }], { fullAccess: true }),
    [{ action: "open", text: "My Custom App" }],
  );
  assert.throws(
    () =>
      validate([{ action: "open", text: "javascript:alert(1)" }], {
        fullAccess: true,
      }),
    /Unsupported app/,
  );
});

test("windows-apps resolves Start Menu apps, synonyms, paths, and URLs", async () => {
  const apps = [
    { Name: "WhatsApp", AppID: "5319275A.WhatsAppDesktop!App" },
    { Name: "Outlook (new)", AppID: "Microsoft.OutlookForWindows!App" },
    { Name: "Visual Studio Code", AppID: "C:\\VSCode\\Code.exe" },
  ];
  assert.equal(
    matchApp("whatsapp", apps).AppID,
    "5319275A.WhatsAppDesktop!App",
  );
  assert.equal(
    matchApp("email", apps).AppID,
    "Microsoft.OutlookForWindows!App",
  );
  assert.equal(matchApp("vs code", apps).Name, "Visual Studio Code");

  const resolvedUrl = await resolveTarget("github.com", {
    fullAccess: true,
    appsLoader: async () => apps,
    exists: () => false,
  });
  assert.deepEqual(resolvedUrl, { type: "url", target: "https://github.com" });

  const resolvedPath = await resolveTarget("C:\\Users\\demo\\notes.txt", {
    fullAccess: true,
    appsLoader: async () => apps,
    exists: (p) => p === "C:\\Users\\demo\\notes.txt",
  });
  assert.deepEqual(resolvedPath, {
    type: "path",
    target: "C:\\Users\\demo\\notes.txt",
  });

  const resolvedApp = await resolveTarget("WhatsApp", {
    fullAccess: false,
    appsLoader: async () => apps,
    exists: () => false,
  });
  assert.deepEqual(resolvedApp, {
    type: "appId",
    target: "5319275A.WhatsAppDesktop!App",
    name: "WhatsApp",
  });
});

test("Guard skips interactive approval prompts when fullAccess is enabled", async () => {
  let asked = 0;
  const guard = new Guard({
    bounds: () => ({ x: 0, y: 0, width: 1000, height: 1000 }),
    access: { run: async () => null, close() {} },
    read: async () => "frame",
    patchMatches: () => true,
    approve: async () => {
      asked++;
      return true;
    },
    showLabel() {},
    fullAccess: () => true,
    delay: async () => {},
  });
  await guard.before({ action: "click", x: 100, y: 100 }, async () => {});
  assert.equal(asked, 0);
});

test("LocalVoiceClient recognizes local speech, runs commands, and forwards questions", async () => {
  const acted = [];
  const forwarded = [];
  const results = [];
  const phrases = ["open whatsapp", "what is on my screen"];
  const client = new LocalVoiceClient(
    {
      fullAccess: true,
      act: async (steps) => {
        acted.push(steps);
        return "";
      },
      status() {},
      done: (msg) => results.push(msg),
      error: (err) => assert.fail(err),
      forward: async (text) => forwarded.push(text),
    },
    {
      voiceReady: async () => {},
      recognize: async () => phrases.shift() || "",
    },
  );
  const loud = Buffer.alloc(client.rate / 25, 20);
  const quiet = Buffer.alloc(client.rate / 25, 0);
  const speak = async () => {
    for (let i = 0; i < 6; i++) client.audio(loud);
    for (let i = 0; i < 14; i++) client.audio(quiet);
    await new Promise((r) => setTimeout(r, 20));
  };
  await speak();
  await speak();
  assert.deepEqual(acted, [[{ action: "open", text: "whatsapp" }]]);
  assert.deepEqual(forwarded, ["what is on my screen"]);
  assert.match(results[0], /open whatsapp/);
});

test("saveConfig persists fullAccess permission", () => {
  const saved = saveConfig(
    {},
    {
      provider: "ollama",
      model: "qwen3-vl:2b-instruct",
      preferences: "",
      fullAccess: true,
    },
    {},
    {},
  );
  assert.equal(saved.fullAccess, true);
});
