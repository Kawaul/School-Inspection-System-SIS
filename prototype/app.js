const BUILDINGS = {
  2: { name: "ตึก 2", floors: 9, roomsPerFloor: 6 },
  3: { name: "ตึก 3", floors: 9, roomsPerFloor: 6 },
  4: { name: "ตึก 4", floors: 9, roomsPerFloor: 4 },
};

const PROBLEMS = [
  { id: "floor", label: "พื้นไม่สะอาด" },
  { id: "ac", label: "แอร์เปิดอยู่" },
  { id: "fan", label: "พัดลมเปิดอยู่" },
  { id: "chair", label: "เก้าอี้ไม่เก็บ" },
  { id: "window", label: "หน้าต่างไม่สนิท" },
  { id: "trash", label: "มีขยะในถัง" },
  { id: "desk", label: "โต๊ะเรียนไม่เรียบร้อย" },
];

const UNAVAILABLE_REASONS = ["ห้องล็อก", "ไม่มีกุญแจ", "ห้องไม่เปิดใช้งาน", "อื่น ๆ"];
const STORAGE_KEY = "sris-prototype-v1";

function defaultState() {
  return {
    screen: "login",
    building: null,
    room: null,
    rooms: {},
    currentProblem: null,
    pendingPhoto: null,
    finishMode: null,
    unavailableReason: "",
    otherReason: "",
    rankingTab: "week",
    editing: false,
    editBackup: null,
    focusFloor: null,
  };
}

function normalizeState(value) {
  const next = { ...defaultState(), ...(value || {}) };
  next.pendingPhoto = null;
  next.currentProblem = null;
  next.finishMode = null;
  next.editing = false;
  next.editBackup = null;
  next.focusFloor = null;

  // "camera" and "preview" are transient: their in-memory state is not persisted,
  // so a reload returns to the room screen instead of crashing on a missing photo.
  const screens = ["login", "buildings", "floorplan", "room", "finish", "unavailable", "ranking"];
  if (!screens.includes(next.screen)) {
    next.screen = next.building ? (next.room ? "room" : "floorplan") : "login";
  }

  if (next.building && !BUILDINGS[next.building]) next.building = null;
  if (next.room && !allRooms(next.building).includes(next.room)) next.room = null;

  // Prototype stores only how many photos exist, never the image data itself,
  // so the saved state stays small and nothing is kept on the device.
  Object.values(next.rooms || {}).forEach((room) => {
    const problems = room && room.problems ? room.problems : {};
    Object.keys(problems).forEach((id) => {
      const entry = problems[id] || {};
      const count = Number(entry.count ?? (entry.photos ? entry.photos.length : 0));
      problems[id] = { count: Number.isFinite(count) ? count : 0 };
    });
    if (room) room.problems = problems;
  });

  if (["floorplan", "room", "finish", "unavailable"].includes(next.screen) && !next.building) {
    next.screen = "buildings";
  }
  if (["room", "finish", "unavailable"].includes(next.screen) && !next.room) {
    next.screen = "floorplan";
  }
  return next;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return normalizeState(raw ? JSON.parse(raw) : null);
  } catch {
    return defaultState();
  }
}

let state = loadState();

function saveState() {
  try {
    // Only counts are persisted; the pending photo stays in memory so the
    // browser never stores image data on the device.
    const { pendingPhoto, ...persisted } = state;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
  } catch {
    // Prototype only: ignore storage failures.
  }
}

function go(screen) {
  state.screen = screen;
  render();
}

function finishEditing() {
  state.editBackup = null;
  state.editing = false;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
  });
}

function roomCode(building, floor, room) {
  return `${building}${floor}${String(room).padStart(2, "0")}`;
}

function getRoom(code) {
  if (!state.rooms[code]) {
    state.rooms[code] = { status: "todo", clear: false, reason: "", problems: {} };
  }
  return state.rooms[code];
}

function allRooms(building) {
  const cfg = BUILDINGS[building];
  const rooms = [];
  for (let floor = 1; floor <= cfg.floors; floor += 1) {
    for (let room = 1; room <= cfg.roomsPerFloor; room += 1) {
      rooms.push(roomCode(building, floor, room));
    }
  }
  return rooms;
}

function buildingStats(building) {
  const rooms = allRooms(building);
  const done = rooms.filter((code) => state.rooms[code]?.status === "done").length;
  const unavailable = rooms.filter((code) => state.rooms[code]?.status === "unavailable").length;
  return { total: rooms.length, done, unavailable, inspected: done + unavailable };
}

