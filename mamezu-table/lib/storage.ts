// データ層: 現状は localStorage。将来自社サーバ同期へ差し替えられるよう関数を分離する。
import { normalizeDoc, type FlowDoc } from "./types";

const DOCS_KEY = "mamezu_mobile_docs_v1";
const FAV_KEY = "mamezu_mobile_stamp_favs_v1";
const RECENT_KEY = "mamezu_mobile_stamp_recent_v1";

export function loadDocs(): FlowDoc[] {
  try {
    const raw = localStorage.getItem(DOCS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // 後方互換: 旧版データ（tasks/elements/layers/paper なし）は既定値で補完する
    return parsed.map((d: FlowDoc) => normalizeDoc(d));
  } catch {
    return [];
  }
}

export function saveDocs(docs: FlowDoc[]): void {
  try {
    localStorage.setItem(DOCS_KEY, JSON.stringify(docs));
  } catch {
    // 容量不足時は黙って失敗（JSON書き出しで退避可能）
  }
}

export function loadFavs(): string[] {
  try {
    return JSON.parse(localStorage.getItem(FAV_KEY) || "[]");
  } catch {
    return [];
  }
}

export function saveFavs(favs: string[]): void {
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify(favs));
  } catch {}
}

export function loadRecents(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
  } catch {
    return [];
  }
}

export function saveRecents(recents: string[]): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(recents.slice(0, 24)));
  } catch {}
}
