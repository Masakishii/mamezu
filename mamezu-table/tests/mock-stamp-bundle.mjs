// 描画システムbundleのモック（検証用）。
// 状態ファイル（MOCK_BUNDLE_STATE、既定 /tmp/mock-bundle-state.json）を毎回読み、
// { hash, packs } を JS bundle 形式（var HASH / var PACKS）で返す。
// { fail: 500 } のときはそのHTTPステータスを返す。{ raw: "..." } のときは素のテキストを返す。
import http from "node:http";
import fs from "node:fs";

const PORT = Number(process.env.MOCK_BUNDLE_PORT || 8898);
const STATE = process.env.MOCK_BUNDLE_STATE || "/tmp/mock-bundle-state.json";

const server = http.createServer((req, res) => {
  let state;
  try {
    state = JSON.parse(fs.readFileSync(STATE, "utf8"));
  } catch {
    res.writeHead(500, { "Content-Type": "text/plain" });
    res.end("no state");
    return;
  }
  if (state.fail) {
    res.writeHead(state.fail, { "Content-Type": "text/plain" });
    res.end("mock failure");
    return;
  }
  if (typeof state.raw === "string") {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(state.raw);
    return;
  }
  const body = [
    `/* === Mamezu Stamp Pack Universal Sync Addon (hash: ${state.hash}) === */`,
    `;(function(){`,
    `  var HASH = ${JSON.stringify(state.hash)};`,
    `  var PACKS = ${JSON.stringify(state.packs)};`,
    `})();`,
    "",
  ].join("\n");
  res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
  res.end(body);
});

server.listen(PORT, "127.0.0.1", () => console.log(`mock stamp bundle on ${PORT}`));
