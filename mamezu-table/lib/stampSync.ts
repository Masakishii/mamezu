// スタンプ同期: 描画システム（ky-nippo）の公開bundleを取得し、
// 描画命令（ops）形式をSVGへ変換して標準パック形式に組み立てる。
// bundle形式: JSファイル（var HASH / var PACKS）。素のJSON（配列 or {packs}）にも対応する。
import { CATEGORY_NAMES, type StampItem } from "./stamps";

export const SYNC_PACK_ID = "ky_nippo_stamp_sync";
export const DEFAULT_BUNDLE_URL = "https://ky-nippo.thanksadd.xyz/api/stamp-packs/bundle";

export interface SyncCategory {
  id: string;
  name: string;
  icon: string;
}

export interface SyncPack {
  packId: string;
  packName: string;
  enabled: boolean;
  categories: SyncCategory[];
  items: StampItem[];
}

export class StampSyncError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

// ---------- ops → SVG 変換（共通マスター作成時の変換仕様を移植） ----------
type Op = unknown[];

function fmt(n: unknown): string {
  const v = Number(n);
  if (!Number.isFinite(v)) return "0";
  return Number.isInteger(v) ? String(v) : String(v);
}

function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function styleAttrs(fill: string, stroke: string, sw: number, dash: unknown): string {
  const a: string[] = [`fill="${esc(fill)}"`];
  if (stroke !== "none" && sw > 0) {
    a.push(`stroke="${esc(stroke)}"`);
    a.push(`stroke-width="${fmt(sw)}"`);
    a.push('stroke-linecap="round" stroke-linejoin="round"');
    if (dash) a.push(`stroke-dasharray="${esc(dash)}"`);
  }
  return a.join(" ");
}

function convOps(ops: Op[], inhStroke = "", inhFill = "", inhSw = 0): string {
  const out: string[] = [];
  for (const op of ops) {
    if (!Array.isArray(op)) continue;
    const t = op[0];
    if (t === "g") {
      const inner = convOps((op[2] as Op[]) || [], (op[3] as string) || inhStroke, (op[4] as string) || inhFill, Number(op[5]) || inhSw);
      out.push(`<g transform="${esc(op[1])}">${inner}</g>`);
    } else if (t === "l") {
      const sc = (op[5] as string) || inhStroke || "#111111";
      if (sc === "none") continue;
      const sw = Number(op[6]) || inhSw || 3.5;
      const dash = op[7] ? ` stroke-dasharray="${esc(op[7])}"` : "";
      out.push(`<line x1="${fmt(op[1])}" y1="${fmt(op[2])}" x2="${fmt(op[3])}" y2="${fmt(op[4])}" stroke="${esc(sc)}" stroke-width="${fmt(sw)}" stroke-linecap="round"${dash}/>`);
    } else if (t === "r") {
      const fc = (op[6] as string) || inhFill || "none";
      const rc = (op[7] as string) || inhStroke || "none";
      const sw = Number(op[8]) || inhSw || 0;
      const rx = op[5] ? ` rx="${fmt(op[5])}"` : "";
      out.push(`<rect x="${fmt(op[1])}" y="${fmt(op[2])}" width="${fmt(op[3])}" height="${fmt(op[4])}"${rx} ${styleAttrs(fc, rc, sw, op[9])}/>`);
    } else if (t === "c") {
      const fc = (op[4] as string) || inhFill || "none";
      const sc = (op[5] as string) || inhStroke || "none";
      const sw = Number(op[6]) || inhSw || 0;
      out.push(`<circle cx="${fmt(op[1])}" cy="${fmt(op[2])}" r="${fmt(op[3])}" ${styleAttrs(fc, sc, sw, op[7])}/>`);
    } else if (t === "e") {
      const fc = (op[5] as string) || inhFill || "none";
      const sc = (op[6] as string) || inhStroke || "none";
      const sw = Number(op[7]) || inhSw || 0;
      out.push(`<ellipse cx="${fmt(op[1])}" cy="${fmt(op[2])}" rx="${fmt(op[3])}" ry="${fmt(op[4])}" ${styleAttrs(fc, sc, sw, op[8])}/>`);
    } else if (t === "p") {
      const pts = (op[1] as number[]) || [];
      const fc = (op[3] as string) || inhFill || "none";
      const sc = (op[4] as string) || inhStroke || "none";
      const sw = Number(op[5]) || inhSw || 0;
      const points: string[] = [];
      for (let i = 0; i + 1 < pts.length; i += 2) points.push(`${fmt(pts[i])},${fmt(pts[i + 1])}`);
      const tag = op[2] ? "polygon" : "polyline";
      out.push(`<${tag} points="${points.join(" ")}" ${styleAttrs(fc, sc, sw, op[6])}/>`);
    } else if (t === "d") {
      const fc = (op[2] as string) || inhFill || "none";
      const sc = (op[3] as string) || inhStroke || "none";
      const sw = Number(op[4]) || inhSw || 0;
      out.push(`<path d="${esc(op[1])}" ${styleAttrs(fc, sc, sw, op[5])}/>`);
    } else if (t === "t") {
      const tc = (op[5] as string) || inhFill || "#111111";
      if (tc === "none") continue;
      const anchor = op[6] === "middle" || op[6] === "end" ? (op[6] as string) : "start";
      const weight = (op[7] as string) || "bold";
      out.push(`<text x="${fmt(op[1])}" y="${fmt(op[2])}" font-size="${fmt(op[4] || 14)}" font-weight="${esc(weight)}" text-anchor="${anchor}" fill="${esc(tc)}">${esc(op[3])}</text>`);
    } else {
      throw new Error(`unknown op ${String(t)}`);
    }
  }
  return out.join("");
}

