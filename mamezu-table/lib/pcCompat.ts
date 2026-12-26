// PC版（mamezu_studio.html）とのデータ互換
// PC形式: { sheets: [{ id, title, paperSize, paperBg, objects: [...] }] }
// スマホ版は書き出し時に objects へ変換し、あわせて sheet.mobile（version 2）にスマホ用データを同梱する。
// PC版は未知のキーを保持したまま保存するため、スマホ→PC→スマホの往復で情報が失われない。
// 同梱データがないPC形式JSONは objects から変換取り込みする（自由描画要素は DrawEl へ、
// 変換できない type は foreign へ保持して再出力時に末尾へ戻す）。
import {
  COLOR_PRESETS,
  normalizeDoc,
  uid,
  type DrawEl,
  type FlowDoc,
  type FlowNode,
  type PaperSetting,
  type ShapeType,
} from "./types";
import { approxTextWidth, dimensionLinePoints, elementBounds, nearestSide, routeEdge, wrapText } from "./geometry";
import { KY_STAMPS, BUILTIN_STAMPS } from "./stamps";
import { buildNetwork, scheduleToPcObjects, todayStr } from "./schedule";
import { normalizeCells } from "./table";
import { elDateText, stickyPreset } from "./stickyDate";

type Obj = Record<string, unknown>;

export interface ConvertReport {
  converted: Record<string, number>; // 種別ごとの変換件数
  skipped: { type: string; count: number }[]; // 変換できなかった種別と件数
  notes: string[]; // 近似・保持に関する注記
}

function emptyReport(): ConvertReport {
  return { converted: {}, skipped: [], notes: [] };
}

function bump(report: ConvertReport, key: string): void {
  report.converted[key] = (report.converted[key] || 0) + 1;
}

function addSkipped(report: ConvertReport, type: string): void {
  const found = report.skipped.find((s) => s.type === type);
  if (found) found.count += 1;
  else report.skipped.push({ type, count: 1 });
}

