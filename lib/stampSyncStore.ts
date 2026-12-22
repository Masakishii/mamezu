// スタンプ同期のブラウザ保存。
// - 同期先URL設定とメタ情報（hash・最終同期日時・件数）は localStorage
// - 同期パック本体（数MB）は IndexedDB に保存し、次回起動時も使えるようにする
import { DEFAULT_BUNDLE_URL, type SyncCategory } from "./stampSync";
import type { StampItem } from "./stamps";

const SETTINGS_KEY = "mamezu_stamp_sync_settings";
const META_KEY = "mamezu_stamp_sync_meta";
const DB_NAME = "mamezu_stamp_sync";
const STORE = "pack";
const PACK_KEY = "synced";
const IMPORTED_KEY = "imported";

export interface StampSyncSettings {
  url: string;
}

export interface StampSyncMeta {
  hash: string;
  syncedAt: string; // ISO
  total: number;
  added: number;
  updated: number;
  removed: number;
}

export interface SyncedPackData {
  hash: string;
  syncedAt: string;
  categories: SyncCategory[];
  items: StampItem[];
}

export function loadSyncSettings(): StampSyncSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { url: DEFAULT_BUNDLE_URL };
    const j = JSON.parse(raw) as Partial<StampSyncSettings>;
    return { url: typeof j.url === "string" && j.url.trim() ? j.url : DEFAULT_BUNDLE_URL };
  } catch {
    return { url: DEFAULT_BUNDLE_URL };
  }
}

export function saveSyncSettings(s: StampSyncSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {}
}

export function loadSyncMeta(): StampSyncMeta | null {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return null;
    const j = JSON.parse(raw) as Partial<StampSyncMeta>;
    if (typeof j.hash !== "string" || typeof j.syncedAt !== "string") return null;
    return {
      hash: j.hash,
      syncedAt: j.syncedAt,
      total: Number(j.total ?? 0),
      added: Number(j.added ?? 0),
      updated: Number(j.updated ?? 0),
      removed: Number(j.removed ?? 0),
    };
  } catch {
    return null;
  }
}

export function saveSyncMeta(m: StampSyncMeta): void {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(m));
  } catch {}
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadSyncedPack(): Promise<SyncedPackData | null> {
  try {
    const db = await openDb();
    const data = await new Promise<SyncedPackData | null>((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(PACK_KEY);
      req.onsuccess = () => resolve((req.result as SyncedPackData) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!data || !Array.isArray(data.items)) return null;
    return data;
  } catch {
    return null;
  }
}

export async function saveSyncedPack(data: SyncedPackData): Promise<boolean> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(data, PACK_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return true;
  } catch {
    return false;
  }
}

export async function clearSyncedPack(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(PACK_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {}
  try {
    localStorage.removeItem(META_KEY);
  } catch {}
}

// 手動読み込みパック（標準パック等）も同じ IndexedDB に保存し、
// ページ再読み込み後も使えるようにする（同期パックとは別キー）。
export interface ImportedPackData {
  importedAt: string;
  items: StampItem[];
}

export async function loadImportedPack(): Promise<ImportedPackData | null> {
  try {
    const db = await openDb();
    const data = await new Promise<ImportedPackData | null>((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(IMPORTED_KEY);
      req.onsuccess = () => resolve((req.result as ImportedPackData) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!data || !Array.isArray(data.items) || !data.items.length) return null;
    return data;
  } catch {
    return null;
  }
}

export async function saveImportedPack(data: ImportedPackData): Promise<boolean> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(data, IMPORTED_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return true;
  } catch {
    return false;
  }
}
