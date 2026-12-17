const test = require("node:test");
const assert = require("node:assert/strict");
const {
  needsClarification,
  clarifyOpenMatches,
  clarifyMissingApp,
  clarifyPointingAmbiguity,
  isQuestion,
  resolveClarification,
} = require("../app/clarify");
const { Guard } = require("../app/controls/guard");
const { saveConfig } = require("../app/providers");

test("needsClarification asks before guessing incomplete or risky commands", () => {
  const open = needsClarification("open");
  assert.match(open.question, /open/i);
  assert.ok(open.options.some((o) => o.command === "open whatsapp"));

  const click = needsClarification("click", { numbersActive: false });
  assert.match(click.question, /numbers/i);
  assert.equal(needsClarification("click", { numbersActive: true }), null);

  const typeEmpty = needsClarification("type");
  assert.equal(typeEmpty.kind, "fill-template");
  assert.deepEqual(resolveClarification(typeEmpty, "Hello world"), {
    command: "type Hello world",
    confirmed: true,
  });

  const risky = needsClarification("delete all files");
  assert.equal(risky.kind, "confirm-command");
  assert.deepEqual(resolveClarification(risky, "yes please"), {
    command: "delete all files",
    confirmed: true,
  });
  assert.deepEqual(resolveClarification(risky, "cancel"), { cancelled: true });
});

test("clarifyOpenMatches detects multiple app candidates and resolves choices", () => {
  const apps = [
    { Name: "Python 3.13 (64-bit)", AppID: "py13" },
    { Name: "Python 3.14 (64-bit)", AppID: "py14" },
    { Name: "WhatsApp", AppID: "wa" },
  ];
  assert.equal(clarifyOpenMatches("WhatsApp", [apps[2]]), null);
  const prompt = clarifyOpenMatches("python", [apps[0], apps[1]]);
  assert.match(prompt.question, /multiple matches/i);
  assert.deepEqual(resolveClarification(prompt, "the second one"), {
    command: "open Python 3.14 (64-bit)",
    confirmed: false,
  });
  assert.deepEqual(resolveClarification(prompt, "Python 3.13 (64-bit)"), {
    command: "open Python 3.13 (64-bit)",
    confirmed: false,
  });

  const missing = clarifyMissingApp("NotionApp");
  assert.match(missing.question, /couldn't find/i);
  assert.equal(missing.options[0].label, "Search Google");
});

test("Guard.pointInfo reports ambiguous controls for clarification", async () => {
  const control = (id) => ({
    id,
    role: "button",
    name: "Save",
    x: 100,
    y: 100,
    width: 80,
    height: 30,
  });
  const guard = new Guard({
    bounds: () => ({ x: 0, y: 0, width: 1000, height: 1000 }),
    access: {
      run: async () => ({
        window: "app",
        controls: [control("1"), control("2")],
      }),
      close() {},
    },
    read: async () => "frame",
    patchMatches: () => true,
    approve: async () => true,
    showLabel() {},
  });
  const info = await guard.pointInfo("point to Save");
  assert.deepEqual(info, { status: "ambiguous", count: 2, label: "Save" });
  const c = clarifyPointingAmbiguity(info.label, info.count);
  assert.match(c.question, /2 controls matching/);
});

test("isQuestion detects AI clarification questions and resolveClarification forwards answers", () => {
  assert.equal(isQuestion("Which account should I send from?"), true);
  assert.equal(isQuestion("Do you mean Gmail or Outlook"), true);
  assert.equal(isQuestion("Opened Chrome."), false);

  const pending = {
    kind: "ai-followup",
    question: "Which account?",
    options: [{ label: "Cancel", cancel: true }],
  };
  assert.deepEqual(resolveClarification(pending, "Use Gmail"), {
    forward: "User clarification for your question: Use Gmail",
  });
});

test("saveConfig defaults talkBack to true and persists false", () => {
  const on = saveConfig(
    {},
    { provider: "ollama", model: "qwen3-vl:2b-instruct", preferences: "" },
    {},
    {},
  );
  assert.equal(on.talkBack, true);
  const off = saveConfig(
    on,
    {
      provider: "ollama",
      model: "qwen3-vl:2b-instruct",
      preferences: "",
      talkBack: false,
    },
    {},
    {},
  );
  assert.equal(off.talkBack, false);
});
