// UI編集操作（純粋関数）。MobileApp / 検証スクリプトで共用する。
import {
  newDrawEl,
  newNode,
  normalizeDoc,
  uid,
  type DrawEl,
  type EdgeSide,
  type FlowDoc,
  type FlowEdge,
  type FlowNode,
  type StampEl,
} from "@/lib/types";
import {
  edgeAnchor,
  elementBounds,
  nearestSide,
  resolveSides,
  rotatePoint,
  roundedPath,
  curvePath,
  routeEdge,
  type Pt,
  type RouteResult,
} from "@/lib/geometry";
import type { StampItem } from "@/lib/stamps";

export type ItemKind = "node" | "element" | "stamp" | "edge";
export interface ItemRef {
  kind: ItemKind;
  id: string;
}
export const refKey = (r: ItemRef) => `${r.kind}:${r.id}`;

export function cloneDoc(doc: FlowDoc): FlowDoc {
  return JSON.parse(JSON.stringify(doc));
}

export function avoidOverlap(doc: FlowDoc, cand: FlowNode): FlowNode {
  const hits = (c: FlowNode) =>
    doc.nodes.some((n) => c.x < n.x + n.w + 8 && c.x + c.w + 8 > n.x && c.y < n.y + n.h + 8 && c.y + c.h + 8 > n.y);
  let guard = 0;
  while (guard++ < 80 && hits(cand)) {
    cand = { ...cand, y: cand.y + 28 };
    if (cand.y > 1400) cand = { ...cand, y: 80, x: Math.min(700, cand.x + 60) };
  }
  return cand;
}

export function opAddNext(doc: FlowDoc, fromId: string): { doc: FlowDoc; newId: string } {
  const d = cloneDoc(doc);
  const from = d.nodes.find((n) => n.id === fromId);
  if (!from) return { doc: d, newId: "" };
  const node = avoidOverlap(
    d,
    newNode({ x: from.x + from.w / 2 - 110, y: from.y + from.h + 72, text: "次の工程", parentId: from.id, layerId: from.layerId })
  );
  d.nodes.push(node);
  d.edges.push({ id: uid("e"), from: from.id, to: node.id, label: "", style: "elbow" });
  return { doc: d, newId: node.id };
}
export function opAddChild(doc: FlowDoc, fromId: string): { doc: FlowDoc; newId: string } {
  const d = cloneDoc(doc);
  const from = d.nodes.find((n) => n.id === fromId);
  if (!from) return { doc: d, newId: "" };
  const sibCount = d.edges.filter((e) => e.from === from.id).length;
  const node = avoidOverlap(
    d,
    newNode({ x: from.x + from.w + 90, y: from.y + sibCount * 96, text: "子枝", parentId: from.id, layerId: from.layerId })
  );
  d.nodes.push(node);
  d.edges.push({ id: uid("e"), from: from.id, to: node.id, label: "", style: "elbow" });
  return { doc: d, newId: node.id };
}
export function opAddSibling(doc: FlowDoc, fromId: string): { doc: FlowDoc; newId: string } {
  const d = cloneDoc(doc);
  const from = d.nodes.find((n) => n.id === fromId);
  if (!from) return { doc: d, newId: "" };
  const parentEdge = d.edges.find((e) => e.to === from.id);
  const node = avoidOverlap(
    d,
    newNode({ x: from.x, y: from.y + from.h + 40, text: "兄弟枝", parentId: from.parentId ?? null, layerId: from.layerId })
  );
  d.nodes.push(node);
  if (parentEdge) d.edges.push({ id: uid("e"), from: parentEdge.from, to: node.id, label: "", style: "elbow" });
  return { doc: d, newId: node.id };
}
export function opAddBranch(doc: FlowDoc, fromId: string): { doc: FlowDoc; newId: string } {
  const d = cloneDoc(doc);
  const from = d.nodes.find((n) => n.id === fromId);
  if (!from) return { doc: d, newId: "" };
  let dec = from;
  if (from.shape !== "decision") {
    dec = avoidOverlap(
      d,
      newNode({
        x: from.x + from.w / 2 - 130,
        y: from.y + from.h + 72,
        w: 260,
        h: 110,
        shape: "decision",
        text: "条件を入力",
        parentId: from.id,
        layerId: from.layerId,
      })
    );
    d.nodes.push(dec);
    d.edges.push({ id: uid("e"), from: from.id, to: dec.id, label: "", style: "elbow" });
  }
  const yes = avoidOverlap(
    d,
    newNode({ x: dec.x + dec.w / 2 - 250, y: dec.y + dec.h + 80, text: "はい側の工程", preset: "safe", parentId: dec.id, layerId: from.layerId })
  );
  const no = avoidOverlap(
    d,
    newNode({ x: dec.x + dec.w / 2 + 30, y: dec.y + dec.h + 80, text: "いいえ側の工程", preset: "rose", parentId: dec.id, layerId: from.layerId })
  );
  d.nodes.push(yes, no);
  d.edges.push({ id: uid("e"), from: dec.id, to: yes.id, label: "はい", style: "elbow" });
  d.edges.push({ id: uid("e"), from: dec.id, to: no.id, label: "いいえ", style: "elbow" });
  return { doc: d, newId: dec.id };
}

