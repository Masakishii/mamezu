// ベクターPDF出力（pdf-lib + 埋め込み日本語フォント）
// 図形はベクター描画、テキストは public/fonts/NotoSansJP-subset.ttf を埋め込む。
// スタンプSVGは line/rect/circle/ellipse/polygon/polyline/path/text をベクター変換する。
import { PDFDocument, rgb, degrees, LineCapStyle, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import {
  COLOR_PRESETS,
  normalizeDoc,
  type DrawEl,
  type FlowDoc,
  type FlowNode,
  type PaperSetting,
  type StampEl,
} from "./types";
import {
  approxTextWidth,
  cloudPath,
  curvePath,
  dimensionLinePoints,
  dimensionText,
  elementBounds,
  leaderPoints,
  paperRect,
  rotatePoint,
  roundedPath,
  routeEdge,
  shapePath,
  textAnchor,
  wrapText,
  type Pt,
} from "./geometry";
import {
  addDays,
  computeCpm,
  delayDays,
  diffDays,
  isDelayed,
  parseDate,
  scheduleRange,
  shortDate,
  sortedTasks,
  taskForNode,
  taskDuration,
  todayStr,
  weekday,
  WEEKDAY_LABELS,
} from "./schedule";
import { evaluateTableCell, isMergeCovered, mergeAt, ratioSpans, tableBorderSegments } from "./table";
import { stampInner } from "./stamps";
import { datestampLayout, datestampPaths, elDateText, stickyFoldPath, stickyPath, stickyPreset } from "./stickyDate";

export interface PdfExportOptions {
  paper?: PaperSetting;
  includeSchedule?: boolean; // 工程表・ネットワーク図のページを追加する
  fontBytes?: Uint8Array; // フォントを差し替えたい場合
}

export interface PdfExportResult {
  bytes: Uint8Array;
  skippedStamps: number; // ベクター変換できなかったスタンプ数
  pages: number;
}

// ---------- フォント読み込み ----------
let fontBytesPromise: Promise<Uint8Array> | null = null;

async function loadFontBytes(): Promise<Uint8Array> {
  if (fontBytesPromise) return fontBytesPromise;
  fontBytesPromise = (async () => {
    if (typeof window !== "undefined" && typeof fetch === "function") {
      const res = await fetch("/fonts/NotoSansJP-subset.ttf");
      if (!res.ok) throw new Error(`フォントの取得に失敗しました (${res.status})`);
      return new Uint8Array(await res.arrayBuffer());
    }
    const fs = await import(/* webpackIgnore: true */ "fs");
    const path = await import(/* webpackIgnore: true */ "path");
    const candidates = [
      path.join(process.cwd(), "public/fonts/NotoSansJP-subset.ttf"),
      path.join(process.cwd(), "mamezu-mobile/public/fonts/NotoSansJP-subset.ttf"),
    ];
    for (const c of candidates) {
      try {
        return new Uint8Array(fs.readFileSync(c));
      } catch {
        // 次の候補へ
      }
    }
    throw new Error("フォントファイル public/fonts/NotoSansJP-subset.ttf が見つかりません");
  })();
  return fontBytesPromise;
}

// ---------- 色・座標変換 ----------
function hexRgb(hex: string | undefined, fallback = "#0f172a"): RGB {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex || "").trim());
  const v = m ? parseInt(m[1], 16) : parseInt(fallback.slice(1), 16);
  return rgb(((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255);
}

/** 作業座標（y下向き）→ PDF座標（y上向き）の変換 */
interface Tx {
  scale: number;
  ox: number; // PDF上の原点x（作業x=0の位置）
  topY: number; // PDF上の原点y（作業y=0の位置。ここから下へ描く）
  pageH: number;
}

function txPoint(tx: Tx, p: Pt): Pt {
  return { x: tx.ox + p.x * tx.scale, y: tx.topY - p.y * tx.scale };
}

// ---------- SVGパス（セグメントモデル） ----------
type Seg =
  | { t: "M"; x: number; y: number }
  | { t: "L"; x: number; y: number }
  | { t: "C"; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { t: "Q"; x1: number; y1: number; x: number; y: number }
  | { t: "Z" };

type Mat = [number, number, number, number, number, number];
const MAT_I: Mat = [1, 0, 0, 1, 0, 0];

function matMul(m1: Mat, m2: Mat): Mat {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function matPt(m: Mat, x: number, y: number): Pt {
  return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] };
}

function matTranslate(tx: number, ty: number): Mat {
  return [1, 0, 0, 1, tx, ty];
}
function matScale(sx: number, sy: number): Mat {
  return [sx, 0, 0, sy, 0, 0];
}
function matRotate(deg: number, cx = 0, cy = 0): Mat {
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const r: Mat = [cos, sin, -sin, cos, 0, 0];
  if (!cx && !cy) return r;
  return matMul(matTranslate(cx, cy), matMul(r, matTranslate(-cx, -cy)));
}

function parseTransform(s: string | undefined): Mat {
  if (!s) return MAT_I;
  let acc = MAT_I;
  const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    const args = m[2].split(/[\s,]+/).filter(Boolean).map(Number);
    let next: Mat = MAT_I;
    switch (m[1]) {
      case "matrix":
        if (args.length === 6) next = [args[0], args[1], args[2], args[3], args[4], args[5]];
        break;
      case "translate":
        next = matTranslate(args[0] || 0, args[1] || 0);
        break;
      case "scale":
        next = matScale(args[0] ?? 1, args[1] ?? args[0] ?? 1);
        break;
      case "rotate":
        next = matRotate(args[0] || 0, args[1] || 0, args[2] || 0);
        break;
      case "skewX":
        next = [1, 0, Math.tan(((args[0] || 0) * Math.PI) / 180), 1, 0, 0];
        break;
      case "skewY":
        next = [1, Math.tan(((args[0] || 0) * Math.PI) / 180), 0, 1, 0, 0];
        break;
    }
    acc = matMul(acc, next);
  }
  return acc;
}