const num = (v: unknown, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const r1 = (v: number): number => Math.round(v * 10) / 10;

// ---------- 線種・ハッチ・矢印の対応表 ----------

function pcLineStyleToMobile(pc: string, dashPattern?: string): DrawEl["lineStyle"] {
  if (dashPattern === "dot_m") return "dotted";
  if (pc === "dashed" || pc === "dashdot" || pc === "dashdot2") return "dashed";
  if (pc === "dotted") return "dotted";
  return "solid";
}

function mobileLineStyleToPc(el: DrawEl): { lineStyle: string; dashPattern?: string } {
  if (el.pcLineStyle && pcLineStyleToMobile(el.pcLineStyle) === el.lineStyle) {
    return { lineStyle: el.pcLineStyle };
  }
  if (el.lineStyle === "dotted") return { lineStyle: "dashed", dashPattern: "dot_m" };
  return { lineStyle: el.lineStyle };
}

function pcHatchToMobile(pc: string): NonNullable<DrawEl["hatchPattern"]> {
  switch (pc) {
    case "cross":
    case "grid":
      return "cross";
    case "horiz":
      return "horizontal";
    case "vert":
      return "vertical";
    case "dots":
    case "concrete":
    case "gravel":
      return "dots";
    default:
      return "diag";
  }
}

function mobileHatchToPc(el: DrawEl): string {
  if (el.pcHatchPattern && pcHatchToMobile(el.pcHatchPattern) === el.hatchPattern) return el.pcHatchPattern;
  switch (el.hatchPattern) {
    case "cross":
      return "cross";
    case "dots":
      return "dots";
    case "horizontal":
      return "horiz";
    case "vertical":
      return "vert";
    default:
      return "diag45";
  }
}

function pcArrowToBool(v: unknown, fallback: boolean): boolean {
  if (typeof v === "string") return v !== "none" && v !== "";
  return fallback;
}

function mobileArrowToPc(on: boolean | undefined, pcVal?: string): string {
  if (pcVal && pcArrowToBool(pcVal, false) === !!on) return pcVal;
  return on ? "filled" : "none";
}

// ---------- スマホ → PC ----------

function nodeTextObjects(n: FlowNode): Obj[] {
  const preset = COLOR_PRESETS[n.preset] || COLOR_PRESETS.standard;
  const textColor = preset.text === "#ffffff" ? "#0f172a" : preset.text;
  const objs: Obj[] = [];
  const rot = n.rotation ? { rotation: n.rotation } : {};
  if (n.shape === "card2") {
    const fs = 16;
    const titleW = approxTextWidth(n.text, fs);
    if (n.text) {
      objs.push({
        type: "text",
        x: Math.round(n.x + n.w / 2 - titleW / 2),
        y: Math.round(n.y + 22),
        text: n.text,
        color: textColor,
        fontSize: fs,
        fontBold: true,
        textBoxStyle: "none",
        opacity: 100,
        ...rot,
      });
    }
    if (n.subText) {
      const sfs = 15;
      const lines = wrapText(n.subText, n.w - 20, sfs);
      const approxW = Math.max(...lines.map((l) => approxTextWidth(l, sfs)), 10);
      const bodyCy = n.y + 32 + (n.h - 32) / 2;
      const startY = bodyCy - ((lines.length - 1) * sfs * 1.25) / 2 + 5;
      objs.push({
        type: "text",
        x: Math.round(n.x + n.w / 2 - approxW / 2),
        y: Math.round(startY),
        text: lines.join("\n"),
        color: textColor,
        fontSize: sfs,
        fontBold: false,
        textBoxStyle: "none",
        opacity: 100,
        ...rot,
      });
    }
    return objs;
  }
  if (!n.text) return objs;
  const fs = n.fontSize ?? 19;
  const align = n.textAlign ?? "mc";
  const maxW = n.shape === "decision" ? n.w * 0.55 : n.w - 20;
  const lines = wrapText(n.text, maxW, fs);
  const textW = Math.max(...lines.map((l) => approxTextWidth(l, fs)), 10);
  const hz = align[1];
  const vt = align[0];
  const pcX = hz === "l" ? n.x + 10 : hz === "r" ? n.x + n.w - 10 - textW : n.x + n.w / 2 - textW / 2;
  const blockH = (lines.length - 1) * fs * 1.25;
  const base1 =
    vt === "t"
      ? n.y + 8 + fs * 0.9
      : vt === "b"
        ? n.y + n.h - 8 - blockH - fs * 0.25
        : n.y + n.h / 2 - blockH / 2 + fs * 0.35;
  objs.push({
    type: "text",
    x: Math.round(pcX),
    y: Math.round(base1),
    text: lines.join("\n"),
    color: textColor,
    fontSize: fs,
    fontBold: true,
    textBoxStyle: "none",
    opacity: 100,
    ...rot,
  });
  return objs;
}

function nodeToObjects(n: FlowNode): Obj[] {
  const preset = COLOR_PRESETS[n.preset] || COLOR_PRESETS.standard;
  const col = preset.stroke;
  const fillTint = n.fillOpacity > 0 && n.shape !== "text";
  const objs: Obj[] = [];
  const base: Obj = { color: col, strokeWidth: 3.5, lineStyle: "solid", opacity: 100 };
  if (n.rotation) base.rotation = n.rotation;
  const cx = n.x + n.w / 2;
  const cy = n.y + n.h / 2;
  switch (n.shape) {
    case "decision":
      objs.push({ ...base, type: "polygon", fillTint, points: [{ x: cx, y: n.y }, { x: n.x + n.w, y: cy }, { x: cx, y: n.y + n.h }, { x: n.x, y: cy }] });
      break;
    case "connector":
      objs.push({ ...base, type: "circle", x: n.x, y: n.y, w: n.w, h: n.h, fillTint });
      break;
    case "database":
      objs.push({ ...base, type: "circle", x: n.x, y: n.y, w: n.w, h: n.h, fillTint });
      break;
    case "input": {
      const s = Math.min(24, n.w * 0.14);
      objs.push({ ...base, type: "polygon", fillTint, points: [{ x: n.x + s, y: n.y }, { x: n.x + n.w, y: n.y }, { x: n.x + n.w - s, y: n.y + n.h }, { x: n.x, y: n.y + n.h }] });
      break;
    }
    case "preparation": {
      const s = Math.min(22, n.w * 0.12);
      objs.push({ ...base, type: "polygon", fillTint, points: [{ x: n.x + s, y: n.y }, { x: n.x + n.w - s, y: n.y }, { x: n.x + n.w, y: cy }, { x: n.x + n.w - s, y: n.y + n.h }, { x: n.x + s, y: n.y + n.h }, { x: n.x, y: cy }] });
      break;
    }
    case "manual": {
      const s = Math.min(20, n.w * 0.1);
      objs.push({ ...base, type: "polygon", fillTint, points: [{ x: n.x, y: n.y + s }, { x: n.x + n.w, y: n.y }, { x: n.x + n.w, y: n.y + n.h }, { x: n.x, y: n.y + n.h }] });
      break;
    }
    case "document":
      objs.push({ ...base, type: "polygon", fillTint, points: [{ x: n.x, y: n.y }, { x: n.x + n.w, y: n.y }, { x: n.x + n.w, y: n.y + n.h - 8 }, { x: cx, y: n.y + n.h + 4 }, { x: n.x, y: n.y + n.h - 8 }] });
      break;
    case "text":
      break;
    default:
      objs.push({ ...base, type: "rect", x: n.x, y: n.y, w: n.w, h: n.h, fillTint });
  }
  objs.push(...nodeTextObjects(n));
  if (n.okng) {
    objs.push({
      type: "text",
      x: Math.round(n.x + n.w - 44),
      y: Math.round(n.y + 4),
      text: n.okng === "ok" ? "○OK" : "×NG",
      color: n.okng === "ok" ? "#059669" : "#dc2626",
      fontSize: 17,
      fontBold: true,
      textBoxStyle: "solid",
      opacity: 100,
    });
  }
  return objs;
}

function elementCommon(el: DrawEl): Obj {
  const ls = mobileLineStyleToPc(el);
  const o: Obj = {
    color: el.color,
    strokeWidth: el.strokeWidth,
    lineStyle: ls.lineStyle,
    opacity: el.opacity ?? 100,
  };
  if (ls.dashPattern) o.dashPattern = ls.dashPattern;
  if (el.rotation) o.rotation = el.rotation;
  if (el.flipX) o.flipX = true;
  if (el.flipY) o.flipY = true;
  return o;
}

function elementFill(el: DrawEl): Obj {
  const o: Obj = { fillTint: !!el.fillColor && el.fillOpacity > 0 };
  if (el.fillColor) {
    o.fillColor = el.fillColor;
    o.fillOpacity = el.fillOpacity;
  }
  return o;
}

function elementToObject(el: DrawEl, report: ConvertReport): Obj | null {
  const common = elementCommon(el);
  const x = r1(Math.min(el.x, el.x + el.w));
  const y = r1(Math.min(el.y, el.y + el.h));
  const w = r1(Math.abs(el.w));
  const h = r1(Math.abs(el.h));
  switch (el.kind) {
    case "rect":
      return { ...common, type: "rect", x, y, w, h, ...elementFill(el) };
    case "circle":
      return { ...common, type: "circle", x, y, w, h, ...elementFill(el) };
    case "polygon": {
      const pts =
        el.points && el.points.length >= 2
          ? el.points
          : [
              { x, y },
              { x: x + w, y },
              { x: x + w, y: y + h },
              { x, y: y + h },
            ];
      return { ...common, type: "polygon", points: pts.map((p) => ({ x: r1(p.x), y: r1(p.y) })), ...elementFill(el) };
    }
    case "line":
    case "arrow":
      return {
        ...common,
        type: el.kind === "arrow" ? "arrow" : "line",
        x1: r1(el.x1 ?? el.x),
        y1: r1(el.y1 ?? el.y),
        x2: r1(el.x2 ?? el.x + el.w),
        y2: r1(el.y2 ?? el.y + el.h),
        arrowStart: mobileArrowToPc(el.arrowStart, el.pcArrowStart),
        arrowEnd: mobileArrowToPc(el.arrowEnd, el.pcArrowEnd),
      };
    case "polyline":
      if (!el.points || el.points.length < 2) return null;
      return {
        ...common,
        type: "polyline",
        points: el.points.map((p) => ({ x: r1(p.x), y: r1(p.y) })),
        arrowStart: mobileArrowToPc(el.arrowStart, el.pcArrowStart),
        arrowEnd: mobileArrowToPc(el.arrowEnd, el.pcArrowEnd),
      };
    case "pen":
      if (!el.points || !el.points.length) return null;
      return { ...common, type: "pen", points: el.points.map((p) => ({ x: r1(p.x), y: r1(p.y) })) };
    case "text": {
      const fs = el.fontSize ?? 20;
      const text = el.text ?? "";
      const lines = text.split("\n");
      const textW = Math.max(...lines.map((l) => approxTextWidth(l, fs)), 1);
      const align = el.textAlign ?? "tl";
      const hz = align[1];
      const vt = align[0];
      const pcX = hz === "l" ? el.x : hz === "r" ? el.x + el.w - textW : el.x + el.w / 2 - textW / 2;
      const blockH = (lines.length - 1) * fs * 1.25;
      const base1 = vt === "t" ? el.y + fs * 0.9 : vt === "b" ? el.y + el.h - blockH - fs * 0.25 : el.y + el.h / 2 - blockH / 2 + fs * 0.35;
      const o: Obj = {
        ...common,
        type: "text",
        x: Math.round(pcX),
        y: Math.round(base1),
        text,
        fontSize: fs,
        fontBold: el.fontBold === true,
        textBoxStyle: el.textBoxStyle || "none",
      };
      if (el.fontItalic) o.fontItalic = true;
      if (el.fontUnderline) o.fontUnderline = true;
      return o;
    }
    case "table": {
      const rows = Math.max(1, el.rows || el.cells?.length || 3);
      const cols = Math.max(1, el.cols || el.cells?.[0]?.length || 3);
      const o: Obj = {
        ...common,
        type: "table",
        x,
        y,
        w,
        h,
        rows,
        cols,
        cells: normalizeCells(el.cells, rows, cols).map((row, r) =>
          row.map((v, c) => {
            const ct = el.cellTypes?.[`${r}_${c}`];
            return ct?.kind === "check" ? `${ct.state === 1 ? "☑" : ct.state === 2 ? "⊘" : "□"}${v ? " " + v : ""}` : v;
          })
        ),
        headerBgColor: el.headerBgColor || "#e2e8f0",
        cellStyles: el.cellStyles || {},
      };
      if (el.headerColBgColor) o.headerColBgColor = el.headerColBgColor;
      if (el.tableBgColor) o.tableBgColor = el.tableBgColor;
      if (el.tableTextColor) o.tableTextColor = el.tableTextColor;
      if (el.tableBorderColor) o.tableBorderColor = el.tableBorderColor;
      const nonEqual = (rs?: number[]) => !!rs && rs.length > 1 && rs.some((v) => Math.abs(v - rs[0]) > 0.001);
      if (nonEqual(el.colWidths)) {
        o.colWidths = el.colWidths;
        report.notes.push("表の列幅比率はPC版では等分表示になります（比率は同梱データと追加フィールドで保持）");
      }
      if (nonEqual(el.rowHeights)) o.rowHeights = el.rowHeights;
      // 表入り版の詳細は追加フィールド＋sheet.mobile で保持（本体/PC版では標準表示）
      if (el.merges?.length) { o.merges = el.merges; report.notes.push(`表の結合${el.merges.length}件は本体・PC版では左上セルの値で表示され、表入り版で復元されます`); }
      if (el.cellTypes && Object.keys(el.cellTypes).length) { o.cellTypes = el.cellTypes; report.notes.push("チェック／リスト割り当ては本体・PC版では文字表示になり、表入り版で復元されます"); }
      if (el.tableBorders) { o.tableBorders = el.tableBorders; report.notes.push("罫線の太さ・線種は本体・PC版では標準表示になり、表入り版で復元されます"); }
      if (el.cellBorders && Object.keys(el.cellBorders).length) { o.cellBorders = el.cellBorders; report.notes.push("セルごとの個別罫線は本体・PC版では標準表示になり、表入り版で復元されます"); }
      return o;
    }
    case "dimension": {
      const { p1, p2 } = dimensionLinePoints(el);
      return {
        ...common,
        type: "dimension",
        x1: r1(p1.x),
        y1: r1(p1.y),
        x2: r1(p2.x),
        y2: r1(p2.y),
        text: el.dimText || "",
        dimExtStyle: el.dimExtStyle || "arrow_in",
        dimGuideStyle: el.dimGuideStyle || "short",
      };
    }
    case "leader": {
      const pts = el.points && el.points.length >= 2 ? el.points : null;
      if (!pts) return null;
      if (pts.length > 3) report.notes.push("引出線の折れ点が3点を超えるため、PC版では始点と棚開始点のみで近似しました");
      const tip = pts[0];
      const elbow = pts.length >= 3 ? pts[pts.length - 2] : pts[1];
      return {
        ...common,
        type: "leader",
        x1: r1(tip.x),
        y1: r1(tip.y),
        x2: r1(elbow.x),
        y2: r1(elbow.y),
        text: el.text || "確認箇所",
        arrowStart: mobileArrowToPc(el.arrowStart ?? true, el.pcArrowStart),
        arrowEnd: mobileArrowToPc(el.arrowEnd, el.pcArrowEnd),
      };
    }
    case "hatch":
      return { ...common, type: "hatch", x, y, w, h, hatchPattern: mobileHatchToPc(el) };
    case "cloud": {
      const b = el.points && el.points.length >= 3 ? elementBounds({ ...el, rotation: undefined }) : { x, y, w, h };
      return { ...common, type: "cloud", x: r1(b.x), y: r1(b.y), w: r1(b.w), h: r1(b.h), fillTint: false };
    }
    case "sticky": {
      // PC版に付箋はないため、色付き矩形＋文字の近似で出し、詳細は追加フィールドと sheet.mobile で保持する
      const preset = stickyPreset(el);
      report.notes.push("付箋は本体・PC版では色付き矩形で近似表示され、形状・色系統は表入り版で復元されます");
      return {
        ...common,
        type: "rect",
        x, y, w, h,
        fillTint: true,
        fillColor: preset.bg,
        fillOpacity: el.fillOpacity,
        color: preset.border,
        mobileKind: "sticky",
        text: el.text || "",
        fontSize: el.fontSize || 18,
        stickyShape: el.stickyShape || "rounded",
        stickyColor: el.stickyColor || "yellow",
        stickyWithDate: !!el.stickyWithDate,
        dateAuto: !!el.dateAuto,
        dateFixed: el.dateFixed || "",
        dateFormat: el.dateFormat || "yyyy/mm/dd",
      };
    }
    case "datestamp": {
      // PC版に日時スタンプはないため、丸／角＋日付文字の近似で出し、詳細は追加フィールドと sheet.mobile で保持する
      const round = (el.stampShape || "circle") === "circle" || el.stampShape === "double_circle";
      report.notes.push("日時スタンプは本体・PC版では枠と日付文字で近似表示され、自動更新・形式は表入り版で復元されます");
      return {
        ...common,
        type: round ? "circle" : "rect",
        x, y, w, h,
        ...elementFill(el),
        mobileKind: "datestamp",
        text: [el.stampTop, elDateText(el), el.stampBottom].filter(Boolean).join("\n"),
        fontSize: el.fontSize || 18,
        stampShape: el.stampShape || "double_circle",
        stampTop: el.stampTop || "",
        stampBottom: el.stampBottom || "",
        dateAuto: el.dateAuto !== false,
        dateFixed: el.dateFixed || "",
        dateFormat: el.dateFormat || "yyyy/mm/dd",
      };
    }
    default:
      return null;
  }
}

function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
}