// ---------- 手動接続 ----------
export const EDGE_LABEL_PRESETS = ["はい", "いいえ", "対策後", "再確認", "OK", "NG"];
export const SIDE_OPTIONS: { id: EdgeSide; label: string }[] = [
  { id: "auto", label: "自動" },
  { id: "top", label: "上" },
  { id: "bottom", label: "下" },
  { id: "left", label: "左" },
  { id: "right", label: "右" },
];

type ResolvedSide = Exclude<EdgeSide, "auto">;

/** 回転を考慮した辺中点（回転後の実座標） */
export function rotatedAnchor(node: FlowNode, side: ResolvedSide): Pt {
  const a = edgeAnchor(node, side);
  if (!node.rotation) return a;
  return rotatePoint(a, { x: node.x + node.w / 2, y: node.y + node.h / 2 }, node.rotation);
}

/** 回転を考慮した辺の法線方向 */
export function rotatedNormal(node: FlowNode, side: ResolvedSide): Pt {
  const base: Record<ResolvedSide, Pt> = {
    top: { x: 0, y: -1 },
    bottom: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
  };
  const n = base[side];
  if (!node.rotation) return n;
  const rad = (node.rotation * Math.PI) / 180;
  return { x: n.x * Math.cos(rad) - n.y * Math.sin(rad), y: n.x * Math.sin(rad) + n.y * Math.cos(rad) };
}

/** 回転したノードの辺中点に近いか（タップが辺近くなら明示指定） */
export function explicitSideNear(node: FlowNode, tap: Pt | undefined, threshold = 44): EdgeSide {
  if (!tap) return "auto";
  const sides: ResolvedSide[] = ["top", "bottom", "left", "right"];
  let best: ResolvedSide | null = null;
  let bestD = threshold;
  for (const s of sides) {
    const a = rotatedAnchor(node, s);
    const d = Math.hypot(tap.x - a.x, tap.y - a.y);
    if (d <= bestD) {
      bestD = d;
      best = s;
    }
  }
  return best ?? "auto";
}

/**
 * 手動接続で辺を作る。自己接続と同一方向の重複は作らない（逆向きは許可）。
 * タップ位置が辺中点に近い場合だけその辺を明示指定し、それ以外は auto（位置関係で自動追従）。
 */
export function opAddEdge(
  doc: FlowDoc,
  fromId: string,
  toId: string,
  toTap?: Pt,
  fromTap?: Pt
): { doc: FlowDoc; edgeId: string; error?: string; existingId?: string } {
  const d = cloneDoc(doc);
  const a = d.nodes.find((n) => n.id === fromId);
  const b = d.nodes.find((n) => n.id === toId);
  if (!a || !b) return { doc: d, edgeId: "", error: "ノードが見つかりませんでした" };
  if (fromId === toId) return { doc: d, edgeId: "", error: "同じノード同士はつなげません" };
  const dup = d.edges.find((e) => e.from === fromId && e.to === toId);
  if (dup) return { doc: d, edgeId: "", error: "すでに同じ向きの線があります", existingId: dup.id };
  const edge: FlowEdge = {
    id: uid("e"),
    from: fromId,
    to: toId,
    label: "",
    style: "elbow",
    fromSide: explicitSideNear(a, fromTap),
    toSide: explicitSideNear(b, toTap),
  };
  d.edges.push(edge);
  return { doc: d, edgeId: edge.id };
}

export function opUpdateEdge(doc: FlowDoc, edgeId: string, patch: Partial<FlowEdge>): FlowDoc {
  const d = cloneDoc(doc);
  const e = d.edges.find((x) => x.id === edgeId);
  if (e) Object.assign(e, patch);
  return d;
}

