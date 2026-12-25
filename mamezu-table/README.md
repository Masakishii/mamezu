# 豆図モバイル（Next.js）

現場で作業手順・安全確認・ヒヤリ分析・施工確認略図をその場で図にする豆図です。
PC版「豆図スタジオ」（mamezu_studio.html）とJSONで相互連携し、スマホで作ってPCで仕上げる／PCで作ってスマホで現場確認する、の両方ができます。
画面幅1024px以上ではPCレイアウト（上部メニュー＋左ツールレール＋右パネル）になり、同じデータ・同じコードでマウス＋キーボード編集ができます。

## 機能

- ホーム: テンプレート7種（安全確認フロー／ヒヤリ4M分析／作業手順フロー／緊急連絡・体制図／点検チェック／工程表サンプル／KYフロー見本（ポスター1））、最近の図（localStorage自動保存）、JSON読み込み
- 画面構成: PC幅（>=1024px）は上部メニュー＋左ツールレール＋右パネル（プロパティ／レイヤー／スタンプ／略図）＋下部ステータス。スマホ幅は下部ツールバー＋ボトムシート。工程表・ネットワーク図はPC幅で全幅表示
- ツール19種: 選択／フロー（JIS形状）／接続／矩形／楕円／多角形／直線／矢印／折れ線／フリーペン／テキスト／表／寸法線／引出線／ハッチング／雲マーク／スタンプ／略図プリセット／消しゴム。スナップはグリッド（20px）＋端点・中点・中心・角・交点への吸着とガイド線表示
- フロー編集: クイック追加（＋次工程／＋子枝／＋兄弟枝／＋分岐 はい・いいえ）、自動追従コネクタ（直角・曲線・直線）、ツリー自動整列。手動接続は接続モードで元→先をタップ／ドラッグし、辺指定（上／下／左／右／自動）、線選択→接続解除、端点ドラッグでのつなぎ替え（辺中点へ吸着）、ラベル編集（はい／いいえ等の補助つき）に対応。PCでは Tab=子ノード、Enter=兄弟ノード、Delete=削除、Ctrl+C/V/D/A、Ctrl+Z / Ctrl+Shift+Z
- 選択・編集: 複数選択（範囲選択・追加選択）、リサイズ、回転、コピー／貼付け（選択内の関連エッジも複製）、整列8種（左／左右中央／右／上／上下中央／下／横等間隔／縦等間隔）、前面／背面、レイヤー（表示／ロック／追加／削除／順序変更・要素のレイヤー移動）、Undo/Redo（60世代）
- ノード編集: テキスト（9方向整列・文字サイズ）、JIS主要形状11種、配色プリセット9種、塗り不透明度、サイズ、回転、OK/NGバッジ、スタンプバッジ添付、複製・削除
- 作図要素: 矩形・楕円・多角形・直線・矢印・折れ線・フリーペン・テキスト・表（セル編集、数式評価 SUM/AVERAGE/MIN/MAX/COUNT・セル参照・四則演算）・寸法線（自動値 round(距離×5)、補助線・端部スタイル保持）・引出線・ハッチング（斜線／格子／ドット／水平／垂直）・雲マーク。線色・塗り色・線幅・線種・不透明度・回転をプロパティで編集
- 用紙枠: A4／A3・縦横・自由、枠とタイトル表示の切替（PDF出力にも反映）
- スタンプ: KYセット（ヒヤリOK/NG 12点）を先頭に、内蔵100点（標準パック各分類4点抜粋）＋標準パックJSON読み込みで全2,130点まで拡張。キーワード検索・分類・最近・お気に入り、単体配置とバッジ添付
- 略図プリセット161件: 白紙リセット＋施工確認略図160種（基礎・地盤・杭／RC躯体・配筋／鉄骨・溶接・金物／防水・屋根・外壁／内装・開口・階段／給排水・衛生・空調／電気・通信・計装／仮設・安全・土木測量の8分類）。挿入後は通常の作図要素として編集可能
- 工程表モジュール: バーチャート（日/週/月切替、今日ライン、遅延強調、バードラッグ移動・伸縮・並び替え、前工程連動の波及提案）とネットワーク図（アローダイアグラム、CPM計算・クリティカルパス、ダミー作業、自動レイアウト）。フロー図のノードに期間を付けると連動する。A4横PNG/SVG出力（今週切り出し含む）
- 出力: ベクターPDF（日本語フォント埋め込み、用紙設定反映、工程表・ネットワーク図ページの追加選択可）、PNG／SVG／JSON（PC版互換）。JSON読み込み時は変換レポート（変換できた要素・できなかった要素・注記）を表示
- Nextcloud連携: `.env` の `NEXTCLOUD_URL` / `NEXTCLOUD_USER` / `NEXTCLOUD_APP_PASSWORD`（＋任意で `NEXTCLOUD_DIR`、既定 `Mamezu`）を設定すると、図をNextcloudへ保存・一覧・読み込み・削除できる（サーバ側WebDAVプロキシ、保存形式はPC版JSON）。自動保存トグルあり。未設定時は画面に設定案内を表示
- ログイン保護: `.env` に `APP_PASSWORD` を設定した場合のみ有効

## 開発

```bash
npm install
npm run dev    # http://localhost:3000
npm run build  # standalone 出力
```

## VPSデプロイ（Dockerなし・推奨）

既存のVPS運用（ポート3006・pm2・Cloudflare Tunnel）に合わせた方式です。

```bash
tar -xzf mamezu-mobile.tar.gz
cd mamezu-mobile
bash install-nodocker.sh
curl http://127.0.0.1:3006/api/health
```