function problemById(id) {
  return PROBLEMS.find((item) => item.id === id);
}

function topbar(title, backAction) {
  return `
    <div class="topbar">
      ${backAction ? `<button class="back" data-action="${backAction}" aria-label="ย้อนกลับ">‹</button>` : ""}
      <div class="topbar-title">${title}</div>
    </div>
  `;
}

function renderLogin() {
  return `
    <div class="login-hero">
      <div class="logo">SRIS</div>
      <h1>ระบบตรวจห้องเรียน</h1>
      <p class="muted">เข้าสู่ระบบสำหรับครูเวร</p>
    </div>
    <form id="login-form" class="stack" novalidate>
      <label class="field">
        <span>ชื่อผู้ใช้</span>
        <input id="username" autocomplete="username" placeholder="กรอกชื่อผู้ใช้" />
      </label>
      <label class="field">
        <span>รหัสผ่าน</span>
        <input id="password" type="password" autocomplete="current-password" placeholder="กรอกรหัสผ่าน" />
      </label>
      <button class="btn btn-primary" type="submit">เข้าสู่ระบบ</button>
    </form>
    <p class="muted center small">Prototype: กรอกอะไรก็ได้</p>
  `;
}

function renderBuildings() {
  const cards = Object.keys(BUILDINGS)
    .map((id) => {
      const building = Number(id);
      const cfg = BUILDINGS[building];
      const stats = buildingStats(building);
      const percent = stats.total ? Math.round((stats.inspected / stats.total) * 100) : 0;
      return `
        <button class="card building-card" data-action="select-building" data-building="${building}">
          <div class="building-name">${cfg.name}</div>
          <div class="muted">ตรวจแล้ว ${stats.inspected} / ${stats.total} ห้อง</div>
          <div class="progress"><span style="width:${percent}%"></span></div>
        </button>
      `;
    })
    .join("");

  return `
    ${topbar("สวัสดีครูเวร")}
    <p class="muted">เลือกตึกที่ต้องตรวจ</p>
    <div class="stack">${cards}</div>
    <div class="actions">
      <button class="btn btn-outline" data-action="ranking">ดูอันดับ (ตัวอย่าง)</button>
      <button class="btn btn-ghost" data-action="reset">เริ่มใหม่ (ล้างข้อมูล prototype)</button>
    </div>
  `;
}

function renderFloorplan() {
  const building = state.building;
  const cfg = BUILDINGS[building];
  const stats = buildingStats(building);
  const percent = stats.total ? Math.round((stats.inspected / stats.total) * 100) : 0;

  let floors = "";
  for (let floor = 1; floor <= cfg.floors; floor += 1) {
    let rooms = "";
    for (let room = 1; room <= cfg.roomsPerFloor; room += 1) {
      const code = roomCode(building, floor, room);
      const status = state.rooms[code]?.status || "todo";
      const label =
        status === "done" ? "✓ เสร็จสิ้น" : status === "unavailable" ? "ตรวจไม่ได้" : "ยังไม่ตรวจ";
      rooms += `
        <button class="room-card ${status}" data-action="select-room" data-room="${code}">
          <span class="room-code">${code}</span>
          <span class="room-status">${label}</span>
        </button>
      `;
    }
    floors += `
      <section class="floor" id="floor-${floor}" data-floor-section="${floor}">
        <h2 class="floor-title">ชั้น ${floor}</h2>
        <div class="room-grid ${cfg.roomsPerFloor === 4 ? "b4" : ""}">${rooms}</div>
      </section>
    `;
  }

  const complete = stats.inspected === stats.total;
  const nav = Array.from({ length: cfg.floors }, (_, index) => index + 1)
    .map(
      (floor) => `
        <button class="floor-chip" data-action="jump-floor" data-floor="${floor}" aria-label="ไปชั้น ${floor}">ชั้น ${floor}</button>
      `,
    )
    .join("");

  return `
    ${topbar(cfg.name, "back-buildings")}
    <div class="progress-row"><span>ตรวจแล้ว ${stats.inspected} / ${stats.total}</span><span>${percent}%</span></div>
    <div class="progress"><span style="width:${percent}%"></span></div>
    ${complete ? `<div class="banner success" style="margin-top:16px">🎉 ตรวจครบทุกห้องในตึกนี้แล้ว</div>` : ""}
    <nav class="floor-nav" aria-label="เลือกชั้น">${nav}</nav>
    ${floors}
    <div class="legend">
      <span><i class="dot todo"></i>ยังไม่ตรวจ</span>
      <span><i class="dot done"></i>เสร็จสิ้น</span>
      <span><i class="dot unavailable"></i>ตรวจไม่ได้</span>
    </div>
  `;
}