/** 線だけを外す（ノードは消さない） */
export function opDeleteEdge(doc: FlowDoc, edgeId: string): FlowDoc {
  const d = cloneDoc(doc);
  d.edges = d.edges.filter((e) => e.id !== edgeId);
  return d;
}

/** 方向反転（from/to と接続辺を入れ替える） */
export function opReverseEdge(doc: FlowDoc, edgeId: string): { doc: FlowDoc; error?: string } {
  const d = cloneDoc(doc);
  const e = d.edges.find((x) => x.id === edgeId);
  if (!e) return { doc: d, error: "線が見つかりませんでした" };
  const dup = d.edges.find((x) => x.id !== edgeId && x.from === e.to && x.to === e.from);
  if (dup) return { doc: d, error: "逆向きの線がすでにあるため反転できません" };
  const from = e.from;
  e.from = e.to;
  e.to = from;
  const fs = e.fromSide;
  e.fromSide = e.toSide;
  e.toSide = fs;
  return { doc: d };
}

/** 端点のつなぎ替え。反対側と同一ノード・同一方向の重複は付け替えない。吸着した辺を明示保存する。 */
export function opRewireEdge(
  doc: FlowDoc,
  edgeId: string,
  end: "from" | "to",
  newNodeId: string,
  tap?: Pt,
  snapSide?: ResolvedSide | null
): { doc: FlowDoc; error?: string } {
  const d = cloneDoc(doc);
  const e = d.edges.find((x) => x.id === edgeId);
  if (!e) return { doc: d, error: "線が見つかりませんでした" };
  const otherId = end === "from" ? e.to : e.from;
  if (newNodeId === otherId) return { doc: d, error: "反対側と同じノードにはつなげません" };
  const newFrom = end === "from" ? newNodeId : e.from;
  const newTo = end === "to" ? newNodeId : e.to;
  const dup = d.edges.find((x) => x.id !== edgeId && x.from === newFrom && x.to === newTo);
  if (dup) return { doc: d, error: "すでに同じ向きの線があります" };
  const target = d.nodes.find((n) => n.id === newNodeId);
  const other = d.nodes.find((n) => n.id === otherId);
  if (!target || !other) return { doc: d, error: "ノードが見つかりませんでした" };
  const side: ResolvedSide =
    snapSide ??
    (tap
      ? nearestSide(target, tap)
      : nearestSide(target, { x: other.x + other.w / 2, y: other.y + other.h / 2 }));
  if (end === "from") {
    e.from = newNodeId;
    e.fromSide = side;
  } else {
    e.to = newNodeId;
    e.toSide = side;
  }
  return { doc: d };
}

export function opPlaceStamp(
  doc: FlowDoc,
  item: StampItem,
  x: number,
  y: number,
  badgeOf: string | null,
  layerId?: string
): { doc: FlowDoc; newId: string } {
  const d = cloneDoc(doc);
  const el: StampEl = {
    id: uid("s"),
    stampId: item.id,
    name: item.name,
    svg: item.svg,
    x,
    y,
    w: badgeOf ? 60 : 96,
    h: badgeOf ? 60 : 96,
    badgeOf,
    layerId: layerId || (doc.layers?.[0]?.id ?? "L1"),
  };
  d.stamps.push(el);
  return { doc: d, newId: el.id };
}

// ---------- 回転対応の配線（UI描画用） ----------
function cubic(p0: Pt, c1: Pt, c2: Pt, p1: Pt, t: number): Pt {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p1.x,
    y: u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p1.y,
  };
}

