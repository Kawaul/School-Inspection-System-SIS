// Smoke test for the SRIS prototype. No browser required.
// Run with: node prototype/smoke-test.js
const fs = require("fs");
const vm = require("vm");
const path = require("path");

const APP = path.join(__dirname, "app.js");
const code = fs.readFileSync(APP, "utf8");
const store = new Map();

function boot() {
  const elements = new Map();
  const handlers = {};

  const makeElement = (id) => ({
    id,
    innerHTML: "",
    textContent: "",
    value: "",
    classList: { add() {}, remove() {} },
    dataset: {},
  });

  const getElement = (id) => {
    if (!elements.has(id)) elements.set(id, makeElement(id));
    return elements.get(id);
  };

  const ctxStub = new Proxy(
    { createLinearGradient: () => ({ addColorStop() {} }) },
    { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => ((t[k] = v), true) },
  );

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    window: { scrollTo() {}, confirm: () => true, setTimeout, clearTimeout },
    document: {
      getElementById: getElement,
      addEventListener: (type, fn) => {
        (handlers[type] = handlers[type] || []).push(fn);
      },
      createElement: (tag) =>
        tag !== "canvas"
          ? makeElement(tag)
          : { width: 0, height: 0, getContext: () => ctxStub, toDataURL: () => "data:image/jpeg;base64,TEST" },
    },
  };
  sandbox.globalThis = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);

  const click = (action, dataset = {}) => {
    const target = { dataset: { action, ...dataset }, id: "" };
    for (const fn of handlers.click || []) fn({ target: { closest: () => target } });
  };

  const submitLogin = (user, pass) => {
    getElement("username").value = user;
    getElement("password").value = pass;
    for (const fn of handlers.submit || []) fn({ target: { id: "login-form" }, preventDefault() {} });
  };

  return { app: getElement("app"), click, submitLogin };
}

const checks = [];
function check(name, fn) {
  try {
    const detail = fn();
    checks.push(`PASS ${name}${detail ? ` — ${detail}` : ""}`);
  } catch (error) {
    checks.push(`FAIL ${name} — ${error && error.message}`);
  }
}

