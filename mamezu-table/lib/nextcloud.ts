// Nextcloud WebDAV クライアント（サーバ側のみで使用）
// 接続情報はブラウザ保存の設定（リクエストで受け取る）を優先し、無ければ .env を使う。
// 保存形式は PC版JSON（{ sheets: [...] }）。ファイルは保存フォルダ（既定 Mamezu）配下に置く。

export interface NcConfig {
  url: string;
  user: string;
  appPassword: string;
  dir: string;
}

export interface NcStatus {
  configured: boolean;
  missing: string[];
  url: string;
  user: string;
  dir: string;
}

export interface NcFile {
  name: string;
  size: number;
  modified: string; // ISO文字列（取得できなければ空）
}

export class NcError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

function buildNcConfig(
  raw: { url?: unknown; user?: unknown; appPassword?: unknown; dir?: unknown },
  labels: { url: string; user: string; appPassword: string }
): { config: NcConfig | null; status: NcStatus; error?: string } {
  const url = (typeof raw.url === "string" ? raw.url : "").trim().replace(/\/+$/, "");
  const user = (typeof raw.user === "string" ? raw.user : "").trim();
  const appPassword = typeof raw.appPassword === "string" ? raw.appPassword : "";
  const dir = (typeof raw.dir === "string" && raw.dir.trim() ? raw.dir : "Mamezu").trim().replace(/^\/+|\/+$/g, "") || "Mamezu";
  const missing: string[] = [];
  if (!url) missing.push(labels.url);
  if (!user) missing.push(labels.user);
  if (!appPassword) missing.push(labels.appPassword);
  const status: NcStatus = { configured: missing.length === 0, missing, url, user, dir };
  if (!status.configured) return { config: null, status };
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { config: null, status, error: "NextcloudのURLの形式が正しくありません（例: http://127.0.0.1:8080）" };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { config: null, status, error: "NextcloudのURLは http:// または https:// で始まる形式にしてください" };
  }
  return { config: { url, user, appPassword, dir }, status };
}

// サーバ側 .env の設定（フォールバック）
export function getNcConfig(): { config: NcConfig | null; status: NcStatus } {
  const { config, status } = buildNcConfig(
    {
      url: process.env.NEXTCLOUD_URL,
      user: process.env.NEXTCLOUD_USER,
      appPassword: process.env.NEXTCLOUD_APP_PASSWORD,
      dir: process.env.NEXTCLOUD_DIR,
    },
    { url: "NEXTCLOUD_URL", user: "NEXTCLOUD_USER", appPassword: "NEXTCLOUD_APP_PASSWORD" }
  );
  return { config, status };
}

// ブラウザ保存の設定（リクエストで受け取る接続情報）
export function parseNcConfigInput(input: unknown): { config: NcConfig | null; status: NcStatus; error?: string } {
  const raw = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  return buildNcConfig(raw, { url: "URL", user: "ユーザー名", appPassword: "アプリパスワード" });
}

// ログイン名（メールアドレス形式など）と内部ユーザーIDが異なる場合があるため、
// WebDAVパスには認証後に解決した実際のユーザーIDを使う。
const userIdCache = new Map<string, string>();

const PRINCIPAL_BODY = `<?xml version="1.0" encoding="utf-8"?>
<d:propfind xmlns:d="DAV:"><d:prop><d:current-user-principal/></d:prop></d:propfind>`;

async function resolveNcUserId(cfg: NcConfig): Promise<string> {
  const key = `${cfg.url}\n${cfg.user}`;
  const cached = userIdCache.get(key);
  if (cached) return cached;
  // 1) OCS API で自分のユーザーIDを取得
  const ocs = await davFetch(cfg, `${cfg.url}/ocs/v2.php/cloud/user?format=json`, {
    method: "GET",
    headers: { "OCS-APIRequest": "true", Accept: "application/json" },
  });
  if (ocs.status === 401 || ocs.status === 403) throw httpError(ocs.status, "接続テスト");
  if (ocs.ok) {
    try {
      const j = (await ocs.json()) as { ocs?: { data?: { id?: unknown } } };
      const id = j?.ocs?.data?.id;
      if (typeof id === "string" && id) {
        userIdCache.set(key, id);
        return id;
      }
    } catch {
      // JSONでなければ次の方法へ
    }
  }
  // 2) WebDAVの current-user-principal から取得
  const res = await davFetch(cfg, `${cfg.url}/remote.php/dav/`, {
    method: "PROPFIND",
    headers: { Depth: "0", "Content-Type": "application/xml; charset=utf-8" },
    body: PRINCIPAL_BODY,
  });
  if (res.status === 401 || res.status === 403) throw httpError(res.status, "接続テスト");
  if (res.ok || res.status === 207) {
    const xml = await res.text();
    const m = xml.match(/current-user-principal[\s\S]*?<(?:\w+:)?href[^>]*>([^<]+)</);
    const href = m ? decodeXmlText(m[1].trim()) : "";
    const idMatch = href.match(/\/principals\/users\/(.+?)\/?$/);
    if (idMatch) {
      let id = idMatch[1];
      try {
        id = decodeURIComponent(id);
      } catch {
        // そのまま使う
      }
      if (id) {
        userIdCache.set(key, id);
        return id;
      }
    }
  }
  // どちらでも取れなければログイン名をそのまま使う（従来動作）
  return cfg.user;
}

