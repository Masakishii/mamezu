// 付箋（sticky）・日時自動更新スタンプ（datestamp）の自動検証
// 実行: npx tsx tests/verify-sticky-datestamp.ts
import { newDrawEl, normalizeDoc, type FlowDoc } from "../lib/types";
import { DATE_FORMATS, STAMP_SHAPES, STICKY_PRESETS, STICKY_SHAPES, datestampLayout, datestampPaths, elDateText, formatStampDate, stickyPath } from "../lib/stickyDate";
import { elementBounds, elementPath } from "../lib/geometry";
import { buildExportSvg } from "../components/exportSvg";
import { fromPcSheets, toPcSheetsWithReport } from "../lib/pcCompat";
import { exportPdf } from "../lib/pdf";

let fail = 0;
const check = (name: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`);
  if (!ok) fail++;
};

const fixed = new Date(2026, 11, 26, 9, 41);

// 1. 形状10種・色9系統・枠5種・形式
check("付箋形状10種", STICKY_SHAPES.length === 10 && STICKY_SHAPES.every((s) => stickyPath(0, 0, 220, 160, s.id).startsWith("M")));
check("付箋色9系統", Object.keys(STICKY_PRESETS).length === 9);
check("日時枠 丸/二重丸/角ほか", STAMP_SHAPES.length === 5 && datestampPaths(0, 0, 150, 150, "double_circle").length === 2 && datestampPaths(0, 0, 150, 150, "none").length === 0);
check("形式切替", formatStampDate(fixed, "yyyy/mm/dd") === "2026/12/26" && formatStampDate(fixed, "reiwa") === "R8.12.26" && formatStampDate(fixed, "yyyy/mm/dd hh:mm") === "2026/12/26 09:41" && DATE_FORMATS.length === 8);

// 2. 既定値と自動更新／固定
{
  const st = newDrawEl("sticky");
  const ds = newDrawEl("datestamp");
  check("付箋既定", st.stickyShape === "rounded" && st.stickyColor === "yellow" && st.dateAuto === false && !!st.dateFixed);
  check("日時印既定は自動更新", ds.dateAuto === true && ds.stampShape === "double_circle");
  check("自動更新は現在日時", elDateText({ ...ds, dateFormat: "yyyy/mm/dd" }, fixed) === "2026/12/26");
  check("固定日時は固定表示", elDateText({ ...ds, dateAuto: false, dateFixed: fixed.toISOString(), dateFormat: "yyyy-mm-dd" }, new Date(2030, 0, 1)) === "2026-12-26");
  const lay = datestampLayout({ ...ds, stampTop: "椎名", stampBottom: "済" }, 0, 0, 150, 150, fixed);
  check("上段/日付/下段と区切り", lay.top === "椎名" && lay.date === "2026/12/26" && lay.bottom === "済" && lay.sepTopY !== null && lay.sepBottomY !== null);
  check("{DATE}置換", datestampLayout({ ...ds, stampTop: "{DATE}確認" }, 0, 0, 200, 150, fixed).top === "2026/12/26確認");
}

// 3. 既存JSON互換・不正値の正規化（落ちない）
{
  const doc = normalizeDoc({
    id: "d1", title: "旧", updatedAt: 1, nodes: [], edges: [], stamps: [],
    elements: [
      { id: "a", kind: "rect", x: 0, y: 0, w: 10, h: 10, color: "#000", strokeWidth: 2, lineStyle: "solid", fillOpacity: 100 },
      { id: "b", kind: "sticky", x: 0, y: 0, w: 220, h: 160, color: "#000", strokeWidth: 2, lineStyle: "solid", fillOpacity: 100, stickyShape: "bogus", stickyColor: "bogus", dateFormat: "bogus", dateFixed: "not-a-date" },
      { id: "c", kind: "datestamp", x: 0, y: 0, w: 150, h: 150, color: "#f00", strokeWidth: 3, lineStyle: "solid", fillOpacity: 100 },
    ],
  } as unknown as FlowDoc);
  const b = doc.elements![1];
  const c = doc.elements![2];
  check("不正値は既定へ", b.stickyShape === "rounded" && b.stickyColor === "yellow" && b.dateFormat === "yyyy/mm/dd" && b.dateFixed === undefined);
  check("欠けは既定へ", c.stampShape === "double_circle" && c.dateAuto === true && c.stampTop === "");
  check("外接矩形・パス", elementBounds(b).w === 220 && elementPath(c).length > 0);
}

// 4. SVG書き出し
const doc: FlowDoc = normalizeDoc({
  id: "d2", title: "付箋と日時印", updatedAt: 1, nodes: [], edges: [], stamps: [],
  elements: [
    newDrawEl("sticky", { x: 80, y: 80, text: "確認メモ", stickyShape: "dogear", stickyColor: "pink", stickyWithDate: true, dateAuto: false, dateFixed: fixed.toISOString() }),
    newDrawEl("datestamp", { x: 400, y: 80, stampTop: "椎名", stampBottom: "済", dateAuto: false, dateFixed: fixed.toISOString() }),
  ],
});
{
  const svg = buildExportSvg(doc);
  check("SVGに付箋本文・日時", svg.includes("確認メモ") && svg.includes("2026/12/26"));
  check("SVGに上段/下段", svg.includes("椎名") && svg.includes("済"));
}

// 5. PC互換: 近似出力＋sheet.mobile往復＋mobile喪失時の復元（クラッシュしない）
{
  const { sheets, report } = toPcSheetsWithReport(doc);
  const objs = (sheets[0] as { objects: Record<string, unknown>[] }).objects;
  check("PC近似出力", objs.some((o) => o.mobileKind === "sticky") && objs.some((o) => o.mobileKind === "datestamp") && report.skipped.length === 0, JSON.stringify(report.skipped));
  const back = fromPcSheets({ sheets });
  check("sheet.mobile往復", back?.doc.elements?.filter((e) => e.kind === "sticky" || e.kind === "datestamp").length === 2);
  const stripped = JSON.parse(JSON.stringify({ sheets }));
  delete stripped.sheets[0].mobile;
  const back2 = fromPcSheets(stripped);
  const kinds = back2?.doc.elements?.map((e) => e.kind) || [];
  check("mobile喪失時も追加フィールドから復元", kinds.includes("sticky") && kinds.includes("datestamp"), kinds.join(","));
  check("復元した付箋の形状・色", back2?.doc.elements?.find((e) => e.kind === "sticky")?.stickyShape === "dogear");
}

// 6. PDF出力（ベクター変換で落ちない）
async function main() {
  const res = await exportPdf(doc);
  check("PDF生成", res.bytes.length > 1000 && res.pages >= 1, `bytes=${res.bytes.length} pages=${res.pages}`);
  console.log(fail ? `\n${fail}件 FAIL` : "\n全件 PASS");
  process.exit(fail ? 1 : 0);
}
void main();