const PC_STAMP_ID = /^[a-z]+(?:_[a-z]+)*_\d{3}$/;

function paperToPc(paper: PaperSetting, report: ConvertReport): string {
  if (paper.size === "a3") {
    report.notes.push("A3用紙はPC版にプリセットがないため、PC版では既定サイズで表示されます（paperSize値は保持されます）");
    return paper.orient === "landscape" ? "a3_h" : "a3_v";
  }
  if (paper.size === "free") return "a4_v";
  return paper.orient === "landscape" ? "a4_h" : "a4_v";
}

export function toPcSheetsWithReport(docIn: FlowDoc): { sheets: Obj[]; report: ConvertReport } {
  const report = emptyReport();
  const doc = normalizeDoc(docIn);
  const layers = doc.layers!;
  const visibleLayer = new Map(layers.map((l) => [l.id, l.visible]));
  const isVisible = (layerId?: string) => visibleLayer.get(layerId || layers[0].id) !== false;
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  const objects: Obj[] = [];
  let hiddenCount = 0;

  // レイヤー順（下→上）に、要素→コネクタ→ノード→スタンプの順で出す
  for (const layer of layers) {
    if (!layer.visible) {
      hiddenCount +=
        (doc.elements || []).filter((e) => e.layerId === layer.id).length +
        doc.nodes.filter((n) => n.layerId === layer.id).length +
        doc.stamps.filter((s) => s.layerId === layer.id).length;
      continue;
    }
    for (const el of doc.elements || []) {
      if (el.layerId !== layer.id) continue;
      const o = elementToObject(el, report);
      if (o) {
        objects.push(o);
        bump(report, el.kind);
      } else {
        addSkipped(report, el.kind);
      }
    }
    for (const e of doc.edges) {
      const a = byId.get(e.from);
      const b = byId.get(e.to);
      if (!a || !b) continue;
      if (a.layerId !== layer.id) continue;
      if (!isVisible(b.layerId)) continue;
      const { pts, label } = routeEdge(a, b, e.style, { fromSide: e.fromSide, toSide: e.toSide });
      objects.push({
        type: "polyline",
        points: pts.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })),
        color: "#0f172a",
        strokeWidth: 3,
        lineStyle: "solid",
        arrowStart: "none",
        arrowEnd: "filled",
        opacity: 100,
      });
      bump(report, "edge");
      if (e.label) {
        objects.push({
          type: "text",
          x: Math.round(label.x - 18),
          y: Math.round(label.y - 6),
          text: e.label,
          color: "#0f172a",
          fontSize: 16,
          fontBold: true,
          textBoxStyle: "solid",
          opacity: 100,
        });
      }
    }
    for (const n of doc.nodes) {
      if (n.layerId !== layer.id) continue;
      objects.push(...nodeToObjects(n));
      bump(report, "node");
    }
    for (const s of doc.stamps) {
      if (s.layerId !== layer.id) continue;
      let { x, y, w, h } = s;
      if (s.badgeOf) {
        const host = byId.get(s.badgeOf);
        if (host) {
          x = host.x + host.w - 30;
          y = host.y - 30;
          w = 60;
          h = 60;
        }
      }
      const rot = s.rotation ? { rotation: s.rotation } : {};
      if (PC_STAMP_ID.test(s.stampId)) {
        objects.push({ type: `stamp_${s.stampId}`, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), color: "#0f172a", strokeWidth: 3.5, opacity: 100, ...rot });
      } else {
        objects.push({ type: "image", x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), dataUrl: svgDataUrl(s.svg), opacity: 100, ...rot });
      }
      bump(report, "stamp");
    }
  }
  if (hiddenCount > 0) {
    report.notes.push(`非表示レイヤーの要素 ${hiddenCount}件はPC形式のobjectsへ出力せず、同梱データのみで保持しました`);
  }
  const tintApprox = (doc.elements || []).filter(
    (e) => e.fillColor && e.fillOpacity > 0 && e.fillColor.toLowerCase() !== e.color.toLowerCase() && isVisible(e.layerId)
  ).length;
  if (tintApprox > 0) {
    report.notes.push(`塗り色が線色と異なる要素 ${tintApprox}件は、PC版では線色の薄塗りで近似表示されます（正確な塗り色は同梱データで保持）`);
  }
  // ノードに連動する工程の期間・進捗をノード下へ文字で出す
  for (const t of doc.tasks || []) {
    if (!t.nodeId) continue;
    const host = byId.get(t.nodeId);
    if (!host || !isVisible(host.layerId)) continue;
    objects.push({
      mobileSchedule: true,
      type: "text",
      x: Math.round(host.x + host.w / 2 - 70),
      y: Math.round(host.y + host.h + 20),
      text: `${t.start.slice(5).replace("-", "/")}〜${t.end.slice(5).replace("-", "/")} ${t.progress}%`,
      color: "#475569",
      fontSize: 14,
      fontBold: true,
      textBoxStyle: "solid",
      opacity: 100,
    });
  }
  // 工程表・ネットワーク図（表＋バー図形＋丸・矢印）として図の下に追加する
  let outDoc = doc;
  const tasks = doc.tasks || [];
  if (tasks.length) {
    let maxY = 0;
    for (const n of doc.nodes) if (isVisible(n.layerId)) maxY = Math.max(maxY, n.y + n.h);
    for (const s of doc.stamps) if (isVisible(s.layerId)) maxY = Math.max(maxY, s.y + s.h);
    for (const el of doc.elements || []) if (isVisible(el.layerId)) maxY = Math.max(maxY, elementBounds(el).y + elementBounds(el).h);
    if (!doc.network?.events?.length || tasks.some((t) => !t.fromEvent || !t.toEvent)) {
      const built = buildNetwork(tasks, doc.network);
      outDoc = { ...doc, tasks: built.tasks, network: { events: built.events, dummies: built.dummies } };
    }
    objects.push(...scheduleToPcObjects(outDoc, maxY + 80, todayStr()));
  }
  // 変換できなかったPC objects（foreign）はそのまま末尾へ再出力する
  for (const f of doc.foreign || []) {
    const copy: Obj = { ...f };
    delete copy._img;
    objects.push(copy);
    bump(report, "foreign");
  }
  return {
    sheets: [
      {
        id: doc.id,
        title: doc.title,
        paperSize: paperToPc(doc.paper!, report),
        paperBg: "grid",
        objects,
        mobile: { version: 2, app: "mamezu-mobile", doc: outDoc },
      },
    ],
    report,
  };
}

