// 付箋（sticky）と日時自動更新スタンプ（datestamp）の共通定義
// wolf-memo 構成（付箋形状10種・色9系統・日時付き／日時スタンプ丸・二重丸・角・自動更新・形式切替）を
// 豆図の DrawEl へ移植したもの。画面描画・SVG書き出し・PDF・PC互換で共用する。
import type { DateFormatId, DateStampShape, DrawEl, StickyColorId, StickyShape } from "./types";

export const STICKY_SHAPES: { id: StickyShape; label: string }[] = [
  { id: "rect", label: "四角" },
  { id: "rounded", label: "角丸" },
  { id: "arch", label: "アーチ" },
  { id: "arrow", label: "矢印" },
  { id: "bubble", label: "吹き出し" },
  { id: "circle", label: "丸" },
  { id: "ribbon", label: "リボン" },
  { id: "hexagon", label: "六角" },
  { id: "dogear", label: "折れ角" },
  { id: "wave", label: "波" },
];

export interface StickyPreset {
  label: string;
  bg: string;
  border: string;
  text: string;
  accent: string; // 上部アクセントバー／テープ色
}

export const STICKY_PRESETS: Record<StickyColorId, StickyPreset> = {
  yellow: { label: "黄", bg: "#fef9c3", border: "#eab308", text: "#713f12", accent: "#fde047" },
  pink: { label: "桃", bg: "#fce7f3", border: "#ec4899", text: "#831843", accent: "#f9a8d4" },
  green: { label: "緑", bg: "#dcfce7", border: "#22c55e", text: "#14532d", accent: "#86efac" },
  blue: { label: "青", bg: "#dbeafe", border: "#3b82f6", text: "#1e3a8a", accent: "#93c5fd" },
  purple: { label: "紫", bg: "#ede9fe", border: "#8b5cf6", text: "#4c1d95", accent: "#c4b5fd" },
  orange: { label: "橙", bg: "#ffedd5", border: "#f97316", text: "#7c2d12", accent: "#fdba74" },
  craft: { label: "クラフト", bg: "#f5e6cc", border: "#b08968", text: "#5f4632", accent: "#ddb892" },
  dark: { label: "黒板", bg: "#334155", border: "#0f172a", text: "#f8fafc", accent: "#64748b" },
  white: { label: "白", bg: "#ffffff", border: "#94a3b8", text: "#0f172a", accent: "#e2e8f0" },
};

export const STAMP_SHAPES: { id: DateStampShape; label: string }[] = [
  { id: "circle", label: "丸" },
  { id: "double_circle", label: "二重丸" },
  { id: "rect", label: "角" },
  { id: "rounded_rect", label: "角丸" },
  { id: "none", label: "枠なし" },
];

export const DATE_FORMATS: { id: DateFormatId; label: string }[] = [
  { id: "yyyy/mm/dd", label: "2026/12/26" },
  { id: "yyyy-mm-dd", label: "2026-12-26" },
  { id: "yyyy.mm.dd", label: "2026.12.26" },
  { id: "yyyy年mm月dd日", label: "2026年12月26日" },
  { id: "reiwa", label: "R8.12.26" },
  { id: "yyyy/mm/dd hh:mm", label: "2026/12/26 09:41" },
  { id: "mm/dd", label: "12/26" },
  { id: "mm/dd hh:mm", label: "12/26 09:41" },
];

const pad2 = (n: number) => String(n).padStart(2, "0");

export function formatStampDate(d: Date, fmt: DateFormatId | undefined): string {
  const y = d.getFullYear();
  const m = pad2(d.getMonth() + 1);
  const day = pad2(d.getDate());
  const hh = pad2(d.getHours());
  const mm = pad2(d.getMinutes());
  switch (fmt) {
    case "yyyy-mm-dd":
      return `${y}-${m}-${day}`;
    case "yyyy.mm.dd":
      return `${y}.${m}.${day}`;
    case "yyyy年mm月dd日":
      return `${y}年${m}月${day}日`;
    case "reiwa":
      return `R${Math.max(1, y - 2018)}.${m}.${day}`;
    case "yyyy/mm/dd hh:mm":
      return `${y}/${m}/${day} ${hh}:${mm}`;
    case "mm/dd":
      return `${m}/${day}`;
    case "mm/dd hh:mm":
      return `${m}/${day} ${hh}:${mm}`;
    case "yyyy/mm/dd":
    default:
      return `${y}/${m}/${day}`;
  }
}