- `install-nodocker.sh` は Node.js 18.18以上の確認、ポート3006の競合チェック（既存の pm2 登録 `mamezu-mobile` が掴んでいる場合は更新として続行）、`.env` が無ければパスワード自動生成（`~/.mamezu-mobile-password.txt` へ保存、画面には出さない）、`npm ci`（`package-lock.json` がある場合）→ `rm -rf .next` → `npm run build` → standalone へ `public`（フォント含む）と `.next/static`・`.env` をコピー、pm2 起動（既存登録があれば restart）→ `pm2 save`、health とログイン画面へのリダイレクト確認まで行います。
- **更新デプロイ**: 新しいtarを上書き展開して同じスクリプトを再実行するだけです。既存の `.env` は上書きされずパスワードはそのまま、pm2 は再起動されます。`npm ci` は `package-lock.json` に従うため、pdf-lib 等の新しい依存も自動で入ります。図データは各端末のブラウザ内（localStorage）に保存されるため、サーバ更新で消えることはありません。
- 待ち受けは `0.0.0.0:3006`（Cloudflare Tunnel 経由でログイン画面へのリダイレクトが正しくなるため。理由はスクリプト内コメント参照）。外部公開は Cloudflare Tunnel 等のHTTPS経由を推奨します。

## VPSデプロイ（Docker）

```bash
cp .env.example .env   # APP_PASSWORD を設定（16文字以上推奨）
docker compose up -d --build
curl http://127.0.0.1:3006/api/health
```

- 待ち受けは `127.0.0.1:3006`（docker-compose.yml）。外部公開は Cloudflare Tunnel 等のHTTPS経由を推奨します。
- データはブラウザの localStorage に保存されます（サーバ側DBなし）。将来の同期に備えデータ層は `lib/storage.ts` に分離しています。

## 構成

- `components/MobileApp.tsx` … 画面・操作（クライアント。PC／スマホ両レイアウト、ツール、キーボード操作、出力ダイアログ、変換レポート表示）
- `components/PropertyPanel.tsx` … 右パネル／編集シートのプロパティ編集（ノード・作図要素・線・複数選択の整列、用紙設定）
- `components/Palettes.tsx` … レイヤー／スタンプ／略図プリセットのパレット
- `components/editorOps.ts` … 編集操作（手動接続・つなぎ替え・線削除・コピー／貼付けなどの純粋関数）
- `components/exportSvg.ts` … 書き出し用SVG生成（レイヤー・作図要素・回転・9方向整列対応）
- `components/ScheduleView.tsx` / `components/TaskSheet.tsx` … 工程表・ネットワーク図の画面と工程編集シート
- `lib/types.ts` … データモデル（FlowDoc v2 / ノード / コネクタ / 作図要素 DrawEl 13kind / レイヤー / 用紙 / foreign）
- `lib/geometry.ts` … 図形パス・コネクタ配線（辺指定）・点スナップ（交点含む）・整列・自動整列・用紙矩形
- `lib/pcCompat.ts` … PC版 sheets[].objects 形式との相互変換と変換レポート（`sheet.mobile` version 2 同梱）
- `lib/pdf.ts` … ベクターPDF出力（pdf-lib＋`public/fonts/NotoSansJP-subset.ttf` 埋め込み、スタンプSVGのベクター変換、工程表・ネットワーク図ページ）
- `lib/table.ts` … 表の数式評価（PC版 evaluateTableCell と同仕様）とセル配置計算
- `lib/presets.ts` … 略図プリセット161件（PC版プリセットの DrawEl 移植）
- `lib/stamps.ts` / `lib/stampsData.json` … スタンプカタログ（KY12点＋内蔵100点）
- `lib/templates.ts` … テンプレート7種（KYフロー見本を含む）
- `lib/schedule.ts` … 工程表・CPM計算とPC形式への工程表書き出し
- `lib/storage.ts` … 保存層（localStorage）
- `lib/nextcloud.ts` / `app/api/nextcloud/*` / `components/NextcloudPanel.tsx` … Nextcloud連携（WebDAV。認証情報はサーバ側 `.env` のみで保持し、APIはログインCookie必須）
- `tests/mock-webdav.mjs` / `tests/verify-nextcloud.mjs` … Nextcloud連携のモック検証（一覧・保存・読み込み・削除・自動保存・認証失敗・未設定案内）
- `lib/modules.ts` … 機能モジュールの差し込み口（KY次活動は別途作成中のため未実装・枠のみ）
- `public/fonts/NotoSansJP-subset.ttf` … PDF埋め込み用日本語フォント（サブセット）

## PC版との互換

書き出しJSONは PC版の `{ sheets: [{ id, title, paperSize, paperBg, objects }] }` 形式です。
ノードは図形（rect/polygon/circle）＋文字（text）、コネクタは polyline（矢印付き）、
作図要素は同名type（rect/circle/polygon/line/arrow/polyline/pen/text/table/dimension/leader/hatch/cloud）、
PCカタログ形式のスタンプは `stamp_<id>`、KYセット等はSVG画像（image）として渡します。
あわせて `sheet.mobile`（version 2）にスマホ用データ（elements/layers/paper/foreign、エッジの辺指定を含む）を同梱するため、スマホで開き直すと元の構造のまま復元されます。
変換できないもの（未知type、concentric、parallel、非SVG画像など）は `foreign` として保持し、読み込み時に件数を表示、PC形式への再出力時に末尾へ戻します。
非表示レイヤーの要素は `objects` に出さず同梱データのみで保持します（件数は変換レポートの注記に表示）。
同梱データがないPC形式JSONを読み込んだ場合も、折れ線の端点から接続辺を推定し、近くのラベル文字（はい／いいえ等）を線のラベルへ付け替えて復元します。
交換形式の正式な定義は「豆図_データ連携仕様.md」（v2.0）を参照してください。