function opsToSvg(it: Record<string, unknown>): string {
  const vb = (it.vb as number[]) || [0, 0, 100, 100];
  const body = convOps((it.ops as Op[]) || []);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb[0]} ${vb[1]} ${vb[2]} ${vb[3]}">${body}</svg>`;
}

// ---------- bundle 解析 ----------
interface BundlePack {
  packId?: string;
  packName?: string;
  categories?: { id: string; name: string; icon?: string }[];
  items?: Record<string, unknown>[];
}

export interface ParsedBundle {
  hash: string;
  packs: BundlePack[];
}

function extractBalancedJsonArray(text: string, startIdx: number): string | null {
  let depth = 0;
  let inStr = false;
  let escNext = false;
  for (let i = startIdx; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (escNext) escNext = false;
      else if (ch === "\\") escNext = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "[") depth++;
    else if (ch === "]") {
      depth--;
      if (depth === 0) return text.slice(startIdx, i + 1);
    }
  }
  return null;
}

export function parseBundle(text: string): ParsedBundle {
  const trimmed = text.trim();
  // 素のJSON（配列 / {packs:[...]} / {hash, packs}）に対応
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const j = JSON.parse(trimmed) as unknown;
      if (Array.isArray(j)) return { hash: "", packs: j as BundlePack[] };
      const o = j as { hash?: unknown; packs?: unknown; items?: unknown };
      if (Array.isArray(o.packs)) return { hash: String(o.hash ?? ""), packs: o.packs as BundlePack[] };
      if (Array.isArray(o.items)) return { hash: String(o.hash ?? ""), packs: [j as BundlePack] };
    } catch {
      // JS形式として続行
    }
  }
  const hashMatch = text.match(/var HASH\s*=\s*"([^"]+)"/) || text.match(/hash:\s*([0-9a-fA-F]+)/);
  const hash = hashMatch ? hashMatch[1] : "";
  const packsIdx = text.indexOf("var PACKS");
  if (packsIdx === -1) throw new StampSyncError("bundleの形式が違います（PACKSが見つかりません）");
  const arrStart = text.indexOf("[", packsIdx);
  if (arrStart === -1) throw new StampSyncError("bundleの形式が違います（パック一覧が見つかりません）");
  const arrText = extractBalancedJsonArray(text, arrStart);
  if (!arrText) throw new StampSyncError("bundleの解析に失敗しました");
  let packs: BundlePack[];
  try {
    packs = JSON.parse(arrText) as BundlePack[];
  } catch {
    throw new StampSyncError("bundleのパックJSON解析に失敗しました");
  }
  if (!Array.isArray(packs)) throw new StampSyncError("bundleの形式が違います");
  return { hash, packs };
}