function renderRoom() {
  const code = state.room;
  const room = getRoom(code);
  const building = Number(code[0]);
  const floor = Number(code[1]);

  const problems = PROBLEMS.map((problem) => ({
    ...problem,
    count: room.problems[problem.id]?.count || 0,
  }));
  const found = problems.filter((problem) => problem.count > 0);
  const photoCount = found.reduce((sum, problem) => sum + problem.count, 0);
  const hasProblems = found.length > 0;

  const rows = problems
    .map(
      (problem) => `
      <div class="problem-row ${problem.count > 0 ? "selected" : ""}">
        <button class="problem-main" data-action="select-problem" data-problem="${problem.id}">
          <span>${problem.label}</span>
          <span class="problem-meta">${problem.count > 0 ? `✓ ${problem.count} รูป` : "แตะเพื่อถ่ายรูป"}</span>
        </button>
        ${
          problem.count > 0
            ? `<button class="problem-delete" data-action="remove-problem" data-problem="${problem.id}">ลบ</button>`
            : ""
        }
      </div>
    `,
    )
    .join("");

  const primary = hasProblems
    ? `<button class="btn btn-success" data-action="finish-room">เสร็จสิ้นการตรวจ (${found.length} ข้อ)</button>`
    : `<button class="btn btn-primary" data-action="mark-clear">${
        state.editing && room.clear ? "บันทึกและกลับ" : "ห้องนี้เรียบร้อย"
      }</button>`;

  return `
    ${topbar(`${code} · ${BUILDINGS[building].name} ชั้น ${floor}`, "back-floorplan")}
    ${
      state.editing
        ? `<div class="banner info">กำลังแก้ไขห้องที่ยืนยันแล้ว<br />การแก้ไขจะถูกบันทึกเมื่อกดปุ่มด้านล่าง</div>`
        : ""
    }
    <p class="lead">ห้องนี้มีปัญหาไหม?</p>
    ${room.clear ? `<div class="banner success">✓ ห้องนี้เรียบร้อย ไม่มีปัญหา</div>` : ""}
    ${
      hasProblems
        ? `<div class="banner info">พบปัญหาแล้ว ${found.length} ข้อ · ${photoCount} รูป<br />เลือกปัญหาอื่นต่อ หรือกดเสร็จสิ้น</div>`
        : ""
    }
    <div class="stack">${rows}</div>
    <div class="actions">
      ${primary}
      <button class="btn btn-ghost" data-action="unavailable">ตรวจไม่ได้</button>
    </div>
  `;
}

function renderCamera() {
  const problem = problemById(state.currentProblem) || { label: "ไม่ระบุปัญหา" };
  return `
    ${topbar("ถ่ายรูปหลักฐาน", "back-room")}
    <p class="muted">${state.room} · ${problem.label}</p>
    <div class="camera-view">
      <div class="camera-grid"></div>
      <div class="camera-hint">ภาพจำลอง<br />prototype จะสร้างรูปตัวอย่างให้</div>
    </div>
    <p class="center muted">ถ่ายเฉพาะจุดที่มีปัญหา</p>
    <button class="btn btn-primary shutter" data-action="capture">ถ่ายรูป</button>
    <button class="btn btn-ghost" data-action="back-room">ยกเลิก</button>
  `;
}

function renderPreview() {
  const problem = problemById(state.currentProblem) || { label: "ไม่ระบุปัญหา" };
  return `
    ${topbar("ตรวจสอบรูป", "back-camera")}
    <p class="muted">${state.room} · ${problem.label}</p>
    <img class="preview-img" src="${state.pendingPhoto}" alt="รูปหลักฐานจำลอง" />
    <div class="stack">
      <button class="btn btn-success" data-action="use-photo">ใช้รูปนี้</button>
      <button class="btn btn-outline" data-action="retake">ถ่ายใหม่</button>
    </div>
  `;
}