/** 要素が表示する日時。自動更新ON（datestamp既定）は現在日時、OFFは固定日時（無ければ現在日時） */
export function elDisplayDate(el: DrawEl, now: Date = new Date()): Date {
  const auto = el.dateAuto ?? el.kind === "datestamp";
  if (auto) return now;
  if (el.dateFixed) {
    const d = new Date(el.dateFixed);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return now;
}

export function elDateText(el: DrawEl, now: Date = new Date()): string {
  return formatStampDate(elDisplayDate(el, now), el.dateFormat);
}

/** {DATE} 置換つきの行文字（wolf-memo の SmartStamp と同じ書式） */
export function expandDateToken(text: string, el: DrawEl, now: Date = new Date()): string {
  return String(text || "").replace(/\{DATE\}/g, elDateText(el, now));
}

export function stickyPreset(el: DrawEl): StickyPreset {
  return STICKY_PRESETS[el.stickyColor || "yellow"] || STICKY_PRESETS.yellow;
}

const f = (v: number) => Math.round(v * 10) / 10;

function roundedRectPath(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  return `M ${f(x + rr)} ${f(y)} H ${f(x + w - rr)} A ${f(rr)} ${f(rr)} 0 0 1 ${f(x + w)} ${f(y + rr)} V ${f(y + h - rr)} A ${f(rr)} ${f(rr)} 0 0 1 ${f(x + w - rr)} ${f(y + h)} H ${f(x + rr)} A ${f(rr)} ${f(rr)} 0 0 1 ${f(x)} ${f(y + h - rr)} V ${f(y + rr)} A ${f(rr)} ${f(rr)} 0 0 1 ${f(x + rr)} ${f(y)} Z`;
}

function ellipsePath(x: number, y: number, w: number, h: number): string {
  const rx = w / 2;
  const ry = h / 2;
  const cx = x + rx;
  const cy = y + ry;
  return `M ${f(cx - rx)} ${f(cy)} A ${f(rx)} ${f(ry)} 0 1 0 ${f(cx + rx)} ${f(cy)} A ${f(rx)} ${f(ry)} 0 1 0 ${f(cx - rx)} ${f(cy)} Z`;
}

/** 付箋の外形パス（x,y,w,h は正規化済み前提。負の w/h は呼び出し側で直す） */
export function stickyPath(x: number, y: number, w: number, h: number, shape: StickyShape | undefined): string {
  const x1 = x + w;
  const y1 = y + h;
  switch (shape) {
    case "rounded":
      return roundedRectPath(x, y, w, h, Math.min(18, w * 0.12, h * 0.18));
    case "arch": {
      const r = w / 2;
      const top = Math.min(r, h * 0.55);
      return `M ${f(x)} ${f(y1)} V ${f(y + top)} A ${f(r)} ${f(top)} 0 0 1 ${f(x1)} ${f(y + top)} V ${f(y1)} Z`;
    }
    case "arrow": {
      const tip = Math.min(34, w * 0.22);
      const notch = Math.min(18, h * 0.16);
      return `M ${f(x)} ${f(y)} H ${f(x1 - tip)} L ${f(x1)} ${f(y + h / 2)} L ${f(x1 - tip)} ${f(y1)} H ${f(x)} V ${f(y + h / 2 + notch)} L ${f(x + notch)} ${f(y + h / 2)} L ${f(x)} ${f(y + h / 2 - notch)} Z`;
    }
    case "bubble": {
      const r = Math.min(16, w * 0.1, h * 0.16);
      const tailY = y1 - Math.min(22, h * 0.2);
      const tx = x + w * 0.3;
      return `M ${f(x + r)} ${f(y)} H ${f(x1 - r)} A ${f(r)} ${f(r)} 0 0 1 ${f(x1)} ${f(y + r)} V ${f(tailY - r)} A ${f(r)} ${f(r)} 0 0 1 ${f(x1 - r)} ${f(tailY)} H ${f(tx + 26)} L ${f(tx)} ${f(y1)} L ${f(tx + 6)} ${f(tailY)} H ${f(x + r)} A ${f(r)} ${f(r)} 0 0 1 ${f(x)} ${f(tailY - r)} V ${f(y + r)} A ${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(y)} Z`;
    }
    case "circle":
      return ellipsePath(x, y, w, h);
    case "ribbon": {
      const notch = Math.min(22, w * 0.12);
      const mid = y + h / 2;
      return `M ${f(x)} ${f(y)} H ${f(x1)} L ${f(x1 - notch)} ${f(mid)} L ${f(x1)} ${f(y1)} H ${f(x)} L ${f(x + notch)} ${f(mid)} Z`;
    }
    case "hexagon": {
      const s = Math.min(30, w * 0.16);
      return `M ${f(x + s)} ${f(y)} H ${f(x1 - s)} L ${f(x1)} ${f(y + h / 2)} L ${f(x1 - s)} ${f(y1)} H ${f(x + s)} L ${f(x)} ${f(y + h / 2)} Z`;
    }
    case "dogear": {
      const fold = Math.min(34, w * 0.22, h * 0.3);
      return `M ${f(x)} ${f(y)} H ${f(x1 - fold)} L ${f(x1)} ${f(y + fold)} V ${f(y1)} H ${f(x)} Z`;
    }
    case "wave": {
      const amp = Math.min(12, h * 0.1);
      const base = y1 - amp;
      const seg = w / 4;
      return `M ${f(x)} ${f(y)} H ${f(x1)} V ${f(base)} Q ${f(x1 - seg * 0.5)} ${f(y1 + amp * 0.4)} ${f(x1 - seg)} ${f(base)} T ${f(x1 - seg * 2)} ${f(base)} T ${f(x1 - seg * 3)} ${f(base)} T ${f(x)} ${f(base)} Z`;
    }
    case "rect":
    default:
      return `M ${f(x)} ${f(y)} H ${f(x1)} V ${f(y1)} H ${f(x)} Z`;
  }
}

/** dogear の折り返し三角（それ以外は空） */
export function stickyFoldPath(x: number, y: number, w: number, h: number, shape: StickyShape | undefined): string {
  if (shape !== "dogear") return "";
  const fold = Math.min(34, w * 0.22, h * 0.3);
  return `M ${f(x + w - fold)} ${f(y)} V ${f(y + fold)} H ${f(x + w)} Z`;
}

/** 日時スタンプの枠パス（double_circle は外・内の2本。none は空配列） */
export function datestampPaths(x: number, y: number, w: number, h: number, shape: DateStampShape | undefined): string[] {
  switch (shape) {
    case "none":
      return [];
    case "rect":
      return [`M ${f(x)} ${f(y)} H ${f(x + w)} V ${f(y + h)} H ${f(x)} Z`];
    case "rounded_rect":
      return [roundedRectPath(x, y, w, h, Math.min(16, w * 0.14, h * 0.14))];
    case "double_circle": {
      const inset = Math.max(5, Math.min(w, h) * 0.07);
      return [ellipsePath(x, y, w, h), ellipsePath(x + inset, y + inset, w - inset * 2, h - inset * 2)];
    }
    case "circle":
    default:
      return [ellipsePath(x, y, w, h)];
  }
}

/** 全角=1em・半角=0.55em 近似で、幅に収まる文字サイズへ縮める */
export function fitFontSize(text: string, maxWidth: number, base: number, min = 8): number {
  const w = [...String(text || "")].reduce((acc, ch) => acc + (ch.charCodeAt(0) > 0xff ? base : base * 0.55), 0);
  if (w <= maxWidth || w === 0) return base;
  return Math.max(min, (base * maxWidth) / w);
}

export interface DatestampLayout {
  top: string;
  date: string;
  bottom: string;
  /** 区切り線の y（作業座標）。上段・下段がある側だけ入る */
  sepTopY: number | null;
  sepBottomY: number | null;
  topY: number; // ベースライン
  dateY: number;
  bottomY: number;
  topFs: number;
  dateFs: number;
  bottomFs: number;
  sepHalfW: number; // 区切り線の半幅（中心から）
}

/** 日時スタンプの3段（上段／日付／下段）レイアウト。x,y,w,h は正規化済み前提 */
export function datestampLayout(el: DrawEl, x: number, y: number, w: number, h: number, now: Date = new Date()): DatestampLayout {
  const top = expandDateToken(el.stampTop || "", el, now).trim();
  const bottom = expandDateToken(el.stampBottom || "", el, now).trim();
  const date = elDateText(el, now);
  const base = el.fontSize || 18;
  const round = (el.stampShape || "circle") === "circle" || el.stampShape === "double_circle";
  const innerW = w * (round ? 0.78 : 0.88);
  const dateFs = fitFontSize(date, innerW, Math.max(base, h * 0.17));
  const topFs = fitFontSize(top, innerW, base);
  const bottomFs = fitFontSize(bottom, innerW, base);
  const cy = y + h / 2;
  const gap = h * 0.16;
  return {
    top,
    date,
    bottom,
    sepTopY: top ? cy - gap : null,
    sepBottomY: bottom ? cy + gap : null,
    topY: cy - gap - h * 0.07,
    dateY: cy + dateFs * 0.36,
    bottomY: cy + gap + bottomFs * 0.95,
    topFs,
    dateFs,
    bottomFs,
    sepHalfW: innerW / 2,
  };
}
