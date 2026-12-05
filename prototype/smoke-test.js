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
  const scrolled = [];
  const confirmCalls = [];
  let confirmValue = true;

  const makeElement = (id) => ({
    id,
    innerHTML: "",
    textContent: "",
    value: "",
    classList: { add() {}, remove() {} },
    dataset: {},
    scrollIntoView() {
      scrolled.push(id);
    },
  });

  const getElement = (id) => {
    if (!elements.has(id)) elements.set(id, makeElement(id));
    return elements.get(id);
  };

  const ctxStub = new Proxy(
    { createLinearGradient: () => ({ addColorStop() {} }) },
    { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => ((t[k] = v), true) },
  );

  class FileReaderStub {
    readAsDataURL(file) {
      this.result = file.result;
      if (typeof this.onload === "function") this.onload();
    }
  }

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    FileReader: FileReaderStub,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    window: {
      scrollTo() {},
      confirm: (message) => {
        confirmCalls.push(message);
        return confirmValue;
      },
      setTimeout,
      clearTimeout,
    },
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

  const searchRoom = (code) => {
    getElement("room-search").value = code;
    for (const fn of handlers.submit || []) fn({ target: { id: "room-search-form" }, preventDefault() {} });
  };

  const typeInto = (id, value) => {
    for (const fn of handlers.input || []) fn({ target: { id, value } });
  };

  const attachFiles = (id, files) => {
    for (const fn of handlers.change || []) fn({ target: { id, files } });
  };

  return {
    app: getElement("app"),
    click,
    submitLogin,
    searchRoom,
    typeInto,
    attachFiles,
    scrolled,
    confirmCalls,
    setConfirm: (value) => {
      confirmValue = value;
    },
  };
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

check("initial screen is role selection", () => {
  if (!ui.app.innerHTML.includes("สำหรับครูเวร")) throw new Error("teacher role missing");
  if (!ui.app.innerHTML.includes("สำหรับนักเรียน")) throw new Error("student role missing");
});

check("welcome opens the teacher login form", () => {
  ui.click("go-login");
  if (!ui.app.innerHTML.includes('id="login-form"')) throw new Error("login form missing");
});

check("welcome opens public ranking without login", () => {
  ui.click("back-welcome");
  ui.click("public");
  if (!ui.app.innerHTML.includes("โหมดนักเรียน")) throw new Error("public screen missing");
  ui.click("back-welcome");
  if (!ui.app.innerHTML.includes("สำหรับนักเรียน")) throw new Error("did not return to welcome");
});

check("login goes to buildings", () => {
  ui.click("go-login");
  ui.submitLogin("teacher", "1234");
  if (!ui.app.innerHTML.includes("ตึก 2")) throw new Error("buildings markup missing");
});