function renderFinish() {
  const room = getRoom(state.room);
  const entries = Object.entries(room.problems).filter(([, value]) => (value.count || 0) > 0);
  const photoCount = entries.reduce((sum, [, value]) => sum + (value.count || 0), 0);

  return `
    ${topbar(state.editing ? "ยืนยันการแก้ไข" : "ยืนยันเสร็จสิ้น", "back-room")}
    <div class="card">
      <div class="summary-room">${state.room}</div>
      <p>พบปัญหา ${entries.length} ข้อ · ${photoCount} รูป</p>
      <ul class="summary-list">
        ${entries
          .map(([id, value]) => {
            const problem = problemById(id) || { label: "ไม่ระบุปัญหา" };
            return `<li><span>${problem.label}</span><span>${value.count} รูป</span></li>`;
          })
          .join("")}
      </ul>
    </div>
    <div class="stack">
      <button class="btn btn-success" data-action="confirm-finish">
        ${state.editing ? "ยืนยันการแก้ไข" : "ยืนยันเสร็จสิ้น"}
      </button>
      <button class="btn btn-outline" data-action="back-room">กลับไปแก้ไข</button>
    </div>
  `;
}

function renderUnavailable() {
  return `
    ${topbar("ตรวจไม่ได้", "back-room")}
    <p class="lead">เลือกเหตุผล</p>
    <div class="stack">
      ${UNAVAILABLE_REASONS.map(
        (reason) => `
          <button class="btn ${state.unavailableReason === reason ? "btn-primary" : "btn-outline"}"
            data-action="select-reason" data-reason="${reason}">${reason}</button>
        `,
      ).join("")}
    </div>
    ${
      state.unavailableReason === "อื่น ๆ"
        ? `
          <label class="field" style="margin-top:16px">
            <span>ระบุเหตุผล</span>
            <input id="other-reason" value="${escapeHtml(state.otherReason)}" placeholder="พิมพ์เหตุผล" />
          </label>
        `
        : ""
    }
    <div class="actions">
      <button class="btn btn-warning" data-action="confirm-unavailable">ยืนยันตรวจไม่ได้</button>
      <button class="btn btn-ghost" data-action="back-room">ยกเลิก</button>
    </div>
  `;
}

function renderRanking() {
  const demo = {
    week: [
      ["3203", 0],
      ["2304", 1],
      ["4102", 1],
      ["3105", 2],
      ["2201", 3],
    ],
    month: [
      ["2304", 2],
      ["3203", 3],
      ["4102", 4],
      ["3105", 5],
      ["2201", 6],
    ],
    term: [
      ["4102", 8],
      ["2304", 9],
      ["3203", 10],
      ["3105", 12],
      ["2201", 15],
    ],
  };

  const labels = { week: "รายสัปดาห์", month: "รายเดือน", term: "ภาคเรียน" };
  const rows = demo[state.rankingTab]
    .map(
      ([code, count], index) => `
        <li>
          <span class="rank">${index + 1}</span>
          <span class="rank-room">${code}</span>
          <span class="rank-count">${count} ครั้ง</span>
        </li>
      `,
    )
    .join("");

  return `
    ${topbar("อันดับห้องเรียน (ตัวอย่าง)", "back-buildings")}
    <div class="tabs">
      ${Object.keys(labels)
        .map(
          (tab) => `
            <button class="tab ${state.rankingTab === tab ? "active" : ""}"
              data-action="ranking-tab" data-tab="${tab}">${labels[tab]}</button>
          `,
        )
        .join("")}
    </div>
    <ol class="ranking">${rows}</ol>
    <p class="muted center small">ข้อมูลตัวอย่างสำหรับทดสอบ UX เท่านั้น</p>
  `;
}

function render() {
  const app = document.getElementById("app");
  let html = "";

  switch (state.screen) {
    case "login":
      html = renderLogin();
      break;
    case "buildings":
      html = renderBuildings();
      break;
    case "floorplan":
      html = renderFloorplan();
      break;
    case "room":
      html = renderRoom();
      break;
    case "camera":
      html = renderCamera();
      break;
    case "preview":
      html = renderPreview();
      break;
    case "finish":
      html = renderFinish();
      break;
    case "unavailable":
      html = renderUnavailable();
      break;
    case "ranking":
      html = renderRanking();
      break;
    default:
      html = renderLogin();
  }

  const focus = state.screen === "floorplan" ? state.focusFloor : null;
  state.focusFloor = null;

  app.innerHTML = html;
  saveState();

  if (focus) {
    const section = document.getElementById(`floor-${focus}`);
    if (section && typeof section.scrollIntoView === "function") {
      section.scrollIntoView({ block: "start" });
    }
    markActiveFloor(focus);
  } else {
    window.scrollTo(0, 0);
    if (state.screen === "floorplan") markActiveFloor(1);
  }
}

