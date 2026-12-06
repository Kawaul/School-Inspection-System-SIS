// ตรวจการตั้งค่า .env.local และทดสอบเชื่อมต่อ Supabase
// ใช้: node scripts/check-env.mjs
// ไม่พิมพ์ค่า key ออกมา มีแต่ผลการทดสอบ

import { readFileSync, existsSync } from "node:fs";

const FILE = ".env.local";

function loadEnv(path) {
  const env = {};
  if (!existsSync(path)) return env;
  const text = readFileSync(path, "utf8");
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

function mask(value) {
  if (!value) return "(ว่าง)";
  if (value.length <= 10) return `${value.slice(0, 3)}…`;
  return `${value.slice(0, 10)}… (${value.length} ตัวอักษร)`;
}

function classifyKey(value) {
  if (!value) return "ไม่มีค่า";
  if (value.startsWith("sb_publishable_")) return "publishable key (รูปแบบใหม่)";
  if (value.startsWith("sb_secret_")) return "secret key (รูปแบบใหม่)";
  if (value.startsWith("eyJ")) return "JWT (รูปแบบเดิม: anon/service_role)";
  return "รูปแบบไม่รู้จัก";
}

const env = loadEnv(FILE);
const url = (env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
const anon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const service = env.SUPABASE_SERVICE_ROLE_KEY ?? "";

const problems = [];
const ok = (message) => console.log(`  [OK]   ${message}`);
const warn = (message) => console.log(`  [WARN] ${message}`);
const fail = (message) => {
  console.log(`  [FAIL] ${message}`);
  problems.push(message);
};

console.log(`\nอ่านไฟล์ ${FILE}\n`);

if (!existsSync(FILE)) {
  fail(`ไม่พบไฟล์ ${FILE} (ต้องอยู่ที่ root ของโปรเจกต์)`);
} else {
  ok("พบไฟล์ .env.local");
}

console.log("\n1) NEXT_PUBLIC_SUPABASE_URL");
if (!url) {
  fail("ไม่มีค่า");
} else if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) {
  warn(`รูปแบบไม่ตรงกับ https://xxxx.supabase.co → ${mask(url)}`);
} else {
  ok(url);
}

console.log("\n2) NEXT_PUBLIC_SUPABASE_ANON_KEY");
if (!anon) fail("ไม่มีค่า");
else {
  ok(`${classifyKey(anon)} · ${mask(anon)}`);
  if (anon.startsWith("sb_secret_")) fail("นี่คือ secret key — ต้องใช้ publishable/anon ในช่องนี้");
}

console.log("\n3) SUPABASE_SERVICE_ROLE_KEY");
if (!service) fail("ไม่มีค่า");
else {
  ok(`${classifyKey(service)} · ${mask(service)}`);
  if (service.startsWith("sb_publishable_")) {
    fail("นี่คือ publishable key — ต้องใช้ secret/service_role ในช่องนี้");
  }
}

if (url && anon) {
  console.log("\n4) ทดสอบเรียก REST API ด้วย anon key");
  try {
    const response = await fetch(`${url}/rest/v1/`, {
      headers: { apikey: anon, Authorization: `Bearer ${anon}` },
    });
    if (response.status === 200) ok("เชื่อมต่อ project ได้ (200)");
    else if (response.status === 401) fail(`key ไม่ถูกต้องหรือถูกเพิกถอน (401)`);
    else fail(`ได้สถานะ ${response.status}`);

    const rooms = await fetch(`${url}/rest/v1/rooms?select=code&limit=1`, {
      headers: { apikey: anon, Authorization: `Bearer ${anon}` },
    });
    if (rooms.status === 200) {
      const rows = await rooms.json();
      if (Array.isArray(rows) && rows.length > 0) ok(`ตาราง rooms มีข้อมูล (ตัวอย่าง ${rows[0].code})`);
      else warn("ตาราง rooms ว่าง — ยังไม่ได้รัน seed.sql");
    } else if (rooms.status === 404) {
      fail("ไม่พบตาราง rooms — ยังไม่ได้รัน migration");
    } else {
      const body = await rooms.text();
      if (body.includes("42501")) {
        fail("ตารางยังไม่ได้ให้สิทธิ์ (42501) — ให้รันไฟล์ supabase/grants.sql ใน SQL Editor");
      } else if (rooms.status === 401 || rooms.status === 403) {
        fail(`อ่านตาราง rooms ไม่ได้ (${rooms.status}) — key อาจไม่ถูกต้อง`);
      } else {
        fail(`อ่านตาราง rooms ไม่ได้ (${rooms.status}) ${body.slice(0, 120)}`);
      }
    }
  } catch (error) {
    fail(`เรียก ${url} ไม่ได้: ${error.message}`);
  }
}

if (url && service) {
  console.log("\n5) ทดสอบ service role (ใช้ตอน login)");
  try {
    const response = await fetch(`${url}/rest/v1/profiles?select=id,username&limit=1`, {
      headers: { apikey: service, Authorization: `Bearer ${service}` },
    });
    if (response.status === 200) ok("service role ใช้งานได้");
    else if (response.status === 401) fail("service key ไม่ถูกต้อง (401)");
    else if (response.status === 404) fail("ไม่พบตาราง profiles — ยังไม่ได้รัน migration");
    else {
      const body = await response.text();
      if (body.includes("42501")) {
        fail("ตารางยังไม่ได้ให้สิทธิ์ (42501) — ให้รันไฟล์ supabase/grants.sql ใน SQL Editor");
      } else {
        fail(`service role ใช้ไม่ได้ (${response.status}) ${body.slice(0, 120)}`);
      }
    }
  } catch (error) {
    fail(`เรียก service role ไม่ได้: ${error.message}`);
  }
}

console.log("");
if (problems.length === 0) {
  console.log("สรุป: การตั้งค่าดูถูกต้องทั้งหมด");
  process.exit(0);
}
console.log(`สรุป: พบปัญหา ${problems.length} ข้อ (ดู [FAIL] ด้านบน)`);
process.exit(1);