function arcToCubics(x0: number, y0: number, rx: number, ry: number, rotDeg: number, largeArc: boolean, sweep: boolean, x1: number, y1: number): Seg[] {
  if (rx === 0 || ry === 0 || (x0 === x1 && y0 === y1)) return [{ t: "L", x: x1, y: y1 }];
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  const phi = (rotDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const dx = (x0 - x1) / 2;
  const dy = (y0 - y1) / 2;
  const x1p = cosPhi * dx + sinPhi * dy;
  const y1p = -sinPhi * dx + cosPhi * dy;
  let lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lambda > 1) {
    lambda = Math.sqrt(lambda);
    rx *= lambda;
    ry *= lambda;
  }
  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
  const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
  let coef = Math.sqrt(Math.max(0, num / Math.max(den, 1e-12)));
  if (largeArc === sweep) coef = -coef;
  const cxp = (coef * rx * y1p) / ry;
  const cyp = (-coef * ry * x1p) / rx;
  const cx = cosPhi * cxp - sinPhi * cyp + (x0 + x1) / 2;
  const cy = sinPhi * cxp + cosPhi * cyp + (y0 + y1) / 2;
  const angleOf = (ux: number, uy: number, vx: number, vy: number): number => {
    const dot = ux * vx + uy * vy;
    const len = Math.hypot(ux, uy) * Math.hypot(vx, vy);
    let ang = Math.acos(Math.min(1, Math.max(-1, dot / Math.max(len, 1e-12))));
    if (ux * vy - uy * vx < 0) ang = -ang;
    return ang;
  };
  const theta1 = angleOf(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dTheta = angleOf((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!sweep && dTheta > 0) dTheta -= Math.PI * 2;
  if (sweep && dTheta < 0) dTheta += Math.PI * 2;
  const segs: Seg[] = [];
  const n = Math.max(1, Math.ceil(Math.abs(dTheta) / (Math.PI / 2)));
  const step = dTheta / n;
  const k = (4 / 3) * Math.tan(step / 4);
  const ptAt = (theta: number): Pt => {
    const ex = rx * Math.cos(theta);
    const ey = ry * Math.sin(theta);
    return { x: cosPhi * ex - sinPhi * ey + cx, y: sinPhi * ex + cosPhi * ey + cy };
  };
  const derivAt = (theta: number): Pt => {
    const ex = -rx * Math.sin(theta);
    const ey = ry * Math.cos(theta);
    return { x: cosPhi * ex - sinPhi * ey, y: sinPhi * ex + cosPhi * ey };
  };
  for (let i = 0; i < n; i++) {
    const t1 = theta1 + step * i;
    const t2 = t1 + step;
    const p1 = ptAt(t1);
    const p2 = ptAt(t2);
    const d1 = derivAt(t1);
    const d2 = derivAt(t2);
    segs.push({
      t: "C",
      x1: p1.x + k * d1.x,
      y1: p1.y + k * d1.y,
      x2: p2.x - k * d2.x,
      y2: p2.y - k * d2.y,
      x: p2.x,
      y: p2.y,
    });
  }
  return segs;
}

/** SVG path 文字列をセグメント列へ（M/L/H/V/C/S/Q/T/A/Z・相対座標対応） */
function parseSvgPath(d: string): Seg[] {
  const tokens = d.match(/[MLHVCSQTAZmlhvcsqtaz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || [];
  const segs: Seg[] = [];
  let i = 0;
  let cmd = "";
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let pcx = 0;
  let pcy = 0;
  let prevCmd = "";
  const isCmd = (t: string) => /^[MLHVCSQTAZmlhvcsqtaz]$/.test(t);
  const numAt = (idx: number): number => Number(tokens[idx]);
  while (i < tokens.length) {
    if (isCmd(tokens[i])) {
      cmd = tokens[i];
      i++;
      if (cmd === "Z" || cmd === "z") {
        segs.push({ t: "Z" });
        cx = sx;
        cy = sy;
        prevCmd = cmd;
        cmd = "";
        continue;
      }
    }
    if (!cmd) break;
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    const ox = rel ? cx : 0;
    const oy = rel ? cy : 0;
    switch (C) {
      case "M": {
        const x = numAt(i) + ox;
        const y = numAt(i + 1) + oy;
        i += 2;
        segs.push({ t: "M", x, y });
        cx = sx = x;
        cy = sy = y;
        cmd = rel ? "l" : "L";
        break;
      }
      case "L": {
        const x = numAt(i) + ox;
        const y = numAt(i + 1) + oy;
        i += 2;
        segs.push({ t: "L", x, y });
        cx = x;
        cy = y;
        break;
      }
      case "H": {
        const x = numAt(i) + ox;
        i += 1;
        segs.push({ t: "L", x, y: cy });
        cx = x;
        break;
      }
      case "V": {
        const y = numAt(i) + oy;
        i += 1;
        segs.push({ t: "L", x: cx, y });
        cy = y;
        break;
      }
      case "C": {
        const x1 = numAt(i) + ox;
        const y1 = numAt(i + 1) + oy;
        const x2 = numAt(i + 2) + ox;
        const y2 = numAt(i + 3) + oy;
        const x = numAt(i + 4) + ox;
        const y = numAt(i + 5) + oy;
        i += 6;
        segs.push({ t: "C", x1, y1, x2, y2, x, y });
        pcx = x2;
        pcy = y2;
        cx = x;
        cy = y;
        break;
      }
      case "S": {
        const x2 = numAt(i) + ox;
        const y2 = numAt(i + 1) + oy;
        const x = numAt(i + 2) + ox;
        const y = numAt(i + 3) + oy;
        i += 4;
        const x1 = prevCmd === "C" || prevCmd === "S" || prevCmd === "c" || prevCmd === "s" ? 2 * cx - pcx : cx;
        const y1 = prevCmd === "C" || prevCmd === "S" || prevCmd === "c" || prevCmd === "s" ? 2 * cy - pcy : cy;
        segs.push({ t: "C", x1, y1, x2, y2, x, y });
        pcx = x2;
        pcy = y2;
        cx = x;
        cy = y;
        break;
      }
      case "Q": {
        const x1 = numAt(i) + ox;
        const y1 = numAt(i + 1) + oy;
        const x = numAt(i + 2) + ox;
        const y = numAt(i + 3) + oy;
        i += 4;
        segs.push({ t: "Q", x1, y1, x, y });
        pcx = x1;
        pcy = y1;
        cx = x;
        cy = y;
        break;
      }
      case "T": {
        const x = numAt(i) + ox;
        const y = numAt(i + 1) + oy;
        i += 2;
        const x1 = prevCmd === "Q" || prevCmd === "T" || prevCmd === "q" || prevCmd === "t" ? 2 * cx - pcx : cx;
        const y1 = prevCmd === "Q" || prevCmd === "T" || prevCmd === "q" || prevCmd === "t" ? 2 * cy - pcy : cy;
        segs.push({ t: "Q", x1, y1, x, y });
        pcx = x1;
        pcy = y1;
        cx = x;
        cy = y;
        break;
      }
      case "A": {
        const rx = numAt(i);
        const ry = numAt(i + 1);
        const rot = numAt(i + 2);
        const laf = numAt(i + 3) !== 0;
        const swf = numAt(i + 4) !== 0;
        const x = numAt(i + 5) + ox;
        const y = numAt(i + 6) + oy;
        i += 7;
        segs.push(...arcToCubics(cx, cy, rx, ry, rot, laf, swf, x, y));
        cx = x;
        cy = y;
        break;
      }
      default:
        i++;
        break;
    }
    prevCmd = cmd;
  }
  return segs;
}

function segsToPath(segs: Seg[]): string {
  const f = (v: number) => Math.round(v * 100) / 100;
  let d = "";
  for (const s of segs) {
    if (s.t === "M") d += `M ${f(s.x)} ${f(s.y)} `;
    else if (s.t === "L") d += `L ${f(s.x)} ${f(s.y)} `;
    else if (s.t === "C") d += `C ${f(s.x1)} ${f(s.y1)} ${f(s.x2)} ${f(s.y2)} ${f(s.x)} ${f(s.y)} `;
    else if (s.t === "Q") d += `Q ${f(s.x1)} ${f(s.y1)} ${f(s.x)} ${f(s.y)} `;
    else d += "Z ";
  }
  return d.trim();
}

function transformSegs(segs: Seg[], m: Mat): Seg[] {
  return segs.map((s) => {
    if (s.t === "Z") return s;
    if (s.t === "M" || s.t === "L") {
      const p = matPt(m, s.x, s.y);
      return { t: s.t, x: p.x, y: p.y };
    }
    if (s.t === "Q") {
      const p1 = matPt(m, s.x1, s.y1);
      const p = matPt(m, s.x, s.y);
      return { t: "Q", x1: p1.x, y1: p1.y, x: p.x, y: p.y };
    }
    const p1 = matPt(m, s.x1, s.y1);
    const p2 = matPt(m, s.x2, s.y2);
    const p = matPt(m, s.x, s.y);
    return { t: "C", x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, x: p.x, y: p.y };
  });
}

function rectSegs(x: number, y: number, w: number, h: number, rx = 0): Seg[] {
  const x0 = Math.min(x, x + w);
  const y0 = Math.min(y, y + h);
  const x1 = Math.max(x, x + w);
  const y1 = Math.max(y, y + h);
  const r = Math.min(rx, (x1 - x0) / 2, (y1 - y0) / 2);
  if (r <= 0) {
    return [
      { t: "M", x: x0, y: y0 },
      { t: "L", x: x1, y: y0 },
      { t: "L", x: x1, y: y1 },
      { t: "L", x: x0, y: y1 },
      { t: "Z" },
    ];
  }
  const k = 0.5523 * r;
  return [
    { t: "M", x: x0 + r, y: y0 },
    { t: "L", x: x1 - r, y: y0 },
    { t: "C", x1: x1 - r + k, y1: y0, x2: x1, y2: y0 + r - k, x: x1, y: y0 + r },
    { t: "L", x: x1, y: y1 - r },
    { t: "C", x1, y1: y1 - r + k, x2: x1 - r + k, y2: y1, x: x1 - r, y: y1 },
    { t: "L", x: x0 + r, y: y1 },
    { t: "C", x1: x0 + r - k, y1, x2: x0, y2: y1 - r + k, x: x0, y: y1 - r },
    { t: "L", x: x0, y: y0 + r },
    { t: "C", x1: x0, y1: y0 + r - k, x2: x0 + r - k, y2: y0, x: x0 + r, y: y0 },
    { t: "Z" },
  ];
}

function ellipseSegs(cx: number, cy: number, rx: number, ry: number): Seg[] {
  const k = 0.5523;
  return [
    { t: "M", x: cx - rx, y: cy },
    { t: "C", x1: cx - rx, y1: cy - k * ry, x2: cx - k * rx, y2: cy - ry, x: cx, y: cy - ry },
    { t: "C", x1: cx + k * rx, y1: cy - ry, x2: cx + rx, y2: cy - k * ry, x: cx + rx, y: cy },
    { t: "C", x1: cx + rx, y1: cy + k * ry, x2: cx + k * rx, y2: cy + ry, x: cx, y: cy + ry },
    { t: "C", x1: cx - k * rx, y1: cy + ry, x2: cx - rx, y2: cy + k * ry, x: cx - rx, y: cy },
    { t: "Z" },
  ];
}

function polySegs(pts: Pt[], close: boolean): Seg[] {
  if (!pts.length) return [];
  const segs: Seg[] = [{ t: "M", x: pts[0].x, y: pts[0].y }];
  for (let i = 1; i < pts.length; i++) segs.push({ t: "L", x: pts[i].x, y: pts[i].y });
  if (close) segs.push({ t: "Z" });
  return segs;
}

// ---------- 描画コンテキスト ----------
interface DrawCtx {
  page: PDFPage;
  font: PDFFont;
  charset: Set<number>;
  tx: Tx;
}

function sanitize(ctx: DrawCtx, text: string): string {
  let out = "";
  for (const ch of String(text ?? "")) {
    const cp = ch.codePointAt(0) || 0;
    out += ctx.charset.has(cp) ? ch : "□";
  }
  return out;
}

function textWidthWorld(ctx: DrawCtx, text: string, fs: number): number {
  try {
    return ctx.font.widthOfTextAtSize(sanitize(ctx, text), fs);
  } catch {
    return approxTextWidth(text, fs);
  }
}

interface PathStyle {
  fill?: RGB;
  fillOpacity?: number;
  stroke?: RGB;
  strokeWidth?: number; // 作業座標単位
  strokeOpacity?: number;
  dash?: number[]; // 作業座標単位
  roundCap?: boolean;
}

function drawSegs(ctx: DrawCtx, segs: Seg[], style: PathStyle): void {
  if (!segs.length) return;
  const d = segsToPath(segs);
  if (!d) return;
  ctx.page.drawSvgPath(d, {
    x: ctx.tx.ox,
    y: ctx.tx.topY,
    scale: ctx.tx.scale,
    color: style.fill,
    opacity: style.fill ? style.fillOpacity ?? 1 : undefined,
    borderColor: style.stroke,
    borderWidth: style.stroke ? style.strokeWidth ?? 1 : undefined,
    borderOpacity: style.stroke ? style.strokeOpacity ?? 1 : undefined,
    borderDashArray: style.dash,
    borderLineCap: style.roundCap ? LineCapStyle.Round : LineCapStyle.Butt,
  });
}

function drawLineSeg(ctx: DrawCtx, a: Pt, b: Pt, style: PathStyle): void {
  drawSegs(ctx, [{ t: "M", x: a.x, y: a.y }, { t: "L", x: b.x, y: b.y }], style);
}

/** テキスト描画（origin は作業座標のベースライン始点、deg は時計回り回転・回転中心は別途適用済み前提） */
function drawTextAt(
  ctx: DrawCtx,
  text: string,
  origin: Pt,
  fs: number,
  opts: { color: RGB; bold?: boolean; opacity?: number; rotateDeg?: number }
): void {
  const clean = sanitize(ctx, text);
  if (!clean) return;
  const p = txPoint(ctx.tx, origin);
  const size = fs * ctx.tx.scale;
  const rot = opts.rotateDeg || 0;
  const draw = (dx: number, dy: number) =>
    ctx.page.drawText(clean, {
      x: p.x + dx,
      y: p.y + dy,
      size,
      font: ctx.font,
      color: opts.color,
      opacity: opts.opacity ?? 1,
      rotate: degrees(-rot),
    });
  draw(0, 0);
  if (opts.bold) {
    // 疑似ボールド（進行方向へ僅かにずらして重ね描き）
    const rad = (-rot * Math.PI) / 180;
    draw(Math.cos(rad) * 0.4, Math.sin(rad) * 0.4);
  }
}

/** 中心揃えテキスト（作業座標の中心x・ベースラインy） */
function drawTextCentered(
  ctx: DrawCtx,
  text: string,
  cx: number,
  baselineY: number,
  fs: number,
  opts: { color: RGB; bold?: boolean; opacity?: number; rotateDeg?: number; rotateCenter?: Pt }
): void {
  const w = textWidthWorld(ctx, text, fs);
  let origin: Pt = { x: cx - w / 2, y: baselineY };
  if (opts.rotateDeg && opts.rotateCenter) origin = rotatePoint(origin, opts.rotateCenter, opts.rotateDeg);
  drawTextAt(ctx, text, origin, fs, opts);
}

function dashForEl(el: DrawEl): number[] | undefined {
  const sw = el.strokeWidth || 3.5;
  if (el.pcLineStyle === "dashdot") return [sw * 5.5, sw * 1.6, sw * 0.8, sw * 1.6];
  if (el.pcLineStyle === "dashdot2") return [sw * 5.5, sw * 1.4, sw * 0.8, sw * 1.4, sw * 0.8, sw * 1.4];
  if (el.lineStyle === "dashed") return [sw * 3.5, sw * 2.2];
  if (el.lineStyle === "dotted") return [sw * 0.9, sw * 2.5];
  return undefined;
}

/** 矢印マーカー描画（tip は作業座標、angle は矢が向く方向・作業座標系） */
function drawMarker(ctx: DrawCtx, type: string, tip: Pt, angle: number, color: RGB, sw: number, opacity = 1): void {
  const s = Math.max(11, sw * 3.1);
  const dir = { x: Math.cos(angle), y: Math.sin(angle) };
  const perp = { x: -dir.y, y: dir.x };
  const at = (along: number, side: number): Pt => ({
    x: tip.x + dir.x * along + perp.x * side,
    y: tip.y + dir.y * along + perp.y * side,
  });
  const tri: Seg[] = [
    { t: "M", x: tip.x, y: tip.y },
    { t: "L", x: at(-s, -s * 0.46).x, y: at(-s, -s * 0.46).y },
    { t: "L", x: at(-s, s * 0.46).x, y: at(-s, s * 0.46).y },
    { t: "Z" },
  ];
  switch (type) {
    case "none":
      return;
    case "open":
      drawSegs(ctx, tri, { fill: rgb(1, 1, 1), fillOpacity: opacity, stroke: color, strokeWidth: Math.max(1.5, sw * 0.7), strokeOpacity: opacity });
      return;
    case "sharp": {
      const a = at(-s * 0.9, -s * 0.48);
      const b = at(-s * 0.9, s * 0.48);
      drawSegs(ctx, [{ t: "M", x: a.x, y: a.y }, { t: "L", x: tip.x, y: tip.y }, { t: "L", x: b.x, y: b.y }], {
        stroke: color,
        strokeWidth: Math.max(1.8, sw * 0.8),
        strokeOpacity: opacity,
      });
      return;
    }
    case "circle":
    case "dot_filled": {
      const p = txPoint(ctx.tx, tip);
      ctx.page.drawCircle({ x: p.x, y: p.y, size: s * 0.36 * ctx.tx.scale, color, opacity });
      return;
    }
    case "open_circle":
    case "circle_open": {
      const p = txPoint(ctx.tx, tip);
      ctx.page.drawCircle({
        x: p.x,
        y: p.y,
        size: s * 0.36 * ctx.tx.scale,
        color: rgb(1, 1, 1),
        opacity,
        borderColor: color,
        borderWidth: Math.max(1.5, sw * 0.7) * ctx.tx.scale,
        borderOpacity: opacity,
      });
      return;
    }
    case "square":
    case "square_filled": {
      const r = s * 0.36;
      const pts = [at(-r, -r), at(r, -r), at(r, r), at(-r, r)];
      drawSegs(ctx, polySegs(pts, true), { fill: color, fillOpacity: opacity });
      return;
    }
    case "open_square":
    case "square_open": {
      const r = s * 0.36;
      const pts = [at(-r, -r), at(r, -r), at(r, r), at(-r, r)];
      drawSegs(ctx, polySegs(pts, true), { fill: rgb(1, 1, 1), fillOpacity: opacity, stroke: color, strokeWidth: Math.max(1.5, sw * 0.7), strokeOpacity: opacity });
      return;
    }
    case "diamond":
    case "diamond_filled": {
      const r = s * 0.45;
      const pts = [at(r, 0), at(0, -r), at(-r, 0), at(0, r)];
      drawSegs(ctx, polySegs(pts, true), { fill: color, fillOpacity: opacity });
      return;
    }
    case "open_diamond":
    case "diamond_open": {
      const r = s * 0.45;
      const pts = [at(r, 0), at(0, -r), at(-r, 0), at(0, r)];
      drawSegs(ctx, polySegs(pts, true), { fill: rgb(1, 1, 1), fillOpacity: opacity, stroke: color, strokeWidth: Math.max(1.5, sw * 0.7), strokeOpacity: opacity });
      return;
    }
    case "arch_tick":
    case "tick_45": {
      const a = at(-s * 0.4, s * 0.4);
      const b = at(s * 0.4, -s * 0.4);
      drawLineSeg(ctx, a, b, { stroke: color, strokeWidth: Math.max(1.8, sw * 0.8), strokeOpacity: opacity });
      return;
    }
    case "arch_tick_rev":
    case "tick_135": {
      const a = at(-s * 0.4, -s * 0.4);
      const b = at(s * 0.4, s * 0.4);
      drawLineSeg(ctx, a, b, { stroke: color, strokeWidth: Math.max(1.8, sw * 0.8), strokeOpacity: opacity });
      return;
    }
    case "bar":
    case "wall_stop": {
      const a = at(0, -s * 0.55);
      const b = at(0, s * 0.55);
      drawLineSeg(ctx, a, b, { stroke: color, strokeWidth: Math.max(1.8, sw * 0.8), strokeOpacity: opacity });
      return;
    }
    case "cross_x": {
      const r = s * 0.36;
      drawLineSeg(ctx, at(-r, -r), at(r, r), { stroke: color, strokeWidth: Math.max(1.8, sw * 0.8), strokeOpacity: opacity });
      drawLineSeg(ctx, at(r, -r), at(-r, r), { stroke: color, strokeWidth: Math.max(1.8, sw * 0.8), strokeOpacity: opacity });
      return;
    }
    case "double_arrow":
    case "double": {
      drawSegs(ctx, tri, { fill: color, fillOpacity: opacity });
      const tip2 = at(-s * 0.7, 0);
      const tri2: Seg[] = [
        { t: "M", x: tip2.x, y: tip2.y },
        { t: "L", x: at(-s * 1.55, -s * 0.4).x, y: at(-s * 1.55, -s * 0.4).y },
        { t: "L", x: at(-s * 1.55, s * 0.4).x, y: at(-s * 1.55, s * 0.4).y },
        { t: "Z" },
      ];
      drawSegs(ctx, tri2, { fill: color, fillOpacity: opacity });
      return;
    }
    default:
      // filled / stealth / harpoon / bullseye / pierce_ext 等は黒三角で近似
      drawSegs(ctx, tri, { fill: color, fillOpacity: opacity });
      return;
  }
}

function markerTypeOf(on: boolean | undefined, pcVal?: string): string {
  if (pcVal && pcVal !== "none") return pcVal;
  return on ? "filled" : "none";
}

// ---------- 要素描画 ----------
function elCenter(el: DrawEl): Pt {
  const b = elementBounds({ ...el, rotation: undefined });
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

function rotMat(el: DrawEl): Mat {
  if (!el.rotation) return MAT_I;
  const c = elCenter(el);
  return matRotate(el.rotation, c.x, c.y);
}

function rotPt(el: DrawEl, p: Pt): Pt {
  if (!el.rotation) return p;
  return rotatePoint(p, elCenter(el), el.rotation);
}

function clipSegToRect(a: Pt, b: Pt, r: { x: number; y: number; w: number; h: number }): [Pt, Pt] | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;
  const clip = (pk: number, qk: number): boolean => {
    if (Math.abs(pk) < 1e-9) return qk >= 0;
    const t = qk / pk;
    if (pk < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
    return true;
  };
  if (!clip(-dx, a.x - r.x)) return null;
  if (!clip(dx, r.x + r.w - a.x)) return null;
  if (!clip(-dy, a.y - r.y)) return null;
  if (!clip(dy, r.y + r.h - a.y)) return null;
  if (t1 < t0) return null;
  return [
    { x: a.x + dx * t0, y: a.y + dy * t0 },
    { x: a.x + dx * t1, y: a.y + dy * t1 },
  ];
}

function drawElement(ctx: DrawCtx, el: DrawEl): void {
  const color = hexRgb(el.color);
  const sw = el.strokeWidth || 3.5;
  const alpha = (el.opacity ?? 100) / 100;
  const fillAlpha = (el.fillOpacity / 100) * alpha;
  const dash = dashForEl(el);
  const m = rotMat(el);
  const strokeStyle: PathStyle = { stroke: color, strokeWidth: sw, strokeOpacity: alpha, dash, roundCap: el.lineStyle === "dotted" };
  const fillStyle: PathStyle = el.fillColor
    ? { ...strokeStyle, fill: hexRgb(el.fillColor), fillOpacity: fillAlpha }
    : strokeStyle;
  const x = Math.min(el.x, el.x + el.w);
  const y = Math.min(el.y, el.y + el.h);
  const w = Math.abs(el.w);
  const h = Math.abs(el.h);
  switch (el.kind) {
    case "rect":
      drawSegs(ctx, transformSegs(rectSegs(x, y, w, h), m), fillStyle);
      return;
    case "circle":
      drawSegs(ctx, transformSegs(ellipseSegs(x + w / 2, y + h / 2, w / 2, h / 2), m), fillStyle);
      return;
    case "polygon": {
      const pts = el.points && el.points.length >= 2 ? el.points : [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ];
      drawSegs(ctx, transformSegs(polySegs(pts, true), m), fillStyle);
      return;
    }
    case "line":
    case "arrow": {
      const p1 = rotPt(el, { x: el.x1 ?? el.x, y: el.y1 ?? el.y });
      const p2 = rotPt(el, { x: el.x2 ?? el.x + el.w, y: el.y2 ?? el.y + el.h });
      drawLineSeg(ctx, p1, p2, strokeStyle);
      const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
      drawMarker(ctx, markerTypeOf(el.arrowStart, el.pcArrowStart), p1, ang + Math.PI, color, sw, alpha);
      drawMarker(ctx, markerTypeOf(el.arrowEnd, el.pcArrowEnd), p2, ang, color, sw, alpha);
      return;
    }
    case "polyline":
    case "pen": {
      if (!el.points || el.points.length < 2) {
        if (el.points?.length === 1) {
          const p = txPoint(ctx.tx, rotPt(el, el.points[0]));
          ctx.page.drawCircle({ x: p.x, y: p.y, size: (sw / 2) * ctx.tx.scale, color, opacity: alpha });
        }
        return;
      }
      const pts = el.points.map((p) => rotPt(el, p));
      drawSegs(ctx, polySegs(pts, false), { ...strokeStyle, roundCap: true });
      if (el.kind === "polyline") {
        const a0 = Math.atan2(pts[0].y - pts[1].y, pts[0].x - pts[1].x);
        const a1 = Math.atan2(pts[pts.length - 1].y - pts[pts.length - 2].y, pts[pts.length - 1].x - pts[pts.length - 2].x);
        drawMarker(ctx, markerTypeOf(el.arrowStart, el.pcArrowStart), pts[0], a0, color, sw, alpha);
        drawMarker(ctx, markerTypeOf(el.arrowEnd, el.pcArrowEnd), pts[pts.length - 1], a1, color, sw, alpha);
      }
      return;
    }
    case "text": {
      const fs = el.fontSize ?? 20;
      const boxStyle = el.textBoxStyle || "none";
      const isBadge = boxStyle === "badge" || boxStyle === "stop_band";
      if (boxStyle !== "none") {
        drawSegs(ctx, transformSegs(rectSegs(x, y, w, h), m), {
          fill: isBadge ? color : rgb(1, 1, 1),
          fillOpacity: alpha,
          stroke: color,
          strokeWidth: 2,
          strokeOpacity: alpha,
          dash: boxStyle === "dashed" ? [8, 5] : boxStyle === "dotted" ? [2, 4] : undefined,
        });
      }
      const lines = wrapText(el.text || "", Math.max(20, w - 8), fs);
      const align = el.textAlign ?? "tl";
      const anchor = textAnchor(align, { x, y, w, h });
      const blockH = (lines.length - 1) * fs * 1.25;
      const base1 = align[0] === "t" ? y + fs * 0.9 : align[0] === "b" ? y + h - blockH - fs * 0.25 : y + h / 2 - blockH / 2 + fs * 0.35;
      const tColor = isBadge ? rgb(1, 1, 1) : color;
      lines.forEach((ln, i) => {
        if (!ln) return;
        const lw = textWidthWorld(ctx, ln, fs);
        const ox = anchor.anchor === "start" ? anchor.x : anchor.anchor === "middle" ? anchor.x - lw / 2 : anchor.x - lw;
        const origin = rotPt(el, { x: ox, y: base1 + i * fs * 1.25 });
        drawTextAt(ctx, ln, origin, fs, { color: tColor, bold: el.fontBold, opacity: alpha, rotateDeg: el.rotation || 0 });
        if (el.fontUnderline) {
          const u1 = rotPt(el, { x: ox, y: base1 + i * fs * 1.25 + 3 });
          const u2 = rotPt(el, { x: ox + lw, y: base1 + i * fs * 1.25 + 3 });
          drawLineSeg(ctx, u1, u2, { stroke: tColor, strokeWidth: Math.max(1, fs * 0.06), strokeOpacity: alpha });
        }
      });
      return;
    }
    case "table": {
      const rows = Math.max(1, el.rows || el.cells?.length || 3);
      const cols = Math.max(1, el.cols || el.cells?.[0]?.length || 3);
      const colSpans = ratioSpans(w, cols, el.colWidths);
      const rowSpans = ratioSpans(h, rows, el.rowHeights);
      const border = hexRgb(el.tableBorderColor || el.color);
      const fs = el.fontSize ?? 14;
      const dashOf = (style?: string, wd = 1.4) => style === "dashed" ? [wd * 3.4, wd * 2.2] : style === "dotted" ? [0.1, wd * 2.4] : undefined;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (isMergeCovered(el.merges, r, c)) continue;
          const mm = mergeAt(el.merges, r, c);
          const cx0 = x + colSpans[c].start;
          const cy0 = y + rowSpans[r].start;
          const cw = colSpans.slice(c, c + (mm?.cs || 1)).reduce((a, sp) => a + sp.size, 0);
          const ch = rowSpans.slice(r, r + (mm?.rs || 1)).reduce((a, sp) => a + sp.size, 0);
          const st = el.cellStyles?.[`${r}_${c}`] || {};
          const ct = el.cellTypes?.[`${r}_${c}`];
          const bg = st.bg || (r === 0 && el.headerBgColor ? el.headerBgColor : c === 0 && el.headerColBgColor ? el.headerColBgColor : el.tableBgColor || "#ffffff");
          drawSegs(ctx, transformSegs(rectSegs(cx0, cy0, cw, ch), m), { fill: hexRgb(bg), fillOpacity: alpha });
          if (st.diagonal) drawLineSeg(ctx, rotPt(el, { x: cx0, y: cy0 + ch }), rotPt(el, { x: cx0 + cw, y: cy0 }), { stroke: border, strokeWidth: 1.4, strokeOpacity: alpha });
          if (ct?.kind === "check") {
            const box = Math.min(18, ch - 8);
            const bx = cx0 + 5, by = cy0 + ch / 2 - box / 2;
            drawSegs(ctx, transformSegs(rectSegs(bx, by, box, box), m), { fill: ct.state === 1 ? hexRgb("#059669") : rgb(1, 1, 1), fillOpacity: alpha, stroke: hexRgb(ct.state === 2 ? "#94a3b8" : "#0f172a"), strokeWidth: 1.6, strokeOpacity: alpha });
            if (ct.state === 1) {
              drawLineSeg(ctx, rotPt(el, { x: bx + 3, y: cy0 + ch / 2 }), rotPt(el, { x: bx + 3 + box * 0.28, y: cy0 + ch / 2 + box * 0.3 }), { stroke: rgb(1, 1, 1), strokeWidth: 2.4, strokeOpacity: alpha });
              drawLineSeg(ctx, rotPt(el, { x: bx + 3 + box * 0.28, y: cy0 + ch / 2 + box * 0.3 }), rotPt(el, { x: bx + 3 + box * 0.73, y: cy0 + ch / 2 - box * 0.25 }), { stroke: rgb(1, 1, 1), strokeWidth: 2.4, strokeOpacity: alpha });
            }
            if (ct.state === 2) drawLineSeg(ctx, rotPt(el, { x: bx + 3, y: cy0 + ch / 2 }), rotPt(el, { x: bx + box - 3, y: cy0 + ch / 2 }), { stroke: hexRgb("#94a3b8"), strokeWidth: 2.4, strokeOpacity: alpha });
          }
          const val = evaluateTableCell(el, r, c);
          if (val) {
            let cfs = st.fontSize || fs;
            const avail = cw - (ct?.kind === "check" ? 34 : 8);
            const tw = textWidthWorld(ctx, val, cfs);
            if (tw > avail && tw > 0) cfs = Math.max(6, (cfs * avail) / tw);
            const align = st.align || "mc";
            const tw2 = textWidthWorld(ctx, val, cfs);
            const tx = align[1] === "l" ? cx0 + 5 + (ct?.kind === "check" ? 24 : 0) + tw2 / 2 : align[1] === "r" ? cx0 + cw - 5 - tw2 / 2 : cx0 + cw / 2 + (ct?.kind === "check" ? 12 : 0);
            const ty = align[0] === "t" ? cy0 + 4 + cfs * 0.9 : align[0] === "b" ? cy0 + ch - 4 - cfs * 0.25 : cy0 + ch / 2 + cfs * 0.35;
            drawTextCentered(ctx, val, tx, ty, cfs, {
              color: hexRgb(st.text || el.tableTextColor || "#0f172a"),
              bold: st.bold ?? r === 0,
              opacity: alpha,
              rotateDeg: el.rotation || 0,
              rotateCenter: elCenter(el),
            });
          }
        }
      }
      const segPdf = (x1: number, y1: number, x2: number, y2: number, b: { width: number; style: string; color?: string }) => {
        const wd = b.width;
        if (!wd) return;
        const col = hexRgb(b.color || el.tableBorderColor || el.color);
        if (b.style === "double") {
          const dx = x1 === x2 ? 1.6 : 0, dy = y1 === y2 ? 1.6 : 0;
          const dw = Math.max(0.75, wd / 2);
          drawLineSeg(ctx, rotPt(el, { x: x1 - dx, y: y1 - dy }), rotPt(el, { x: x2 - dx, y: y2 - dy }), { stroke: col, strokeWidth: dw, strokeOpacity: alpha });
          drawLineSeg(ctx, rotPt(el, { x: x1 + dx, y: y1 + dy }), rotPt(el, { x: x2 + dx, y: y2 + dy }), { stroke: col, strokeWidth: dw, strokeOpacity: alpha });
          return;
        }
        drawLineSeg(ctx, rotPt(el, { x: x1, y: y1 }), rotPt(el, { x: x2, y: y2 }), { stroke: col, strokeWidth: wd, strokeOpacity: alpha, dash: dashOf(b.style, wd) });
      };
      // 外枠未指定時の太さは従来どおり2
      for (const sg of tableBorderSegments(el, 2)) {
        if (sg.orient === "v") {
          const xx = x + (sg.boundary === 0 ? 0 : sg.boundary === cols ? w : colSpans[sg.boundary].start);
          segPdf(xx, y + rowSpans[sg.index].start, xx, y + rowSpans[sg.index].start + rowSpans[sg.index].size, sg.style);
        } else {
          const yy = y + (sg.boundary === 0 ? 0 : sg.boundary === rows ? h : rowSpans[sg.boundary].start);
          segPdf(x + colSpans[sg.index].start, yy, x + colSpans[sg.index].start + colSpans[sg.index].size, yy, sg.style);
        }
      }
      return;
    }
    case "dimension": {
      const { p1: rp1, p2: rp2 } = dimensionLinePoints(el);
      const p1 = rotPt(el, rp1);
      const p2 = rotPt(el, rp2);
      drawLineSeg(ctx, p1, p2, strokeStyle);
      const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
      const guideStyle = el.dimGuideStyle || "short";
      const gLen = guideStyle === "none" ? 0 : guideStyle === "long" ? 28 : 14;
      if (gLen > 0) {
        const nx = -Math.sin(ang) * gLen;
        const ny = Math.cos(ang) * gLen;
        const gDash = guideStyle === "dashed" ? [4, 4] : guideStyle === "center" ? [8, 3, 2, 3] : undefined;
        const gs: PathStyle = { stroke: color, strokeWidth: Math.max(1.5, sw * 0.7), strokeOpacity: alpha, dash: gDash };
        drawLineSeg(ctx, { x: p1.x - nx, y: p1.y - ny }, { x: p1.x + nx, y: p1.y + ny }, gs);
        drawLineSeg(ctx, { x: p2.x - nx, y: p2.y - ny }, { x: p2.x + nx, y: p2.y + ny }, gs);
      }
      const ext = el.dimExtStyle || "arrow_in";
      const isOut = ext.endsWith("_out");
      const baseHead = ext.replace(/_(in|out)$/, "").replace(/^arrow$/, "filled");
      drawMarker(ctx, baseHead, p1, isOut ? ang : ang + Math.PI, color, sw, alpha);
      drawMarker(ctx, baseHead, p2, isOut ? ang + Math.PI : ang, color, sw, alpha);
      const dimTxt = dimensionText(el);
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const tw = textWidthWorld(ctx, dimTxt, 16);
      const bgSegs = rectSegs(mx - tw / 2 - 4, my - 11, tw + 8, 22);
      // 背景は回転済み座標系で描く（p1/p2 は回転適用済み）
      drawSegs(ctx, bgSegs, { fill: rgb(1, 1, 1), fillOpacity: 0.92 * alpha });
      drawTextCentered(ctx, dimTxt, mx, my + 6, 16, { color, bold: true, opacity: alpha, rotateDeg: el.rotation || 0 });
      return;
    }
    case "leader": {
      const pts = leaderPoints(el).map((p) => rotPt(el, p));
      drawSegs(ctx, polySegs(pts, false), strokeStyle);
      const a0 = Math.atan2(pts[0].y - pts[1].y, pts[0].x - pts[1].x);
      drawMarker(ctx, markerTypeOf(el.arrowStart ?? true, el.pcArrowStart), pts[0], a0, color, sw, alpha);
      const last = pts[pts.length - 1];
      const prev = pts[pts.length - 2];
      const a1 = Math.atan2(last.y - prev.y, last.x - prev.x);
      drawMarker(ctx, markerTypeOf(el.arrowEnd, el.pcArrowEnd), last, a1, color, sw, alpha);
      const fs = el.fontSize ?? 17;
      const text = el.text || "確認箇所";
      const tw = textWidthWorld(ctx, text, fs);
      const shelfHorizontal = Math.abs(last.y - prev.y) < 1;
      if (shelfHorizontal) {
        const dir = last.x >= prev.x ? 1 : -1;
        const bgX = dir > 0 ? prev.x + 2 : last.x;
        drawSegs(ctx, rectSegs(bgX, prev.y - 22, Math.abs(last.x - prev.x) - 4, 20), { fill: rgb(1, 1, 1), fillOpacity: 0.92 * alpha });
        const ox = dir > 0 ? prev.x + 6 : prev.x - 6 - tw;
        drawTextAt(ctx, text, { x: ox, y: prev.y - 6 }, fs, { color, bold: true, opacity: alpha, rotateDeg: el.rotation || 0 });
      } else {
        drawTextAt(ctx, text, { x: last.x + 4, y: last.y - 6 }, fs, { color, bold: true, opacity: alpha, rotateDeg: el.rotation || 0 });
      }
      return;
    }
    case "hatch": {
      const rect = { x, y, w, h };
      const bgFill = el.fillColor ? hexRgb(el.fillColor) : color;
      const bgAlpha = el.fillColor ? fillAlpha : 0.08 * alpha;
      drawSegs(ctx, transformSegs(rectSegs(x, y, w, h), m), { fill: bgFill, fillOpacity: bgAlpha });
      const sp = el.hatchSpacing && el.hatchSpacing > 0 ? el.hatchSpacing : 14;
      const pat = el.hatchPattern || "diag";
      const hs: PathStyle = { stroke: color, strokeWidth: 1.6, strokeOpacity: alpha };
      const drawClipped = (a: Pt, b: Pt) => {
        const clipped = clipSegToRect(a, b, rect);
        if (clipped) drawLineSeg(ctx, rotPt(el, clipped[0]), rotPt(el, clipped[1]), hs);
      };
      if (pat === "diag" || pat === "cross") {
        for (let d = -h; d < w + h; d += sp) drawClipped({ x: x + d, y: y + h }, { x: x + d + h, y });
      }
      if (pat === "cross") {
        for (let d = -h; d < w + h; d += sp) drawClipped({ x: x + d, y }, { x: x + d + h, y: y + h });
      }
      if (pat === "horizontal") {
        for (let gy = y; gy <= y + h; gy += sp) drawClipped({ x, y: gy }, { x: x + w, y: gy });
      }
      if (pat === "vertical") {
        for (let gx = x; gx <= x + w; gx += sp) drawClipped({ x: gx, y }, { x: gx, y: y + h });
      }
      if (pat === "dots") {
        for (let gx = x + sp / 2; gx < x + w; gx += sp) {
          for (let gy = y + sp / 2; gy < y + h; gy += sp) {
            const p = txPoint(ctx.tx, rotPt(el, { x: gx, y: gy }));
            ctx.page.drawCircle({ x: p.x, y: p.y, size: 2 * ctx.tx.scale, color, opacity: alpha });
          }
        }
      }
      drawSegs(ctx, transformSegs(rectSegs(x, y, w, h), m), { stroke: color, strokeWidth: sw, strokeOpacity: alpha, dash });
      return;
    }
    case "cloud": {
      const d = el.points && el.points.length >= 3 ? null : cloudPath(x, y, w, h);
      if (d) {
        drawSegs(ctx, transformSegs(parseSvgPath(d), m), fillStyle);
      } else {
        // 自由形状の雲は点列に沿って弧を並べる
        const pts = el.points!;
        const segs: Seg[] = [{ t: "M", x: pts[0].x, y: pts[0].y }];
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          const len = Math.hypot(b.x - a.x, b.y - a.y);
          if (len < 1) continue;
          const nSeg = Math.max(1, Math.round(len / 22));
          for (let sIdx = 1; sIdx <= nSeg; sIdx++) {
            const t = sIdx / nSeg;
            const ex = a.x + (b.x - a.x) * t;
            const ey = a.y + (b.y - a.y) * t;
            const px = a.x + (b.x - a.x) * ((sIdx - 1) / nSeg);
            const py = a.y + (b.y - a.y) * ((sIdx - 1) / nSeg);
            segs.push(...arcToCubics(px, py, len / nSeg / 2, len / nSeg / 2, 0, false, true, ex, ey));
          }
        }
        segs.push({ t: "Z" });
        drawSegs(ctx, transformSegs(segs, m), fillStyle);
      }
      return;
    }
    case "sticky": {
      const preset = stickyPreset(el);
      drawSegs(ctx, transformSegs(parseSvgPath(stickyPath(x, y, w, h, el.stickyShape)), m), {
        fill: hexRgb(preset.bg),
        fillOpacity: ((el.fillOpacity ?? 100) / 100) * alpha,
        stroke: hexRgb(preset.border),
        strokeWidth: sw,
        strokeOpacity: alpha,
        dash,
      });
      const fold = stickyFoldPath(x, y, w, h, el.stickyShape);
      if (fold) {
        drawSegs(ctx, transformSegs(parseSvgPath(fold), m), {
          fill: hexRgb(preset.accent),
          fillOpacity: alpha,
          stroke: hexRgb(preset.border),
          strokeWidth: Math.max(1, sw * 0.7),
          strokeOpacity: alpha,
        });
      }
      const tapeW = Math.min(64, w * 0.34);
      drawSegs(ctx, transformSegs(rectSegs(x + w / 2 - tapeW / 2, y + 5, tapeW, 16, 3), m), {
        fill: hexRgb(preset.accent),
        fillOpacity: 0.75 * alpha,
      });
      const fs = el.fontSize ?? 18;
      const padX = el.stickyShape === "circle" || el.stickyShape === "hexagon" ? w * 0.16 : 14;
      const lines = wrapText(el.text || "", Math.max(20, w - padX * 2), fs);
      lines.forEach((ln, i) => {
        if (!ln) return;
        const origin = rotPt(el, { x: x + padX, y: y + 34 + fs * 0.9 + i * fs * 1.3 });
        drawTextAt(ctx, ln, origin, fs, { color: hexRgb(preset.text), bold: el.fontBold, opacity: alpha, rotateDeg: el.rotation || 0 });
      });
      if (el.stickyWithDate) {
        const dt = elDateText(el);
        const dfs = 13;
        const tw = textWidthWorld(ctx, dt, dfs);
        const origin = rotPt(el, { x: x + w - 10 - tw, y: y + h - 10 });
        drawTextAt(ctx, dt, origin, dfs, { color: hexRgb(preset.text), opacity: 0.75 * alpha, rotateDeg: el.rotation || 0 });
      }
      return;
    }
    case "datestamp": {
      for (const d of datestampPaths(x, y, w, h, el.stampShape)) {
        drawSegs(ctx, transformSegs(parseSvgPath(d), m), fillStyle);
      }
      const lay = datestampLayout(el, x, y, w, h);
      const cx = x + w / 2;
      const sepStyle: PathStyle = { stroke: color, strokeWidth: Math.max(1.4, sw * 0.7), strokeOpacity: alpha };
      if (lay.sepTopY !== null) drawLineSeg(ctx, rotPt(el, { x: cx - lay.sepHalfW, y: lay.sepTopY }), rotPt(el, { x: cx + lay.sepHalfW, y: lay.sepTopY }), sepStyle);
      if (lay.sepBottomY !== null) drawLineSeg(ctx, rotPt(el, { x: cx - lay.sepHalfW, y: lay.sepBottomY }), rotPt(el, { x: cx + lay.sepHalfW, y: lay.sepBottomY }), sepStyle);
      const center = elCenter(el);
      const drawLine = (t: string, ty: number, tfs: number) => {
        if (t) drawTextCentered(ctx, t, cx, ty, tfs, { color, bold: true, opacity: alpha, rotateDeg: el.rotation || 0, rotateCenter: center });
      };
      drawLine(lay.top, lay.topY, lay.topFs);
      drawLine(lay.date, lay.dateY, lay.dateFs);
      drawLine(lay.bottom, lay.bottomY, lay.bottomFs);
      return;
    }
    default:
      return;
  }
}

// ---------- ノード・コネクタ・スタンプ描画 ----------
function drawNode(ctx: DrawCtx, n: FlowNode, doc: FlowDoc): void {
  const preset = COLOR_PRESETS[n.preset] || COLOR_PRESETS.standard;
  const stroke = hexRgb(preset.stroke);
  const center = { x: n.x + n.w / 2, y: n.y + n.h / 2 };
  const m = n.rotation ? matRotate(n.rotation, center.x, center.y) : MAT_I;
  const rp = (p: Pt) => (n.rotation ? rotatePoint(p, center, n.rotation) : p);
  const d = shapePath(n);
  if (d) {
    drawSegs(ctx, transformSegs(parseSvgPath(d), m), {
      fill: hexRgb(preset.fill),
      fillOpacity: n.fillOpacity / 100,
      stroke,
      strokeWidth: 3.5,
    });
  }
  if (n.shape === "card2") {
    drawLineSeg(ctx, rp({ x: n.x, y: n.y + 32 }), rp({ x: n.x + n.w, y: n.y + 32 }), { stroke, strokeWidth: 2.5 });
    const titleLines = wrapText(n.text, n.w - 20, 16);
    titleLines.forEach((ln, i) => {
      if (!ln) return;
      drawTextCentered(ctx, ln, center.x, n.y + 22 + i * 20, 16, {
        color: hexRgb(preset.text),
        bold: true,
        rotateDeg: n.rotation || 0,
        rotateCenter: center,
      });
    });
    if (n.subText) {
      const subLines = wrapText(n.subText, n.w - 20, 15);
      const bodyCy = n.y + 32 + (n.h - 32) / 2;
      subLines.forEach((ln, i) => {
        if (!ln) return;
        drawTextCentered(ctx, ln, center.x, bodyCy + (i - (subLines.length - 1) / 2) * 19 + 5, 15, {
          color: hexRgb(preset.text),
          rotateDeg: n.rotation || 0,
          rotateCenter: center,
        });
      });
    }
  } else if (n.text) {
    const fs = n.fontSize ?? 19;
    const maxW = n.shape === "decision" ? n.w * 0.55 : n.w - 20;
    const lines = wrapText(n.text, maxW, fs);
    const align = n.textAlign ?? "mc";
    const anchor = textAnchor(align, { x: n.x, y: n.y, w: n.w, h: n.h });
    const blockH = (lines.length - 1) * fs * 1.25;
    const base1 = align[0] === "t" ? n.y + 8 + fs * 0.9 : align[0] === "b" ? n.y + n.h - 8 - blockH - fs * 0.25 : n.y + n.h / 2 - blockH / 2 + fs * 0.35;
    lines.forEach((ln, i) => {
      if (!ln) return;
      const lw = textWidthWorld(ctx, ln, fs);
      const ox = anchor.anchor === "start" ? n.x + 10 : anchor.anchor === "middle" ? center.x - lw / 2 : n.x + n.w - 10 - lw;
      const origin = rp({ x: ox, y: base1 + i * fs * 1.25 });
      drawTextAt(ctx, ln, origin, fs, { color: hexRgb(preset.text), bold: true, rotateDeg: n.rotation || 0 });
    });
  }
  if (n.okng) {
    const c = rp({ x: n.x + n.w - 2, y: n.y + 2 });
    const p = txPoint(ctx.tx, c);
    ctx.page.drawCircle({
      x: p.x,
      y: p.y,
      size: 17 * ctx.tx.scale,
      color: hexRgb(n.okng === "ok" ? "#059669" : "#dc2626"),
      borderColor: rgb(1, 1, 1),
      borderWidth: 2.5 * ctx.tx.scale,
    });
    drawTextCentered(ctx, n.okng === "ok" ? "○" : "×", c.x, c.y + 7, 19, { color: rgb(1, 1, 1), bold: true });
  }
  const linked = taskForNode(doc.tasks || [], n.id);
  if (linked && linked.start && linked.end) {
    const delayed = isDelayed(linked, todayStr());
    const pill = rectSegs(center.x - 86, n.y + n.h + 6, 172, 26, 13);
    drawSegs(ctx, transformSegs(pill, m), {
      fill: hexRgb(delayed ? "#fee2e2" : "#ffffff"),
      stroke: hexRgb(delayed ? "#dc2626" : "#94a3b8"),
      strokeWidth: 1.5,
    });
    const txt = `${shortDate(linked.start)}〜${shortDate(linked.end)} ${linked.progress}%`;
    drawTextCentered(ctx, txt, center.x, n.y + n.h + 24, 14, {
      color: hexRgb(delayed ? "#dc2626" : "#334155"),
      bold: true,
      rotateDeg: n.rotation || 0,
      rotateCenter: center,
    });
  }
}

function drawEdge(ctx: DrawCtx, a: FlowNode, b: FlowNode, style: FlowDoc["edges"][number]["style"], label: string, sides?: { fromSide?: FlowDoc["edges"][number]["fromSide"]; toSide?: FlowDoc["edges"][number]["toSide"] }): void {
  const { pts, label: labelPt } = routeEdge(a, b, style, sides);
  const d = style === "curve" ? curvePath(pts) : roundedPath(pts);
  const color = hexRgb("#0f172a");
  drawSegs(ctx, parseSvgPath(d), { stroke: color, strokeWidth: 3, roundCap: true });
  if (pts.length >= 2) {
    const p1 = pts[pts.length - 2];
    const p2 = pts[pts.length - 1];
    drawMarker(ctx, "filled", p2, Math.atan2(p2.y - p1.y, p2.x - p1.x), color, 3);
  }
  if (label) {
    const tw = textWidthWorld(ctx, label, 16);
    const pw = Math.max(60, tw + 24);
    drawSegs(ctx, rectSegs(labelPt.x - pw / 2, labelPt.y - 14, pw, 26, 13), {
      fill: rgb(1, 1, 1),
      stroke: color,
      strokeWidth: 2,
    });
    drawTextCentered(ctx, label, labelPt.x, labelPt.y + 5, 16, { color, bold: true });
  }
}

// スタンプSVGの最小パーサ
interface SvgStyle {
  fill: string | null; // null = none
  stroke: string | null;
  strokeWidth: number;
  dash?: number[];
  opacity: number;
  fillOpacity: number;
  strokeOpacity: number;
}

function parseAttrs(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([a-zA-Z][a-zA-Z0-9-]*)\s*=\s*"([^"]*)"|([a-zA-Z][a-zA-Z0-9-]*)\s*=\s*'([^']*)'/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) out[m[1] || m[3]] = m[2] ?? m[4] ?? "";
  return out;
}

