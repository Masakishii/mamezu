/* ③状態・描画 */
"use strict";
/* ---------- ③ 状態・描画 ---------- */
var $=function(id){return document.getElementById(id);};
var uidC=1;function uid(){return "e"+(uidC++)+"_"+Date.now().toString(36);}
var DEFAULT_LAYERS=[
 {name:"背景図面",color:"#64748b",lt:"solid",lw:0.25,visible:true,locked:false},
 {name:"既存",color:"#94a3b8",lt:"solid",lw:0.5,visible:true,locked:false},
 {name:"解体",color:"#f87171",lt:"solid",lw:0.9,visible:true,locked:false},
 {name:"新設",color:"#38bdf8",lt:"solid",lw:0.9,visible:true,locked:false},
 {name:"寸法・文字",color:"#facc15",lt:"solid",lw:0.5,visible:true,locked:false},
 {name:"中心線",color:"#f472b6",lt:"center",lw:0.25,visible:true,locked:false},
 {name:"下書き",color:"#a78bfa",lt:"dashed",lw:0.25,visible:true,locked:false}
];

/* ---------- モデル図／レイアウト図 ----------
   モデル図: 実寸mmで作図する空間。
   レイアウト図: 用紙mmの空間。ビューポートがモデル範囲を縮尺で映す。
   旧JSON（layoutsなし）は既定レイアウトを自動生成して互換を保つ。 */
var PAPER_SIZES={A4:[210,297],A3:[297,420],A2:[420,594],A1:[594,841],A0:[841,1189]};
var PRINT_RULE_COLORS=[
 ["#f87171","赤・解体"],["#fb923c","橙"],["#facc15","黄・寸法"],["#34d399","緑"],
 ["#22d3ee","シアン"],["#38bdf8","青・新設"],["#f472b6","ピンク・中心線"],["#a78bfa","紫"],
 ["#94a3b8","灰・既存"],["#64748b","濃灰・背景"],["#e8edf5","白"],["#111111","黒"]];
function defaultPrintStyle(){
  return{mode:"color",lwScale:1,rules:PRINT_RULE_COLORS.map(function(c){
    return{color:c[0],name:c[1],printColor:c[0]==="#facc15"||c[0]==="#e8edf5"?"#111111":c[0],lw:null};})};
}
function defaultViewport(name){
  return{id:uid(),name:name||"ビューポート1",x:20,y:38,w:380,h:232,
    modelCx:9000,modelCy:4500,scale:50,locked:false,layerVisibility:{}};
}
function defaultLayout(name){
  var vp=defaultViewport("全体図");
  return{id:uid(),name:name||"レイアウト1",paper:"A3",orientation:"landscape",marginMm:10,
    frame:true,titleSite:"川崎市現場（試作）",titleName:"解体範囲図",titleNo:"",titleDate:"",
    printStyle:defaultPrintStyle(),viewports:[vp],activeViewportId:vp.id};
}
function layoutNum(v,fallback,min,max){
  var n=+v;if(!isFinite(n))n=fallback;
  if(min!==undefined)n=Math.max(min,n);
  if(max!==undefined)n=Math.min(max,n);
  return n;
}
function paperSize(layout){
  var base=PAPER_SIZES[layout&&layout.paper]||PAPER_SIZES.A3;
  return layout&&layout.orientation==="portrait"?{w:base[0],h:base[1]}:{w:base[1],h:base[0]};
}
function normalizeLayoutData(d){
  if(!d||typeof d!=="object")return d;
  if(!Array.isArray(d.layers)||!d.layers.length)d.layers=Engine.clone(DEFAULT_LAYERS);
  var legacy=d.frame||d.printLayout||null;
  if(!Array.isArray(d.layouts)||!d.layouts.length){
    var first=defaultLayout("レイアウト1");
    if(legacy){
      if(PAPER_SIZES[legacy.size||legacy.paper])first.paper=legacy.size||legacy.paper;
      if(legacy.orientation)first.orientation=legacy.orientation;
      if(legacy.scale)first.viewports[0].scale=layoutNum(legacy.scale,100,1,10000);
      if(legacy.site||legacy.titleSite)first.titleSite=String(legacy.site||legacy.titleSite);
      if(legacy.name||legacy.titleName)first.titleName=String(legacy.name||legacy.titleName);
      if(legacy.on!==undefined)first.frame=!!legacy.on;
      if(legacy.frame!==undefined)first.frame=!!legacy.frame;
    }
    d.layouts=[first];
  }
  d.layouts.forEach(function(layout,li){
    if(!layout||typeof layout!=="object")layout=d.layouts[li]={};
    layout.id=String(layout.id||uid());
    layout.name=String(layout.name||("レイアウト"+(li+1)));
    if(!PAPER_SIZES[layout.paper])layout.paper="A3";
    layout.orientation=layout.orientation==="portrait"?"portrait":"landscape";
    layout.marginMm=layoutNum(layout.marginMm,10,0,50);
    layout.frame=layout.frame!==false;
    layout.titleSite=String(layout.titleSite||"");
    layout.titleName=String(layout.titleName||"");
    layout.titleNo=String(layout.titleNo||"");
    layout.titleDate=String(layout.titleDate||"");
    var ps=layout.printStyle&&typeof layout.printStyle==="object"?layout.printStyle:{};
    var defPs=defaultPrintStyle();
    ps.mode=["color","mono","gray"].indexOf(ps.mode)>=0?ps.mode:"color";
    ps.lwScale=layoutNum(ps.lwScale,1,0.25,4);
    var oldRules=Array.isArray(ps.rules)?ps.rules:[];
    ps.rules=defPs.rules.map(function(def){
      var hit=oldRules.filter(function(r){return r&&String(r.color).toLowerCase()===def.color;})[0]||{};
      return{color:def.color,name:def.name,
        printColor:/^#[0-9a-fA-F]{6}$/.test(hit.printColor||"")?hit.printColor:def.printColor,
        lw:hit.lw===null||hit.lw===undefined||hit.lw===""?null:layoutNum(hit.lw,null,0.05,5)};
    });
    layout.printStyle=ps;
    if(!Array.isArray(layout.viewports)||!layout.viewports.length)
      layout.viewports=[defaultViewport("全体図")];
    var paper=paperSize(layout);
    layout.viewports.forEach(function(vp,vi){
      if(!vp||typeof vp!=="object")vp=layout.viewports[vi]={};
      vp.id=String(vp.id||uid());
      vp.name=String(vp.name||("ビューポート"+(vi+1)));
      vp.w=layoutNum(vp.w,Math.max(40,paper.w-40),10,paper.w);
      vp.h=layoutNum(vp.h,Math.max(30,paper.h-65),10,paper.h);
      vp.x=layoutNum(vp.x,20,-paper.w,paper.w);
      vp.y=layoutNum(vp.y,38,-paper.h,paper.h);
      vp.modelCx=layoutNum(vp.modelCx,9000);
      vp.modelCy=layoutNum(vp.modelCy,4500);
      vp.scale=layoutNum(vp.scale,100,1,10000);
      vp.locked=!!vp.locked;
      if(!vp.layerVisibility||typeof vp.layerVisibility!=="object")vp.layerVisibility={};
      d.layers.forEach(function(l){
        if(vp.layerVisibility[l.name]!==undefined)
          vp.layerVisibility[l.name]=!!vp.layerVisibility[l.name];
      });
    });
    if(!layout.viewports.some(function(vp){return vp.id===layout.activeViewportId;}))
      layout.activeViewportId=layout.viewports[0].id;
  });
  if(!d.layouts.some(function(l){return l.id===d.activeLayoutId;}))
    d.activeLayoutId=d.layouts[0].id;
  d.activeSpace=d.activeSpace==="layout"?"layout":"model";
  if(!Array.isArray(d.constraints))d.constraints=[];
  if(!Array.isArray(d.dataLinks))d.dataLinks=[];
  if(!Array.isArray(d.namedViews))d.namedViews=[];
  d.constraints=d.constraints.filter(function(c){return c&&c.type&&c.a&&c.b;});
  d.dataLinks=d.dataLinks.filter(function(x){return x&&x.id;});
  d.namedViews=d.namedViews.filter(function(x){return x&&x.id&&x.name&&x.view;});
  d.version=2;
  return d;
}
function activeLayout(){
  normalizeLayoutData(doc);
  return doc.layouts.filter(function(l){return l.id===doc.activeLayoutId;})[0]||doc.layouts[0];
}
function activeViewport(layout){
  layout=layout||activeLayout();
  return layout.viewports.filter(function(vp){return vp.id===layout.activeViewportId;})[0]||layout.viewports[0];
}
function isLayoutSpace(){return !!(doc&&doc.activeSpace==="layout");}
function vpLayerVisible(vp,layerName){
  if(vp&&vp.layerVisibility&&vp.layerVisibility[layerName]!==undefined)
    return !!vp.layerVisibility[layerName];
  return layerOf(layerName).visible;
}
function modelBounds(){
  if(!doc.entities.length)return{minx:0,miny:0,maxx:18000,maxy:9000};
  var minx=1e18,miny=1e18,maxx=-1e18,maxy=-1e18;
  doc.entities.forEach(function(e){var b=Engine.bbox(e);
    minx=Math.min(minx,b.minx);miny=Math.min(miny,b.miny);
    maxx=Math.max(maxx,b.maxx);maxy=Math.max(maxy,b.maxy);});
  if(!isFinite(minx))return{minx:0,miny:0,maxx:18000,maxy:9000};
  return{minx:minx,miny:miny,maxx:maxx,maxy:maxy};
}
var VIEWPORT_SCALES=[10,20,30,50,75,100,150,200,300,500,1000];
function fitViewportToModel(vp){
  var b=modelBounds(),padX=Math.max(500,(b.maxx-b.minx)*0.06),padY=Math.max(500,(b.maxy-b.miny)*0.06);
  var mw=(b.maxx-b.minx)+padX*2,mh=(b.maxy-b.miny)+padY*2;
  var need=Math.max(mw/Math.max(10,vp.w),mh/Math.max(10,vp.h));
  vp.scale=VIEWPORT_SCALES.filter(function(sc){return sc>=need;})[0]||Math.ceil(need);
  vp.modelCx=(b.minx+b.maxx)/2;vp.modelCy=(b.miny+b.maxy)/2;
  return vp;
}
function viewportModelRect(vp){
  var mw=vp.w*vp.scale,mh=vp.h*vp.scale;
  return{minx:vp.modelCx-mw/2,miny:vp.modelCy-mh/2,maxx:vp.modelCx+mw/2,maxy:vp.modelCy+mh/2};
}
function viewportView(vp,paperView){
  var vpCx=vp.x+vp.w/2,vpCy=vp.y+vp.h/2;
  return{cx:vp.modelCx-(vpCx-paperView.cx)*vp.scale,
    cy:vp.modelCy+(paperView.cy-vpCy)*vp.scale,
    scale:paperView.scale/vp.scale};
}
function emptyDoc(){
  var layout=defaultLayout("レイアウト1");
  return{version:2,unit:"mm",name:"無題図面",layers:Engine.clone(DEFAULT_LAYERS),currentLayer:"新設",
    entities:[],customBlocks:[],underlay:null,layouts:[layout],activeLayoutId:layout.id,activeSpace:"model",
    constraints:[],dataLinks:[],namedViews:[]};
}
var doc=emptyDoc();
var view={cx:9000,cy:4500,scale:0.045};
var tool="select", selection=[], draft=null, dragState=null, hoverSnap=null, hoverGuide=null, trackingRefs=[], cursorWorld={x:0,y:0};
var snapEnabled={endpoint:true,center:true,intersection:true,midpoint:true,quadrant:true,perpendicular:true,tangent:true,nearest:false,grid:false};
var SNAP_LABELS={endpoint:"端点",center:"中心",intersection:"交点",midpoint:"中点",quadrant:"四半円",perpendicular:"垂線",tangent:"接線",nearest:"近接",grid:"グリッド"};
var undoStack=[],redoStack=[], underlayImg=null;
var defaults={color:null,lt:null,lw:null,hatch:"diag45",hatchGap:300,arrow:"filled",arrowSize:320,
  dimType:"horiz",dimStyle:"std",blockId:"cone",blockScale:1,blockScaleX:1,blockScaleY:1,blockKeepAspect:true,blockRot:0,textSize:300,
  stickyShape:"rounded",stickyColor:"yellow",stickyWithDate:false,
  dsShape:"double_circle",dsFormat:"YYYY/MM/DD",dsDynamic:true};
