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
    screen: "welcome",
    building: null,
    room: null,
    rooms: {},
    currentProblem: null,
    pendingPhoto: null,
    finishMode: null,
    unavailableReason: "",
    otherReason: "",
    publicTab: "week",
    publicBuilding: "all",
    tiedScore: null,
    detailRoom: null,
    evidence: null,
    appeal: null,
    appealRef: null,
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
  next.evidence = null;
  if (next.appeal) {
    const valid =
      typeof next.appeal.room === "string" &&
      Array.isArray(next.appeal.violations) &&
      next.appeal.violations.length > 0;
    next.appeal = valid ? { ...next.appeal, files: [] } : null;
  }

  if (next.screen === "appeal" || next.screen === "evidence") {
    next.screen = next.detailRoom ? "roomDetail" : "public";
  }

  // "camera" and "preview" are transient: their in-memory state is not persisted,
  // so a reload returns to the room screen instead of crashing on a missing photo.
  const screens = [
    "welcome",
    "login",
    "buildings",
    "floorplan",
    "room",
    "finish",
    "unavailable",
    "public",
    "tied",
    "roomDetail",
    "appealDone",
  ];
  if (!screens.includes(next.screen)) {
    next.screen = next.building ? (next.room ? "room" : "floorplan") : "welcome";
  }

  if (next.building && !BUILDINGS[next.building]) next.building = null;
  if (next.room && !allRooms(next.building).includes(next.room)) next.room = null;
  if (next.detailRoom && !isValidRoomCode(next.detailRoom)) next.detailRoom = null;
  if (next.screen === "tied" && typeof next.tiedScore !== "number") next.screen = "public";
  if (["roomDetail", "appealDone"].includes(next.screen) && !next.detailRoom) {
    next.screen = "public";
  }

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
    // Only counts are persisted; the pending photo and appeal uploads stay in
    // memory so the browser never stores image data on the device.
    const { pendingPhoto, evidence, ...persisted } = state;
    if (persisted.appeal) {
      persisted.appeal = { ...persisted.appeal, files: [] };
    }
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

function problemLabel(id) {
  return problemById(id)?.label || "ไม่ระบุปัญหา";
}

const PUBLIC_PERIODS = {
  week: { label: "รายสัปดาห์", days: 5 },
  month: { label: "รายเดือน", days: 30 },
  term: { label: "ภาคเรียน", days: 90 },
};

function hashCode(text) {
  let hash = 7;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) % 1000003;
  }
  return hash;
}

function dayLabel(offset) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - offset);
  return date.toLocaleDateString("th-TH", { day: "numeric", month: "short" });
}

// Today's public record comes from the real prototype state, so inspecting a
// room in the teacher flow immediately changes what students see.
function todayRecord(code) {
  const live = state.rooms[code];
  if (!live || live.status === "todo") {
    return { status: "todo", violations: [], count: 0, reason: "" };
  }
  if (live.status === "unavailable") {
    return { status: "unavailable", violations: [], count: 1, reason: live.reason || "" };
  }
  const violations = Object.keys(live.problems || {}).filter(
    (id) => (live.problems[id]?.count || 0) > 0,
  );
  return { status: "done", violations, count: violations.length, reason: "" };
}

// Past days are deterministic demo data so every room has a believable history.
function demoViolations(code, offset) {
  if (offset === 0) return todayRecord(code).violations;
  const seed = hashCode(code) + offset * 977;
  const roll = seed % 100;
  if (roll < 55) return [];
  const count = roll < 85 ? 1 : 2;
  const picks = [];
  for (let index = 0; index < count; index += 1) {
    const id = PROBLEMS[(seed + index * 37) % PROBLEMS.length].id;
    if (!picks.includes(id)) picks.push(id);
  }
  return picks;
}

function dayCount(code, offset) {
  return offset === 0 ? todayRecord(code).count : demoViolations(code, offset).length;
}

function periodScore(code, period) {
  const days = PUBLIC_PERIODS[period].days;
  let total = 0;
  for (let offset = 0; offset < days; offset += 1) total += dayCount(code, offset);
  return total;
}