function styleFromAttrs(attrs: Record<string, string>, parent: SvgStyle): SvgStyle {
  const st: SvgStyle = { ...parent };
  const apply = (k: string, v: string) => {
    if (k === "fill") st.fill = v === "none" ? null : v;
    else if (k === "stroke") st.stroke = v === "none" ? null : v;
    else if (k === "stroke-width") st.strokeWidth = Number(v) || st.strokeWidth;
    else if (k === "stroke-dasharray") st.dash = v.split(/[\s,]+/).filter(Boolean).map(Number);
    else if (k === "opacity") st.opacity = Number(v);
    else if (k === "fill-opacity") st.fillOpacity = Number(v);
    else if (k === "stroke-opacity") st.strokeOpacity = Number(v);
  };
  for (const [k, v] of Object.entries(attrs)) apply(k, v);
  if (attrs.style) {
    for (const part of attrs.style.split(";")) {
      const [k, v] = part.split(":").map((s) => s.trim());
      if (k && v) apply(k, v);
    }
  }
  return st;
}

function drawStamp(ctx: DrawCtx, s: StampEl, doc: FlowDoc): boolean {
  let { x, y, w, h } = s;
  if (s.badgeOf) {
    const host = doc.nodes.find((n) => n.id === s.badgeOf);
    if (host) {
      x = host.x + host.w - 30;
      y = host.y - 30;
      w = 60;
      h = 60;
    }
  }
  try {
    const { viewBox, inner } = stampInner(s.svg);
    const vb = viewBox.split(/[\s,]+/).map(Number);
    const [vbx, vby, vbw, vbh] = [vb[0] || 0, vb[1] || 0, vb[2] || 100, vb[3] || 100];
    const scale = Math.min(w / vbw, h / vbh);
    const ox = x + (w - vbw * scale) / 2;
    const oy = y + (h - vbh * scale) / 2;
    let base = matMul(matTranslate(ox, oy), matMul(matScale(scale, scale), matTranslate(-vbx, -vby)));
    if (s.rotation) base = matMul(matRotate(s.rotation, x + w / 2, y + h / 2), base);
    const rootStyle: SvgStyle = { fill: "#000000", stroke: null, strokeWidth: 1, opacity: 1, fillOpacity: 1, strokeOpacity: 1 };
    let drawn = 0;
    const tagRe = /<(\/?)([a-zA-Z]+)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)/g;
    const stack: { tag: string; style: SvgStyle; mat: Mat }[] = [{ tag: "svg", style: rootStyle, mat: base }];
    let pendingText: { attrs: Record<string, string>; style: SvgStyle; mat: Mat } | null = null;
    let m: RegExpExecArray | null;
    const numA = (attrs: Record<string, string>, k: string, dflt = 0): number => (attrs[k] !== undefined ? Number(attrs[k]) || 0 : dflt);
    const emit = (segs: Seg[], st: SvgStyle, mat: Mat) => {
      if (!segs.length) return;
      const style: PathStyle = {};
      if (st.fill) {
        style.fill = hexRgb(st.fill);
        style.fillOpacity = st.opacity * st.fillOpacity;
      }
      if (st.stroke) {
        style.stroke = hexRgb(st.stroke);
        style.strokeWidth = st.strokeWidth * scale;
        style.strokeOpacity = st.opacity * st.strokeOpacity;
        if (st.dash) style.dash = st.dash.map((v) => v * scale);
      }
      if (!style.fill && !style.stroke) return;
      drawSegs(ctx, transformSegs(segs, mat), style);
      drawn++;
    };
    while ((m = tagRe.exec(inner))) {
      if (m[5] !== undefined) {
        if (pendingText) {
          const text = m[5].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
          const { attrs, style: st, mat } = pendingText;
          const fs = (numA(attrs, "font-size", 16) || 16) * scale;
          const anchor = attrs["text-anchor"] || "start";
          const tw = textWidthWorld(ctx, text, fs);
          let px = numA(attrs, "x");
          const py = numA(attrs, "y");
          if (anchor === "middle") px -= tw / scale / 2;
          else if (anchor === "end") px -= tw / scale;
          const origin = matPt(mat, px, py);
          drawTextAt(ctx, text, origin, fs, {
            color: hexRgb(st.fill || "#000000"),
            bold: (attrs["font-weight"] || "") === "bold" || Number(attrs["font-weight"]) >= 600,
            opacity: st.opacity * st.fillOpacity,
            rotateDeg: s.rotation || 0,
          });
          drawn++;
          pendingText = null;
        }
        continue;
      }
      const closing = m[1] === "/";
      const tag = m[2].toLowerCase();
      const selfClose = m[4] === "/";
      if (closing) {
        for (let i = stack.length - 1; i > 0; i--) {
          if (stack[i].tag === tag) {
            stack.length = i;
            break;
          }
        }
        continue;
      }
      const attrs = parseAttrs(m[3] || "");
      const parent = stack[stack.length - 1];
      const st = styleFromAttrs(attrs, parent.style);
      const mat = attrs.transform ? matMul(parent.mat, parseTransform(attrs.transform)) : parent.mat;
      if (tag === "g" || tag === "svg") {
        if (!selfClose) stack.push({ tag, style: st, mat });
        continue;
      }
      if (tag === "defs" || tag === "title" || tag === "desc" || tag === "metadata") {
        if (!selfClose) stack.push({ tag, style: st, mat });
        continue;
      }
      if (parent.tag === "defs") continue;
      switch (tag) {
        case "line":
          emit([{ t: "M", x: numA(attrs, "x1"), y: numA(attrs, "y1") }, { t: "L", x: numA(attrs, "x2"), y: numA(attrs, "y2") }], st, mat);
          break;
        case "rect":
          emit(rectSegs(numA(attrs, "x"), numA(attrs, "y"), numA(attrs, "width"), numA(attrs, "height"), numA(attrs, "rx")), st, mat);
          break;
        case "circle":
          emit(ellipseSegs(numA(attrs, "cx"), numA(attrs, "cy"), numA(attrs, "r"), numA(attrs, "r")), st, mat);
          break;
        case "ellipse":
          emit(ellipseSegs(numA(attrs, "cx"), numA(attrs, "cy"), numA(attrs, "rx"), numA(attrs, "ry")), st, mat);
          break;
        case "polygon":
        case "polyline": {
          const nums = (attrs.points || "").split(/[\s,]+/).filter(Boolean).map(Number);
          const pts: Pt[] = [];
          for (let i = 0; i + 1 < nums.length; i += 2) pts.push({ x: nums[i], y: nums[i + 1] });
          emit(polySegs(pts, tag === "polygon"), st, mat);
          break;
        }
        case "path":
          emit(parseSvgPath(attrs.d || ""), st, mat);
          break;
        case "text":
          pendingText = { attrs, style: st, mat };
          break;
        default:
          break;
      }
    }
    return drawn > 0;
  } catch {
    return false;
  }
}

