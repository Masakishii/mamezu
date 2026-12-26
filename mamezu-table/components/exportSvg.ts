// 書き出し用SVG文字列の生成（レイヤー・自由描画要素・回転・9方向整列に対応）
import { COLOR_PRESETS, normalizeDoc, type DrawEl, type FlowDoc, type FlowNode } from "@/lib/types";
import {
  WORLD_H,
  WORLD_W,
  dimensionLinePoints,
  dimensionText,
  elementBounds,
  elementPath,
  leaderPoints,
  shapePath,
  textAnchor,
  wrapText,
} from "@/lib/geometry";
import { isDelayed, shortDate, taskForNode, todayStr } from "@/lib/schedule";
import { stampInner } from "@/lib/stamps";
import { borderDash, evaluateTableCell, isMergeCovered, mergeAt, ratioSpans, tableBorderSegments } from "@/lib/table";
import { datestampLayout, datestampPaths, elDateText, fitFontSize, stickyFoldPath, stickyPath, stickyPreset } from "@/lib/stickyDate";
import { edgePathD, routeUi } from "./editorOps";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function dashOf(el: DrawEl): string {
  if (el.lineStyle === "dashed") return ` stroke-dasharray="${el.strokeWidth * 3.4} ${el.strokeWidth * 2.2}"`;
  if (el.lineStyle === "dotted") return ` stroke-dasharray="0.1 ${el.strokeWidth * 2.4}" stroke-linecap="round"`;
  return "";
}

function markerDef(id: string, color: string): string {
  return `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="${color}"/></marker>`;
}

function hatchPatternDef(el: DrawEl): string {
  const s = Math.max(6, el.hatchSpacing || 14);
  const c = el.color;
  const id = `hatch-${el.id}`;
  switch (el.hatchPattern || "diag") {
    case "cross":
      return `<pattern id="${id}" width="${s}" height="${s}" patternUnits="userSpaceOnUse"><path d="M 0 ${s} L ${s} 0 M 0 0 L ${s} ${s}" stroke="${c}" stroke-width="1.4"/></pattern>`;
    case "dots":
      return `<pattern id="${id}" width="${s}" height="${s}" patternUnits="userSpaceOnUse"><circle cx="${s / 2}" cy="${s / 2}" r="1.8" fill="${c}"/></pattern>`;
    case "horizontal":
      return `<pattern id="${id}" width="${s}" height="${s}" patternUnits="userSpaceOnUse"><path d="M 0 ${s / 2} H ${s}" stroke="${c}" stroke-width="1.4"/></pattern>`;
    case "vertical":
      return `<pattern id="${id}" width="${s}" height="${s}" patternUnits="userSpaceOnUse"><path d="M ${s / 2} 0 V ${s}" stroke="${c}" stroke-width="1.4"/></pattern>`;
    default:
      return `<pattern id="${id}" width="${s}" height="${s}" patternUnits="userSpaceOnUse"><path d="M 0 ${s} L ${s} 0" stroke="${c}" stroke-width="1.4"/></pattern>`;
  }
}