var TOOLS=[
 ["作図",[["select","選択","V"],["pan","画面移動","H"],["line","直線","L"],["poly","連続線","PL"],["rect","矩形","REC"],
   ["circle","円","C"],["arc","円弧(3点)","A"],["text","文字","T"],["leader","引出線","LE"],["cloud","雲マーク","REV"],
   ["hatchTool","ハッチ範囲","HAT"],["blockTool","ブロック","B"],["dimTool","寸法","DIM"],
   ["centerMark","中心マーク","CM"],["centerLine","中心線","CL"],["tableTool","表","TB"],
   ["stickyTool","付箋","STICKY"],["dateStampTool","日時スタンプ","DS"]]],
 ["編集",[["extend","延長","EX"],["breakTool","分割","BR"],["stretch","ストレッチ","S"],["trimNote","トリム注記","TR"]]]
];
var TOOL_HINTS={
 select:"<b>選択</b>：クリックで選択、左→右ドラッグ＝窓選択（青・完全内包）、右→左＝交差選択（緑・接触）。□グリップで頂点編集、スタンプ／ブロックは<b>橙グリップ8方向</b>で拡縮（Shiftで縦横比固定の入/切、中心は移動）。Shift＋クリックで追加選択。",
 pan:"<b>画面移動</b>：ドラッグでパン。ホイール／ピンチで拡大縮小。",
 line:"<b>直線</b>：始点→終点。スナップ（端点・中点・中心・交点・垂線など）が効きます。座標は下のコマンド欄でも入力可（例 1000,2000 / @500,0）。",
 poly:"<b>連続線</b>：クリックで頂点追加、Enter／右クリックで確定、Cキーで閉じて確定、Backspaceで1点戻す。直角ガイドで支点と水平・垂直・直角に吸着します。既存図形の端点・中点に一度近づけると、その点を通る水平・垂直・直角ガイド線が取得され、ガイドへスナップできます（F8で直交固定）。",
 rect:"<b>矩形</b>：対角2点。Shiftで正方形。",
 circle:"<b>円</b>：中心→半径点。コマンド欄に半径数値を入れても確定できます。",
 arc:"<b>円弧</b>：始点→通過点→終点の3点円弧。",
 text:"<b>文字</b>：パネル「選択」タブの文字内容を、クリック位置に配置。",
 leader:"<b>引出線</b>：指す点→折れ点→文字位置（3点）。配置後は文字を直接ドラッグで自由に移せます（「引出文字フリー移動」OFFで水平肩のみ）。",
 cloud:"<b>雲マーク</b>：範囲を連続クリック、Enter／Cで閉じて確定（改訂箇所）。直角ガイドで支点と水平・垂直・直角に戻せます。",
 hatchTool:"<b>ハッチ範囲</b>：範囲を連続クリック、C／Enterで閉じてハッチ適用。種類・間隔は「スタイル」タブ。",
 blockTool:"<b>ブロック</b>：クリック位置に配置（サイズは「ブロック」タブの倍率／実寸mmで指定）。配置後は選択して橙グリップや「選択」タブの数値で自由に拡縮できます。",
 dimTool:"<b>寸法</b>：タイプ・スタイルは「寸法」タブ。端点を図形にスナップすると連想寸法として追従します。",
 extend:"<b>延長</b>：伸ばしたい線の端点近くをクリック。他の線との交点まで延長します（境界が無ければ500mm）。",
 breakTool:"<b>分割</b>：線・連続線の切りたい位置をクリック。その点で2つに分割します（閉図形は開きます）。",
 stretch:"<b>ストレッチ</b>：まず範囲をドラッグ（交差選択）→次にドラッグで移動。窓内の頂点だけが動き、線が伸縮します。",
 trimNote:"<b>トリム</b>：試作では分割（BR）＋削除で代替してください。交点スナップで切断位置を正確に取れます。本格トリムは組み込み段階で追加予定です。",
 centerMark:"<b>中心マーク</b>：円・円弧の中心、または任意点をクリック。大きさは「拡張」タブ。",
 centerLine:"<b>中心線</b>：始点→終点。両端へ少し伸ばした一点鎖線で描きます。",
 tableTool:"<b>表</b>：左上位置をクリック。「拡張」タブの行列・セル内容で配置し、配置後は選択して編集できます。プリセット（仕上表・材料数量集計表）と合計行も「拡張」タブにあります。",
 stickyTool:"<b>付箋</b>：中心位置をクリック。「拡張」タブで形状10種・色9系統・本文・日時付きを設定し、配置後は選択して同じ欄で編集できます。",
 dateStampTool:"<b>日時スタンプ</b>：中心位置をクリック。「拡張」タブで形状（丸／二重丸／角／角丸）・上段／下段（{DATE}で日時）・形式・自動更新を設定できます。自動更新ONは描画のたび現在日時で表示します。"
};
function layerOf(name){return doc.layers.filter(function(l){return l.name===name;})[0]||doc.layers[0];}
var printMode=false;
var printLayoutOverride=null,layoutPreview=false,printViewport=null,currentPaperPxPerMm=null;
var savedSpaceViews={model:null,layout:null};
/* 画面表示色と印刷色の分離:
   画面（暗背景 #10151d）では黒・暗色を明色へ寄せて見えるようにし、
   印刷（PDF/JPG/PNG・白地）では明色を黒へ寄せる。図形データの色自体は変えない。 */