/** routeEdge の回転対応版。回転していない場合は土台の routeEdge をそのまま使う。 */
export function routeUi(a: FlowNode, b: FlowNode, style: FlowEdge["style"], sides?: { fromSide?: EdgeSide; toSide?: EdgeSide }): RouteResult {
  if (!a.rotation && !b.rotation) return routeEdge(a, b, style, sides);
  const { fromSide, toSide } = resolveSides(a, b, sides?.fromSide, sides?.toSide);
  const p1 = rotatedAnchor(a, fromSide);
  const p2 = rotatedAnchor(b, toSide);
  if (style === "straight") {
    return { pts: [p1, p2], label: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }, fromSide, toSide };
  }
  const n1 = rotatedNormal(a, fromSide);
  const n2 = rotatedNormal(b, toSide);
  if (style === "curve") {
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const d = Math.max(40, dist * 0.35);
    const c1 = { x: p1.x + n1.x * d, y: p1.y + n1.y * d };
    const c2 = { x: p2.x + n2.x * d, y: p2.y + n2.y * d };
    const pts: Pt[] = [];
    for (let i = 0; i <= 16; i++) pts.push(cubic(p1, c1, c2, p2, i / 16));
    return { pts, label: cubic(p1, c1, c2, p2, 0.5), fromSide, toSide };
  }
  const stub = 26;
  const q1 = { x: p1.x + n1.x * stub, y: p1.y + n1.y * stub };
  const q2 = { x: p2.x + n2.x * stub, y: p2.y + n2.y * stub };
  const horiz1 = Math.abs(n1.x) >= Math.abs(n1.y);
  const pts: Pt[] = horiz1
    ? [p1, q1, { x: (q1.x + q2.x) / 2, y: q1.y }, { x: (q1.x + q2.x) / 2, y: q2.y }, q2, p2]
    : [p1, q1, { x: q1.x, y: (q1.y + q2.y) / 2 }, { x: q2.x, y: (q1.y + q2.y) / 2 }, q2, p2];
  const label = { x: (pts[2].x + pts[3].x) / 2, y: (pts[2].y + pts[3].y) / 2 };
  return { pts, label, fromSide, toSide };
}

export function edgePathD(pts: Pt[], style: FlowEdge["style"]): string {
  return style === "curve" ? curvePath(pts) : roundedPath(pts);
}

// ---------- 要素の外接矩形・移動・スケール ----------
export interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 回転を除いた素の外接矩形 */
export function rawBoundsOfElement(el: DrawEl): Bounds {
  const b = elementBounds({ ...el, rotation: 0 });
  return b;
}

export function itemRawBounds(doc: FlowDoc, ref: ItemRef): Bounds | null {
  if (ref.kind === "node") {
    const n = doc.nodes.find((x) => x.id === ref.id);
    return n ? { x: n.x, y: n.y, w: n.w, h: n.h } : null;
  }
  if (ref.kind === "stamp") {
    const s = doc.stamps.find((x) => x.id === ref.id);
    return s ? { x: s.x, y: s.y, w: s.w, h: s.h } : null;
  }
  if (ref.kind === "element") {
    const el = (doc.elements || []).find((x) => x.id === ref.id);
    return el ? rawBoundsOfElement(el) : null;
  }
  return null;
}

