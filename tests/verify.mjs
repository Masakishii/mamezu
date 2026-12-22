// 豆図UI拡張の自動検証: スクリーンショット + 手動接続/描画/JSON往復/PDFの自動操作確認
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = "http://localhost:3210";
const OUT = path.resolve(process.env.HOME, "workspace/proactivity/flow-studio-mobile-2026-12-20");
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const log = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`);
};

const browser = await chromium.launch();

async function shot(page, name) {
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, name) });
  console.log("shot", name);
}

async function gotoScreen(page, screen) {
  await page.goto(`${BASE}/?screen=${screen}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(900);
}

async function centerOf(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, selector);
}

async function getDoc(page) {
  return page.evaluate(() => window.__MAMEZU__?.getDoc());
}
async function getSel(page) {
  return page.evaluate(() => window.__MAMEZU__?.getSel());
}

// ---------- PC スクリーンショット ----------
const pc = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const pcPage = await pc.newPage();
pcPage.on("pageerror", (e) => console.log("PAGEERROR(pc)", e.message));
await pcPage.goto(BASE, { waitUntil: "networkidle" });
await shot(pcPage, "pc_home.png");
await gotoScreen(pcPage, "draw");
await shot(pcPage, "pc_canvas_draw.png");
await gotoScreen(pcPage, "draw-select");
await shot(pcPage, "pc_canvas_table_props.png");
await gotoScreen(pcPage, "flow");
await shot(pcPage, "pc_flow.png");
await gotoScreen(pcPage, "connect");
await shot(pcPage, "pc_flow_connect.png");
await gotoScreen(pcPage, "edge");
await shot(pcPage, "pc_flow_edge.png");
await gotoScreen(pcPage, "stamps");
await shot(pcPage, "pc_stamps.png");
await gotoScreen(pcPage, "presets");
await shot(pcPage, "pc_presets.png");
await gotoScreen(pcPage, "layers");
await shot(pcPage, "pc_layers.png");
await gotoScreen(pcPage, "schedule");
await shot(pcPage, "pc_schedule.png");
await gotoScreen(pcPage, "network");
await shot(pcPage, "pc_network.png");
await gotoScreen(pcPage, "share");
await shot(pcPage, "pc_share.png");
await gotoScreen(pcPage, "pdf");
await shot(pcPage, "pc_pdf.png");

// ---------- スマホ スクリーンショット ----------
const sp = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const spPage = await sp.newPage();
spPage.on("pageerror", (e) => console.log("PAGEERROR(sp)", e.message));
await spPage.goto(BASE, { waitUntil: "networkidle" });
await shot(spPage, "sp_home.png");
await gotoScreen(spPage, "draw");
await shot(spPage, "sp_canvas_draw.png");
await gotoScreen(spPage, "flow");
await shot(spPage, "sp_flow.png");
await gotoScreen(spPage, "connect");
await shot(spPage, "sp_flow_connect.png");
await gotoScreen(spPage, "edge");
await shot(spPage, "sp_flow_edge.png");
await gotoScreen(spPage, "stamps");
await shot(spPage, "sp_stamps.png");
await gotoScreen(spPage, "schedule");
await shot(spPage, "sp_schedule.png");
await gotoScreen(spPage, "share");
await shot(spPage, "sp_share.png");
await gotoScreen(spPage, "layers");
await shot(spPage, "sp_layers.png");
await gotoScreen(spPage, "draw-select");
await shot(spPage, "sp_table_props.png");

// ---------- 自動操作: 手動接続（接続→つなぎ替え→解除）+ Tab/Enter ----------
const page = pcPage;
await gotoScreen(page, "autotest");
let doc = await getDoc(page);
log("autotest doc loaded", !!doc && doc.nodes.length === 3 && doc.edges.length === 0, `nodes=${doc?.nodes.length} edges=${doc?.edges.length}`);
const [A, B, C] = doc.nodes.map((n) => n.id);