// ---------- bundle → 標準パック変換 ----------
export function bundleToPack(packs: BundlePack[]): { pack: SyncPack; errors: { id: string; reason: string }[] } {
  // 分類名: 既存25分類の名前を優先し、新規分類はbundleの定義を使う
  const catNames = new Map<string, SyncCategory>();
  for (const [id, name] of Object.entries(CATEGORY_NAMES)) catNames.set(id, { id, name, icon: "" });
  for (const p of packs) {
    for (const c of p.categories || []) {
      if (!catNames.has(c.id)) catNames.set(c.id, { id: c.id, name: c.name, icon: c.icon || "" });
    }
  }

  const items: StampItem[] = [];
  const errors: { id: string; reason: string }[] = [];
  const seen = new Set<string>();
  for (const p of packs) {
    for (const raw of p.items || []) {
      const id = String(raw.id ?? "");
      if (!id || seen.has(id)) continue;
      let svg = "";
      if (typeof raw.svg === "string" && raw.svg.includes("<svg")) {
        svg = raw.svg;
      } else if (Array.isArray(raw.ops)) {
        try {
          svg = opsToSvg(raw);
        } catch (e) {
          errors.push({ id, reason: e instanceof Error ? e.message : "変換失敗" });
          continue;
        }
      } else {
        errors.push({ id, reason: "svg/opsなし" });
        continue;
      }
      seen.add(id);
      const cat = String(raw.cat ?? "");
      const catName = catNames.get(cat)?.name || String(raw.catName ?? "");
      if (cat && !catNames.has(cat)) catNames.set(cat, { id: cat, name: catName, icon: "" });
      items.push({
        id,
        cat,
        catName,
        name: String(raw.rawName ?? raw.name ?? id),
        keywords: String(raw.kw ?? raw.keywords ?? ""),
        w: Number(raw.w ?? 56),
        h: Number(raw.h ?? 56),
        svg,
      });
    }
  }

  const usedCats = new Set(items.map((i) => i.cat).filter(Boolean));
  const categories = [...catNames.values()].filter((c) => usedCats.has(c.id));
  return {
    pack: {
      packId: SYNC_PACK_ID,
      packName: `描画システム同期スタンプ（${items.length}点）`,
      enabled: true,
      categories,
      items,
    },
    errors,
  };
}

// ---------- 取得 ----------
export interface SyncFetchResult {
  hash: string;
  unchanged: boolean;
  pack?: SyncPack;
  errors?: { id: string; reason: string }[];
  sourcePacks?: { packId: string; count: number }[];
}

export async function fetchAndConvert(url: string, knownHash?: string): Promise<SyncFetchResult> {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new StampSyncError("同期先URLの形式が正しくありません", 400);
  }
  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    throw new StampSyncError("同期先URLは http:// または https:// で指定してください", 400);
  }

  let text: string;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25000);
    const res = await fetch(parsedUrl.toString(), {
      signal: ctrl.signal,
      headers: { "User-Agent": "mamezu-mobile stamp-sync" },
      cache: "no-store",
    }).finally(() => clearTimeout(timer));
    if (!res.ok) throw new StampSyncError(`bundleの取得に失敗しました（HTTP ${res.status}）`);
    text = await res.text();
  } catch (e) {
    if (e instanceof StampSyncError) throw e;
    if (e instanceof Error && e.name === "AbortError") throw new StampSyncError("bundleの取得がタイムアウトしました");
    throw new StampSyncError("bundleへ接続できませんでした。URLとネットワークを確認してください");
  }

  const { hash, packs } = parseBundle(text);
  if (hash && knownHash && hash === knownHash) {
    return { hash, unchanged: true };
  }
  const { pack, errors } = bundleToPack(packs);
  if (!pack.items.length) throw new StampSyncError("bundleに取り込めるスタンプがありませんでした");
  return {
    hash,
    unchanged: false,
    pack,
    errors,
    sourcePacks: packs.map((p) => ({ packId: String(p.packId ?? ""), count: (p.items || []).length })),
  };
}

// ---------- 差分集計（クライアント側でも使う） ----------
export interface SyncDiff {
  total: number;
  added: number;
  updated: number;
  removed: number;
}

export function diffStamps(prev: StampItem[], next: StampItem[]): SyncDiff {
  const prevById = new Map(prev.map((s) => [s.id, s]));
  const nextIds = new Set(next.map((s) => s.id));
  let added = 0;
  let updated = 0;
  for (const s of next) {
    const p = prevById.get(s.id);
    if (!p) added++;
    else if (p.svg !== s.svg || p.name !== s.name || p.cat !== s.cat || p.keywords !== s.keywords) updated++;
  }
  let removed = 0;
  for (const s of prev) if (!nextIds.has(s.id)) removed++;
  return { total: next.length, added, updated, removed };
}