/** 回転を含む軸平行外接矩形（整列・範囲選択用） */
export function itemAabb(doc: FlowDoc, ref: ItemRef): Bounds | null {
  const b = itemRawBounds(doc, ref);
  if (!b) return null;
  const rot = itemRotation(doc, ref);
  if (!rot) return b;
  const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const corners = [
    { x: b.x, y: b.y },
    { x: b.x + b.w, y: b.y },
    { x: b.x + b.w, y: b.y + b.h },
    { x: b.x, y: b.y + b.h },
  ].map((p) => rotatePoint(p, c, rot));
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

export function itemRotation(doc: FlowDoc, ref: ItemRef): number {
  if (ref.kind === "node") return doc.nodes.find((x) => x.id === ref.id)?.rotation || 0;
  if (ref.kind === "stamp") return doc.stamps.find((x) => x.id === ref.id)?.rotation || 0;
  if (ref.kind === "element") return (doc.elements || []).find((x) => x.id === ref.id)?.rotation || 0;
  return 0;
}

export function itemLayerId(doc: FlowDoc, ref: ItemRef): string {
  const first = doc.layers?.[0]?.id || "L1";
  if (ref.kind === "node") return doc.nodes.find((x) => x.id === ref.id)?.layerId || first;
  if (ref.kind === "stamp") return doc.stamps.find((x) => x.id === ref.id)?.layerId || first;
  if (ref.kind === "element") return (doc.elements || []).find((x) => x.id === ref.id)?.layerId || first;
  if (ref.kind === "edge") {
    const e = doc.edges.find((x) => x.id === ref.id);
    const a = e ? doc.nodes.find((n) => n.id === e.from) : null;
    return a?.layerId || first;
  }
  return first;
}

export function moveElementBy(el: DrawEl, dx: number, dy: number): void {
  el.x += dx;
  el.y += dy;
  if (el.points) el.points = el.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
  if (typeof el.x1 === "number") el.x1 += dx;
  if (typeof el.y1 === "number") el.y1 += dy;
  if (typeof el.x2 === "number") el.x2 += dx;
  if (typeof el.y2 === "number") el.y2 += dy;
}

export function moveItemBy(doc: FlowDoc, ref: ItemRef, dx: number, dy: number): void {
  if (ref.kind === "node") {
    const n = doc.nodes.find((x) => x.id === ref.id);
    if (n) {
      n.x += dx;
      n.y += dy;
    }
  } else if (ref.kind === "stamp") {
    const s = doc.stamps.find((x) => x.id === ref.id);
    if (s) {
      s.x += dx;
      s.y += dy;
    }
  } else if (ref.kind === "element") {
    const el = (doc.elements || []).find((x) => x.id === ref.id);
    if (el) moveElementBy(el, dx, dy);
  }
}

/** 要素を新しい外接矩形へスケールする（points系は全体スケール） */
export function scaleElementTo(el: DrawEl, nb: Bounds): void {
  const ob = rawBoundsOfElement(el);
  const sx = ob.w > 0.001 ? nb.w / ob.w : 1;
  const sy = ob.h > 0.001 ? nb.h / ob.h : 1;
  const tx = (x: number) => nb.x + (x - ob.x) * sx;
  const ty = (y: number) => nb.y + (y - ob.y) * sy;
  if (el.points && el.points.length) {
    el.points = el.points.map((p) => ({ x: tx(p.x), y: ty(p.y) }));
  }
  if (typeof el.x1 === "number") {
    el.x1 = tx(el.x1);
    el.y1 = ty(el.y1 ?? ob.y);
    el.x2 = tx(el.x2 ?? ob.x + ob.w);
    el.y2 = ty(el.y2 ?? ob.y + ob.h);
  }
  el.x = nb.x;
  el.y = nb.y;
  el.w = nb.w;
  el.h = nb.h;
}

export function scaleItemTo(doc: FlowDoc, ref: ItemRef, nb: Bounds): void {
  if (ref.kind === "node") {
    const n = doc.nodes.find((x) => x.id === ref.id);
    if (n) {
      n.x = nb.x;
      n.y = nb.y;
      n.w = Math.max(60, nb.w);
      n.h = Math.max(30, nb.h);
    }
  } else if (ref.kind === "stamp") {
    const s = doc.stamps.find((x) => x.id === ref.id);
    if (s) {
      s.x = nb.x;
      s.y = nb.y;
      s.w = Math.max(24, nb.w);
      s.h = Math.max(24, nb.h);
    }
  } else if (ref.kind === "element") {
    const el = (doc.elements || []).find((x) => x.id === ref.id);
    if (el) scaleElementTo(el, nb);
  }
}

export function setItemRotation(doc: FlowDoc, ref: ItemRef, deg: number): void {
  const v = ((Math.round(deg) % 360) + 360) % 360;
  if (ref.kind === "node") {
    const n = doc.nodes.find((x) => x.id === ref.id);
    if (n) n.rotation = v;
  } else if (ref.kind === "stamp") {
    const s = doc.stamps.find((x) => x.id === ref.id);
    if (s) s.rotation = v;
  } else if (ref.kind === "element") {
    const el = (doc.elements || []).find((x) => x.id === ref.id);
    if (el) el.rotation = v;
  }
}

/** 選択アイテムを削除する（ノード削除時は接続エッジ・バッジも削除、工程は連動解除のみ） */
export function deleteItems(docIn: FlowDoc, refs: ItemRef[]): FlowDoc {
  const d = cloneDoc(docIn);
  const nodeIds = new Set(refs.filter((r) => r.kind === "node").map((r) => r.id));
  const elIds = new Set(refs.filter((r) => r.kind === "element").map((r) => r.id));
  const stampIds = new Set(refs.filter((r) => r.kind === "stamp").map((r) => r.id));
  const edgeIds = new Set(refs.filter((r) => r.kind === "edge").map((r) => r.id));
  d.nodes = d.nodes.filter((n) => !nodeIds.has(n.id));
  d.edges = d.edges.filter((e) => !edgeIds.has(e.id) && !nodeIds.has(e.from) && !nodeIds.has(e.to));
  d.stamps = d.stamps.filter((s) => !stampIds.has(s.id) && !(s.badgeOf && nodeIds.has(s.badgeOf)));
  d.elements = (d.elements || []).filter((el) => !elIds.has(el.id));
  d.tasks = (d.tasks || []).map((t) => (t.nodeId && nodeIds.has(t.nodeId) ? { ...t, nodeId: undefined } : t));
  return d;
}

export interface ClipboardData {
  nodes: FlowNode[];
  elements: DrawEl[];
  stamps: StampEl[];
  edges: FlowEdge[];
}

export function buildClipboard(doc: FlowDoc, refs: ItemRef[]): ClipboardData {
  const nodeIds = new Set(refs.filter((r) => r.kind === "node").map((r) => r.id));
  const nodes = doc.nodes.filter((n) => nodeIds.has(n.id)).map((n) => ({ ...n }));
  const elements = (doc.elements || [])
    .filter((el) => refs.some((r) => r.kind === "element" && r.id === el.id))
    .map((el) => JSON.parse(JSON.stringify(el)) as DrawEl);
  const stamps = doc.stamps
    .filter((s) => refs.some((r) => r.kind === "stamp" && r.id === s.id) || (s.badgeOf && nodeIds.has(s.badgeOf)))
    .map((s) => ({ ...s }));
  const edges = doc.edges
    .filter((e) => nodeIds.has(e.from) && nodeIds.has(e.to))
    .map((e) => ({ ...e }));
  return { nodes, elements, stamps, edges };
}

/** クリップボードを貼り付ける（少しずらして配置。ノード間エッジも複製） */
export function pasteClipboard(docIn: FlowDoc, clip: ClipboardData, offset: number): { doc: FlowDoc; refs: ItemRef[] } {
  const d = cloneDoc(docIn);
  d.elements = d.elements || [];
  const idMap = new Map<string, string>();
  const refs: ItemRef[] = [];
  for (const n of clip.nodes) {
    const id = uid("n");
    idMap.set(n.id, id);
    d.nodes.push({ ...n, id, x: n.x + offset, y: n.y + offset, parentId: n.parentId && idMap.has(n.parentId) ? idMap.get(n.parentId)! : n.parentId });
    refs.push({ kind: "node", id });
  }
  for (const el of clip.elements) {
    const copy = JSON.parse(JSON.stringify(el)) as DrawEl;
    copy.id = uid("el");
    moveElementBy(copy, offset, offset);
    d.elements.push(copy);
    refs.push({ kind: "element", id: copy.id });
  }
  for (const s of clip.stamps) {
    const id = uid("s");
    const badgeOf = s.badgeOf && idMap.has(s.badgeOf) ? idMap.get(s.badgeOf)! : null;
    d.stamps.push({ ...s, id, x: s.x + offset, y: s.y + offset, badgeOf });
    if (!badgeOf) refs.push({ kind: "stamp", id });
  }
  for (const e of clip.edges) {
    const from = idMap.get(e.from);
    const to = idMap.get(e.to);
    if (from && to) d.edges.push({ ...e, id: uid("e"), from, to });
  }
  return { doc: d, refs };
}

/** z順序変更（同種配列内での前後移動） */
export function reorderItem(docIn: FlowDoc, ref: ItemRef, dir: 1 | -1): FlowDoc {
  const d = cloneDoc(docIn);
  const swap = <T extends { id: string }>(arr: T[]) => {
    const i = arr.findIndex((x) => x.id === ref.id);
    if (i < 0) return;
    const j = i + dir;
    if (j < 0 || j >= arr.length) return;
    const [it] = arr.splice(i, 1);
    arr.splice(j, 0, it);
  };
  if (ref.kind === "node") swap(d.nodes);
  else if (ref.kind === "stamp") swap(d.stamps);
  else if (ref.kind === "element") swap(d.elements || []);
  return d;
}

/** ペンの点列簡略化（距離フィルタ＋簡易Douglas-Peucker） */
export function simplifyPoints(pts: Pt[], epsilon = 2.2): Pt[] {
  if (pts.length < 3) return pts;
  const distToSeg = (p: Pt, a: Pt, b: Pt) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy || 1;
    let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
  };
  const rec = (list: Pt[]): Pt[] => {
    if (list.length < 3) return list;
    const a = list[0];
    const b = list[list.length - 1];
    let maxD = 0;
    let maxI = 0;
    for (let i = 1; i < list.length - 1; i++) {
      const d = distToSeg(list[i], a, b);
      if (d > maxD) {
        maxD = d;
        maxI = i;
      }
    }
    if (maxD <= epsilon) return [a, b];
    return [...rec(list.slice(0, maxI + 1)).slice(0, -1), ...rec(list.slice(maxI))];
  };
  return rec(pts);
}