export function toPcSheets(doc: FlowDoc): { sheets: Obj[] } {
  return { sheets: toPcSheetsWithReport(doc).sheets };
}

// ---------- PC → スマホ ----------

export interface ImportResult {
  doc: FlowDoc;
  skipped: number; // 変換できなかった要素の総数（foreign保持分を含む）
  viaMobileMeta: boolean;
  report: ConvertReport;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const v = parseInt(m[1], 16);
  return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255 };
}

function nearestPreset(color: string): { preset: string; exact: boolean } {
  const c = hexToRgb(color);
  if (!c) return { preset: "standard", exact: false };
  let best = "standard";
  let bestD = Infinity;
  for (const [id, p] of Object.entries(COLOR_PRESETS)) {
    const pc = hexToRgb(p.stroke);
    if (!pc) continue;
    const d = (c.r - pc.r) ** 2 + (c.g - pc.g) ** 2 + (c.b - pc.b) ** 2;
    if (d < bestD) {
      bestD = d;
      best = id;
    }
  }
  return { preset: best, exact: bestD === 0 };
}

type Pt = { x: number; y: number };

function boundsOf(o: Obj): { x: number; y: number; w: number; h: number } | null {
  if (typeof o.x === "number" && typeof o.w === "number") return { x: o.x as number, y: o.y as number, w: o.w as number, h: (o.h as number) || 60 };
  if (Array.isArray(o.points)) {
    const pts = o.points as Pt[];
    if (!pts.length) return null;
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }
  if (typeof o.x1 === "number" && typeof o.x2 === "number") {
    const x1 = o.x1 as number;
    const y1 = o.y1 as number;
    const x2 = o.x2 as number;
    const y2 = o.y2 as number;
    return { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
  }
  return null;
}

function normRect(b: { x: number; y: number; w: number; h: number }): { x: number; y: number; w: number; h: number } {
  return { x: Math.min(b.x, b.x + b.w), y: Math.min(b.y, b.y + b.h), w: Math.abs(b.w), h: Math.abs(b.h) };
}

/** polygon をノード形状として扱えるか判定する（扱えなければ null = DrawEl polygon） */
function classifyPolygon(pts: Pt[]): ShapeType | null {
  if (pts.length === 4) {
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const near = (v: number, t: number) => Math.abs(v - t) < 4;
    const diamond =
      pts.some((p) => near(p.x, cx) && near(p.y, minY)) &&
      pts.some((p) => near(p.x, cx) && near(p.y, maxY)) &&
      pts.some((p) => near(p.y, cy) && near(p.x, minX)) &&
      pts.some((p) => near(p.y, cy) && near(p.x, maxX));
    if (diamond) return "decision";
    const axisRect = pts.every((p) => (near(p.x, minX) || near(p.x, maxX)) && (near(p.y, minY) || near(p.y, maxY)));
    if (axisRect) return "process";
    // 平行四辺形（対角線の中点が一致）→ input
    const m1 = { x: (pts[0].x + pts[2].x) / 2, y: (pts[0].y + pts[2].y) / 2 };
    const m2 = { x: (pts[1].x + pts[3].x) / 2, y: (pts[1].y + pts[3].y) / 2 };
    if (Math.hypot(m1.x - m2.x, m1.y - m2.y) < 4) return "input";
    // 手作業台形（下辺水平・左右辺垂直・上辺斜め）
    const bottomFlat = pts.filter((p) => near(p.y, maxY)).length === 2;
    const sidesVertical = pts.every((p) => near(p.x, minX) || near(p.x, maxX));
    if (bottomFlat && sidesVertical) return "manual";
    return null;
  }
  if (pts.length === 5) {
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const topFlat = pts.filter((p) => Math.abs(p.y - minY) < 4).length === 2;
    const dip = pts.some((p) => Math.abs(p.x - cx) < 6 && Math.abs(p.y - maxY) < 4);
    if (topFlat && dip) return "document";
    return null;
  }
  if (pts.length === 6) {
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const sideMid = pts.some((p) => Math.abs(p.x - minX) < 4 && Math.abs(p.y - cy) < 4) && pts.some((p) => Math.abs(p.x - maxX) < 4 && Math.abs(p.y - cy) < 4);
    if (sideMid) return "preparation";
    return null;
  }
  return null;
}

function pcCommonToEl(o: Obj): Partial<DrawEl> {
  const pcLs = str(o.lineStyle, "solid");
  const el: Partial<DrawEl> = {
    color: str(o.color, "#0f172a") || "#0f172a",
    strokeWidth: num(o.strokeWidth, 3.5),
    lineStyle: pcLineStyleToMobile(pcLs, str(o.dashPattern) || undefined),
    opacity: num(o.opacity, 100),
    layerId: "L1",
  };
  if (pcLs !== "solid" && pcLs !== "dashed" && pcLs !== "dotted") el.pcLineStyle = pcLs;
  if (typeof o.rotation === "number" && o.rotation) el.rotation = o.rotation;
  if (o.flipX) el.flipX = true;
  if (o.flipY) el.flipY = true;
  return el;
}

function pcFillToEl(o: Obj): Partial<DrawEl> {
  if (typeof o.fillColor === "string" && o.fillColor) {
    return { fillColor: o.fillColor, fillOpacity: num(o.fillOpacity, 100) };
  }
  if (o.fillTint) return { fillColor: str(o.color, "#0f172a") || "#0f172a", fillOpacity: 14 };
  return { fillColor: null, fillOpacity: 100 };
}

function pcArrowFields(o: Obj, defaultStart: boolean, defaultEnd: boolean): Partial<DrawEl> {
  const out: Partial<DrawEl> = {
    arrowStart: pcArrowToBool(o.arrowStart, defaultStart),
    arrowEnd: pcArrowToBool(o.arrowEnd, defaultEnd),
  };
  if (typeof o.arrowStart === "string" && o.arrowStart !== "none" && o.arrowStart !== "filled") out.pcArrowStart = o.arrowStart;
  if (typeof o.arrowEnd === "string" && o.arrowEnd !== "none" && o.arrowEnd !== "filled") out.pcArrowEnd = o.arrowEnd;
  return out;
}

function ptsBounds(pts: Pt[]): { x: number; y: number; w: number; h: number } {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

function paperFromPc(paperSize: unknown): PaperSetting {
  switch (paperSize) {
    case "a4_h":
      return { size: "a4", orient: "landscape", showFrame: false };
    case "a3_v":
      return { size: "a3", orient: "portrait", showFrame: false };
    case "a3_h":
      return { size: "a3", orient: "landscape", showFrame: false };
    case "mamezu":
    case "wide":
      return { size: "free", orient: "landscape", showFrame: false };
    case "square":
      return { size: "free", orient: "portrait", showFrame: false };
    default:
      return { size: "a4", orient: "portrait", showFrame: false };
  }
}

export function fromPcSheets(parsed: unknown): ImportResult | null {
  const sheets = (parsed as { sheets?: Obj[] })?.sheets;
  if (!Array.isArray(sheets) || !sheets.length) return null;
  const sheet = sheets[0];
  const mobile = sheet.mobile as { version?: number; doc?: FlowDoc } | undefined;
  if (mobile?.doc && Array.isArray(mobile.doc.nodes)) {
    const report = emptyReport();
    report.notes.push("同梱データ（sheet.mobile）から復元しました");
    if ((mobile.version || 1) < 2) report.notes.push("v1同梱データをv2形式へ補完しました（自由描画要素・レイヤー・用紙は既定値）");
    const doc = normalizeDoc({ ...mobile.doc, updatedAt: Date.now() });
    return { doc, skipped: 0, viaMobileMeta: true, report };
  }
  const report = emptyReport();
  const objects = (sheet.objects as Obj[]) || [];
  const doc: FlowDoc = {
    id: uid("doc"),
    title: String(sheet.title || "読み込んだ図"),
    updatedAt: Date.now(),
    nodes: [],
    edges: [],
    stamps: [],
    tasks: [],
    elements: [],
    foreign: [],
    paper: paperFromPc(sheet.paperSize),
  };
  const texts: Obj[] = [];
  const lines: Obj[] = [];
  const catalog = [...KY_STAMPS, ...BUILTIN_STAMPS];
  let scheduleSkipped = 0;
  let approxColorNodes = 0;
  const toForeign = (o: Obj) => {
    doc.foreign!.push(JSON.parse(JSON.stringify(o)) as Obj);
    addSkipped(report, str(o.type, "unknown") || "unknown");
  };
  for (const o of objects) {
    // スマホ版が生成した工程表・ネットワーク図の図形は変換対象外（同梱データで復元する）
    if (o.mobileSchedule) {
      scheduleSkipped++;
      continue;
    }
    const t = String(o.type || "");
    if (o.mobileKind === "sticky" || o.mobileKind === "datestamp") {
      // sheet.mobile が失われた場合でも、追加フィールドから付箋／日時スタンプを復元する
      const b = boundsOf(o) || { x: 100, y: 100, w: 200, h: 150 };
      const kind = o.mobileKind as "sticky" | "datestamp";
      doc.elements!.push({
        id: uid("el"),
        kind,
        ...normRect(b),
        text: kind === "sticky" ? str(o.text) : undefined,
        fontSize: num(o.fontSize, 18),
        stickyShape: str(o.stickyShape, "rounded") as DrawEl["stickyShape"],
        stickyColor: str(o.stickyColor, "yellow") as DrawEl["stickyColor"],
        stickyWithDate: !!o.stickyWithDate,
        stampShape: str(o.stampShape, "double_circle") as DrawEl["stampShape"],
        stampTop: str(o.stampTop),
        stampBottom: str(o.stampBottom),
        dateAuto: typeof o.dateAuto === "boolean" ? o.dateAuto : kind === "datestamp",
        dateFixed: str(o.dateFixed) || undefined,
        dateFormat: str(o.dateFormat, "yyyy/mm/dd") as DrawEl["dateFormat"],
        fillColor: null,
        fillOpacity: 100,
        ...pcCommonToEl(o),
      } as DrawEl);
      bump(report, kind);
    } else if (t === "rect" || t === "circle" || t === "polygon") {
      const b = boundsOf(o);
      if (!b) {
        toForeign(o);
        continue;
      }
      const pts = Array.isArray(o.points) ? (o.points as Pt[]) : null;
      const shape: ShapeType | null = t === "circle" ? "connector" : t === "rect" ? "process" : pts ? classifyPolygon(pts) : "process";
      if (shape === null && pts) {
        doc.elements!.push({
          id: uid("el"),
          kind: "polygon",
          ...ptsBounds(pts),
          points: pts.map((p) => ({ x: p.x, y: p.y })),
          ...pcCommonToEl(o),
          ...pcFillToEl(o),
        } as DrawEl);
        bump(report, "polygon");
        continue;
      }
      const np = nearestPreset(str(o.color, "#0f172a"));
      if (!np.exact) approxColorNodes++;
      doc.nodes.push({
        id: uid("n"),
        x: b.x,
        y: b.y,
        w: Math.max(60, b.w),
        h: Math.max(36, b.h),
        shape: shape || "process",
        text: "",
        preset: np.preset,
        fillOpacity: o.fillTint ? 100 : 0,
        okng: null,
        parentId: null,
        rotation: typeof o.rotation === "number" && o.rotation ? o.rotation : undefined,
      });
      bump(report, t);
    } else if (t === "text") {
      texts.push(o);
    } else if (t === "polyline") {
      lines.push(o);
    } else if (t === "line" || t === "arrow") {
      if (typeof o.x1 !== "number" || typeof o.x2 !== "number") {
        toForeign(o);
        continue;
      }
      const x1 = o.x1 as number;
      const y1 = o.y1 as number;
      const x2 = o.x2 as number;
      const y2 = o.y2 as number;
      doc.elements!.push({
        id: uid("el"),
        kind: t === "arrow" ? "arrow" : "line",
        ...ptsBounds([
          { x: x1, y: y1 },
          { x: x2, y: y2 },
        ]),
        x1,
        y1,
        x2,
        y2,
        fillColor: null,
        fillOpacity: 100,
        ...pcCommonToEl(o),
        ...pcArrowFields(o, false, t === "arrow"),
      } as DrawEl);
      bump(report, t);
    } else if (t === "pen") {
      const pts = Array.isArray(o.points) ? (o.points as Pt[]) : [];
      if (!pts.length) {
        toForeign(o);
        continue;
      }
      doc.elements!.push({
        id: uid("el"),
        kind: "pen",
        ...ptsBounds(pts),
        points: pts.map((p) => ({ x: p.x, y: p.y })),
        fillColor: null,
        fillOpacity: 100,
        ...pcCommonToEl(o),
      } as DrawEl);
      bump(report, "pen");
    } else if (t === "cloud") {
      const b = boundsOf(o);
      if (!b) {
        toForeign(o);
        continue;
      }
      doc.elements!.push({
        id: uid("el"),
        kind: "cloud",
        ...normRect(b),
        ...pcCommonToEl(o),
        ...pcFillToEl(o),
      } as DrawEl);
      bump(report, "cloud");
    } else if (t === "hatch") {
      const b = boundsOf(o);
      if (!b) {
        toForeign(o);
        continue;
      }
      const pcPat = str(o.hatchPattern, "diag45");
      const el: DrawEl = {
        id: uid("el"),
        kind: "hatch",
        ...normRect(b),
        hatchPattern: pcHatchToMobile(pcPat),
        hatchSpacing: 14,
        fillColor: null,
        fillOpacity: 100,
        ...pcCommonToEl(o),
      } as DrawEl;
      if (pcPat !== "diag45" && pcPat !== "cross" && pcPat !== "dots" && pcPat !== "horiz" && pcPat !== "vert") el.pcHatchPattern = pcPat;
      doc.elements!.push(el);
      bump(report, "hatch");
    } else if (t === "table") {
      const b = boundsOf(o) || { x: 100, y: 100, w: 300, h: 120 };
      const cellsRaw = Array.isArray(o.cells) ? (o.cells as unknown[][]) : [];
      const rows = Math.max(1, num(o.rows, cellsRaw.length || 3));
      const cols = Math.max(1, num(o.cols, (cellsRaw[0]?.length as number) || 3));
      const el: DrawEl = {
        id: uid("el"),
        kind: "table",
        ...normRect(b),
        rows,
        cols,
        cells: normalizeCells(cellsRaw as string[][], rows, cols),
        headerBgColor: str(o.headerBgColor, "#e2e8f0") || "#e2e8f0",
        fontSize: 14,
        fillColor: null,
        fillOpacity: 100,
        ...pcCommonToEl(o),
      } as DrawEl;
      if (o.cellStyles && typeof o.cellStyles === "object") el.cellStyles = o.cellStyles as DrawEl["cellStyles"];
      if (typeof o.headerColBgColor === "string" && o.headerColBgColor) el.headerColBgColor = o.headerColBgColor;
      if (typeof o.tableBgColor === "string" && o.tableBgColor) el.tableBgColor = o.tableBgColor;
      if (typeof o.tableTextColor === "string" && o.tableTextColor) el.tableTextColor = o.tableTextColor;
      if (typeof o.tableBorderColor === "string" && o.tableBorderColor) el.tableBorderColor = o.tableBorderColor;
      if (Array.isArray(o.colWidths) && o.colWidths.length === cols) el.colWidths = (o.colWidths as unknown[]).map((v) => num(v, 1));
      if (Array.isArray(o.rowHeights) && o.rowHeights.length === rows) el.rowHeights = (o.rowHeights as unknown[]).map((v) => num(v, 1));
      if (Array.isArray(o.merges)) el.merges = o.merges as DrawEl["merges"];
      if (o.cellTypes && typeof o.cellTypes === "object") el.cellTypes = o.cellTypes as DrawEl["cellTypes"];
      if (o.tableBorders && typeof o.tableBorders === "object") el.tableBorders = o.tableBorders as DrawEl["tableBorders"];
      if (o.cellBorders && typeof o.cellBorders === "object") el.cellBorders = o.cellBorders as DrawEl["cellBorders"];
      // sheet.mobile が失われた場合: ☑/□/⊘ 接頭辞からチェック状態を復元
      if (!el.cellTypes) {
        const ct: NonNullable<DrawEl["cellTypes"]> = {};
        el.cells = (el.cells || []).map((row, r) => row.map((v, c) => {
          const m = String(v).match(/^([☑□⊘])\s?(.*)$/s);
          if (!m) return v;
          ct[`${r}_${c}`] = { kind: "check", state: m[1] === "☑" ? 1 : m[1] === "⊘" ? 2 : 0 };
          return m[2];
        }));
        if (Object.keys(ct).length) { el.cellTypes = ct; report.notes.push(`チェック${Object.keys(ct).length}件を文字から復元しました`); }
      }
      doc.elements!.push(el);
      bump(report, "table");
    } else if (t === "dimension") {
      if (typeof o.x1 !== "number" || typeof o.x2 !== "number") {
        toForeign(o);
        continue;
      }
      const x1 = o.x1 as number;
      const y1 = o.y1 as number;
      const x2 = o.x2 as number;
      const y2 = o.y2 as number;
      doc.elements!.push({
        id: uid("el"),
        kind: "dimension",
        ...ptsBounds([
          { x: x1, y: y1 },
          { x: x2, y: y2 },
        ]),
        x1,
        y1,
        x2,
        y2,
        offset: 0,
        dimText: str(o.text),
        dimExtStyle: str(o.dimExtStyle, "arrow_in") || "arrow_in",
        dimGuideStyle: str(o.dimGuideStyle, "short") || "short",
        fillColor: null,
        fillOpacity: 100,
        ...pcCommonToEl(o),
      } as DrawEl);
      bump(report, "dimension");
    } else if (t === "leader") {
      if (typeof o.x1 !== "number" || typeof o.x2 !== "number") {
        toForeign(o);
        continue;
      }
      const tip = { x: o.x1 as number, y: o.y1 as number };
      const elbow = { x: o.x2 as number, y: o.y2 as number };
      const text = str(o.text, "確認箇所") || "確認箇所";
      const dir = elbow.x >= tip.x ? 1 : -1;
      const shelfW = Math.max(70, approxTextWidth(text, 17) + 16);
      const pts = [tip, elbow, { x: elbow.x + dir * shelfW, y: elbow.y }];
      doc.elements!.push({
        id: uid("el"),
        kind: "leader",
        ...ptsBounds(pts),
        points: pts,
        text,
        fontSize: 17,
        fontBold: true,
        fillColor: null,
        fillOpacity: 100,
        ...pcCommonToEl(o),
        ...pcArrowFields(o, true, false),
      } as DrawEl);
      bump(report, "leader");
    } else if (t.startsWith("stamp_")) {
      const stampId = t.replace(/^stamp_/, "");
      const found = catalog.find((s) => s.id === stampId);
      const b = boundsOf(o) || { x: 100, y: 100, w: 84, h: 84 };
      doc.stamps.push({
        id: uid("s"),
        stampId,
        name: found?.name || stampId,
        svg: found?.svg || `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" fill="none" stroke="#111111" stroke-width="4"/><text x="50" y="56" font-size="13" text-anchor="middle" fill="#111111">${stampId.slice(0, 10)}</text></svg>`,
        x: b.x,
        y: b.y,
        w: b.w,
        h: b.h,
        badgeOf: null,
        rotation: typeof o.rotation === "number" && o.rotation ? o.rotation : undefined,
      });
      bump(report, "stamp");
    } else if (t === "image" && typeof o.dataUrl === "string" && (o.dataUrl as string).startsWith("data:image/svg+xml")) {
      const b = boundsOf(o) || { x: 100, y: 100, w: 84, h: 84 };
      let svg = "";
      try {
        svg = decodeURIComponent(escape(atob((o.dataUrl as string).split(",")[1] || "")));
      } catch {}
      doc.stamps.push({ id: uid("s"), stampId: "imported_svg", name: "読み込みスタンプ", svg, x: b.x, y: b.y, w: b.w, h: b.h, badgeOf: null });
      bump(report, "image");
    } else {
      toForeign(o);
    }
  }
  // テキストは内包するノードへ、それ以外は自由描画テキストへ
  for (const t of texts) {
    const tx = num(t.x, 0);
    const ty = num(t.y, 0);
    const txt = str(t.text);
    const host = doc.nodes.find((n) => tx >= n.x - 6 && tx <= n.x + n.w && ty >= n.y - 6 && ty <= n.y + n.h + 10);
    if (host && !host.text) {
      host.text = txt;
      bump(report, "text");
    } else if (host) {
      host.text += `\n${txt}`;
      bump(report, "text");
    } else {
      const fs = num(t.fontSize, 20);
      const lines = txt.split("\n");
      const w = Math.max(...lines.map((l) => approxTextWidth(l, fs)), 10) + 12;
      const el: DrawEl = {
        id: uid("el"),
        kind: "text",
        x: tx,
        y: ty - fs,
        w,
        h: lines.length * fs * 1.25 + 8,
        text: txt,
        fontSize: fs,
        fontBold: t.fontBold !== false,
        textAlign: "tl",
        textBoxStyle: str(t.textBoxStyle, "none") || "none",
        fillColor: null,
        fillOpacity: 100,
        ...pcCommonToEl(t),
      } as DrawEl;
      if (t.fontItalic) el.fontItalic = true;
      if (t.fontUnderline) el.fontUnderline = true;
      doc.elements!.push(el);
      bump(report, "text");
    }
  }
  // 折れ線は端点近くのノード同士を結ぶコネクタ化（辺も推定）。結べなければ自由描画へ
  const nearest = (p: Pt): FlowNode | null => {
    let best: FlowNode | null = null;
    let bestD = 60;
    for (const n of doc.nodes) {
      const cx = Math.max(n.x, Math.min(p.x, n.x + n.w));
      const cy = Math.max(n.y, Math.min(p.y, n.y + n.h));
      const d = Math.hypot(p.x - cx, p.y - cy);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  };
  for (const l of lines) {
    const pts = Array.isArray(l.points) ? (l.points as Pt[]) : [];
    if (pts.length < 2) {
      toForeign(l);
      continue;
    }
    const reversed = pcArrowToBool(l.arrowStart, false) && !pcArrowToBool(l.arrowEnd, false);
    const pFrom = reversed ? pts[pts.length - 1] : pts[0];
    const pTo = reversed ? pts[0] : pts[pts.length - 1];
    const a = nearest(pFrom);
    const b = nearest(pTo);
    if (a && b && a.id !== b.id) {
      doc.edges.push({
        id: uid("e"),
        from: a.id,
        to: b.id,
        label: "",
        style: "elbow",
        fromSide: nearestSide(a, pFrom),
        toSide: nearestSide(b, pTo),
      });
      bump(report, "polyline");
    } else {
      doc.elements!.push({
        id: uid("el"),
        kind: "polyline",
        ...ptsBounds(pts),
        points: pts.map((p) => ({ x: p.x, y: p.y })),
        fillColor: null,
        fillOpacity: 100,
        ...pcCommonToEl(l),
        ...pcArrowFields(l, false, false),
      } as DrawEl);
      bump(report, "polyline");
    }
  }
  // 辺ラベル文字（solid枠の短い文字）は、近くの辺のラベルへ付け替える
  // （PC版側で mobile 同梱が失われたJSONでも、はい/いいえ等を線のラベルとして復元する）
  {
    const nodeById = new Map(doc.nodes.map((n) => [n.id, n]));
    const labelPts = doc.edges.map((e) => {
      const a = nodeById.get(e.from);
      const b = nodeById.get(e.to);
      if (!a || !b) return null;
      return routeEdge(a, b, e.style, { fromSide: e.fromSide, toSide: e.toSide }).label;
    });
    const consumed = new Set<string>();
    for (const el of doc.elements || []) {
      if (el.kind !== "text" || el.textBoxStyle !== "solid") continue;
      const txt = (el.text || "").trim();
      if (!txt || txt.length > 8 || txt.startsWith("○") || txt.startsWith("×")) continue;
      const cx = el.x + el.w / 2;
      const cy = el.y + el.h / 2;
      let bestIdx = -1;
      let bestD = 90;
      labelPts.forEach((lp, idx) => {
        if (!lp || doc.edges[idx].label) return;
        const d = Math.hypot(cx - lp.x, cy - lp.y);
        if (d <= bestD) {
          bestD = d;
          bestIdx = idx;
        }
      });
      if (bestIdx >= 0) {
        doc.edges[bestIdx].label = txt;
        consumed.add(el.id);
        bump(report, "edgeLabel");
      }
    }
    if (consumed.size) {
      doc.elements = (doc.elements || []).filter((el) => !consumed.has(el.id));
      report.notes.push(`辺ラベル文字 ${consumed.size}件を近くの線のラベルへ付け替えました`);
    }
  }
  if (scheduleSkipped > 0) {
    report.notes.push(`工程表由来の図形 ${scheduleSkipped}件は、同梱データがないため復元できませんでした（図形としては読み飛ばし）`);
  }
  if (approxColorNodes > 0) {
    report.notes.push(`配色プリセットに一致しない色のノード ${approxColorNodes}件は最も近いプリセット色へ近似しました`);
  }
  if (doc.foreign!.length > 0) {
    report.notes.push(`変換できない要素 ${doc.foreign!.length}件は保持し、PC形式へ再出力する際に末尾へ戻します`);
  }
  const skipped = report.skipped.reduce((acc, s) => acc + s.count, 0);
  return { doc: normalizeDoc(doc), skipped, viaMobileMeta: false, report };
}
