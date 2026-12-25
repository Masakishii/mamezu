// スタンプカタログ
// - KYセット: ヒヤリ4件OK/NG 12点（標準パック形式のSVGを内蔵）
// - 内蔵セット: 標準パック2,130点から各分類4点（計100点）を抜粋内蔵
// - 全点は標準パックJSON（スタンプ2130点_標準パック.json等）を読み込むと検索対象に加わる
import data from "./stampsData.json";

export interface StampItem {
  id: string;
  cat: string;
  catName: string;
  name: string;
  keywords: string;
  w: number;
  h: number;
  svg: string;
  ky?: boolean;
}

interface StampsData {
  ky: StampItem[];
  builtin: StampItem[];
  cats: Record<string, string>;
}

const D = data as unknown as StampsData;

export const KY_STAMPS: StampItem[] = D.ky.map((s) => ({ ...s, ky: true }));
export const BUILTIN_STAMPS: StampItem[] = D.builtin;
export const CATEGORY_NAMES: Record<string, string> = D.cats;

export function allStamps(extra: StampItem[]): StampItem[] {
  const seen = new Set<string>();
  const out: StampItem[] = [];
  for (const s of [...KY_STAMPS, ...extra, ...BUILTIN_STAMPS]) {
    if (seen.has(s.id)) continue;
    seen.add(s.id);
    out.push(s);
  }
  return out;
}

export function searchStamps(list: StampItem[], query: string, cat: string): StampItem[] {
  const q = query.trim();
  return list.filter((s) => {
    if (cat === "KY" && !s.ky) return false;
    if (cat !== "ALL" && cat !== "KY" && s.cat !== cat) return false;
    if (!q) return true;
    const hay = `${s.name} ${s.keywords} ${s.catName} ${s.id}`;
    return q.split(/\s+/).every((w) => hay.includes(w));
  });
}

/** 標準パックJSON（packId/items形式）を StampItem[] に変換 */
export function parseStampPack(json: unknown): StampItem[] {
  const items = (json as { items?: unknown[] })?.items;
  if (!Array.isArray(items)) return [];
  const out: StampItem[] = [];
  for (const raw of items) {
    const it = raw as Record<string, unknown>;
    if (typeof it.id !== "string" || typeof it.svg !== "string") continue;
    out.push({
      id: it.id,
      cat: String(it.cat ?? ""),
      catName: String(it.catName ?? CATEGORY_NAMES[String(it.cat ?? "")] ?? ""),
      name: String(it.name ?? it.id),
      keywords: String(it.keywords ?? ""),
      w: Number(it.w ?? 56),
      h: Number(it.h ?? 56),
      svg: it.svg,
    });
  }
  return out;
}

/** スタンプSVG文字列から viewBox と中身を取り出す（ネストSVG描画用） */
export function stampInner(svg: string): { viewBox: string; inner: string } {
  const vb = svg.match(/viewBox="([^"]+)"/)?.[1] ?? "0 0 100 100";
  const inner = svg.replace(/<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  return { viewBox: vb, inner };
}