const saved = () => JSON.parse(store.get("sris-prototype-v1") || "{}");
const roomCards = (html) => (html.match(/class="room-card/g) || []).length;

let ui = boot();

check("initial screen is login", () => {
  if (!ui.app.innerHTML.includes("เข้าสู่ระบบ")) throw new Error("login markup missing");
});

check("login goes to buildings", () => {
  ui.submitLogin("teacher", "1234");
  if (!ui.app.innerHTML.includes("ตึก 2")) throw new Error("buildings markup missing");
});

check("building 3 floor plan renders 54 rooms", () => {
  ui.click("select-building", { building: "3" });
  const count = roomCards(ui.app.innerHTML);
  if (count !== 54) throw new Error(`expected 54, got ${count}`);
  return `${count} rooms`;
});

check("building 4 floor plan renders 36 rooms", () => {
  ui.click("back-buildings");
  ui.click("select-building", { building: "4" });
  const count = roomCards(ui.app.innerHTML);
  if (count !== 36) throw new Error(`expected 36, got ${count}`);
  return `${count} rooms`;
});

check("open room 3203", () => {
  ui.click("back-buildings");
  ui.click("select-building", { building: "3" });
  ui.click("select-room", { room: "3203" });
  if (!ui.app.innerHTML.includes("3203")) throw new Error("room code missing");
});

check("capture + preview + use photo", () => {
  ui.click("select-problem", { problem: "ac" });
  if (!ui.app.innerHTML.includes("ถ่ายรูปหลักฐาน")) throw new Error("camera screen missing");
  ui.click("capture");
  if (!ui.app.innerHTML.includes("ใช้รูปนี้")) throw new Error("preview screen missing");
  ui.click("use-photo");
  if (!ui.app.innerHTML.includes("✓ 1 รูป")) throw new Error("photo count not shown");
});

check("second photo increments count", () => {
  ui.click("select-problem", { problem: "ac" });
  ui.click("capture");
  ui.click("use-photo");
  if (!ui.app.innerHTML.includes("✓ 2 รูป")) throw new Error("photo count not incremented");
});

check("delete problem and clear button visibility", () => {
  ui.click("back-floorplan");
  ui.click("select-room", { room: "3208" });
  ui.click("select-problem", { problem: "fan" });
  ui.click("capture");
  ui.click("use-photo");
  if (ui.app.innerHTML.includes('data-action="toggle-clear"')) {
    throw new Error("clear button visible while problems exist");
  }
  ui.click("remove-problem", { problem: "fan" });
  if (ui.app.innerHTML.includes("✓ 1 รูป")) throw new Error("problem not removed");
  if (!ui.app.innerHTML.includes('data-action="toggle-clear"')) {
    throw new Error("clear button missing after removal");
  }
});

check("finish blocked without any problem", () => {
  ui.click("select-room", { room: "3206" });
  ui.click("finish-room");
  if (ui.app.innerHTML.includes("ยืนยันเสร็จสิ้น")) throw new Error("finish screen opened with no data");
});

check("finish flow marks room done", () => {
  ui.click("select-room", { room: "3203" });
  ui.click("finish-room");
  if (!ui.app.innerHTML.includes("ยืนยันเสร็จสิ้น")) throw new Error("finish screen missing");
  if (!ui.app.innerHTML.includes("2 รูป")) throw new Error("summary missing photo count");
  ui.click("confirm-finish");
  if (saved().rooms["3203"].status !== "done") throw new Error("status not done");
});

check("unavailable flow", () => {
  ui.click("select-room", { room: "3204" });
  ui.click("unavailable");
  ui.click("select-reason", { reason: "ห้องล็อก" });
  ui.click("confirm-unavailable");
  if (saved().rooms["3204"].status !== "unavailable") throw new Error("status not unavailable");
  if (saved().rooms["3204"].reason !== "ห้องล็อก") throw new Error("reason missing");
});

check("unavailable with custom reason requires text", () => {
  ui.click("select-room", { room: "3207" });
  ui.click("unavailable");
  ui.click("select-reason", { reason: "อื่น ๆ" });
  ui.click("confirm-unavailable");
  if (saved().rooms["3207"]?.status === "unavailable") throw new Error("saved empty custom reason");
});

check("clear room flow", () => {
  ui.click("select-room", { room: "3205" });
  ui.click("toggle-clear");
  ui.click("finish-room");
  ui.click("confirm-finish");
  if (!saved().rooms["3205"].clear) throw new Error("clear flag missing");
});

check("ranking tabs render", () => {
  ui.click("ranking");
  ui.click("ranking-tab", { tab: "term" });
  if (!ui.app.innerHTML.includes("ภาคเรียน")) throw new Error("term tab missing");
});

check("no image data persisted to localStorage", () => {
  const raw = store.get("sris-prototype-v1");
  if (raw.includes("data:image")) throw new Error("base64 image persisted");
  return `${Math.round(raw.length / 1024)} KB state`;
});

check("reload while on camera screen recovers to room", () => {
  const state = saved();
  state.screen = "camera";
  state.building = 3;
  state.room = "3203";
  store.set("sris-prototype-v1", JSON.stringify(state));

  ui = boot();
  if (!ui.app.innerHTML.includes("ห้องนี้มีปัญหาไหม")) throw new Error("did not recover to room screen");
});

check("invalid persisted room falls back safely", () => {
  const state = saved();
  state.screen = "room";
  state.building = 3;
  state.room = "9999";
  store.set("sris-prototype-v1", JSON.stringify(state));
  ui = boot();
  if (ui.app.innerHTML.includes("9999")) throw new Error("invalid room rendered");
  if (!ui.app.innerHTML.includes("ชั้น 1")) throw new Error("did not fall back to floor plan");
});

check("progress survives reload", () => {
  ui = boot();
  if (!ui.app.innerHTML.includes("ตรวจแล้ว 3 / 54")) throw new Error("progress not restored");
});

console.log(checks.join("\n"));
const failed = checks.filter((line) => line.startsWith("FAIL"));
console.log(`\n${checks.length - failed.length}/${checks.length} passed`);
process.exit(failed.length ? 1 : 0);
