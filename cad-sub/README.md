# CADサブ（Next.js版）

豆図のサブとして作り上げる CAD・PDF編集ツール。単一HTML試作
（`~/workspace/your_files/CAD_PDFサブ_試作.html`、約811KB）を Next.js 化したもの。
構想メモ: `~/workspace/your_files/CAD_PDF編集ツール_新規構想.md`

- 既定ポート **3006**（廃止予定の豆図本体版 pm2 `mamezu-mobile` のポートを充てる想定。
  URL は当面 `https://mamezu.thanksadd.xyz` のまま。切り替え・戻し方は手順メモ参照）
- 豆図（mamezu-table）と同じ Next 15 / React 19、standalone 出力、pm2 起動形
- ログイン保護なし・公開方針（2026-12-25本人決定。Nextcloud接続情報はブラウザ保存のため公開しても漏れない）
- 2026-12-25夜にVPSへ切り替え済み（pm2 `cad-sub`、ポート3006、https://mamezu.thanksadd.xyz 。豆図本体版 pm2 `mamezu-mobile` は停止したまま残置、戻し方は手順メモ参照）
- Nextcloud 直接保存対応（接続情報は画面設定・ブラウザ保存、`.env` に置かない）
- 詳細仕様書・機能一覧: `docs/CADサブ_詳細仕様書.md` / `docs/CADサブ_機能一覧.md`（PDFは your_files）

## 構成

| 場所 | 中身 |
|---|---|
| `app/cad/page.tsx` | CAD本体ルート（豆図へ組み込むときはここごと移す） |
| `app/page.tsx` | 単体起動時の入口（`/cad` へリダイレクト） |
| `app/api/health/route.ts` | health（`{ok:true, app:"cad-sub", ...}`） |
| `components/cad/CadShell.tsx` | 画面シェル（静的マークアップ。id は試作から引き継ぎ） |
| `components/cad/CadLoader.tsx` | データ取得＋5スクリプトの順序読み込み（`basePath` で組み込み先に合わせる） |
| `components/cad/cad.css` | `/cad` 専用スタイル |
| `public/cad-assets/01-definitions-engine.js` | ①定義データ＋②描画エンジン（連続線・スナップ・座標変換、純粋関数） |
| `public/cad-assets/02-state-render.js` | ③状態・描画 |
| `public/cad-assets/03-operations.js` | ④操作（ポインタ・作図・編集） |
| `public/cad-assets/04-panels-io-selftest.js` | ⑤パネル・入出力・自己テスト・初期化 |
| `public/cad-assets/05-advanced.js` | ⑥拡張（配列・表/Excel・リンク・拘束・ビュー等） |
| `public/cad-assets/data/stamp-blocks.txt` | スタンプブロック圧縮データ（gzip+base64、約605KB） |
| `public/cad-assets/data/emoji-blocks.txt` | 絵文字ブロック圧縮データ（gzip+base64、約46KB） |
| `install-nodocker.sh` | VPS用デプロイ（Node+pm2、ポート3006競合時は中止） |
| `ecosystem.config.cjs` | pm2 設定（ポート3006） |

描画エンジン（01）は過去の破綻点（連続線・スナップ）を固定する場所。
機能追加はエンジンを触らず周辺（02〜04・UI・変換・保存）で行い、
エンジンに触る場合は自己テスト41件の合格を条件にする。

## 機能（試作から移行）

連続線・ポリライン、スナップ拡張、延長・分割・ストレッチ、窓/交差選択・グリップ、
単位mm、全Undo・自動保存、連想寸法17種×スタイル13種、ハッチング15・矢印15・線種20、
ブロック19,737種（基本・現場59＋白黒3,909＋カラー3,909＋絵文字3,773＋番号7,907＋丸猫・面白180）、
DXF入出力、PDF出力・下絵（PDF.js は試作と同じCDN読み込み）、図面枠・表題欄、
数量集計CSV、SVG/図形CSV/JPG入出力、ドラッグ＆ドロップ読込、
端点・中点ガイド（水平・垂直・直角・ガイド交点スナップ）、自己テスト41件内蔵。
2026-12-26追加: モデル図/レイアウト図タブ、複数レイアウト（A4〜A0・縦横・図面枠・表題欄）、
ビューポート（モデル範囲・縮尺・レイヤー表示状態・ロック）、印刷スタイル（カラー/白黒/グレー・
色→印刷色/線幅）、現在/全レイアウトPDF。拡張タブに矩形・円形・パス配列、中心マーク/中心線、
表、Excel（.xlsx/.csv/.tsv）読み込みとデータリンク、データ書き出し（CSV/JSON/表配置）、
ダイナミックブロック土台、フィールド、パラメトリック拘束土台、パージ、名前付きビュー。

## ローカル確認

```bash
npm install
npm run build
npm run start   # http://127.0.0.1:3006/ → /cad、health は /api/health
```

更新時は `npm run build` の postbuild が public/ と .next/static/ を
standalone へ自動コピーする（コピー漏れでCSS・cad-assetsが404になり
表示崩れ＋自己テスト18/22になった事故の再発防止、2026-12-25）。
適用確認は health の `ui: "files-guide-layer-cat-fun-layout-adv-wolf-table-v10"` と自己テスト全合格。


表入力 v10: 拡張タブでグリッド編集・数式（=B2*C2、=SUM(C2:C9)、=SUM(COL)、IF等）、行列操作、Excel範囲貼り付け、プリセット7種が使えます。
