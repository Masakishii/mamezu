/* ①定義データ＋②描画エンジン（純粋関数・自己テスト対象）。連続線・スナップ・座標変換はここに固定し、周辺機能から触らない。 */
"use strict";
/* ================================================================
   CAD・PDF編集ツール（豆図サブ試作）
   構成: ①定義データ ②描画エンジン(純粋関数・テスト対象)
         ③状態/描画 ④操作 ⑤パネル/入出力/自己テスト
   単位は全面 mm。座標は数学座標(Y上向き)、画面変換で反転。
   ================================================================ */

/* ---------- ① 定義データ ---------- */
var LINETYPES=[
 ["solid","実線",[]],["thick","太実線",[]],["thin","細実線",[]],
 ["dash","破線",[600,300]],["dashS","短破線",[250,180]],["dashL","長破線",[1200,400]],
 ["center","一点鎖線（中心線）",[1400,250,250,250]],["phantom","二点鎖線（想像線）",[1400,250,250,250,250,250]],
 ["hidden","隠れ線",[350,220]],["cut","切断線",[1600,300,500,300]],
 ["cloud","雲マーク線",null],["zigzag","ジグザグ線",null],["wave","波線",null],
 ["fence","フェンス線（×付き）",null],["nogo","立入禁止線",[500,200]],
 ["cure","養生範囲線",[900,250,250,250]],["elec","電気配線線",[700,200,180,200]],
 ["pipe","配管線",[1000,250,1000,250]],["dot","点線",[60,220]],["double","二重線",null]
];
var HATCHES=[
 ["diag45","斜線 45°"],["diag135","逆斜線 135°"],["cross","クロス（格子）"],["horiz","水平線"],["vert","垂直線"],
 ["dots","点々（砂・土）"],["gravel","砂利（小石）"],["concrete","コンクリート（三角＋点）"],["rc","鉄筋コンクリート断面"],
 ["steel","鉄骨断面（斜線密）"],["wood","木材（木目）"],["insul","断熱材（波線）"],["waterproof","防水層"],
 ["slope","盛土・切土（斜面記号）"],["danger","立入禁止・危険範囲（太斜線）"]
];
var ARROWS=[
 ["filled","閉じた塗り矢印"],["open","開いた矢印"],["tick","斜線（建築寸法）"],["dot","点（丸）"],["dotS","小丸"],
 ["right","直角矢印"],["fat","太矢印"],["slim","細長矢印"],["both","両方向矢印"],["half","片羽矢印"],
 ["wave","波矢印"],["block","ブロック矢印（太帯）"],["archTick","建築用ティック"],["cross","十字"],["none","なし"]
];
/* ブロック: [id, 名前, グリフ, 形状種別] 基本8 + 現場50 */
var BLOCKS=[
 ["north","方位","🧭","circle"],["scalebar","縮尺バー","▬","bar"],["titlepart","表題欄部品","▦","rect"],
 ["section","断面記号","◐","circle"],["detail","詳細記号","◎","circle"],["gridmark","通り芯記号","①","circle"],
 ["level","レベル記号","▽","tri"],["slopeSym","勾配記号","◣","tri"],
 ["crane","クレーン","🏗","crane"],["scaffold","足場","▩","rect"],["fenceB","仮囲い","▤","bar"],
 ["cone","カラーコーン","▲","tri"],["barricade","バリケード","⛔","bar"],["cart","台車","🛒","vehicle"],
 ["tonbag","トンバッグ","⬢","rect"],["extinguisher","消火器","🧯","rect"],["firstaid","救急箱","✚","rect"],
 ["nogoSign","立入禁止標識","🚫","circle"],["worker","作業員","👷","person"],["vehicle","車両（トラック）","🚚","vehicle"],
 ["generator","発電機","⚡","rect"],["compressor","コンプレッサー","◉","circle"],["hose","ホース","〰","wave"],
 ["fitting","配管継手","✛","cross"],["valve","バルブ","⋈","bow"],["pump","ポンプ","◍","circle"],
 ["tank","タンク","⬭","circle"],["stairs","階段","⌐","stairs"],["door","扉","🚪","door"],
 ["window","窓","▭","rect"],["toilet","便器","🚽","rect"],["wash","洗面","◡","circle"],
 ["light","照明","💡","circle"],["outlet","コンセント","⊙","circle"],["switch","スイッチ","⊘","circle"],
 ["panel","分電盤","▥","rect"],["tree","樹木","🌳","circle"],["parking","駐車マス","Ｐ","rect"],
 ["bike","自転車置場","🚲","rect"],["garbage","ゴミ置場","🗑","rect"],["material","資材置場","▧","rect"],
 ["temptoilet","仮設トイレ","🚻","rect"],["rest","休憩所","☕","rect"],["office","事務所","🏢","rect"],
 ["warehouse","倉庫","🏭","rect"],["gate","ゲート","⛩","bar"],["sign","標識","🪧","rect"],
 ["gasbottle","ガスボンベ","🧴","rect"],["welder","溶接機","🔥","rect"],["hoist","ホイスト","🪝","circle"],
 ["ladder","はしご","🪜","bar"],["safetybelt","安全帯置場","🦺","rect"],["eyewash","洗眼器","👁","circle"],
 ["firebucket","消火バケツ","🪣","tri"],["sandbag","土のう","▱","rect"],["pallet","パレット","▦","rect"],
 ["forklift","フォークリフト","🚜","vehicle"],["excavator","重機（バックホウ）","🚧","vehicle"],["dump","ダンプ","🛻","vehicle"]
];
var DIM_TYPES=[
 ["horiz","水平寸法"],["vert","垂直寸法"],["parallel","平行寸法（実長）"],["series","直列寸法（連続）"],
 ["baseline","並列寸法（基準線から）"],["cumulative","累進寸法（基準点から）"],["radius","半径寸法"],
 ["diameter","直径寸法"],["angle","角度寸法"],["arclen","弧長寸法"],["coord","座標寸法（X・Y）"],
 ["leaderDim","引出寸法"],["slope","勾配寸法（1:／％／角度）"],["level","レベル寸法（GL±）"],
 ["equal","等間隔寸法（@ピッチ×数）"],["band","範囲帯寸法"],["gridDim","通り芯寸法"]
];
var DIM_STYLES=[
 ["std","標準"],["demolish","色分け：解体（赤）"],["newbuild","色分け：新設（青）"],["existing","色分け：既存（グレー）"],
 ["dangerDist","色分け：危険距離（橙）"],["siteBig","現場大表示"],["tickStyle","建築式ティック"],["outside","両端外向き・引出配置"],
 ["dual","二重表示（mm＋m）"],["bracket","参照寸法（括弧）"],["boxed","検査寸法（枠囲み）"],
 ["cloudDim","雲マーク連動"],["hand","手書き風"]
];
var STAMP_TEXTS=["立入禁止","要確認","解体範囲","既存","新設","危険","養生範囲","吊り荷下立入禁止"];
function ltDef(id){for(var i=0;i<LINETYPES.length;i++)if(LINETYPES[i][0]===id)return LINETYPES[i];return LINETYPES[0];}
function blockDef(id){for(var i=0;i<BLOCKS.length;i++)if(BLOCKS[i][0]===id)return BLOCKS[i];return null;}
var STAMP_BLOCKS=[],COLOR_BLOCKS=[],STAMP_BY_ID={},COLOR_BY_ID={},stampImgCache={};
/* ---- 絵文字・番号系ブロック（圧倒的な数: 絵文字はUnicode全カテゴリ、番号は生成） ---- */
var EXTRA_BLOCKS=[],EXTRA_BY_ID={},EMOJI_BLOCKS=[],NUMBER_BLOCKS=[],CAT_BLOCKS=[];
function escSvgText(s){return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");}
function emojiSvg(g){
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">'+
    '<text x="50" y="53" font-size="84" text-anchor="middle" dominant-baseline="central" '+
    'font-family="\'Noto Color Emoji\',\'Apple Color Emoji\',\'Segoe UI Emoji\',sans-serif">'+
    escSvgText(g)+'</text></svg>';
}
function numberSvg(label,shape,color,fill){
  var len=Array.from(label).length;
  var W=(shape==="circle"||shape==="tri"||shape==="diamond"||shape==="star")&&len<=3?100:
        Math.max(100,Math.min(380,40+len*44));
  var H=100,fs=len<=1?58:len===2?50:len===3?42:len===4?36:len===5?31:len===6?27:23;
  if(W>100)fs=Math.min(fs,Math.floor((W-24)/Math.max(1,len)*1.55));
  var shapeSvg="",textFill=fill? "#ffffff":color;
  if(shape==="circle")shapeSvg='<ellipse cx="'+(W/2)+'" cy="50" rx="'+(W/2-5)+'" ry="45" fill="'+(fill||"none")+'" stroke="'+color+'" stroke-width="6"/>';
  else if(shape==="rect")shapeSvg='<rect x="5" y="12" width="'+(W-10)+'" height="76" rx="8" fill="'+(fill||"none")+'" stroke="'+color+'" stroke-width="6"/>';
  else if(shape==="round")shapeSvg='<rect x="5" y="14" width="'+(W-10)+'" height="72" rx="36" fill="'+(fill||"none")+'" stroke="'+color+'" stroke-width="6"/>';
  else if(shape==="tri")shapeSvg='<polygon points="'+(W/2)+',6 '+(W-6)+',94 6,94" fill="'+(fill||"none")+'" stroke="'+color+'" stroke-width="6" stroke-linejoin="round"/>';
  else if(shape==="diamond")shapeSvg='<polygon points="'+(W/2)+',4 '+(W-4)+',50 '+(W/2)+',96 4,50" fill="'+(fill||"none")+'" stroke="'+color+'" stroke-width="6" stroke-linejoin="round"/>';
  else if(shape==="star")shapeSvg='<polygon points="50,3 61,37 97,37 68,58 79,93 50,71 21,93 32,58 3,37 39,37" fill="'+(fill||"#f59e0b")+'" stroke="'+color+'" stroke-width="4" stroke-linejoin="round"/>';
  else if(shape==="bubble")shapeSvg='<path d="M10 8 H'+(W-10)+' V72 H'+(W/2+12)+' L'+(W/2-8)+' 96 V72 H10 Z" fill="'+(fill||"none")+'" stroke="'+color+'" stroke-width="6" stroke-linejoin="round"/>';
  else if(shape==="flag")shapeSvg='<path d="M14 96 V6 M14 8 H'+(W-8)+' L'+(W-26)+' 28 L'+(W-8)+' 48 H14" fill="'+(fill||"none")+'" stroke="'+color+'" stroke-width="6" stroke-linejoin="round"/>';
  var ty=shape==="tri"?68:shape==="bubble"?44:shape==="flag"?32:52;
  if(shape==="star"){textFill="#111111";fs=Math.min(fs,40);}
  var svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+W+' '+H+'">'+shapeSvg+
    '<text x="'+(W/2)+'" y="'+ty+'" font-size="'+fs+'" font-weight="700" text-anchor="middle" '+
    'dominant-baseline="central" fill="'+textFill+'" font-family="\'Noto Sans JP\',sans-serif">'+
    escSvgText(label)+'</text></svg>';
  return{svg:svg,w:W,h:H};
}
function addExtraBlock(def){EXTRA_BLOCKS.push(def);EXTRA_BY_ID[def.id]=def;return def;}
function addNumberBlock(cat,label,shape,colorName,color,fill,namePrefix,kw){
  var made=numberSvg(label,shape,color,fill);
  var def={id:"num:"+shape+":"+colorName+":"+encodeURIComponent(cat+"|"+label),
    catName:cat,name:(namePrefix||"")+label,label:label,keywords:(kw||"")+" "+label+" 番号",
    w:made.w,h:made.h,svg:made.svg,hideName:true,number:true};
  NUMBER_BLOCKS.push(def);return addExtraBlock(def);
}
(function buildNumberBlocks(){
  var BLACK="#111111",RED="#dc2626",BLUE="#2563eb",GREEN="#16a34a",ORANGE="#ea580c",PURPLE="#9333ea";
  function rng(a,b){var o=[];for(var i=a;i<=b;i++)o.push(i);return o;}
  function pad(n,w){return String(n).padStart(w,"0");}
  var AZ="ABCDEFGHIJKLMNOPQRSTUVWXYZ".split(""),az="abcdefghijklmnopqrstuvwxyz".split("");
  var KATA="アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン".split("");
  var HIRA="あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん".split("");
  /* 通り芯 */
  var C1="番号：通り芯";
  rng(1,60).forEach(function(n){addNumberBlock(C1,"X"+n,"circle","black",BLACK,null,"通り芯 ","通り芯 X軸 グリッド");});
  rng(1,60).forEach(function(n){addNumberBlock(C1,"Y"+n,"circle","black",BLACK,null,"通り芯 ","通り芯 Y軸 グリッド");});
  rng(1,30).forEach(function(n){addNumberBlock(C1,"X"+n+"'","circle","black",BLACK,null,"通り芯 ","通り芯 ダッシュ");});
  rng(1,30).forEach(function(n){addNumberBlock(C1,"Y"+n+"'","circle","black",BLACK,null,"通り芯 ","通り芯 ダッシュ");});
  AZ.forEach(function(c){addNumberBlock(C1,c,"circle","black",BLACK,null,"通り芯 ","通り芯 英字");});
  AZ.forEach(function(c){addNumberBlock(C1,"A"+c,"circle","black",BLACK,null,"通り芯 ","通り芯 英字2文字");});
  az.forEach(function(c){addNumberBlock(C1,c,"circle","black",BLACK,null,"通り芯 ","通り芯 小文字");});
  rng(1,40).forEach(function(n){addNumberBlock(C1,"X"+n,"rect","black",BLACK,null,"通り芯（四角）","通り芯 四角");});
  rng(1,40).forEach(function(n){addNumberBlock(C1,"Y"+n,"rect","black",BLACK,null,"通り芯（四角）","通り芯 四角");});
  AZ.forEach(function(c){addNumberBlock(C1,c,"rect","black",BLACK,null,"通り芯（四角）","通り芯 四角 英字");});
  rng(1,30).forEach(function(n){addNumberBlock(C1,"X"+n,"tri","black",BLACK,null,"通り芯（三角）","通り芯 三角");});
  rng(1,30).forEach(function(n){addNumberBlock(C1,"Y"+n,"tri","black",BLACK,null,"通り芯（三角）","通り芯 三角");});
  rng(1,30).forEach(function(n){addNumberBlock(C1,"X"+n,"diamond","black",BLACK,null,"通り芯（菱形）","通り芯 菱形");});
  rng(1,30).forEach(function(n){addNumberBlock(C1,"Y"+n,"diamond","black",BLACK,null,"通り芯（菱形）","通り芯 菱形");});
  AZ.slice(0,20).forEach(function(c){addNumberBlock(C1,c,"diamond","black",BLACK,null,"通り芯（菱形）","通り芯 菱形 英字");});
  rng(1,30).forEach(function(n){addNumberBlock(C1,"X"+n,"circle","red",RED,null,"通り芯（赤）","通り芯 赤 解体");});
  rng(1,30).forEach(function(n){addNumberBlock(C1,"Y"+n,"circle","red",RED,null,"通り芯（赤）","通り芯 赤 解体");});
  rng(1,30).forEach(function(n){addNumberBlock(C1,"X"+n,"circle","blue",BLUE,null,"通り芯（青）","通り芯 青 新設");});
  rng(1,30).forEach(function(n){addNumberBlock(C1,"Y"+n,"circle","blue",BLUE,null,"通り芯（青）","通り芯 青 新設");});
  KATA.forEach(function(c){addNumberBlock(C1,c,"circle","black",BLACK,null,"丸カタカナ ","丸文字 カタカナ");});
  HIRA.forEach(function(c){addNumberBlock(C1,c,"circle","black",BLACK,null,"丸ひらがな ","丸文字 ひらがな");});
  "一二三四五六七八九十百千上中下左右前後東西南北新旧改撤存設".split("").forEach(function(c){
    addNumberBlock(C1,c,"circle","black",BLACK,null,"丸漢字 ","丸文字 漢字");});
  /* 丸数字・記号 */
  var C2="番号：丸数字・記号";
  rng(1,100).forEach(function(n){addNumberBlock(C2,String(n),"circle","black",BLACK,null,"丸数字 ","丸数字");});
  [["red",RED,"赤"],["blue",BLUE,"青"],["green",GREEN,"緑"],["orange",ORANGE,"橙"],["purple",PURPLE,"紫"]].forEach(function(cc){
    rng(1,50).forEach(function(n){addNumberBlock(C2,String(n),"circle",cc[0],cc[1],null,"丸数字（"+cc[2]+"）","丸数字 色");});});
  rng(1,50).forEach(function(n){addNumberBlock(C2,String(n),"circle","fillblack",BLACK,BLACK,"黒丸白抜き数字 ","丸数字 白抜き");});
  rng(1,50).forEach(function(n){addNumberBlock(C2,String(n),"circle","fillred",RED,RED,"赤丸白抜き数字 ","丸数字 白抜き 赤");});
  rng(1,50).forEach(function(n){addNumberBlock(C2,String(n),"circle","fillblue",BLUE,BLUE,"青丸白抜き数字 ","丸数字 白抜き 青");});
  AZ.forEach(function(c){addNumberBlock(C2,c,"circle","black",BLACK,null,"丸英字 ","丸文字 英字");});
  az.forEach(function(c){addNumberBlock(C2,c,"circle","black",BLACK,null,"丸英小文字 ","丸文字 英字 小文字");});
  rng(1,50).forEach(function(n){addNumberBlock(C2,String(n),"rect","black",BLACK,null,"四角数字 ","四角 数字");});
  rng(1,50).forEach(function(n){addNumberBlock(C2,String(n),"rect","red",RED,null,"四角数字（赤）","四角 数字 赤");});
  rng(1,50).forEach(function(n){addNumberBlock(C2,String(n),"rect","blue",BLUE,null,"四角数字（青）","四角 数字 青");});
  rng(1,30).forEach(function(n){addNumberBlock(C2,String(n),"tri","black",BLACK,null,"三角数字 ","三角 数字");});
  rng(1,30).forEach(function(n){addNumberBlock(C2,String(n),"diamond","black",BLACK,null,"菱形数字 ","菱形 数字");});
  rng(1,30).forEach(function(n){addNumberBlock(C2,String(n),"star","orange",ORANGE,null,"星数字 ","星 数字");});
  rng(1,30).forEach(function(n){addNumberBlock(C2,String(n),"bubble","black",BLACK,null,"吹き出し数字 ","吹き出し 数字");});
  rng(1,30).forEach(function(n){addNumberBlock(C2,String(n),"flag","red",RED,null,"旗数字 ","旗 数字");});
  var formats=["[%]","(%)","No.%","#%","※%","★%","●%","■%","▲%","◆%","◎%","○%","×%","→%","%番","%号","第%","%位","%点","%台","%箇所","%ヶ所","%本","%枚","%組"];
  formats.forEach(function(f){
    rng(1,50).forEach(function(n){
      addNumberBlock(C2,f.replace("%",n),"plain","black",BLACK,null,"記号番号 ","記号 番号 "+f);});});
  /* 部屋・階・区画 */
  var C3="番号：部屋・階・区画";
  rng(1,10).forEach(function(f){rng(1,30).forEach(function(r){
    addNumberBlock(C3,String(f*100+r),"rect","black",BLACK,null,"部屋 ","部屋番号 室");});});
  rng(1,5).forEach(function(f){rng(1,20).forEach(function(r){
    addNumberBlock(C3,String(f*100+r)+"号室","rect","black",BLACK,null,"部屋 ","部屋番号 号室");});});
  rng(1,5).forEach(function(f){rng(1,20).forEach(function(r){
    addNumberBlock(C3,"R-"+(f*100+r),"rect","black",BLACK,null,"部屋 ","部屋番号 R");});});
  "ABCDEFGHIJ".split("").forEach(function(c){rng(1,20).forEach(function(n){
    addNumberBlock(C3,c+"-"+n,"rect","black",BLACK,null,"エリア ","エリア 区画");});});
  rng(1,50).forEach(function(n){addNumberBlock(C3,"ゾーン"+n,"round","black",BLACK,null,"","ゾーン 区画");});
  rng(1,50).forEach(function(n){addNumberBlock(C3,"区画"+n,"round","black",BLACK,null,"","区画");});
  AZ.forEach(function(c){addNumberBlock(C3,"ブロック"+c,"round","black",BLACK,null,"","ブロック 区画");});
  rng(1,30).forEach(function(n){addNumberBlock(C3,n+"工区","round","black",BLACK,null,"","工区");});
  rng(1,30).forEach(function(n){addNumberBlock(C3,n+"工","round","black",BLACK,null,"","工区 工事");});
  var floors=["B5","B4","B3","B2","B1"].concat(rng(1,50).map(function(n){return n+"F";}))
    .concat(["RF","PH","MPH","M2F","M3F","屋上","地下1階","地下2階","1階","2階","3階","4階","5階"]);
  floors.forEach(function(f){addNumberBlock(C3,f,"rect","black",BLACK,null,"階 ","階 フロア");});
  floors.forEach(function(f){addNumberBlock(C3,f,"circle","black",BLACK,null,"階（丸）","階 フロア 丸");});
  /* 設備 */
  var C4="番号：設備";
  var equip=[["E","電気"],["M","機械"],["P","ポンプ"],["V","バルブ"],["D","ダンパー"],["W","給排水"],
    ["S","衛生"],["K","空調"],["EL","昇降機"],["AHU","空調機"],["FCU","ファンコイル"],["PU","ポンプユニット"],
    ["FAN","ファン"],["CP","制御盤"],["HP","ヒートポンプ"],["AC","エアコン"],["EV","エレベーター"],
    ["PS","配電盤"],["DS","分電盤"],["MB","メーターボックス"],["UB","ユニットバス"],["TK","タンク"],
    ["BL","ブロワー"],["CT","冷却塔"],["CH","チラー"],["GV","ゲートバルブ"],["CV","チェックバルブ"],
    ["SV","安全弁"],["FM","流量計"],["TM","温度計"]];
  equip.forEach(function(eq){rng(1,50).forEach(function(n){
    addNumberBlock(C4,eq[0]+"-"+n,"rect","black",BLACK,null,"設備 ","設備 "+eq[1]+" "+eq[0]);});});
  equip.slice(0,10).forEach(function(eq){rng(1,50).forEach(function(n){
    addNumberBlock(C4,eq[0]+"-"+pad(n,3),"round","blue",BLUE,null,"設備 ","設備 "+eq[1]+" ゼロ埋め");});});
  ["主幹盤","動力盤","電灯盤","制御盤","分電盤","端子盤","警報盤","受信盤","操作盤","監視盤"].forEach(function(nm){
    rng(1,20).forEach(function(n){addNumberBlock(C4,nm+"-"+n,"rect","black",BLACK,null,"盤 ","盤 電気 "+nm);});});
  /* 検査・写真・記録 */
  var C5="番号：検査・写真・記録";
  var rec=[["PH","写真"],["CHK","検査"],["KY","KY"],["BM","ベンチマーク"],["TP","仮BM"],["杭","杭"],
    ["点検","点検"],["是正","是正"],["指摘","指摘"],["確認","確認"],["立会","立会"],["測量","測量"]];
  rec.forEach(function(rc){rng(1,100).forEach(function(n){
    addNumberBlock(C5,rc[0]+"-"+pad(n,3),"rect","black",BLACK,null,"記録 ","記録 "+rc[1]);});});
  rng(1,100).forEach(function(n){addNumberBlock(C5,"写真No."+n,"round","black",BLACK,null,"","写真 番号");});
  rng(1,100).forEach(function(n){addNumberBlock(C5,"検査No."+n,"round","red",RED,null,"","検査 番号");});
  rng(1,50).forEach(function(n){addNumberBlock(C5,"改訂"+n,"bubble","red",RED,null,"","改訂 変更履歴");});
  rng(1,50).forEach(function(n){addNumberBlock(C5,"REV."+n,"bubble","red",RED,null,"","改訂 REV 変更履歴");});
  /* レベル・寸法記号 */
  var C6="番号：レベル・寸法記号";
  ["GL","FL","EL","SL","WL"].forEach(function(pf){
    for(var v=-1000;v<=1000;v+=100){
      var lab=pf+(v>0?"+"+v:v<0?String(v):"±0");
      addNumberBlock(C6,lab,"plain","black",BLACK,null,"レベル ","レベル 高さ "+pf);
    }});
  [10,13,16,19,22,25,32,40,50,65,80,100,125,150,200,250,300,350,400,450,500,600,700,800,900,1000].forEach(function(v){
    addNumberBlock(C6,"φ"+v,"plain","black",BLACK,null,"径 ","直径 配管 φ");
    addNumberBlock(C6,"φ"+v,"circle","black",BLACK,null,"径（丸）","直径 配管 φ 丸");
  });
  [50,100,150,200,250,300,400,500,600,800,1000,1500,2000,3000,5000,10000].forEach(function(v){
    addNumberBlock(C6,"R"+v,"plain","black",BLACK,null,"半径 ","半径 R");
    addNumberBlock(C6,"□"+v,"plain","black",BLACK,null,"角 ","角パイプ □");
  });
  [1,2,3,4,5,6,8,9,10,12,14,16,19,22,25,32].forEach(function(v){
    addNumberBlock(C6,"t="+v,"plain","black",BLACK,null,"厚さ ","板厚 t");});
  ["CH","H","L","W","D"].forEach(function(pf){
    [100,200,300,400,500,600,800,1000,1200,1500,1800,2000,2400,2500,2700,3000,3600,4000,5000,6000].forEach(function(v){
      addNumberBlock(C6,pf+"="+v,"plain","black",BLACK,null,"寸法記号 ","寸法 "+pf);});});
  [5,10,15,20,25,30,40,50,60,80,100].forEach(function(v){
    addNumberBlock(C6,"1/"+v,"plain","black",BLACK,null,"勾配 ","勾配 スロープ");});
  [1,2,3,5,8,10,12,15,20,25,30,40,50].forEach(function(v){
    addNumberBlock(C6,v+"%","plain","black",BLACK,null,"勾配 ","勾配 パーセント");});
  [5,10,15,22.5,30,45,60,75,90].forEach(function(v){
    addNumberBlock(C6,v+"°","plain","black",BLACK,null,"角度 ","角度 度");});
})();
function stampDef(id){
  if(!id)return null;
  if(EXTRA_BY_ID[id])return EXTRA_BY_ID[id];
  if(id.indexOf("cstamp:")===0)return COLOR_BY_ID[id.slice(7)]||null;
  if(id.indexOf("stamp:")===0)return STAMP_BY_ID[id.slice(6)]||null;
  return null;
}
/* カラー版: 分類別2色パレットで線画を着色（線=主色 / 塗り=副色 / 白塗り=淡色） */
var COLOR_PALETTES=[
 [/安全|ヒヤリ|OK|NG|危険|立入/,["#dc2626","#f97316"]],
 [/電気|ロックアウト/,["#d97706","#2563eb"]],
 [/給排水|水/,["#0284c7","#06b6d4"]],
 [/重機|クレーン|車両|乗物|玉掛け/,["#ea580c","#1d4ed8"]],
 [/作業員|人物|ポーズ/,["#2563eb","#f97316"]],
 [/躯体|土木/,["#78716c","#ea580c"]],
 [/道路標識/,["#dc2626","#2563eb"]],
 [/天気|季節|春|夏|秋|冬/,["#0284c7","#16a34a"]],
 [/食事/,["#ea580c","#dc2626"]],
 [/日常|私生活|暮らし|現場生活/,["#0d9488","#db2777"]],
 [/図面|図形|数字|評価|JIS|ピクト/,["#4f46e5","#0891b2"]],
 [/仮設|足場|養生|脚立/,["#b45309","#2563eb"]],
 [/空調/,["#0891b2","#2563eb"]],
 [/内装|建物|ビル|施設/,["#0f766e","#b45309"]],
 [/測量/,["#16a34a","#dc2626"]],
 [/工具/,["#ea580c","#475569"]],
 [/地図|案内/,["#16a34a","#2563eb"]],
 [/年末|年始/,["#dc2626","#d97706"]],
 [/猛暑|保護具|PPE|ICT|DX/,["#f97316","#0d9488"]],
 [/改修|解体|劣化|アスベスト/,["#dc2626","#475569"]],
 [/矢印|方向/,["#2563eb","#dc2626"]],
 [/平面図|トップビュー|配置図/,["#0f766e","#ea580c"]]
];
var COLOR_FALLBACK=[["#2563eb","#f97316"],["#16a34a","#d97706"],["#9333ea","#db2777"],["#0891b2","#dc2626"],["#b45309","#0f766e"],["#4f46e5","#16a34a"]];
function tint(hex,ratio){ /* 白へ寄せた淡色 */
  var n=parseInt(hex.slice(1),16),r=n>>16&255,g=n>>8&255,b=n&255;
  function m(v){return Math.round(v+(255-v)*ratio);}
  return "#"+[m(r),m(g),m(b)].map(function(v){return v.toString(16).padStart(2,"0");}).join("");
}
function colorizeStamp(it){
  var cat=it.catName||"",pal=null;
  for(var i=0;i<COLOR_PALETTES.length;i++)if(COLOR_PALETTES[i][0].test(cat)){pal=COLOR_PALETTES[i][1];break;}
  if(!pal){var h=0;for(var j=0;j<cat.length;j++)h=(h*31+cat.charCodeAt(j))>>>0;pal=COLOR_FALLBACK[h%COLOR_FALLBACK.length];}
  var svg=it.svg
    .replace(/fill="#111111"/gi,'fill="'+pal[1]+'"')
    .replace(/stroke="#111111"/gi,'stroke="'+pal[0]+'"')
    .replace(/#111111/gi,pal[0])
    .replace(/fill="#ffffff"/gi,'fill="'+tint(pal[0],0.82)+'"')
    .replace(/#ffffff/gi,tint(pal[0],0.82));
  return{id:"c_"+it.id,cat:it.cat,catName:it.catName,name:it.name+"（カラー）",
    keywords:(it.keywords||"")+" カラー color",w:it.w,h:it.h,svg:svg,color:true};
}
function blockName(id){
  var st=stampDef(id);if(st)return st.name;
  var d=blockDef(id);if(d)return d[1];
  var cu=(typeof doc!=="undefined"&&doc.customBlocks||[]).filter(function(b){return b.id===id;})[0];
  return cu?cu.name:id;
}
/* スタンプ／ブロック拡縮: scaleX/scaleY（旧 scale は両軸共通として互換） */
function clampBlockScale(v){v=+v;if(!isFinite(v)||v<=0)return 1;return Math.max(0.01,Math.min(100,v));}
function blockScaleXY(e){return{x:clampBlockScale(e.scaleX!==undefined?e.scaleX:(e.scale||1)),
  y:clampBlockScale(e.scaleY!==undefined?e.scaleY:(e.scale||1))};}
function setBlockScale(e,sx,sy){e.scaleX=clampBlockScale(sx);e.scaleY=clampBlockScale(sy);
  e.scale=Math.sqrt(e.scaleX*e.scaleY);return e;}
function blockBaseSizeForId(id){
  var st=stampDef(id);
  if(st)return{w:1400,h:1400*(st.h||56)/(st.w||56)};
  var cu=(typeof doc!=="undefined"&&doc.customBlocks||[]).filter(function(b){return b.id===id;})[0];
  if(cu&&cu.entities.length){
    var minx=1e18,miny=1e18,maxx=-1e18,maxy=-1e18;
    cu.entities.forEach(function(ce){(ce.pts||[]).forEach(function(q){
      minx=Math.min(minx,q.x);miny=Math.min(miny,q.y);maxx=Math.max(maxx,q.x);maxy=Math.max(maxy,q.y);});
      if(ce.r){minx=Math.min(minx,ce.pts[0].x-ce.r);maxx=Math.max(maxx,ce.pts[0].x+ce.r);
        miny=Math.min(miny,ce.pts[0].y-ce.r);maxy=Math.max(maxy,ce.pts[0].y+ce.r);}});
    if(maxx>minx&&maxy>miny)return{w:Math.max(100,maxx-minx),h:Math.max(100,maxy-miny)};
  }
  return{w:1240,h:1240};
}
function blockSizeMm(e){var b=blockBaseSizeForId(e.blockId),sc=blockScaleXY(e);
  return{w:b.w*sc.x,h:b.h*sc.y,baseW:b.w,baseH:b.h,scaleX:sc.x,scaleY:sc.y};}
function blockGripPoints(e){
  var sz=blockSizeMm(e),hw=sz.w/2,hh=sz.h/2,rot=(e.rot||0)*Math.PI/180;
  var ux=Math.cos(rot),uy=Math.sin(rot),vx=-Math.sin(rot),vy=Math.cos(rot),out=[];
  [[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]].forEach(function(g){
    out.push({sx:g[0],sy:g[1],point:{x:e.pts[0].x+ux*g[0]*hw+vx*g[1]*hh,
      y:e.pts[0].y+uy*g[0]*hw+vy*g[1]*hh}});
  });
  return out;
}
/* グリップ拡縮（対側固定・回転対応）。orig={center,hw,hh,baseW,baseH,rot} */
function resizeBlockByGrip(orig,grip,pointer,keepAspect){
  var rot=(orig.rot||0)*Math.PI/180;
  var ux=Math.cos(rot),uy=Math.sin(rot),vx=-Math.sin(rot),vy=Math.cos(rot);
  var anchor={x:orig.center.x-ux*grip.sx*orig.hw-vx*grip.sy*orig.hh,
              y:orig.center.y-uy*grip.sx*orig.hw-vy*grip.sy*orig.hh};
  var dx=(pointer.x-anchor.x)*ux+(pointer.y-anchor.y)*uy;
  var dy=(pointer.x-anchor.x)*vx+(pointer.y-anchor.y)*vy;
  var hw=orig.hw,hh=orig.hh;
  if(grip.sx!==0)hw=Math.max(10,Math.abs(dx)/2);
  if(grip.sy!==0)hh=Math.max(10,Math.abs(dy)/2);
  if(keepAspect){
    var f=Math.max(hw/orig.hw,hh/orig.hh);
    if(grip.sx===0)f=hh/orig.hh;else if(grip.sy===0)f=hw/orig.hw;
    hw=orig.hw*f;hh=orig.hh*f;
  }
  var center={x:anchor.x+ux*grip.sx*hw+vx*grip.sy*hh,
              y:anchor.y+uy*grip.sx*hw+vy*grip.sy*hh};
  return{center:center,w:hw*2,h:hh*2,
    scaleX:clampBlockScale(hw*2/orig.baseW),scaleY:clampBlockScale(hh*2/orig.baseH)};
}
function refreshBlockCats(){
  var sel=$("blockCat");if(!sel)return;
  var keep=sel.value,cats={};
  STAMP_BLOCKS.forEach(function(it){cats[it.catName]=(cats[it.catName]||0)+1;});
  EXTRA_BLOCKS.forEach(function(it){cats[it.catName]=(cats[it.catName]||0)+1;});
  sel.innerHTML='<option value="">全分類</option><option value="__basic">基本＋現場</option>';
  Object.keys(cats).sort().forEach(function(c){
    var o=document.createElement("option");o.value=c;
    o.textContent=c+"（"+cats[c].toLocaleString()+"）";sel.appendChild(o);
  });
  if(keep)sel.value=keep;
}
function updateBlockHead(){
  var el=$("blockHead");if(!el)return;
  el.textContent="ブロック（基本＋現場"+BLOCKS.length+"＋白黒"+STAMP_BLOCKS.length.toLocaleString()+
    "点＋カラー"+COLOR_BLOCKS.length.toLocaleString()+"点＋絵文字"+EMOJI_BLOCKS.length.toLocaleString()+
    "点＋番号"+NUMBER_BLOCKS.length.toLocaleString()+"点＋丸猫・面白"+CAT_BLOCKS.length.toLocaleString()+"種）";
}
function loadEmojiBlocks(){
  var el=document.getElementById("emojiBlockData");
  if(!el||!window.DecompressionStream)return Promise.resolve(0);
  var bin=atob(el.textContent.replace(/\s/g,"")),bytes=new Uint8Array(bin.length);
  for(var i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  var stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text().then(function(txt){
    var groups=JSON.parse(txt);
    Object.keys(groups).forEach(function(cat){
      groups[cat].forEach(function(row){
        var glyph=row[0],name=row[1],kw=row[2]||"";
        var id="emoji:"+Array.from(glyph).map(function(c){
          return c.codePointAt(0).toString(16);}).join("-");
        if(EXTRA_BY_ID[id])return;
        var def={id:id,catName:cat,name:glyph+" "+name,label:glyph,
          keywords:kw+" "+name+" 絵文字 emoji "+glyph,w:100,h:100,
          svg:emojiSvg(glyph),hideName:true,emoji:true};
        EMOJI_BLOCKS.push(def);addExtraBlock(def);
      });
    });
    refreshBlockCats();updateBlockHead();buildBlocks();runSelfTests();draw();
    return EMOJI_BLOCKS.length;
  }).catch(function(err){
    var bi=$("blockInfo");if(bi)bi.textContent="絵文字ブロック読込失敗："+err.message;
    return 0;
  });
}
/* 丸猫50点＋面白40点（オリジナルSVG）: 白黒＋カラーで180種を常時表示 */
function loadCatBlocks(){
  var el=document.getElementById("catBlockData");
  if(!el||!window.DecompressionStream)return Promise.resolve(0);
  var bin=atob(el.textContent.replace(/\s/g,"")),bytes=new Uint8Array(bin.length);
  for(var i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  var stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text().then(function(txt){
    JSON.parse(txt).forEach(function(d){
      if(EXTRA_BY_ID["cat:"+d.id])return;
      var bw={id:"cat:"+d.id,catName:d.catName||"丸猫スタンプ",name:d.name,
        keywords:d.keywords+" 白黒",w:100,h:100,svg:d.svg,catStamp:true};
      CAT_BLOCKS.push(bw);addExtraBlock(bw);
      var colorSvg=d.svg.replace(/fill="#ffffff"/gi,'fill="#ffdfae"')
        .replace(/stroke="#111111"/gi,'stroke="#8a5a2b"')
        .replace(/fill="#111111"/gi,'fill="#8a5a2b"')
        .replace(/#111111/gi,"#8a5a2b");
      var col={id:"catc:"+d.id,catName:(d.catName||"丸猫スタンプ")+"（カラー）",name:d.name+"（カラー）",
        keywords:d.keywords+" カラー color",w:100,h:100,svg:colorSvg,catStamp:true,color:true};
      CAT_BLOCKS.push(col);addExtraBlock(col);
    });
    refreshBlockCats();updateBlockHead();buildBlocks();runSelfTests();draw();
    return CAT_BLOCKS.length;
  }).catch(function(err){
    var bi=$("blockInfo");if(bi)bi.textContent="丸猫ブロック読込失敗："+err.message;
    return 0;
  });
}
function loadStampBlocks(){
  var el=document.getElementById("stampBlockData");
  if(!el||!window.DecompressionStream)return Promise.resolve(0);
  var bin=atob(el.textContent.replace(/\s/g,"")),bytes=new Uint8Array(bin.length);
  for(var i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  var stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text().then(function(txt){
    STAMP_BLOCKS=JSON.parse(txt);
    STAMP_BLOCKS.forEach(function(it){STAMP_BY_ID[it.id]=it;});
    COLOR_BLOCKS=STAMP_BLOCKS.map(colorizeStamp);
    COLOR_BLOCKS.forEach(function(it){COLOR_BY_ID[it.id.slice(2)]=it;});
    refreshBlockCats();updateBlockHead();
    buildBlocks();syncPlacementInputs();runSelfTests();draw();
    return STAMP_BLOCKS.length;
  }).catch(function(err){
    var bi=$("blockInfo");if(bi)bi.textContent="スタンプブロック読込失敗："+err.message;
    return 0;
  });
}
function dimTypeName(id){for(var i=0;i<DIM_TYPES.length;i++)if(DIM_TYPES[i][0]===id)return DIM_TYPES[i][1];return id;}

/* ---- wolf-memo 付箋・日時自動更新スタンプ（構成取り込み） ---- */
var STICKY_SHAPES=[
 ["rect","四角"],["rounded","角丸"],["arch","アーチ"],["arrow","矢印"],["bubble","吹き出し"],
 ["circle","丸"],["ribbon","リボン"],["hexagon","六角"],["dogear","折れ角"],["wave","波"]];
var STICKY_COLORS=[
 {id:"yellow",name:"黄",bg:"#fef08a",border:"#eab308",text:"#713f12",accent:"#facc15"},
 {id:"pink",name:"ピンク",bg:"#fbcfe8",border:"#ec4899",text:"#831843",accent:"#f472b6"},
 {id:"green",name:"緑",bg:"#bbf7d0",border:"#22c55e",text:"#14532d",accent:"#4ade80"},
 {id:"blue",name:"青",bg:"#bfdbfe",border:"#3b82f6",text:"#1e3a8a",accent:"#60a5fa"},
 {id:"purple",name:"紫",bg:"#e9d5ff",border:"#a855f7",text:"#581c87",accent:"#c084fc"},
 {id:"orange",name:"橙",bg:"#fed7aa",border:"#f97316",text:"#7c2d12",accent:"#fb923c"},
 {id:"craft",name:"クラフト",bg:"#e7c9a9",border:"#b45309",text:"#451a03",accent:"#d97706"},
 {id:"dark",name:"ダーク",bg:"#334155",border:"#0f172a",text:"#f8fafc",accent:"#38bdf8"},
 {id:"white",name:"白",bg:"#ffffff",border:"#94a3b8",text:"#1e293b",accent:"#cbd5e1"}];
function stickyPreset(id){
  for(var i=0;i<STICKY_COLORS.length;i++)if(STICKY_COLORS[i].id===id)return STICKY_COLORS[i];
  return STICKY_COLORS[0];
}
function stickyShapeName(id){
  for(var i=0;i<STICKY_SHAPES.length;i++)if(STICKY_SHAPES[i][0]===id)return STICKY_SHAPES[i][1];
  return id||"角丸";
}
var DATE_STAMP_SHAPES=[
 ["circle","丸"],["double_circle","二重丸"],["rect","角"],["rounded_rect","角丸"],["none","枠なし"]];
function dateStampShapeName(id){
  for(var i=0;i<DATE_STAMP_SHAPES.length;i++)if(DATE_STAMP_SHAPES[i][0]===id)return DATE_STAMP_SHAPES[i][1];
  return id||"二重丸";
}
var DATE_FORMATS=[
 ["YYYY/MM/DD","2026/12/26"],["YYYY-MM-DD","2026-12-26"],["YYYY.MM.DD","2026.12.26"],
 ["YYYY年MM月DD日","2026年12月26日"],["R.MM.DD","R08.12.26（令和）"],
 ["YYYY/MM/DD HH:mm","2026/12/26 09:41"],["MM/DD","12/26"],["HH:mm","09:41"]];
function wolfPad2(n){return String(n).padStart(2,"0");}
function formatWolfDate(date,format){
  var d=date instanceof Date?date:new Date(date);
  if(isNaN(d.getTime()))d=new Date();
  var y=d.getFullYear(),m=d.getMonth()+1,day=d.getDate();
  switch(format){
    case "YYYY-MM-DD":return y+"-"+wolfPad2(m)+"-"+wolfPad2(day);
    case "YYYY.MM.DD":return y+"."+wolfPad2(m)+"."+wolfPad2(day);
    case "YYYY年MM月DD日":return y+"年"+wolfPad2(m)+"月"+wolfPad2(day)+"日";
    case "R.MM.DD":return "R"+wolfPad2(Math.max(1,y-2018))+"."+wolfPad2(m)+"."+wolfPad2(day);
    case "YYYY/MM/DD HH:mm":return y+"/"+wolfPad2(m)+"/"+wolfPad2(day)+" "+
      wolfPad2(d.getHours())+":"+wolfPad2(d.getMinutes());
    case "MM/DD":return wolfPad2(m)+"/"+wolfPad2(day);
    case "HH:mm":return wolfPad2(d.getHours())+":"+wolfPad2(d.getMinutes());
    default:return y+"/"+wolfPad2(m)+"/"+wolfPad2(day);
  }
}
/* 日時スタンプの表示行: {DATE} を自動更新（現在）／固定日時の形式化文字列へ置換 */
function dateStampDate(e,now){
  if(e&&e.isDynamicDate===false){
    if(e.fixedDate){
      var d=new Date(e.fixedDate);
      if(!isNaN(d.getTime()))return d;
    }
    return null; /* 固定で未入力なら固定文字列をそのまま出す */
  }
  return now instanceof Date?now:new Date();
}
function dateStampLines(e,now){
  var d=dateStampDate(e,now);
  var dateText=d?formatWolfDate(d,e.dateFormat||"YYYY/MM/DD"):String(e.fixedDate||"");
  var raw=[e.line1,e.line2,e.line3];
  var lines=[];
  raw.forEach(function(line){
    if(line===null||line===undefined||String(line)==="")return;
    lines.push(String(line).split("{DATE}").join(dateText));
  });
  if(!lines.length)lines=[dateText];
  return lines;
}
function stickyDateText(e){
  if(!e||!e.withDateTime)return "";
  if(e.dateText)return String(e.dateText);
  if(e.createdAt)return formatWolfDate(new Date(e.createdAt),"YYYY/MM/DD HH:mm");
  return formatWolfDate(new Date(),"YYYY/MM/DD HH:mm");
}
function wolfSize(e,defW,defH){
  var w=+e.w,h=+e.h;
  return{w:isFinite(w)&&w>0?Math.max(200,Math.min(60000,w)):defW,
         h:isFinite(h)&&h>0?Math.max(200,Math.min(60000,h)):defH};
}

/* ---------- ② 描画エンジン（純粋関数） ---------- */
var Engine=(function(){
  function pt(x,y){return{x:x,y:y};}
  function dist(a,b){return Math.hypot(b.x-a.x,b.y-a.y);}
  function mid(a,b){return pt((a.x+b.x)/2,(a.y+b.y)/2);}
  function angleOf(a,b){return Math.atan2(b.y-a.y,b.x-a.x);}
  function clone(o){return JSON.parse(JSON.stringify(o));}
  /* 座標変換: view={cx,cy(中心ワールド),scale(px/mm)} */
  function worldToScreen(p,view,w,h){return pt((p.x-view.cx)*view.scale+w/2,(view.cy-p.y)*view.scale+h/2);}
  function screenToWorld(p,view,w,h){return pt((p.x-w/2)/view.scale+view.cx,view.cy-(p.y-h/2)/view.scale);}
  function segIntersect(p1,p2,p3,p4){
    var d=(p2.x-p1.x)*(p4.y-p3.y)-(p2.y-p1.y)*(p4.x-p3.x);
    if(Math.abs(d)<1e-9)return null;
    var t=((p3.x-p1.x)*(p4.y-p3.y)-(p3.y-p1.y)*(p4.x-p3.x))/d;
    var u=((p3.x-p1.x)*(p2.y-p1.y)-(p3.y-p1.y)*(p2.x-p1.x))/d;
    if(t<-1e-9||t>1+1e-9||u<-1e-9||u>1+1e-9)return null;
    return pt(p1.x+t*(p2.x-p1.x),p1.y+t*(p2.y-p1.y));
  }
  function lineIntersect(p1,p2,p3,p4){ /* 無限直線同士 */
    var d=(p2.x-p1.x)*(p4.y-p3.y)-(p2.y-p1.y)*(p4.x-p3.x);
    if(Math.abs(d)<1e-9)return null;
    var t=((p3.x-p1.x)*(p4.y-p3.y)-(p3.y-p1.y)*(p4.x-p3.x))/d;
    return pt(p1.x+t*(p2.x-p1.x),p1.y+t*(p2.y-p1.y));
  }
  function projOnSeg(p,a,b){
    var dx=b.x-a.x,dy=b.y-a.y,L2=dx*dx+dy*dy;
    if(L2<1e-12)return{point:pt(a.x,a.y),t:0,d:dist(p,a)};
    var t=((p.x-a.x)*dx+(p.y-a.y)*dy)/L2, tc=Math.max(0,Math.min(1,t));
    var q=pt(a.x+tc*dx,a.y+tc*dy);
    return{point:q,t:t,tc:tc,d:dist(p,q)};
  }
  function perpFoot(from,a,b){ /* from から直線abへの垂線の足（線分内のみ） */
    var r=projOnSeg(from,a,b);
    if(r.t<0||r.t>1)return null;
    return r.point;
  }
  function polyLength(pts,closed){
    var s=0;for(var i=1;i<pts.length;i++)s+=dist(pts[i-1],pts[i]);
    if(closed&&pts.length>2)s+=dist(pts[pts.length-1],pts[0]);
    return s;
  }
  function polygonArea(pts){
    var s=0;for(var i=0;i<pts.length;i++){var a=pts[i],b=pts[(i+1)%pts.length];s+=a.x*b.y-b.x*a.y;}
    return Math.abs(s/2);
  }
  function entitySegments(e){
    var segs=[],i;
    if(e.type==="line"||e.type==="leader"){for(i=1;i<e.pts.length;i++)segs.push([e.pts[i-1],e.pts[i]]);}
    else if(e.type==="poly"||e.type==="rect"||e.type==="hatch"||e.type==="cloud"){
      for(i=1;i<e.pts.length;i++)segs.push([e.pts[i-1],e.pts[i]]);
      if((e.closed||e.type==="rect"||e.type==="hatch"||e.type==="cloud")&&e.pts.length>2)segs.push([e.pts[e.pts.length-1],e.pts[0]]);
    }
    else if(e.type==="circle"||e.type==="arc"){
      var n=48,a0=e.type==="circle"?0:e.a0,a1=e.type==="circle"?Math.PI*2:e.a1;
      if(a1<a0)a1+=Math.PI*2;
      for(i=1;i<=n;i++){var t0=a0+(a1-a0)*(i-1)/n,t1=a0+(a1-a0)*i/n;
        segs.push([pt(e.pts[0].x+e.r*Math.cos(t0),e.pts[0].y+e.r*Math.sin(t0)),
                   pt(e.pts[0].x+e.r*Math.cos(t1),e.pts[0].y+e.r*Math.sin(t1))]);}
    }
    else if(e.type==="dim"&&e.pts.length>=2){segs.push([e.pts[0],e.pts[1]]);}
    else if(e.type==="centerMark"){var cs=e.size||900;
      segs.push([pt(e.pts[0].x-cs,e.pts[0].y),pt(e.pts[0].x+cs,e.pts[0].y)]);
      segs.push([pt(e.pts[0].x,e.pts[0].y-cs),pt(e.pts[0].x,e.pts[0].y+cs)]);}
    else if(e.type==="centerLine"&&e.pts.length>=2){segs.push([e.pts[0],e.pts[1]]);}
    else if(e.type==="table"){
      var rows=Array.isArray(e.rows)&&e.rows.length?e.rows:[["",""]];
      var cols=Math.max.apply(null,rows.map(function(r){return r.length;}));
      var tw=0;for(var ci=0;ci<cols;ci++)tw+=(e.colWidths&&e.colWidths[ci])||e.colW||2400;
      var th=(e.rowH||700)*(rows.length+(e.showTotals?1:0)),o=e.pts[0];
      segs.push([o,pt(o.x+tw,o.y)],[pt(o.x+tw,o.y),pt(o.x+tw,o.y-th)],
        [pt(o.x+tw,o.y-th),pt(o.x,o.y-th)],[pt(o.x,o.y-th),o]);
    }
    else if(e.type==="sticky"||e.type==="dateStamp"){
      var sz=wolfSize(e,e.type==="sticky"?3600:2400,e.type==="sticky"?2400:2400);
      var c=e.pts[0],hw=sz.w/2,hh=sz.h/2;
      if(e.type==="dateStamp"&&(e.shape==="circle"||e.shape==="double_circle")){
        var nn=48;
        for(i=1;i<=nn;i++){var t0=(i-1)/nn*Math.PI*2,t1=i/nn*Math.PI*2;
          segs.push([pt(c.x+hw*Math.cos(t0),c.y+hh*Math.sin(t0)),
                     pt(c.x+hw*Math.cos(t1),c.y+hh*Math.sin(t1))]);}
      }else{
        var corners=[pt(c.x-hw,c.y-hh),pt(c.x+hw,c.y-hh),pt(c.x+hw,c.y+hh),pt(c.x-hw,c.y+hh)];
        for(i=0;i<4;i++)segs.push([corners[i],corners[(i+1)%4]]);
      }
    }
    return segs;
  }
  function bbox(e){
    var xs=[],ys=[],i;
    if(e.type==="circle"||e.type==="arc"){var c=e.pts[0];return{minx:c.x-e.r,miny:c.y-e.r,maxx:c.x+e.r,maxy:c.y+e.r};}
    if(e.type==="centerMark"){var cs2=e.size||900;
      return{minx:e.pts[0].x-cs2,miny:e.pts[0].y-cs2,maxx:e.pts[0].x+cs2,maxy:e.pts[0].y+cs2};}
    if(e.type==="table"){
      var rows2=Array.isArray(e.rows)&&e.rows.length?e.rows:[["",""]];
      var cols2=Math.max.apply(null,rows2.map(function(r){return r.length;}));
      var tw2=0;for(var cj=0;cj<cols2;cj++)tw2+=(e.colWidths&&e.colWidths[cj])||e.colW||2400;
      return{minx:e.pts[0].x,miny:e.pts[0].y-(e.rowH||700)*(rows2.length+(e.showTotals?1:0)),
        maxx:e.pts[0].x+tw2,maxy:e.pts[0].y};
    }
    if(e.type==="sticky"||e.type==="dateStamp"){
      var wsz=wolfSize(e,e.type==="sticky"?3600:2400,e.type==="sticky"?2400:2400);
      return{minx:e.pts[0].x-wsz.w/2,miny:e.pts[0].y-wsz.h/2,
        maxx:e.pts[0].x+wsz.w/2,maxy:e.pts[0].y+wsz.h/2};
    }
    if(e.type==="block"){var sx=750*(e.scaleX||e.scale||1),sy=750*(e.scaleY||e.scale||1);
      return{minx:e.pts[0].x-sx,miny:e.pts[0].y-sy,maxx:e.pts[0].x+sx,maxy:e.pts[0].y+sy};}
    for(i=0;i<e.pts.length;i++){xs.push(e.pts[i].x);ys.push(e.pts[i].y);}
    if(e.type==="text"){xs.push(e.pts[0].x+(e.text||"").length*(e.size||300)*0.62);ys.push(e.pts[0].y+(e.size||300));}
    return{minx:Math.min.apply(null,xs),miny:Math.min.apply(null,ys),maxx:Math.max.apply(null,xs),maxy:Math.max.apply(null,ys)};
  }
  function pointInPoly(p,pts){
    var inside=false;
    for(var i=0,j=pts.length-1;i<pts.length;j=i++){
      var a=pts[i],b=pts[j];
      if(((a.y>p.y)!==(b.y>p.y))&&(p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x))inside=!inside;
    }
    return inside;
  }
  /* スナップ: 優先順位 端点>中心>交点>中点>四半円>垂線>接線>近接>グリッド */
  var SNAP_PRIORITY={endpoint:0,center:1,intersection:2,midpoint:3,quadrant:4,perpendicular:5,tangent:6,nearest:7,grid:8};
  function snapCandidates(entities,p,opts){
    opts=opts||{};var tol=opts.tol||300,enabled=opts.enabled||{},from=opts.from||null,out=[];
    function push(type,point,ref){if(enabled[type]===false)return;
      var d=dist(p,point);if(d<=tol)out.push({type:type,point:pt(point.x,point.y),d:d,pri:SNAP_PRIORITY[type],ref:ref||null});}
    var allSegs=[];
    entities.forEach(function(e){
      if(e._hidden||e._locked)return;
      var segs=entitySegments(e);
      segs.forEach(function(s,si){allSegs.push({s:s,id:e.id,si:si,n:segs.length});});
      if(e.type==="circle"||e.type==="arc"){
        push("center",e.pts[0],{id:e.id,idx:0});
        [0,Math.PI/2,Math.PI,Math.PI*1.5].forEach(function(a){
          push("quadrant",pt(e.pts[0].x+e.r*Math.cos(a),e.pts[0].y+e.r*Math.sin(a)),null);});
        if(e.type==="arc"){push("endpoint",pt(e.pts[0].x+e.r*Math.cos(e.a0),e.pts[0].y+e.r*Math.sin(e.a0)),null);
          push("endpoint",pt(e.pts[0].x+e.r*Math.cos(e.a1),e.pts[0].y+e.r*Math.sin(e.a1)),null);}
        if(from){ /* 接線: fromから円への接点 */
          var c=e.pts[0],dc=dist(from,c);
          if(dc>e.r+1){var base=Math.atan2(from.y-c.y,from.x-c.x),off=Math.acos(e.r/dc);
            [base+off,base-off].forEach(function(a){push("tangent",pt(c.x+e.r*Math.cos(a),c.y+e.r*Math.sin(a)),null);});}
        }
        var dc2=dist(p,e.pts[0]);
        if(Math.abs(dc2-e.r)<=tol&&dc2>1)push("nearest",pt(e.pts[0].x+e.r*(p.x-e.pts[0].x)/dc2,e.pts[0].y+e.r*(p.y-e.pts[0].y)/dc2),null);
      }else if(e.pts){
        e.pts.forEach(function(v,i){
          if(e.type==="dim"&&i===2)return;
          push("endpoint",v,{id:e.id,idx:i});
        });
        segs.forEach(function(s){
          push("midpoint",mid(s[0],s[1]),null);
          if(from){var f=perpFoot(from,s[0],s[1]);if(f)push("perpendicular",f,null);}
          var pr=projOnSeg(p,s[0],s[1]);
          if(pr.d<=tol)push("nearest",pr.point,null);
        });
      }
    });
    if(enabled.intersection!==false){
      for(var i=0;i<allSegs.length;i++)for(var j=i+1;j<allSegs.length;j++){
        var A=allSegs[i],B=allSegs[j];
        if(A.id===B.id&&(Math.abs(A.si-B.si)<=1||(A.si===0&&B.si===A.n-1)))continue; /* 隣接セグメントの共有頂点は交点にしない（自己交差は拾う） */
        var x=segIntersect(A.s[0],A.s[1],B.s[0],B.s[1]);
        if(x)push("intersection",x,null);
      }
    }
    if(opts.grid&&enabled.grid!==false){
      push("grid",pt(Math.round(p.x/opts.grid)*opts.grid,Math.round(p.y/opts.grid)*opts.grid),null);
    }
    out.sort(function(a,b){return a.pri-b.pri||a.d-b.d;});
    return out;
  }
  function snap(entities,p,opts){var c=snapCandidates(entities,p,opts);return c.length?c[0]:null;}
  /* ガイド線スナップ: 端点・中点（＋中心）を通る水平／垂直／直角（区間に垂直）な線へ吸着。
     refs=[{point:{x,y},type:"endpoint"|"midpoint"|"center",dir:{x,y}|null,label}]
     dir はその点を含む区間の方向（直角ガイド用）。交点（水平×垂直など）も拾う。 */
  function guideRefsFromEntities(entities,opts){
    opts=opts||{};var out=[],seen={};
    function add(point,type,dir,id){
      var k=type+":"+Math.round(point.x)+","+Math.round(point.y)+":"+
        (dir?Math.round(Math.atan2(dir.y,dir.x)*1000):"");
      if(seen[k])return;seen[k]=1;
      out.push({point:pt(point.x,point.y),type:type,dir:dir?pt(dir.x,dir.y):null,id:id||null});
    }
    (entities||[]).forEach(function(e){
      if(!e||e._hidden||e._locked)return;
      if(e.type==="circle"||e.type==="arc"){add(e.pts[0],"center",null,e.id);
        if(e.type==="arc"){add(pt(e.pts[0].x+e.r*Math.cos(e.a0),e.pts[0].y+e.r*Math.sin(e.a0)),"endpoint",null,e.id);
          add(pt(e.pts[0].x+e.r*Math.cos(e.a1),e.pts[0].y+e.r*Math.sin(e.a1)),"endpoint",null,e.id);}
        return;}
      if(!e.pts)return;
      var segs=entitySegments(e);
      e.pts.forEach(function(v,i){
        if(e.type==="dim"&&i===2)return;
        var dir=null;
        for(var j=0;j<segs.length;j++){
          if(dist(segs[j][0],v)<1e-6){dir={x:segs[j][1].x-v.x,y:segs[j][1].y-v.y};break;}
          if(dist(segs[j][1],v)<1e-6){dir={x:v.x-segs[j][0].x,y:v.y-segs[j][0].y};break;}
        }
        add(v,"endpoint",dir,e.id);
      });
      segs.forEach(function(sg){
        add(mid(sg[0],sg[1]),"midpoint",{x:sg[1].x-sg[0].x,y:sg[1].y-sg[0].y},e.id);
      });
    });
    return out;
  }
  function guideSnap(refs,p,opts){
    opts=opts||{};var tol=opts.tol||300;
    if(!refs||!refs.length)return null;
    var lines=[];
    refs.forEach(function(r){
      if(!r||!r.point)return;
      lines.push({kind:"水平",ref:r,point:r.point,dir:{x:1,y:0}});
      lines.push({kind:"垂直",ref:r,point:r.point,dir:{x:0,y:1}});
      if(r.dir&&(Math.abs(r.dir.x)>1e-9||Math.abs(r.dir.y)>1e-9)){
        var L=Math.hypot(r.dir.x,r.dir.y);
        /* 区間方向に垂直＝直角ガイド。水平/垂直とほぼ同じ場合は重複を避ける */
        var px=-r.dir.y/L,py=r.dir.x/L;
        if(Math.abs(Math.abs(px)-1)>0.02&&Math.abs(Math.abs(py)-1)>0.02)
          lines.push({kind:"直角",ref:r,point:r.point,dir:{x:px,y:py}});
      }
    });
    var cands=[];
    lines.forEach(function(ln){
      var dx=p.x-ln.point.x,dy=p.y-ln.point.y;
      var t=dx*ln.dir.x+dy*ln.dir.y;
      var q=pt(ln.point.x+ln.dir.x*t,ln.point.y+ln.dir.y*t);
      var d=dist(p,q);
      if(d<=tol)cands.push({point:q,d:d,guides:[ln],kind:ln.kind});
    });
    /* ガイド同士の交点（水平×垂直、水平×直角など） */
    for(var i=0;i<lines.length;i++)for(var j=i+1;j<lines.length;j++){
      var A=lines[i],B=lines[j];
      var den=A.dir.x*B.dir.y-A.dir.y*B.dir.x;
      if(Math.abs(den)<1e-9)continue;
      var dx=B.point.x-A.point.x,dy=B.point.y-A.point.y;
      var t=(dx*B.dir.y-dy*B.dir.x)/den;
      var q=pt(A.point.x+A.dir.x*t,A.point.y+A.dir.y*t);
      var d=dist(p,q);
      if(d<=tol)cands.push({point:q,d:d,guides:[A,B],kind:"ガイド交点",cross:true});
    }
    if(!cands.length)return null;
    cands.sort(function(a,b){
      if(!!a.cross!==!!b.cross)return a.cross?-1:1;
      return a.d-b.d;
    });
    var best=cands[0];
    return{point:best.point,d:best.d,kind:best.kind,guides:best.guides,
      ref:best.guides[0].ref,guide:best.kind};
  }

  /* 延長: 線分端点を境界線分(延長含む)との交点まで伸ばす */
  function extendEndpoint(pts,endIdx,boundaries){
    var n=pts.length;if(n<2)return null;
    var end=pts[endIdx],other=pts[endIdx===0?1:n-2];
    var best=null,bestD=Infinity;
    boundaries.forEach(function(s){
      var x=lineIntersect(other,end,s[0],s[1]);if(!x)return;
      var pr=projOnSeg(x,s[0],s[1]);if(pr.t<-0.001||pr.t>1.001)return;
      var dirx=end.x-other.x,diry=end.y-other.y;
      var dot=(x.x-end.x)*dirx+(x.y-end.y)*diry;
      if(dot<=1)return; /* 伸ばす方向にある交点のみ */
      var d=dist(end,x);if(d<bestD){bestD=d;best=x;}
    });
    return best;
  }
  /* 分割: ポリラインを点で2つに割る */
  function breakPolyline(pts,closed,at){
    var best=null;
    var segs=[];for(var i=1;i<pts.length;i++)segs.push(i-1);
    if(closed&&pts.length>2)segs.push(pts.length-1);
    segs.forEach(function(i){
      var a=pts[i],b=pts[(i+1)%pts.length],pr=projOnSeg(at,a,b);
      if(!best||pr.d<best.d)best={i:i,point:pr.point,d:pr.d};
    });
    if(!best)return null;
    var i=best.i,left,right;
    if(closed){
      var ring=pts.slice(i+1).concat(pts.slice(0,i+1));
      return{parts:[ [best.point].concat(ring,[best.point]) ],point:best.point,opened:true};
    }
    left=pts.slice(0,i+1).concat([best.point]);
    right=[best.point].concat(pts.slice(i+1));
    return{parts:[left,right],point:best.point};
  }
  /* ストレッチ: 窓内の頂点だけ移動 */
  function stretchEntities(entities,rect,dx,dy){
    var moved=0;
    entities.forEach(function(e){
      if(!e.pts)return;
      e.pts.forEach(function(v){
        if(v.x>=rect.minx&&v.x<=rect.maxx&&v.y>=rect.miny&&v.y<=rect.maxy){v.x+=dx;v.y+=dy;moved++;}
      });
    });
    return moved;
  }
  function windowSelect(entities,rect,crossing){
    return entities.filter(function(e){
      if(e._hidden||e._locked)return false;
      var b=bbox(e);
      if(!crossing)return b.minx>=rect.minx&&b.maxx<=rect.maxx&&b.miny>=rect.miny&&b.maxy<=rect.maxy;
      if(b.maxx<rect.minx||b.minx>rect.maxx||b.maxy<rect.miny||b.miny>rect.maxy)return false;
      var segs=entitySegments(e);
      for(var i=0;i<segs.length;i++){
        if(pointInRect(segs[i][0],rect)||pointInRect(segs[i][1],rect))return true;
        var corners=[pt(rect.minx,rect.miny),pt(rect.maxx,rect.miny),pt(rect.maxx,rect.maxy),pt(rect.minx,rect.maxy)];
        for(var k=0;k<4;k++)if(segIntersect(segs[i][0],segs[i][1],corners[k],corners[(k+1)%4]))return true;
      }
      if(e.pts&&e.pts.length&&pointInRect(e.pts[0],rect))return true;
      if((e.type==="sticky"||e.type==="dateStamp"||e.type==="table")&&
          pointInRect(pt(rect.minx,rect.miny),b))return true;
      if((e.type==="hatch"||e.type==="cloud")&&pointInPoly(pt(rect.minx,rect.miny),e.pts))return true;
      return false;
    }).map(function(e){return e.id;});
  }
  function pointInRect(p,r){return p.x>=r.minx&&p.x<=r.maxx&&p.y>=r.miny&&p.y<=r.maxy;}
  function hitTest(entities,p,tol){
    var best=null,bestD=tol;
    for(var i=entities.length-1;i>=0;i--){
      var e=entities[i];if(e._hidden||e._locked)continue;
      var d=Infinity;
      if(e.type==="text"){d=dist(p,e.pts[0]);if(d<900)d=0;}
      else if(e.type==="block"){var bx=(p.x-e.pts[0].x)/(750*(e.scaleX||e.scale||1)),
        by=(p.y-e.pts[0].y)/(750*(e.scaleY||e.scale||1));
        d=(bx*bx+by*by<=1)?0:dist(p,e.pts[0]);}
      else if(e.type==="hatch"||e.type==="cloud"){if(pointInPoly(p,e.pts))d=0;}
      else if(e.type==="table"){if(pointInRect(p,bbox(e)))d=0;}
      else if(e.type==="sticky"){if(pointInRect(p,bbox(e)))d=0;}
      else if(e.type==="dateStamp"){
        if(e.shape==="circle"||e.shape==="double_circle"){
          var dsz=wolfSize(e,2400,2400);
          var ex=(p.x-e.pts[0].x)/(dsz.w/2),ey=(p.y-e.pts[0].y)/(dsz.h/2);
          if(ex*ex+ey*ey<=1)d=0;
        }else if(pointInRect(p,bbox(e)))d=0;
      }
      else if(e.type==="centerMark"){d=dist(p,e.pts[0]);}
      entitySegments(e).forEach(function(s){d=Math.min(d,projOnSeg(p,s[0],s[1]).d);});
      if(d<=bestD){bestD=d;best=e;}
    }
    return best;
  }
  function offsetEntity(e,d,sidePoint){
    var c=clone(e);delete c.id;
    if(e.type==="circle"){c.r=Math.max(10,e.r+(dist(sidePoint,e.pts[0])>e.r?d:-d));return c;}
    if(!e.pts||e.pts.length<2){ /* 付箋・日時スタンプ・表・文字等はクリック側へ平行移動 */
      var o=e.pts&&e.pts[0]?e.pts[0]:pt(0,0);
      var dx=sidePoint.x-o.x,dy=sidePoint.y-o.y,L=Math.hypot(dx,dy);
      if(L<1){dx=1;dy=0;L=1;}
      c.pts=[pt(o.x+dx/L*Math.abs(d),o.y+dy/L*Math.abs(d))];
      return c;
    }
    var pts=e.pts,closed=e.closed||e.type==="rect"||e.type==="hatch"||e.type==="cloud";
    var n=pts.length,out=[];
    function segNormal(a,b){var dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy)||1;return{x:-dy/L,y:dx/L};}
    for(var i=0;i<n;i++){
      var prev=pts[(i-1+n)%n],cur=pts[i],next=pts[(i+1)%n];
      var n1,n2;
      if(!closed&&i===0){n1=n2=segNormal(cur,next);}
      else if(!closed&&i===n-1){n1=n2=segNormal(prev,cur);}
      else{n1=segNormal(prev,cur);n2=segNormal(cur,next);}
      var mx=n1.x+n2.x,my=n1.y+n2.y,ml=Math.hypot(mx,my);
      if(ml<1e-6){mx=n1.x;my=n1.y;ml=1;}
      var dot=n1.x*(mx/ml)+n1.y*(my/ml);
      var k=d/Math.max(0.2,Math.abs(dot));
      out.push(pt(cur.x+mx/ml*k,cur.y+my/ml*k));
    }
    /* sidePoint 側へ寄せる */
    var ref=pts[0],test=out[0];
    var before=dist(sidePoint,ref);
    if(dist(sidePoint,test)>before&&Math.abs(d)>0){
      out=out.map(function(v,i){return pt(2*pts[i].x-v.x,2*pts[i].y-v.y);});
    }
    c.pts=out;return c;
  }
  function transformEntity(e,fn){
    if(e.pts)e.pts=e.pts.map(fn);
    return e;
  }
  function fmt(n){return Math.round(n).toLocaleString("ja-JP");}
  return{pt:pt,dist:dist,mid:mid,angleOf:angleOf,clone:clone,worldToScreen:worldToScreen,screenToWorld:screenToWorld,
    segIntersect:segIntersect,lineIntersect:lineIntersect,projOnSeg:projOnSeg,perpFoot:perpFoot,
    polyLength:polyLength,polygonArea:polygonArea,entitySegments:entitySegments,bbox:bbox,pointInPoly:pointInPoly,
    snapCandidates:snapCandidates,snap:snap,guideRefsFromEntities:guideRefsFromEntities,guideSnap:guideSnap,extendEndpoint:extendEndpoint,breakPolyline:breakPolyline,
    stretchEntities:stretchEntities,windowSelect:windowSelect,hitTest:hitTest,offsetEntity:offsetEntity,
    transformEntity:transformEntity,fmt:fmt,SNAP_PRIORITY:SNAP_PRIORITY};
})();