await page.click('[data-testid="tool-connect"]');
await page.waitForTimeout(200);
let cA = await centerOf(page, `[data-node-id="${A}"]`);
let cB = await centerOf(page, `[data-node-id="${B}"]`);
await page.mouse.click(cA.x, cA.y);
await page.waitForTimeout(200);
await page.mouse.click(cB.x, cB.y);
await page.waitForTimeout(300);
doc = await getDoc(page);
log("connect A->B by click-click", doc.edges.length === 1 && doc.edges[0].from === A && doc.edges[0].to === B, `edges=${JSON.stringify(doc.edges.map((e) => [e.from === A ? "A" : "?", e.to === B ? "B" : "?"]))}`);

// ラベル付け（接続直後のプロパティで「はい」）
await page.getByRole("button", { name: "はい", exact: true }).first().click();
await page.waitForTimeout(200);
doc = await getDoc(page);
log("edge label set", doc.edges[0]?.label === "はい", `label=${doc.edges[0]?.label}`);

// いったんノードCを選んでから、線の中点をクリックして線を選択
let cC = await centerOf(page, `[data-node-id="${C}"]`);
await page.mouse.click(cC.x, cC.y);
await page.waitForTimeout(200);
cA = await centerOf(page, `[data-node-id="${A}"]`);
cB = await centerOf(page, `[data-node-id="${B}"]`);
await page.mouse.click((cA.x + cB.x) / 2, (cA.y + cB.y) / 2);
await page.waitForTimeout(300);
let sel = await getSel(page);
log("edge selected by clicking line", sel.length === 1 && sel[0].kind === "edge", `sel=${JSON.stringify(sel)}`);

// 端点ドラッグで B -> C へつなぎ替え
const handle = await centerOf(page, '[data-edge-handle="to"]');
cC = await centerOf(page, `[data-node-id="${C}"]`);
await page.mouse.move(handle.x, handle.y);
await page.mouse.down();
await page.mouse.move((handle.x + cC.x) / 2, (handle.y + cC.y) / 2, { steps: 8 });
await page.mouse.move(cC.x, cC.y, { steps: 8 });
await page.waitForTimeout(200);
await shot(page, "pc_flow_rewire_drag.png");
await page.mouse.up();
await page.waitForTimeout(300);
doc = await getDoc(page);
log("rewire endpoint B->C by drag", doc.edges.length === 1 && doc.edges[0].to === C && doc.edges[0].from === A, `to=${doc.edges[0]?.to === C ? "C" : doc.edges[0]?.to} toSide=${doc.edges[0]?.toSide}`);

// 接続解除
await page.click('[data-testid="btn-delete-edge"]');
await page.waitForTimeout(300);
doc = await getDoc(page);
log("disconnect edge (nodes remain)", doc.edges.length === 0 && doc.nodes.length === 3, `edges=${doc.edges.length} nodes=${doc.nodes.length}`);

