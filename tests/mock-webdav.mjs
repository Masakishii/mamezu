// Nextcloud WebDAV モック（検証用。実認証情報は使わない）
// アカウント:
//  - testuser / test-app-pass（ログイン名＝内部ユーザーID）
//  - login@example.com / mail-app-pass（ログイン名はメール形式、内部ユーザーIDは internaluser）
// WebDAVパスは内部ユーザーIDでのみ通る（ログイン名のパスは404＝実環境の再現）。
// /untrusted/ 配下は未信頼ドメイン応答（400）を返す。
import http from "node:http";

const PORT = Number(process.env.MOCK_DAV_PORT || 8899);
const ACCOUNTS = [
  { login: "testuser", id: "testuser", pass: "test-app-pass" },
  { login: "login@example.com", id: "internaluser", pass: "mail-app-pass" },
];

// `${ownerId}|${path}` -> { type: "dir" } | { type: "file", content, modified }
const store = new Map();
for (const a of ACCOUNTS) store.set(`${a.id}|`, { type: "dir" });

function xmlEscape(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function propResponse(href, entry) {
  const isDir = entry.type === "dir";
  const name = href.replace(/\/$/, "").split("/").pop() || "";
  const size = isDir ? "" : `<d:getcontentlength>${Buffer.byteLength(entry.content)}</d:getcontentlength>`;
  const modified = isDir ? "" : `<d:getlastmodified>${new Date(entry.modified).toUTCString()}</d:getlastmodified>`;
  return `<d:response><d:href>${xmlEscape(href)}</d:href><d:propstat><d:prop><d:displayname>${xmlEscape(decodeURIComponent(name))}</d:displayname>${size}${modified}<d:resourcetype>${isDir ? "<d:collection/>" : ""}</d:resourcetype></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
}

function findAccount(req) {
  const auth = req.headers.authorization || "";
  const m = auth.match(/^Basic\s+(.+)$/);
  if (!m) return null;
  const decoded = Buffer.from(m[1], "base64").toString("utf8");
  const idx = decoded.indexOf(":");
  if (idx < 0) return null;
  const login = decoded.slice(0, idx);
  const pass = decoded.slice(idx + 1);
  return ACCOUNTS.find((a) => a.login === login && a.pass === pass) || null;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  // 未信頼ドメインの再現（実Nextcloudは400で案内ページを返す）
  if (url.pathname.startsWith("/untrusted/")) {
    res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
    res.end("<html><body><h1>Access through untrusted domain</h1><p>Please contact your administrator.</p></body></html>");
    return;
  }
  const account = findAccount(req);
  if (!account) {
    res.writeHead(401, { "WWW-Authenticate": 'Basic realm="mock"' });
    res.end("unauthorized");
    return;
  }
  // OCS API: 自分のユーザー情報（内部ユーザーIDを返す）
  if (url.pathname === "/ocs/v2.php/cloud/user") {
    if (!req.headers["ocs-apirequest"]) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ocs: { meta: { status: "failure", statuscode: 400, message: "OCS-APIRequest header missing" }, data: [] } }));
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ ocs: { meta: { status: "ok", statuscode: 100, message: "OK" }, data: { id: account.id, "display-name": account.login, email: account.login } } }));
    return;
  }
  // WebDAVルート: current-user-principal を返す
  if (url.pathname === "/remote.php/dav/" || url.pathname === "/remote.php/dav") {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      res.writeHead(207, { "Content-Type": "application/xml; charset=utf-8" });
      res.end(
        `<?xml version="1.0" encoding="utf-8"?><d:multistatus xmlns:d="DAV:"><d:response><d:href>/remote.php/dav/</d:href><d:propstat><d:prop><d:current-user-principal><d:href>/remote.php/dav/principals/users/${account.id}/</d:href></d:current-user-principal></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response></d:multistatus>`
      );
    });
    return;
  }
  // WebDAV files: 内部ユーザーIDのパスでのみ通る（ログイン名のパスは404）
  const prefix = `/remote.php/dav/files/${account.id}`;
  if (!url.pathname.startsWith(prefix)) {
    res.writeHead(404);
    res.end("not found");
    return;
  }
  const rel = decodeURIComponent(url.pathname.slice(prefix.length)).replace(/\/+$/, "");
  const key = `${account.id}|${rel}`;
  const entry = store.get(key);
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    const body = Buffer.concat(chunks).toString("utf8");
    if (req.method === "PROPFIND") {
      if (!entry) {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      const depth = req.headers.depth || "1";
      const parts = [propResponse(url.pathname.endsWith("/") ? url.pathname : url.pathname + "/", entry)];
      if (depth !== "0" && entry.type === "dir") {
        for (const [k, e] of store.entries()) {
          const sep = k.indexOf("|");
          if (k.slice(0, sep) !== account.id) continue;
          const p = k.slice(sep + 1);
          if (p === rel) continue;
          const parent = p.split("/").slice(0, -1).join("/");
          if (parent === rel) {
            const href = prefix + p.split("/").map(encodeURIComponent).join("/") + (e.type === "dir" ? "/" : "");
            parts.push(propResponse(href, e));
          }
        }
      }
      res.writeHead(207, { "Content-Type": "application/xml; charset=utf-8" });
      res.end(`<?xml version="1.0" encoding="utf-8"?><d:multistatus xmlns:d="DAV:">${parts.join("")}</d:multistatus>`);
      return;
    }
    if (req.method === "MKCOL") {
      if (entry) {
        res.writeHead(405);
        res.end("exists");
        return;
      }
      const parent = rel.split("/").slice(0, -1).join("/");
      if (!store.has(`${account.id}|${parent}`)) {
        res.writeHead(409);
        res.end("parent missing");
        return;
      }
      store.set(key, { type: "dir" });
      res.writeHead(201);
      res.end();
      return;
    }
    if (req.method === "PUT") {
      const existed = !!entry;
      store.set(key, { type: "file", content: body, modified: Date.now() });
      res.writeHead(existed ? 204 : 201);
      res.end();
      return;
    }
    if (req.method === "GET") {
      if (!entry || entry.type !== "file") {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(entry.content);
      return;
    }
    if (req.method === "DELETE") {
      if (!entry) {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      store.delete(key);
      res.writeHead(204);
      res.end();
      return;
    }
    res.writeHead(405);
    res.end("method not allowed");
  });
});

server.listen(PORT, "127.0.0.1", () => console.log(`mock webdav listening on ${PORT}`));