function colorLum(c){
  var m=/^#([0-9a-f]{6})$/i.exec(c||"");if(!m)return null;
  var n=parseInt(m[1],16);
  return 0.299*(n>>16&255)+0.587*(n>>8&255)+0.114*(n&255);
}
function toScreenColor(c){
  var lum=colorLum(c);if(lum===null||lum>=110)return c;
  var n=parseInt(c.slice(1),16);
  function mix(v){return Math.round(v+(255-v)*0.8);}
  return "#"+[mix(n>>16&255),mix(n>>8&255),mix(n&255)]
    .map(function(v){return v.toString(16).padStart(2,"0");}).join("");
}
function toPrintColor(c){
  var lum=colorLum(c);if(lum===null)return "#111111";
  return lum>170?"#111111":c;
}
function printStyleFor(layout){return (layout||printLayoutOverride||activeLayout()).printStyle||defaultPrintStyle();}
function printRuleFor(c,layout){
  var ps=printStyleFor(layout);
  return ps.rules.filter(function(r){return r.color.toLowerCase()===String(c||"").toLowerCase();})[0]||null;
}
function grayColor(c){
  var lum=colorLum(c);if(lum===null)return"#111111";
  var g=Math.max(0,Math.min(210,Math.round(235-lum*0.82)));
  return"#"+[g,g,g].map(function(v){return v.toString(16).padStart(2,"0");}).join("");
}
function printStyleColor(c,layout){
  var ps=printStyleFor(layout);
  if(ps.mode==="mono")return"#111111";
  if(ps.mode==="gray")return grayColor(c);
  var rule=printRuleFor(c,layout);
  return rule?rule.printColor:toPrintColor(c);
}
function printColor(c){
  if(printMode||layoutPreview)return printStyleColor(c,printLayoutOverride||activeLayout());
  return toScreenColor(c);
}
function effPrintLw(e){
  var ps=printStyleFor(printLayoutOverride||activeLayout());
  var src=e.color||layerOf(e.layer).color,rule=printRuleFor(src,printLayoutOverride||activeLayout());
  return (rule&&rule.lw?rule.lw:effLw(e)*ps.lwScale);
}
/* 白黒スタンプSVGの画面表示: 黒線→明色、白塗り→暗色地（印刷時は元のまま黒・白） */
function screenSvg(svg){
  if(!/#111111|#000000/i.test(svg))return svg;
  return svg.replace(/fill="#ffffff"/gi,'fill="#232f42"')
    .replace(/#111111/gi,"#e8edf5").replace(/#000000/gi,"#e8edf5");
}
function displaySvg(svg){return (printMode||layoutPreview)?svg:screenSvg(svg);}
function entColor(e){return printColor(e.color||layerOf(e.layer).color);}
/* レイヤー別スタイル: 図形の個別指定が無ければレイヤー既定を継承 */
function effLt(e){return e.lt||layerOf(e.layer).lt||"solid";}
function effLw(e){return e.lw||layerOf(e.layer).lw||0.5;}
function visibleEntities(){
  return doc.entities.map(function(e){
    var l=layerOf(e.layer);
    var c=Object.assign({},e);c._hidden=!l.visible;c._locked=l.locked;return c;
  });
}
function byId(id){return doc.entities.filter(function(e){return e.id===id;})[0]||null;}
function resolveDimPoints(e){
  return e.pts.map(function(p,i){
    var r=e.refs&&e.refs[i];
    if(r){var t=byId(r.id);if(t&&t.pts&&t.pts[r.idx])return{x:t.pts[r.idx].x,y:t.pts[r.idx].y};}
    return{x:p.x,y:p.y};
  });
}
function dimValue(e){
  var p=resolveDimPoints(e),t=e.dimType;
  if(t==="horiz"||t==="series"||t==="baseline"||t==="cumulative"||t==="equal"||t==="gridDim")return Math.abs(p[1].x-p[0].x);
  if(t==="vert")return Math.abs(p[1].y-p[0].y);
  if(t==="radius")return e.r||Engine.dist(p[0],p[1]);
  if(t==="diameter")return (e.r||Engine.dist(p[0],p[1]))*2;
  if(t==="angle"){var a1=Engine.angleOf(p[1],p[0]),a2=Engine.angleOf(p[1],p[2]||p[0]);
    var d=Math.abs(a2-a1)*180/Math.PI;if(d>180)d=360-d;return d;}
  if(t==="arclen")return (e.r||0)*Math.abs((e.a1||0)-(e.a0||0));
  if(t==="slope"){var dx=Math.abs(p[1].x-p[0].x),dy=p[1].y-p[0].y;return dx?dy/dx:0;}
  if(t==="level")return p[0].y;
  return Engine.dist(p[0],p[1]);
}
function dimText(e){
  var v=dimValue(e),pre=e.prefix||"",t=e.dimType,s="";
  if(t==="radius")s="R"+Engine.fmt(v);
  else if(t==="diameter")s="φ"+Engine.fmt(v);
  else if(t==="angle")s=v.toFixed(1)+"°";
  else if(t==="slope"){var pct=v*100;s="勾配 "+(v!==0?("1:"+Math.abs(1/v).toFixed(2)):"水平")+"（"+pct.toFixed(1)+"%）";}
  else if(t==="level")s="GL"+(v>=0?"+":"")+Engine.fmt(v);
  else if(t==="coord"){var p=resolveDimPoints(e);s="X"+Engine.fmt(p[0].x)+" Y"+Engine.fmt(p[0].y);}
  else if(t==="equal"){var n=e.count||5;s="@"+Engine.fmt(v/n)+"×"+n+"＝"+Engine.fmt(v);}
  else if(t==="gridDim")s="通り芯 "+Engine.fmt(v);
  else s=Engine.fmt(v);
  if(e.dimStyle==="dual"&&["horiz","vert","parallel","band"].indexOf(t)>=0)s+=" ("+(v/1000).toFixed(3)+"m)";
  if(e.dimStyle==="bracket")s="("+s+")";
  return pre+s;
}
var DIM_STYLE_COLORS={demolish:"#f87171",newbuild:"#38bdf8",existing:"#94a3b8",dangerDist:"#fb923c"};
function dimColor(e){
  var c=DIM_STYLE_COLORS[e.dimStyle]||e.color||layerOf(e.layer).color;
  return printColor(c);
}

function pushUndo(){
  undoStack.push(JSON.stringify(doc));
  if(undoStack.length>100)undoStack.shift();
  redoStack=[];
  updateUndoBtns();scheduleAutosave();
}
function restoreDoc(json){
  doc=normalizeLayoutData(JSON.parse(json));selection=[];draft=null;
  loadUnderlayImage();refreshAll();
  if(typeof buildSpaceTabs==="function")buildSpaceTabs();
}
function doUndo(){if(!undoStack.length)return;redoStack.push(JSON.stringify(doc));restoreDoc(undoStack.pop());updateUndoBtns();scheduleAutosave();toast("元に戻しました");}
function doRedo(){if(!redoStack.length)return;undoStack.push(JSON.stringify(doc));restoreDoc(redoStack.pop());updateUndoBtns();scheduleAutosave();toast("やり直しました");}
function updateUndoBtns(){$("btnUndo").disabled=!undoStack.length;$("btnRedo").disabled=!redoStack.length;}
var saveTimer=null;
function scheduleAutosave(){
  clearTimeout(saveTimer);
  saveTimer=setTimeout(function(){
    try{localStorage.setItem("cadPdfSubAutosave",JSON.stringify(doc));
      var d=new Date();
      $("saveChip").innerHTML="自動保存 <b>"+String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")+":"+String(d.getSeconds()).padStart(2,"0")+"</b>";
    }catch(err){$("saveChip").textContent="自動保存 容量超過（JSON保存を）";}
  },400);
}
var toastTimer=null;
function toast(msg){var t=$("toast");t.textContent=msg;t.classList.add("show");
  clearTimeout(toastTimer);toastTimer=setTimeout(function(){t.classList.remove("show");},2600);}

/* サンプル図面（試作用・現場平面イメージ） */
function sampleDoc(){
  var d=emptyDoc();d.name="サンプル：解体範囲平面（試作）";
  function E(type,layer,pts,extra){var e={id:uid(),type:type,layer:layer,pts:pts,lt:"solid",lw:0.5};
    Object.assign(e,extra||{});d.entities.push(e);return e;}
  var P=function(x,y){return{x:x,y:y};};
  E("rect","既存",[P(0,0),P(18000,0),P(18000,9000),P(0,9000)],{closed:true,lw:0.9});
  E("poly","中心線",[P(-1500,4500),P(19500,4500)],{lt:"center",lw:0.25});
  [0,6000,12000,18000].forEach(function(x){E("poly","中心線",[P(x,-1500),P(x,10500)],{lt:"center",lw:0.25});});
  E("rect","解体",[P(12000,0),P(18000,0),P(18000,4500),P(12000,4500)],{closed:true,lw:0.9});
  E("hatch","解体",[P(12000,0),P(18000,0),P(18000,4500),P(12000,4500)],{closed:true,hatch:"danger",hatchGap:450,lw:0.25});
  E("circle","既存",[P(3500,6500)],{r:1600,lw:0.9});
  E("rect","新設",[P(7000,5500),P(11000,5500),P(11000,8200),P(7000,8200)],{closed:true,lw:0.9});
  E("poly","新設",[P(1000,1200),P(5200,1200),P(5200,3200),P(9500,3200)],{lw:0.9});
  E("block","寸法・文字",[P(16800,6800)],{blockId:"crane",scale:1.4,rot:0});
  E("block","寸法・文字",[P(11500,500)],{blockId:"cone",scale:1,rot:0});
  E("block","寸法・文字",[P(18500,500)],{blockId:"cone",scale:1,rot:0});
  E("block","寸法・文字",[P(1500,8000)],{blockId:"north",scale:1,rot:0});
  E("text","寸法・文字",[P(12400,4800)],{text:"解体範囲（立入禁止）",size:420});
  E("text","寸法・文字",[P(2300,8400)],{text:"既存タンク φ3200",size:360});
  E("text","寸法・文字",[P(7200,8500)],{text:"新設架台",size:360});
  var bld=d.entities[0];
  E("dim","寸法・文字",[P(0,0),P(18000,0),P(9000,-2200)],{dimType:"horiz",dimStyle:"std",arrow:"filled",arrowSize:320,
    refs:[{id:bld.id,idx:0},{id:bld.id,idx:1},null]});
  E("dim","寸法・文字",[P(12000,0),P(18000,0),P(15000,-1100)],{dimType:"horiz",dimStyle:"demolish",arrow:"tick",arrowSize:320,refs:[null,null,null]});
  E("dim","寸法・文字",[P(18000,0),P(18000,9000),P(20200,4500)],{dimType:"vert",dimStyle:"std",arrow:"filled",arrowSize:320,
    refs:[{id:bld.id,idx:1},{id:bld.id,idx:2},null]});
  E("leader","寸法・文字",[P(3500,6500),P(1200,9800),P(-600,9800)],{text:"中心に墨出し",size:340,arrow:"filled",arrowSize:300});
  E("centerMark","中心線",[P(3500,6500)],{size:2100,lt:"center",lw:0.25});
  E("centerLine","中心線",[P(500,6500),P(6500,6500)],{extension:700,lt:"center",lw:0.25});
  E("table","寸法・文字",[P(7000,3000)],{rows:[["項目","数量"],["カラーコーン","2"],["クレーン","1"]],
    colW:2400,rowH:650,size:300,header:true,showTotals:true});
  E("sticky","寸法・文字",[P(15000,7000)],{text:"解体範囲は\n立入禁止",shape:"bubble",
    stickyColor:"yellow",w:3600,h:2200,size:360,withDateTime:true,
    dateText:formatWolfDate(new Date(),"YYYY/MM/DD HH:mm")});
  E("dateStamp","寸法・文字",[P(19500,7000)],{shape:"double_circle",line1:"確認",line2:"{DATE}",
    isDynamicDate:true,dateFormat:"YYYY/MM/DD",separator:true,stampColor:"#dc2626",
    w:2400,h:2400,size:320});
  E("text","寸法・文字",[P(7000,900)],{text:"{図面名} {縮尺} {日付}",size:300});
  d.currentLayer="新設";
  var layout=d.layouts[0];
  layout.titleSite="川崎市現場（試作）";layout.titleName="解体範囲図";layout.titleNo="C-01";
  var vp=layout.viewports[0];
  vp.name="全体平面図";vp.x=20;vp.y=46;vp.w=380;vp.h=224;vp.modelCx=9000;vp.modelCy=4500;vp.scale=50;
  var detail=defaultLayout("詳細図 A4");
  detail.paper="A4";detail.orientation="portrait";detail.titleSite=layout.titleSite;
  detail.titleName="既存タンク詳細図";detail.titleNo="C-02";
  detail.printStyle.mode="mono";
  var dvp=detail.viewports[0];
  dvp.name="タンク詳細";dvp.x=15;dvp.y=42;dvp.w=180;dvp.h=225;
  dvp.modelCx=3500;dvp.modelCy=6500;dvp.scale=20;
  dvp.layerVisibility={"中心線":false,"下書き":false};
  d.layouts.push(detail);
  return d;
}

/* ---------- Canvas描画 ---------- */
var cv=$("cv"),ctx=cv.getContext("2d"),CW=800,CH=600,DPR=1;
function resizeCanvas(){
  var r=$("stage").getBoundingClientRect();DPR=Math.min(2,window.devicePixelRatio||1);
  CW=Math.max(50,r.width);CH=Math.max(50,r.height);
  cv.width=CW*DPR;cv.height=CH*DPR;draw();
}
function W2S(p){return Engine.worldToScreen(p,view,CW,CH);}
function S2W(p){return Engine.screenToWorld(p,view,CW,CH);}
function gridStep(){
  var target=90/view.scale,steps=[10,20,50,100,200,500,1000,2000,5000,10000,20000];
  for(var i=0;i<steps.length;i++)if(steps[i]>=target)return steps[i];
  return 50000;
}
function draw(){
  ctx.setTransform(DPR,0,0,DPR,0,0);
  if(printLayoutOverride||isLayoutSpace()){
    drawLayout(printLayoutOverride||activeLayout());
    if(!printMode){drawCrosshair();updateStatus();}
    return;
  }
  ctx.fillStyle=printMode?"#ffffff":"#10151d";ctx.fillRect(0,0,CW,CH);
  if(!printMode)drawGrid();
  drawUnderlay();
  doc.entities.forEach(function(e){
    var l=layerOf(e.layer);if(!l.visible)return;
    drawEntity(e,selection.indexOf(e.id)>=0);
  });
  if(draft)drawDraft();
  if(dragState&&dragState.kind==="window")drawWindowRect();
  if(dragState&&dragState.kind==="stretchRect")drawWindowRect();
  if(selection.length===1)drawGrips(byId(selection[0]));
  if(dragState&&dragState.kind==="grip"&&dragState.grip.kind==="blockScale"&&!printMode){
    var be=dragState.grip.entity,bsz=blockSizeMm(be);
    labelAt(be.pts[0],Engine.fmt(bsz.w)+" × "+Engine.fmt(bsz.h)+" mm（倍率 "+
      bsz.scaleX.toFixed(2)+" × "+bsz.scaleY.toFixed(2)+"）",-30);
  }
  if(hoverGuide&&!printMode)drawGuideLines(hoverGuide);
  if(hoverSnap&&!printMode)drawSnapMarker(hoverSnap);
  if(!printMode){drawCrosshair();updateStatus();}
}
function drawGrid(){
  var step=gridStep(),tl=S2W({x:0,y:0}),br=S2W({x:CW,y:CH});
  ctx.lineWidth=1;
  for(var x=Math.floor(tl.x/step)*step;x<=br.x;x+=step){
    var sx=W2S({x:x,y:0}).x,major=Math.abs(x%(step*5))<1;
    ctx.strokeStyle=major?"#22304a":"#182233";
    ctx.beginPath();ctx.moveTo(sx,0);ctx.lineTo(sx,CH);ctx.stroke();
  }
  for(var y=Math.floor(br.y/step)*step;y<=tl.y;y+=step){
    var sy=W2S({x:0,y:y}).y,maj=Math.abs(y%(step*5))<1;
    ctx.strokeStyle=maj?"#22304a":"#182233";
    ctx.beginPath();ctx.moveTo(0,sy);ctx.lineTo(CW,sy);ctx.stroke();
  }
  var o=W2S({x:0,y:0});
  ctx.strokeStyle="#3b82f6";ctx.beginPath();ctx.moveTo(o.x-14,o.y);ctx.lineTo(o.x+14,o.y);
  ctx.moveTo(o.x,o.y-14);ctx.lineTo(o.x,o.y+14);ctx.stroke();
  ctx.fillStyle="#7dd3fc";ctx.font="11px 'IBM Plex Mono',monospace";
  ctx.fillText("0,0  格子 "+Engine.fmt(step)+"mm",o.x+16,o.y-8);
}
function drawUnderlay(){
  if(!doc.underlay||!underlayImg)return;
  var u=doc.underlay,w=u.widthMm,h=w*underlayImg.naturalHeight/underlayImg.naturalWidth;
  var a=W2S({x:u.x,y:u.y+h}),b=W2S({x:u.x+w,y:u.y});
  ctx.save();ctx.globalAlpha=u.opacity;
  ctx.drawImage(underlayImg,a.x,a.y,b.x-a.x,b.y-a.y);
  ctx.restore();
  if(!printMode&&!layoutPreview){
    ctx.strokeStyle="#f59e0b";ctx.setLineDash([6,4]);ctx.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);ctx.setLineDash([]);
  }
}
function paperRectScreen(layout){
  var paper=paperSize(layout),a=W2S({x:0,y:paper.h}),b=W2S({x:paper.w,y:0});
  return{x:a.x,y:a.y,w:b.x-a.x,h:b.y-a.y,paper:paper};
}
function viewportRectScreen(vp){
  var a=W2S({x:vp.x,y:vp.y+vp.h}),b=W2S({x:vp.x+vp.w,y:vp.y});
  return{x:a.x,y:a.y,w:b.x-a.x,h:b.y-a.y};
}
function drawLayout(layout){
  layout=layout||activeLayout();
  var paper=paperSize(layout);
  ctx.fillStyle=printMode?"#ffffff":"#0b0f16";ctx.fillRect(0,0,CW,CH);
  var pr=paperRectScreen(layout);
  if(!printMode){
    ctx.save();ctx.shadowColor="rgba(0,0,0,.55)";ctx.shadowBlur=24;ctx.shadowOffsetY=8;
    ctx.fillStyle="#f8fafc";ctx.fillRect(pr.x,pr.y,pr.w,pr.h);ctx.restore();
  }else{
    ctx.fillStyle="#ffffff";ctx.fillRect(pr.x,pr.y,pr.w,pr.h);
  }
  ctx.save();ctx.beginPath();ctx.rect(pr.x,pr.y,pr.w,pr.h);ctx.clip();
  var paperView={cx:view.cx,cy:view.cy,scale:view.scale};
  layout.viewports.forEach(function(vp){
    var r=viewportRectScreen(vp);
    ctx.save();ctx.beginPath();ctx.rect(r.x,r.y,r.w,r.h);ctx.clip();
    ctx.fillStyle="#ffffff";ctx.fillRect(r.x,r.y,r.w,r.h);
    var keepView=view,keepPreview=layoutPreview,keepVp=printViewport,keepPaperPx=currentPaperPxPerMm;
    view=viewportView(vp,paperView);layoutPreview=true;printViewport=vp;
    currentPaperPxPerMm=paperView.scale;
    try{
      drawUnderlay();
      doc.entities.forEach(function(e){
        if(!vpLayerVisible(vp,e.layer))return;
        drawEntity(e,false);
      });
    }finally{
      view=keepView;layoutPreview=keepPreview;printViewport=keepVp;currentPaperPxPerMm=keepPaperPx;
    }
    ctx.restore();
    var selected=!printMode&&layout.activeViewportId===vp.id;
    ctx.save();
    ctx.strokeStyle=selected?"#f59e0b":"rgba(71,85,105,.75)";
    ctx.lineWidth=selected?2.4:1;
    if(selected)ctx.setLineDash([]);
    ctx.strokeRect(r.x,r.y,r.w,r.h);
    if(!printMode){
      ctx.fillStyle=selected?"rgba(69,48,8,.94)":"rgba(15,23,42,.88)";
      var label=vp.name+"　1:"+vp.scale+(vp.locked?"　🔒":"");
      ctx.font="700 12px 'Noto Sans JP',sans-serif";
      var tw=ctx.measureText(label).width;
      ctx.fillRect(r.x+5,r.y+5,tw+14,22);
      ctx.fillStyle=selected?"#fde68a":"#e2e8f0";ctx.fillText(label,r.x+12,r.y+20);
      if(selected&&!vp.locked){
        ctx.fillStyle="#f59e0b";ctx.strokeStyle="#0d1117";ctx.lineWidth=1.4;
        ctx.fillRect(r.x+r.w-9,r.y+r.h-9,18,18);ctx.strokeRect(r.x+r.w-9,r.y+r.h-9,18,18);
      }
    }
    ctx.restore();
  });
  if(layout.frame)drawLayoutFrame(layout,paper);
  ctx.restore();
  if(!printMode){
    ctx.strokeStyle="#475569";ctx.lineWidth=1;ctx.strokeRect(pr.x,pr.y,pr.w,pr.h);
  }
}
function drawLayoutFrame(layout,paper){
  var m=Math.max(0,layout.marginMm||0),px=view.scale;
  function P(x,y){return W2S({x:x,y:y});}
  var a=P(m,paper.h-m),b=P(paper.w-m,m);
  ctx.save();
  ctx.strokeStyle="#111111";ctx.lineWidth=Math.max(1,0.7*px);
  ctx.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);
  ctx.lineWidth=Math.max(0.7,0.35*px);
  var inset=2.5,a2=P(m+inset,paper.h-m-inset),b2=P(paper.w-m-inset,m+inset);
  ctx.strokeRect(a2.x,a2.y,b2.x-a2.x,b2.y-a2.y);
  /* 表題欄 */
  var tw=Math.min(170,Math.max(95,paper.w*0.42)),th=34;
  var t0=P(paper.w-m-tw,m+th),t1=P(paper.w-m,m);
  ctx.fillStyle="#ffffff";ctx.fillRect(t0.x,t0.y,t1.x-t0.x,t1.y-t0.y);
  ctx.strokeStyle="#111111";ctx.lineWidth=Math.max(0.8,0.45*px);
  ctx.strokeRect(t0.x,t0.y,t1.x-t0.x,t1.y-t0.y);
  [0.38,0.68].forEach(function(f){
    var y=t0.y+(t1.y-t0.y)*f;
    ctx.beginPath();ctx.moveTo(t0.x,y);ctx.lineTo(t1.x,y);ctx.stroke();
  });
  var vx=t0.x+(t1.x-t0.x)*0.68;
  ctx.beginPath();ctx.moveTo(vx,t0.y+(t1.y-t0.y)*0.68);ctx.lineTo(vx,t1.y);ctx.stroke();
  ctx.fillStyle="#111111";ctx.textAlign="left";
  ctx.font="700 "+Math.max(8,5.2*px)+"px 'Noto Sans JP',sans-serif";
  ctx.fillText(layout.titleSite||"",t0.x+3*px,t0.y+(t1.y-t0.y)*0.27);
  ctx.font="700 "+Math.max(8,5.8*px)+"px 'Noto Sans JP',sans-serif";
  ctx.fillText(layout.titleName||"",t0.x+3*px,t0.y+(t1.y-t0.y)*0.59);
  var scales=Array.from(new Set(layout.viewports.map(function(vp){return "1:"+vp.scale;}))).join(" / ");
  var dt=new Date(),date=layout.titleDate||
    (dt.getFullYear()+"-"+String(dt.getMonth()+1).padStart(2,"0")+"-"+String(dt.getDate()).padStart(2,"0"));
  ctx.font=Math.max(7,3.8*px)+"px 'Noto Sans JP',sans-serif";
  ctx.fillText("縮尺 "+scales+"　単位 mm",t0.x+3*px,t0.y+(t1.y-t0.y)*0.89);
  ctx.fillText((layout.titleNo?layout.titleNo+"　":"")+date,vx+3*px,t0.y+(t1.y-t0.y)*0.89);
  /* 方位 */
  var n=P(paper.w-m-14,paper.h-m-14),nr=Math.max(8,8*px);
  ctx.strokeStyle="#111111";ctx.lineWidth=Math.max(0.8,0.4*px);
  ctx.beginPath();ctx.arc(n.x,n.y,nr,0,Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.moveTo(n.x,n.y+nr*0.65);ctx.lineTo(n.x,n.y-nr*0.45);ctx.stroke();
  ctx.beginPath();ctx.moveTo(n.x,n.y-nr*0.85);ctx.lineTo(n.x-nr*0.28,n.y-nr*0.35);
  ctx.lineTo(n.x+nr*0.28,n.y-nr*0.35);ctx.closePath();ctx.fillStyle="#111111";ctx.fill();
  ctx.font="700 "+Math.max(8,4.5*px)+"px sans-serif";ctx.textAlign="center";
  ctx.fillText("N",n.x,n.y-nr-3);ctx.textAlign="left";
  /* 縮尺バー（先頭VP基準） */
  var vp=layout.viewports[0];
  if(vp){
    var modelLen=vp.scale>=500?50000:vp.scale>=200?20000:vp.scale>=100?10000:5000;
    var barMm=modelLen/vp.scale,seg=5,segMm=barMm/seg;
    var bx=m+8,by=m+8,s0=P(bx,by);
    ctx.font=Math.max(7,3.4*px)+"px 'Noto Sans JP',sans-serif";ctx.fillStyle="#111111";
    for(var i=0;i<seg;i++){
      var q0=P(bx+segMm*i,by),q1=P(bx+segMm*(i+1),by+2.2);
      if(i%2===0)ctx.fillRect(q0.x,q1.y,q1.x-q0.x,q0.y-q1.y);
      else{ctx.strokeStyle="#111111";ctx.strokeRect(q0.x,q1.y,q1.x-q0.x,q0.y-q1.y);}
    }
    ctx.fillText("0",s0.x-2,s0.y+11);
    ctx.fillText(Engine.fmt(modelLen)+" mm（1:"+vp.scale+"）",s0.x+barMm*px-34,s0.y+11);
  }
  ctx.restore();
}
function fitLayoutView(layout){
  layout=layout||activeLayout();
  var paper=paperSize(layout);
  view={cx:paper.w/2,cy:paper.h/2,
    scale:Math.min(CW/(paper.w*1.08),CH/(paper.h*1.08))};
  draw();
}
function switchSpace(space,layoutId,fit){
  normalizeLayoutData(doc);
  var oldSpace=isLayoutSpace()?"layout":"model";
  savedSpaceViews[oldSpace]={cx:view.cx,cy:view.cy,scale:view.scale};
  if(layoutId)doc.activeLayoutId=layoutId;
  doc.activeSpace=space==="layout"?"layout":"model";
  selection=[];draft=null;dragState=null;hoverSnap=null;hoverGuide=null;
  var saved=savedSpaceViews[doc.activeSpace];
  if(saved&&!fit)view={cx:saved.cx,cy:saved.cy,scale:saved.scale};
  if(doc.activeSpace==="layout"){
    if(!saved||fit)fitLayoutView(activeLayout());
    if(typeof setTool==="function")setTool("select");
    var hint=$("hint");
    if(hint)hint.innerHTML="<b>レイアウト図</b>：用紙・図面枠・表題欄・ビューポートを編集します。VPをドラッグで移動、右下グリップで拡縮。作図はモデル図へ戻ってください。";
  }else{
    if(!saved||fit){
      if(typeof zoomFit==="function")zoomFit();else draw();
    }else draw();
    if(typeof setTool==="function")setTool(tool||"select");
  }
  if(typeof buildSpaceTabs==="function")buildSpaceTabs();
  if(typeof refreshLayoutUI==="function")refreshLayoutUI();
  scheduleAutosave();draw();
}
function setStroke(e,selected){
  ctx.strokeStyle=selected?"#38bdf8":entColor(e);
  ctx.fillStyle=selected?"#38bdf8":entColor(e);
  ctx.lineWidth=(printMode||layoutPreview)&&currentPaperPxPerMm?
    Math.max(0.55,effPrintLw(e)*currentPaperPxPerMm*(selected?1.5:1)):
    Math.max(1,effLw(e)*2.2*(selected?1.5:1));
  var pat=ltDef(effLt(e))[2];
  if(pat&&pat.length)ctx.setLineDash(pat.map(function(v){return v*view.scale;}));
  else ctx.setLineDash([]);
}
function pathPts(pts,closed){
  ctx.beginPath();
  pts.forEach(function(p,i){var s=W2S(p);if(i===0)ctx.moveTo(s.x,s.y);else ctx.lineTo(s.x,s.y);});
  if(closed)ctx.closePath();
}
function drawSpecialLine(e,selected){
  /* 雲・ジグザグ・波・フェンス・二重線の線種表現 */
  var lt=effLt(e),pts=e.pts,closed=e.closed||e.type==="rect";
  var segs=Engine.entitySegments(e);
  setStroke(e,selected);
  segs.forEach(function(s){
    var a=s[0],b=s[1],L=Engine.dist(a,b),ang=Engine.angleOf(a,b);
    var step=lt==="cloud"?700:lt==="wave"?600:lt==="zigzag"?500:900;
    var n=Math.max(1,Math.round(L/step));
    ctx.beginPath();
    for(var i=0;i<=n;i++){
      var t=i/n,px=a.x+(b.x-a.x)*t,py=a.y+(b.y-a.y)*t;
      if(lt==="zigzag"&&i>0&&i<n){var off=(i%2?1:-1)*160;px+=Math.cos(ang+Math.PI/2)*off;py+=Math.sin(ang+Math.PI/2)*off;}
      var sp=W2S({x:px,y:py});
      if(lt==="cloud"&&i>0){
        var prev={x:a.x+(b.x-a.x)*(i-1)/n,y:a.y+(b.y-a.y)*(i-1)/n},ps=W2S(prev);
        var mx=(ps.x+sp.x)/2,my=(ps.y+sp.y)/2,r=Math.hypot(sp.x-ps.x,sp.y-ps.y)/2;
        ctx.arc(mx,my,r,Math.atan2(ps.y-my,ps.x-mx),Math.atan2(sp.y-my,sp.x-mx),false);
      }else if(lt==="wave"&&i>0){
        var pv={x:a.x+(b.x-a.x)*(i-1)/n,y:a.y+(b.y-a.y)*(i-1)/n},pp=W2S(pv);
        ctx.quadraticCurveTo((pp.x+sp.x)/2,(pp.y+sp.y)/2-14*view.scale*10,sp.x,sp.y);
      }else if(i===0)ctx.moveTo(sp.x,sp.y);else ctx.lineTo(sp.x,sp.y);
    }
    ctx.stroke();
    if(lt==="fence"){
      for(var k=1;k<n;k++){var fx=a.x+(b.x-a.x)*k/n,fy=a.y+(b.y-a.y)*k/n,fs=W2S({x:fx,y:fy}),r2=9;
        ctx.beginPath();ctx.moveTo(fs.x-r2,fs.y-r2);ctx.lineTo(fs.x+r2,fs.y+r2);
        ctx.moveTo(fs.x+r2,fs.y-r2);ctx.lineTo(fs.x-r2,fs.y+r2);ctx.stroke();}
    }
    if(lt==="double"){
      var nx=Math.cos(ang+Math.PI/2)*90,ny=Math.sin(ang+Math.PI/2)*90;
      [[nx,ny],[-nx,-ny]].forEach(function(o){
        var p1=W2S({x:a.x+o[0],y:a.y+o[1]}),p2=W2S({x:b.x+o[0],y:b.y+o[1]});
        ctx.beginPath();ctx.moveTo(p1.x,p1.y);ctx.lineTo(p2.x,p2.y);ctx.stroke();});
    }
  });
  ctx.setLineDash([]);
}
function resolveFields(text){
  if(text===null||text===undefined)return"";
  var layout=null,vp=null;
  try{layout=printLayoutOverride||activeLayout();vp=printViewport||activeViewport(layout);}catch(err){}
  var now=new Date();
  var date=now.getFullYear()+"-"+String(now.getMonth()+1).padStart(2,"0")+"-"+String(now.getDate()).padStart(2,"0");
  var bounds=modelBounds();
  var values={
    "図面名":doc.name||"","現場名":layout?layout.titleSite:"","表題":layout?layout.titleName:"",
    "図面番号":layout?layout.titleNo:"","レイアウト名":layout?layout.name:"",
    "用紙":layout?layout.paper+(layout.orientation==="portrait"?"縦":"横"):"",
    "縮尺":vp?"1:"+vp.scale:"","日付":date,"図形数":String(doc.entities.length),
    "レイヤー":doc.currentLayer||"","幅":Engine.fmt(bounds.maxx-bounds.minx),
    "高さ":Engine.fmt(bounds.maxy-bounds.miny),
    "drawing":doc.name||"","layout":layout?layout.name:"","scale":vp?"1:"+vp.scale:"",
    "date":date,"count":String(doc.entities.length),
    "DATE":formatWolfDate(now,"YYYY/MM/DD"),
    "日時":formatWolfDate(now,"YYYY/MM/DD HH:mm")
  };
  return String(text).replace(/\{([^{}]+)\}/g,function(all,key){
    key=key.trim();
    return Object.prototype.hasOwnProperty.call(values,key)?values[key]:all;
  });
}
function drawCenterMark(e,selected){
  var c=W2S(e.pts[0]),size=(e.size||900)*view.scale,gap=Math.min(8,size*0.18);
  ctx.strokeStyle=selected?"#38bdf8":entColor(e);ctx.lineWidth=Math.max(1,effLw(e)*2);
  ctx.setLineDash([]);
  [[-size,0,-gap,0],[gap,0,size,0],[0,-size,0,-gap],[0,gap,0,size]].forEach(function(q){
    ctx.beginPath();ctx.moveTo(c.x+q[0],c.y+q[1]);ctx.lineTo(c.x+q[2],c.y+q[3]);ctx.stroke();
  });
  ctx.beginPath();ctx.arc(c.x,c.y,Math.max(2,gap*0.45),0,Math.PI*2);ctx.stroke();
}
function drawCenterLine(e,selected){
  var a=e.pts[0],b=e.pts[1],ang=Engine.angleOf(a,b),ext=e.extension||600;
  var aa={x:a.x-Math.cos(ang)*ext,y:a.y-Math.sin(ang)*ext};
  var bb={x:b.x+Math.cos(ang)*ext,y:b.y+Math.sin(ang)*ext};
  var copy=Object.assign({},e,{pts:[aa,bb],lt:"center"});
  setStroke(copy,selected);pathPts(copy.pts,false);ctx.stroke();ctx.setLineDash([]);
  [a,b].forEach(function(pt){var s=W2S(pt);ctx.fillRect(s.x-2,s.y-2,4,4);});
}
function tableRows(e){
  return Array.isArray(e.rows)&&e.rows.length?e.rows:[["項目","数量"],["",""]];
}
function tableColWidths(e){
  var cols=Math.max.apply(null,tableRows(e).map(function(r){return r.length;}));
  var widths=[];
  for(var i=0;i<cols;i++)widths.push((e.colWidths&&e.colWidths[i])||e.colW||2400);
  return widths;
}
/* 表入力 v10: 数式・合計・配置。rows は入力値（数式文字列）を保持し、
   表示・印刷・DXF/SVG/CSV では計算結果を使う。eval は使わない安全な再帰下降パーサ。 */
function tableCellNumber(cell){
  var s=String(cell===null||cell===undefined?"":cell).trim().replace(/,/g,"").replace(/％/g,"%");
  var pct=s.endsWith("%");
  if(pct)s=s.slice(0,-1);
  if(!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s))return null;
  var n=parseFloat(s);
  return isFinite(n)?(pct?n/100:n):null;
}
function tableColName(c){
  var s="";c++;
  while(c>0){var m=(c-1)%26;s=String.fromCharCode(65+m)+s;c=Math.floor((c-1)/26);}
  return s;
}
function tableRefIndex(ref){
  var m=String(ref||"").toUpperCase().match(/^\$?([A-Z]+)\$?([1-9]\d*)$/);
  if(!m)return null;
  var c=0;
  for(var i=0;i<m[1].length;i++)c=c*26+(m[1].charCodeAt(i)-64);
  return{r:parseInt(m[2],10)-1,c:c-1};
}
function tableFormatNumber(n,decimals){
  if(!isFinite(n))return"#DIV/0!";
  var fixed=(decimals!==null&&decimals!==undefined&&decimals!==""&&isFinite(+decimals));
  var out=fixed?Number(n).toFixed(Math.max(0,Math.min(6,Math.round(+decimals)))):String(Math.round(n*1e6)/1e6);
  var parts=out.split(".");
  parts[0]=parts[0].replace(/\B(?=(\d{3})+(?!\d))/g,",");
  return parts.join(".");
}
function tableFormulaError(code){var e=new Error(code);e.tableCode=code;return e;}
function tableEvalCell(rows,r,c,seen,header){
  var raw=(rows[r]&&rows[r][c]!==undefined)?rows[r][c]:"";
  var text=String(raw===null||raw===undefined?"":raw);
  if(text.trim().charAt(0)!=="="){
    var n=tableCellNumber(text);
    return{value:n!==null?n:text,display:text,numeric:n!==null,formula:false};
  }
  var key=r+":"+c;
  if(seen[key])throw tableFormulaError("#CYCLE!");
  seen[key]=true;
  try{
    var value=tableEvalFormula(text.slice(1),rows,r,c,seen,header);
    return{value:value,display:value,numeric:typeof value==="number",formula:true};
  }finally{delete seen[key];}
}
function tableEvalFormula(src,rows,curR,curC,seen,header){
  var tokens=[],i=0;
  src=String(src||"");
  while(i<src.length){
    var ch=src[i];
    if(/\s/.test(ch)){i++;continue;}
    if(ch==='"'){
      var str="";i++;
      while(i<src.length){
        if(src[i]==='"'){if(src[i+1]==='"'){str+='"';i+=2;}else{i++;break;}}
        else str+=src[i++];
      }
      tokens.push({t:"str",v:str});continue;
    }
    var rest=src.slice(i);
    var num=rest.match(/^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?%?/);
    if(num){var nv=parseFloat(num[0]);if(num[0].endsWith("%"))nv/=100;
      tokens.push({t:"num",v:nv});i+=num[0].length;continue;}
    var word=rest.match(/^\$?[A-Za-z_][A-Za-z0-9_.$]*/);
    if(word){tokens.push({t:"word",v:word[0].toUpperCase()});i+=word[0].length;continue;}
    var two=rest.slice(0,2);
    if(["<=",">=","<>"].indexOf(two)>=0){tokens.push({t:"op",v:two});i+=2;continue;}
    if("+-*/%^(),:&=<>".indexOf(ch)>=0){tokens.push({t:"op",v:ch});i++;continue;}
    throw tableFormulaError("#VALUE!");
  }
  tokens.push({t:"end",v:""});
  var pos=0;
  function peek(){return tokens[pos];}
  function take(v){if(peek().v===v){pos++;return true;}return false;}
  function expect(v){if(!take(v))throw tableFormulaError("#VALUE!");}
  function truthy(v){return typeof v==="number"?v!==0:String(v).toUpperCase()==="TRUE";}
  function asNum(v){
    if(typeof v==="number")return v;
    if(typeof v==="boolean")return v?1:0;
    if(String(v).trim()==="")return 0;
    var n=tableCellNumber(v);
    if(n===null)throw tableFormulaError("#VALUE!");
    return n;
  }
  function cellValue(r,c){
    if(r<0||c<0||r>=rows.length||c>=Math.max.apply(null,rows.map(function(x){return x.length;})))
      throw tableFormulaError("#REF!");
    return tableEvalCell(rows,r,c,seen,header).value;
  }
  function rangeValues(a,b){
    var out=[];
    for(var r=Math.min(a.r,b.r);r<=Math.max(a.r,b.r);r++)
      for(var c=Math.min(a.c,b.c);c<=Math.max(a.c,b.c);c++){
        if(r===curR&&c===curC)throw tableFormulaError("#CYCLE!");
        out.push(cellValue(r,c));
      }
    return out;
  }
  function specialValues(kind){
    var out=[],start=header===false?0:1;
    if(kind==="COL"){
      for(var r=start;r<rows.length;r++)if(r!==curR)out.push(cellValue(r,curC));
    }else{
      var cols=Math.max.apply(null,rows.map(function(x){return x.length;}));
      for(var c=0;c<cols;c++)if(c!==curC)out.push(cellValue(curR,c));
    }
    return out;
  }
  function parseExpr(){return parseCompare();}
  function parseCompare(){
    var left=parseConcat();
    while(["=","<>","<",">","<=",">="].indexOf(peek().v)>=0){
      var op=tokens[pos++].v,right=parseConcat(),a=left,b=right;
      if(typeof a!=="number"||typeof b!=="number"){a=String(a);b=String(b);}
      left=(op==="="?a===b:op==="<>"?a!==b:op==="<"?a<b:op===">"?a>b:op==="<="?a<=b:a>=b)?1:0;
    }
    return left;
  }
  function parseConcat(){
    var left=parseAdd();
    while(take("&"))left=String(left)+String(parseAdd());
    return left;
  }
  function parseAdd(){
    var left=parseMul();
    while(peek().v==="+"||peek().v==="-"){
      var op=tokens[pos++].v,right=parseMul();
      left=op==="+"?asNum(left)+asNum(right):asNum(left)-asNum(right);
    }
    return left;
  }
  function parseMul(){
    var left=parsePow();
    while(["*","/","%"].indexOf(peek().v)>=0){
      var op=tokens[pos++].v,right=asNum(parsePow());
      if((op==="/"||op==="%")&&right===0)throw tableFormulaError("#DIV/0!");
      left=op==="*"?asNum(left)*right:op==="/"?asNum(left)/right:asNum(left)%right;
    }
    return left;
  }
  function parsePow(){
    var left=parseUnary();
    if(take("^"))left=Math.pow(asNum(left),asNum(parsePow()));
    return left;
  }
  function parseUnary(){
    if(take("+"))return asNum(parseUnary());
    if(take("-"))return -asNum(parseUnary());
    return parsePrimary();
  }
  function parsePrimary(){
    var tok=tokens[pos++];
    if(tok.t==="num"||tok.t==="str")return tok.v;
    if(tok.v==="("){var v=parseExpr();expect(")");return v;}
    if(tok.t!=="word")throw tableFormulaError("#VALUE!");
    var name=tok.v;
    if(name==="TRUE")return 1;
    if(name==="FALSE")return 0;
    if(peek().v==="("){
      pos++;
      if(name==="IF"){
        var cond=parseExpr();expect(",");
        /* 両分岐を構文解析するため一旦評価し、選ばれない側の数値エラーは無視する */
        var yes,yesErr=null,no,noErr=null;
        try{yes=parseExpr();}catch(e){yesErr=e;}
        expect(",");
        try{no=parseExpr();}catch(e){noErr=e;}
        expect(")");
        if(truthy(cond)){if(yesErr)throw yesErr;return yes;}
        if(noErr)throw noErr;return no;
      }
      var args=[],argIsRange=[];
      if(peek().v!==")"){
        while(true){
          var save=pos;
          var first=tokens[pos];
          if(first&&first.t==="word"&&(first.v==="COL"||first.v==="ROW")&&tokens[pos+1].v===")"){
            pos++;args.push(specialValues(first.v));argIsRange.push(true);
          }else if(first&&first.t==="word"&&tableRefIndex(first.v)&&tokens[pos+1].v===":"){
            var a=tableRefIndex(first.v);pos+=2;
            var second=tokens[pos++];
            var b=second&&tableRefIndex(second.v);
            if(!b)throw tableFormulaError("#REF!");
            args.push(rangeValues(a,b));argIsRange.push(true);
          }else{pos=save;args.push(parseExpr());argIsRange.push(false);}
          if(!take(","))break;
        }
      }
      expect(")");
      var flat=[];
      args.forEach(function(a,idx){
        if(argIsRange[idx])flat=flat.concat(a);else flat.push(a);});
      var nums=flat.map(function(v){return tableCellNumber(v);})
        .filter(function(v){return v!==null;});
      if(name==="SUM")return nums.reduce(function(a,b){return a+b;},0);
      if(name==="AVERAGE"||name==="AVG"){
        if(!nums.length)throw tableFormulaError("#DIV/0!");
        return nums.reduce(function(a,b){return a+b;},0)/nums.length;}
      if(name==="MIN")return nums.length?Math.min.apply(null,nums):0;
      if(name==="MAX")return nums.length?Math.max.apply(null,nums):0;
      if(name==="COUNT")return nums.length;
      if(name==="COUNTA")return flat.filter(function(v){return String(v).trim()!=="";}).length;
      if(name==="PRODUCT")return nums.reduce(function(a,b){return a*b;},1);
      if(name==="ROUND")return Math.round(asNum(args[0])*Math.pow(10,asNum(args[1]||0)))/
        Math.pow(10,asNum(args[1]||0));
      if(name==="ABS")return Math.abs(asNum(args[0]));
      if(name==="INT")return Math.floor(asNum(args[0]));
      if(name==="SQRT"){var sq=asNum(args[0]);if(sq<0)throw tableFormulaError("#VALUE!");return Math.sqrt(sq);}
      if(name==="POWER")return Math.pow(asNum(args[0]),asNum(args[1]));
      if(name==="MOD"){var d=asNum(args[1]);if(!d)throw tableFormulaError("#DIV/0!");return asNum(args[0])%d;}
      if(name==="LEN")return String(args[0]===undefined?"":args[0]).length;
      throw tableFormulaError("#NAME?");
    }
    var ref=tableRefIndex(name);
    if(ref)return cellValue(ref.r,ref.c);
    throw tableFormulaError("#NAME?");
  }
  var result=parseExpr();
  if(peek().t!=="end")throw tableFormulaError("#VALUE!");
  return result;
}
function tableComputedRows(e){
  var rows=tableRows(e);
  return rows.map(function(row,r){
    return row.map(function(cell,c){
      try{
        var out=tableEvalCell(rows,r,c,{},e.header);
        return typeof out.value==="number"&&out.formula?
          tableFormatNumber(out.value,e.decimals):String(out.display);
      }catch(err){return err.tableCode||"#VALUE!";}
    });
  });
}
function tableTotalsRow(e){
  var rows=tableComputedRows(e);
  var cols=Math.max.apply(null,rows.map(function(r){return r.length;}));
  var start=e.header===false?0:1;
  var out=[];
  for(var c=0;c<cols;c++){
    if(c===0){out.push("合計");continue;}
    var sum=0,found=false;
    for(var r=start;r<rows.length;r++){
      var n=tableCellNumber(rows[r][c]);
      if(n!==null){sum+=n;found=true;}
    }
    out.push(found?tableFormatNumber(sum,e.decimals):"");
  }
  return out;
}
function tableDisplayRows(e){
  var rows=tableComputedRows(e);
  return e.showTotals?rows.concat([tableTotalsRow(e)]):rows;
}
function tableCellAlign(e,r,c,display,isTotal){
  var a=e.aligns&&e.aligns[c];
  if(a==="left"||a==="center"||a==="right")return a;
  if(r===0&&e.header!==false)return"center";
  if(isTotal&&c===0)return"left";
  return tableCellNumber(display)!==null?"right":"left";
}
function drawTable(e,selected){
  var rows=tableDisplayRows(e),widths=tableColWidths(e),rowH=e.rowH||700;
  var origin=e.pts[0],totalW=widths.reduce(function(a,b){return a+b;},0),totalH=rowH*rows.length;
  var a=W2S(origin),b=W2S({x:origin.x+totalW,y:origin.y-totalH});
  var col=selected?"#38bdf8":entColor(e);
  ctx.save();
  ctx.fillStyle=(printMode||layoutPreview)?"#ffffff":"rgba(22,28,38,.92)";
  ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);
  if(e.header!==false&&rows.length){
    ctx.fillStyle=(printMode||layoutPreview)?"#e2e8f0":"rgba(56,189,248,.22)";
    ctx.fillRect(a.x,a.y,b.x-a.x,rowH*view.scale);
  }
  if(e.showTotals&&rows.length>1){
    ctx.fillStyle=(printMode||layoutPreview)?"#fef9c3":"rgba(250,204,21,.20)";
    ctx.fillRect(a.x,b.y-rowH*view.scale,b.x-a.x,rowH*view.scale);
  }
  ctx.strokeStyle=col;ctx.lineWidth=selected?2:Math.max(1,effLw(e)*2);ctx.setLineDash([]);
  ctx.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);
  var x=origin.x;
  widths.forEach(function(w,i){
    if(i>0){var sx=W2S({x:x,y:origin.y}).x;
      ctx.beginPath();ctx.moveTo(sx,a.y);ctx.lineTo(sx,b.y);ctx.stroke();}
    x+=w;
  });
  for(var r=1;r<rows.length;r++){
    var sy=W2S({x:origin.x,y:origin.y-rowH*r}).y;
    ctx.beginPath();ctx.moveTo(a.x,sy);ctx.lineTo(b.x,sy);ctx.stroke();
  }
  var fs=Math.max(9,(e.size||300)*view.scale);
  ctx.fillStyle=col;ctx.textBaseline="middle";
  rows.forEach(function(row,r){
    var cx=origin.x;
    row.forEach(function(cell,c){
      var w=widths[c]||2400;
      var cellA=W2S({x:cx,y:origin.y-rowH*r}),cellB=W2S({x:cx+w,y:origin.y-rowH*(r+1)});
      var isTotal=!!e.showTotals&&r===rows.length-1;
      var align=tableCellAlign(e,r,c,cell,isTotal);
      ctx.save();ctx.beginPath();
      ctx.rect(cellA.x,cellA.y,cellB.x-cellA.x,cellB.y-cellA.y);ctx.clip();
      ctx.font=(((r===0&&e.header!==false)||isTotal)?"700 ":"")+
        fs+"px 'Noto Sans JP',sans-serif";
      ctx.textAlign=align;
      var tx=align==="right"?cellB.x-8:align==="center"?(cellA.x+cellB.x)/2:cellA.x+8;
      var lines=String(resolveFields(cell)).split(/\r\n|\r|\n/);
      var lineH=Math.min(fs*1.25,(cellB.y-cellA.y)/Math.max(1,lines.length));
      lines.forEach(function(line,li){
        ctx.fillText(line,tx,(cellA.y+cellB.y)/2+(li-(lines.length-1)/2)*lineH);
      });
      ctx.restore();
      cx+=w;
    });
  });
  ctx.textAlign="left";ctx.textBaseline="alphabetic";
  ctx.restore();
}
/* ---- wolf-memo 付箋・日時スタンプ描画 ---- */
function wolfPrintMode(){
  if(!(printMode||layoutPreview))return "color";
  try{return printStyleFor(printLayoutOverride||activeLayout()).mode;}catch(err){return "color";}
}
function wolfWrapLines(text,maxW,fs){
  var out=[];
  String(text||"").split(/\r\n|\r|\n/).forEach(function(raw){
    if(raw===""){out.push("");return;}
    var line="";
    Array.from(raw).forEach(function(ch){
      if(line&&ctx.measureText(line+ch).width>maxW){out.push(line);line=ch;}
      else line+=ch;
    });
    out.push(line);
  });
  return out.length?out:[""];
}
function stickyPath(shape,x,y,w,h){
  var r=Math.min(18,w*0.08,h*0.12);
  ctx.beginPath();
  switch(shape){
    case "circle":ctx.ellipse(x+w/2,y+h/2,w/2,h/2,0,0,Math.PI*2);break;
    case "arch":
      ctx.moveTo(x,y+h);ctx.lineTo(x,y+w/2);
      ctx.arc(x+w/2,y+w/2,w/2,Math.PI,0);
      ctx.lineTo(x+w,y+h);ctx.closePath();break;
    case "arrow":{
      var ah=Math.min(h*0.5,w*0.28);
      ctx.moveTo(x,y);ctx.lineTo(x+w-ah,y);ctx.lineTo(x+w,y+h/2);
      ctx.lineTo(x+w-ah,y+h);ctx.lineTo(x,y+h);ctx.closePath();break;}
    case "bubble":{
      var tail=Math.min(26,h*0.22);
      ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);
      ctx.lineTo(x+w,y+h-tail-r);ctx.quadraticCurveTo(x+w,y+h-tail,x+w-r,y+h-tail);
      ctx.lineTo(x+w*0.62,y+h-tail);ctx.lineTo(x+w*0.5,y+h);ctx.lineTo(x+w*0.42,y+h-tail);
      ctx.lineTo(x+r,y+h-tail);ctx.quadraticCurveTo(x,y+h-tail,x,y+h-tail-r);
      ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();break;}
    case "ribbon":{
      var notch=Math.min(22,w*0.1);
      ctx.moveTo(x,y);ctx.lineTo(x+w,y);ctx.lineTo(x+w-notch,y+h/2);
      ctx.lineTo(x+w,y+h);ctx.lineTo(x,y+h);ctx.lineTo(x+notch,y+h/2);
      ctx.closePath();break;}
    case "hexagon":{
      var hx=Math.min(w*0.22,h*0.5);
      ctx.moveTo(x+hx,y);ctx.lineTo(x+w-hx,y);ctx.lineTo(x+w,y+h/2);
      ctx.lineTo(x+w-hx,y+h);ctx.lineTo(x+hx,y+h);ctx.lineTo(x,y+h/2);
      ctx.closePath();break;}
    case "dogear":{
      var fold=Math.min(34,w*0.2,h*0.3);
      ctx.moveTo(x,y);ctx.lineTo(x+w-fold,y);ctx.lineTo(x+w,y+fold);
      ctx.lineTo(x+w,y+h);ctx.lineTo(x,y+h);ctx.closePath();break;}
    case "wave":{
      var amp=Math.min(12,h*0.1),seg=6;
      ctx.moveTo(x,y+amp);
      for(var i=1;i<=seg;i++){
        var px=x+w*i/seg;
        ctx.quadraticCurveTo(x+w*(i-0.5)/seg,y+(i%2?0:amp*2),px,y+amp);
      }
      ctx.lineTo(x+w,y+h-amp);
      for(var j=seg-1;j>=0;j--){
        ctx.quadraticCurveTo(x+w*(j+0.5)/seg,y+h-(j%2?0:amp*2),x+w*j/seg,y+h-amp);
      }
      ctx.closePath();break;}
    case "rounded":
      if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);
      break;
    default:ctx.rect(x,y,w,h);
  }
}
function drawSticky(e,selected){
  var sz=wolfSize(e,3600,2400),preset=stickyPreset(e.stickyColor);
  var mode=wolfPrintMode();
  var bg=mode==="mono"?"#ffffff":mode==="gray"?"#e5e7eb":preset.bg;
  var border=selected?"#38bdf8":mode==="color"?preset.border:"#111111";
  var textCol=mode==="color"?preset.text:"#111111";
  var accent=mode==="color"?preset.accent:"#9ca3af";
  var c=W2S(e.pts[0]),W=sz.w*view.scale,H=sz.h*view.scale;
  ctx.save();ctx.translate(c.x,c.y);ctx.rotate(-(e.rot||0)*Math.PI/180);
  ctx.shadowColor="rgba(0,0,0,.35)";ctx.shadowBlur=printMode?0:8;ctx.shadowOffsetY=3;
  stickyPath(e.shape||"rounded",-W/2,-H/2,W,H);
  ctx.fillStyle=bg;ctx.fill();
  ctx.shadowColor="transparent";ctx.shadowBlur=0;ctx.shadowOffsetY=0;
  ctx.strokeStyle=border;ctx.lineWidth=selected?2.4:1.8;ctx.setLineDash([]);ctx.stroke();
  /* アクセント帯＋テープ */
  ctx.save();stickyPath(e.shape||"rounded",-W/2,-H/2,W,H);ctx.clip();
  ctx.fillStyle=accent;ctx.globalAlpha=0.85;
  ctx.fillRect(-W/2,-H/2,W,Math.max(5,H*0.09));ctx.globalAlpha=1;
  if(e.shape==="dogear"){
    var fold=Math.min(34,W*0.2,H*0.3);
    ctx.fillStyle=accent;ctx.beginPath();
    ctx.moveTo(W/2-fold,-H/2);ctx.lineTo(W/2,-H/2+fold);ctx.lineTo(W/2-fold,-H/2+fold);
    ctx.closePath();ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle="rgba(255,255,255,.55)";
  ctx.fillRect(-Math.min(46,W*0.2),-H/2-4,Math.min(92,W*0.4),10);
  /* 本文（折り返し・はみ出しは切る） */
  var fs=Math.max(9,(e.size||340)*view.scale);
  ctx.font="700 "+fs+"px 'Noto Sans JP',sans-serif";
  ctx.fillStyle=textCol;ctx.textAlign="center";ctx.textBaseline="middle";
  var padX=W*(e.shape==="circle"||e.shape==="hexagon"?0.2:0.1);
  var lines=wolfWrapLines(resolveFields(e.text||""),Math.max(30,W-padX*2),fs);
  var dateTxt=stickyDateText(e);
  var lineH=fs*1.35,maxLines=Math.max(1,Math.floor((H*0.72)/lineH));
  lines=lines.slice(0,maxLines);
  var totalH=lines.length*lineH+(dateTxt?fs*0.95:0);
  var ty=-totalH/2+lineH/2+H*0.04;
  lines.forEach(function(line){ctx.fillText(line,0,ty);ty+=lineH;});
  if(dateTxt){
    ctx.font="600 "+Math.max(8,fs*0.62)+"px 'Noto Sans JP',sans-serif";
    ctx.globalAlpha=0.8;ctx.fillText(dateTxt,0,ty+fs*0.1);ctx.globalAlpha=1;
  }
  ctx.textAlign="left";ctx.textBaseline="alphabetic";
  if(selected){ctx.strokeStyle="#38bdf8";ctx.setLineDash([4,3]);
    ctx.strokeRect(-W/2-5,-H/2-5,W+10,H+10);ctx.setLineDash([]);}
  ctx.restore();
}
function drawDateStamp(e,selected){
  var sz=wolfSize(e,2400,2400);
  var mode=wolfPrintMode();
  var col=selected?"#38bdf8":mode==="mono"?"#111111":
    mode==="gray"?grayColor(e.stampColor||"#dc2626"):(e.stampColor||"#dc2626");
  var c=W2S(e.pts[0]),W=sz.w*view.scale,H=sz.h*view.scale;
  var shape=e.shape||"double_circle";
  ctx.save();ctx.translate(c.x,c.y);ctx.rotate(-(e.rot||0)*Math.PI/180);
  ctx.strokeStyle=col;ctx.fillStyle=col;ctx.setLineDash([]);
  ctx.lineWidth=selected?3:Math.max(1.6,Math.min(W,H)*0.022);
  if(shape==="circle"||shape==="double_circle"){
    ctx.beginPath();ctx.ellipse(0,0,W/2,H/2,0,0,Math.PI*2);ctx.stroke();
    if(shape==="double_circle"){
      ctx.lineWidth=Math.max(1.2,ctx.lineWidth*0.65);
      ctx.beginPath();ctx.ellipse(0,0,W/2*0.88,H/2*0.88,0,0,Math.PI*2);ctx.stroke();
    }
  }else if(shape==="rect"||shape==="rounded_rect"){
    ctx.beginPath();
    if(shape==="rounded_rect"&&ctx.roundRect)
      ctx.roundRect(-W/2,-H/2,W,H,Math.min(20,W*0.1,H*0.16));
    else ctx.rect(-W/2,-H/2,W,H);
    ctx.stroke();
  }
  var lines=dateStampLines(e); /* 自動更新ONは描画時の現在日時 */
  var fs=Math.max(9,(e.size||320)*view.scale);
  ctx.textAlign="center";ctx.textBaseline="middle";
  /* 幅に収まるよう縮小 */
  var maxW=W*(shape==="circle"||shape==="double_circle"?0.78:0.88);
  lines.forEach(function(line){
    ctx.font="700 "+fs+"px 'Noto Sans JP',sans-serif";
    var tw=ctx.measureText(line).width;
    if(tw>maxW&&tw>0)fs=Math.max(7,fs*maxW/tw);
  });
  var lineH=fs*1.45,totalH=lines.length*lineH;
  var ty=-totalH/2+lineH/2;
  lines.forEach(function(line,i){
    ctx.font="700 "+fs+"px 'Noto Sans JP',sans-serif";
    ctx.fillText(line,0,ty);
    if(e.separator!==false&&shape!=="none"&&i<lines.length-1){
      var sy=ty+lineH/2;
      var halfW=(shape==="circle"||shape==="double_circle")?
        (W/2)*Math.sqrt(Math.max(0,1-Math.pow(sy/(H/2),2)))*0.92:W/2*0.92;
      ctx.lineWidth=Math.max(1,fs*0.045);
      ctx.beginPath();ctx.moveTo(-halfW,sy);ctx.lineTo(halfW,sy);ctx.stroke();
    }
    ty+=lineH;
  });
  ctx.textAlign="left";ctx.textBaseline="alphabetic";
  if(selected){ctx.strokeStyle="#38bdf8";ctx.setLineDash([4,3]);
    ctx.strokeRect(-W/2-5,-H/2-5,W+10,H+10);ctx.setLineDash([]);}
  ctx.restore();
}
function drawEntity(e,selected){
  ctx.save();
  if(e.type==="sticky"){drawSticky(e,selected);ctx.restore();return;}
  if(e.type==="dateStamp"){drawDateStamp(e,selected);ctx.restore();return;}
  if(e.type==="dim"){drawDim(e,selected);ctx.restore();return;}
  if(e.type==="hatch"){drawHatch(e,selected);ctx.restore();return;}
  if(e.type==="block"){drawBlock(e,selected);ctx.restore();return;}
  if(e.type==="centerMark"){drawCenterMark(e,selected);ctx.restore();return;}
  if(e.type==="centerLine"){drawCenterLine(e,selected);ctx.restore();return;}
  if(e.type==="table"){drawTable(e,selected);ctx.restore();return;}
  if(e.type==="text"){
    var s=W2S(e.pts[0]),fs=Math.max(9,(e.size||300)*view.scale);
    ctx.fillStyle=selected?"#38bdf8":entColor(e);
    ctx.font="700 "+fs+"px 'Noto Sans JP',sans-serif";
    ctx.fillText(resolveFields(e.text||""),s.x,s.y);
    if(selected){ctx.strokeStyle="#38bdf8";ctx.setLineDash([4,3]);
      ctx.strokeRect(s.x-3,s.y-fs,resolveFields(e.text||"").length*fs*0.62+6,fs+8);ctx.setLineDash([]);}
    ctx.restore();return;
  }
  if(e.type==="leader"){
    setStroke(e,selected);pathPts(e.pts,false);ctx.stroke();ctx.setLineDash([]);
    drawArrow(e.pts[0],Engine.angleOf(e.pts[1],e.pts[0]),e.arrow||"filled",e.arrowSize||300,selected?"#38bdf8":entColor(e));
    var ls=W2S(e.pts[2]),lfs=Math.max(9,(e.size||300)*view.scale);
    ctx.fillStyle=selected?"#38bdf8":entColor(e);ctx.font="700 "+lfs+"px 'Noto Sans JP',sans-serif";
    if(e.pts[2].x<e.pts[1].x){ctx.textAlign="right";ctx.fillText(resolveFields(e.text||""),ls.x-6,ls.y);ctx.textAlign="left";}
    else ctx.fillText(resolveFields(e.text||""),ls.x+6,ls.y);
    if(selected){ctx.strokeStyle="#f59e0b";ctx.setLineDash([4,3]);
      var tw2=ctx.measureText(resolveFields(e.text||"")).width;
      ctx.strokeRect(e.pts[2].x<e.pts[1].x?ls.x-tw2-10:ls.x+2,ls.y-lfs,tw2+8,lfs+8);ctx.setLineDash([]);}
    ctx.restore();return;
  }
  if(e.type==="circle"||e.type==="arc"){
    setStroke(e,selected);
    var c=W2S(e.pts[0]),r=e.r*view.scale;
    ctx.beginPath();
    if(e.type==="circle")ctx.arc(c.x,c.y,r,0,Math.PI*2);
    else ctx.arc(c.x,c.y,r,-e.a1,-e.a0,false);
    ctx.stroke();ctx.setLineDash([]);
    ctx.fillRect(c.x-2,c.y-2,4,4);
    ctx.restore();return;
  }
  if(e.type==="cloud"){
    var ce=Object.assign({},e,{lt:"cloud"});drawSpecialLine(ce,selected);ctx.restore();return;
  }
  if(["cloud","zigzag","wave","fence","double"].indexOf(effLt(e))>=0){drawSpecialLine(e,selected);ctx.restore();return;}
  setStroke(e,selected);
  pathPts(e.pts,e.closed||e.type==="rect");ctx.stroke();ctx.setLineDash([]);
  ctx.restore();
}
function drawArrow(tip,ang,kind,size,color){
  if(kind==="none")return;
  var s=W2S(tip),L=Math.max(7,size*view.scale);
  ctx.save();ctx.translate(s.x,s.y);ctx.rotate(-ang);
  ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=1.6;ctx.setLineDash([]);
  function tri(w,len,fill){ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-len,-w/2);ctx.lineTo(-len,w/2);ctx.closePath();
    if(fill)ctx.fill();else ctx.stroke();}
  switch(kind){
    case "filled":tri(L*0.34,L,true);break;
    case "open":ctx.beginPath();ctx.moveTo(-L,-L*0.2);ctx.lineTo(0,0);ctx.lineTo(-L,L*0.2);ctx.stroke();break;
    case "tick":case "archTick":ctx.lineWidth=2.4;ctx.beginPath();
      ctx.moveTo(-L*0.32,L*0.32);ctx.lineTo(L*0.32,-L*0.32);ctx.stroke();break;
    case "dot":ctx.beginPath();ctx.arc(0,0,L*0.22,0,Math.PI*2);ctx.fill();break;
    case "dotS":ctx.beginPath();ctx.arc(0,0,L*0.13,0,Math.PI*2);ctx.fill();break;
    case "right":ctx.beginPath();ctx.moveTo(-L,0);ctx.lineTo(0,0);ctx.lineTo(0,-L*0.6);ctx.stroke();break;
    case "fat":tri(L*0.62,L*0.8,true);break;
    case "slim":tri(L*0.16,L*1.5,true);break;
    case "both":tri(L*0.34,L,true);ctx.save();ctx.rotate(Math.PI);ctx.translate(-L*1.6,0);tri(L*0.34,L,true);ctx.restore();break;
    case "half":ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-L,-L*0.3);ctx.lineTo(-L,0);ctx.closePath();ctx.fill();break;
    case "wave":ctx.beginPath();ctx.moveTo(0,0);
      ctx.quadraticCurveTo(-L*0.4,-L*0.35,-L*0.7,0);ctx.quadraticCurveTo(-L,-L*0.35,-L*1.3,0);ctx.stroke();break;
    case "block":ctx.fillRect(-L,-L*0.2,L,L*0.4);break;
    case "cross":ctx.beginPath();ctx.moveTo(-L*0.3,-L*0.3);ctx.lineTo(L*0.3,L*0.3);
      ctx.moveTo(L*0.3,-L*0.3);ctx.lineTo(-L*0.3,L*0.3);ctx.stroke();break;
    default:tri(L*0.34,L,true);
  }
  ctx.restore();
}
function drawHatch(e,selected){
  var pts=e.pts,gap=e.hatchGap||300,kind=e.hatch||"diag45";
  ctx.save();
  pathPts(pts,true);ctx.clip();
  var b=Engine.bbox(e),col=selected?"#38bdf8":entColor(e);
  ctx.strokeStyle=col;ctx.fillStyle=col;
  ctx.lineWidth=kind==="danger"?3:1.2;ctx.setLineDash([]);
  var diag=Math.hypot(b.maxx-b.minx,b.maxy-b.miny)+gap*2,cx=(b.minx+b.maxx)/2,cy=(b.miny+b.maxy)/2;
  function lines(angle,g){
    var dx=Math.cos(angle),dy=Math.sin(angle),nx=-dy,ny=dx;
    for(var o=-diag;o<=diag;o+=g){
      var a=W2S({x:cx+nx*o-dx*diag,y:cy+ny*o-dy*diag}),bb=W2S({x:cx+nx*o+dx*diag,y:cy+ny*o+dy*diag});
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(bb.x,bb.y);ctx.stroke();
    }
  }
  function dots(g,r,off){
    for(var x=b.minx;x<=b.maxx;x+=g)for(var y=b.miny;y<=b.maxy;y+=g){
      var s=W2S({x:x+((Math.round(y/g)%2)?off:0),y:y});
      ctx.beginPath();ctx.arc(s.x,s.y,r,0,Math.PI*2);ctx.fill();
    }
  }
  switch(kind){
    case "diag45":lines(Math.PI/4,gap);break;
    case "diag135":lines(-Math.PI/4,gap);break;
    case "cross":lines(0,gap);lines(Math.PI/2,gap);break;
    case "horiz":lines(0,gap);break;
    case "vert":lines(Math.PI/2,gap);break;
    case "dots":dots(gap,1.8,gap/2);break;
    case "gravel":dots(gap,3.4,gap/2);dots(gap*1.7,2.2,gap/3);break;
    case "concrete":dots(gap,1.6,gap/2);
      for(var x=b.minx;x<=b.maxx;x+=gap*2)for(var y=b.miny;y<=b.maxy;y+=gap*2){
        var s2=W2S({x:x,y:y});ctx.beginPath();ctx.moveTo(s2.x,s2.y-6);ctx.lineTo(s2.x+6,s2.y+5);ctx.lineTo(s2.x-6,s2.y+5);ctx.closePath();ctx.stroke();}
      break;
    case "rc":lines(Math.PI/4,gap);dots(gap*1.4,2.6,gap/2);break;
    case "steel":lines(Math.PI/4,gap*0.45);break;
    case "wood":lines(0,gap*0.8);lines(0.06,gap*2.2);break;
    case "insul":
      for(var wy=b.miny;wy<=b.maxy;wy+=gap){ctx.beginPath();
        for(var wx=b.minx;wx<=b.maxx;wx+=gap/4){var ws=W2S({x:wx,y:wy+Math.sin(wx/gap*Math.PI*2)*gap*0.22});
          if(wx===b.minx)ctx.moveTo(ws.x,ws.y);else ctx.lineTo(ws.x,ws.y);}ctx.stroke();}
      break;
    case "waterproof":lines(0,gap*0.5);ctx.globalAlpha=0.25;pathPts(pts,true);ctx.fill();ctx.globalAlpha=1;break;
    case "slope":
      for(var sx=b.minx;sx<=b.maxx;sx+=gap){var s3=W2S({x:sx,y:b.maxy}),s4=W2S({x:sx+gap*0.5,y:b.maxy-gap});
        ctx.beginPath();ctx.moveTo(s3.x,s3.y);ctx.lineTo(s4.x,s4.y);ctx.stroke();}
      break;
    case "danger":lines(Math.PI/4,gap*1.1);break;
    default:lines(Math.PI/4,gap);
  }
  ctx.restore();
  ctx.save();setStroke(e,selected);pathPts(pts,true);ctx.stroke();ctx.setLineDash([]);ctx.restore();
}
function drawBlock(e,selected){
  var s=W2S(e.pts[0]),sc=blockScaleXY(e),sz=blockSizeMm(e);
  var col=selected?"#38bdf8":entColor(e);
  var custom=doc.customBlocks.filter(function(b){return b.id===e.blockId;})[0];
  var stamp=stampDef(e.blockId);
  var rot=(e.rot||0)*Math.PI/180;
  ctx.save();ctx.translate(s.x,s.y);ctx.rotate(-rot);
  var flipX=e.flipX?-1:1,flipY=e.flipY?-1:1;
  if(flipX<0||flipY<0)ctx.scale(flipX,flipY);
  if(stamp){
    var W=sz.w*view.scale,H=sz.h*view.scale;
    var cacheKey=stamp.id+((printMode||layoutPreview)?"|print":"|screen");
    var img=stampImgCache[cacheKey];
    if(!img){
      img=new Image();stampImgCache[cacheKey]=img;
      img.onload=function(){draw();};
      img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(displaySvg(stamp.svg));
    }
    if(img.complete&&img.naturalWidth){
      var psMode=(printMode||layoutPreview)?printStyleFor(printLayoutOverride||activeLayout()).mode:"color";
      if(psMode==="mono"&&ctx.filter!==undefined)ctx.filter="grayscale(1) contrast(1.25)";
      else if(psMode==="gray"&&ctx.filter!==undefined)ctx.filter="grayscale(1)";
      ctx.drawImage(img,-W/2,-H/2,W,H); /* 絵柄だけ表示（後ろの四角なし）・縦横個別拡縮 */
      if(ctx.filter!==undefined)ctx.filter="none";
    }
    if(!stamp.hideName){
      ctx.font="700 "+Math.max(10,Math.min(15,W*0.09))+"px 'Noto Sans JP',sans-serif";
      ctx.textAlign="center";ctx.fillStyle=(printMode||layoutPreview)?printStyleColor("#111111",printLayoutOverride||activeLayout()):col;
      ctx.save();ctx.scale(flipX,flipY);ctx.fillText(stamp.name,0,flipY*(H/2+14));ctx.restore();
      ctx.textAlign="left";
    }
    if(selected){ctx.strokeStyle="#38bdf8";ctx.setLineDash([4,3]);ctx.strokeRect(-W/2-4,-H/2-4,W+8,H+8);ctx.setLineDash([]);}
    ctx.restore();return;
  }
  ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=1.8;ctx.setLineDash([]);
  var rX=sz.w/2*view.scale,rY=sz.h/2*view.scale;
  if(custom){
    var ux=Math.cos(rot),uy=Math.sin(rot),vx=-Math.sin(rot),vy=Math.cos(rot);
    custom.entities.forEach(function(ce){
      if(ce.state&&e.visibilityState&&ce.state!==e.visibilityState)return;
      if(ce.state&&!e.visibilityState&&ce.state!=="標準")return;
      var moved=Engine.clone(ce);
      moved.pts=ce.pts.map(function(q){
        var lx=q.x*sc.x*flipX,ly=q.y*sc.y*flipY;
        return{x:e.pts[0].x+ux*lx+vx*ly,y:e.pts[0].y+uy*lx+vy*ly};});
      if(moved.r)moved.r*=Math.sqrt(sc.x*sc.y);
      if(moved.size)moved.size*=Math.sqrt(sc.x*sc.y);
      ctx.save();ctx.setTransform(DPR,0,0,DPR,0,0);drawEntity(moved,selected);ctx.restore();
    });
  }else{
    var def=blockDef(e.blockId),glyph=def?def[2]:"▦",name=def?def[1]:e.blockId;
    /* プレースホルダの三角・丸・四角は描かない。絵柄（グリフ）と名前だけ表示 */
    ctx.save();ctx.scale(sc.x,sc.y);
    var r0=620*view.scale;
    ctx.font=Math.max(13/Math.max(sc.x,sc.y),r0*0.85)+"px sans-serif";
    ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.fillText(glyph,0,1);
    ctx.restore();
    ctx.font="700 "+Math.max(10,Math.min(15,Math.max(rX,rY)*0.42))+"px 'Noto Sans JP',sans-serif";
    ctx.textAlign="center";ctx.textBaseline="alphabetic";
    ctx.save();ctx.scale(flipX,flipY);ctx.fillText(name,0,flipY*(rY+11));ctx.restore();
    ctx.textAlign="left";
  }
  if(selected){ctx.strokeStyle="#38bdf8";ctx.setLineDash([4,3]);
    ctx.strokeRect(-rX-4,-rY-4,(rX+4)*2,(rY+4)*2);ctx.setLineDash([]);}
  ctx.restore();
}
function drawDim(e,selected){
  var p=resolveDimPoints(e),col=selected?"#38bdf8":dimColor(e),t=e.dimType;
  var arrow=e.dimStyle==="tickStyle"?"tick":(e.arrow||"filled"),asz=e.arrowSize||320;
  ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=1.5;ctx.setLineDash([]);
  var big=e.dimStyle==="siteBig";
  var fs=big?30:Math.max(12,340*view.scale);
  if(e.dimStyle==="hand")ctx.font="700 "+fs+"px 'Segoe Print','Noto Sans JP',cursive";
  else ctx.font="700 "+fs+"px 'Noto Sans JP',sans-serif";
  function line(a,b){var sa=W2S(a),sb=W2S(b);ctx.beginPath();ctx.moveTo(sa.x,sa.y);ctx.lineTo(sb.x,sb.y);ctx.stroke();}
  function textAt(world,txt,align){
    var s=W2S(world);ctx.textAlign=align||"center";
    var w=ctx.measureText(txt).width;
    ctx.fillStyle=(printMode||layoutPreview)?"rgba(255,255,255,.88)":"rgba(16,21,29,.85)";
    ctx.fillRect(s.x-w/2-4,s.y-fs*0.85,w+8,fs*1.15);
    if(e.dimStyle==="boxed"){ctx.strokeStyle=col;ctx.strokeRect(s.x-w/2-6,s.y-fs*0.95,w+12,fs*1.35);}
    ctx.fillStyle=col;ctx.fillText(txt,s.x,s.y);
    ctx.textAlign="left";
    if(e.dimStyle==="cloudDim"){
      ctx.strokeStyle=col;ctx.beginPath();
      var rx=w/2+16,ry=fs*0.95,n=14;
      for(var i=0;i<=n;i++){var a=i/n*Math.PI*2;
        var px=s.x+Math.cos(a)*rx,py=s.y-fs*0.35+Math.sin(a)*ry;
        if(i===0)ctx.moveTo(px,py);else{var pa=(i-0.5)/n*Math.PI*2;
          ctx.quadraticCurveTo(s.x+Math.cos(pa)*(rx+7),s.y-fs*0.35+Math.sin(pa)*(ry+7),px,py);}}
      ctx.stroke();
    }
  }
  if(t==="radius"||t==="diameter"){
    var c=p[0],tip=p[1];
    if(t==="diameter"){var ang=Engine.angleOf(c,tip),r=e.r||Engine.dist(c,tip);
      var a1={x:c.x-r*Math.cos(ang),y:c.y-r*Math.sin(ang)},a2={x:c.x+r*Math.cos(ang),y:c.y+r*Math.sin(ang)};
      line(a1,a2);drawArrow(a2,ang,arrow,asz,col);drawArrow(a1,ang+Math.PI,arrow,asz,col);
      textAt({x:c.x,y:c.y+420},dimText(e));
    }else{line(c,tip);drawArrow(tip,Engine.angleOf(c,tip),arrow,asz,col);
      textAt(Engine.mid(c,tip),dimText(e));}
    return;
  }
  if(t==="angle"&&p[2]){
    line(p[1],p[0]);line(p[1],p[2]);
    var sc=W2S(p[1]),rr=Math.min(Engine.dist(p[1],p[0]),Engine.dist(p[1],p[2]))*0.55*view.scale;
    ctx.beginPath();ctx.arc(sc.x,sc.y,Math.max(18,rr),-Engine.angleOf(p[1],p[0]),-Engine.angleOf(p[1],p[2]),false);ctx.stroke();
    var ma=(Engine.angleOf(p[1],p[0])+Engine.angleOf(p[1],p[2]))/2;
    textAt({x:p[1].x+Math.cos(ma)*1400,y:p[1].y+Math.sin(ma)*1400},dimText(e));
    return;
  }
  if(t==="level"){
    var lp=p[0],off=p[1]||{x:lp.x+1800,y:lp.y};
    line(lp,{x:off.x,y:lp.y});
    var ts=W2S({x:off.x,y:lp.y});
    ctx.beginPath();ctx.moveTo(ts.x,ts.y);ctx.lineTo(ts.x-11,ts.y-16);ctx.lineTo(ts.x+11,ts.y-16);ctx.closePath();
    ctx.fillStyle=col;ctx.fill();
    textAt({x:off.x,y:lp.y+520},dimText(e));
    return;
  }
  if(t==="coord"){
    line(p[0],p[1]||{x:p[0].x+1600,y:p[0].y+1600});
    textAt(p[1]||{x:p[0].x+1600,y:p[0].y+1600},dimText(e));
    return;
  }
  if(t==="leaderDim"){
    line(p[0],p[1]);drawArrow(p[0],Engine.angleOf(p[1],p[0]),arrow,asz,col);
    textAt(p[1],dimText(e));return;
  }
  /* 線形系: p0,p1 が測定点、p2 が寸法線位置 */
  var off=p[2]||Engine.mid(p[0],p[1]);
  var d0,d1;
  if(t==="horiz"||t==="series"||t==="baseline"||t==="cumulative"||t==="equal"||t==="gridDim"){
    d0={x:p[0].x,y:off.y};d1={x:p[1].x,y:off.y};
  }else if(t==="vert"){d0={x:off.x,y:p[0].y};d1={x:off.x,y:p[1].y};}
  else{ /* parallel / slope / band / arclen */
    var ang2=Engine.angleOf(p[0],p[1]),nx=Math.cos(ang2+Math.PI/2),ny=Math.sin(ang2+Math.PI/2);
    var midp=Engine.mid(p[0],p[1]),dd=(off.x-midp.x)*nx+(off.y-midp.y)*ny;
    d0={x:p[0].x+nx*dd,y:p[0].y+ny*dd};d1={x:p[1].x+nx*dd,y:p[1].y+ny*dd};
  }
  if(t==="band"||e.dimStyle==="band"){
    ctx.save();ctx.globalAlpha=0.22;ctx.fillStyle=col;
    pathPts([p[0],p[1],d1,d0],true);ctx.fill();ctx.restore();
    ctx.strokeStyle=col;
  }
  /* 補助線 */
  ctx.save();ctx.globalAlpha=0.55;ctx.setLineDash([5,4]);
  line(p[0],d0);line(p[1],d1);ctx.restore();ctx.setLineDash([]);
  line(d0,d1);
  var dir=Engine.angleOf(d0,d1);
  if(e.dimStyle==="outside"){
    var ext=900;
    var o0={x:d0.x-Math.cos(dir)*ext,y:d0.y-Math.sin(dir)*ext};
    var o1={x:d1.x+Math.cos(dir)*ext,y:d1.y+Math.sin(dir)*ext};
    line(o0,d0);line(d1,o1);
    drawArrow(d0,dir+Math.PI,arrow,asz,col);drawArrow(d1,dir,arrow,asz,col);
    textAt({x:o1.x+Math.cos(dir)*700,y:o1.y+Math.sin(dir)*700},dimText(e));
  }else{
    drawArrow(d0,dir+Math.PI,arrow,asz,col);drawArrow(d1,dir,arrow,asz,col);
    textAt(Engine.mid(d0,d1),dimText(e));
  }
  if(t==="equal"){
    var n=e.count||5;
    for(var i=1;i<n;i++){var tp={x:d0.x+(d1.x-d0.x)*i/n,y:d0.y+(d1.y-d0.y)*i/n};
      var tsp=W2S(tp);ctx.beginPath();ctx.moveTo(tsp.x,tsp.y-9);ctx.lineTo(tsp.x,tsp.y+9);ctx.stroke();}
  }
  if(t==="gridDim"){
    [d0,d1].forEach(function(dp,idx){var sp=W2S(dp);
      ctx.beginPath();ctx.arc(sp.x,sp.y-24,13,0,Math.PI*2);ctx.stroke();
      ctx.font="700 13px sans-serif";ctx.textAlign="center";ctx.fillText(idx===0?"X1":"X2",sp.x,sp.y-19);ctx.textAlign="left";});
  }
  if(t==="cumulative"){
    var s0=W2S(d0);ctx.beginPath();ctx.arc(s0.x,s0.y,5,0,Math.PI*2);ctx.fill();
  }
}
function drawGrips(e){
  if(!e||!e.pts)return;
  ctx.save();
  if(e.type==="block"){
    blockGripPoints(e).forEach(function(g){
      var gs=W2S(g.point);
      ctx.fillStyle="#f59e0b";ctx.strokeStyle="#0d1117";ctx.lineWidth=1.4;
      ctx.fillRect(gs.x-7,gs.y-7,14,14);ctx.strokeRect(gs.x-7,gs.y-7,14,14);
    });
    var cs=W2S(e.pts[0]);
    ctx.fillStyle="#0d1117";ctx.strokeStyle="#38bdf8";ctx.lineWidth=1.8;
    ctx.fillRect(cs.x-6,cs.y-6,12,12);ctx.strokeRect(cs.x-6,cs.y-6,12,12);
    ctx.restore();return;
  }
  e.pts.forEach(function(p,i){
    if(e.type==="dim"&&i===2)return;
    var s=W2S(p);
    ctx.fillStyle="#0d1117";ctx.strokeStyle="#38bdf8";ctx.lineWidth=1.8;
    ctx.fillRect(s.x-6,s.y-6,12,12);ctx.strokeRect(s.x-6,s.y-6,12,12);
  });
  if(e.type==="circle"||e.type==="arc"){
    var s2=W2S({x:e.pts[0].x+e.r,y:e.pts[0].y});
    ctx.fillStyle="#f59e0b";ctx.fillRect(s2.x-6,s2.y-6,12,12);
  }
  ctx.restore();
}
function drawSnapMarker(snap){
  var s=W2S(snap.point);
  ctx.save();ctx.strokeStyle="#f59e0b";ctx.fillStyle="#f59e0b";ctx.lineWidth=2.2;
  var r=10;
  switch(snap.type){
    case "endpoint":ctx.strokeRect(s.x-r,s.y-r,r*2,r*2);break;
    case "midpoint":ctx.beginPath();ctx.moveTo(s.x,s.y-r-2);ctx.lineTo(s.x+r+2,s.y+r);ctx.lineTo(s.x-r-2,s.y+r);ctx.closePath();ctx.stroke();break;
    case "center":ctx.beginPath();ctx.arc(s.x,s.y,r,0,Math.PI*2);ctx.stroke();break;
    case "intersection":ctx.beginPath();ctx.moveTo(s.x-r,s.y-r);ctx.lineTo(s.x+r,s.y+r);
      ctx.moveTo(s.x+r,s.y-r);ctx.lineTo(s.x-r,s.y+r);ctx.stroke();break;
    case "quadrant":ctx.beginPath();ctx.moveTo(s.x,s.y-r-3);ctx.lineTo(s.x+r+3,s.y);ctx.lineTo(s.x,s.y+r+3);ctx.lineTo(s.x-r-3,s.y);ctx.closePath();ctx.stroke();break;
    case "perpendicular":ctx.beginPath();ctx.moveTo(s.x-r,s.y+r);ctx.lineTo(s.x-r,s.y-r);ctx.lineTo(s.x+r,s.y-r);
      ctx.moveTo(s.x-r,s.y);ctx.lineTo(s.x,s.y);ctx.lineTo(s.x,s.y-r);ctx.stroke();break;
    case "tangent":ctx.beginPath();ctx.arc(s.x,s.y,r*0.8,0,Math.PI*2);ctx.stroke();
      ctx.beginPath();ctx.moveTo(s.x-r-4,s.y-r*0.8);ctx.lineTo(s.x+r+4,s.y-r*0.8);ctx.stroke();break;
    default:ctx.beginPath();ctx.arc(s.x,s.y,4,0,Math.PI*2);ctx.fill();
  }
  ctx.font="700 12px 'Noto Sans JP',sans-serif";
  var label=SNAP_LABELS[snap.type]||snap.type;
  var w=ctx.measureText(label).width;
  ctx.fillStyle="rgba(69,48,8,.92)";ctx.fillRect(s.x+14,s.y-24,w+12,20);
  ctx.fillStyle="#fde68a";ctx.fillText(label,s.x+20,s.y-9);
  ctx.restore();
}

