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
function emptyDoc(){return{version:1,unit:"mm",name:"無題図面",layers:Engine.clone(DEFAULT_LAYERS),currentLayer:"新設",
  entities:[],customBlocks:[],underlay:null};}
var doc=emptyDoc();
var view={cx:9000,cy:4500,scale:0.045};
var tool="select", selection=[], draft=null, dragState=null, hoverSnap=null, hoverGuide=null, trackingRefs=[], cursorWorld={x:0,y:0};
var snapEnabled={endpoint:true,center:true,intersection:true,midpoint:true,quadrant:true,perpendicular:true,tangent:true,nearest:false,grid:false};
var SNAP_LABELS={endpoint:"端点",center:"中心",intersection:"交点",midpoint:"中点",quadrant:"四半円",perpendicular:"垂線",tangent:"接線",nearest:"近接",grid:"グリッド"};
var undoStack=[],redoStack=[], underlayImg=null;
var defaults={color:null,lt:null,lw:null,hatch:"diag45",hatchGap:300,arrow:"filled",arrowSize:320,
  dimType:"horiz",dimStyle:"std",blockId:"cone",blockScale:1,blockScaleX:1,blockScaleY:1,blockKeepAspect:true,blockRot:0,textSize:300};
var TOOLS=[
 ["作図",[["select","選択","V"],["pan","画面移動","H"],["line","直線","L"],["poly","連続線","PL"],["rect","矩形","REC"],
   ["circle","円","C"],["arc","円弧(3点)","A"],["text","文字","T"],["leader","引出線","LE"],["cloud","雲マーク","REV"],
   ["hatchTool","ハッチ範囲","HAT"],["blockTool","ブロック","B"],["dimTool","寸法","DIM"]]],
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
 trimNote:"<b>トリム</b>：試作では分割（BR）＋削除で代替してください。交点スナップで切断位置を正確に取れます。本格トリムは組み込み段階で追加予定です。"
};
function layerOf(name){return doc.layers.filter(function(l){return l.name===name;})[0]||doc.layers[0];}
var printMode=false;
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
function printColor(c){return printMode?toPrintColor(c):toScreenColor(c);}
/* 白黒スタンプSVGの画面表示: 黒線→明色、白塗り→暗色地（印刷時は元のまま黒・白） */
function screenSvg(svg){
  if(!/#111111|#000000/i.test(svg))return svg;
  return svg.replace(/fill="#ffffff"/gi,'fill="#232f42"')
    .replace(/#111111/gi,"#e8edf5").replace(/#000000/gi,"#e8edf5");
}
function displaySvg(svg){return printMode?svg:screenSvg(svg);}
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
function dimColor(e){return DIM_STYLE_COLORS[e.dimStyle]||e.color||layerOf(e.layer).color;}

function pushUndo(){
  undoStack.push(JSON.stringify(doc));
  if(undoStack.length>100)undoStack.shift();
  redoStack=[];
  updateUndoBtns();scheduleAutosave();
}
function restoreDoc(json){
  doc=JSON.parse(json);selection=[];draft=null;
  loadUnderlayImage();refreshAll();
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
  d.currentLayer="新設";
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
  ctx.fillStyle=printMode?"#ffffff":"#10151d";ctx.fillRect(0,0,CW,CH);
  if(!printMode)drawGrid();
  drawUnderlay();drawFrame();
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
  ctx.strokeStyle="#f59e0b";ctx.setLineDash([6,4]);ctx.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);ctx.setLineDash([]);
}
function drawFrame(){
  if(!printMode&&!$("frameOn").checked)return;
  var sizes={A4:[297,210],A3:[420,297],A2:[594,420]},sz=sizes[$("frameSize").value],sc=+$("frameScale").value;
  var W=sz[0]*sc,H=sz[1]*sc,m=10*sc;
  var a=W2S({x:0,y:H}),b=W2S({x:W,y:0});
  ctx.strokeStyle=printMode?"#111111":"#e8edf5";ctx.lineWidth=printMode?3:1.6;ctx.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);
  var c=W2S({x:m,y:H-m}),d2=W2S({x:W-m,y:m});
  ctx.lineWidth=1;ctx.strokeRect(c.x,c.y,d2.x-c.x,d2.y-c.y);
  /* 表題欄 */
  var tw=170*sc,th=42*sc,t0=W2S({x:W-m-tw,y:m+th}),t1=W2S({x:W-m,y:m});
  ctx.fillStyle=printMode?"#ffffff":"rgba(22,28,38,.92)";ctx.fillRect(t0.x,t0.y,t1.x-t0.x,t1.y-t0.y);
  ctx.strokeStyle=printMode?"#111111":"#e8edf5";ctx.strokeRect(t0.x,t0.y,t1.x-t0.x,t1.y-t0.y);
  ctx.beginPath();ctx.moveTo(t0.x,(t0.y+t1.y)/2);ctx.lineTo(t1.x,(t0.y+t1.y)/2);ctx.stroke();
  ctx.fillStyle=printMode?"#111111":"#e8edf5";ctx.font="700 "+Math.max(11,7*sc*view.scale)+"px 'Noto Sans JP',sans-serif";
  ctx.fillText($("titleSite").value||"",t0.x+8,t0.y+(t1.y-t0.y)*0.34);
  ctx.font=Math.max(10,5.5*sc*view.scale)+"px 'Noto Sans JP',sans-serif";
  var dt=new Date();
  ctx.fillText(($("titleName").value||"")+"　縮尺 1:"+sc+"　単位 mm　"+dt.getFullYear()+"-"+(dt.getMonth()+1)+"-"+dt.getDate(),
    t0.x+8,t0.y+(t1.y-t0.y)*0.82);
  /* 方位・縮尺バー */
  var n0=W2S({x:W-m-28*sc,y:H-m-10*sc});
  ctx.strokeStyle=printMode?"#111111":"#e8edf5";ctx.beginPath();ctx.arc(n0.x,n0.y,10*sc*view.scale,0,Math.PI*2);ctx.stroke();
  ctx.fillStyle=printMode?"#111111":"#e8edf5";ctx.font="700 13px sans-serif";ctx.textAlign="center";
  ctx.fillText("N",n0.x,n0.y-4*sc*view.scale);ctx.textAlign="left";
  ctx.beginPath();ctx.moveTo(n0.x,n0.y+7*sc*view.scale);ctx.lineTo(n0.x,n0.y-2*sc*view.scale);ctx.stroke();
}
function setStroke(e,selected){
  ctx.strokeStyle=selected?"#38bdf8":entColor(e);
  ctx.fillStyle=selected?"#38bdf8":entColor(e);
  ctx.lineWidth=Math.max(1,effLw(e)*2.2*(selected?1.5:1));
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
function drawEntity(e,selected){
  ctx.save();
  if(e.type==="dim"){drawDim(e,selected);ctx.restore();return;}
  if(e.type==="hatch"){drawHatch(e,selected);ctx.restore();return;}
  if(e.type==="block"){drawBlock(e,selected);ctx.restore();return;}
  if(e.type==="text"){
    var s=W2S(e.pts[0]),fs=Math.max(9,(e.size||300)*view.scale);
    ctx.fillStyle=selected?"#38bdf8":entColor(e);
    ctx.font="700 "+fs+"px 'Noto Sans JP',sans-serif";
    ctx.fillText(e.text||"",s.x,s.y);
    if(selected){ctx.strokeStyle="#38bdf8";ctx.setLineDash([4,3]);
      ctx.strokeRect(s.x-3,s.y-fs,(e.text||"").length*fs*0.62+6,fs+8);ctx.setLineDash([]);}
    ctx.restore();return;
  }
  if(e.type==="leader"){
    setStroke(e,selected);pathPts(e.pts,false);ctx.stroke();ctx.setLineDash([]);
    drawArrow(e.pts[0],Engine.angleOf(e.pts[1],e.pts[0]),e.arrow||"filled",e.arrowSize||300,selected?"#38bdf8":entColor(e));
    var ls=W2S(e.pts[2]),lfs=Math.max(9,(e.size||300)*view.scale);
    ctx.fillStyle=selected?"#38bdf8":entColor(e);ctx.font="700 "+lfs+"px 'Noto Sans JP',sans-serif";
    if(e.pts[2].x<e.pts[1].x){ctx.textAlign="right";ctx.fillText(e.text||"",ls.x-6,ls.y);ctx.textAlign="left";}
    else ctx.fillText(e.text||"",ls.x+6,ls.y);
    if(selected){ctx.strokeStyle="#f59e0b";ctx.setLineDash([4,3]);
      var tw2=ctx.measureText(e.text||"").width;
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
  if(stamp){
    var W=sz.w*view.scale,H=sz.h*view.scale;
    var cacheKey=stamp.id+(printMode?"|print":"|screen");
    var img=stampImgCache[cacheKey];
    if(!img){
      img=new Image();stampImgCache[cacheKey]=img;
      img.onload=function(){draw();};
      img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(displaySvg(stamp.svg));
    }
    if(img.complete&&img.naturalWidth){
      ctx.drawImage(img,-W/2,-H/2,W,H); /* 絵柄だけ表示（後ろの四角なし）・縦横個別拡縮 */
    }
    if(!stamp.hideName){
      ctx.font="700 "+Math.max(10,Math.min(15,W*0.09))+"px 'Noto Sans JP',sans-serif";
      ctx.textAlign="center";ctx.fillStyle=printMode?"#111111":col;
      ctx.fillText(stamp.name,0,H/2+14);ctx.textAlign="left";
    }
    if(selected){ctx.strokeStyle="#38bdf8";ctx.setLineDash([4,3]);ctx.strokeRect(-W/2-4,-H/2-4,W+8,H+8);ctx.setLineDash([]);}
    ctx.restore();return;
  }
  ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=1.8;ctx.setLineDash([]);
  var rX=sz.w/2*view.scale,rY=sz.h/2*view.scale;
  if(custom){
    var ux=Math.cos(rot),uy=Math.sin(rot),vx=-Math.sin(rot),vy=Math.cos(rot);
    custom.entities.forEach(function(ce){
      var moved=Engine.clone(ce);
      moved.pts=ce.pts.map(function(q){
        var lx=q.x*sc.x,ly=q.y*sc.y;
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
    ctx.fillText(name,0,rY+11);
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
    ctx.fillStyle="rgba(16,21,29,.85)";ctx.fillRect(s.x-w/2-4,s.y-fs*0.85,w+8,fs*1.15);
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
  $("stSel").textContent=selection.length;
}
