// Next.js standalone 出力は public/ と .next/static/ を自分で持たない。
// これをコピーしないと CSS・JSチャンク・cad-assets（作図スクリプトと
// ブロックデータ）が全部404になり、表示崩れ＋自己テスト失敗になる。
// npm run build の postbuild で自動実行する（手作業のコピー漏れ防止）。
import { cpSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const standalone = join(root, ".next", "standalone");
if (!existsSync(join(standalone, "server.js"))) {
  console.error("standalone/server.js がありません。build後に実行してください。");
  process.exit(1);
}
if (existsSync(join(root, "public"))) {
  cpSync(join(root, "public"), join(standalone, "public"), { recursive: true, force: true });
}
cpSync(join(root, ".next", "static"), join(standalone, ".next", "static"), {
  recursive: true,
  force: true,
});
console.log("standaloneへ public/ と .next/static/ をコピーしました");