function drawGuideLines(g){
  if(!g||!g.guides)return;
  ctx.save();
  g.guides.forEach(function(ln){
    var a=W2S(ln.point),b=W2S(g.point);
    ctx.strokeStyle=ln.kind==="直角"?"rgba(52,211,153,.85)":"rgba(245,158,11,.85)";
    ctx.lineWidth=1.2;ctx.setLineDash([8,5]);
    /* ガイド線は画面全体へ延長 */
    var dx=ln.dir.x,dy=-ln.dir.y,L=Math.hypot(dx,dy)||1;dx/=L;dy/=L;
    var R=Math.hypot(CW,CH);
    ctx.beginPath();ctx.moveTo(a.x-dx*R,a.y-dy*R);ctx.lineTo(a.x+dx*R,a.y+dy*R);ctx.stroke();
    ctx.setLineDash([]);
    /* 基準点（端点・中点・中心）マーカー */
    ctx.strokeStyle="#f59e0b";ctx.lineWidth=1.8;
    var rt=ln.ref&&ln.ref.type;
    if(rt==="midpoint"){ctx.beginPath();ctx.moveTo(a.x,a.y-9);ctx.lineTo(a.x+9,a.y+7);ctx.lineTo(a.x-9,a.y+7);ctx.closePath();ctx.stroke();}
    else if(rt==="center"){ctx.beginPath();ctx.arc(a.x,a.y,8,0,Math.PI*2);ctx.stroke();}
    else ctx.strokeRect(a.x-8,a.y-8,16,16);
    /* 直角マーカー */
    if(ln.kind==="直角"){
      var ux=dx,uy=dy,vx=-uy,vy=ux,sz=15;
      ctx.strokeStyle="#34d399";ctx.beginPath();
      ctx.moveTo(b.x+ux*sz,b.y+uy*sz);ctx.lineTo(b.x+(ux+vx)*sz,b.y+(uy+vy)*sz);ctx.lineTo(b.x+vx*sz,b.y+vy*sz);ctx.stroke();
    }
  });
  var s=W2S(g.point);
  ctx.strokeStyle="#f59e0b";ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(s.x-11,s.y);ctx.lineTo(s.x+11,s.y);ctx.moveTo(s.x,s.y-11);ctx.lineTo(s.x,s.y+11);ctx.stroke();
  var names=g.guides.map(function(ln){
    var rt=ln.ref&&ln.ref.type;
    return (rt==="midpoint"?"中点":rt==="center"?"中心":"端点")+ln.kind;}).join("×");
  ctx.font="700 12px 'Noto Sans JP',sans-serif";
  var label=(g.kind==="ガイド交点"?"ガイド交点（"+names+"）":names+"ガイド");
  var w=ctx.measureText(label).width;
  ctx.fillStyle="rgba(69,48,8,.92)";ctx.fillRect(s.x+14,s.y+8,w+12,20);
  ctx.fillStyle="#fde68a";ctx.fillText(label,s.x+20,s.y+23);
  ctx.restore();
}
function drawWindowRect(){
  var a=dragState.startScreen,b=dragState.curScreen;
  var crossing=b.x<a.x;
  ctx.save();
  ctx.fillStyle=crossing?"rgba(52,211,153,.14)":"rgba(56,189,248,.14)";
  ctx.strokeStyle=crossing?"#34d399":"#38bdf8";ctx.lineWidth=1.4;
  if(crossing)ctx.setLineDash([6,4]);
  ctx.fillRect(Math.min(a.x,b.x),Math.min(a.y,b.y),Math.abs(b.x-a.x),Math.abs(b.y-a.y));
  ctx.strokeRect(Math.min(a.x,b.x),Math.min(a.y,b.y),Math.abs(b.x-a.x),Math.abs(b.y-a.y));
  ctx.setLineDash([]);ctx.font="700 12px 'Noto Sans JP',sans-serif";ctx.fillStyle=crossing?"#34d399":"#38bdf8";
  ctx.fillText(crossing?"交差選択":"窓選択",Math.min(a.x,b.x)+6,Math.min(a.y,b.y)+17);
  ctx.restore();
}
function drawCrosshair(){
  if(tool==="pan")return;
  var s=W2S(cursorWorld);
  ctx.save();ctx.strokeStyle="rgba(34,211,238,.35)";ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(s.x-18,s.y);ctx.lineTo(s.x+18,s.y);
  ctx.moveTo(s.x,s.y-18);ctx.lineTo(s.x,s.y+18);ctx.stroke();
  ctx.restore();
}
function drawDraft(){
  ctx.save();
  var pts=draft.pts.slice();
  if(draft.preview)pts.push(draft.preview);
  ctx.strokeStyle="#22d3ee";ctx.fillStyle="#22d3ee";ctx.lineWidth=2;ctx.setLineDash([7,5]);
  if(draft.kind==="circle"&&pts.length>=2){
    var c=W2S(pts[0]);ctx.beginPath();ctx.arc(c.x,c.y,Engine.dist(pts[0],pts[1])*view.scale,0,Math.PI*2);ctx.stroke();
    labelAt(pts[1],"R "+Engine.fmt(Engine.dist(pts[0],pts[1]))+" mm");
  }else if(draft.kind==="rect"&&pts.length>=2){
    var a=pts[0],b=pts[1];
    pathPts([a,{x:b.x,y:a.y},b,{x:a.x,y:b.y}],true);ctx.stroke();
    labelAt(b,Engine.fmt(Math.abs(b.x-a.x))+" × "+Engine.fmt(Math.abs(b.y-a.y))+" mm");
  }else if(pts.length>=2){
    pathPts(pts,false);ctx.stroke();
    var last=draft.pts[draft.pts.length-1],pv=draft.preview;
    if(pv&&last){
      var L=Engine.dist(last,pv),deg=Engine.angleOf(last,pv)*180/Math.PI;
      labelAt(pv,Engine.fmt(L)+" mm / "+deg.toFixed(1)+"°");
    }
    if(draft.pts.length>1)labelAt(draft.pts[0],"合計 "+Engine.fmt(Engine.polyLength(draft.pts,false))+" mm",-26);
  }
  ctx.setLineDash([]);
  /* 直角・水平垂直ガイド線（支点＝直前点・始点を通る） */
  var gg=document.getElementById("guideSnap");
  if(gg&&gg.checked&&["poly","cloud","hatchTool","line","leader"].indexOf(draft.kind)>=0){
    ctx.strokeStyle="rgba(245,158,11,.55)";ctx.lineWidth=1;ctx.setLineDash([3,6]);
    var refs2=[draft.pts[draft.pts.length-1]];
    if(draft.pts.length>1)refs2.push(draft.pts[0]);
    refs2.forEach(function(r){var s2=W2S(r);ctx.beginPath();
      ctx.moveTo(0,s2.y);ctx.lineTo(CW,s2.y);ctx.moveTo(s2.x,0);ctx.lineTo(s2.x,CH);ctx.stroke();});
    ctx.setLineDash([]);
    if(draft.preview&&draft.pts.length>=2){
      var a3=draft.pts[draft.pts.length-2],b3=draft.pts[draft.pts.length-1],pv3=draft.preview;
      var v1={x:a3.x-b3.x,y:a3.y-b3.y},v2={x:pv3.x-b3.x,y:pv3.y-b3.y};
      var l1=Math.hypot(v1.x,v1.y),l2=Math.hypot(v2.x,v2.y);
      if(l1>1&&l2>1&&Math.abs((v1.x*v2.x+v1.y*v2.y)/(l1*l2))<0.02){
        var bs=W2S(b3),u1={x:v1.x/l1,y:-v1.y/l1},u2={x:v2.x/l2,y:-v2.y/l2},sz=16;
        ctx.strokeStyle="#f59e0b";ctx.lineWidth=1.6;ctx.beginPath();
        ctx.moveTo(bs.x+u1.x*sz,bs.y+u1.y*sz);
        ctx.lineTo(bs.x+(u1.x+u2.x)*sz,bs.y+(u1.y+u2.y)*sz);
        ctx.lineTo(bs.x+u2.x*sz,bs.y+u2.y*sz);ctx.stroke();
        labelAt(b3,"直角",-44);
      }
    }
  }
  draft.pts.forEach(function(p){var s=W2S(p);ctx.fillRect(s.x-4,s.y-4,8,8);});
  ctx.restore();
}
function labelAt(world,txt,dy){
  var s=W2S(world);ctx.font="600 13px 'IBM Plex Mono',monospace";
  var w=ctx.measureText(txt).width;
  ctx.fillStyle="rgba(13,17,23,.9)";ctx.fillRect(s.x+12,s.y-24+(dy||0),w+12,21);
  ctx.fillStyle="#a5f3fc";ctx.fillText(txt,s.x+18,s.y-9+(dy||0));
}
function updateStatus(){
  $("stX").textContent=Engine.fmt(cursorWorld.x);
  $("stY").textContent=Engine.fmt(cursorWorld.y);
  $("stSnap").textContent=hoverSnap?(SNAP_LABELS[hoverSnap.type]||hoverSnap.type):(hoverGuide?hoverGuide.kind+"ガイド":"—");
  $("stZoom").textContent=view.scale>=1?view.scale.toFixed(2)+" px/mm":(1/view.scale).toFixed(0)+" mm/px";
  $("stCount").textContent=doc.entities.length;
  var sp=$("stSpace");if(sp)sp.textContent=isLayoutSpace()?("レイアウト："+activeLayout().name):"モデル図";
  $("stSel").textContent=selection.length;
}