function elementSvg(el: DrawEl): string {
  const rot = el.rotation ? ` transform="rotate(${el.rotation} ${el.x + el.w / 2} ${el.y + el.h / 2})"` : "";
  const op = el.opacity !== undefined && el.opacity < 100 ? ` opacity="${el.opacity / 100}"` : "";
  const fill = el.fillColor ? el.fillColor : "none";
  const fillOp = el.fillColor ? ` fill-opacity="${(el.fillOpacity ?? 100) / 100}"` : "";
  const stroke = `stroke="${el.color}" stroke-width="${el.strokeWidth}"${dashOf(el)}`;
  const mStart = el.arrowStart ? ` marker-start="url(#arr-${el.id})"` : "";
  const mEnd = el.arrowEnd ? ` marker-end="url(#arr-${el.id})"` : "";
  let inner = "";
  switch (el.kind) {
    case "table": {
      const rows = el.rows || 1;
      const cols = el.cols || 1;
      const colSpans = ratioSpans(el.w, cols, el.colWidths);
      const rowSpans = ratioSpans(el.h, rows, el.rowHeights);
      const fs = el.fontSize || 14;
      inner += `<rect x="${el.x}" y="${el.y}" width="${el.w}" height="${el.h}" fill="${el.tableBgColor || el.fillColor || "#ffffff"}"/>`;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        if (isMergeCovered(el.merges, r, c)) continue;
        const m = mergeAt(el.merges, r, c);
        const cw = colSpans.slice(c, c + (m?.cs || 1)).reduce((a, sp) => a + sp.size, 0);
        const ch = rowSpans.slice(r, r + (m?.rs || 1)).reduce((a, sp) => a + sp.size, 0);
        const cx0 = el.x + colSpans[c].start, cy0 = el.y + rowSpans[r].start;
        const st = el.cellStyles?.[`${r}_${c}`] || {};
        const ct = el.cellTypes?.[`${r}_${c}`];
        const bg = st.bg || (r === 0 && el.headerBgColor ? el.headerBgColor : c === 0 && el.headerColBgColor ? el.headerColBgColor : undefined);
        if (bg) inner += `<rect x="${cx0}" y="${cy0}" width="${cw}" height="${ch}" fill="${bg}"/>`;
        if (st.diagonal) inner += `<line x1="${cx0}" y1="${cy0 + ch}" x2="${cx0 + cw}" y2="${cy0}" stroke="${el.color}" stroke-width="1.4"/>`;
        if (ct?.kind === "check") {
          const box = Math.min(18, ch - 8);
          inner += `<rect x="${cx0 + 5}" y="${cy0 + ch / 2 - box / 2}" width="${box}" height="${box}" rx="3" fill="${ct.state === 1 ? "#059669" : "#ffffff"}" stroke="${ct.state === 2 ? "#94a3b8" : "#0f172a"}" stroke-width="1.6"/>`;
          if (ct.state === 1) inner += `<path d="M ${cx0 + 8} ${cy0 + ch / 2} l ${box * 0.28} ${box * 0.3} l ${box * 0.45} ${-box * 0.55}" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>`;
          if (ct.state === 2) inner += `<line x1="${cx0 + 8}" y1="${cy0 + ch / 2}" x2="${cx0 + 5 + box - 3}" y2="${cy0 + ch / 2}" stroke="#94a3b8" stroke-width="2.4" stroke-linecap="round"/>`;
        }
        const v = evaluateTableCell(el, r, c);
        if (!v) continue;
        const cfs = st.fontSize || fs;
        const align = st.align || "mc";
        const lines = wrapText(v, cw - (ct?.kind === "check" ? 34 : 10), cfs);
        const tx = align[1] === "l" ? cx0 + 5 + (ct?.kind === "check" ? 24 : 0) : align[1] === "r" ? cx0 + cw - 5 : cx0 + cw / 2 + (ct?.kind === "check" ? 12 : 0);
        const anchor = align[1] === "l" ? "start" : align[1] === "r" ? "end" : "middle";
        const blockH = lines.length * cfs * 1.25;
        const ty0 = align[0] === "t" ? cy0 + 4 + cfs * 0.9 : align[0] === "b" ? cy0 + ch - 4 - blockH + cfs * 0.9 : cy0 + ch / 2 - blockH / 2 + cfs * 0.9;
        lines.forEach((ln, i) => {
          inner += `<text x="${tx}" y="${ty0 + i * cfs * 1.25}" font-size="${cfs}" ${st.bold || r === 0 ? `font-weight="bold"` : ""} ${st.italic ? `font-style="italic"` : ""} text-anchor="${anchor}" fill="${st.text || el.tableTextColor || "#0f172a"}">${esc(ln)}</text>`;
        });
      }
      const seg = (x1: number, y1: number, x2: number, y2: number, b: { width: number; style: string; color?: string }) => {
        const wdt = b.width;
        if (!wdt) return;
        const col = b.color || el.tableBorderColor || el.color;
        if (b.style === "double") {
          const dx = x1 === x2 ? 1.6 : 0, dy = y1 === y2 ? 1.6 : 0;
          const dw = Math.max(0.75, wdt / 2);
          inner += `<line x1="${x1 - dx}" y1="${y1 - dy}" x2="${x2 - dx}" y2="${y2 - dy}" stroke="${col}" stroke-width="${dw}"/>`;
          inner += `<line x1="${x1 + dx}" y1="${y1 + dy}" x2="${x2 + dx}" y2="${y2 + dy}" stroke="${col}" stroke-width="${dw}"/>`;
          return;
        }
        const dash = borderDash(b.style, wdt);
        inner += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${wdt}"${dash ? ` stroke-dasharray="${dash}"` : ""}${b.style === "dotted" ? ` stroke-linecap="round"` : ""}/>`;
      };
      for (const sg of tableBorderSegments(el)) {
        if (sg.orient === "v") {
          const x = el.x + (sg.boundary === 0 ? 0 : sg.boundary === cols ? el.w : colSpans[sg.boundary].start);
          seg(x, el.y + rowSpans[sg.index].start, x, el.y + rowSpans[sg.index].start + rowSpans[sg.index].size, sg.style);
        } else {
          const y = el.y + (sg.boundary === 0 ? 0 : sg.boundary === rows ? el.h : rowSpans[sg.boundary].start);
          seg(el.x + colSpans[sg.index].start, y, el.x + colSpans[sg.index].start + colSpans[sg.index].size, y, sg.style);
        }
      }
      break;
    }
    case "text": {
      const fs = el.fontSize || 20;
      const a = textAnchor(el.textAlign || "tl", { x: el.x + 4, y: el.y + 4, w: el.w - 8, h: el.h - 8 });
      const lines = wrapText(el.text || "", Math.max(20, el.w - 8), fs);
      const lh = fs * 1.3;
      const blockH = lines.length * lh;
      const v = (el.textAlign || "tl")[0];
      const startY = v === "t" ? el.y + 4 + fs * 0.9 : v === "m" ? el.y + el.h / 2 - blockH / 2 + fs * 0.9 : el.y + el.h - 4 - blockH + fs * 0.9;
      if (el.fillColor) inner += `<rect x="${el.x}" y="${el.y}" width="${el.w}" height="${el.h}" fill="${el.fillColor}"${fillOp}/>`;
      lines.forEach((ln, i) => {
        inner += `<text x="${a.x}" y="${startY + i * lh}" font-size="${fs}" ${el.fontBold ? `font-weight="bold"` : ""} text-anchor="${a.anchor}" fill="${el.color}">${esc(ln)}</text>`;
      });
      break;
    }
    case "dimension": {
      const { p1, p2 } = dimensionLinePoints(el);
      inner += `<path d="${elementPath(el)}" fill="none" ${stroke}/>`;
      inner += `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" ${stroke} marker-start="url(#arr-${el.id})" marker-end="url(#arr-${el.id})"/>`;
      const t = dimensionText(el);
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const tw = Math.max(36, [...t].length * 11 + 14);
      inner += `<rect x="${mx - tw / 2}" y="${my - 24}" width="${tw}" height="20" fill="#ffffff"/><text x="${mx}" y="${my - 8}" font-size="15" font-weight="bold" text-anchor="middle" fill="${el.color}">${esc(t)}</text>`;
      break;
    }
    case "leader": {
      const pts = leaderPoints(el);
      inner += `<path d="${elementPath(el)}" fill="none" ${stroke} marker-start="url(#arr-${el.id})"/>`;
      const fs = el.fontSize || 17;
      const elbow = pts[1] || pts[0];
      const end = pts[pts.length - 1];
      const right = end.x >= elbow.x;
      inner += `<text x="${right ? elbow.x + 6 : elbow.x - 6}" y="${elbow.y - 6}" font-size="${fs}" ${el.fontBold ? `font-weight="bold"` : ""} text-anchor="${right ? "start" : "end"}" fill="${el.color}">${esc(el.text || "")}</text>`;
      break;
    }
    case "sticky": {
      const x = Math.min(el.x, el.x + el.w), y = Math.min(el.y, el.y + el.h);
      const w = Math.abs(el.w), h = Math.abs(el.h);
      const preset = stickyPreset(el);
      const fs = el.fontSize || 18;
      inner += `<path d="${stickyPath(x, y, w, h, el.stickyShape)}" fill="${preset.bg}" fill-opacity="${(el.fillOpacity ?? 100) / 100}" stroke="${preset.border}" stroke-width="${el.strokeWidth}"${dashOf(el)} stroke-linejoin="round"/>`;
      const fold = stickyFoldPath(x, y, w, h, el.stickyShape);
      if (fold) inner += `<path d="${fold}" fill="${preset.accent}" stroke="${preset.border}" stroke-width="${Math.max(1, el.strokeWidth * 0.7)}"/>`;
      // テープ（上部中央）
      const tapeW = Math.min(64, w * 0.34);
      inner += `<rect x="${x + w / 2 - tapeW / 2}" y="${y + 5}" width="${tapeW}" height="16" rx="3" fill="${preset.accent}" fill-opacity="0.75"/>`;
      const padX = el.stickyShape === "circle" || el.stickyShape === "hexagon" ? w * 0.16 : 14;
      const lines = wrapText(el.text || "", Math.max(20, w - padX * 2), fs);
      const lh = fs * 1.3;
      lines.forEach((ln, i) => {
        inner += `<text x="${x + padX}" y="${y + 34 + fs * 0.9 + i * lh}" font-size="${fs}" ${el.fontBold ? `font-weight="bold"` : ""} fill="${preset.text}">${esc(ln)}</text>`;
      });
      if (el.stickyWithDate) {
        const dt = elDateText(el);
        const dfs = fitFontSize(dt, w - 20, 13);
        inner += `<text x="${x + w - 10}" y="${y + h - 10}" font-size="${dfs}" text-anchor="end" fill="${preset.text}" opacity="0.75">${esc(dt)}</text>`;
      }
      break;
    }
    case "datestamp": {
      const x = Math.min(el.x, el.x + el.w), y = Math.min(el.y, el.y + el.h);
      const w = Math.abs(el.w), h = Math.abs(el.h);
      for (const d of datestampPaths(x, y, w, h, el.stampShape)) {
        inner += `<path d="${d}" fill="${el.fillColor || "none"}"${el.fillColor ? fillOp : ""} ${stroke} stroke-linejoin="round"/>`;
      }
      const lay = datestampLayout(el, x, y, w, h);
      const cx = x + w / 2;
      const txt = (t: string, ty: number, tfs: number) =>
        t ? `<text x="${cx}" y="${ty}" font-size="${tfs}" font-weight="bold" text-anchor="middle" fill="${el.color}">${esc(t)}</text>` : "";
      if (lay.sepTopY !== null) inner += `<line x1="${cx - lay.sepHalfW}" y1="${lay.sepTopY}" x2="${cx + lay.sepHalfW}" y2="${lay.sepTopY}" stroke="${el.color}" stroke-width="${Math.max(1.4, el.strokeWidth * 0.7)}"/>`;
      if (lay.sepBottomY !== null) inner += `<line x1="${cx - lay.sepHalfW}" y1="${lay.sepBottomY}" x2="${cx + lay.sepHalfW}" y2="${lay.sepBottomY}" stroke="${el.color}" stroke-width="${Math.max(1.4, el.strokeWidth * 0.7)}"/>`;
      inner += txt(lay.top, lay.topY, lay.topFs) + txt(lay.date, lay.dateY, lay.dateFs) + txt(lay.bottom, lay.bottomY, lay.bottomFs);
      break;
    }
    case "hatch": {
      inner += `<rect x="${el.x}" y="${el.y}" width="${el.w}" height="${el.h}" fill="url(#hatch-${el.id})" ${stroke}/>`;
      break;
    }
    default: {
      inner += `<path d="${elementPath(el)}" fill="${fill}"${fillOp} ${stroke}${mStart}${mEnd} stroke-linejoin="round" stroke-linecap="round"/>`;
      break;
    }
  }
  return `<g${rot}${op}>${inner}</g>`;
}

