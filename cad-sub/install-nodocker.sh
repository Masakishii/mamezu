#!/usr/bin/env bash
# CADサブ（Next.js版）デプロイ (Dockerなし: ホスト上の Node + pm2)
#
# 使い方:
#   tar -xzf cad-sub.tar.gz
#   cd cad-sub
#   bash install-nodocker.sh
#
# ポートは廃止予定の豆図本体版 3006 を充てる想定。
# 3006 が豆図本体版（pm2 mamezu-mobile）に使われている間は中止するので、
# 先に本体版を止めてから実行すること（切り替え・戻し方は手順メモ参照）。
# .env は使わない（Nextcloud接続情報は将来も画面設定・ブラウザ保存）。
# 注意: 現状ログイン保護なし。公開URLに向けると誰でも開ける。

set -euo pipefail

APP_NAME="cad-sub"
PORT="3006"
# HOSTNAME=127.0.0.1 だと Next.js のリダイレクト（/ → /cad）が
# http://localhost:3006/... という絶対URLになり Tunnel 経由で開けない
# （豆図表入り版で実測済み）。0.0.0.0 で相対リダイレクトにする。
BIND_HOST="0.0.0.0"
PUBLIC_URL="https://mamezu.thanksadd.xyz"

cd "$(dirname "$0")"
APP_DIR="$(pwd)"

trap 'echo "失敗しました。pm2 logs '"${APP_NAME}"' --lines 50 でログを確認してください。" >&2' ERR

echo "== CADサブ デプロイ (Dockerなし / Node + pm2) =="
echo "場所: ${APP_DIR}"
echo "ポート: ${BIND_HOST}:${PORT}"
echo "注意: ログイン保護はありません。公開URL ${PUBLIC_URL} に向けると誰でも開けます。"

# 1. Node.js バージョン確認 (18.18 以上)
if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "Node.js / npm が見つかりません。Node.js 18.18 以上（推奨: 20 LTS）を入れてください。" >&2
  exit 1
fi
NODE_VER="$(node -v)"; VER="${NODE_VER#v}"; MAJOR="${VER%%.*}"
REST="${VER#*.}"; MINOR="${REST%%.*}"
echo "Node.js: ${NODE_VER}"
if [ "${MAJOR}" -lt 18 ] || { [ "${MAJOR}" -eq 18 ] && [ "${MINOR}" -lt 18 ]; }; then
  echo "Node.js ${NODE_VER} は古すぎます。18.18 以上が必要です。" >&2
  exit 1
fi

# 2. ポート競合チェック（既存 cad-sub が掴んでいる場合は更新として続行）
port_in_use() {
  if command -v ss >/dev/null 2>&1; then
    ss -ltn | grep -E ":${PORT}[[:space:]]" >/dev/null
  elif command -v lsof >/dev/null 2>&1; then
    lsof -iTCP:"${PORT}" -sTCP:LISTEN >/dev/null 2>&1
  elif command -v netstat >/dev/null 2>&1; then
    netstat -ltn | grep -E ":${PORT}[[:space:]]" >/dev/null
  else
    (exec 3<>"/dev/tcp/127.0.0.1/${PORT}") 2>/dev/null
  fi
}

OWN_PM2=0
if command -v pm2 >/dev/null 2>&1 && pm2 describe "${APP_NAME}" >/dev/null 2>&1; then
  OWN_PM2=1
fi

if port_in_use; then
  if [ "${OWN_PM2}" = "1" ]; then
    echo "ポート${PORT}は既存の ${APP_NAME} (pm2) が使用中です。更新として続行します。"
  else
    echo "ポート${PORT}が別のプロセスに使われています。デプロイを中止します。" >&2
    echo "豆図本体版（pm2 mamezu-mobile）が動いている場合は、先に止めてください:" >&2
    echo "  pm2 stop mamezu-mobile   # 戻すときは pm2 start mamezu-mobile" >&2
    echo "確認: ss -ltnp | grep :${PORT} / pm2 list" >&2
    ss -ltnp 2>/dev/null | grep ":${PORT}" || true
    pm2 list 2>/dev/null || true
    exit 1
  fi