// ドラッグ接続（元ノードからドラッグして先で離す）
cA = await centerOf(page, `[data-node-id="${A}"]`);
cB = await centerOf(page, `[data-node-id="${B}"]`);
await page.click('[data-testid="tool-connect"]');
await page.mouse.move(cA.x, cA.y);
await page.mouse.down();
await page.mouse.move((cA.x + cB.x) / 2, (cA.y + cB.y) / 2, { steps: 8 });
await page.mouse.move(cB.x, cB.y, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(300);
doc = await getDoc(page);
log("connect A->B by drag", doc.edges.length === 1 && doc.edges[0].from === A && doc.edges[0].to === B, `edges=${doc.edges.length}`);

// Tab=子ノード追加 / Enter=兄弟ノード追加
cA = await centerOf(page, `[data-node-id="${A}"]`);
await page.mouse.click(cA.x, cA.y);
await page.waitForTimeout(200);
await page.keyboard.press("Tab");
await page.waitForTimeout(300);
doc = await getDoc(page);
const childEdge = doc.edges.find((e) => e.from === A && e.to !== B);
log("Tab adds child node", doc.nodes.length === 4 && !!childEdge, `nodes=${doc.nodes.length}`);
cA = await centerOf(page, `[data-node-id="${A}"]`);
await page.mouse.click(cA.x, cA.y);
await page.waitForTimeout(200);
await page.keyboard.press("Enter");
await page.waitForTimeout(300);
doc = await getDoc(page);
log("Enter adds sibling node", doc.nodes.length === 5, `nodes=${doc.nodes.length} edges=${doc.edges.length}`);
await shot(page, "pc_autotest_result.png");

// Deleteキーで選択ノード削除（接続エッジも消える）
// 文字編集中はDeleteが文字削除になるため、キャンバス上のノードをクリックしてフォーカスを外してから押す
sel = await getSel(page);
const selNodeId = sel[0]?.id;
if (selNodeId) {
  const cSel = await centerOf(page, `[data-node-id="${selNodeId}"]`);
  await page.mouse.click(cSel.x, cSel.y);
  await page.waitForTimeout(200);
}
await page.keyboard.press("Delete");
await page.waitForTimeout(300);
doc = await getDoc(page);
log("Delete key removes node", doc.nodes.length === 4, `nodes=${doc.nodes.length} edges=${doc.edges.length}`);

// Undo/Redo
await page.keyboard.press("Control+z");
await page.waitForTimeout(200);
doc = await getDoc(page);
log("Ctrl+Z undo", doc.nodes.length === 5, `nodes=${doc.nodes.length}`);
await page.keyboard.press("Control+Shift+z");
await page.waitForTimeout(200);
doc = await getDoc(page);
log("Ctrl+Shift+Z redo", doc.nodes.length === 4, `nodes=${doc.nodes.length}`);

// ---------- 描画ツール確認 ----------
await gotoScreen(page, "autotest");
doc = await getDoc(page);
const svgBox = await page.evaluate(() => {
  const r = document.querySelector('[data-testid="canvas"]').getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
});
const cx = svgBox.x + svgBox.w * 0.45;
const cy = svgBox.y + svgBox.h * 0.55;
// 矩形ドラッグ
await page.click('[data-testid="tool-rect"]');
await page.mouse.move(cx, cy);
await page.mouse.down();
await page.mouse.move(cx + 130, cy + 80, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(250);
doc = await getDoc(page);
log("rect tool drag creates element", (doc.elements || []).some((e) => e.kind === "rect"), `elements=${(doc.elements || []).map((e) => e.kind).join(",")}`);
// 表
await page.click('[data-testid="tool-table"]');
await page.mouse.click(cx + 40, cy + 150);
await page.waitForTimeout(250);
doc = await getDoc(page);
log("table tool places table", (doc.elements || []).some((e) => e.kind === "table" && e.rows === 3 && e.cols === 3), "");
// 寸法線（2点クリック）
await page.click('[data-testid="tool-dimension"]');
await page.mouse.click(cx - 60, cy + 240);
await page.waitForTimeout(150);
await page.mouse.click(cx + 160, cy + 240);
await page.waitForTimeout(250);
doc = await getDoc(page);
log("dimension tool 2-click creates dimension", (doc.elements || []).some((e) => e.kind === "dimension"), "");
// 多角形（3点 + 確定）
await page.click('[data-testid="tool-polygon"]');
await page.mouse.click(cx + 220, cy - 40);
await page.mouse.click(cx + 300, cy + 60);
await page.mouse.click(cx + 170, cy + 60);
await page.waitForTimeout(150);
await page.click('[data-testid="btn-finish-points"]');
await page.waitForTimeout(250);
doc = await getDoc(page);
log("polygon tool creates polygon", (doc.elements || []).some((e) => e.kind === "polygon" && (e.points || []).length === 3), "");
// ペン
await page.click('[data-testid="tool-pen"]');
await page.mouse.move(cx - 160, cy - 60);
await page.mouse.down();
await page.mouse.move(cx - 110, cy - 20, { steps: 5 });
await page.mouse.move(cx - 60, cy - 50, { steps: 5 });
await page.mouse.up();
await page.waitForTimeout(250);
doc = await getDoc(page);
log("pen tool creates pen stroke", (doc.elements || []).some((e) => e.kind === "pen" && (e.points || []).length >= 2), `penPts=${(doc.elements || []).find((e) => e.kind === "pen")?.points?.length}`);
// コピー/貼付け
await page.keyboard.press("Control+a");
await page.waitForTimeout(150);
const beforePaste = (await getDoc(page)).nodes.length + ((await getDoc(page)).elements || []).length;
await page.keyboard.press("Control+c");
await page.keyboard.press("Control+v");
await page.waitForTimeout(300);
doc = await getDoc(page);
const afterPaste = doc.nodes.length + (doc.elements || []).length;
log("copy/paste duplicates selection", afterPaste > beforePaste, `${beforePaste} -> ${afterPaste}`);
await shot(page, "pc_draw_tools.png");

// ---------- 追加機能確認（略図・スタンプ・レイヤー・回転・整列・消しゴム） ----------
await gotoScreen(page, "autotest");
doc = await getDoc(page);
const elBefore = (doc.elements || []).length;
await page.getByRole("button", { name: "略図", exact: true }).click();
await page.waitForTimeout(300);
await page.locator(".preset-row").first().click();
await page.waitForTimeout(400);
doc = await getDoc(page);
sel = await getSel(page);
log("preset insert adds elements & selects them", (doc.elements || []).length > elBefore && sel.length > 0, `elements ${elBefore}->${(doc.elements || []).length}, sel=${sel.length}`);
await page.getByRole("button", { name: "スタンプ", exact: true }).first().click();
await page.waitForTimeout(300);
await page.locator(".stamp-main").first().click();
await page.waitForTimeout(200);
const svgBox2 = await page.evaluate(() => {
  const r = document.querySelector('[data-testid="canvas"]').getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
});
await page.mouse.click(svgBox2.x + svgBox2.w * 0.7, svgBox2.y + svgBox2.h * 0.3);
await page.waitForTimeout(300);
doc = await getDoc(page);
log("stamp palette click-place", doc.stamps.length === 1, `stamps=${doc.stamps.length}`);
// 回転（プロパティの90°ボタン）
doc = await getDoc(page);
const rotNodeId = doc.nodes[0].id;
const cRot = await centerOf(page, `[data-node-id="${rotNodeId}"]`);
await page.mouse.click(cRot.x, cRot.y);
await page.waitForTimeout(250);
await page.getByRole("button", { name: "プロパティ" }).click();
await page.waitForTimeout(250);
await page.getByRole("button", { name: "90°", exact: true }).click();
await page.waitForTimeout(250);
doc = await getDoc(page);
log("node rotation via property", doc.nodes[0].rotation === 90, `rotation=${doc.nodes[0].rotation}`);
await page.getByRole("button", { name: "0°", exact: true }).click();
await page.waitForTimeout(200);
// レイヤー非表示
await page.getByRole("button", { name: "レイヤー", exact: true }).click();
await page.waitForTimeout(300);
await page.locator(".layer-eye").first().click();
await page.waitForTimeout(250);
doc = await getDoc(page);
log("layer visibility toggle", doc.layers.some((l) => l.visible === false), `layers=${JSON.stringify(doc.layers.map((l) => l.visible))}`);
await page.locator(".layer-eye").first().click();
await page.waitForTimeout(250);
// 整列（全選択→上揃え）
await page.getByRole("button", { name: "プロパティ" }).click();
await page.keyboard.press("Control+a");
await page.waitForTimeout(200);
await page.getByRole("button", { name: "上揃え" }).click();
await page.waitForTimeout(300);
doc = await getDoc(page);
const nodeYs = doc.nodes.map((n) => Math.round(n.y));
log("align top aligns items", new Set(nodeYs).size === 1, `nodeYs=${nodeYs.join(",")}`);
// 消しゴム
const elCountBeforeErase = (doc.elements || []).length + doc.nodes.length + doc.stamps.length;
await page.click('[data-testid="tool-eraser"]');
const cErase = await centerOf(page, `[data-node-id="${rotNodeId}"]`);
await page.mouse.click(cErase.x, cErase.y);
await page.waitForTimeout(300);
doc = await getDoc(page);
log("eraser deletes item", doc.nodes.length === 2, `nodes=${doc.nodes.length} (before total ${elCountBeforeErase})`);
await shot(page, "pc_extra_features.png");

// ---------- PC版JSON往復（UI経由） ----------
await gotoScreen(page, "draw");
const orig = await getDoc(page);
const origCounts = { nodes: orig.nodes.length, elements: (orig.elements || []).length, edges: orig.edges.length, layers: (orig.layers || []).length };
await page.getByRole("button", { name: "ファイル" }).click();
await page.waitForTimeout(200);
const [dl1] = await Promise.all([
  page.waitForEvent("download"),
  page.getByRole("button", { name: "保存（JSON書き出し）" }).click(),
]);
const jsonPath = "/tmp/mamezu_roundtrip.json";
await dl1.saveAs(jsonPath);
log("JSON export via menu", fs.existsSync(jsonPath) && fs.statSync(jsonPath).size > 1000, `size=${fs.statSync(jsonPath).size}`);
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.locator('input[type="file"]').first().setInputFiles(jsonPath);
await page.waitForTimeout(800);
const reportVisible = await page.getByText("JSON読み込み結果").isVisible().catch(() => false);
log("import report dialog shown", reportVisible, "");
await shot(page, "pc_import_report.png");
doc = await getDoc(page);
const backCounts = { nodes: doc.nodes.length, elements: (doc.elements || []).length, edges: doc.edges.length, layers: (doc.layers || []).length };
log(
  "JSON roundtrip preserves structure",
  JSON.stringify(origCounts) === JSON.stringify(backCounts),
  `orig=${JSON.stringify(origCounts)} back=${JSON.stringify(backCounts)}`
);
// 再書き出しして構造比較
await page.getByRole("button", { name: "図を開く" }).click();
await page.waitForTimeout(300);
await page.getByRole("button", { name: "ファイル" }).click();
await page.waitForTimeout(200);
const [dl2] = await Promise.all([
  page.waitForEvent("download"),
  page.getByRole("button", { name: "保存（JSON書き出し）" }).click(),
]);
const jsonPath2 = "/tmp/mamezu_roundtrip2.json";
await dl2.saveAs(jsonPath2);
const j1 = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
const j2 = JSON.parse(fs.readFileSync(jsonPath2, "utf8"));
const d1 = j1.sheets[0].mobile.doc;
const d2 = j2.sheets[0].mobile.doc;
log(
  "re-export keeps doc structure",
  d1.nodes.length === d2.nodes.length && (d1.elements || []).length === (d2.elements || []).length && d1.edges.length === d2.edges.length,
  `nodes ${d1.nodes.length}->${d2.nodes.length}, elements ${(d1.elements || []).length}->${(d2.elements || []).length}, edges ${d1.edges.length}->${d2.edges.length}`
);

// ---------- PDF出力 ----------
await page.getByRole("button", { name: "ファイル" }).click();
await page.waitForTimeout(200);
await page.getByRole("button", { name: "PDF出力" }).click();
await page.waitForTimeout(300);
const [dlPdf] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), page.click('[data-testid="btn-pdf-run"]')]);
const pdfPath = "/tmp/mamezu_out.pdf";
await dlPdf.saveAs(pdfPath);
const pdfHead = fs.readFileSync(pdfPath).subarray(0, 4).toString();
log("PDF export produces PDF", pdfHead === "%PDF" && fs.statSync(pdfPath).size > 5000, `size=${fs.statSync(pdfPath).size}`);

// ---------- スマホ: タップ接続 ----------
await gotoScreen(spPage, "autotest");
let sdoc = await getDoc(spPage);
const [sA, sB] = sdoc.nodes.map((n) => n.id);
await spPage.tap('[data-testid="tool-connect"]');
await spPage.waitForTimeout(250);
const scA = await centerOf(spPage, `[data-node-id="${sA}"]`);
const scB = await centerOf(spPage, `[data-node-id="${sB}"]`);
await spPage.touchscreen.tap(scA.x, scA.y);
await spPage.waitForTimeout(250);
await spPage.touchscreen.tap(scB.x, scB.y);
await spPage.waitForTimeout(400);
sdoc = await getDoc(spPage);
log("SP tap-tap connect", sdoc.edges.length === 1 && sdoc.edges[0].from === sA && sdoc.edges[0].to === sB, `edges=${sdoc.edges.length}`);
await shot(spPage, "sp_autotest_connected.png");

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n==== ${results.length - failed.length}/${results.length} passed ====`);
fs.writeFileSync(path.join(OUT, "verify_results.json"), JSON.stringify(results, null, 2));
process.exit(failed.length ? 1 : 0);
