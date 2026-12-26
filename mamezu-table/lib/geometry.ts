// 図形パス・テキスト折返し・コネクタ配線・スナップ・ツリー自動整列
// PC版仕様（JISノード／自動追従コネクタ／3層スナップ）のスマホ向け実装。
// v2: 自由描画要素のパス/外接矩形、点スナップ（交点含む）、整列、用紙、辺指定コネクタ配線。
import type { DrawEl, EdgeSide, FlowDoc, FlowEdge, FlowNode, PaperSetting, TextAlign9 } from "./types";
import { datestampPaths, stickyPath } from "./stickyDate";

export const WORLD_W = 1000;
export const WORLD_H = 1600;
export const GRID = 20;

/** 用紙サイズ（96dpi px換算・縦向きの寸法） */
export const PAPER_SIZES: Record<"a4" | "a3", { w: number; h: number }> = {
  a4: { w: 794, h: 1123 },
  a3: { w: 1123, h: 1587 },
};

/** 用紙設定を作業領域（1000×1600）に収まる矩形へ換算する（左上原点） */
export function paperRect(paper: PaperSetting): { x: number; y: number; w: number; h: number } {
  if (paper.size === "free") return { x: 0, y: 0, w: WORLD_W, h: WORLD_H };
  const base = PAPER_SIZES[paper.size];
  const pw = paper.orient === "landscape" ? base.h : base.w;
  const ph = paper.orient === "landscape" ? base.w : base.h;
  const s = Math.min(WORLD_W / pw, WORLD_H / ph);
  return { x: 0, y: 0, w: Math.round(pw * s), h: Math.round(ph * s) };
}

export interface Pt {
  x: number;
  y: number;
}

/** 全角=1em、半角=0.55em の近似でテキストを折り返す（SVG text 用） */
export function wrapText(text: string, maxWidth: number, fontSize: number): string[] {
  const lines: string[] = [];
  const widthOf = (s: string) =>
    [...s].reduce((acc, ch) => acc + (ch.charCodeAt(0) > 0xff ? fontSize : fontSize * 0.55), 0);
  for (const para of String(text || "").split("\n")) {
    if (!para) {
      lines.push("");
      continue;
    }
    let cur = "";
    for (const ch of para) {
      if (widthOf(cur + ch) > maxWidth && cur) {
        lines.push(cur);
        cur = ch;
      } else {
        cur += ch;
      }
    }
    if (cur) lines.push(cur);
  }
  return lines.length ? lines : [""];
}

/** 全角=1em、半角=0.55em の近似テキスト幅 */
export function approxTextWidth(text: string, fontSize: number): number {
  return [...String(text || "")].reduce((acc, ch) => acc + (ch.charCodeAt(0) > 0xff ? fontSize : fontSize * 0.55), 0);
}