else
  echo "ポート${PORT}: 空いています"
fi

# 3. 依存インストールとビルド
echo "依存パッケージをインストールしています..."
if [ -f package-lock.json ]; then npm ci; else npm install; fi

echo "ビルドしています..."
rm -rf .next
npm run build

if [ ! -f .next/standalone/server.js ]; then
  echo ".next/standalone/server.js が見つかりません。next.config.mjs の output: 'standalone' を確認してください。" >&2
  exit 1
fi
# standalone は public と .next/static を自分で持たないのでコピーする
# postbuild でコピー済みだが、念のため上書きマージする（cp -r public dest/ は入れ子になる場合がある）
if [ -d public ]; then mkdir -p .next/standalone/public && cp -r public/. .next/standalone/public/; fi
mkdir -p .next/standalone/.next/static
cp -r .next/static/. .next/standalone/.next/static/
echo "ビルド完了: .next/standalone/server.js"

# 4. pm2 で起動
if ! command -v pm2 >/dev/null 2>&1; then
  echo "pm2 が無いためインストールします..."
  if ! npm install -g pm2; then
    echo "pm2 のインストールに失敗しました。sudo npm install -g pm2 を試してください。" >&2
    exit 1
  fi
fi

export PORT="${PORT}"
export HOSTNAME="${BIND_HOST}"

if pm2 describe "${APP_NAME}" >/dev/null 2>&1; then
  echo "既存の ${APP_NAME} を再起動します..."
  pm2 restart "${APP_NAME}" --update-env
else
  echo "${APP_NAME} を pm2 に登録して起動します..."
  pm2 start "${APP_DIR}/.next/standalone/server.js" --name "${APP_NAME}" --cwd "${APP_DIR}/.next/standalone"
fi
pm2 save

# 5. 起動確認 (health と /cad)
fetch_ok() {
  if command -v curl >/dev/null 2>&1; then curl -fsS "$1"; else wget -qO- "$1"; fi
}

echo "起動確認中..."
HEALTH_JSON=""
for _ in $(seq 1 30); do
  if HEALTH_JSON="$(fetch_ok "http://127.0.0.1:${PORT}/api/health" 2>/dev/null)"; then break; fi
  HEALTH_JSON=""; sleep 1
done

if [ -n "${HEALTH_JSON}" ]; then
  echo "health OK: ${HEALTH_JSON}"
else
  echo "health の確認に失敗しました。pm2 logs ${APP_NAME} --lines 50 を確認してください。" >&2
  pm2 logs "${APP_NAME}" --lines 20 --nostream || true
  exit 1
fi

if command -v curl >/dev/null 2>&1; then
  TOP_CODE="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PORT}/" || true)"
  TOP_LOC="$(curl -s -o /dev/null -w '%{redirect_url}' "http://127.0.0.1:${PORT}/" || true)"
  CAD_CODE="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PORT}/cad" || true)"
  echo "トップ応答: HTTP ${TOP_CODE} ${TOP_LOC} / /cad: HTTP ${CAD_CODE}"
  case "${TOP_LOC}" in
    *"localhost"*) echo "注意: リダイレクト先が localhost です。HOSTNAME=0.0.0.0 になっているか確認してください。" >&2 ;;
    *"/cad"*) echo "/cad へのリダイレクト OK" ;;
    *) echo "注意: /cad へのリダイレクトを確認できませんでした" ;;
  esac
fi

trap - ERR
echo ""
echo "== 完了 =="
echo "ローカル確認: http://127.0.0.1:${PORT}/api/health"
echo "公開URL: ${PUBLIC_URL} （Tunnel が 3006 を向いていればそのまま開けます。URLは当面そのまま）"
echo "ログ: pm2 logs ${APP_NAME} / 再起動: pm2 restart ${APP_NAME} / 停止: pm2 stop ${APP_NAME}"
echo "豆図本体版へ戻す: pm2 stop ${APP_NAME} && pm2 start mamezu-mobile && pm2 save"