// ---------- 工程表・ネットワーク図ページ（A4横・1123×794 設計空間） ----------
function scheduleTx(page: PDFPage): Tx {
  const pw = page.getWidth();
  const ph = page.getHeight();
  const scale = Math.min((pw - 48) / 1123, (ph - 48) / 794);
  const ox = (pw - 1123 * scale) / 2;
  const topY = ph - (ph - 794 * scale) / 2;
  return { scale, ox, topY, pageH: ph };
}

function drawSchedulePage(ctx0: DrawCtx, doc: FlowDoc): void {
  const ctx: DrawCtx = { ...ctx0, tx: scheduleTx(ctx0.page) };
  const today = todayStr();
  const tasks = sortedTasks(doc.tasks || []);
  const cpm = computeCpm(doc);
  const range = scheduleRange(tasks, today);
  const days = diffDays(range.start, range.end) + 1;
  const W = 1123;
  const H = 794;
  const nameW = 190;
  const top = 92;
  const chartW = W - nameW - 36;
  const dayW = chartW / days;
  const rowH = Math.min(44, Math.max(24, (H - top - 60) / Math.max(1, tasks.length)));
  const x0 = 18 + nameW;
  const xOf = (date: string) => x0 + diffDays(range.start, date) * dayW;
  const dark = hexRgb("#0f172a");
  const gray = hexRgb("#475569");
  drawTextAt(ctx, `${doc.title} 工程表`, { x: 18, y: 36 }, 24, { color: dark, bold: true });
  drawTextAt(
    ctx,
    `${shortDate(range.start)} 〜 ${shortDate(range.end)}　作成日 ${shortDate(today)}${cpm ? `　全工期 ${cpm.projectDuration}日` : ""}`,
    { x: 18, y: 62 },
    13,
    { color: gray }
  );
  const gridBottom = top + tasks.length * rowH;
  for (let i = 0; i < days; i++) {
    const d = addDays(range.start, i);
    const x = x0 + i * dayW;
    const wd = weekday(d);
    if (wd === 0 || wd === 6) {
      drawSegs(ctx, rectSegs(x, top - 34, dayW, tasks.length * rowH + 34), { fill: hexRgb("#f1f5f9") });
    }
    drawLineSeg(ctx, { x, y: top - 34 }, { x, y: gridBottom }, { stroke: hexRgb("#e2e8f0"), strokeWidth: 1 });
    if (dayW >= 13) {
      const dd = parseDate(d)!;
      drawTextCentered(ctx, String(dd.getDate()), x + dayW / 2, top - 20, 11, { color: hexRgb(wd === 0 ? "#dc2626" : wd === 6 ? "#2563eb" : "#334155") });
      drawTextCentered(ctx, WEEKDAY_LABELS[wd], x + dayW / 2, top - 6, 10, { color: hexRgb("#64748b") });
    } else if (wd === 1) {
      const dd = parseDate(d)!;
      drawTextAt(ctx, `${dd.getMonth() + 1}/${dd.getDate()}`, { x: x + 2, y: top - 8 }, 10, { color: hexRgb("#334155") });
    }
  }
  drawLineSeg(ctx, { x: x0 + days * dayW, y: top - 34 }, { x: x0 + days * dayW, y: gridBottom }, { stroke: hexRgb("#e2e8f0"), strokeWidth: 1 });
  tasks.forEach((t, i) => {
    const y = top + i * rowH;
    const delayed = isDelayed(t, today);
    const critical = cpm?.criticalTaskIds.has(t.id);
    drawLineSeg(ctx, { x: 18, y: y + rowH }, { x: W - 18, y: y + rowH }, { stroke: hexRgb("#e2e8f0"), strokeWidth: 1 });
    drawTextAt(ctx, `${t.name}${critical ? " ★" : ""}`, { x: 18, y: y + rowH / 2 + 5 }, 13, {
      color: delayed ? hexRgb("#dc2626") : dark,
      bold: delayed,
    });
    const bx = Math.max(x0, xOf(t.start));
    const bx2 = Math.min(x0 + days * dayW, xOf(t.end) + dayW);
    if (bx2 > bx) {
      const bh = Math.min(20, rowH - 8);
      const by = y + (rowH - bh) / 2;
      drawSegs(ctx, rectSegs(bx, by, bx2 - bx, bh, 4), {
        fill: hexRgb(t.color),
        fillOpacity: 0.25,
        stroke: delayed ? hexRgb("#dc2626") : hexRgb(t.color),
        strokeWidth: critical ? 2.5 : 1.2,
      });
      const pw = ((bx2 - bx) * t.progress) / 100;
      if (pw > 0) drawSegs(ctx, rectSegs(bx, by, pw, bh, 4), { fill: hexRgb(t.color) });
      drawTextAt(ctx, `${t.progress}%`, { x: bx + 5, y: by + bh / 2 + 4 }, 11, {
        color: t.progress > 12 ? rgb(1, 1, 1) : dark,
        bold: true,
      });
      if (delayed) {
        drawTextAt(ctx, `遅れ${delayDays(t, today)}日`, { x: bx2 + 6, y: by + bh / 2 + 4 }, 11, { color: hexRgb("#dc2626"), bold: true });
      }
    }
  });
  if (today >= range.start && today <= range.end) {
    const tx = xOf(today) + dayW / 2;
    drawLineSeg(ctx, { x: tx, y: top - 34 }, { x: tx, y: gridBottom }, { stroke: hexRgb("#dc2626"), strokeWidth: 2 });
    drawTextCentered(ctx, "今日", tx, gridBottom + 18, 11, { color: hexRgb("#dc2626"), bold: true });
  }
  drawTextAt(ctx, "★＝クリティカルパス　赤＝遅延工程　バーの塗り＝進捗", { x: 18, y: H - 14 }, 11, { color: hexRgb("#64748b") });
}

