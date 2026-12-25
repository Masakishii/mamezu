// スタンプ同期の自動検証: モックbundle + standalone起動 + API確認 + UI操作 + 実bundle確認
import { createRequire } from "node:module";
const require2 = createRequire(path.resolve(process.env.HOME, "workspace/.pwtest/package.json"));
const { chromium } = require2("playwright-core");
const CHROME = path.resolve(process.env.HOME, ".cache/ms-playwright/chromium-1260/chrome-linux64/chrome");
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.env.HOME, "workspace/mamezu-mobile");
const OUT = path.resolve(process.env.HOME, "workspace/proactivity/flow-studio-mobile-2026-12-20");
fs.mkdirSync(OUT, { recursive: true });
const STATE = "/tmp/mock-bundle-state.json";
const results = [];
const log = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`);
};

fs.cpSync(path.join(ROOT, "public"), path.join(ROOT, ".next/standalone/public"), { recursive: true });
fs.cpSync(path.join(ROOT, ".next/static"), path.join(ROOT, ".next/standalone/.next/static"), { recursive: true });

const procs = [];
function startProc(cmd, args, env, name) {
  const p = spawn(cmd, args, { cwd: ROOT, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
  p.stdout.on("data", (d) => process.stdout.write(`[${name}] ${d}`));
  p.stderr.on("data", (d) => process.stderr.write(`[${name}] ${d}`));
  procs.push(p);
  return p;
}

async function waitFor(url, timeoutMs = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

const APP_PASS = "testpass123456";
const BASE = "http://127.0.0.1:3215";
const MOCK_URL = "http://127.0.0.1:8898/api/stamp-packs/bundle";

// ---- モックbundleの状態 ----
const opsItem = (id, name, cx) => ({
  id,
  cat: "17",
  catName: "ヒヤリ危険エフェクト・死角・災害現象",
  rawName: name,
  kw: "同期テスト;ヒヤリ",
  w: 56,
  h: 56,
  vb: [0, 0, 100, 100],
  ops: [
    ["l", 8, 92, 92, 92, "#111111", 3.5, ""],
    ["c", cx, 40, 14, "#ffffff", "#111111", 4.5, ""],
    ["t", 50, 85, "注意", 14, "#111111", "middle", "bold"],
  ],
});
const svgItem = {
  id: "sync_test_svg",
  cat: "01B",
  catName: "作業員・人物（地面横棒なし・OK/NG）",
  name: "同期SVGスタンプ",
  keywords: "同期;SVG",
  w: 56,
  h: 56,
  svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="30" fill="none" stroke="#111111" stroke-width="5"/></svg>',
};
const cats = [
  { id: "17", name: "ヒヤリ危険エフェクト・死角・災害現象", icon: "⚠️" },
  { id: "01B", name: "作業員・人物（地面横棒なし・OK/NG）", icon: "🧍" },
];
function setState(hash, items) {
  fs.writeFileSync(STATE, JSON.stringify({ hash, packs: [{ packId: "mock_pack", packName: "モックパック", categories: cats, items }] }));
}

async function syncPost(headers, body) {
  const r = await fetch(`${BASE}/api/stamps/sync`, { method: "POST", headers, body: JSON.stringify(body) });
  let j = {};
  try {
    j = await r.json();
  } catch {}
  return { status: r.status, j };
}

async function main() {
  setState("hash-v1", [opsItem("sync_test_a", "同期テストA", 40), opsItem("sync_test_b", "同期テストB", 60), svgItem]);
  startProc("node", ["tests/mock-stamp-bundle.mjs"], { MOCK_BUNDLE_PORT: "8898", MOCK_BUNDLE_STATE: STATE }, "mock-bundle");
  startProc("node", [".next/standalone/server.js"], { PORT: "3215", HOSTNAME: "127.0.0.1", APP_PASSWORD: APP_PASS }, "app");
  log("app starts", await waitFor(`${BASE}/api/health`));
  await waitFor("http://127.0.0.1:8898/");

  // ---- API検証 ----
  const unauth = await syncPost({ "Content-Type": "application/json" }, { url: MOCK_URL });
  log("unauthenticated sync returns 401", unauth.status === 401, String(unauth.status));

  const login = await fetch(`${BASE}/api/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: APP_PASS }),
  });
  const cookie = (login.headers.get("set-cookie") || "").split(";")[0];
  const H = { Cookie: cookie, "Content-Type": "application/json" };

  const s1 = await syncPost(H, { url: MOCK_URL });
  log("first sync ok", s1.j.ok === true && s1.j.hash === "hash-v1" && s1.j.unchanged === false, s1.j.error || "");
  const items1 = s1.j.pack?.items || [];
  log("first sync converts 3 items (ops+svg)", items1.length === 3, `items=${items1.length}`);
  const convA = items1.find((i) => i.id === "sync_test_a");
  log(
    "ops converted to svg with shapes+text",
    !!convA && convA.svg.includes("<line") && convA.svg.includes("<circle") && convA.svg.includes("注意") && convA.name === "同期テストA" && convA.catName.includes("ヒヤリ"),
    convA ? convA.svg.slice(0, 80) : "missing"
  );
  log("pack categories included", (s1.j.pack?.categories || []).some((c) => c.id === "17"));

  const s2 = await syncPost(H, { url: MOCK_URL, knownHash: "hash-v1" });
  log("same hash returns unchanged", s2.j.ok === true && s2.j.unchanged === true && !s2.j.pack);

  // 追加あり: hash変更 + 1点追加 + 1点変更 + 1点削除
  setState("hash-v2", [opsItem("sync_test_a", "同期テストA改", 45), svgItem, opsItem("sync_test_c", "同期テストC", 50)]);
  const s3 = await syncPost(H, { url: MOCK_URL, knownHash: "hash-v1" });
  const items3 = s3.j.pack?.items || [];
  log("changed hash returns new pack", s3.j.ok === true && s3.j.hash === "hash-v2" && items3.length === 3, s3.j.error || "");
  log("new item present, removed item gone", items3.some((i) => i.id === "sync_test_c") && !items3.some((i) => i.id === "sync_test_b"));

  // 取得失敗ケース
  const sDead = await syncPost(H, { url: "http://127.0.0.1:9/bundle" });
  log("dead url returns error with reason", sDead.j.ok === false && /接続できません/.test(sDead.j.error || ""), sDead.j.error || "");
  fs.writeFileSync(STATE, JSON.stringify({ fail: 503 }));
  const sHttp = await syncPost(H, { url: MOCK_URL });
  log("http 503 returns error with status", sHttp.j.ok === false && /503/.test(sHttp.j.error || ""), sHttp.j.error || "");
  fs.writeFileSync(STATE, JSON.stringify({ raw: "this is not a bundle" }));
  const sBad = await syncPost(H, { url: MOCK_URL });
  log("bad format returns error", sBad.j.ok === false && /形式/.test(sBad.j.error || ""), sBad.j.error || "");
  const sBadUrl = await syncPost(H, { url: "ftp://example.com/x" });
  log("non-http url rejected", sBadUrl.j.ok === false && sBadUrl.status === 400, sBadUrl.j.error || "");

  // ---- 実bundle確認 ----
  const sReal = await syncPost(H, {});
  const realItems = sReal.j.pack?.items || [];
  log("real bundle sync ok (1612 items)", sReal.j.ok === true && realItems.length === 1612, `items=${realItems.length} ${sReal.j.error || ""} hash=${sReal.j.hash || ""}`);
  const stdPack = JSON.parse(fs.readFileSync(path.resolve(process.env.HOME, "workspace/your_files/スタンプ2130点_標準パック.json"), "utf8"));
  const allIds = new Set([...stdPack.items.map((i) => i.id), ...realItems.map((i) => i.id)]);
  log("standard 2130 + synced 1612 = 3742 unique", allIds.size === 3742, `unique=${allIds.size}`);
  log("real items all have svg", realItems.every((i) => typeof i.svg === "string" && i.svg.includes("<svg")));
  log("real conversion errors zero", (sReal.j.errors || []).length === 0, JSON.stringify((sReal.j.errors || []).slice(0, 3)));

  // ---- UI検証 ----
  setState("hash-v1", [opsItem("sync_test_a", "同期テストA", 40), opsItem("sync_test_b", "同期テストB", 60), svgItem]);
  const browser = await chromium.launch({ executablePath: CHROME });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const [cname, cval] = cookie.split("=");
  await ctx.addCookies([{ name: cname, value: cval, url: BASE }]);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("PAGEERROR", e.message));

  await page.goto(`${BASE}/?screen=stamps`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  // 同期先URLをモックへ変更
  await page.locator(".sync-settings summary").first().click();
  await page.locator(".sync-settings .text-input").first().fill(MOCK_URL);
  await page.getByRole("button", { name: "URLを保存" }).first().click();
  await page.getByRole("button", { name: "スタンプ同期" }).first().click();
  await page.waitForFunction(() => document.body.innerText.includes("同期完了"), null, { timeout: 20000 });
  const body1 = await page.evaluate(() => document.body.innerText);
  log("UI first sync shows counts", body1.includes("全 3 点（追加 3・更新 0・削除 0）"), body1.match(/同期完了[^\n]*/)?.[0] || "");
  log("UI shows last sync time", /最終同期:/.test(body1));
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, "pc_stamp_sync.png") });
  console.log("shot pc_stamp_sync.png");

  // 同期スタンプが検索で見つかる（分類17チップ）
  await page.getByRole("button", { name: /17 ヒヤリ/ }).first().click();
  await page.waitForTimeout(500);
  const gridText = await page.evaluate(() => document.querySelector(".stamp-grid")?.textContent || "");
  log("synced stamps visible in palette", gridText.includes("同期テストA") && gridText.includes("同期テストB"), gridText.slice(0, 60));

  // 再同期（更新なし）
  await page.getByRole("button", { name: "スタンプ同期" }).first().click();
  await page.waitForFunction(() => document.body.innerText.includes("更新はありませんでした"), null, { timeout: 20000 });
  log("UI second sync shows unchanged", true);

  // 追加ありで再同期（差分表示）
  setState("hash-v2", [opsItem("sync_test_a", "同期テストA改", 45), svgItem, opsItem("sync_test_c", "同期テストC", 50)]);
  await page.getByRole("button", { name: "スタンプ同期" }).first().click();
  await page.waitForFunction(() => document.body.innerText.includes("追加 1・更新 1・削除 1"), null, { timeout: 20000 });
  log("UI diff counts shown (add1/update1/remove1)", true);

  // 取得失敗でも既存スタンプが残る
  fs.writeFileSync(STATE, JSON.stringify({ fail: 500 }));
  await page.getByRole("button", { name: "スタンプ同期" }).first().click();
  await page.waitForFunction(() => document.body.innerText.includes("既存のスタンプはそのまま使えます"), null, { timeout: 20000 });
  const gridAfterFail = await page.evaluate(() => document.querySelector(".stamp-grid")?.textContent || "");
  log("UI failure keeps existing stamps", gridAfterFail.includes("同期テストA改"), gridAfterFail.slice(0, 60));

  // 再読み込み後も同期スタンプが残る（IndexedDB保存）
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  const bodyReload = await page.evaluate(() => document.body.innerText);
  log("synced stamps persist after reload", bodyReload.includes("最終同期:") && bodyReload.includes("同期3点"), bodyReload.match(/最終同期[^\n]*/)?.[0] || "");

  // スマホ表示
  const sp = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await sp.addCookies([{ name: cname, value: cval, url: BASE }]);
  const spPage = await sp.newPage();
  await spPage.goto(`${BASE}/?screen=stamps`, { waitUntil: "networkidle" });
  await spPage.waitForTimeout(1200);
  await spPage.evaluate(() => document.querySelector(".sync-box")?.scrollIntoView());
  await spPage.waitForTimeout(500);
  await spPage.screenshot({ path: path.join(OUT, "sp_stamp_sync.png") });
  console.log("shot sp_stamp_sync.png");
  const spBody = await spPage.evaluate(() => document.body.innerText);
  log("mobile shows sync section", spBody.includes("描画システムと同期") && spBody.includes("スタンプ同期"));

  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n=== stamp-sync verify: ${results.length - failed.length}/${results.length} passed ===`);
  fs.writeFileSync(path.join(OUT, "verify_stamp_sync_results.json"), JSON.stringify(results, null, 1));
  process.exitCode = failed.length ? 1 : 0;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    for (const p of procs) p.kill("SIGTERM");
  });
