"use client";

/**
 * คิวรูปที่ยังอัปโหลดไม่สำเร็จ เก็บใน IndexedDB ของเครื่องครู
 * - เก็บเฉพาะตอนอัปโหลดพลาด (เน็ตหลุด)
 * - ลบออกทันทีที่อัปโหลดสำเร็จ
 * - ไม่เก็บรูปของห้องอื่นหรือวันอื่น
 */
export type PendingPhoto = {
  id: string;
  roomCode: string;
  date: string;
  type: string;
  blob: Blob;
  createdAt: number;
};

const DB_NAME = "sis-inspection";
const DB_VERSION = 1;
const STORE = "pending-photos";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function queuePhoto(photo: PendingPhoto): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openDb();
  const tx = db.transaction(STORE, "readwrite");
  tx.objectStore(STORE).put(photo);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function listPendingPhotos(roomCode: string): Promise<PendingPhoto[]> {
  if (typeof indexedDB === "undefined") return [];
  const db = await openDb();
  const all = await requestResult(db.transaction(STORE, "readonly").objectStore(STORE).getAll());
  db.close();
  return (all as PendingPhoto[]).filter((photo) => photo.roomCode === roomCode);
}

export async function removePendingPhoto(id: string): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openDb();
  const tx = db.transaction(STORE, "readwrite");
  tx.objectStore(STORE).delete(id);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