function drawNetworkPage(ctx0: DrawCtx, doc: FlowDoc): void {
  const ctx: DrawCtx = { ...ctx0, tx: scheduleTx(ctx0.page) };
  const cpm = computeCpm(doc);
  const W = 1123;
  const H = 794;
  const dark = hexRgb("#0f172a");
  drawTextAt(ctx, `${doc.title} ネットワーク図`, { x: 18, y: 36 }, 24, { color: dark, bold: true });
  if (!cpm) {
    drawTextAt(ctx, "工程がまだありません。", { x: 18, y: 80 }, 15, { color: hexRgb("#475569") });
    return;
  }
  drawTextAt(ctx, `全工期 ${cpm.projectDuration}日（${shortDate(cpm.projectStart)}開始）　赤＝クリティカルパス　点線＝ダミー作業`, { x: 18, y: 62 }, 13, {
    color: hexRgb("#475569"),
  });
  const evById = new Map(cpm.events.map((e) => [e.id, e]));
  const xs = cpm.events.map((e) => e.x);
  const ys = cpm.events.map((e) => e.y);
  const minX = Math.min(...xs) - 60;
  const minY = Math.min(...ys) - 70;
  const maxX = Math.max(...xs) + 60;
  const maxY = Math.max(...ys) + 80;
  const scale = Math.min((W - 36) / (maxX - minX), (H - 130) / (maxY - minY));
  const px = (x: number) => 18 + (x - minX) * scale;
  const py = (y: number) => 84 + (y - minY) * scale;
  const R = 24 * Math.max(0.7, Math.min(1.2, scale));
  const fromCount = new Map<string, number>();
  for (const e of cpm.edges) {
    const a = evById.get(e.from)!;
    const b = evById.get(e.to)!;
    const x1 = px(a.x);
    const y1 = py(a.y);
    const x2 = px(b.x);
    const y2 = py(b.y);
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const sx = x1 + Math.cos(ang) * R;
    const sy = y1 + Math.sin(ang) * R;
    const ex = x2 - Math.cos(ang) * (R + 4);
    const ey = y2 - Math.sin(ang) * (R + 4);
    const col = e.critical ? hexRgb("#dc2626") : dark;
    drawLineSeg(ctx, { x: sx, y: sy }, { x: ex, y: ey }, {
      stroke: col,
      strokeWidth: e.critical ? 3.5 : 2,
      dash: e.taskId ? undefined : [7, 5],
    });
    drawMarker(ctx, "filled", { x: ex, y: ey }, ang, col, e.critical ? 3.5 : 2);
    if (e.taskId) {
      const lt = Math.abs(b.x - a.x) > 260 ? 0.3 : 0.5;
      const mx = sx + (ex - sx) * lt;
      const my = sy + (ey - sy) * lt;
      const nth = fromCount.get(e.from) || 0;
      fromCount.set(e.from, nth + 1);
      const below = nth % 2 === 1;
      drawTextCentered(ctx, e.name, mx, below ? my + 20 : my - 8, 13, { color: col, bold: true });
      drawTextCentered(ctx, `${e.duration}日${e.float > 0 ? `（余裕${e.float}日）` : ""}`, mx, below ? my + 36 : my + 16, 12, { color: col });
    }
  }
  for (const ev of cpm.events) {
    const x = px(ev.x);
    const y = py(ev.y);
    const p = txPoint(ctx.tx, { x, y });
    ctx.page.drawCircle({
      x: p.x,
      y: p.y,
      size: R * ctx.tx.scale,
      color: rgb(1, 1, 1),
      borderColor: dark,
      borderWidth: 2.5 * ctx.tx.scale,
    });
    drawTextCentered(ctx, String(cpm.numberOf.get(ev.id)), x, y + 6, 17, { color: dark, bold: true });
    drawTextCentered(ctx, `早${cpm.earliest.get(ev.id)} / 遅${cpm.latest.get(ev.id)}`, x, y + R + 16, 11, { color: hexRgb("#475569") });
  }
}