function markActiveFloor(floor) {
  if (typeof document.querySelectorAll !== "function") return;
  document.querySelectorAll(".floor-chip").forEach((chip) => {
    chip.classList.toggle("active", chip.dataset.floor === String(floor));
  });
}

function updateFloorNav() {
  if (typeof document.querySelectorAll !== "function") return;
  const sections = document.querySelectorAll("[data-floor-section]");
  if (!sections.length) return;
  const nav = document.querySelector(".floor-nav");
  if (!nav) return;

  const navBottom = nav.getBoundingClientRect().bottom + 8;
  let current = sections[0].dataset.floorSection;
  sections.forEach((section) => {
    if (section.getBoundingClientRect().top <= navBottom) {
      current = section.dataset.floorSection;
    }
  });
  markActiveFloor(current);
}

if (typeof window.addEventListener === "function") {
  window.addEventListener("scroll", updateFloorNav, { passive: true });
}

function toast(message) {
  const element = document.getElementById("toast");
  element.textContent = message;
  element.classList.add("show");
  window.clearTimeout(toast._timer);
  toast._timer = window.setTimeout(() => element.classList.remove("show"), 2200);
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function makePhoto(room, label) {
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 540;
  const ctx = canvas.getContext("2d");

  const gradient = ctx.createLinearGradient(0, 0, 720, 540);
  gradient.addColorStop(0, "#90caf9");
  gradient.addColorStop(1, "#0d47a1");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 720, 540);

  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 2;
  for (let x = 0; x <= 720; x += 240) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 540);
    ctx.stroke();
  }
  for (let y = 0; y <= 540; y += 180) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(720, y);
    ctx.stroke();
  }

  ctx.fillStyle = "rgba(255,255,255,0.95)";
  roundRect(ctx, 60, 110, 600, 310, 26);
  ctx.fill();

  ctx.textAlign = "center";
  ctx.fillStyle = "#17212b";
  ctx.font = 'bold 34px "Sarabun", sans-serif';
  ctx.fillText("ภาพจำลองหลักฐาน", 360, 190);

  ctx.font = 'bold 52px "Sarabun", sans-serif';
  ctx.fillText(room, 360, 265);

  ctx.font = '30px "Sarabun", sans-serif';
  ctx.fillText(label, 360, 318);

  ctx.fillStyle = "#5f6b78";
  ctx.font = '22px "Sarabun", sans-serif';
  ctx.fillText(new Date().toLocaleString("th-TH"), 360, 372);

  ctx.fillStyle = "rgba(255,255,255,0.82)";
  ctx.font = '20px "Sarabun", sans-serif';
  ctx.fillText("SRIS · PROTOTYPE", 360, 500);

  return canvas.toDataURL("image/jpeg", 0.82);
}

document.addEventListener("submit", (event) => {
  if (event.target.id !== "login-form") return;
  event.preventDefault();

  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value;
  if (!username || !password) {
    toast("กรุณากรอกชื่อผู้ใช้และรหัสผ่าน");
    return;
  }

  state.screen = "buildings";
  render();
});

document.addEventListener("input", (event) => {
  if (event.target.id === "other-reason") {
    state.otherReason = event.target.value;
  }
});