/** 描画要素を含む見本図（スクリーンショット・動作確認用） */
export function buildShowcaseDoc(): FlowDoc {
  const L1 = "L1";
  const L2 = "L2";
  const a = newNode({ x: 380, y: 60, text: "作業開始", shape: "terminator", preset: "blue", layerId: L1 });
  const b = newNode({ x: 360, y: 200, w: 280, h: 110, text: "条件はそろっているか", shape: "decision", preset: "standard", layerId: L1, textAlign: "mc" });
  const c = newNode({ x: 640, y: 380, text: "作業実施", shape: "process", preset: "safe", layerId: L1, rotation: 0, textAlign: "ml", fontSize: 18 });
  const els: DrawEl[] = [
    newDrawEl("rect", { x: 80, y: 420, w: 260, h: 150, color: "#1d4ed8", fillColor: "#dbeafe", fillOpacity: 60, layerId: L1 }),
    newDrawEl("circle", { x: 120, y: 610, w: 150, h: 150, color: "#047857", fillColor: "#d1fae5", fillOpacity: 70, layerId: L1 }),
    newDrawEl("hatch", { x: 380, y: 620, w: 260, h: 150, hatchPattern: "cross", hatchSpacing: 16, color: "#64748b", layerId: L2 }),
    newDrawEl("table", {
      x: 80,
      y: 820,
      w: 420,
      h: 150,
      rows: 3,
      cols: 3,
      cells: [
        ["項目", "基準値", "実測"],
        ["かぶり", "40", "42"],
        ["合計", "=SUM(B2:B2)", "=SUM(C2:C2)"],
      ],
      headerBgColor: "#dbeafe",
      layerId: L1,
    }),
    newDrawEl("dimension", { x1: 80, y1: 1020, x2: 500, y2: 1020, offset: 44, dimText: "", layerId: L1 }),
    newDrawEl("leader", {
      points: [
        { x: 210, y: 490 },
        { x: 420, y: 430 },
        { x: 560, y: 430 },
      ],
      text: "確認箇所",
      layerId: L1,
    }),
    newDrawEl("cloud", { x: 620, y: 560, w: 280, h: 150, color: "#dc2626", layerId: L2 }),
    newDrawEl("text", { x: 640, y: 760, w: 260, h: 44, text: "変更箇所メモ", fontSize: 22, fontBold: true, color: "#dc2626", layerId: L1 }),
    newDrawEl("arrow", { x1: 300, y1: 660, x2: 620, y2: 660, color: "#b45309", layerId: L1 }),
    newDrawEl("polygon", {
      points: [
        { x: 760, y: 820 },
        { x: 900, y: 960 },
        { x: 640, y: 960 },
      ],
      color: "#6d28d9",
      fillColor: "#ede9fe",
      fillOpacity: 80,
      layerId: L1,
    }),
  ];
  return normalizeDoc({
    id: uid("doc"),
    title: "作図見本（図形・表・寸法・ハッチ）",
    updatedAt: Date.now(),
    nodes: [a, b, c],
    edges: [
      { id: uid("e"), from: a.id, to: b.id, label: "", style: "elbow" },
      { id: uid("e"), from: b.id, to: c.id, label: "はい", style: "elbow", fromSide: "right", toSide: "top" },
    ],
    stamps: [],
    tasks: [],
    elements: els,
    layers: [
      { id: L1, name: "作図", visible: true },
      { id: L2, name: "注記", visible: true },
    ],
    paper: { size: "a4", orient: "portrait", showFrame: true },
  });
}

/** 自動操作確認用の最小図（ノード3つ・線なし） */
export function buildAutoTestDoc(): FlowDoc {
  const a = newNode({ x: 120, y: 140, text: "工程A", shape: "process", preset: "blue" });
  const b = newNode({ x: 120, y: 360, text: "工程B", shape: "process", preset: "standard" });
  const c = newNode({ x: 560, y: 360, text: "工程C", shape: "process", preset: "safe" });
  return normalizeDoc({
    id: uid("doc"),
    title: "自動確認用",
    updatedAt: Date.now(),
    nodes: [a, b, c],
    edges: [],
    stamps: [],
    tasks: [],
  });
}
