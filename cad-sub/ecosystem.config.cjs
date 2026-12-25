// pm2 用（VPSで本人が実行する想定。ここでは起動しない）
// ポートは廃止予定の豆図本体版 3006 を充てる想定（切り替え手順は手順メモ参照）。
module.exports = {
  apps: [
    {
      name: "cad-sub",
      cwd: __dirname,
      script: ".next/standalone/server.js",
      env: {
        NODE_ENV: "production",
        PORT: 3006,
        HOSTNAME: "0.0.0.0",
      },
    },
  ],
};
