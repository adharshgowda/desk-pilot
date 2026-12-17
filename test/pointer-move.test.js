const { test } = require("node:test");
const assert = require("node:assert/strict");
const { local, validate } = require("../app/commands");
const { relativeMoveStep } = require("../app/shortcuts");
const { Visibility } = require("../app/visibility");

test("local move pointer commands parse directions, coordinates, and center", () => {
  assert.deepEqual(local("move pointer to center"), {
    action: "move",
    x: 500,
    y: 500,
  });
  assert.deepEqual(local("move mouse to 250, 750"), {
    action: "move",
    x: 250,
    y: 750,
  });
  const right = local("move pointer right");
  assert.deepEqual(right, { action: "move_by", dx: 120, dy: 0 });
  validate([right]);

  const leftSmall = local("move mouse left a little");
  assert.deepEqual(leftSmall, { action: "move_by", dx: -45, dy: 0 });
  validate([leftSmall]);

  assert.deepEqual(
    relativeMoveStep(
      { dx: 120, dy: -200 },
      { x: 960, y: 540 },
      { x: 0, y: 0, width: 1920, height: 1080 },
    ),
    { action: "move", x: 620, y: 300 },
  );
  assert.deepEqual(
    relativeMoveStep(
      { dx: -900, dy: 900 },
      { x: 100, y: 900 },
      { x: 0, y: 0, width: 1000, height: 1000 },
    ),
    { action: "move", x: 0, y: 1000 },
  );
});

test("Visibility.park respects focused windows unless forced", () => {
  let visible = true;
  const win = {
    isDestroyed: () => false,
    isVisible: () => visible,
    isFocused: () => true,
    hide: () => {
      visible = false;
    },
    showInactive: () => {
      visible = true;
    },
  };
  const vis = new Visibility(win);
  assert.equal(vis.park(), false);
  assert.equal(visible, true);
  assert.equal(vis.park(null, true), true);
  assert.equal(visible, false);
  vis.restore();
  assert.equal(visible, true);
});

test("Windows driver falls back to SendInput virtual desktop move and reports elevated block", () => {
  Object.defineProperty(process, "platform", { value: "win32" });
  const sent = [];
  let setCursorResult = 0;
  let sendInputResult = 1;
  let admin = 0;
  const user32 = {
    func: (signature) => {
      if (signature.includes("SetCursorPos")) return () => setCursorResult;
      if (signature.includes("IsUserAnAdmin")) return () => admin;
      if (signature.includes("GetSystemMetrics"))
        return (idx) =>
          idx === 76 || idx === 77 ? 0 : idx === 78 ? 1920 : 1080;
      if (signature.includes("SendInput"))
        return (count, buf) => {
          sent.push(Buffer.from(buf));
          return sendInputResult ? count : 0;
        };
      return () => 1;
    },
  };
  const koffi = require.resolve("koffi");
  require.cache[koffi] = {
    id: koffi,
    filename: koffi,
    loaded: true,
    exports: { load: () => user32 },
  };
  delete require.cache[require.resolve("../app/native")];
  const driver = require("../app/native");
  driver.move({ x: 960, y: 540 });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].readUInt32LE(0), 0);
  assert.equal(sent[0].readUInt32LE(20), 0x8000 | 0x4000 | 0x0001);

  sendInputResult = 0;
  assert.throws(() => driver.move({ x: 960, y: 540 }), /elevated window/);
  admin = 1;
  assert.throws(
    () => driver.move({ x: 960, y: 540 }),
    /could not move the pointer/,
  );
});
