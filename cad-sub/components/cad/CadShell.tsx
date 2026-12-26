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
              <button id="btnPdfOut">PDF出力（現在のレイアウト）</button>
              <button id="btnPdfAllOut">PDF出力（全レイアウト）</button>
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
        <div id="spacebar" aria-label="モデル・レイアウト切替"></div>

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
              <h3>モデル／レイアウト</h3>
              <div className="kv" id="layoutSummaryLayer">レイアウト読込中…</div>
              <button id="btnOpenLayoutTab">レイアウト設定を開く</button>
              <p className="note">作図は<b>モデル図</b>、用紙・図面枠・表題欄・ビューポート・印刷スタイルは<b>レイアウト図</b>で管理します。下部のタブで切り替えます。PDFはレイアウト基準です。</p>
            </div>


            <div className="tabpage" data-page="layout">
              <h3>レイアウト（複数可）</h3>
              <select id="layoutSelect" aria-label="レイアウト選択"></select>
              <div className="row">
                <input type="text" id="layoutName" aria-label="レイアウト名" />
                <button id="btnLayoutAdd" className="fix">追加</button>
              </div>
              <div className="grid2">
                <button id="btnLayoutDup">複製</button>
                <button id="btnLayoutDel">削除</button>
                <button id="btnGoModel">モデル図へ</button>
                <button id="btnGoLayout">このレイアウト表示</button>
              </div>
              <h3>用紙・図面枠・表題欄</h3>
              <div className="grid2">
                <label className="note">用紙
                  <select id="frameSize">
                    <option value="A4">A4</option><option value="A3">A3</option><option value="A2">A2</option>
                    <option value="A1">A1</option><option value="A0">A0</option>
                  </select></label>
                <label className="note">向き
                  <select id="layoutOrientation">
                    <option value="landscape">横</option><option value="portrait">縦</option>
                  </select></label>
                <label className="note">余白 mm<input type="number" id="layoutMargin" min="0" max="50" step="1" /></label>
                <label className="chk"><input type="checkbox" id="frameOn" />図面枠・表題欄</label>
              </div>
              <label className="note">現場名<input type="text" id="titleSite" /></label>
              <label className="note">図面名<input type="text" id="titleName" /></label>
              <div className="grid2">
                <label className="note">図面番号<input type="text" id="titleNo" /></label>
                <label className="note">日付<input type="text" id="titleDate" placeholder="空欄=出力日" /></label>
              </div>
              <h3>印刷スタイル（色→線幅・白黒）</h3>
              <div className="grid2">
                <label className="note">方式
                  <select id="printStyleMode">
                    <option value="color">カラー（明色は黒へ）</option>
                    <option value="mono">白黒（全て黒）</option>
                    <option value="gray">グレースケール</option>
                  </select></label>
                <label className="note">線幅倍率<input type="number" id="printLwScale" min="0.25" max="4" step="0.25" /></label>
              </div>
              <div id="printColorRules"></div>
              <p className="note">色ルールは図形色ごとに印刷色と線幅を指定します。線幅を「既定」にすると図形／レイヤーの線幅×倍率です。白黒・グレーではスタンプ画像も白黒／グレー化します。</p>
              <h3>ビューポート</h3>
              <select id="viewportSelect" aria-label="ビューポート選択"></select>
              <div className="grid2">
                <button id="btnViewportAdd">全体VP追加</button>
                <button id="btnViewportDetail">詳細VP追加</button>
                <button id="btnViewportDup">VP複製</button>
                <button id="btnViewportDel">VP削除</button>
              </div>
              <label className="note">VP名<input type="text" id="vpName" /></label>
              <div className="grid2">
                <label className="note">左下 X（用紙mm）<input type="number" id="vpX" step="1" /></label>
                <label className="note">左下 Y（用紙mm）<input type="number" id="vpY" step="1" /></label>
                <label className="note">幅（用紙mm）<input type="number" id="vpW" min="10" step="1" /></label>
                <label className="note">高さ（用紙mm）<input type="number" id="vpH" min="10" step="1" /></label>
                <label className="note">モデル中心 X mm<input type="number" id="vpModelCx" step="100" /></label>
                <label className="note">モデル中心 Y mm<input type="number" id="vpModelCy" step="100" /></label>
                <label className="note">縮尺 1:
                  <select id="frameScale">
                    <option value="10">1:10</option><option value="20">1:20</option><option value="30">1:30</option>
                    <option value="50">1:50</option><option value="75">1:75</option><option value="100">1:100</option>
                    <option value="150">1:150</option><option value="200">1:200</option><option value="300">1:300</option>
                    <option value="500">1:500</option><option value="1000">1:1000</option>
                  </select></label>
                <label className="chk"><input type="checkbox" id="vpLocked" />VP位置・大きさ固定</label>
              </div>
              <div className="grid2">
                <button id="btnViewportFitModel">モデル全体を合わせる</button>
                <button id="btnViewportCenter">用紙中央へ</button>
              </div>
              <h3>このVPのレイヤー表示状態</h3>
              <div id="vpLayerList" style={{ display: "flex", flexDirection: "column", gap: 6 }}></div>
              <p className="note">レイアウト図ではVPをクリックで選択、ドラッグで移動、右下グリップで拡縮できます（固定時は不可）。モデル図形の作図・編集はモデル図で行います。</p>
              <h3>PDF出力（レイアウト基準）</h3>
              <div className="grid2">
                <button id="btnPdfLayout">現在のレイアウト</button>
                <button id="btnPdfAllLayout">全レイアウト（複数ページ）</button>
              </div>
              <p className="note">用紙実寸・300dpi・白地。100%印刷でVP縮尺どおりです。</p>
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

            <div className="tabpage" data-page="advanced">
              <h3>配列（矩形・円形・パス）</h3>
              <p className="note">先に図形を選択。パス配列はパス図形を選んでから対象を選択してください。</p>
              <div className="grid2">
                <label className="note">方式<select id="advArrayMode">
                  <option value="rect">矩形配列</option><option value="polar">円形配列</option>
                  <option value="path">パス配列</option></select></label>
                <label className="note">個数<input type="number" id="advArrayCount" defaultValue="6" min="2" max="200" /></label>
                <label className="note">列数（矩形）<input type="number" id="advArrayCols" defaultValue="3" min="1" max="50" /></label>
                <label className="note">間隔X mm<input type="number" id="advArrayDx" defaultValue="2000" step="100" /></label>
                <label className="note">間隔Y mm<input type="number" id="advArrayDy" defaultValue="2000" step="100" /></label>
                <label className="note">全角度°（円形）<input type="number" id="advArrayAngle" defaultValue="360" step="15" /></label>
                <label className="note">中心X mm<input type="number" id="advArrayCx" defaultValue="0" step="100" /></label>
                <label className="note">中心Y mm<input type="number" id="advArrayCy" defaultValue="0" step="100" /></label>
              </div>
              <label className="note"><input type="checkbox" id="advArrayUseSelCenter" defaultChecked /> 円形の中心は選択範囲の中心</label>
              <label className="note"><input type="checkbox" id="advArrayRotate" defaultChecked /> 円形・パスで向きを回転</label>
              <label className="note">パス図形<select id="advArrayPath"></select></label>
              <div className="row"><button id="advArrayRun">配列を実行</button></div>

              <h3>中心マーク・中心線</h3>
              <div className="grid2">
                <label className="note">マーク大きさ mm<input type="number" id="advCenterSize" defaultValue="900" min="50" step="50" /></label>
                <label className="note">中心線の伸ばし mm<input type="number" id="advCenterExt" defaultValue="600" min="0" step="50" /></label>
              </div>
              <div className="row">
                <button data-adv-tool="centerMark">中心マーク CM</button>
                <button data-adv-tool="centerLine">中心線 CL</button>
              </div>

              <h3>表・Excel読み込み・データリンク</h3>
              <p className="note">.xlsx / .csv / .tsv を表として配置できます。読み込んだ表はデータリンクとして記録され、同じファイルや貼り付けで更新できます（Excel本体の自動監視はブラウザ制限のため手動更新）。</p>
              <div className="grid2">
                <label className="note">リンク名<input id="advLinkName" placeholder="数量表" /></label>
                <label className="note">シート名（空欄=先頭）<input id="advSheetName" placeholder="Sheet1" /></label>
                <label className="note">列幅 mm<input type="number" id="advTableColW" defaultValue="2400" min="300" step="100" /></label>
                <label className="note">行高 mm<input type="number" id="advTableRowH" defaultValue="700" min="200" step="50" /></label>
              </div>
              <label className="note"><input type="checkbox" id="advTableHeader" defaultChecked /> 1行目を見出しにする</label>
              <label className="note"><input type="checkbox" id="advTableTotals" /> 合計行を表示（数値列を合計）</label>
              <div className="row">
                <button id="advTablePresetFinish">仕上表プリセットを配置</button>
                <button id="advTablePresetMaterial">材料数量集計表プリセットを配置（合計行付き）</button>
              </div>
              <div className="row">
                <select id="advTablePresetSelect" defaultValue="estimate">
                  <option value="estimate">見積・金額表（数量×単価）</option>
                  <option value="inspection">検査・確認表</option>
                  <option value="equipment">機器・資材一覧</option>
                  <option value="ky">KY・危険予知表</option>
                  <option value="progress">工程・進捗表</option>
                </select>
                <button id="advTablePresetPlace">選択プリセットを配置</button>
              </div>
              <p className="note">セルに数式を入れられます。例：<b>=C2*D2</b>、<b>=SUM(C2:C9)</b>、<b>=SUM(COL)</b>、<b>=AVERAGE(B2:B9)</b>、<b>=IF(C2&gt;0,&quot;済&quot;,&quot;未&quot;)</b>。表示・印刷・CSV・DXF/SVGは計算結果、保存JSONは数式を保持します。</p>
              <div className="grid2">
                <label className="note">選択セル<input id="advTableCellRef" defaultValue="A1" readOnly /></label>
                <label className="note">小数桁<select id="advTableDecimals" defaultValue="">
                  <option value="">自動</option><option value="0">0桁</option>
                  <option value="1">1桁</option><option value="2">2桁</option>
                  <option value="3">3桁</option><option value="4">4桁</option></select></label>
              </div>
              <label className="note">数式バー（選択セルの入力値）
                <input id="advTableFormula" placeholder="例：=SUM(C2:C9)" /></label>
              <div id="advTableGrid" className="tableGrid" aria-label="表セル編集"></div>
              <div className="row tableOps">
                <button data-table-op="rowAbove">↑行挿入</button>
                <button data-table-op="rowBelow">↓行挿入</button>
                <button data-table-op="rowDelete">行削除</button>
                <button data-table-op="rowDuplicate">行複製</button>
              </div>
              <div className="row tableOps">
                <button data-table-op="colLeft">←列挿入</button>
                <button data-table-op="colRight">列挿入→</button>
                <button data-table-op="colDelete">列削除</button>
                <button data-table-op="colDuplicate">列複製</button>
              </div>
              <div className="row tableOps">
                <button data-table-op="clearCell">セル消去</button>
                <button data-table-op="clearRow">行を空に</button>
                <button data-table-op="clearCol">列を空に</button>
                <button data-table-op="transpose">行列入替</button>
              </div>
              <div className="grid2">
                <label className="note">選択列の配置<select id="advTableAlign" defaultValue="">
                  <option value="">自動（数値=右）</option><option value="left">左</option>
                  <option value="center">中央</option><option value="right">右</option></select></label>
                <label className="note">選択列幅 mm<input type="number" id="advTableColWidthSel" defaultValue="2400" min="300" step="100" /></label>
              </div>
              <div className="row">
                <button id="advTableAutoFit">列幅を内容に合わせる</button>
                <button id="advTableSortAsc">選択列で昇順</button>
                <button id="advTableSortDesc">選択列で降順</button>
              </div>
              <label className="note">一括入力（タブ／カンマ区切り、Excelから貼り付け可。グリッドへも直接貼り付け可）
                <textarea id="advTableCells" rows={5} defaultValue={"項目\t数量\nカラーコーン\t2\nクレーン\t1"} /></label>
              <div className="row">
                <button id="advTableFromText">一括入力をグリッドへ反映</button>
                <button id="advTableCopyTsv">表をTSVコピー（Excel貼付用）</button>
              </div>
              <div className="row">
                <button data-adv-tool="tableTool">表を配置 TB</button>
                <button id="advTableApply">選択中の表へ反映</button>
                <button id="advTableCsv">選択中の表をCSV書出</button>
              </div>
              <div className="row">
                <button id="advExcelOpen">Excel/CSVを読み込んで配置</button>
                <button id="advLinkUpdateFile">選択リンクをファイルで更新</button>
                <button id="advLinkUpdatePaste">選択リンクを貼り付けで更新</button>
              </div>
              <input type="file" id="advExcelFile" accept=".xlsx,.csv,.tsv,.txt" hidden />
              <div id="advLinkList" className="kv">データリンクなし</div>

              <h3>付箋（wolf-memo）</h3>
              <p className="note">形状10種・色9系統。配置は中心クリック（コマンド STICKY）。選択中の付箋があるときは、下の変更がその付箋へ反映されます。</p>
              <div className="grid2">
                <label className="note">形状<select id="advStickyShape" defaultValue="rounded">
                  <option value="rect">四角</option><option value="rounded">角丸</option>
                  <option value="arch">アーチ</option><option value="arrow">矢印</option>
                  <option value="bubble">吹き出し</option><option value="circle">丸</option>
                  <option value="ribbon">リボン</option><option value="hexagon">六角</option>
                  <option value="dogear">折れ角</option><option value="wave">波</option></select></label>
                <label className="note">色<select id="advStickyColor">
                  <option value="yellow">黄</option><option value="pink">ピンク</option>
                  <option value="green">緑</option><option value="blue">青</option>
                  <option value="purple">紫</option><option value="orange">橙</option>
                  <option value="craft">クラフト</option><option value="dark">ダーク</option>
                  <option value="white">白</option></select></label>
                <label className="note">幅 mm<input type="number" id="advStickyW" defaultValue="3600" min="200" step="100" /></label>
                <label className="note">高さ mm<input type="number" id="advStickyH" defaultValue="2400" min="200" step="100" /></label>
              </div>
              <label className="note">本文（改行可）
                <textarea id="advStickyText" rows={3} defaultValue={"メモ"} /></label>
              <label className="note"><input type="checkbox" id="advStickyWithDate" /> 日時付き表示</label>
              <div className="row">
                <button data-adv-tool="stickyTool">付箋を配置 STICKY</button>
                <button id="advStickyApply">選択中の付箋へ反映</button>
              </div>

              <h3>日時自動更新スタンプ（wolf-memo）</h3>
              <p className="note">上段・下段に {"{DATE}"} と書くと日時へ置換されます（コマンド DS）。自動更新ONは描画のたび現在日時、OFFは固定日時を表示します。選択中のスタンプがあるときは、下の変更が反映されます。</p>
              <div className="grid2">
                <label className="note">形状<select id="advDsShape" defaultValue="double_circle">
                  <option value="circle">丸</option><option value="double_circle">二重丸</option>
                  <option value="rect">角</option><option value="rounded_rect">角丸</option>
                  <option value="none">枠なし</option></select></label>
                <label className="note">日時形式<select id="advDsFormat">
                  <option value="YYYY/MM/DD">2026/12/26</option>
                  <option value="YYYY-MM-DD">2026-12-26</option>
                  <option value="YYYY.MM.DD">2026.12.26</option>
                  <option value="YYYY年MM月DD日">2026年12月26日</option>
                  <option value="R.MM.DD">R08.12.26（令和）</option>
                  <option value="YYYY/MM/DD HH:mm">2026/12/26 09:41</option>
                  <option value="MM/DD">12/26</option>
                  <option value="HH:mm">09:41</option></select></label>
                <label className="note">上段<input id="advDsLine1" defaultValue="確認" /></label>
                <label className="note">下段<input id="advDsLine2" defaultValue="{DATE}" /></label>
                <label className="note">固定日時（自動更新OFF時）<input type="date" id="advDsFixed" /></label>
                <label className="note">色<input type="color" id="advDsColor" defaultValue="#dc2626" /></label>
                <label className="note">幅 mm<input type="number" id="advDsW" defaultValue="2400" min="200" step="100" /></label>
                <label className="note">高さ mm<input type="number" id="advDsH" defaultValue="2400" min="200" step="100" /></label>
              </div>
              <label className="note"><input type="checkbox" id="advDsDynamic" defaultChecked /> 自動更新（現在日時で表示）</label>
              <label className="note"><input type="checkbox" id="advDsSeparator" defaultChecked /> 区切り線</label>
              <div className="row">
                <button data-adv-tool="dateStampTool">日時スタンプを配置 DS</button>
                <button id="advDsApply">選択中のスタンプへ反映</button>
                <button id="advDsRefresh">自動更新スタンプを一括更新</button>
              </div>
              <div id="advWolfInfo" className="kv">付箋 0件 / 日時スタンプ 0件</div>

              <h3>データ書き出し</h3>
              <div className="grid2">
                <label className="note">範囲<select id="advExtractScope">
                  <option value="all">全図形</option><option value="selection">選択図形</option>
                  <option value="visible">表示中レイヤー</option></select></label>
                <label className="note">集計<select id="advExtractGroup">
                  <option value="typeLayer">種類×レイヤー</option><option value="block">ブロック個数</option>
                  <option value="entity">図形1件ずつ</option></select></label>
              </div>
              <div className="row">
                <button id="advExtractCsv">CSV書き出し</button>
                <button id="advExtractJson">JSON書き出し</button>
                <button id="advExtractTable">表として配置</button>
              </div>
              <div id="advExtractInfo" className="kv">—</div>

              <h3>ダイナミックブロック（土台）</h3>
              <p className="note">選択図形から、幅・高さ・角度・反転・表示状態を後から変えられるブロック定義を作ります。表示状態は定義内図形の state と照合します。</p>
              <label className="note">定義名<input id="advDynName" placeholder="可変ゲート" /></label>
              <div className="row"><button id="advDynCreate">選択からダイナミック定義を作成</button></div>
              <div className="grid2">
                <label className="note">幅 mm<input type="number" id="advDynW" step="50" /></label>
                <label className="note">高さ mm<input type="number" id="advDynH" step="50" /></label>
                <label className="note">角度°<input type="number" id="advDynRot" step="15" /></label>
                <label className="note">表示状態<input id="advDynState" placeholder="標準" /></label>
              </div>
              <label className="note"><input type="checkbox" id="advDynFlipX" /> 左右反転</label>
              <label className="note"><input type="checkbox" id="advDynFlipY" /> 上下反転</label>
              <div className="row"><button id="advDynApply">選択ブロックへ反映</button></div>

              <h3>フィールド（自動更新文字）</h3>
              <label className="note">項目<select id="advFieldToken">
                <option value="{図面名}">図面名</option><option value="{現場名}">現場名</option>
                <option value="{表題}">表題</option><option value="{図面番号}">図面番号</option>
                <option value="{レイアウト名}">レイアウト名</option><option value="{用紙}">用紙</option>
                <option value="{縮尺}">縮尺</option><option value="{日付}">日付</option>
                <option value="{図形数}">図形数</option><option value="{幅}">モデル幅</option>
                <option value="{高さ}">モデル高さ</option>
              </select></label>
              <div className="row">
                <button id="advFieldInsert">文字入力へ挿入</button>
                <button id="advFieldApply">選択文字へ追加</button>
              </div>
              <div id="advFieldPreview" className="kv">—</div>

              <h3>パラメトリック拘束（土台）</h3>
              <p className="note">2図形を選択して追加。水平・垂直・一致・距離・平行・直交・等長に対応し、「拘束を解く」で反復調整します。</p>
              <div className="grid2">
                <label className="note">種類<select id="advConstraintType">
                  <option value="horizontal">水平</option><option value="vertical">垂直</option>
                  <option value="coincident">一致</option><option value="distance">距離</option>
                  <option value="parallel">平行</option><option value="perpendicular">直交</option>
                  <option value="equal">等長</option></select></label>
                <label className="note">距離 mm<input type="number" id="advConstraintDist" defaultValue="1000" step="50" /></label>
              </div>
              <label className="note"><input type="checkbox" id="advConstraintAuto" /> 編集後に自動で解く</label>
              <div className="row">
                <button id="advConstraintAdd">選択2図形へ追加</button>
                <button id="advConstraintSolve">拘束を解く</button>
              </div>
              <div id="advConstraintList" className="kv">拘束なし</div>

              <h3>パージ</h3>
              <p className="note">未使用のオリジナル／ダイナミックブロック定義、空レイヤー、切れた拘束・データリンクを整理します。</p>
              <div className="row"><button id="advPurge">パージを実行</button></div>
              <div id="advPurgeInfo" className="kv">—</div>

              <h3>名前付きビュー</h3>
              <label className="note">ビュー名<input id="advViewName" placeholder="全体平面" /></label>
              <div className="row"><button id="advViewSave">現在の表示を保存</button></div>
              <div id="advViewList" className="kv">ビューなし</div>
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
            <span><b id="stSpace">モデル図</b></span>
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
