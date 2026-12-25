#!/usr/bin/env bash
# 豆図 表入り版 デプロイ (Dockerなし: ホスト上の Node + pm2)
#
# 使い方:
#   tar -xzf mamezu-table.tar.gz
#   cd mamezu-table
#   bash install-nodocker.sh
#
# やること:
#   1. Node.js のバージョン確認 (18.18 以上)
#   2. ポート3007の競合チェック (競合時は止まって確認コマンドを表示)
#   3. .env が無ければパスワードを自動生成 (画面には出さない)
#   4. npm ci → npm run build → standalone 成果物の確認と静的ファイルのコピー
#   5. pm2 で起動 (既存登録があれば restart) → pm2 save
#   6. health とログイン画面へのリダイレクトを自動確認

set -euo pipefail

APP_NAME="mamezu-table"
PORT="3007"
# 注意: HOSTNAME=127.0.0.1 で起動すると、Next.js がログイン画面への
# リダイレクトを http://localhost:3007/login という絶対URLで返してしまい、
# Cloudflare Tunnel 経由では開けなくなる (実測済み)。0.0.0.0 だと
# 相対リダイレクト (/login) になり Tunnel 経由でも正しく動く。
# 127.0.0.1 待ち受けに戻す場合は、middleware 側で APP_PUBLIC_URL を
# リダイレクト先の基準に使う修正が先に必要。
BIND_HOST="0.0.0.0"
PUBLIC_URL="https://mamezu-table.thanksadd.xyz"
PASSWORD_FILE="${HOME}/.mamezu-table-password.txt"

cd "$(dirname "$0")"
APP_DIR="$(pwd)"

trap 'echo "失敗しました。pm2 logs '"${APP_NAME}"' --lines 50 でログを確認してください。" >&2' ERR

echo "== 豆図 表入り版 デプロイ (Dockerなし / Node + pm2) =="
echo "場所: ${APP_DIR}"
echo "ポート: ${BIND_HOST}:${PORT}"

# ---------------------------------------------------------------
# 1. Node.js バージョン確認
# ---------------------------------------------------------------
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js が見つかりません。" >&2
  echo "Node.js 18.18 以上 (推奨: 20 LTS) を入れてから再実行してください。" >&2
  echo "例 (Ubuntu/Debian):" >&2
  echo "  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -" >&2
  echo "  sudo apt-get install -y nodejs" >&2
  exit 1
fi
if ! command -v npm >/dev/null 2>&1; then
  echo "npm が見つかりません。Node.js と一緒に npm を入れてください。" >&2
  exit 1
fi

NODE_VER="$(node -v)"          # 例: v20.11.0
VER="${NODE_VER#v}"
MAJOR="${VER%%.*}"
REST="${VER#*.}"
MINOR="${REST%%.*}"
echo "Node.js: ${NODE_VER}"

if [ "${MAJOR}" -lt 18 ] || { [ "${MAJOR}" -eq 18 ] && [ "${MINOR}" -lt 18 ]; }; then
  echo "Node.js ${NODE_VER} は古すぎます。18.18 以上 (推奨: 20 LTS) が必要です。" >&2
  echo "例 (Ubuntu/Debian):" >&2
  echo "  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -" >&2
  echo "  sudo apt-get install -y nodejs" >&2
  exit 1
fi