function nodeTextSvg(n: FlowNode, text: string, box: { x: number; y: number; w: number; h: number }, fs: number, fill: string, bold: boolean): string {
  const align = n.textAlign || "mc";
  const a = textAnchor(align, box);
  const lines = wrapText(text, Math.max(20, box.w), fs);
  const lh = fs * 1.25;
  const blockH = lines.length * lh;
  const v = align[0];
  const startY = v === "t" ? box.y + fs * 0.9 : v === "m" ? box.y + box.h / 2 - blockH / 2 + fs * 0.9 : box.y + box.h - blockH + fs * 0.9;
  return lines
    .map(
      (ln, i) =>
        `<text x="${a.x}" y="${startY + i * lh}" font-size="${fs}" ${bold ? `font-weight="bold"` : ""} text-anchor="${a.anchor}" fill="${fill}">${esc(ln)}</text>`
    )
    .join("");
}

export function buildExportSvg(docIn: FlowDoc): string {
  const doc = normalizeDoc(docIn);
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  const layers = doc.layers!;
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  const grow = (x: number, y: number, w: number, h: number) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + w);
    maxY = Math.max(maxY, y + h);
  };
  doc.nodes.forEach((n) => grow(n.x, n.y, n.w, n.h));
  doc.stamps.forEach((s) => grow(s.x, s.y, s.w, s.h));
  (doc.elements || []).forEach((el) => {
    const b = elementBounds(el);
    grow(b.x, b.y, b.w, b.h);
  });
  if (!isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = WORLD_W;
    maxY = 600;
  }
  const pad = 40;
  minX -= pad;
  minY -= pad;
  maxX += pad;
  maxY += pad;
  const W = maxX - minX;
  const H = maxY - minY;

  let defs = markerDef("arr", "#0f172a");
  for (const el of doc.elements || []) {
    if (el.arrowStart || el.arrowEnd || el.kind === "dimension" || el.kind === "leader") defs += markerDef(`arr-${el.id}`, el.color);
    if (el.kind === "hatch") defs += hatchPatternDef(el);
  }

  let body = "";
  for (const layer of layers) {
    if (!layer.visible) continue;
    // edges（元ノードのレイヤーに属するもの）
    for (const e of doc.edges) {
      const a = byId.get(e.from);
      const b = byId.get(e.to);
      if (!a || !b || (a.layerId || layers[0].id) !== layer.id) continue;
      const bLayer = layers.find((l) => l.id === (b.layerId || layers[0].id));
      if (bLayer && !bLayer.visible) continue;
      const { pts, label } = routeUi(a, b, e.style, { fromSide: e.fromSide, toSide: e.toSide });
      body += `<path d="${edgePathD(pts, e.style)}" fill="none" stroke="#0f172a" stroke-width="3" marker-end="url(#arr)"/>`;
      if (e.label) {
        const lw = Math.max(48, [...e.label].length * 17 + 18);
        body += `<g><rect x="${label.x - lw / 2}" y="${label.y - 14}" width="${lw}" height="26" rx="13" fill="#ffffff" stroke="#0f172a" stroke-width="2"/><text x="${label.x}" y="${label.y + 5}" font-size="16" font-weight="bold" text-anchor="middle" fill="#0f172a">${esc(e.label)}</text></g>`;
      }
    }
    for (const el of doc.elements || []) {
      if ((el.layerId || layers[0].id) === layer.id) body += elementSvg(el);
    }
    for (const n of doc.nodes) {
      if ((n.layerId || layers[0].id) !== layer.id) continue;
      const p = COLOR_PRESETS[n.preset] || COLOR_PRESETS.standard;
      const rot = n.rotation ? ` transform="rotate(${n.rotation} ${n.x + n.w / 2} ${n.y + n.h / 2})"` : "";
      let inner = "";
      const path = shapePath(n);
      if (path) inner += `<path d="${path}" fill="${p.fill}" fill-opacity="${n.fillOpacity / 100}" stroke="${p.stroke}" stroke-width="3.5"/>`;
      if (n.shape === "card2") {
        inner += `<line x1="${n.x}" y1="${n.y + 32}" x2="${n.x + n.w}" y2="${n.y + 32}" stroke="${p.stroke}" stroke-width="2.5"/>`;
        inner += nodeTextSvg(n, n.text, { x: n.x + 10, y: n.y + 2, w: n.w - 20, h: 28 }, 16, p.text, true);
        if (n.subText) inner += nodeTextSvg(n, n.subText, { x: n.x + 10, y: n.y + 36, w: n.w - 20, h: n.h - 40 }, 15, p.text, false);
      } else {
        const fs = n.fontSize || 19;
        const insetX = n.shape === "decision" ? n.w * 0.22 : 10;
        inner += nodeTextSvg(n, n.text, { x: n.x + insetX, y: n.y + 6, w: n.w - insetX * 2, h: n.h - 12 }, fs, p.text, true);
      }
      if (n.okng)
        inner += `<g><circle cx="${n.x + n.w - 2}" cy="${n.y + 2}" r="17" fill="${n.okng === "ok" ? "#059669" : "#dc2626"}"/><text x="${n.x + n.w - 2}" y="${n.y + 9}" font-size="19" font-weight="bold" text-anchor="middle" fill="#ffffff">${n.okng === "ok" ? "○" : "×"}</text></g>`;
      const lt = taskForNode(doc.tasks || [], n.id);
      if (lt) {
        const delayed = isDelayed(lt, todayStr());
        inner += `<g><rect x="${n.x + n.w / 2 - 86}" y="${n.y + n.h + 6}" width="172" height="26" rx="13" fill="${delayed ? "#fee2e2" : "#ffffff"}" stroke="${delayed ? "#dc2626" : "#94a3b8"}" stroke-width="1.5"/><text x="${n.x + n.w / 2}" y="${n.y + n.h + 24}" font-size="14" font-weight="bold" text-anchor="middle" fill="${delayed ? "#dc2626" : "#334155"}">${esc(shortDate(lt.start))}〜${esc(shortDate(lt.end))} ${lt.progress}%</text></g>`;
      }
      body += `<g${rot}>${inner}</g>`;
    }
    for (const s of doc.stamps) {
      if ((s.layerId || layers[0].id) !== layer.id) continue;
      let { x, y, w, h } = s;
      if (s.badgeOf) {
        const host = byId.get(s.badgeOf);
        if (host) {
          x = host.x + host.w - 24;
          y = host.y - 28;
          w = 60;
          h = 60;
        }
      }
      const { viewBox, inner } = stampInner(s.svg);
      const rot = s.rotation ? ` transform="rotate(${s.rotation} ${x + w / 2} ${y + h / 2})"` : "";
      body += `<g${rot}><svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${viewBox}">${inner}</svg></g>`;
    }
  }
  void WORLD_H;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${W} ${H}" width="${W}" height="${H}"><defs>${defs}</defs><rect x="${minX}" y="${minY}" width="${W}" height="${H}" fill="#ffffff"/>${body}</svg>`;
}

export function downloadFile(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
