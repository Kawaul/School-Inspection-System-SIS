"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { CameraCapture } from "@/components/inspect/camera-capture";
import {
  CHECKLIST,
  UNAVAILABLE_REASONS,
  checklistItem,
  type ViolationType,
} from "@/lib/domain/checklist";
import {
  listPendingPhotos,
  queuePhoto,
  removePendingPhoto,
} from "@/lib/offline/photo-queue";
import { createClient } from "@/lib/supabase/client";
import { saveInspection } from "@/app/inspect/room/[code]/actions";

export type ExistingViolation = {
  type: string;
  path: string;
  url: string | null;
};

export type ExistingInspection = {
  status: "done" | "unavailable";
  unavailableReason: string | null;
  violations: ExistingViolation[];
};

type ViolationEntry = {
  id: string;
  type: ViolationType;
  path: string;
  previewUrl: string | null;
};

type Sheet = "checklist" | "camera" | "summary" | "unavailable" | null;

export function RoomInspector({
  roomCode,
  building,
  floor,
  today,
  existing,
  canEdit,
}: {
  roomCode: string;
  building: number;
  floor: number;
  today: string;
  existing: ExistingInspection | null;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(!existing);
  const [violations, setViolations] = useState<ViolationEntry[]>([]);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [pendingType, setPendingType] = useState<ViolationType | null>(null);
  const [reason, setReason] = useState<string>(
    existing?.unavailableReason ?? UNAVAILABLE_REASONS[0],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [pendingUploads, setPendingUploads] = useState(0);
  const flushing = useRef(false);

  // 1 รูป = 1 ข้อ (ถ้าปัญหาเดียวกันมีหลายจุดและถ่ายหลายรูป จะนับเป็นหลายข้อ)
  const points = violations.length;

  const typeCounts = new Map<string, number>();
  for (const entry of violations) {
    typeCounts.set(entry.type, (typeCounts.get(entry.type) ?? 0) + 1);
  }

  const uploadPhoto = useCallback(
    async (blob: Blob): Promise<string | null> => {
      const supabase = createClient();
      const path = `${today}/${roomCode}/${crypto.randomUUID()}.jpg`;
      const { error: uploadError } = await supabase.storage
        .from("evidence")
        .upload(path, blob, { contentType: "image/jpeg", upsert: false });
      return uploadError ? null : path;
    },
    [roomCode, today],
  );

  const flushPending = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    try {
      const photos = await listPendingPhotos(roomCode);
      for (const photo of photos) {
        // รูปที่ค้างจากวันก่อนต้องทิ้ง ไม่นำมาผูกกับผลตรวจวันนี้
        if (photo.date !== today) {
          await removePendingPhoto(photo.id);
          continue;
        }
        const path = await uploadPhoto(photo.blob);
        if (!path) continue;
        await removePendingPhoto(photo.id);
        setViolations((prev) =>
          prev.map((entry) => (entry.id === photo.id ? { ...entry, path } : entry)),
        );
        setPendingUploads((count) => Math.max(0, count - 1));
      }
    } finally {
      flushing.current = false;
    }
  }, [roomCode, today, uploadPhoto]);

  // รูปที่ค้างจากรอบก่อน (เน็ตหลุด) กลับมาแสดงและลองอัปโหลดใหม่
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const photos = (await listPendingPhotos(roomCode)).filter((photo) => photo.date === today);
      if (cancelled || photos.length === 0) return;

      setViolations((prev) => {
        const known = new Set(prev.map((entry) => entry.id));
        const additions = photos
          .filter((photo) => !known.has(photo.id))
          .map((photo) => ({
            id: photo.id,
            type: photo.type as ViolationType,
            path: "",
            previewUrl: URL.createObjectURL(photo.blob),
          }));
        return [...prev, ...additions];
      });
      setPendingUploads(photos.length);
      void flushPending();
    })();

    return () => {
      cancelled = true;
    };
  }, [roomCode, today, flushPending]);

  useEffect(() => {
    const onOnline = () => {
      void flushPending();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [flushPending]);

  function startEditing() {
    if (!existing) return;
    setViolations(
      existing.violations.map((item) => ({
        id: item.path,
        type: item.type as ViolationType,
        path: item.path,
        previewUrl: item.url,
      })),
    );
    setEditing(true);
  }

  async function handleCapture(blob: Blob) {
    const type = pendingType;
    setSheet(null);
    setPendingType(null);
    if (!type) return;

    const id = crypto.randomUUID();
    const previewUrl = URL.createObjectURL(blob);
    setViolations((prev) => [...prev, { id, type, path: "", previewUrl }]);

    const path = await uploadPhoto(blob);
    if (path) {
      setViolations((prev) =>
        prev.map((entry) => (entry.id === id ? { ...entry, path } : entry)),
      );
      return;
    }

    await queuePhoto({
      id,
      roomCode,
      date: today,
      type,
      blob,
      createdAt: Date.now(),
    });
    setPendingUploads((count) => count + 1);
    setError("อัปโหลดรูปไม่สำเร็จ ระบบเก็บรูปไว้ในเครื่องและจะลองใหม่เมื่อเน็ตกลับมา");
  }

  function removeViolation(entry: ViolationEntry) {
    setViolations((prev) => prev.filter((item) => item.id !== entry.id));
    if (!entry.path) {
      void removePendingPhoto(entry.id);
      setPendingUploads((count) => Math.max(0, count - 1));
    }
    if (entry.previewUrl?.startsWith("blob:")) URL.revokeObjectURL(entry.previewUrl);
  }

  async function persist(mode: "done" | "unavailable", unavailableReason?: string) {
    if (saving) return;

    if (violations.some((entry) => !entry.path)) {
      setSheet(null);
      setError("รออัปโหลดรูปให้เสร็จก่อนบันทึก (เน็ตอาจหลุดอยู่)");
      return;
    }

    setSaving(true);
    setError("");

    const result = await saveInspection({
      roomCode,
      mode,
      reason: unavailableReason,
      violations: violations.map((entry) => ({ type: entry.type, path: entry.path })),
    });

    if (!result.ok) {
      setError(result.error);
      setSaving(false);
      setSheet(null);
      return;
    }

    router.push(`/inspect/building/${building}#floor-${floor}`);
    router.refresh();
  }

  if (existing && !editing) {
    return (
      <div className="card" style={{ marginTop: 14 }}>
        <p className={`banner ${existing.status === "unavailable" ? "banner-warn" : "banner-info"}`}>
          ห้องนี้บันทึกผลการตรวจวันนี้แล้ว
        </p>
        <p style={{ marginTop: 12, fontWeight: 700 }}>
          {existing.status === "unavailable"
            ? `ตรวจไม่ได้${existing.unavailableReason ? ` · ${existing.unavailableReason}` : ""}`
            : `พบ ${existing.violations.length} ข้อ`}
        </p>
        <p className="muted small" style={{ marginTop: 4 }}>
          {canEdit
            ? "แก้ไขได้ถึง 23:59 ของวันนี้ และทุกการแก้ไขจะถูกบันทึกใน audit log"
            : "ผลการตรวจนี้บันทึกโดยครูท่านอื่น จึงแก้ไขไม่ได้"}
        </p>

        {canEdit ? (
          <button className="btn btn-primary" type="button" style={{ marginTop: 16 }} onClick={startEditing}>
            แก้ไขผลการตรวจ
          </button>
        ) : null}
        <Link
          className="btn btn-outline"
          href={`/inspect/building/${building}#floor-${floor}`}
          style={{ marginTop: canEdit ? 10 : 16 }}
        >
          กลับไปแผนผัง
        </Link>
      </div>
    );
  }

  return (
    <>
      {existing ? (
        <p className="banner banner-warn" style={{ marginTop: 14 }}>
          กำลังแก้ไขผลการตรวจของวันนี้
        </p>
      ) : null}

      {error ? (
        <p className="banner banner-danger" role="alert" style={{ marginTop: 14 }}>
          {error}
        </p>
      ) : null}

      {pendingUploads > 0 ? (
        <p className="banner banner-warn" style={{ marginTop: 14 }}>
          มีรูปที่ยังอัปโหลดไม่สำเร็จ {pendingUploads} รูป · ระบบจะลองใหม่เมื่อเน็ตกลับมา
        </p>
      ) : null}

      {violations.length ? (
        <div className="stack" style={{ marginTop: 14 }}>
          {violations.map((entry) => {
            const item = checklistItem(entry.type);
            return (
              <div className="card evidence-card" key={entry.id}>
                {entry.previewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="evidence-thumb" src={entry.previewUrl} alt={item?.label ?? "หลักฐาน"} />
                ) : (
                  <div className="evidence-thumb evidence-thumb-empty">ไม่มีรูป</div>
                )}
                <div className="evidence-body">
                  <strong>{item?.label ?? entry.type}</strong>
                  <span className={`small ${entry.path ? "muted" : "text-warning"}`}>
                    {entry.path ? "มีหลักฐานแล้ว" : "กำลังรออัปโหลด..."}
                  </span>
                </div>
                <button
                  className="btn btn-ghost evidence-remove"
                  type="button"
                  onClick={() => removeViolation(entry)}
                  aria-label={`ลบ ${item?.label ?? entry.type}`}
                >
                  ลบ
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="banner banner-info" style={{ marginTop: 14 }}>
          ยังไม่มีข้อผิดพลาด · ถ้าห้องเรียบร้อยกดปุ่มด้านล่างได้เลย
        </p>
      )}

      <button
        className="btn btn-outline"
        type="button"
        style={{ marginTop: 14 }}
        onClick={() => setSheet("checklist")}
        disabled={saving}
      >
        เพิ่มปัญหา
      </button>

      {violations.length === 0 ? (
        <button
          className="btn btn-primary"
          type="button"
          style={{ marginTop: 12 }}
          onClick={() => persist("done")}
          disabled={saving}
        >
          {saving ? "กำลังบันทึก..." : "ห้องนี้เรียบร้อย"}
        </button>
      ) : (
        <button
          className="btn btn-primary"
          type="button"
          style={{ marginTop: 12 }}
          onClick={() => setSheet("summary")}
          disabled={saving}
        >
          เสร็จสิ้นการตรวจ ({points} ข้อ)
        </button>
      )}

      <button
        className="btn btn-ghost"
        type="button"
        style={{ marginTop: 8 }}
        onClick={() => setSheet("unavailable")}
        disabled={saving}
      >
        ตรวจไม่ได้
      </button>

      {sheet === "checklist" ? (
        <div className="sheet-overlay" onClick={() => setSheet(null)}>
          <div
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-label="เลือกปัญหาที่พบ"
            onClick={(event) => event.stopPropagation()}
          >
            <h2>เลือกปัญหาที่พบ</h2>
            <p className="muted small" style={{ marginTop: 4 }}>
              แต่ละรูปนับเป็น 1 ข้อ · ถ้าปัญหาเดียวกันมีหลายจุดให้ถ่ายแยกได้
            </p>
            <div className="checklist-grid">
              {CHECKLIST.map((item) => {
                const count = typeCounts.get(item.type) ?? 0;
                return (
                  <button
                    key={item.type}
                    className="checklist-item"
                    type="button"
                    onClick={() => {
                      setPendingType(item.type);
                      setSheet("camera");
                    }}
                  >
                    <strong>{item.label}</strong>
                    <span className="muted small">{item.rule}</span>
                    {count > 0 ? (
                      <span className="small" style={{ color: "var(--primary)", fontWeight: 700 }}>
                        มีหลักฐานแล้ว {count} ข้อ · ถ่ายเพิ่มนับเพิ่ม
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            <button className="btn btn-outline" type="button" onClick={() => setSheet(null)}>
              ยกเลิก
            </button>
          </div>
        </div>
      ) : null}

      {sheet === "camera" ? (
        <CameraCapture
          onAccept={handleCapture}
          onCancel={() => {
            setSheet(null);
            setPendingType(null);
          }}
        />
      ) : null}

      {sheet === "summary" ? (
        <div className="sheet-overlay" onClick={() => setSheet(null)}>
          <div
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-label="ตรวจสรุปผลการตรวจ"
            onClick={(event) => event.stopPropagation()}
          >
            <h2>ตรวจสรุป · {points} ข้อ</h2>
            <ul className="summary-list">
              {violations.map((entry) => (
                <li key={entry.id}>
                  {checklistItem(entry.type)?.label ?? entry.type}
                  <span className="muted small">
                    {entry.path ? " · มีหลักฐาน" : " · รออัปโหลด"}
                  </span>
                </li>
              ))}
            </ul>
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => persist("done")}
              disabled={saving}
            >
              {saving ? "กำลังบันทึก..." : `ยืนยันบันทึก ${points} ข้อ`}
            </button>
            <button className="btn btn-outline" type="button" style={{ marginTop: 10 }} onClick={() => setSheet(null)}>
              กลับไปแก้ไข
            </button>
          </div>
        </div>
      ) : null}

      {sheet === "unavailable" ? (
        <div className="sheet-overlay" onClick={() => setSheet(null)}>
          <div
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-label="ระบุเหตุผลที่ตรวจไม่ได้"
            onClick={(event) => event.stopPropagation()}
          >
            <h2>ตรวจไม่ได้ เพราะ</h2>
            <div className="choice-list" style={{ marginTop: 12 }}>
              {UNAVAILABLE_REASONS.map((item) => (
                <label className="choice" key={item}>
                  <input
                    type="radio"
                    name="unavailableReason"
                    value={item}
                    checked={reason === item}
                    onChange={() => setReason(item)}
                  />
                  <span>{item}</span>
                </label>
              ))}
            </div>
            <button
              className="btn btn-primary"
              type="button"
              style={{ marginTop: 14 }}
              onClick={() => persist("unavailable", reason)}
              disabled={saving}
            >
              {saving ? "กำลังบันทึก..." : "ยืนยันตรวจไม่ได้"}
            </button>
            <button className="btn btn-outline" type="button" style={{ marginTop: 10 }} onClick={() => setSheet(null)}>
              ยกเลิก
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
