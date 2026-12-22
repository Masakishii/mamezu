#!/usr/bin/env bash
# 豆図モバイル ワンコマンドデプロイ
# 使い方: tar展開後に  bash install.sh
# 任意: 公開URLを変える場合は  PUBLIC_URL=https://example.com bash install.sh
set -euo pipefail
cd "$(dirname "$0")"

PORT=3006
PUBLIC_URL="${PUBLIC_URL:-https://mamezu.thanksadd.xyz}"
PW_FILE="$HOME/.mamezu-mobile-password.txt"

echo "== 豆図モバイル デプロイ =="
echo "公開URL(予定): $PUBLIC_URL"
echo "待ち受け: 127.0.0.1:$PORT"
echo

# --- 0. 前提確認 ---
command -v docker >/dev/null 2>&1 || { echo "NG: docker が見つかりません。"; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "NG: docker compose が使えません。"; exit 1; }

# standalone設定の確認(メールアプリで起きたビルド失敗の再発防止)
if ! grep -q 'standalone' next.config.mjs 2>/dev/null; then
  echo "next.config.mjs に standalone がないため直します。"
  printf '/** @type {import(%s).NextConfig} */\nconst nextConfig = { output: "standalone" };\nexport default nextConfig;\n' "'next'" > next.config.mjs
fi
rm -f next.config.ts next.config.js next.config.cjs

# .dockerignore の確認(巨大なビルドコンテキスト防止)
if ! grep -qx 'node_modules' .dockerignore 2>/dev/null; then
  printf 'node_modules\n.next\n.git\n' > .dockerignore
fi

# --- 1. ポート競合チェック ---
# 自分のコンテナが既に動いている更新ケースは許可し、それ以外が3006を掴んでいたら止める
if ss -ltn 2>/dev/null | grep -q ":$PORT "; then
  if docker compose ps --status running 2>/dev/null | grep -q 'app'; then
    echo "ポート$PORTは自分のコンテナが使用中です。更新として進めます。"
  else
    echo "NG: ポート$PORT が別のプロセスに使われています。"
    echo "  確認: ss -ltnp | grep :$PORT   /   pm2 list"
    echo "  止めてよいプロセスなら止めてから、もう一度 bash install.sh を実行してください。"
    exit 1
  fi
else
  echo "ポート$PORT: 空きを確認しました。"
fi

# --- 2. .env(既存は絶対に上書きしない) ---
if [ -f .env ]; then
  echo ".env: 既存の設定をそのまま使います(パスワードは変更しません)。"
else
  PW="$(head -c 12 /dev/urandom | od -An -tx1 | tr -d ' \n')"
  umask 077
  printf 'APP_PASSWORD=%s\nAPP_PUBLIC_URL=%s\n' "$PW" "$PUBLIC_URL" > .env
  printf '%s\n' "$PW" > "$PW_FILE"
  chmod 600 "$PW_FILE"
  echo ".env: 新しく作成しました。パスワードは画面に出さず $PW_FILE に保存しました。"
  echo "  ログイン確認できたら、パスワードマネージャーへ移して shred -u $PW_FILE で消してください。"
fi

# --- 3. ビルド(失敗したら旧コンテナは止めない) ---
echo
echo "ビルド中…(初回は数分かかることがあります)"
docker compose build

# --- 4. 起動 ---
echo "起動中…"
docker compose up -d

# --- 5. 動作確認 ---
echo "動作確認中…"
ok=""
for i in 1 2 3 4 5 6 7 8 9 10; do
  if curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then ok=1; break; fi
  sleep 2
done
if [ -z "$ok" ]; then
  echo "NG: health確認に失敗しました。ログの最後を確認してください:"
  echo "  docker compose logs --tail=50"
  exit 1
fi
echo "health: OK ($(curl -fsS "http://127.0.0.1:$PORT/api/health"))"

code="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/login" || true)"
echo "/login: HTTP $code"

echo
echo "== 完了 =="
echo "ローカル確認: http://127.0.0.1:$PORT/login  (httpsではなくhttpです)"
echo "公開URL: $PUBLIC_URL/login"
echo "Cloudflare Tunnel側が未設定なら、パブリックホスト名を追加してください:"
echo "  ホスト名: mamezu.thanksadd.xyz  /  サービス: http://127.0.0.1:$PORT  (httpsにしない)"
echo "スマホで開いてログインできたら、工程表サンプルでバー移動→波及提案まで触ってみてください。"
