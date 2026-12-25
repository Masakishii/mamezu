// Nextcloud連携の自動検証: モックWebDAV + standalone起動 + API確認 + UI操作 + スクリーンショット
// 接続情報はブラウザ設定（リクエスト本文の nc）を優先し、無ければ .env を使う方式を検証する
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
const results = [];
const log = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`);
};

// standalone へ public / static をコピー（install-nodocker.sh と同じ手順）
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
async function loginCookie(base) {
  const r = await fetch(`${base}/api/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: APP_PASS }),
  });
  const cookie = (r.headers.get("set-cookie") || "").split(";")[0];
  return cookie;
}

const NC = { url: "http://127.0.0.1:8899", user: "testuser", appPassword: "test-app-pass", dir: "Mamezu" };

async function ncPost(base, headers, action, body = {}) {
  const r = await fetch(`${base}/api/nextcloud/${action}`, { method: "POST", headers, body: JSON.stringify(body) });
  let j = {};
  try {
    j = await r.json();
  } catch {}
  return { status: r.status, j };
}

async function main() {
  startProc("node", ["tests/mock-webdav.mjs"], { MOCK_DAV_PORT: "8899" }, "mock");
  startProc(
    "node",
    [".next/standalone/server.js"],
    {
      PORT: "3211",
      HOSTNAME: "127.0.0.1",
      APP_PASSWORD: APP_PASS,
      NEXTCLOUD_URL: "http://127.0.0.1:8899",
      NEXTCLOUD_USER: "testuser",
      NEXTCLOUD_APP_PASSWORD: "test-app-pass",
      NEXTCLOUD_DIR: "Mamezu",
    },
    "app-env"
  );
  startProc(
    "node",
    [".next/standalone/server.js"],
    { PORT: "3212", HOSTNAME: "127.0.0.1", APP_PASSWORD: APP_PASS, NEXTCLOUD_URL: "http://127.0.0.1:8899", NEXTCLOUD_USER: "testuser", NEXTCLOUD_APP_PASSWORD: "wrong-pass" },
    "app-badpass"
  );
  startProc("node", [".next/standalone/server.js"], { PORT: "3213", HOSTNAME: "127.0.0.1", APP_PASSWORD: APP_PASS }, "app-noenv");

  const BASE = "http://127.0.0.1:3211";
  const BASE3 = "http://127.0.0.1:3213";
  log("app starts", await waitFor(`${BASE}/api/health`));
  await waitFor("http://127.0.0.1:3212/api/health");
  await waitFor(`${BASE3}/api/health`);

  // ---- API検証（.env設定のみ） ----
  const unauth = await fetch(`${BASE}/api/nextcloud/status`);
  log("unauthenticated status returns 401 JSON", unauth.status === 401);

  const cookie = await loginCookie(BASE);
  const H = { Cookie: cookie, "Content-Type": "application/json" };

  const st = await (await fetch(`${BASE}/api/nextcloud/status`, { headers: H })).json();
  log("env status configured", st.ok && st.configured === true && st.dir === "Mamezu", JSON.stringify(st.missing));

  const health = await (await fetch(`${BASE}/api/health`)).json();
  log("health nextcloud.configured reflects env", health.nextcloud?.configured === true);

  const test = await ncPost(BASE, H, "test");
  log("env connection test ok (dir auto-created)", test.j.ok === true, test.j.error || "");

  const list0 = await ncPost(BASE, H, "list");
  log("env list empty after dir creation", list0.j.ok && list0.j.files.length === 0);

  const sheets = { sheets: [{ id: "s1", title: "テスト図", objects: [{ type: "rect", x: 10, y: 10, w: 100, h: 60 }] }] };
  const save1 = await ncPost(BASE, H, "save", { name: "テスト図.json", data: JSON.stringify(sheets) });
  log("env save ok", save1.j.ok && save1.j.name === "テスト図.json" && save1.j.size > 0, save1.j.error || "");

  const badSave = await ncPost(BASE, H, "save", { name: "x.json", data: "{\"foo\":1}" });
  log("save rejects non-sheets JSON", badSave.status === 400);

  const list1 = await ncPost(BASE, H, "list");
  log("env list shows saved file", list1.j.ok && list1.j.files.length === 1 && list1.j.files[0].name === "テスト図.json" && list1.j.files[0].size > 0 && !!list1.j.files[0].modified);

  const open1 = await ncPost(BASE, H, "open", { name: "テスト図.json" });
  log("env open returns sheets", open1.j.ok && open1.j.data?.sheets?.[0]?.title === "テスト図");

  const cookie2 = await loginCookie("http://127.0.0.1:3212");
  const badTest = await ncPost("http://127.0.0.1:3212", { Cookie: cookie2, "Content-Type": "application/json" }, "test");
  log("env wrong app password gives auth error", badTest.status === 401 && /認証/.test(badTest.j.error || ""), badTest.j.error || "");

  // ブラウザ設定が .env より優先される（誤ったパスワードを送ると認証エラーになる）
  const prioTest = await ncPost(BASE, H, "test", { nc: { ...NC, appPassword: "wrong-pass" } });
  log("browser settings take priority over env", prioTest.status === 401 && /認証/.test(prioTest.j.error || ""), prioTest.j.error || "");

  // ---- API検証（ブラウザ設定のみ。.env未設定のアプリ） ----
  const cookie3 = await loginCookie(BASE3);
  const H3 = { Cookie: cookie3, "Content-Type": "application/json" };

  const st3 = await (await fetch(`${BASE3}/api/nextcloud/status`, { headers: H3 })).json();
  log("no-env status lists missing vars", st3.ok && st3.configured === false && st3.missing.length === 3);
  const health3 = await (await fetch(`${BASE3}/api/health`)).json();
  log("no-env health configured=false", health3.nextcloud?.configured === false);

  const noCfg = await ncPost(BASE3, H3, "test");
  log("no settings at all guides to screen settings", noCfg.status === 400 && /接続設定/.test(noCfg.j.error || ""), noCfg.j.error || "");

  const incomplete = await ncPost(BASE3, H3, "test", { nc: { url: NC.url, user: "", appPassword: "", dir: "Mamezu" } });
  log("incomplete browser settings rejected with missing labels", incomplete.status === 400 && /ユーザー名/.test(incomplete.j.error || ""), incomplete.j.error || "");

  const badUrl = await ncPost(BASE3, H3, "test", { nc: { ...NC, url: "ftp://example.com" } });
  log("non-http URL rejected", badUrl.status === 400 && /http/.test(badUrl.j.error || ""), badUrl.j.error || "");

  const bTest = await ncPost(BASE3, H3, "test", { nc: NC });
  log("browser-settings connection test ok", bTest.j.ok === true, bTest.j.error || "");

  const bSave = await ncPost(BASE3, H3, "save", { nc: NC, name: "ブラウザ設定図.json", data: JSON.stringify(sheets) });
  log("browser-settings save ok", bSave.j.ok && bSave.j.name === "ブラウザ設定図.json", bSave.j.error || "");

  const bList = await ncPost(BASE3, H3, "list", { nc: NC });
  log("browser-settings list shows file", bList.j.ok && bList.j.files.some((f) => f.name === "ブラウザ設定図.json"));

  const bOpen = await ncPost(BASE3, H3, "open", { nc: NC, name: "ブラウザ設定図.json" });
  log("browser-settings open returns sheets", bOpen.j.ok && bOpen.j.data?.sheets?.[0]?.title === "テスト図");

  const bDel = await ncPost(BASE3, H3, "delete", { nc: NC, name: "ブラウザ設定図.json" });
  const bList2 = await ncPost(BASE3, H3, "list", { nc: NC });
  log("browser-settings delete removes file", bDel.j.ok && !bList2.j.files.some((f) => f.name === "ブラウザ設定図.json"));

  // ---- API検証（ログイン名＝メール形式、内部ユーザーIDが異なるケース） ----
  const NC_MAIL = { url: NC.url, user: "login@example.com", appPassword: "mail-app-pass", dir: "Mamezu" };
  const mTest = await ncPost(BASE3, H3, "test", { nc: NC_MAIL });
  log("email-login connection test ok (user id resolved)", mTest.j.ok === true, mTest.j.error || "");

  const mSave = await ncPost(BASE3, H3, "save", { nc: NC_MAIL, name: "メールログイン図.json", data: JSON.stringify(sheets) });
  log("email-login save ok", mSave.j.ok && mSave.j.name === "メールログイン図.json", mSave.j.error || "");

  const mList = await ncPost(BASE3, H3, "list", { nc: NC_MAIL });
  log("email-login list shows file", mList.j.ok && mList.j.files.some((f) => f.name === "メールログイン図.json"));

  const mOpen = await ncPost(BASE3, H3, "open", { nc: NC_MAIL, name: "メールログイン図.json" });
  log("email-login open returns sheets", mOpen.j.ok && mOpen.j.data?.sheets?.[0]?.title === "テスト図");

  const mDel = await ncPost(BASE3, H3, "delete", { nc: NC_MAIL, name: "メールログイン図.json" });
  const mList2 = await ncPost(BASE3, H3, "list", { nc: NC_MAIL });
  log("email-login delete removes file", mDel.j.ok && !mList2.j.files.some((f) => f.name === "メールログイン図.json"));

  const mBadPass = await ncPost(BASE3, H3, "test", { nc: { ...NC_MAIL, appPassword: "wrong-pass" } });
  log("email-login wrong password gives auth error", mBadPass.status === 401 && /認証/.test(mBadPass.j.error || ""), mBadPass.j.error || "");

  const untrusted = await ncPost(BASE3, H3, "test", { nc: { ...NC, url: "http://127.0.0.1:8899/untrusted" } });
  log("untrusted domain gives trusted-domain guidance", untrusted.status === 400 && /trusted_domains|信頼/.test(untrusted.j.error || ""), untrusted.j.error || "");

  // ---- UI検証 ----
  const browser = await chromium.launch({ executablePath: CHROME });
  const shot = async (page, name) => {
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT, name) });
    console.log("shot", name);
  };
  async function loginUi(page, base) {
    await page.goto(`${base}/login`, { waitUntil: "networkidle" });
    await page.fill('input[type="password"]', APP_PASS);
    await page.click('button[type="submit"], button:has-text("ログイン")');
    await page.waitForTimeout(800);
  }

  // .env設定のみのUI（従来どおり動くこと）
  const pc = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const pcPage = await pc.newPage();
  pcPage.on("pageerror", (e) => console.log("PAGEERROR(pc)", e.message));
  await loginUi(pcPage, BASE);
  await pcPage.goto(`${BASE}/?screen=nextcloud`, { waitUntil: "networkidle" });
  await pcPage.waitForTimeout(1200);
  const panelVisible = await pcPage.locator('[data-testid="nc-panel"]').isVisible().catch(() => false);
  log("PC(env) share sheet shows Nextcloud panel", panelVisible);
  const envPanelText = await pcPage.locator('[data-testid="nc-panel"]').innerText();
  log("PC(env) panel shows server settings source", envPanelText.includes("設定元: サーバ設定"));
  await shot(pcPage, "pc_nextcloud_share.png");

  await pcPage.click('[data-testid="nc-test"]');
  await pcPage.waitForTimeout(800);
  const testText = await pcPage.locator('[data-testid="nc-panel"]').innerText();
  log("PC(env) connection test shows success", testText.includes("接続できました"));

  await pcPage.fill('[data-testid="nc-save-name"]', "UI保存テスト.json");
  await pcPage.click('[data-testid="nc-save"]');
  await pcPage.waitForTimeout(1200);
  const listText = await pcPage.locator('[data-testid="nc-panel"]').innerText();
  log("PC(env) save appears in list", listText.includes("UI保存テスト.json"));
  await shot(pcPage, "pc_nextcloud_saved.png");

  await pcPage.check('[data-testid="nc-autosave"]');
  await pcPage.click(".sheet-head button"); // 共有シートを閉じる
  await pcPage.waitForTimeout(400);
  await pcPage.fill(".title-input", "自動保存テスト図");
  await pcPage.waitForTimeout(4500);
  const open2 = await ncPost(BASE, H, "open", { name: "UI保存テスト.json" });
  const savedTitle = open2.j.data?.sheets?.[0]?.title || "";
  log("PC(env) autosave writes title change", savedTitle === "自動保存テスト図", `title=${savedTitle}`);

  await pcPage.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await pcPage.waitForTimeout(1000);
  await pcPage.locator('[data-testid="nc-panel"]').scrollIntoViewIfNeeded();
  await shot(pcPage, "pc_nextcloud_home.png");
  await pcPage.click(`[data-testid="nc-open-UI保存テスト.json"]`);
  await pcPage.waitForTimeout(1200);
  const docTitle = await pcPage.evaluate(() => window.__MAMEZU__?.getDoc()?.title);
  log("PC(env) open from Nextcloud loads doc", docTitle === "自動保存テスト図", `title=${docTitle}`);

  await pcPage.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await pcPage.waitForTimeout(1000);
  pcPage.once("dialog", (d) => d.accept());
  await pcPage.click(`[data-testid="nc-del-UI保存テスト.json"]`);
  await pcPage.waitForTimeout(1000);
  const listAfterDel = await ncPost(BASE, H, "list");
  log("PC(env) delete removes file", listAfterDel.j.ok && !listAfterDel.j.files.some((f) => f.name === "UI保存テスト.json"));

  // ブラウザ設定のみのUI（.env未設定のアプリで画面から設定する）
  const pc3 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const p3 = await pc3.newPage();
  p3.on("pageerror", (e) => console.log("PAGEERROR(pc3)", e.message));
  await loginUi(p3, BASE3);
  await p3.goto(`${BASE3}/`, { waitUntil: "networkidle" });
  await p3.waitForTimeout(1000);
  const guidance = await p3.locator('[data-testid="nc-unconfigured"]').isVisible().catch(() => false);
  log("PC(browser) unconfigured guidance shown", guidance);
  const guidanceText = await p3.locator('[data-testid="nc-unconfigured"]').innerText();
  log("PC(browser) guidance points to screen settings", guidanceText.includes("接続設定から入力"));
  await p3.locator('[data-testid="nc-unconfigured"]').scrollIntoViewIfNeeded();
  await shot(p3, "pc_nextcloud_unconfigured.png");
  await shot(p3, "pc_nextcloud_settings.png");

  // 誤ったパスワードで接続テスト → 失敗メッセージ
  await p3.fill('[data-testid="nc-set-url"]', NC.url);
  await p3.fill('[data-testid="nc-set-user"]', NC.user);
  await p3.fill('[data-testid="nc-set-pass"]', "wrong-pass");
  await p3.fill('[data-testid="nc-set-dir"]', NC.dir);
  await p3.click('[data-testid="nc-set-test"]');
  await p3.waitForTimeout(1000);
  const failMsg = await p3.locator('[data-testid="nc-set-msg"]').innerText().catch(() => "");
  log("PC(browser) wrong password test fails with message", failMsg.includes("接続できませんでした"), failMsg);

  // 正しいパスワードでテスト → 保存
  await p3.fill('[data-testid="nc-set-pass"]', NC.appPassword);
  await p3.click('[data-testid="nc-set-test"]');
  await p3.waitForTimeout(1000);
  const okMsg = await p3.locator('[data-testid="nc-set-msg"]').innerText().catch(() => "");
  log("PC(browser) form connection test succeeds", okMsg.includes("接続できました"), okMsg);
  await p3.click('[data-testid="nc-set-save"]');
  await p3.waitForTimeout(1200);
  const browserPanel = await p3.locator('[data-testid="nc-panel"]').isVisible().catch(() => false);
  const browserPanelText = browserPanel ? await p3.locator('[data-testid="nc-panel"]').innerText() : "";
  log("PC(browser) saved settings activate panel", browserPanel && browserPanelText.includes("設定元: このブラウザ"));
  await shot(p3, "pc_nextcloud_browser.png");

  // 再読み込みで設定が復元される
  await p3.reload({ waitUntil: "networkidle" });
  await p3.waitForTimeout(1200);
  const restoredPanel = await p3.locator('[data-testid="nc-panel"]').isVisible().catch(() => false);
  await p3.click('[data-testid="nc-settings-toggle"]');
  await p3.waitForTimeout(400);
  const restoredUrl = await p3.locator('[data-testid="nc-set-url"]').inputValue();
  const restoredPassType = await p3.locator('[data-testid="nc-set-pass"]').getAttribute("type");
  const restoredPassLen = (await p3.locator('[data-testid="nc-set-pass"]').inputValue()).length;
  log("PC(browser) settings restored after reload", restoredPanel && restoredUrl === NC.url && restoredPassType === "password" && restoredPassLen > 0, `url=${restoredUrl} type=${restoredPassType}`);

  // ブラウザ設定で保存・自動保存
  await p3.goto(`${BASE3}/?screen=nextcloud`, { waitUntil: "networkidle" });
  await p3.waitForTimeout(1200);
  await p3.fill('[data-testid="nc-save-name"]', "ブラウザ保存テスト.json");
  await p3.click('[data-testid="nc-save"]');
  await p3.waitForTimeout(1200);
  const bListText = await p3.locator('[data-testid="nc-panel"]').innerText();
  log("PC(browser) save appears in list", bListText.includes("ブラウザ保存テスト.json"));
  await shot(p3, "pc_nextcloud_browser_saved.png");

  await p3.check('[data-testid="nc-autosave"]');
  await p3.click(".sheet-head button");
  await p3.waitForTimeout(400);
  await p3.fill(".title-input", "ブラウザ自動保存図");
  await p3.waitForTimeout(4500);
  const bOpen2 = await ncPost(BASE3, H3, "open", { nc: NC, name: "ブラウザ保存テスト.json" });
  const bSavedTitle = bOpen2.j.data?.sheets?.[0]?.title || "";
  log("PC(browser) autosave writes title change", bSavedTitle === "ブラウザ自動保存図", `title=${bSavedTitle}`);

  // 開く・削除
  await p3.goto(`${BASE3}/`, { waitUntil: "networkidle" });
  await p3.waitForTimeout(1000);
  await p3.click(`[data-testid="nc-open-ブラウザ保存テスト.json"]`);
  await p3.waitForTimeout(1200);
  const bDocTitle = await p3.evaluate(() => window.__MAMEZU__?.getDoc()?.title);
  log("PC(browser) open from Nextcloud loads doc", bDocTitle === "ブラウザ自動保存図", `title=${bDocTitle}`);

  await p3.goto(`${BASE3}/`, { waitUntil: "networkidle" });
  await p3.waitForTimeout(1000);
  p3.once("dialog", (d) => d.accept());
  await p3.click(`[data-testid="nc-del-ブラウザ保存テスト.json"]`);
  await p3.waitForTimeout(1000);
  const bListAfterDel = await ncPost(BASE3, H3, "list", { nc: NC });
  log("PC(browser) delete removes file", bListAfterDel.j.ok && !bListAfterDel.j.files.some((f) => f.name === "ブラウザ保存テスト.json"));

  // ブラウザ設定の削除で未設定に戻る
  await p3.click('[data-testid="nc-settings-toggle"]');
  await p3.waitForTimeout(300);
  await p3.click('[data-testid="nc-set-clear"]');
  await p3.waitForTimeout(600);
  const cleared = await p3.locator('[data-testid="nc-unconfigured"]').isVisible().catch(() => false);
  log("PC(browser) clearing settings returns to unconfigured", cleared);

  // メール形式のログイン名でも画面の接続テストが通る
  await p3.fill('[data-testid="nc-set-url"]', NC.url);
  await p3.fill('[data-testid="nc-set-user"]', "login@example.com");
  await p3.fill('[data-testid="nc-set-pass"]', "mail-app-pass");
  await p3.fill('[data-testid="nc-set-dir"]', NC.dir);
  await p3.click('[data-testid="nc-set-test"]');
  await p3.waitForTimeout(1000);
  const mailOkMsg = await p3.locator('[data-testid="nc-set-msg"]').innerText().catch(() => "");
  log("PC(browser) email-login form connection test succeeds", mailOkMsg.includes("接続できました"), mailOkMsg);

  // スマホ幅（.env設定アプリ）
  const sp = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const spPage = await sp.newPage();
  spPage.on("pageerror", (e) => console.log("PAGEERROR(sp)", e.message));
  await loginUi(spPage, BASE);
  await spPage.goto(`${BASE}/?screen=nextcloud`, { waitUntil: "networkidle" });
  await spPage.waitForTimeout(1200);
  await shot(spPage, "sp_nextcloud_share.png");
  const spPanel = await spPage.locator('[data-testid="nc-panel"]').isVisible().catch(() => false);
  log("SP(env) share sheet shows Nextcloud panel", spPanel);
  await spPage.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await spPage.waitForTimeout(1000);
  await spPage.locator('[data-testid="nc-panel"]').scrollIntoViewIfNeeded();
  await shot(spPage, "sp_nextcloud_home.png");

  // スマホ幅（ブラウザ設定の入力画面）
  const sp3 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const sp3Page = await sp3.newPage();
  sp3Page.on("pageerror", (e) => console.log("PAGEERROR(sp3)", e.message));
  await loginUi(sp3Page, BASE3);
  await sp3Page.goto(`${BASE3}/`, { waitUntil: "networkidle" });
  await sp3Page.waitForTimeout(1000);
  await sp3Page.locator('[data-testid="nc-unconfigured"]').scrollIntoViewIfNeeded();
  await shot(sp3Page, "sp_nextcloud_settings.png");
  await sp3Page.fill('[data-testid="nc-set-url"]', NC.url);
  await sp3Page.fill('[data-testid="nc-set-user"]', NC.user);
  await sp3Page.fill('[data-testid="nc-set-pass"]', NC.appPassword);
  await sp3Page.click('[data-testid="nc-set-save"]');
  await sp3Page.waitForTimeout(1200);
  const sp3Panel = await sp3Page.locator('[data-testid="nc-panel"]').isVisible().catch(() => false);
  log("SP(browser) saving settings activates panel", sp3Panel);
  await sp3Page.locator('[data-testid="nc-panel"]').scrollIntoViewIfNeeded();
  await shot(sp3Page, "sp_nextcloud_browser.png");

  await browser.close();
}

main()
  .catch((e) => {
    console.error(e);
    log("fatal", false, e.message);
  })
  .finally(() => {
    procs.forEach((p) => p.kill());
    const failed = results.filter((r) => !r.ok);
    console.log(`\n==== ${results.length - failed.length}/${results.length} passed ====`);
    fs.writeFileSync(path.join(OUT, "verify_nextcloud_results.json"), JSON.stringify(results, null, 2));
    process.exit(failed.length ? 1 : 0);
  });