check("building 3 floor plan renders 54 rooms and 9 floor chips", () => {
  ui.click("select-building", { building: "3" });
  const count = roomCards(ui.app.innerHTML);
  const chips = (ui.app.innerHTML.match(/class="floor-chip/g) || []).length;
  if (count !== 54) throw new Error(`expected 54 rooms, got ${count}`);
  if (chips !== 9) throw new Error(`expected 9 chips, got ${chips}`);
  return `${count} rooms · ${chips} chips`;
});

check("floor chip jumps to that floor", () => {
  ui.scrolled.length = 0;
  ui.click("jump-floor", { floor: "5" });
  if (!ui.scrolled.includes("floor-5")) throw new Error("did not scroll to floor 5");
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
  if (ui.app.innerHTML.includes('data-action="mark-clear"')) {
    throw new Error("clear button visible while problems exist");
  }
  ui.click("remove-problem", { problem: "fan" });
  if (ui.app.innerHTML.includes("✓ 1 รูป")) throw new Error("problem not removed");
  if (!ui.app.innerHTML.includes('data-action="mark-clear"')) {
    throw new Error("clear button missing after removal");
  }
  ui.click("back-floorplan");
});

check("finish flow marks room done and keeps floor", () => {
  ui.scrolled.length = 0;
  ui.click("select-room", { room: "3203" });
  ui.click("finish-room");
  if (!ui.app.innerHTML.includes("ยืนยันเสร็จสิ้น")) throw new Error("finish screen missing");
  if (!ui.app.innerHTML.includes("2 รูป")) throw new Error("summary missing photo count");
  ui.click("confirm-finish");
  const room = saved().rooms["3203"];
  if (room.status !== "done") throw new Error("status not done");
  if (room.clear) throw new Error("problem room should not be clear");
  if (!ui.scrolled.includes("floor-2")) throw new Error("did not return to floor 2");
});

check("clean room saves with one tap", () => {
  ui.click("select-room", { room: "3206" });
  ui.click("mark-clear");
  const room = saved().rooms["3206"];
  if (room.status !== "done" || !room.clear) throw new Error("clean room not saved");
  if (!ui.app.innerHTML.includes("ตรวจแล้ว")) throw new Error("did not return to floor plan");
});

check("tapping a confirmed room asks before editing", () => {
  ui.confirmCalls.length = 0;
  ui.click("select-room", { room: "3206" });
  if (!ui.confirmCalls.some((message) => message.includes("3206"))) {
    throw new Error("no edit confirmation for 3206");
  }
  if (!ui.app.innerHTML.includes("กำลังแก้ไขห้องที่ยืนยันแล้ว")) throw new Error("editing banner missing");
  ui.click("mark-clear");
});

check("leaving edit without saving restores the room", () => {
  ui.click("select-room", { room: "3203" });
  ui.click("remove-problem", { problem: "ac" });
  if (ui.app.innerHTML.includes("✓ 2 รูป")) throw new Error("problem not removed in edit");

  ui.setConfirm(false);
  ui.click("back-floorplan");
  if (!ui.app.innerHTML.includes("ห้องนี้มีปัญหาไหม")) throw new Error("left room despite cancelling");

  ui.setConfirm(true);
  ui.click("back-floorplan");
  const room = saved().rooms["3203"];
  if (room.problems.ac?.count !== 2) throw new Error("edit was not discarded");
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

check("public ranking page opens without login", () => {
  ui.click("back-floorplan");
  ui.click("public");
  if (!ui.app.innerHTML.includes("โหมดนักเรียน")) throw new Error("public header missing");
  if (!ui.app.innerHTML.includes('class="ranking-btn"')) throw new Error("ranking rows missing");
});

check("public ranking tabs and building filter", () => {
  ui.click("public-tab", { tab: "term" });
  if (!ui.app.innerHTML.includes("ภาคเรียน")) throw new Error("term tab missing");
  ui.click("public-building", { building: "4" });
  if (!ui.app.innerHTML.includes('data-building="4"')) throw new Error("building filter missing");
  if (!ui.app.innerHTML.includes("อันดับตึก 4")) throw new Error("building rank scope label missing");
  const codes = [...ui.app.innerHTML.matchAll(/rank-room">(\d{4})</g)].map((match) => match[1]);
  if (!codes.length) throw new Error("no ranking rows for building 4");
  if (!codes.every((code) => code.startsWith("4"))) {
    throw new Error(`non-building-4 room in list: ${codes.join(",")}`);
  }
});

check("ranking uses shared ranks and lists extra tied rooms", () => {
  ui.click("public-building", { building: "all" });
  ui.click("public-tab", { tab: "week" });
  const html = ui.app.innerHTML;
  const badges = [...html.matchAll(/class="rank">(\d+)</g)].map((match) => Number(match[1]));
  if (badges.length !== 10) throw new Error(`expected 10 rows, got ${badges.length}`);
  if (badges[0] !== badges[9]) throw new Error(`top rows should share a rank, got ${badges.join(",")}`);

  const link = html.match(/data-action="show-tied" data-score="(\d+)"/);
  if (!link) throw new Error("tie link missing");
  const score = link[1];
  ui.click("show-tied", { score });
  if (!ui.app.innerHTML.includes(`ห้องที่ได้ ${score} ครั้ง`)) throw new Error("tied screen missing");

  const codes = [...ui.app.innerHTML.matchAll(/data-action="open-room" data-room="(\d{4})"/g)].map(
    (match) => match[1],
  );
  if (codes.length <= 10) throw new Error(`expected more than 10 tied rooms, got ${codes.length}`);

  ui.click("open-room", { room: codes[0] });
  if (!ui.app.innerHTML.includes("อันดับ")) throw new Error("room detail missing");
  if (!ui.app.innerHTML.includes("ร่วม")) throw new Error("shared rank label missing");
  ui.click("back-public");
});

check("public room detail shows stats and history", () => {
  ui.click("open-room", { room: "3203" });
  if (!ui.app.innerHTML.includes("3203 ·")) throw new Error("room detail title missing");
  if (!ui.app.innerHTML.includes("· ตึก 3")) throw new Error("building rank missing");
  if (!ui.app.innerHTML.includes("ทั้งโรงเรียน")) throw new Error("overall rank missing");
  if (!ui.app.innerHTML.includes("ประวัติ 7 วัน")) throw new Error("history missing");
});

check("public evidence viewer shows photos", () => {
  ui.click("view-evidence", { offset: "0" });
  if (!ui.app.innerHTML.includes("หลักฐาน · 3203")) throw new Error("evidence screen missing");
  if (!ui.app.innerHTML.includes('class="preview-img"')) throw new Error("evidence image missing");
  ui.click("back-detail");
  if (!ui.app.innerHTML.includes("ประวัติ 7 วัน")) throw new Error("did not return to room detail");
});

check("public room search validates the code", () => {
  ui.click("back-public");
  ui.searchRoom("9999");
  if (!ui.app.innerHTML.includes("โหมดนักเรียน")) throw new Error("navigated on invalid code");
  ui.searchRoom("4101");
  if (!ui.app.innerHTML.includes("4101 ·")) throw new Error("valid search did not open room");
});

check("public appeal requires reason and evidence, then submits", () => {
  ui.click("open-room", { room: "3203" });
  ui.click("appeal", { offset: "0" });
  if (!ui.app.innerHTML.includes("ยื่นคำร้องขอคืนคะแนน")) throw new Error("appeal form missing");

  ui.click("submit-appeal");
  if (!ui.app.innerHTML.includes("ยื่นคำร้องขอคืนคะแนน")) throw new Error("submitted empty appeal");

  ui.typeInto("appeal-reason", "แอร์ชำรุด ปิดไม่ได้จริง ๆ");
  ui.attachFiles("appeal-files", [{ result: "data:image/jpeg;base64,AAAA" }]);
  if (!ui.app.innerHTML.includes('alt="หลักฐาน 1"')) throw new Error("attached file not previewed");

  ui.click("submit-appeal");
  if (!ui.app.innerHTML.includes("ส่งคำร้องเรียบร้อย")) throw new Error("appeal not submitted");
  if (!ui.app.innerHTML.includes("AP-")) throw new Error("appeal reference missing");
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