document.addEventListener("click", (event) => {
  const target = event.target.closest("[data-action]");
  if (!target) return;

  const action = target.dataset.action;

  switch (action) {
    case "back-buildings":
      state.building = null;
      state.room = null;
      go("buildings");
      break;

    case "back-floorplan": {
      if (state.editBackup) {
        const room = getRoom(state.room);
        const changed = JSON.stringify(room) !== state.editBackup;
        if (changed && !window.confirm("ยังไม่ได้บันทึกการแก้ไข ต้องการออกโดยไม่บันทึกหรือไม่?")) {
          break;
        }
        state.rooms[state.room] = JSON.parse(state.editBackup);
      }
      state.focusFloor = state.room ? Number(state.room[1]) : null;
      finishEditing();
      state.room = null;
      state.pendingPhoto = null;
      state.currentProblem = null;
      go("floorplan");
      break;
    }

    case "back-room":
      state.pendingPhoto = null;
      state.currentProblem = null;
      state.finishMode = null;
      go("room");
      break;

    case "back-camera":
      go("camera");
      break;

    case "select-building":
      state.building = Number(target.dataset.building);
      state.room = null;
      go("floorplan");
      break;

    case "select-room": {
      const code = target.dataset.room;
      const room = getRoom(code);
      const alreadyConfirmed = room.status === "done" || room.status === "unavailable";
      if (alreadyConfirmed && !window.confirm(`ต้องการแก้ไขห้อง ${code} หรือไม่?`)) break;

      state.room = code;
      state.editing = alreadyConfirmed;
      state.editBackup = alreadyConfirmed ? JSON.stringify(room) : null;
      go("room");
      break;
    }

    case "jump-floor": {
      const floor = target.dataset.floor;
      const section = document.getElementById(`floor-${floor}`);
      if (section && typeof section.scrollIntoView === "function") {
        section.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      markActiveFloor(floor);
      break;
    }

    case "mark-clear": {
      const room = getRoom(state.room);
      room.clear = true;
      room.problems = {};
      room.status = "done";
      room.reason = "";
      const finishedRoom = state.room;
      state.focusFloor = Number(finishedRoom[1]);
      finishEditing();
      state.room = null;
      state.screen = "floorplan";
      render();
      toast(`บันทึกห้อง ${finishedRoom} เรียบร้อยแล้ว`);
      break;
    }

    case "select-problem": {
      const room = getRoom(state.room);
      room.clear = false;
      state.currentProblem = target.dataset.problem;
      go("camera");
      break;
    }

    case "remove-problem": {
      const room = getRoom(state.room);
      const id = target.dataset.problem;
      const label = problemById(id)?.label || "รายการนี้";
      if (!window.confirm(`ลบปัญหา "${label}" และรูปทั้งหมดของข้อนี้?`)) break;
      delete room.problems[id];
      render();
      break;
    }

    case "capture": {
      const problem = problemById(state.currentProblem) || { label: "ไม่ระบุปัญหา" };
      state.pendingPhoto = makePhoto(state.room, problem.label);
      go("preview");
      break;
    }

    case "retake":
      go("camera");
      break;

    case "use-photo": {
      const room = getRoom(state.room);
      const existing = room.problems[state.currentProblem];
      room.problems[state.currentProblem] = { count: (existing?.count || 0) + 1 };
      room.clear = false;
      state.pendingPhoto = null;
      state.currentProblem = null;
      go("room");
      toast("บันทึกรูปแล้ว");
      break;
    }

    case "finish-room": {
      const room = getRoom(state.room);
      const entries = Object.entries(room.problems).filter(([, value]) => (value.count || 0) > 0);
      if (entries.length === 0) {
        toast("เลือกปัญหาก่อน หรือกดห้องนี้เรียบร้อย");
        break;
      }
      state.finishMode = "problems";
      go("finish");
      break;
    }

    case "confirm-finish": {
      const room = getRoom(state.room);
      room.status = "done";
      room.clear = false;
      room.reason = "";
      const finishedRoom = state.room;
      state.focusFloor = Number(finishedRoom[1]);
      finishEditing();
      state.room = null;
      state.finishMode = null;
      state.screen = "floorplan";
      render();
      toast(`บันทึกห้อง ${finishedRoom} แล้ว`);
      break;
    }

    case "unavailable":
      state.unavailableReason = "";
      state.otherReason = "";
      go("unavailable");
      break;

    case "select-reason":
      state.unavailableReason = target.dataset.reason;
      render();
      break;

    case "confirm-unavailable": {
      const otherInput = document.getElementById("other-reason");
      const reason =
        state.unavailableReason === "อื่น ๆ"
          ? (otherInput?.value.trim() || state.otherReason.trim())
          : state.unavailableReason;

      if (!reason) {
        toast("กรุณาเลือกหรือระบุเหตุผล");
        break;
      }

      const room = getRoom(state.room);
      room.status = "unavailable";
      room.reason = reason;
      room.clear = false;
      room.problems = {};
      const finishedRoom = state.room;
      state.focusFloor = Number(finishedRoom[1]);
      finishEditing();
      state.room = null;
      state.unavailableReason = "";
      state.otherReason = "";
      state.screen = "floorplan";
      render();
      toast("บันทึกสถานะตรวจไม่ได้แล้ว");
      break;
    }

    case "ranking":
      go("ranking");
      break;

    case "ranking-tab":
      state.rankingTab = target.dataset.tab;
      render();
      break;

    case "reset":
      if (window.confirm("ล้างข้อมูล prototype ทั้งหมดและเริ่มใหม่?")) {
        localStorage.removeItem(STORAGE_KEY);
        state = defaultState();
        render();
      }
      break;

    default:
      break;
  }
});

render();