export function shapePath(n: FlowNode): string {
  const { x, y, w, h } = n;
  switch (n.shape) {
    case "terminator": {
      const r = h / 2;
      return `M ${x + r} ${y} H ${x + w - r} A ${r} ${r} 0 0 1 ${x + w - r} ${y + h} H ${x + r} A ${r} ${r} 0 0 1 ${x + r} ${y} Z`;
    }
    case "decision":
      return `M ${x + w / 2} ${y} L ${x + w} ${y + h / 2} L ${x + w / 2} ${y + h} L ${x} ${y + h / 2} Z`;
    case "document": {
      const wave = Math.min(12, h * 0.18);
      return `M ${x} ${y} H ${x + w} V ${y + h - wave} Q ${x + w * 0.75} ${y + h + wave} ${x + w / 2} ${y + h - wave} Q ${x + w * 0.25} ${y + h - wave * 2} ${x} ${y + h - wave} Z`;
    }
    case "database": {
      const ry = Math.min(14, h * 0.2);
      return `M ${x} ${y + ry} A ${w / 2} ${ry} 0 0 1 ${x + w} ${y + ry} V ${y + h - ry} A ${w / 2} ${ry} 0 0 1 ${x} ${y + h - ry} Z M ${x} ${y + ry} A ${w / 2} ${ry} 0 0 0 ${x + w} ${y + ry}`;
    }
    case "connector": {
      const r = Math.min(w, h) / 2;
      const cx = x + w / 2;
      const cy = y + h / 2;
      return `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy} Z`;
    }
    case "input": {
      const s = Math.min(24, w * 0.14);
      return `M ${x + s} ${y} H ${x + w} L ${x + w - s} ${y + h} H ${x} Z`;
    }
    case "preparation": {
      const s = Math.min(22, w * 0.12);
      return `M ${x + s} ${y} H ${x + w - s} L ${x + w} ${y + h / 2} L ${x + w - s} ${y + h} H ${x + s} L ${x} ${y + h / 2} Z`;
    }
    case "manual": {
      const s = Math.min(20, w * 0.1);
      return `M ${x} ${y + s} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
    }
    case "text":
      return "";
    case "card2":
    case "process":
    default: {
      const r = 8;
      return `M ${x + r} ${y} H ${x + w - r} A ${r} ${r} 0 0 1 ${x + w} ${y + r} V ${y + h - r} A ${r} ${r} 0 0 1 ${x + w - r} ${y + h} H ${x + r} A ${r} ${r} 0 0 1 ${x} ${y + h - r} V ${y + r} A ${r} ${r} 0 0 1 ${x + r} ${y} Z`;
    }
  }
}

// ---------- コネクタ配線（辺指定対応） ----------

type ResolvedSide = Exclude<EdgeSide, "auto">;

const SIDE_NORMAL: Record<ResolvedSide, Pt> = {
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/** ノードの辺の中点座標 */
export function edgeAnchor(node: FlowNode, side: ResolvedSide): Pt {
  switch (side) {
    case "top":
      return { x: node.x + node.w / 2, y: node.y };
    case "bottom":
      return { x: node.x + node.w / 2, y: node.y + node.h };
    case "left":
      return { x: node.x, y: node.y + node.h / 2 };
    case "right":
      return { x: node.x + node.w, y: node.y + node.h / 2 };
  }
}

/** 点に最も近い辺（辺の中点との距離で判定） */
export function nearestSide(node: FlowNode, p: Pt): ResolvedSide {
  const sides: ResolvedSide[] = ["top", "bottom", "left", "right"];
  let best: ResolvedSide = "bottom";
  let bestD = Infinity;
  for (const s of sides) {
    const a = edgeAnchor(node, s);
    const d = Math.hypot(p.x - a.x, p.y - a.y);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

function sideFacing(node: FlowNode, target: Pt): ResolvedSide {
  const cx = node.x + node.w / 2;
  const cy = node.y + node.h / 2;
  const dx = target.x - cx;
  const dy = target.y - cy;
  if (Math.abs(dy) >= Math.abs(dx)) return dy >= 0 ? "bottom" : "top";
  return dx >= 0 ? "right" : "left";
}

/** auto の辺を解決する（両方autoなら位置関係から最寄りペアを選ぶ） */
export function resolveSides(
  a: FlowNode,
  b: FlowNode,
  fromSide?: EdgeSide,
  toSide?: EdgeSide
): { fromSide: ResolvedSide; toSide: ResolvedSide } {
  const fs = fromSide && fromSide !== "auto" ? fromSide : null;
  const ts = toSide && toSide !== "auto" ? toSide : null;
  if (fs && ts) return { fromSide: fs, toSide: ts };
  if (fs) return { fromSide: fs, toSide: sideFacing(b, edgeAnchor(a, fs)) };
  if (ts) return { fromSide: sideFacing(a, edgeAnchor(b, ts)), toSide: ts };
  const dx = b.x + b.w / 2 - (a.x + a.w / 2);
  const dy = b.y + b.h / 2 - (a.y + a.h / 2);
  if (dy > 0 && Math.abs(dy) >= Math.abs(dx) * 0.6) return { fromSide: "bottom", toSide: "top" };
  if (dy < 0 && Math.abs(dy) >= Math.abs(dx) * 0.6) return { fromSide: "top", toSide: "bottom" };
  return dx >= 0 ? { fromSide: "right", toSide: "left" } : { fromSide: "left", toSide: "right" };
}

function segCrossesRectInterior(p: Pt, q: Pt, r: { x: number; y: number; w: number; h: number }): boolean {
  // 線分が矩形の内部（開集合）を通過するか。境界に接するだけなら false。
  const eps = 0.5;
  const rx0 = r.x + eps;
  const ry0 = r.y + eps;
  const rx1 = r.x + r.w - eps;
  const ry1 = r.y + r.h - eps;
  if (rx1 <= rx0 || ry1 <= ry0) return false;
  // Liang-Barsky で矩形内区間を求め、長さがあれば内部通過
  const dx = q.x - p.x;
  const dy = q.y - p.y;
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
  if (!clip(-dx, p.x - rx0)) return false;
  if (!clip(dx, rx1 - p.x)) return false;
  if (!clip(-dy, p.y - ry0)) return false;
  if (!clip(dy, ry1 - p.y)) return false;
  return t1 - t0 > 1e-6;
}

function pathCrossesNodes(pts: Pt[], a: FlowNode, b: FlowNode): boolean {
  for (let i = 0; i < pts.length - 1; i++) {
    if (segCrossesRectInterior(pts[i], pts[i + 1], a)) return true;
    if (segCrossesRectInterior(pts[i], pts[i + 1], b)) return true;
  }
  return false;
}

function cleanPts(pts: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const p of pts) {
    const q = { x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 };
    if (!out.length || Math.hypot(q.x - out[out.length - 1].x, q.y - out[out.length - 1].y) > 0.5) out.push(q);
  }
  // 共線の中間点を除去
  let changed = true;
  while (changed && out.length > 2) {
    changed = false;
    for (let i = 1; i < out.length - 1; i++) {
      const p0 = out[i - 1];
      const p1 = out[i];
      const p2 = out[i + 1];
      const cross = (p1.x - p0.x) * (p2.y - p1.y) - (p1.y - p0.y) * (p2.x - p1.x);
      if (Math.abs(cross) < 0.5) {
        out.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return out;
}

function elbowRoute(a: FlowNode, b: FlowNode, fs: ResolvedSide, ts: ResolvedSide): Pt[] {
  const p1 = edgeAnchor(a, fs);
  const p2 = edgeAnchor(b, ts);
  const n1 = SIDE_NORMAL[fs];
  const n2 = SIDE_NORMAL[ts];
  const stub = 26;
  const q1 = { x: p1.x + n1.x * stub, y: p1.y + n1.y * stub };
  const q2 = { x: p2.x + n2.x * stub, y: p2.y + n2.y * stub };
  const horiz1 = n1.x !== 0;
  const horiz2 = n2.x !== 0;
  const candidates: Pt[][] = [];
  // 候補1: from辺の軸方向の中間チャネル（対向辺では従来の中央折れ）
  if (horiz1) {
    const midX = (q1.x + q2.x) / 2;
    candidates.push([p1, q1, { x: midX, y: q1.y }, { x: midX, y: q2.y }, q2, p2]);
  } else {
    const midY = (q1.y + q2.y) / 2;
    candidates.push([p1, q1, { x: q1.x, y: midY }, { x: q2.x, y: midY }, q2, p2]);
  }
  // 候補2: L字（from辺の軸で進み、to辺の軸へ直接入る）
  if (horiz1 && !horiz2) candidates.push([p1, q1, { x: q2.x, y: q1.y }, q2, p2]);
  if (!horiz1 && horiz2) candidates.push([p1, q1, { x: q1.x, y: q2.y }, q2, p2]);
  // 候補3: 外側チャネル（同方向辺・回り込み用。両ノードの外側を通る）
  if (!horiz1 && !horiz2) {
    const y = n1.y > 0 ? Math.max(q1.y, q2.y) + 10 : Math.min(q1.y, q2.y) - 10;
    candidates.push([p1, q1, { x: q1.x, y }, { x: q2.x, y }, q2, p2]);
  }
  if (horiz1 && horiz2) {
    const x = n1.x > 0 ? Math.max(q1.x, q2.x) + 10 : Math.min(q1.x, q2.x) - 10;
    candidates.push([p1, q1, { x, y: q1.y }, { x, y: q2.y }, q2, p2]);
  }
  // 候補4: q1チャネル / q2チャネル
  if (horiz1) candidates.push([p1, q1, { x: q1.x, y: q2.y }, q2, p2]);
  else candidates.push([p1, q1, { x: q2.x, y: q1.y }, q2, p2]);
  if (horiz2) candidates.push([p1, { x: q2.x, y: q1.y }, q2, p2]);
  else candidates.push([p1, { x: q1.x, y: q2.y }, q2, p2]);
  // 候補5: 両ノード外接矩形の外周を回る（from辺方向へ大きく出る）
  const minX = Math.min(a.x, b.x) - 40;
  const maxX = Math.max(a.x + a.w, b.x + b.w) + 40;
  const minY = Math.min(a.y, b.y) - 40;
  const maxY = Math.max(a.y + a.h, b.y + b.h) + 40;
  if (horiz1) {
    const x = n1.x > 0 ? maxX : minX;
    candidates.push([p1, { x, y: p1.y }, { x, y: q2.y }, q2, p2]);
  } else {
    const y = n1.y > 0 ? maxY : minY;
    candidates.push([p1, { x: p1.x, y }, { x: q2.x, y }, q2, p2]);
  }
  for (const c of candidates) {
    const pts = cleanPts(c);
    if (pts.length >= 2 && !pathCrossesNodes(pts, a, b)) return pts;
  }
  return cleanPts(candidates[0]);
}

function cubicAt(p0: Pt, c1: Pt, c2: Pt, p1: Pt, t: number): Pt {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p1.x,
    y: u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p1.y,
  };
}

function labelPointOf(pts: Pt[]): Pt {
  if (pts.length < 2) return pts[0] || { x: 0, y: 0 };
  if (pts.length === 2) return { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
  let bestI = 0;
  let bestLen = -1;
  for (let i = 0; i < pts.length - 1; i++) {
    const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    if (len > bestLen) {
      bestLen = len;
      bestI = i;
    }
  }
  return { x: (pts[bestI].x + pts[bestI + 1].x) / 2, y: (pts[bestI].y + pts[bestI + 1].y) / 2 };
}

export interface RouteResult {
  pts: Pt[];
  label: Pt;
  fromSide: ResolvedSide;
  toSide: ResolvedSide;
}

/** 2ノード間の配線点列（直角エルボー／曲線／直線）。sides 省略時は auto 解決。 */
export function routeEdge(
  a: FlowNode,
  b: FlowNode,
  style: FlowEdge["style"],
  sides?: { fromSide?: EdgeSide; toSide?: EdgeSide }
): RouteResult {
  const { fromSide, toSide } = resolveSides(a, b, sides?.fromSide, sides?.toSide);
  const p1 = edgeAnchor(a, fromSide);
  const p2 = edgeAnchor(b, toSide);
  if (style === "straight") {
    return { pts: [p1, p2], label: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }, fromSide, toSide };
  }
  if (style === "curve") {
    const n1 = SIDE_NORMAL[fromSide];
    const n2 = SIDE_NORMAL[toSide];
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const d = Math.max(40, dist * 0.35);
    const c1 = { x: p1.x + n1.x * d, y: p1.y + n1.y * d };
    const c2 = { x: p2.x + n2.x * d, y: p2.y + n2.y * d };
    const pts: Pt[] = [];
    const N = 16;
    for (let i = 0; i <= N; i++) pts.push(cubicAt(p1, c1, c2, p2, i / N));
    return { pts, label: cubicAt(p1, c1, c2, p2, 0.5), fromSide, toSide };
  }
  const pts = elbowRoute(a, b, fromSide, toSide);
  return { pts, label: labelPointOf(pts), fromSide, toSide };
}

/** 点列を角丸パスに変換 */
export function roundedPath(pts: Pt[], radius = 12): string {
  if (pts.length < 2) return "";
  if (pts.length === 2) return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`;
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const prev = pts[i - 1];
    const next = pts[i + 1];
    const d1 = Math.hypot(p.x - prev.x, p.y - prev.y);
    const d2 = Math.hypot(next.x - p.x, next.y - p.y);
    const r = Math.min(radius, d1 / 2, d2 / 2);
    const ux1 = (p.x - prev.x) / (d1 || 1);
    const uy1 = (p.y - prev.y) / (d1 || 1);
    const ux2 = (next.x - p.x) / (d2 || 1);
    const uy2 = (next.y - p.y) / (d2 || 1);
    d += ` L ${p.x - ux1 * r} ${p.y - uy1 * r} Q ${p.x} ${p.y} ${p.x + ux2 * r} ${p.y + uy2 * r}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

export function curvePath(pts: Pt[]): string {
  if (pts.length < 2) return "";
  if (pts.length === 2) {
    const p1 = pts[0];
    const p2 = pts[1];
    const dx = Math.max(40, Math.abs(p2.x - p1.x) * 0.4);
    const dy = Math.max(30, Math.abs(p2.y - p1.y) * 0.4);
    const vert = Math.abs(p2.y - p1.y) >= Math.abs(p2.x - p1.x);
    const c1 = vert ? { x: p1.x, y: p1.y + dy } : { x: p1.x + dx, y: p1.y };
    const c2 = vert ? { x: p2.x, y: p2.y - dy } : { x: p2.x - dx, y: p2.y };
    return `M ${p1.x} ${p1.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${p2.x} ${p2.y}`;
  }
  // 3点以上: Catmull-Rom スプラインで滑らかに通す
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C ${c1.x.toFixed(1)} ${c1.y.toFixed(1)}, ${c2.x.toFixed(1)} ${c2.y.toFixed(1)}, ${p2.x} ${p2.y}`;
  }
  return d;
}

/** ドラッグ中のスナップ: グリッド＋他ノード中心/端の整列ガイド */
export function snapNode(
  moving: FlowNode,
  others: FlowNode[],
  threshold: number,
  snapOn: boolean
): { x: number; y: number; guides: { v?: number; h?: number } } {
  if (!snapOn) return { x: moving.x, y: moving.y, guides: {} };
  let x = Math.round(moving.x / GRID) * GRID;
  let y = Math.round(moving.y / GRID) * GRID;
  const guides: { v?: number; h?: number } = {};
  const candX: number[] = [];
  const candY: number[] = [];
  for (const o of others) {
    candX.push(o.x, o.x + o.w / 2 - moving.w / 2, o.x + o.w - moving.w, o.x + o.w / 2, o.x + o.w);
    candY.push(o.y, o.y + o.h / 2 - moving.h / 2, o.y + o.h - moving.h, o.y + o.h / 2, o.y + o.h);
  }
  let bestDx = threshold;
  for (const c of candX) {
    const d = Math.abs(c - x);
    if (d < bestDx) {
      bestDx = d;
      x = Math.round(c);
      guides.v = Math.round(c + (c === Math.round(c) ? 0 : 0));
    }
  }
  let bestDy = threshold;
  for (const c of candY) {
    const d = Math.abs(c - y);
    if (d < bestDy) {
      bestDy = d;
      y = Math.round(c);
      guides.h = Math.round(c);
    }
  }
  // ガイド線は吸着した中心/端に合わせる（簡易: ノード中心）
  if (guides.v !== undefined) guides.v = x + moving.w / 2;
  if (guides.h !== undefined) guides.h = y + moving.h / 2;
  return { x, y, guides };
}

/** 右ツリー自動整列（マインドマップ）: parentId/edges から親子を辿る */
export function treeLayout(doc: FlowDoc): FlowDoc {
  const nodes = doc.nodes.map((n) => ({ ...n }));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const children = new Map<string, string[]>();
  const hasParent = new Set<string>();
  for (const e of doc.edges) {
    if (!children.has(e.from)) children.set(e.from, []);
    children.get(e.from)!.push(e.to);
    hasParent.add(e.to);
  }
  const roots = nodes.filter((n) => !hasParent.has(n.id)).sort((a, b) => a.y - b.y);
  let cursorY = 80;
  const place = (id: string, depth: number): number => {
    const n = byId.get(id);
    if (!n) return cursorY;
    n.x = 60 + depth * 280;
    const kids = children.get(id) || [];
    if (!kids.length) {
      n.y = cursorY;
      cursorY += n.h + 36;
      return n.y + n.h / 2;
    }
    const centers = kids.map((k) => place(k, depth + 1));
    const cy = (centers[0] + centers[centers.length - 1]) / 2;
    n.y = cy - n.h / 2;
    return cy;
  };
  for (const r of roots) {
    place(r.id, 0);
    cursorY += 30;
  }
  return { ...doc, nodes };
}

// ---------- 自由描画要素（DrawEl）の幾何 ----------

export function rotatePoint(p: Pt, center: Pt, deg: number): Pt {
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = p.x - center.x;
  const dy = p.y - center.y;
  return { x: center.x + dx * cos - dy * sin, y: center.y + dx * sin + dy * cos };
}

/** 9方向整列の基準点（x,y は基準点、anchor は SVG text-anchor） */
export function textAnchor(
  align: TextAlign9,
  box: { x: number; y: number; w: number; h: number }
): { x: number; y: number; anchor: "start" | "middle" | "end" } {
  const v = align[0];
  const hz = align[1];
  const x = hz === "l" ? box.x : hz === "c" ? box.x + box.w / 2 : box.x + box.w;
  const y = v === "t" ? box.y : v === "m" ? box.y + box.h / 2 : box.y + box.h;
  const anchor = hz === "l" ? "start" : hz === "c" ? "middle" : "end";
  return { x, y, anchor };
}

/** 寸法線の描画端点（offset を法線方向へ適用） */
export function dimensionLinePoints(el: DrawEl): { p1: Pt; p2: Pt } {
  const x1 = el.x1 ?? el.x;
  const y1 = el.y1 ?? el.y;
  const x2 = el.x2 ?? el.x + el.w;
  const y2 = el.y2 ?? el.y + el.h;
  const off = el.offset || 0;
  if (!off) return { p1: { x: x1, y: y1 }, p2: { x: x2, y: y2 } };
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = (-(y2 - y1) / len) * off;
  const ny = ((x2 - x1) / len) * off;
  return { p1: { x: x1 + nx, y: y1 + ny }, p2: { x: x2 + nx, y: y2 + ny } };
}

/** 寸法文字（dimText が空なら PC互換の自動値 round(距離×5)） */
export function dimensionText(el: DrawEl): string {
  if (el.dimText && el.dimText.trim()) return el.dimText;
  const x1 = el.x1 ?? el.x;
  const y1 = el.y1 ?? el.y;
  const x2 = el.x2 ?? el.x + el.w;
  const y2 = el.y2 ?? el.y + el.h;
  return String(Math.round(Math.hypot(x2 - x1, y2 - y1) * 5));
}

/** 引出線の棚（水平部）の終点。points が2点の場合は PC互換に棚を補う */
export function leaderPoints(el: DrawEl): Pt[] {
  const pts = (el.points || []).map((p) => ({ ...p }));
  if (pts.length >= 3) return pts;
  if (pts.length === 2) {
    const [tip, elbow] = pts;
    const dir = elbow.x >= tip.x ? 1 : -1;
    const fs = el.fontSize || 17;
    const shelfW = Math.max(70, approxTextWidth(el.text || "確認箇所", fs) + 16);
    return [tip, elbow, { x: elbow.x + dir * shelfW, y: elbow.y }];
  }
  if (pts.length === 1) return [pts[0], { x: pts[0].x + 80, y: pts[0].y - 60 }, { x: pts[0].x + 160, y: pts[0].y - 60 }];
  return [
    { x: el.x, y: el.y + el.h },
    { x: el.x + el.w / 2, y: el.y },
    { x: el.x + el.w, y: el.y },
  ];
}

function pointsBounds(pts: Pt[]): { x: number; y: number; w: number; h: number } {
  if (!pts.length) return { x: 0, y: 0, w: 0, h: 0 };
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** 要素の外接矩形（rotation は中心回転で近似） */
export function elementBounds(el: DrawEl): { x: number; y: number; w: number; h: number } {
  let b: { x: number; y: number; w: number; h: number };
  if (el.kind === "dimension") {
    const { p1, p2 } = dimensionLinePoints(el);
    b = pointsBounds([p1, p2]);
    const pad = 16;
    b = { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 };
  } else if (el.kind === "line" || el.kind === "arrow") {
    b = pointsBounds([
      { x: el.x1 ?? el.x, y: el.y1 ?? el.y },
      { x: el.x2 ?? el.x + el.w, y: el.y2 ?? el.y + el.h },
    ]);
  } else if (el.kind === "leader") {
    b = pointsBounds(leaderPoints(el));
  } else if ((el.kind === "polygon" || el.kind === "polyline" || el.kind === "pen" || el.kind === "cloud") && el.points && el.points.length) {
    b = pointsBounds(el.points);
  } else {
    const x = Math.min(el.x, el.x + el.w);
    const y = Math.min(el.y, el.y + el.h);
    b = { x, y, w: Math.abs(el.w), h: Math.abs(el.h) };
  }
  if (el.rotation) {
    const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    const corners = [
      { x: b.x, y: b.y },
      { x: b.x + b.w, y: b.y },
      { x: b.x + b.w, y: b.y + b.h },
      { x: b.x, y: b.y + b.h },
    ].map((p) => rotatePoint(p, c, el.rotation!));
    b = pointsBounds(corners);
  }
  return b;
}

function rectPath(x: number, y: number, w: number, h: number): string {
  return `M ${x} ${y} H ${x + w} V ${y + h} H ${x} Z`;
}

function ellipsePath(x: number, y: number, w: number, h: number): string {
  const rx = Math.abs(w) / 2;
  const ry = Math.abs(h) / 2;
  const cx = x + w / 2;
  const cy = y + h / 2;
  return `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;
}

function ptsPath(pts: Pt[], close: boolean): string {
  if (!pts.length) return "";
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) d += ` L ${pts[i].x} ${pts[i].y}`;
  if (close) d += " Z";
  return d;
}

/** 雲形パス（矩形の周囲に半円弧を並べる。PC版 cloud 描画と同方式） */
export function cloudPath(x: number, y: number, w: number, h: number, step = 22): string {
  const x0 = Math.min(x, x + w);
  const y0 = Math.min(y, y + h);
  const x1 = Math.max(x, x + w);
  const y1 = Math.max(y, y + h);
  let d = `M ${x0} ${y0}`;
  for (let px = x0; px < x1; px += step) {
    const rw = Math.min(step, x1 - px);
    d += ` A ${rw / 2} ${rw / 2} 0 0 1 ${px + rw} ${y0}`;
  }
  for (let py = y0; py < y1; py += step) {
    const rh = Math.min(step, y1 - py);
    d += ` A ${rh / 2} ${rh / 2} 0 0 1 ${x1} ${py + rh}`;
  }
  for (let px = x1; px > x0; px -= step) {
    const rw = Math.min(step, px - x0);
    d += ` A ${rw / 2} ${rw / 2} 0 0 1 ${px - rw} ${y1}`;
  }
  for (let py = y1; py > y0; py -= step) {
    const rh = Math.min(step, py - y0);
    d += ` A ${rh / 2} ${rh / 2} 0 0 1 ${x0} ${py - rh}`;
  }
  return d + " Z";
}

function cloudPointsPath(pts: Pt[], step = 22): string {
  if (pts.length < 2) return "";
  let d = `M ${pts[0].x} ${pts[0].y}`;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1) continue;
    const segs = Math.max(1, Math.round(len / step));
    const segLen = len / segs;
    for (let s = 1; s <= segs; s++) {
      const t = s / segs;
      const ex = a.x + (b.x - a.x) * t;
      const ey = a.y + (b.y - a.y) * t;
      d += ` A ${segLen / 2} ${segLen / 2} 0 0 1 ${ex.toFixed(1)} ${ey.toFixed(1)}`;
    }
  }
  return d + " Z";
}

/** 要素の SVG path（回転は含まない。描画側で transform する想定） */
export function elementPath(el: DrawEl): string {
  switch (el.kind) {
    case "rect":
    case "table":
    case "text":
      return rectPath(el.x, el.y, el.w, el.h);
    case "hatch":
      return rectPath(el.x, el.y, el.w, el.h);
    case "circle":
      return ellipsePath(el.x, el.y, el.w, el.h);
    case "polygon":
      return el.points && el.points.length ? ptsPath(el.points, true) : rectPath(el.x, el.y, el.w, el.h);
    case "polyline":
    case "pen":
      return el.points ? ptsPath(el.points, false) : "";
    case "line":
    case "arrow":
      return `M ${el.x1 ?? el.x} ${el.y1 ?? el.y} L ${el.x2 ?? el.x + el.w} ${el.y2 ?? el.y + el.h}`;
    case "leader":
      return ptsPath(leaderPoints(el), false);
    case "dimension": {
      const { p1, p2 } = dimensionLinePoints(el);
      let d = `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y}`;
      const g = el.dimGuideStyle === "none" ? 0 : el.dimGuideStyle === "long" ? 28 : 14;
      if (g > 0) {
        const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        const nx = -Math.sin(ang) * g;
        const ny = Math.cos(ang) * g;
        d += ` M ${p1.x - nx} ${p1.y - ny} L ${p1.x + nx} ${p1.y + ny} M ${p2.x - nx} ${p2.y - ny} L ${p2.x + nx} ${p2.y + ny}`;
      }
      return d;
    }
    case "cloud":
      return el.points && el.points.length >= 3 ? cloudPointsPath(el.points) : cloudPath(el.x, el.y, el.w, el.h);
    case "sticky": {
      const x = Math.min(el.x, el.x + el.w);
      const y = Math.min(el.y, el.y + el.h);
      return stickyPath(x, y, Math.abs(el.w), Math.abs(el.h), el.stickyShape);
    }
    case "datestamp": {
      const x = Math.min(el.x, el.x + el.w);
      const y = Math.min(el.y, el.y + el.h);
      return datestampPaths(x, y, Math.abs(el.w), Math.abs(el.h), el.stampShape).join(" ");
    }
    default:
      return "";
  }
}

// ---------- 点スナップ（端点・中点・中心・角・交点＋グリッド） ----------

interface Seg {
  a: Pt;
  b: Pt;
}

function rectSegs(r: { x: number; y: number; w: number; h: number }): Seg[] {
  const p = [
    { x: r.x, y: r.y },
    { x: r.x + r.w, y: r.y },
    { x: r.x + r.w, y: r.y + r.h },
    { x: r.x, y: r.y + r.h },
  ];
  return [
    { a: p[0], b: p[1] },
    { a: p[1], b: p[2] },
    { a: p[2], b: p[3] },
    { a: p[3], b: p[0] },
  ];
}

function rectCandidates(r: { x: number; y: number; w: number; h: number }, out: Pt[]): void {
  out.push(
    { x: r.x, y: r.y },
    { x: r.x + r.w, y: r.y },
    { x: r.x + r.w, y: r.y + r.h },
    { x: r.x, y: r.y + r.h },
    { x: r.x + r.w / 2, y: r.y },
    { x: r.x + r.w / 2, y: r.y + r.h },
    { x: r.x, y: r.y + r.h / 2 },
    { x: r.x + r.w, y: r.y + r.h / 2 },
    { x: r.x + r.w / 2, y: r.y + r.h / 2 }
  );
}

function segIntersection(s1: Seg, s2: Seg): Pt | null {
  const denom = (s1.a.x - s1.b.x) * (s2.a.y - s2.b.y) - (s1.a.y - s1.b.y) * (s2.a.x - s2.b.x);
  if (Math.abs(denom) < 1e-9) return null;
  const t = ((s1.a.x - s2.a.x) * (s2.a.y - s2.b.y) - (s1.a.y - s2.a.y) * (s2.a.x - s2.b.x)) / denom;
  const u = -((s1.a.x - s1.b.x) * (s1.a.y - s2.a.y) - (s1.a.y - s1.b.y) * (s1.a.x - s2.a.x)) / denom;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { x: s1.a.x + t * (s1.b.x - s1.a.x), y: s1.a.y + t * (s1.b.y - s1.a.y) };
}

/** スナップ候補点（端点・中点・中心・角・線分同士の交点）を集める */
export function collectSnapCandidates(doc: FlowDoc, excludeIds: string[] = []): Pt[] {
  const ex = new Set(excludeIds);
  const pts: Pt[] = [];
  const segs: Seg[] = [];
  const addSegs = (list: Seg[]) => segs.push(...list);
  const addPoly = (points: Pt[], close: boolean) => {
    for (const p of points) pts.push({ ...p });
    const n = close ? points.length : points.length - 1;
    for (let i = 0; i < n; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      pts.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      segs.push({ a: { ...a }, b: { ...b } });
    }
    if (points.length) {
      const b = pointsBounds(points);
      pts.push({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
    }
  };
  for (const n of doc.nodes) {
    if (ex.has(n.id)) continue;
    rectCandidates(n, pts);
    addSegs(rectSegs(n));
  }
  for (const s of doc.stamps) {
    if (ex.has(s.id)) continue;
    rectCandidates(s, pts);
  }
  for (const el of doc.elements || []) {
    if (ex.has(el.id)) continue;
    switch (el.kind) {
      case "line":
      case "arrow": {
        const p1 = { x: el.x1 ?? el.x, y: el.y1 ?? el.y };
        const p2 = { x: el.x2 ?? el.x + el.w, y: el.y2 ?? el.y + el.h };
        pts.push(p1, p2, { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 });
        segs.push({ a: p1, b: p2 });
        break;
      }
      case "dimension": {
        const { p1, p2 } = dimensionLinePoints(el);
        pts.push(p1, p2, { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 });
        segs.push({ a: p1, b: p2 });
        break;
      }
      case "polygon":
        if (el.points?.length) addPoly(el.points, true);
        else {
          rectCandidates(el, pts);
          addSegs(rectSegs(el));
        }
        break;
      case "polyline":
      case "leader":
        addPoly(el.kind === "leader" ? leaderPoints(el) : el.points || [], false);
        break;
      case "pen":
        // ペンは頂点のみ（交点計算の対象外にして計算量を抑える）
        for (const p of el.points || []) pts.push({ ...p });
        break;
      case "cloud":
        if (el.points?.length) addPoly(el.points, true);
        else {
          rectCandidates(el, pts);
          addSegs(rectSegs(el));
        }
        break;
      default:
        rectCandidates(el, pts);
        addSegs(rectSegs(el));
        break;
    }
  }
  // 線分同士の交点（外接矩形が重なる組だけ計算）
  for (let i = 0; i < segs.length; i++) {
    const s1 = segs[i];
    const minX1 = Math.min(s1.a.x, s1.b.x);
    const maxX1 = Math.max(s1.a.x, s1.b.x);
    const minY1 = Math.min(s1.a.y, s1.b.y);
    const maxY1 = Math.max(s1.a.y, s1.b.y);
    for (let j = i + 1; j < segs.length; j++) {
      const s2 = segs[j];
      if (Math.max(s2.a.x, s2.b.x) < minX1 || Math.min(s2.a.x, s2.b.x) > maxX1) continue;
      if (Math.max(s2.a.y, s2.b.y) < minY1 || Math.min(s2.a.y, s2.b.y) > maxY1) continue;
      const hit = segIntersection(s1, s2);
      if (hit) pts.push(hit);
    }
  }
  return pts;
}

export interface SnapResult {
  point: Pt;
  guides: { x?: number; y?: number }[];
  snapped: boolean;
}

/** 点スナップ: 候補点（端点・中点・中心・角・交点）優先、次に軸吸着、最後にグリッド */
export function snapPoint(
  p: Pt,
  doc: FlowDoc,
  opts: { tolerance?: number; grid?: boolean; excludeIds?: string[] } = {}
): SnapResult {
  const tol = opts.tolerance ?? 12;
  const candidates = collectSnapCandidates(doc, opts.excludeIds || []);
  // 1) 候補点への直接吸着
  let best: Pt | null = null;
  let bestD = tol;
  for (const c of candidates) {
    const d = Math.hypot(p.x - c.x, p.y - c.y);
    if (d <= bestD) {
      bestD = d;
      best = c;
    }
  }
  if (best) {
    return { point: { ...best }, guides: [{ x: best.x }, { y: best.y }], snapped: true };
  }
  // 2) 軸ごとの吸着（候補の x / y 座標へ）
  let x = p.x;
  let y = p.y;
  const guides: { x?: number; y?: number }[] = [];
  let bestDx = tol;
  let bestDy = tol;
  for (const c of candidates) {
    const dx = Math.abs(p.x - c.x);
    if (dx <= bestDx) {
      bestDx = dx;
      x = c.x;
    }
    const dy = Math.abs(p.y - c.y);
    if (dy <= bestDy) {
      bestDy = dy;
      y = c.y;
    }
  }
  if (x !== p.x) guides.push({ x });
  if (y !== p.y) guides.push({ y });
  if (guides.length) return { point: { x, y }, guides, snapped: true };
  // 3) グリッド
  if (opts.grid !== false) {
    const gx = Math.round(p.x / GRID) * GRID;
    const gy = Math.round(p.y / GRID) * GRID;
    let snapped = false;
    if (Math.abs(gx - p.x) <= tol) {
      x = gx;
      guides.push({ x });
      snapped = true;
    }
    if (Math.abs(gy - p.y) <= tol) {
      y = gy;
      guides.push({ y });
      snapped = true;
    }
    if (snapped) return { point: { x, y }, guides, snapped: true };
  }
  return { point: { ...p }, guides: [], snapped: false };
}

// ---------- 整列・等間隔配置 ----------

export type AlignMode = "left" | "center" | "right" | "top" | "middle" | "bottom" | "distH" | "distV";

/** 整列・等間隔配置の計算（戻り値は id → 新しい x,y） */
export function alignElements(
  items: { id: string; x: number; y: number; w: number; h: number }[],
  mode: AlignMode
): Map<string, { x: number; y: number }> {
  const out = new Map<string, { x: number; y: number }>();
  for (const it of items) out.set(it.id, { x: it.x, y: it.y });
  if (items.length < 2) return out;
  const minX = Math.min(...items.map((i) => i.x));
  const maxX = Math.max(...items.map((i) => i.x + i.w));
  const minY = Math.min(...items.map((i) => i.y));
  const maxY = Math.max(...items.map((i) => i.y + i.h));
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  switch (mode) {
    case "left":
      for (const it of items) out.set(it.id, { x: minX, y: it.y });
      break;
    case "right":
      for (const it of items) out.set(it.id, { x: maxX - it.w, y: it.y });
      break;
    case "center":
      for (const it of items) out.set(it.id, { x: cx - it.w / 2, y: it.y });
      break;
    case "top":
      for (const it of items) out.set(it.id, { x: it.x, y: minY });
      break;
    case "bottom":
      for (const it of items) out.set(it.id, { x: it.x, y: maxY - it.h });
      break;
    case "middle":
      for (const it of items) out.set(it.id, { x: it.x, y: cy - it.h / 2 });
      break;
    case "distH": {
      if (items.length < 3) break;
      const sorted = [...items].sort((p, q) => p.x + p.w / 2 - (q.x + q.w / 2));
      const first = sorted[0].x + sorted[0].w / 2;
      const last = sorted[sorted.length - 1].x + sorted[sorted.length - 1].w / 2;
      const step = (last - first) / (sorted.length - 1);
      sorted.forEach((it, i) => out.set(it.id, { x: first + step * i - it.w / 2, y: it.y }));
      break;
    }
    case "distV": {
      if (items.length < 3) break;
      const sorted = [...items].sort((p, q) => p.y + p.h / 2 - (q.y + q.h / 2));
      const first = sorted[0].y + sorted[0].h / 2;
      const last = sorted[sorted.length - 1].y + sorted[sorted.length - 1].h / 2;
      const step = (last - first) / (sorted.length - 1);
      sorted.forEach((it, i) => out.set(it.id, { x: it.x, y: first + step * i - it.h / 2 }));
      break;
    }
  }
  return out;
}