// ---------- メイン ----------
const PAGE_SIZES_PT: Record<"a4" | "a3", { w: number; h: number }> = {
  a4: { w: 595.28, h: 841.89 },
  a3: { w: 841.89, h: 1190.55 },
};

function contentBounds(doc: FlowDoc): { x: number; y: number; w: number; h: number } {
  const visibleLayer = new Map((doc.layers || []).map((l) => [l.id, l.visible]));
  const isVisible = (layerId?: string) => visibleLayer.get(layerId || "L1") !== false;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const grow = (b: { x: number; y: number; w: number; h: number }) => {
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.w);
    maxY = Math.max(maxY, b.y + b.h);
  };
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  for (const n of doc.nodes) {
    if (!isVisible(n.layerId)) continue;
    grow(n);
    if (taskForNode(doc.tasks || [], n.id)) grow({ x: n.x, y: n.y, w: n.w, h: n.h + 40 });
  }
  for (const e of doc.edges) {
    const a = byId.get(e.from);
    const b = byId.get(e.to);
    if (!a || !b || !isVisible(a.layerId) || !isVisible(b.layerId)) continue;
    const { pts } = routeEdge(a, b, e.style, { fromSide: e.fromSide, toSide: e.toSide });
    for (const p of pts) grow({ x: p.x - 8, y: p.y - 8, w: 16, h: 16 });
  }
  for (const el of doc.elements || []) {
    if (!isVisible(el.layerId)) continue;
    grow(elementBounds(el));
  }
  for (const s of doc.stamps) {
    if (!isVisible(s.layerId)) continue;
    if (s.badgeOf) {
      const host = byId.get(s.badgeOf);
      if (host) grow({ x: host.x + host.w - 30, y: host.y - 30, w: 60, h: 60 });
      else grow(s);
    } else grow(s);
  }
  if (!Number.isFinite(minX)) {
    return paperRect(doc.paper || { size: "a4", orient: "portrait", showFrame: false });
  }
  const pad = 24;
  return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
}

