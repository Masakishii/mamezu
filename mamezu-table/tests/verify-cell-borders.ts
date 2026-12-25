// セル/範囲の辺ごとの個別罫線（cellBorders）の自動検証
// 実行: npx tsx tests/verify-cell-borders.ts
import { applyCellBorders, remapTableMeta, tableBorderSegments, BORDER_PRESETS } from "../lib/table";
import { newDrawEl, normalizeDoc, type DrawEl, type FlowDoc } from "../lib/types";
import { buildExportSvg } from "../components/exportSvg";
import { fromPcSheets, toPcSheets } from "../lib/pcCompat";

let fail = 0;
const check = (name: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`);
  if (!ok) fail++;
};
const seg = (el: DrawEl, orient: "v" | "h", boundary: number, index: number) =>
  tableBorderSegments(el).find((s) => s.orient === orient && s.boundary === boundary && s.index === index);

const base = (): DrawEl => newDrawEl("table", { rows: 3, cols: 3, cells: [["a", "b", "c"], ["d", "e", "f"], ["g", "h", "i"]] });

// 1. 既存JSON互換: cellBorders未指定は従来表示（内側1.4・外枠=strokeWidth）
{
  const el = base();
  check("互換:内側既定1.4", seg(el, "v", 1, 0)?.style.width === 1.4 && seg(el, "h", 1, 0)?.style.width === 1.4);
  check("互換:外枠=strokeWidth", seg(el, "v", 0, 0)?.style.width === el.strokeWidth && seg(el, "h", 3, 2)?.style.width === el.strokeWidth);
  const preset = { ...base(), tableBorders: BORDER_PRESETS.submit.borders };
  check("互換:プリセット外枠2.5/見出し下2.5/内側0.75",
    seg(preset, "v", 0, 0)?.style.width === 2.5 && seg(preset, "h", 1, 0)?.style.width === 2.5 && seg(preset, "v", 1, 1)?.style.width === 0.75);
  const none = { ...base(), tableBorders: BORDER_PRESETS.none.borders };
  check("互換:格子なしは内側セグメント無し", !seg(none, "v", 1, 0) && !!seg(none, "v", 0, 0));
}

// 2. 個別指定がプリセットより優先（太さ・線種・色・なし）
{
  const el: DrawEl = { ...base(), tableBorders: BORDER_PRESETS.submit.borders, cellBorders: {
    "1_1": { bottom: { width: 4, style: "double", color: "#dc2626" }, left: { width: 0, style: "solid" } },
    "0_2": { top: { width: 0.75, style: "dashed", color: "#2563eb" } },
  } };
  const b = seg(el, "h", 2, 1);
  check("個別:下辺 二重4赤", b?.style.width === 4 && b?.style.style === "double" && b?.style.color === "#dc2626");
  check("個別:左辺 なしで消える", !seg(el, "v", 1, 1));
  const t = seg(el, "h", 0, 2);
  check("個別:外枠の一部だけ破線青", t?.style.style === "dashed" && t?.style.color === "#2563eb" && seg(el, "h", 0, 0)?.style.width === 2.5);
  check("個別:隣接辺はプリセットのまま", seg(el, "h", 2, 0)?.style.width === 0.75);
}

// 3. applyCellBorders: 範囲外枠・内側・対辺への書き込み・クリア
{
  const el = base();
  const cb = applyCellBorders(el, { r1: 0, r2: 1, c1: 0, c2: 1 }, "outer", { width: 4, style: "solid", color: "#000000" });
  const el2 = { ...el, cellBorders: cb };
  check("適用:範囲外枠", seg(el2, "h", 0, 0)?.style.width === 4 && seg(el2, "v", 2, 1)?.style.width === 4 && seg(el2, "h", 2, 1)?.style.width === 4);
  check("適用:範囲内側は未指定のまま", seg(el2, "v", 1, 0)?.style.width === 1.4);
  check("適用:対辺にも書かれる", cb["2_0"]?.top?.width === 4 && cb["0_2"]?.left?.width === 4);
  const cbInner = applyCellBorders(el, { r1: 0, r2: 2, c1: 0, c2: 2 }, "innerH", { width: 2.5, style: "dotted" });
  const el3 = { ...el, cellBorders: cbInner };
  check("適用:内側・横のみ", seg(el3, "h", 1, 0)?.style.style === "dotted" && seg(el3, "v", 1, 0)?.style.width === 1.4 && seg(el3, "h", 0, 0)?.style.width === el.strokeWidth);
  const cleared = applyCellBorders(el2, { r1: 0, r2: 1, c1: 0, c2: 1 }, "outer", null);
  check("クリア:個別指定が消えプリセット表示へ", Object.keys(cleared).length === 0);
  const oneSide = applyCellBorders(el, { r1: 1, r2: 1, c1: 1, c2: 1 }, "bottom", { width: 4, style: "solid" });
  check("適用:単一辺", seg({ ...el, cellBorders: oneSide }, "h", 2, 1)?.style.width === 4 && seg({ ...el, cellBorders: oneSide }, "h", 1, 1)?.style.width === 1.4);
}

// 4. 結合セル: 内部辺なし・アンカーの下辺が結合範囲の下端に出る
{
  const el: DrawEl = { ...base(), merges: [{ r: 0, c: 0, rs: 2, cs: 2 }],
    cellBorders: { "0_0": { bottom: { width: 4, style: "solid", color: "#dc2626" }, right: { width: 2.5, style: "dashed" } } } };
  check("結合:内部横線なし", !seg(el, "h", 1, 0) && !seg(el, "h", 1, 1));
  check("結合:内部縦線なし", !seg(el, "v", 1, 0) && !seg(el, "v", 1, 1));
  check("結合:アンカー下辺が下端に", seg(el, "h", 2, 0)?.style.color === "#dc2626" && seg(el, "h", 2, 1)?.style.color === "#dc2626");
  check("結合:アンカー右辺が右端の各行に", seg(el, "v", 2, 0)?.style.style === "dashed" && seg(el, "v", 2, 1)?.style.style === "dashed");
}

// 5. 行列挿入・削除でキー追従（cellStylesとは分離維持）
{
  const el: DrawEl = { ...base(), cellBorders: { "1_1": { bottom: { width: 4, style: "solid" } } }, cellStyles: { "1_1": { bold: true } } };
  const ins = remapTableMeta(el, "row", "insert", 0);
  check("挿入:行追加で下へ追従", !!(ins.cellBorders as any)["2_1"] && !!(ins.cellStyles as any)["2_1"]);
  const del = remapTableMeta(el, "col", "delete", 0);
  check("削除:列削除で左へ追従", !!(del.cellBorders as any)["1_0"]);
  const delOwn = remapTableMeta(el, "row", "delete", 1);
  check("削除:自セル行は消える", Object.keys(delOwn.cellBorders as any).length === 0);
}

// 6. SVG書き出し反映
{
  const el: DrawEl = { ...base(), x: 100, y: 100, w: 360, h: 120,
    cellBorders: { "1_1": { bottom: { width: 4, style: "double", color: "#dc2626" } } } };
  const doc: FlowDoc = normalizeDoc({ id: "d", title: "t", updatedAt: 0, nodes: [], edges: [], stamps: [], elements: [el] });
  const svg = buildExportSvg(doc);
  check("SVG:個別罫線の色・二重線", svg.includes('stroke="#dc2626"') && (svg.match(/#dc2626/g) || []).length >= 2);
}

// 7. PC互換JSON往復で保持
{
  const el: DrawEl = { ...base(), cellBorders: { "1_1": { bottom: { width: 4, style: "double", color: "#dc2626" } } } };
  const doc: FlowDoc = normalizeDoc({ id: "d", title: "t", updatedAt: 0, nodes: [], edges: [], stamps: [], elements: [el] });
  const pc = toPcSheets(doc) as any;
  const back = fromPcSheets(pc)!.doc;
  const tbl = (back.elements || []).find((e: DrawEl) => e.kind === "table");
  // 同梱データ（sheet.mobile）を外しても追加フィールドから復元できること
  const pcNoMobile = JSON.parse(JSON.stringify(pc));
  delete pcNoMobile.sheets[0].mobile;
  const tbl2 = (fromPcSheets(pcNoMobile)!.doc.elements || []).find((e: DrawEl) => e.kind === "table");
  check("PC往復:同梱なしでもcellBorders復元", tbl2?.cellBorders?.["1_1"]?.bottom?.style === "double", JSON.stringify(tbl2?.cellBorders));
  check("PC往復:cellBorders保持", tbl?.cellBorders?.["1_1"]?.bottom?.width === 4 && tbl?.cellBorders?.["1_1"]?.bottom?.color === "#dc2626",
    JSON.stringify(tbl?.cellBorders));
}

console.log(fail ? `\n${fail} FAIL` : "\nALL PASS");
process.exit(fail ? 1 : 0);