function rankingFor(period, building) {
  const codes = [];
  Object.keys(BUILDINGS).forEach((id) => {
    if (building !== "all" && Number(id) !== Number(building)) return;
    allRooms(Number(id)).forEach((code) => codes.push(code));
  });
  return codes
    .map((code) => ({ code, score: periodScore(code, period) }))
    .sort((a, b) => a.score - b.score || a.code.localeCompare(b.code));
}

// Competition ranking: rooms with the same violation count share a rank and the
// next rank skips (1, 1, 1, 4). Order inside a tie is by room code, which is for
// display only and is not used to decide the rank.
function rankedRooms(period, building) {
  const rooms = rankingFor(period, building);
  let lastScore = null;
  let lastRank = 0;
  return rooms.map((item, index) => {
    if (item.score !== lastScore) {
      lastRank = index + 1;
      lastScore = item.score;
    }
    return { ...item, rank: lastRank };
  });
}

function rankInfo(code, period, building = "all") {
  const ranked = rankedRooms(period, building);
  const item = ranked.find((room) => room.code === code);
  if (!item) return { rank: 0, tied: false, score: 0 };
  const tied = ranked.filter((room) => room.score === item.score).length > 1;
  return { rank: item.rank, tied, score: item.score };
}

function scopeLabel(building) {
  return building === "all" ? "ทั้งโรงเรียน" : `ตึก ${building}`;
}

function isValidRoomCode(code) {
  if (!/^[234][1-9]\d{2}$/.test(code)) return false;
  const building = Number(code[0]);
  const room = Number(code.slice(2));
  return room >= 1 && room <= BUILDINGS[building].roomsPerFloor;
}

function topbar(title, backAction) {
  return `
    <div class="topbar">
      ${backAction ? `<button class="back" data-action="${backAction}" aria-label="ย้อนกลับ">‹</button>` : ""}
      <div class="topbar-title">${title}</div>
    </div>
  `;
}

function renderWelcome() {
  return `
    <div class="login-hero">
      <div class="logo">SRIS</div>
      <h1>ระบบตรวจห้องเรียน</h1>
      <p class="muted">เลือกสิ่งที่ต้องการทำ</p>
    </div>
    <div class="role-list">
      <button class="role-card role-primary" data-action="go-login">
        <span class="role-title">เข้าสู่ระบบ</span>
        <span class="role-desc">สำหรับครูเวร · บันทึกผลการตรวจห้อง</span>
      </button>
      <button class="role-card" data-action="public">
        <span class="role-title">ดูอันดับและสถิติ</span>
        <span class="role-desc">สำหรับนักเรียน · ดูได้โดยไม่ต้องเข้าสู่ระบบ</span>
      </button>
    </div>
    <p class="muted center small">นักเรียนไม่ต้องเข้าสู่ระบบ</p>
    <p class="muted center small">Prototype · ข้อมูลตัวอย่าง</p>
  `;
}