# ---------------------------------------------------------------
# 2. ポート競合チェック
#    既存の mamezu-table (pm2) が掴んでいる場合は「更新」として続行する
# ---------------------------------------------------------------
port_in_use() {
  # grep -q は早期終了で SIGPIPE の恐れがあるため、最後まで読む形にする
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
    echo "何が掴んでいるか確認してください:" >&2
    echo "  ss -ltnp | grep :${PORT}" >&2
    echo "  pm2 list" >&2
    ss -ltnp 2>/dev/null | grep ":${PORT}" || true
    pm2 list 2>/dev/null || true
    echo "止めてよいプロセスだけ止めてから、もう一度実行してください。" >&2
    exit 1
  fi
else
  echo "ポート${PORT}: 空いています"
fi

# ---------------------------------------------------------------
# 3. .env (無ければ自動生成。既存は上書きしない)
# ---------------------------------------------------------------
GENERATED_PW=0
if [ -f .env ]; then
  echo ".env が既にあるため、そのまま使います (上書きしません)。"
  if ! grep -q '^APP_PASSWORD=' .env; then
    echo "注意: .env に APP_PASSWORD がありません。このままだとログイン保護なしで公開されます。" >&2
  fi
  if ! grep -q '^APP_PUBLIC_URL=' .env; then
    echo "注意: .env に APP_PUBLIC_URL がありません。リダイレクト先がずれる場合は APP_PUBLIC_URL=${PUBLIC_URL} を追加してください。" >&2
  fi
  if ! grep -q '^NEXTCLOUD_URL=' .env; then
    echo "案内: Nextcloud連携はアプリ画面の「接続設定」から設定できます（.env の NEXTCLOUD_* でも可。未設定でも通常機能は使えます）。" >&2
  fi
else
  # tr | head は pipefail 下で SIGPIPE (exit 141) になるため使わない
  if command -v openssl >/dev/null 2>&1; then
    PW="$(openssl rand -hex 12)"
  else
    PW="$(dd if=/dev/urandom bs=32 count=1 2>/dev/null | od -An -tx1 | tr -d ' \n')"
    PW="${PW:0:24}"
  fi
  (umask 077; printf 'APP_PASSWORD=%s\nAPP_PUBLIC_URL=%s\n' "${PW}" "${PUBLIC_URL}" > .env)
  (umask 077; printf '%s\n' "${PW}" > "${PASSWORD_FILE}")
  chmod 600 .env "${PASSWORD_FILE}"
  unset PW
  GENERATED_PW=1
  echo "パスワードを自動生成しました。保存先: ${PASSWORD_FILE} (画面には表示しません)"
fi

# ---------------------------------------------------------------
# 4. 依存インストールとビルド
# ---------------------------------------------------------------
echo "依存パッケージをインストールしています..."
if [ -f package-lock.json ]; then
  npm ci
else
  npm install
fi

echo "ビルドしています..."
# 更新時に古い .next が残っていると standalone コピーで失敗することがあるため掃除する
rm -rf .next
npm run build

if [ ! -f .next/standalone/server.js ]; then
  echo ".next/standalone/server.js が見つかりません。" >&2
  echo "next.config.mjs に output: 'standalone' があるか確認してください。" >&2
  exit 1
fi

# standalone は public と .next/static を自分で持たないのでコピーする
if [ -d public ]; then
  cp -r public .next/standalone/
fi
mkdir -p .next/standalone/.next
cp -r .next/static .next/standalone/.next/

# standalone 側でも .env を読めるようにする
cp .env .next/standalone/.env
chmod 600 .next/standalone/.env

echo "ビルド完了: .next/standalone/server.js"

# ---------------------------------------------------------------
# 5. pm2 で起動
# ---------------------------------------------------------------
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
  # pm2 は相対パスのスクリプトを --cwd 基準で解決するため、絶対パスで渡す
  pm2 start "${APP_DIR}/.next/standalone/server.js" --name "${APP_NAME}" --cwd "${APP_DIR}/.next/standalone"
fi
pm2 save

# ---------------------------------------------------------------
# 6. 起動確認 (health とログイン画面へのリダイレクト)
# ---------------------------------------------------------------
fetch_ok() {
  # $1 = URL, 成功したら本文を標準出力へ
  if command -v curl >/dev/null 2>&1; then
    curl -fsS "$1"
  else
    wget -qO- "$1"
  fi
}

echo "起動確認中..."
HEALTH_JSON=""
for _ in $(seq 1 30); do
  if HEALTH_JSON="$(fetch_ok "http://127.0.0.1:${PORT}/api/health" 2>/dev/null)"; then
    break
  fi
  HEALTH_JSON=""
  sleep 1
done

if [ -n "${HEALTH_JSON}" ]; then
  echo "health OK: ${HEALTH_JSON}"
else
  echo "health の確認に失敗しました。" >&2
  echo "pm2 logs ${APP_NAME} --lines 50 でログを確認してください。" >&2
  pm2 logs "${APP_NAME}" --lines 20 --nostream || true
  exit 1
fi

if command -v curl >/dev/null 2>&1; then
  TOP_CODE="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PORT}/" || true)"
  TOP_LOC="$(curl -s -o /dev/null -w '%{redirect_url}' "http://127.0.0.1:${PORT}/" || true)"
  echo "トップ応答: HTTP ${TOP_CODE} ${TOP_LOC}"
  case "${TOP_LOC}" in
    *"localhost"*)
      echo "注意: リダイレクト先が localhost になっています。このままだと公開URL経由でログイン画面を開けません。" >&2
      echo "HOSTNAME の設定 (0.0.0.0 になっているか) を確認してください。" >&2
      ;;
    *"/login"*) echo "ログイン画面へのリダイレクト OK" ;;
    *) echo "注意: /login へのリダイレクトを確認できませんでした (.env の APP_PASSWORD を確認してください)" ;;
  esac
fi

trap - ERR
echo ""
echo "== 完了 =="
echo "ローカル確認: http://127.0.0.1:${PORT}/api/health"
echo "公開URL: ${PUBLIC_URL} (Cloudflare Tunnel の設定が済んでいれば開けます)"
if [ "${GENERATED_PW}" = "1" ]; then
  echo "パスワード: ${PASSWORD_FILE} に保存済み。ログインできたらパスワードマネージャーへ移し、shred -u ${PASSWORD_FILE} で消してください。"
fi
echo "ログ: pm2 logs ${APP_NAME}"
echo "再起動: pm2 restart ${APP_NAME}"
echo "停止: pm2 stop ${APP_NAME}"