function davBase(cfg: NcConfig, userId: string): string {
  return `${cfg.url}/remote.php/dav/files/${encodeURIComponent(userId)}`;
}

function encodePath(path: string): string {
  return path
    .split("/")
    .filter((s) => s.length > 0)
    .map((s) => encodeURIComponent(s))
    .join("/");
}

function dirUrl(cfg: NcConfig, userId: string): string {
  return `${davBase(cfg, userId)}/${encodePath(cfg.dir)}`;
}

function fileUrl(cfg: NcConfig, userId: string, name: string): string {
  return `${dirUrl(cfg, userId)}/${encodeURIComponent(name)}`;
}

function authHeader(cfg: NcConfig): string {
  return "Basic " + Buffer.from(`${cfg.user}:${cfg.appPassword}`, "utf8").toString("base64");
}

async function davFetch(cfg: NcConfig, url: string, init: RequestInit): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(url, {
      ...init,
      headers: { Authorization: authHeader(cfg), ...(init.headers || {}) },
      signal: ctrl.signal,
      cache: "no-store",
    });
    // Nextcloudの未信頼ドメイン応答（400等）を検出して原因が分かるメッセージにする
    if (res.status === 400 || res.status === 403) {
      const text = await res.clone().text().catch(() => "");
      if (/untrusted domain|trusted domain|信頼されていないドメイン/i.test(text)) {
        throw new NcError(
          "Nextcloudがこの接続先（ドメイン）を信頼していません。Nextcloudの trusted_domains に接続先を追加するか、Nextcloud URLに公開URL（https://…）を設定してください",
          400
        );
      }
    }
    return res;
  } catch (e) {
    if (e instanceof NcError) throw e;
    const msg = e instanceof Error && e.name === "AbortError" ? "Nextcloudへの接続がタイムアウトしました" : "Nextcloudへ接続できませんでした（URLと稼働状態を確認してください）";
    throw new NcError(msg, 502);
  } finally {
    clearTimeout(timer);
  }
}

function httpError(status: number, what: string): NcError {
  if (status === 401 || status === 403) return new NcError("Nextcloudの認証に失敗しました。ユーザー名（ログイン名）とアプリパスワードを確認してください", 401);
  if (status === 404) {
    if (what === "接続テスト") return new NcError("Nextcloudの保存領域が見つかりませんでした。ユーザー名（ログイン名）の形式と、Nextcloud URLが正しいか確認してください", 404);
    return new NcError(`${what}が見つかりませんでした`, 404);
  }
  if (status === 507) return new NcError("Nextcloudの保存容量が不足しています", 507);
  return new NcError(`Nextcloudへの要求に失敗しました（HTTP ${status}）`, 502);
}

// 保存先フォルダが無ければ作る（多段フォルダ対応。既存なら 405 が返るので無視）
export async function ensureNcDir(cfg: NcConfig): Promise<void> {
  const userId = await resolveNcUserId(cfg);
  await ensureNcDirWith(cfg, userId);
}

async function ensureNcDirWith(cfg: NcConfig, userId: string): Promise<void> {
  const segments = cfg.dir.split("/").filter(Boolean);
  let cur = davBase(cfg, userId);
  for (const seg of segments) {
    cur = `${cur}/${encodeURIComponent(seg)}`;
    const res = await davFetch(cfg, cur, { method: "MKCOL" });
    if (res.status === 201 || res.status === 405) continue;
    if (res.status === 401 || res.status === 403) throw httpError(res.status, "フォルダ");
    // 409 は親フォルダ不在（通常は起きない）。それ以外も一覧取得で最終判定する
    if (res.status !== 409) throw httpError(res.status, "フォルダ作成");
  }
}