function renderLogin() {
  return `
    ${topbar("เข้าสู่ระบบ", "back-welcome")}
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
      <button class="btn btn-outline" data-action="public">ดูสถิติและอันดับ (โหมดนักเรียน)</button>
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

function renderPublic() {
  const ranked = rankedRooms(state.publicTab, state.publicBuilding);
  const top = ranked.slice(0, 10);
  const rows = top
    .map((item) => {
      return `
        <li class="ranking-row">
          <button class="ranking-btn" data-action="open-room" data-room="${item.code}">
            <span class="rank">${item.rank}</span>
            <span class="rank-room">${item.code}</span>
            <span class="rank-count">${item.score} ครั้ง</span>
            <span class="rank-arrow" aria-hidden="true">›</span>
          </button>
        </li>
      `;
    })
    .join("");

  const cutoff = top.length ? top[top.length - 1] : null;
  const shownAtCutoff = cutoff ? top.filter((item) => item.score === cutoff.score).length : 0;
  const tiedAtCutoff = cutoff ? ranked.filter((item) => item.score === cutoff.score).length : 0;
  const extraTied = Math.max(tiedAtCutoff - shownAtCutoff, 0);

  const todayIssues = Object.keys(state.rooms)
    .filter((code) => {
      const record = todayRecord(code);
      return record.status === "done" && record.count > 0;
    })
    .slice(0, 5);

  const tabs = Object.keys(PUBLIC_PERIODS)
    .map(
      (tab) => `
        <button class="tab ${state.publicTab === tab ? "active" : ""}"
          data-action="public-tab" data-tab="${tab}">${PUBLIC_PERIODS[tab].label}</button>
      `,
    )
    .join("");

  const buildings = ["all", 2, 3, 4]
    .map(
      (id) => `
        <button class="chip ${String(state.publicBuilding) === String(id) ? "active" : ""}"
          data-action="public-building" data-building="${id}">${id === "all" ? "ทุกตึก" : `ตึก ${id}`}</button>
      `,
    )
    .join("");

  return `
    ${topbar("สถิติและอันดับ", "back-welcome")}
    <p class="muted small">โหมดนักเรียน · ดูได้โดยไม่ต้องเข้าสู่ระบบ</p>
    <form id="room-search-form" class="search-row">
      <input id="room-search" inputmode="numeric" placeholder="ค้นหารหัสห้อง เช่น 3203" aria-label="ค้นหารหัสห้อง" />
      <button class="btn btn-primary search-btn" type="submit">ดูห้อง</button>
    </form>
    <div class="tabs">${tabs}</div>
    <div class="filter-row">${buildings}</div>
    <p class="muted small">10 อันดับแรก · ${state.publicBuilding === "all" ? "อันดับทั้งโรงเรียน" : `อันดับตึก ${state.publicBuilding}`} · ห้องที่ผิดน้อยที่สุด</p>
    <ol class="ranking">${rows}</ol>
    ${
      extraTied > 0
        ? `<button class="link-btn tie-link" data-action="show-tied" data-score="${cutoff.score}">
             มีอีก ${extraTied} ห้องที่ได้ ${cutoff.score} ครั้ง · ดูทั้งหมด
           </button>`
        : ""
    }
    ${
      todayIssues.length
        ? `<h2 class="section-title">ห้องที่มีปัญหาวันนี้</h2>
           <div class="chips">${todayIssues
             .map((code) => `<button class="violation-chip" data-action="open-room" data-room="${code}">${code}</button>`)
             .join("")}</div>`
        : `<p class="muted small">วันนี้ยังไม่มีห้องที่มีปัญหา (หรือยังตรวจไม่เสร็จ)</p>`
    }
    <p class="muted center small">ข้อมูลตัวอย่างสำหรับทดสอบ UX · ตัวเลขยังไม่ใช่ของจริง</p>
  `;
}

function renderTied() {
  const ranked = rankedRooms(state.publicTab, state.publicBuilding);
  const rooms = ranked.filter((item) => item.score === state.tiedScore);
  const rows = rooms
    .map(
      (item) => `
        <li class="ranking-row">
          <button class="ranking-btn" data-action="open-room" data-room="${item.code}">
            <span class="rank">${item.rank}</span>
            <span class="rank-room">${item.code}</span>
            <span class="rank-count">${item.score} ครั้ง</span>
            <span class="rank-arrow" aria-hidden="true">›</span>
          </button>
        </li>
      `,
    )
    .join("");

  return `
    ${topbar(`ห้องที่ได้ ${state.tiedScore} ครั้ง`, "back-public")}
    <p class="muted small">${PUBLIC_PERIODS[state.publicTab].label} · ${scopeLabel(state.publicBuilding)} · ${rooms.length} ห้อง</p>
    <p class="muted small">อันดับเท่ากันเพราะจำนวนข้อผิดพลาดเท่ากัน · แตะห้องเพื่อดูรายละเอียด</p>
    <ol class="ranking">${rows}</ol>
  `;
}

function renderRoomDetail() {
  const code = state.detailRoom;
  const building = Number(code[0]);
  const floor = Number(code[1]);
  const scores = {
    week: periodScore(code, "week"),
    month: periodScore(code, "month"),
    term: periodScore(code, "term"),
  };

  const today = todayRecord(code);
  const todayStatus =
    today.status === "done"
      ? today.count > 0
        ? `พบ ${today.count} ข้อ`
        : "✓ ตรวจแล้ว เรียบร้อย"
      : today.status === "unavailable"
        ? `ตรวจไม่ได้${today.reason ? ` (${today.reason})` : ""}`
        : "ยังไม่ตรวจ";

  const history = [];
  for (let offset = 0; offset < 7; offset += 1) {
    const violations = offset === 0 ? today.violations : demoViolations(code, offset);
    let status;
    if (offset === 0 && today.status === "todo") {
      status = { text: "ยังไม่ตรวจ", cls: "pending" };
    } else if (offset === 0 && today.status === "unavailable") {
      status = { text: "ตรวจไม่ได้", cls: "warn" };
    } else if (violations.length) {
      status = { text: `พบ ${violations.length} ข้อ`, cls: "bad" };
    } else {
      status = { text: "เรียบร้อย", cls: "good" };
    }

    history.push(`
      <li class="history-item">
        <div class="history-head">
          <span class="history-date">${offset === 0 ? "วันนี้" : dayLabel(offset)}</span>
          <span class="history-status ${status.cls}">${status.text}</span>
        </div>
        ${
          violations.length
            ? `<div class="chips">${violations
                .map((id) => `<span class="violation-chip">${problemLabel(id)}</span>`)
                .join("")}</div>`
            : ""
        }
        ${
          violations.length
            ? `<div class="history-actions">
                 <button class="link-btn" data-action="view-evidence" data-offset="${offset}">ดูรูปหลักฐาน</button>
                 <button class="link-btn" data-action="appeal" data-offset="${offset}">ยื่นคำร้องขอคืนคะแนน</button>
               </div>`
            : ""
        }
      </li>
    `);
  }

  const buildingRank = rankInfo(code, "week", building);
  const overallRank = rankInfo(code, "week", "all");
  return `
    ${topbar(`${code} · ${BUILDINGS[building].name} ชั้น ${floor}`, "back-public")}
    <div class="card detail-card">
      <div class="detail-rank">อันดับ ${buildingRank.rank}${buildingRank.tied ? " ร่วม" : ""} · ตึก ${building}</div>
      <p class="muted small center">อันดับ ${overallRank.rank}${overallRank.tied ? " ร่วม" : ""} ทั้งโรงเรียน · สัปดาห์นี้</p>
      <div class="stat-grid">
        <div class="stat"><span class="stat-value">${scores.week}</span><span class="stat-label">สัปดาห์</span></div>
        <div class="stat"><span class="stat-value">${scores.month}</span><span class="stat-label">เดือน</span></div>
        <div class="stat"><span class="stat-value">${scores.term}</span><span class="stat-label">ภาคเรียน</span></div>
      </div>
      <p class="muted small center">จำนวนข้อผิดพลาด (น้อยกว่าดีกว่า)</p>
    </div>
    <div class="banner ${today.count > 0 ? "warn" : today.status === "done" ? "success" : "info"}">
      วันนี้: ${todayStatus}
    </div>
    <h2 class="section-title">ประวัติ 7 วัน</h2>
    <ul class="history">${history.join("")}</ul>
    <p class="muted small">ยื่นคำร้องขอคืนคะแนนได้ภายใน 7 วันหลังการตรวจ · รูปหลักฐานเป็นภาพจำลองสำหรับทดสอบ UX</p>
  `;
}

function renderEvidence() {
  const { room, offset } = state.evidence;
  const violations = offset === 0 ? todayRecord(room).violations : demoViolations(room, offset);
  const index = Math.min(state.evidence.index || 0, Math.max(violations.length - 1, 0));
  const label = problemLabel(violations[index]);
  const photo = makePhoto(room, label, dayLabel(offset));

  return `
    ${topbar(`หลักฐาน · ${room}`, "back-detail")}
    <p class="muted small center">${offset === 0 ? "วันนี้" : dayLabel(offset)} · ${index + 1} / ${violations.length}</p>
    <img class="preview-img" src="${photo}" alt="รูปหลักฐานจำลอง ${label}" />
    <p class="lead center">${label}</p>
    <div class="stack">
      <button class="btn btn-outline" data-action="evidence-prev" ${index === 0 ? "disabled" : ""}>รูปก่อนหน้า</button>
      <button class="btn btn-outline" data-action="evidence-next" ${index >= violations.length - 1 ? "disabled" : ""}>รูปถัดไป</button>
      <button class="btn btn-ghost" data-action="back-detail">กลับไปหน้าห้อง</button>
    </div>
  `;
}

function renderAppeal() {
  const appeal = state.appeal;
  const label = appeal.offset === 0 ? "วันนี้" : dayLabel(appeal.offset);
  const files = appeal.files || [];

  return `
    ${topbar("ยื่นคำร้องขอคืนคะแนน", "back-detail")}
    <div class="card">
      <div class="summary-room">${appeal.room}</div>
      <p class="muted small">${label}</p>
      <div class="chips">${appeal.violations
        .map((id) => `<span class="violation-chip">${problemLabel(id)}</span>`)
        .join("")}</div>
    </div>
    <label class="field">
      <span>เหตุผลที่ขอคืนคะแนน</span>
      <textarea id="appeal-reason" rows="5" placeholder="อธิบายสาเหตุ เช่น แอร์ชำรุด ปิดไม่ได้">${escapeHtml(
        appeal.reason || "",
      )}</textarea>
    </label>
    <div class="field">
      <span>แนบหลักฐาน (อย่างน้อย 1 รูป)</span>
      <label class="file-picker">
        <input id="appeal-files" type="file" accept="image/*" multiple />
        <span class="btn btn-outline">เลือกรูปจากเครื่อง</span>
      </label>
      <p class="muted small">คำร้องอนุญาตให้แนบรูปจากเครื่องได้</p>
    </div>
    ${
      files.length
        ? `<div class="evidence-grid">${files
            .map((src, index) => `<img src="${src}" alt="หลักฐาน ${index + 1}" />`)
            .join("")}</div>`
        : ""
    }
    <div class="actions">
      <button class="btn btn-primary" data-action="submit-appeal">ส่งคำร้อง</button>
      <button class="btn btn-ghost" data-action="back-detail">ยกเลิก</button>
    </div>
    <p class="muted small center">สถานะคำร้องจะเห็นได้เฉพาะผู้ดูแลระบบ</p>
  `;
}

function renderAppealDone() {
  const appeal = state.appeal || { room: state.detailRoom, offset: 0, violations: [] };
  return `
    ${topbar("ส่งคำร้องแล้ว", "back-detail")}
    <div class="banner success">✓ ส่งคำร้องเรียบร้อย</div>
    <div class="card">
      <p class="muted small">เลขที่คำร้อง</p>
      <div class="summary-room">${state.appealRef || "-"}</div>
      <p>ห้อง ${appeal.room} · ${appeal.offset === 0 ? "วันนี้" : dayLabel(appeal.offset || 0)}</p>
      <div class="chips">${(appeal.violations || [])
        .map((id) => `<span class="violation-chip">${problemLabel(id)}</span>`)
        .join("")}</div>
    </div>
    <p class="muted">ผู้ดูแลระบบจะตรวจสอบและอนุมัติผล สถานะคำร้องเห็นได้เฉพาะผู้ดูแลระบบ</p>
    <div class="stack">
      <button class="btn btn-primary" data-action="back-detail">กลับไปหน้าห้อง</button>
      <button class="btn btn-outline" data-action="back-public">กลับไปหน้าอันดับ</button>
    </div>
  `;
}


function render() {
  const app = document.getElementById("app");
  let html = "";

  switch (state.screen) {
    case "welcome":
      html = renderWelcome();
      break;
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
    case "public":
      html = renderPublic();
      break;
    case "tied":
      html = renderTied();
      break;
    case "roomDetail":
      html = renderRoomDetail();
      break;
    case "evidence":
      html = renderEvidence();
      break;
    case "appeal":
      html = renderAppeal();
      break;
    case "appealDone":
      html = renderAppealDone();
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

function makePhoto(room, label, note) {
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
  ctx.fillText(note || new Date().toLocaleString("th-TH"), 360, 372);

  ctx.fillStyle = "rgba(255,255,255,0.82)";
  ctx.font = '20px "Sarabun", sans-serif';
  ctx.fillText("SRIS · PROTOTYPE", 360, 500);

  return canvas.toDataURL("image/jpeg", 0.82);
}

document.addEventListener("submit", (event) => {
  if (event.target.id === "room-search-form") {
    event.preventDefault();
    const input = document.getElementById("room-search");
    const code = (input.value || "").trim();
    if (!isValidRoomCode(code)) {
      toast(code ? `ไม่พบห้อง ${code} กรุณาตรวจสอบรหัสห้อง` : "กรุณากรอกรหัสห้อง");
      return;
    }
    state.detailRoom = code;
    state.evidence = null;
    state.screen = "roomDetail";
    render();
    return;
  }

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
  if (event.target.id === "appeal-reason" && state.appeal) {
    state.appeal.reason = event.target.value;
  }
});

document.addEventListener("change", (event) => {
  if (event.target.id !== "appeal-files" || !state.appeal) return;
  const files = Array.from(event.target.files || []).slice(0, 3);
  if (!files.length) return;

  files.forEach((file) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string" || !state.appeal) return;
      state.appeal.files = [...(state.appeal.files || []), reader.result];
      render();
    };
    reader.readAsDataURL(file);
  });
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

    case "public":
      state.screen = "public";
      render();
      break;

    case "welcome":
    case "back-welcome":
      state.screen = "welcome";
      state.evidence = null;
      render();
      break;

    case "go-login":
      state.screen = "login";
      render();
      break;

    case "public-tab":
      state.publicTab = target.dataset.tab;
      render();
      break;

    case "public-building":
      state.publicBuilding = target.dataset.building;
      render();
      break;

    case "show-tied":
      state.tiedScore = Number(target.dataset.score);
      state.screen = "tied";
      render();
      break;

    case "open-room": {
      const code = target.dataset.room;
      if (!isValidRoomCode(code)) break;
      state.detailRoom = code;
      state.evidence = null;
      state.screen = "roomDetail";
      render();
      break;
    }

    case "back-public":
      state.screen = "public";
      state.evidence = null;
      render();
      break;

    case "back-detail":
      if (!state.detailRoom) {
        state.screen = "public";
        state.evidence = null;
        render();
        break;
      }
      state.evidence = null;
      state.screen = "roomDetail";
      render();
      break;

    case "view-evidence": {
      const offset = Number(target.dataset.offset) || 0;
      state.evidence = { room: state.detailRoom, offset, index: 0 };
      state.screen = "evidence";
      render();
      break;
    }

    case "evidence-prev":
    case "evidence-next": {
      if (!state.evidence) break;
      const evidence = state.evidence;
      const violations =
        evidence.offset === 0
          ? todayRecord(evidence.room).violations
          : demoViolations(evidence.room, evidence.offset);
      const step = action === "evidence-prev" ? -1 : 1;
      evidence.index = Math.min(Math.max((evidence.index || 0) + step, 0), violations.length - 1);
      render();
      break;
    }

    case "appeal": {
      const offset = Number(target.dataset.offset) || 0;
      const violations =
        offset === 0 ? todayRecord(state.detailRoom).violations : demoViolations(state.detailRoom, offset);
      if (!violations.length) break;
      state.appeal = { room: state.detailRoom, offset, violations: [...violations], reason: "", files: [] };
      state.appealRef = null;
      state.screen = "appeal";
      render();
      break;
    }

    case "submit-appeal": {
      const appeal = state.appeal;
      if (!appeal) break;
      if ((appeal.reason || "").trim().length < 10) {
        toast("กรุณาอธิบายเหตุผลอย่างน้อย 10 ตัวอักษร");
        break;
      }
      if (!(appeal.files || []).length) {
        toast("กรุณาแนบรูปหลักฐานอย่างน้อย 1 รูป");
        break;
      }
      state.appealRef = `AP-${String(Date.now()).slice(-6)}`;
      state.screen = "appealDone";
      render();
      break;
    }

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