// ---------- TrueTypeサブセッター（glyfバイト列をそのまま複写する方式） ----------
// @pdf-lib/fontkit のグリフ再エンコードは本フォントの一部グリフを破壊するため、
// 使用文字のグリフだけを切り出したフォントを自前で組み立てて埋め込む。
// 失敗した場合は null を返し、呼び出し側でフル埋め込みにフォールバックする。

const PDF_EXTRA_CHARS =
  "工程表ネットワーク図全工期日開始赤＝クリティカルパス点線ダミー作業★遅延バーの塗り進捗今日がまだありません。自由サイズ縦横確認箇所○×□…・ー〜月火水木金土早遅れ数作成週間年月午前後休祝完了進行中　";

function u16(b: Uint8Array, o: number): number {
  return (b[o] << 8) | b[o + 1];
}
function i16(b: Uint8Array, o: number): number {
  const v = u16(b, o);
  return v >= 0x8000 ? v - 0x10000 : v;
}
function u32(b: Uint8Array, o: number): number {
  return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
}
function tableChecksum(data: Uint8Array): number {
  let sum = 0;
  const n = Math.ceil(data.length / 4) * 4;
  for (let i = 0; i < n; i += 4) {
    const v =
      ((data[i] || 0) << 24) | ((data[i + 1] || 0) << 16) | ((data[i + 2] || 0) << 8) | (data[i + 3] || 0);
    sum = (sum + (v >>> 0)) >>> 0;
  }
  return sum >>> 0;
}
function putU16(arr: number[], v: number): void {
  arr.push((v >> 8) & 0xff, v & 0xff);
}
function putU32(arr: number[], v: number): void {
  arr.push((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff);
}

export function subsetTrueTypeFont(src: Uint8Array, chars: Set<number>): Uint8Array | null {
  try {
    if (src.length < 12) return null;
    const sfnt = u32(src, 0);
    if (sfnt !== 0x00010000 && sfnt !== 0x74727565) return null; // TrueTypeのみ
    const numTables = u16(src, 4);
    const tables = new Map<string, { off: number; len: number }>();
    for (let i = 0; i < numTables; i++) {
      const rec = 12 + i * 16;
      const tag = String.fromCharCode(src[rec], src[rec + 1], src[rec + 2], src[rec + 3]);
      tables.set(tag, { off: u32(src, rec + 8), len: u32(src, rec + 12) });
    }
    const need = ["head", "hhea", "maxp", "hmtx", "cmap", "glyf", "loca"];
    for (const t of need) if (!tables.has(t)) return null;
    const slice = (tag: string): Uint8Array => {
      const t = tables.get(tag)!;
      return src.subarray(t.off, t.off + t.len);
    };
    const head = slice("head");
    const hhea = slice("hhea");
    const maxp = slice("maxp");
    const numGlyphs = u16(maxp, 4);
    const indexToLocFormat = i16(head, 50);
    const numHMetrics = u16(hhea, 34);
    const loca = slice("loca");
    const glyphOffset = (gid: number): number =>
      indexToLocFormat === 1 ? u32(loca, gid * 4) : u16(loca, gid * 2) * 2;
    const hmtx = slice("hmtx");
    const advanceOf = (gid: number): number => u16(hmtx, Math.min(gid, numHMetrics - 1) * 4);
    const lsbOf = (gid: number): number =>
      gid < numHMetrics ? i16(hmtx, gid * 4 + 2) : i16(hmtx, numHMetrics * 4 + (gid - numHMetrics) * 2);

    // cmap: format 12 または 4 から文字→GID
    const cmap = slice("cmap");
    const charToGid = new Map<number, number>();
    const nSub = u16(cmap, 2);
    let fmt12Off = -1;
    let fmt4Off = -1;
    for (let i = 0; i < nSub; i++) {
      const off = u32(cmap, 4 + i * 8 + 4);
      const fmt = u16(cmap, off);
      if (fmt === 12 && fmt12Off < 0) fmt12Off = off;
      if (fmt === 4 && fmt4Off < 0) fmt4Off = off;
    }
    if (fmt12Off >= 0) {
      const groups = u32(cmap, fmt12Off + 12);
      for (let g = 0; g < groups; g++) {
        const go = fmt12Off + 16 + g * 12;
        const start = u32(cmap, go);
        const end = u32(cmap, go + 4);
        const base = u32(cmap, go + 8);
        for (const cp of chars) {
          if (cp >= start && cp <= end) charToGid.set(cp, base + (cp - start));
        }
      }
    } else if (fmt4Off >= 0) {
      const segCount = u16(cmap, fmt4Off + 6) / 2;
      const endOff = fmt4Off + 14;
      const startOff = endOff + segCount * 2 + 2;
      const deltaOff = startOff + segCount * 2;
      const rangeOff = deltaOff + segCount * 2;
      for (const cp of chars) {
        if (cp > 0xffff) continue;
        for (let s = 0; s < segCount; s++) {
          const end = u16(cmap, endOff + s * 2);
          if (cp > end) continue;
          const start = u16(cmap, startOff + s * 2);
          if (cp < start) break;
          const delta = i16(cmap, deltaOff + s * 2);
          const ro = u16(cmap, rangeOff + s * 2);
          let gid = 0;
          if (ro === 0) gid = (cp + delta) & 0xffff;
          else {
            const gi = rangeOff + s * 2 + ro + (cp - start) * 2;
            gid = u16(cmap, gi);
            if (gid !== 0) gid = (gid + delta) & 0xffff;
          }
          if (gid > 0 && gid < numGlyphs) charToGid.set(cp, gid);
          break;
        }
      }
    } else return null;

    // 使用グリフ（.notdef含む）
    const usedGids = new Set<number>([0]);
    for (const gid of charToGid.values()) usedGids.add(gid);
    const sortedGids = [...usedGids].sort((a, b) => a - b);
    const gidMap = new Map<number, number>();
    sortedGids.forEach((g, i) => gidMap.set(g, i));

    // glyf: バイト列をそのまま複写（複合グリフは構成グリフも含めて再配置）
    const glyf = slice("glyf");
    const glyphBytes = new Map<number, Uint8Array>();
    const collectGlyph = (gid: number): boolean => {
      if (glyphBytes.has(gid)) return true;
      const start = glyphOffset(gid);
      const end = glyphOffset(gid + 1);
      if (end < start || end > glyf.length) return false;
      const raw = glyf.slice(start, end);
      if (raw.length >= 2 && i16(raw, 0) < 0) {
        // 複合グリフ: 構成グリフを収集し、glyphIndexを書き換える
        let p = 10;
        let more = true;
        const out = new Uint8Array(raw);
        while (more) {
          if (p + 4 > out.length) return false;
          const flags = u16(out, p);
          const compGid = u16(out, p + 2);
          if (!collectGlyph(compGid)) return false;
          p += 4;
          p += flags & 0x0001 ? 4 : 2;
          if (flags & 0x0008) p += 2;
          else if (flags & 0x0040) p += 4;
          else if (flags & 0x0080) p += 8;
          more = (flags & 0x0020) !== 0;
        }
        glyphBytes.set(gid, out);
        return true;
      }
      glyphBytes.set(gid, raw);
      return true;
    };
    for (const gid of sortedGids) if (!collectGlyph(gid)) return null;
    // 複合グリフで増えた分も含めて最終順序を決める
    const finalGids = [...glyphBytes.keys()].sort((a, b) => a - b);
    finalGids.forEach((g, i) => gidMap.set(g, i));
    const newNumGlyphs = finalGids.length;

    const glyfOut: number[] = [];
    const locaOut: number[] = [];
    let maxPoints = 0;
    let maxContours = 0;
    for (const gid of finalGids) {
      locaOut.push(glyfOut.length);
      let raw = glyphBytes.get(gid)!;
      if (raw.length >= 2 && i16(raw, 0) < 0) {
        raw = new Uint8Array(raw);
        let p = 10;
        let more = true;
        while (more) {
          const flags = u16(raw, p);
          const compGid = u16(raw, p + 2);
          const mapped = gidMap.get(compGid) ?? 0;
          raw[p + 2] = (mapped >> 8) & 0xff;
          raw[p + 3] = mapped & 0xff;
          p += 4;
          p += flags & 0x0001 ? 4 : 2;
          if (flags & 0x0008) p += 2;
          else if (flags & 0x0040) p += 4;
          else if (flags & 0x0080) p += 8;
          more = (flags & 0x0020) !== 0;
        }
      } else if (raw.length >= 12) {
        const nc = i16(raw, 0);
        if (nc > 0) {
          maxContours = Math.max(maxContours, nc);
          maxPoints = Math.max(maxPoints, u16(raw, 10 + (nc - 1) * 2) + 1);
        }
      }
      for (const b of raw) glyfOut.push(b);
      while (glyfOut.length % 4 !== 0) glyfOut.push(0);
    }
    locaOut.push(glyfOut.length);

    // loca（long形式）
    const locaBytes: number[] = [];
    for (const o of locaOut) putU32(locaBytes, o);
    // hmtx（全グリフ分）
    const hmtxBytes: number[] = [];
    for (const gid of finalGids) {
      putU16(hmtxBytes, advanceOf(gid));
      putU16(hmtxBytes, lsbOf(gid) & 0xffff);
    }
    // cmap format 12
    const entries = [...charToGid.entries()]
      .filter(([, gid]) => gidMap.has(gid))
      .map(([cp, gid]) => [cp, gidMap.get(gid)!] as [number, number])
      .sort((a, b) => a[0] - b[0]);
    const groups: [number, number, number][] = [];
    for (const [cp, ng] of entries) {
      const last = groups[groups.length - 1];
      if (last && cp === last[1] + 1 && ng === last[2] + (cp - last[0])) last[1] = cp;
      else groups.push([cp, cp, ng]);
    }
    const cmapBytes: number[] = [];
    putU16(cmapBytes, 0);
    putU16(cmapBytes, 2);
    putU16(cmapBytes, 3);
    putU16(cmapBytes, 10);
    putU32(cmapBytes, 20);
    putU16(cmapBytes, 0);
    putU16(cmapBytes, 4);
    putU32(cmapBytes, 20);
    putU16(cmapBytes, 12);
    putU16(cmapBytes, 0);
    putU32(cmapBytes, 16 + groups.length * 12);
    putU32(cmapBytes, 0);
    putU32(cmapBytes, groups.length);
    for (const [s, e, g] of groups) {
      putU32(cmapBytes, s);
      putU32(cmapBytes, e);
      putU32(cmapBytes, g);
    }
    // head / hhea / maxp
    const headOut = new Uint8Array(head);
    headOut[50] = 0;
    headOut[51] = 1; // indexToLocFormat=1
    headOut[8] = headOut[9] = headOut[10] = headOut[11] = 0; // checkSumAdjustment（後で再計算）
    const hheaOut = new Uint8Array(hhea);
    hheaOut[34] = (newNumGlyphs >> 8) & 0xff;
    hheaOut[35] = newNumGlyphs & 0xff;
    const maxpBytes: number[] = [];
    putU32(maxpBytes, 0x00010000);
    putU16(maxpBytes, newNumGlyphs);
    putU16(maxpBytes, maxPoints);
    putU16(maxpBytes, maxContours);
    putU16(maxpBytes, 0);
    putU16(maxpBytes, 0);
    putU16(maxpBytes, 1);
    putU16(maxpBytes, 0);
    putU16(maxpBytes, 0);
    putU16(maxpBytes, 0);
    putU16(maxpBytes, 0);
    putU16(maxpBytes, 0);
    putU16(maxpBytes, 0);
    putU16(maxpBytes, 0);
    putU16(maxpBytes, 0);
    // post format 3.0
    const postBytes = new Uint8Array(32);
    postBytes[0] = 0;
    postBytes[1] = 3;
    postBytes[2] = 0;
    postBytes[3] = 0;

    const outTables: [string, Uint8Array][] = [
      ["cmap", new Uint8Array(cmapBytes)],
      ["glyf", new Uint8Array(glyfOut)],
      ["head", headOut],
      ["hhea", hheaOut],
      ["hmtx", new Uint8Array(hmtxBytes)],
      ["loca", new Uint8Array(locaBytes)],
      ["maxp", new Uint8Array(maxpBytes)],
      ["post", postBytes],
    ];
    if (tables.has("name")) outTables.push(["name", slice("name")]);
    if (tables.has("OS/2")) outTables.push(["OS/2", slice("OS/2")]);
    outTables.sort((a, b) => (a[0] < b[0] ? -1 : 1));

    const n = outTables.length;
    const headerSize = 12 + n * 16;
    const offsets: number[] = [];
    let cursor = headerSize;
    for (const [, data] of outTables) {
      offsets.push(cursor);
      cursor += Math.ceil(data.length / 4) * 4;
    }
    const out = new Uint8Array(cursor);
    const maxPow2 = Math.pow(2, Math.floor(Math.log2(n)));
    const put32 = (o: number, v: number): void => {
      out[o] = (v >>> 24) & 0xff;
      out[o + 1] = (v >>> 16) & 0xff;
      out[o + 2] = (v >>> 8) & 0xff;
      out[o + 3] = v & 0xff;
    };
    const put16 = (o: number, v: number): void => {
      out[o] = (v >> 8) & 0xff;
      out[o + 1] = v & 0xff;
    };
    put32(0, 0x00010000);
    put16(4, n);
    put16(6, maxPow2 * 16);
    put16(8, Math.log2(maxPow2));
    put16(10, n * 16 - maxPow2 * 16);
    outTables.forEach(([tag, data], i) => {
      const rec = 12 + i * 16;
      for (let k = 0; k < 4; k++) out[rec + k] = tag.charCodeAt(k);
      put32(rec + 4, tableChecksum(data));
      put32(rec + 8, offsets[i]);
      put32(rec + 12, data.length);
      out.set(data, offsets[i]);
    });
    // checkSumAdjustment
    const headIdx = outTables.findIndex(([t]) => t === "head");
    const adj = (0xb1b0afba - tableChecksum(out)) >>> 0;
    put32(offsets[headIdx] + 8, adj);
    return out;
  } catch {
    return null;
  }
}

function collectDocChars(doc: FlowDoc): Set<number> {
  const chars = new Set<number>();
  for (let cp = 0x20; cp <= 0x7e; cp++) chars.add(cp);
  for (const ch of PDF_EXTRA_CHARS) chars.add(ch.codePointAt(0)!);
  const json = JSON.stringify(doc);
  for (const ch of json) chars.add(ch.codePointAt(0)!);
  return chars;
}

export async function exportPdf(docIn: FlowDoc, opts: PdfExportOptions = {}): Promise<PdfExportResult> {
  const doc = normalizeDoc(docIn);
  const paper: PaperSetting = opts.paper || doc.paper!;
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const fontBytes = opts.fontBytes || (await loadFontBytes());
  const subsetBytes = subsetTrueTypeFont(fontBytes, collectDocChars(doc));
  const font = await pdf.embedFont(subsetBytes || fontBytes, { subset: false });
  const charset = new Set<number>(font.getCharacterSet());
  pdf.setTitle(doc.title);
  pdf.setCreator("mamezu-mobile");

  const bounds = contentBounds(doc);
  const baseSize = paper.size === "a3" ? PAGE_SIZES_PT.a3 : PAGE_SIZES_PT.a4;
  const orient = paper.size === "free" ? (bounds.w > bounds.h ? "landscape" : "portrait") : paper.orient;
  const pw = orient === "landscape" ? baseSize.h : baseSize.w;
  const ph = orient === "landscape" ? baseSize.w : baseSize.h;
  const page = pdf.addPage([pw, ph]);

  const margin = 36;
  const frameInset = 24;
  const titleStrip = paper.showFrame ? 34 : 0;
  const areaX = margin;
  const areaY = margin + titleStrip;
  const areaW = pw - margin * 2;
  const areaH = ph - margin * 2 - titleStrip;
  const scale = Math.min(areaW / Math.max(bounds.w, 1), areaH / Math.max(bounds.h, 1));
  const ox = areaX + (areaW - bounds.w * scale) / 2 - bounds.x * scale;
  const topY = ph - areaY - (areaH - bounds.h * scale) / 2 + bounds.y * scale;
  const tx: Tx = { scale, ox, topY, pageH: ph };
  const ctx: DrawCtx = { page, font, charset, tx };

  if (paper.showFrame) {
    const frameCtx: DrawCtx = { ...ctx, tx: { scale: 1, ox: 0, topY: ph, pageH: ph } };
    drawSegs(frameCtx, rectSegs(frameInset, frameInset, pw - frameInset * 2, ph - frameInset * 2), {
      stroke: hexRgb("#0f172a"),
      strokeWidth: 1.2,
    });
    drawTextAt(frameCtx, doc.title, { x: frameInset + 10, y: frameInset + 22 }, 14, { color: hexRgb("#0f172a"), bold: true });
    const paperLabel = paper.size === "free" ? "自由サイズ" : `${paper.size.toUpperCase()} ${orient === "landscape" ? "横" : "縦"}`;
    const lw = textWidthWorld(frameCtx, paperLabel, 9);
    drawTextAt(frameCtx, paperLabel, { x: pw - frameInset - 10 - lw, y: ph - frameInset - 8 }, 9, { color: hexRgb("#64748b") });
  }

  const layers = doc.layers!;
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  let skippedStamps = 0;
  for (const layer of layers) {
    if (!layer.visible) continue;
    for (const el of doc.elements || []) {
      if (el.layerId === layer.id) drawElement(ctx, el);
    }
    for (const e of doc.edges) {
      const a = byId.get(e.from);
      const b = byId.get(e.to);
      if (!a || !b || a.layerId !== layer.id) continue;
      const bLayer = layers.find((l) => l.id === b.layerId);
      if (bLayer && !bLayer.visible) continue;
      drawEdge(ctx, a, b, e.style, e.label, { fromSide: e.fromSide, toSide: e.toSide });
    }
    for (const n of doc.nodes) {
      if (n.layerId === layer.id) drawNode(ctx, n, doc);
    }
    for (const s of doc.stamps) {
      if (s.layerId !== layer.id) continue;
      if (!drawStamp(ctx, s, doc)) skippedStamps++;
    }
  }

  let pages = 1;
  if (opts.includeSchedule && (doc.tasks || []).length) {
    const schedPage = pdf.addPage([PAGE_SIZES_PT.a4.h, PAGE_SIZES_PT.a4.w]);
    drawSchedulePage({ ...ctx, page: schedPage }, doc);
    pages++;
    const netPage = pdf.addPage([PAGE_SIZES_PT.a4.h, PAGE_SIZES_PT.a4.w]);
    drawNetworkPage({ ...ctx, page: netPage }, doc);
    pages++;
  }

  const bytes = await pdf.save();
  return { bytes, skippedStamps, pages };
}