const PROPFIND_BODY = `<?xml version="1.0" encoding="utf-8"?>
<d:propfind xmlns:d="DAV:"><d:prop><d:displayname/><d:getcontentlength/><d:getlastmodified/><d:resourcetype/></d:prop></d:propfind>`;

function pickTag(xml: string, tag: string): string {
  const m = xml.match(new RegExp(`<(?:\\w+:)?${tag}[^>]*>([\\s\\S]*?)</(?:\\w+:)?${tag}>`));
  return m ? m[1].trim() : "";
}

function decodeXmlText(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");
}

export async function listNcFiles(cfg: NcConfig): Promise<NcFile[]> {
  const userId = await resolveNcUserId(cfg);
  await ensureNcDirWith(cfg, userId);
  const res = await davFetch(cfg, dirUrl(cfg, userId), {
    method: "PROPFIND",
    headers: { Depth: "1", "Content-Type": "application/xml; charset=utf-8" },
    body: PROPFIND_BODY,
  });
  if (!res.ok && res.status !== 207) throw httpError(res.status, "一覧");
  const xml = await res.text();
  const files: NcFile[] = [];
  const responses = xml.match(/<(?:\w+:)?response>[\s\S]*?<\/(?:\w+:)?response>/g) || [];
  for (const r of responses) {
    const href = decodeXmlText(pickTag(r, "href"));
    if (!href) continue;
    const isCollection = /<(?:\w+:)?collection\s*\/?>/.test(r);
    if (isCollection) continue;
    const decodedHref = (() => {
      try {
        return decodeURIComponent(href);
      } catch {
        return href;
      }
    })();
    const name = decodedHref.replace(/\/+$/, "").split("/").pop() || "";
    if (!name || !/\.json$/i.test(name)) continue;
    const size = Number(pickTag(r, "getcontentlength")) || 0;
    const modifiedRaw = pickTag(r, "getlastmodified");
    const modified = modifiedRaw ? new Date(modifiedRaw).toISOString() : "";
    files.push({ name, size, modified: modified === "Invalid Date" ? "" : modified });
  }
  files.sort((a, b) => (b.modified || "").localeCompare(a.modified || "") || a.name.localeCompare(b.name, "ja"));
  return files;
}

export async function testNcConnection(cfg: NcConfig): Promise<void> {
  const userId = await resolveNcUserId(cfg);
  const res = await davFetch(cfg, davBase(cfg, userId), {
    method: "PROPFIND",
    headers: { Depth: "0", "Content-Type": "application/xml; charset=utf-8" },
    body: PROPFIND_BODY,
  });
  if (!res.ok && res.status !== 207) throw httpError(res.status, "接続テスト");
  await ensureNcDirWith(cfg, userId);
}

export function sanitizeNcFileName(raw: string): string {
  let name = (raw || "").trim();
  name = name.replace(/[\\/:*?"<>|]/g, "_").replace(/\s+/g, " ").replace(/^\.+/, "").slice(0, 120).trim();
  if (!name) name = "mamezu";
  if (!/\.json$/i.test(name)) name += ".json";
  return name;
}

export async function saveNcFile(cfg: NcConfig, name: string, content: string): Promise<{ name: string; size: number }> {
  const safe = sanitizeNcFileName(name);
  const userId = await resolveNcUserId(cfg);
  await ensureNcDirWith(cfg, userId);
  const res = await davFetch(cfg, fileUrl(cfg, userId, safe), {
    method: "PUT",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: content,
  });
  if (!res.ok) throw httpError(res.status, "保存");
  return { name: safe, size: Buffer.byteLength(content, "utf8") };
}

export async function readNcFile(cfg: NcConfig, name: string): Promise<string> {
  const safe = sanitizeNcFileName(name);
  const userId = await resolveNcUserId(cfg);
  const res = await davFetch(cfg, fileUrl(cfg, userId, safe), { method: "GET" });
  if (!res.ok) throw httpError(res.status, "ファイル");
  return res.text();
}

export async function deleteNcFile(cfg: NcConfig, name: string): Promise<void> {
  const safe = sanitizeNcFileName(name);
  const userId = await resolveNcUserId(cfg);
  const res = await davFetch(cfg, fileUrl(cfg, userId, safe), { method: "DELETE" });
  if (!res.ok && res.status !== 404) throw httpError(res.status, "削除");
}
