/**
 * CADサブの画面シェル（静的マークアップ）。
 * 動的な中身（ツール一覧・タブ・レイヤー等）は public/cad-assets/*.js が
 * id を手がかりに組み立てる。id・className は試作HTMLからそのまま引き継ぐ。
 */
export default function CadShell() {
  return (
    <>
      <div id="app">
        <header id="topbar">
          <div className="brand">CAD・PDF<small>豆図サブ / 単位 mm</small></div>
          <div className="sep"></div>
          <button id="btnUndo" title="元に戻す (Ctrl+Z)">↩ 戻す</button>
          <button id="btnRedo" title="やり直し (Ctrl+Y)">↪ 進む</button>
          <div className="sep"></div>
          <span className="menuWrap"><button className="menuBtn" data-menu="menuFile">📁 ファイル ▾</button>
            <span className="menuPanel" id="menuFile">
              <button id="btnNew">新規</button>
              <button id="btnSample">サンプル</button>
              <button id="btnJsonSave">JSON保存（ダウンロード）</button>
              <button id="btnJsonLoad">JSON読込（ファイル）</button>
            </span></span>
          <span className="menuWrap"><button className="menuBtn" data-menu="menuOut">⬇ 書出 ▾</button>
            <span className="menuPanel" id="menuOut">
              <button id="btnDxfOut">DXF書出</button>
              <button id="btnSvgOut">SVG書出（ベクター）</button>
              <button id="btnPdfOut">PDF出力</button>
              <button id="btnPng">PNG書出</button>
              <button id="btnJpg">JPG書出（白地）</button>
              <button id="btnCsv2">数量CSV書出</button>
              <button id="btnEntityCsv">図形CSV書出（再読込可）</button>
            </span></span>
          <span className="menuWrap"><button className="menuBtn" data-menu="menuIn">⬆ 読込 ▾</button>
            <span className="menuPanel" id="menuIn">
              <button id="btnDxfIn">DXF読込</button>
              <button id="btnSvgIn">SVG読込</button>
              <button id="btnCsvIn">CSV読込（図形・座標）</button>
              <button id="btnUnder">PDF/画像下絵（PNG・JPG等）</button>
            </span></span>
          <span className="menuWrap"><button className="menuBtn" data-menu="menuNc">☁ Nextcloud ▾</button>
            <span className="menuPanel" id="menuNc">
              <button id="btnNcSave">Nextcloudへ保存</button>
              <button id="btnNcList">Nextcloudから読込</button>
              <button id="btnNcSettings">接続設定・自動バックアップ</button>
            </span></span>
          <div className="sp"></div>
          <span className="chip" id="saveChip">自動保存 —</span>
          <span className="chip" id="testChip">自己テスト …</span>
          <button id="panelToggle">パネル</button>
          <input type="file" id="fileJson" accept=".json,application/json" hidden />
          <input type="file" id="fileDxf" accept=".dxf" hidden />
          <input type="file" id="fileUnder" accept=".pdf,image/*,application/pdf" hidden />
          <input type="file" id="fileSvg" accept=".svg,image/svg+xml" hidden />
          <input type="file" id="fileCsv" accept=".csv,text/csv" hidden />
        </header>

        <div id="main">
          <nav id="tools" aria-label="作図・編集ツール"></nav>
          <section id="stage">
            <canvas id="cv"></canvas>
            <div id="hint"></div>
            <div id="viewbar">
              <button id="zoomOut" aria-label="縮小">−</button>
              <button id="zoomFit">全体</button>
              <button id="zoomIn" aria-label="拡大">＋</button>
            </div>
            <div id="snapbar" aria-label="スナップ切替"></div>
          </section>

          <aside id="panel">
            <div id="tabs" role="tablist"></div>

            <div className="tabpage" data-page="prop">
              <h3>選択・プロパティ</h3>
              <div className="kv" id="propInfo">未選択</div>
              <div className="row">
                <select id="propLayer" aria-label="レイヤー変更"></select>
                <input type="color" id="propColor" defaultValue="#e8edf5" aria-label="色" />
              </div>
              <div className="row">
                <select id="propLt" aria-label="線種変更"></select>
                <select id="propLw" defaultValue="" aria-label="線幅">
                  <option value="">線幅：レイヤー既定</option>
                  <option value="0.25">線幅 0.25</option><option value="0.5">線幅 0.5</option>
                  <option value="0.9">線幅 0.9</option><option value="1.6">線幅 1.6</option><option value="2.8">線幅 2.8</option>
                </select>
              </div>
              <h3>カラーパレット（クイック選択）</h3>
              <div id="quickPalette" aria-label="カラーパレット"></div>
              <p className="note">上の変更は<b>選択中の図形</b>へ即時適用。未選択時は次に描く図形の既定になります（色は「レイヤー色」優先、変更すると個別色）。パレットの「レイヤー色」で個別色を解除できます。</p>
              <h3>スタンプ／ブロック拡縮</h3>
              <div id="blockSizePanel">
                <div className="grid2">
                  <label className="note">倍率X<input type="number" id="selScaleX" defaultValue="1" min="0.01" max="100" step="0.1" /></label>
                  <label className="note">倍率Y<input type="number" id="selScaleY" defaultValue="1" min="0.01" max="100" step="0.1" /></label>
                  <label className="note">幅 mm<input type="number" id="selW" defaultValue="1400" min="10" step="10" /></label>
                  <label className="note">高さ mm<input type="number" id="selH" defaultValue="1400" min="10" step="10" /></label>
                </div>
                <div className="row">
                  <label className="chk"><input type="checkbox" id="selKeepAspect" defaultChecked />縦横比を固定</label>
                </div>
                <label className="note">スライダーで一括拡縮（0.1〜10倍）<input type="range" id="selScaleRange" min="-1" max="1" step="0.01" defaultValue="0" /></label>
                <div className="row">
                  <button data-bscale="0.5">×0.5</button>
                  <button data-bscale="2">×2</button>
                  <button id="btnBlockScaleReset">1倍に戻す</button>
                </div>
                <p className="note" id="selSizeNote">スタンプ／ブロックを選択すると、ここで倍率・実寸（mm）を数値指定できます。キャンバス上では選択時の<b>橙グリップ8方向</b>をドラッグでも拡縮でき（対側固定・Shiftで縦横比固定の入/切）、中心グリップは移動です。</p>
              </div>
              <h3>編集（選択してから）</h3>
              <div className="grid2">
                <button data-edit="move">移動</button><button data-edit="copy">複写</button>
                <button data-edit="rotate">回転</button><button data-edit="mirror">鏡像</button>
                <button data-edit="offset">オフセット</button><button data-edit="delete">削除</button>
              </div>
              <div className="row">
                <label className="chk"><input type="checkbox" id="mirrorCopy" defaultChecked />鏡像は複写</label>
                <label className="chk"><input type="checkbox" id="ortho" />直交 (F8)</label>
                <label className="chk"><input type="checkbox" id="guideSnap" defaultChecked />端点・中点ガイド（水平・垂直・直角）</label>
                <label className="chk"><input type="checkbox" id="leaderFree" defaultChecked />引出文字フリー移動</label>
                <label className="chk"><input type="checkbox" id="angleSnap" defaultChecked />角度15°</label>
              </div>
              <h3>配列複写・等分</h3>
              <div className="grid2">
                <input type="number" id="arrCols" defaultValue="3" min="1" max="50" aria-label="列数" />
                <input type="number" id="arrRows" defaultValue="2" min="1" max="50" aria-label="行数" />
                <input type="number" id="arrDx" defaultValue="1820" step="10" aria-label="Xピッチ mm" />
                <input type="number" id="arrDy" defaultValue="1820" step="10" aria-label="Yピッチ mm" />
              </div>
              <button id="btnArray">選択を配列複写（列×行・ピッチmm）</button>
              <div className="row">
                <input type="number" id="divN" defaultValue="5" min="2" max="100" aria-label="等分数" />
                <button id="btnDivide" className="fix">選択線を等分点</button>
              </div>
              <h3>文字・注記</h3>
              <input type="text" id="textInput" defaultValue="注意：立入禁止" aria-label="文字内容" />
              <div className="row">
                <select id="textSize" defaultValue="300"><option value="180">文字高 180</option><option value="300">文字高 300</option><option value="500">文字高 500</option><option value="900">文字高 900（現場大）</option></select>
                <button id="btnStampText" className="fix">定型文▼</button>
              </div>
              <div className="grid2" id="stampTexts"></div>
            </div>

            <div className="tabpage" data-page="layer">
              <h3>レイヤー</h3>
              <div id="layerList" style={{ display: "flex", flexDirection: "column", gap: 6 }}></div>
              <div className="row">
                <input type="text" id="newLayerName" placeholder="新しいレイヤー名" />
                <button id="btnAddLayer" className="fix">追加</button>
              </div>
              <p className="note">行をタップで<b>現在レイヤー</b>に切替。👁表示／🔒ロック。各レイヤーの下で<b>色・線種・太さ</b>を設定でき、図形はレイヤー既定を継承します（図形ごとに個別上書きも可）。ロック中レイヤーは選択・編集できません。</p>
              <h3>下絵（PDF / 画像）</h3>
              <div className="kv" id="underInfo">下絵なし。上部の「PDF/画像下絵」から読み込み（PDFは1ページ目）。</div>
              <div className="grid2">
                <label className="note">幅 mm<input type="number" id="underW" defaultValue="20000" step="100" /></label>
                <label className="note">不透明度 %<input type="number" id="underOp" defaultValue="45" min="5" max="100" /></label>
                <label className="note">左下 X mm<input type="number" id="underX" defaultValue="0" step="100" /></label>
                <label className="note">左下 Y mm<input type="number" id="underY" defaultValue="0" step="100" /></label>
              </div>
              <div className="row">
                <button id="btnUnderApply">下絵設定を適用</button>
                <button id="btnUnderDel">下絵を外す</button>
              </div>
              <p className="note">実寸合わせは「幅 mm」で行います（例：A3図面の実幅が20,000mmなら20000）。PDFベクター取り込み・アンダーレイ参照管理は組み込み段階で追加予定。</p>
              <h3>印刷レイアウト</h3>
              <div className="row">
                <label className="chk"><input type="checkbox" id="frameOn" />図面枠・表題欄</label>
                <select id="frameSize"><option value="A3">A3 横</option><option value="A4">A4 横</option><option value="A2">A2 横</option></select>
                <select id="frameScale" defaultValue="100"><option value="50">1:50</option><option value="100">1:100</option><option value="200">1:200</option><option value="500">1:500</option></select>
              </div>
              <input type="text" id="titleSite" defaultValue="川崎市現場（試作）" aria-label="現場名" />
              <input type="text" id="titleName" defaultValue="解体範囲図" aria-label="図面名" />
              <p className="note">枠は原点基準に表示。PDF出力はこの用紙・縮尺・表題欄で、300dpi・白地で書き出します（100%印刷で縮尺どおり）。</p>
            </div>

            <div className="tabpage" data-page="style">
              <h3>線種（20種）</h3>
              <select id="styleLt" size={6} aria-label="線種一覧"></select>
              <h3>ハッチング（15種）</h3>
              <select id="styleHatch" size={6} aria-label="ハッチング一覧"></select>
              <div className="row">
                <label className="note">間隔 mm<input type="number" id="hatchGap" defaultValue="300" min="40" step="20" /></label>
                <button id="btnHatchApply" className="fix">選択した閉図形に適用</button>
              </div>
              <p className="note">ハッチは閉じたポリライン／矩形／円を選択して適用。ハッチ自体も選択・削除・移動できます。</p>
              <h3>矢印（15種）— 寸法・引出で共通</h3>
              <select id="styleArrow" size={6} aria-label="矢印一覧"></select>
              <div className="row">
                <label className="note">矢印サイズ mm<input type="number" id="arrowSize" defaultValue="320" min="60" step="20" /></label>
              </div>
            </div>

            <div className="tabpage" data-page="dim">
              <h3>寸法タイプ</h3>
              <select id="dimType" size={8} aria-label="寸法タイプ"></select>
              <h3>表示スタイル</h3>
              <select id="dimStyle" size={7} aria-label="寸法スタイル"></select>
              <div className="grid2">
                <label className="note">等間隔の数<input type="number" id="dimCount" defaultValue="5" min="2" max="99" /></label>
                <label className="note">接頭辞<input type="text" id="dimPrefix" placeholder="約 / φ / □ など" /></label>
              </div>
              <button id="btnDimStart">この設定で寸法を入れる</button>
              <p className="note"><b>連想寸法</b>：寸法の端点を図形の端点・中心等にスナップして付けると、図形を動かしたときに寸法が追従します。DXFでは寸法はLINE＋TEXT＋SOLIDへ分解して見た目を保ちます（再読込時は寸法として戻りません）。</p>
            </div>

            <div className="tabpage" data-page="block">
              <h3 id="blockHead">ブロック（基本＋現場＋スタンプ）</h3>
              <select id="blockColorMode" aria-label="ブロック色"><option value="both">白黒＋カラー両方</option><option value="color">カラーのみ</option><option value="bw">白黒のみ</option></select>
              <select id="blockCat" aria-label="ブロック分類"><option value="">全分類</option><option value="__basic">基本＋現場</option></select>
              <input type="text" id="blockSearch" placeholder="ブロック検索（例：クレーン、絵文字、顔、X1、AHU、101、写真）" />
              <p className="note" id="blockInfo">スタンプブロック読込中…</p>
              <div id="blockGrid"></div>
              <h3>配置時のサイズ</h3>
              <div className="grid2">
                <label className="note">倍率X<input type="number" id="blockScaleX" defaultValue="1" min="0.01" max="100" step="0.1" /></label>
                <label className="note">倍率Y<input type="number" id="blockScaleY" defaultValue="1" min="0.01" max="100" step="0.1" /></label>
                <label className="note">幅 mm<input type="number" id="blockW" defaultValue="1240" min="10" step="10" /></label>
                <label className="note">高さ mm<input type="number" id="blockH" defaultValue="1240" min="10" step="10" /></label>
                <label className="note">回転°<input type="number" id="blockRot" defaultValue="0" step="15" /></label>
                <label className="chk"><input type="checkbox" id="blockKeepAspect" defaultChecked />縦横比を固定</label>
              </div>
              <p className="note">倍率でも実寸（mm）でも指定できます。配置後も選択して橙グリップのドラッグや「選択」タブの数値で自由に拡縮できます。</p>
              <h3>オリジナルブロック</h3>
              <div className="row">
                <input type="text" id="customBlockName" placeholder="名前（選択図形から登録）" />
                <button id="btnCustomBlock" className="fix">登録</button>
              </div>
              <p className="note">図形を選択して名前を付け「登録」。一覧の先頭（★）に追加され、JSON・自動保存に含まれ、DXFではBLOCK定義として書き出します。</p>
            </div>

            <div className="tabpage" data-page="io">
              <h3>数量集計</h3>
              <div className="kv" id="qtyInfo">—</div>
              <div className="row">
                <button id="btnQty">集計し直す</button>
                <button id="btnCsv">数量CSV書出</button>
              </div>
              <h3>Nextcloud直接アクセス</h3>
              <p className="note">接続情報は画面設定で入力し、このブラウザに保存します（サーバ・.envには置きません）。</p>
              <div className="grid2">
                <label className="note">URL<input type="text" id="ncUrl" placeholder="https://cloud.thanksadd.xyz" /></label>
                <label className="note">保存フォルダ<input type="text" id="ncDir" defaultValue="CAD" /></label>
                <label className="note">ユーザー名<input type="text" id="ncUser" autoComplete="username" /></label>
                <label className="note">アプリパスワード<input type="password" id="ncPass" autoComplete="current-password" /></label>
              </div>
              <div className="row">
                <button id="btnNcTest">接続テスト</button>
                <button id="btnNcSave2">保存</button>
                <button id="btnNcList2">一覧・読込</button>
              </div>
              <div id="ncFiles" style={{ display: "flex", flexDirection: "column", gap: 6 }}></div>
              <h3>自動バックアップ</h3>
              <div className="grid2">
                <label className="note">保存先
                  <select id="bkWhere" defaultValue="local">
                    <option value="none">しない</option>
                    <option value="local">ローカル（ブラウザ）</option>
                    <option value="nextcloud">Nextcloud</option>
                    <option value="both">両方</option>
                  </select></label>
                <label className="note">間隔（分）<input type="number" id="bkMin" defaultValue="5" min="1" max="120" /></label>
                <label className="note">保持世代<input type="number" id="bkKeep" defaultValue="10" min="1" max="50" /></label>
                <button id="btnBkNow">今すぐバックアップ</button>
              </div>
              <div id="bkList" style={{ display: "flex", flexDirection: "column", gap: 6 }}></div>
              <h3>保存・受け渡し</h3>
              <p className="note">・<b>自動保存</b>：編集のたびにこのブラウザへ保存し、再訪時に復旧します（試作段階）。<br />
              ・<b>JSON</b>：図面全体（レイヤー・寸法・オリジナルブロック含む）の保存／読込。<br />
              ・<b>DXF</b>：mm単位宣言（INSUNITS=4）・レイヤー・線種付きで書き出し。読込はLINE／LWPOLYLINE／CIRCLE／ARC／TEXT／POINTに対応。<br />
              ・<b>Nextcloud直接保存</b>：上の接続設定（ブラウザ保存）で保存・読込できます。自動バックアップ先にも選べます。<br />
              ・<b>SVG</b>：mm・ベクターで書出。読込はline／polyline／polygon／rect／circle／ellipse／path（曲線は折れ線化）／textに対応（transform反映）。<br />
              ・<b>CSV</b>：数量CSVと図形CSV（再読込可）を書出。読込は図形CSV形式のほか x,y,label／x1,y1,x2,y2／x,y,r の簡易形に対応。<br />
              ・<b>PNG／JPG</b>：画面書出（JPGは白地）。PDF・画像（PNG／JPG等）は下絵として読込（PDFは1ページ目）。<br />
              ・<b>ドラッグ＆ドロップ</b>：JSON／DXF／SVG／CSV／PDF／画像をキャンバスへ落とすと形式別に読み込みます。</p>
              <h3>未実装（組み込み段階）</h3>
              <p className="note">フィレット／面取り、トリムの高度化、PDFベクター取り込み・ページ編集、変更履歴（雲マーク＋改訂番号の対応付け）。スタンプブロックは共通マスター3,742点＋合体パック167点＝白黒3,909点＋分類別カラー3,909点を圧縮埋め込み済み。絵文字はUnicode全カテゴリ（顔・人・動物・食べ物・乗り物・道具・記号・旗等）を圧縮埋め込みし、番号系（通り芯・丸数字・部屋・階・設備・検査/写真・レベル等）は生成して大量追加済み。ブロック配置時は絵柄だけ表示し、後ろに三角・丸・四角のプレースホルダは描きません。描画エンジン（連続線・スナップ・座標変換）は分離して自己テストで守る構成です。</p>
              <h3>操作メモ</h3>
              <p className="note">左→右ドラッグ＝<b>窓選択</b>（完全内包・青）、右→左＝<b>交差選択</b>（触れた図形・緑）。選択図形の□グリップをドラッグで頂点編集。スタンプ／ブロックは橙グリップ8方向で拡縮（Shiftで縦横比固定の入/切）。ホイール／ピンチで画面拡大縮小、Space＋ドラッグ・中ボタン・「画面移動」でパン。右クリック／Escで確定・取消、Enterで連続線を確定、Cで閉じる。</p>
            </div>

            <div className="tabpage" data-page="test">
              <h3>描画エンジン自己テスト</h3>
              <div className="row"><button id="btnRetest">テスト再実行</button></div>
              <div id="testList" style={{ display: "flex", flexDirection: "column", gap: 6 }}></div>
              <p className="note">連続線・スナップ優先順位・座標変換・延長／分割／ストレッチ・連想寸法・種類数・DXF単位宣言を、UIから分離した純粋関数エンジンに対して検証します。過去に破綻した「底」をここで固定します。</p>
            </div>
          </aside>
        </div>

        <footer id="bottom">
          <div id="cmdWrap"><span>コマンド:</span><input type="text" id="cmd" placeholder="L 線 / PL 連続線 / C 円 / REC 矩形 / DIM 寸法 / E 削除 / 座標 1000,2000 / 相対 @500,0 / 長さ 1820" /></div>
          <div id="status">
            <span>X <b id="stX">0</b> Y <b id="stY">0</b> mm</span>
            <span>スナップ <b id="stSnap">—</b></span>
            <span>倍率 <b id="stZoom">—</b></span>
            <span>図形 <b id="stCount">0</b></span>
            <span>選択 <b id="stSel">0</b></span>
          </div>
        </footer>
      </div>
      <div id="toast" role="status"></div>
    </>
  );
}
