/* ④操作（ポインタ・作図・編集） */
"use strict";
/* ---------- ④ 操作（ポインタ・作図・編集） ---------- */
var pointers=new Map(), pinchState=null, spaceDown=false;
function canvasPos(ev){var r=cv.getBoundingClientRect();return{x:ev.clientX-r.left,y:ev.clientY-r.top};}
function snapTolMm(){return 16/view.scale;}
function currentFrom(){
  if(draft&&draft.pts.length)return draft.pts[draft.pts.length-1];
  return null;
}
function applyOrthoAngle(p,from){
  if(!from)return p;
  if($("ortho").checked){
    if(Math.abs(p.x-from.x)>Math.abs(p.y-from.y))return{x:p.x,y:from.y};
    return{x:from.x,y:p.y};
  }
  if($("angleSnap").checked){
    var L=Engine.dist(from,p);if(L<1)return p;
    var a=Engine.angleOf(from,p),step=Math.PI/12;
    var snapped=Math.round(a/step)*step;
    if(Math.abs(snapped-a)<0.045)return{x:from.x+L*Math.cos(snapped),y:from.y+L*Math.sin(snapped)};
  }
  return p;
}
function acquireTrackingRef(snap){
  /* 端点・中点・中心に近づいたらガイド基準として取得（AutoCADのトラッキング相当、最大6点） */
  if(!snap||["endpoint","midpoint","center"].indexOf(snap.type)<0)return;
  var refs=Engine.guideRefsFromEntities(visibleEntities());
  var hit=refs.filter(function(r){return r.type===snap.type&&Engine.dist(r.point,snap.point)<1;});
  if(!hit.length)hit=[{point:snap.point,type:snap.type,dir:null,id:snap.ref&&snap.ref.id}];
  hit.forEach(function(r){
    trackingRefs=trackingRefs.filter(function(x){
      return !(x.type===r.type&&Engine.dist(x.point,r.point)<1);});
    trackingRefs.push(r);
  });
  while(trackingRefs.length>6)trackingRefs.shift();
}
function guideSnapPoint(w){
  /* 端点・中点ガイド: 取得済み基準点／選択図形の端点・中点／作図中の支点を通る
     水平・垂直・直角（区間に垂直）ガイド線へ吸着。ガイド交点も拾う。 */
  var g=$("guideSnap");if(!g||!g.checked)return null;
  if(tool==="select"||tool==="pan")return null;
  var refs=trackingRefs.slice();
  if(selection.length){
    var sel=visibleEntities().filter(function(e){return selection.indexOf(e.id)>=0;});
    refs=refs.concat(Engine.guideRefsFromEntities(sel));
  }
  if(draft&&draft.pts&&draft.pts.length){
    refs.push({point:draft.pts[draft.pts.length-1],type:"endpoint",
      dir:draft.pts.length>=2?{x:draft.pts[draft.pts.length-1].x-draft.pts[draft.pts.length-2].x,
        y:draft.pts[draft.pts.length-1].y-draft.pts[draft.pts.length-2].y}:null});
    if(draft.pts.length>1)refs.push({point:draft.pts[0],type:"endpoint",dir:null});
  }
  if(!refs.length)return null;
  return Engine.guideSnap(refs,w,{tol:snapTolMm()});
}
function pickPoint(screenP){
  var w=S2W(screenP),from=currentFrom();
  var snap=Engine.snap(visibleEntities(),w,{tol:snapTolMm(),enabled:snapEnabled,from:from,grid:gridStep()});
  if(snap)return{point:snap.point,snap:snap};
  var gs=guideSnapPoint(w);
  if(gs)return{point:gs.point,snap:null,guide:gs.kind,guideRef:gs.ref,guides:gs.guides};
  return{point:applyOrthoAngle(w,from),snap:null};
}
function newEntity(type,pts,extra){
  var e={id:uid(),type:type,layer:doc.currentLayer,pts:pts};
  if(defaults.lt)e.lt=defaults.lt;   /* 未指定ならレイヤー既定を継承 */
  if(defaults.lw)e.lw=defaults.lw;
  if(defaults.color)e.color=defaults.color;
  Object.assign(e,extra||{});
  return e;
}
function commitEntity(e,msg){
  pushUndo();doc.entities.push(e);selection=[e.id];draft=null;
  refreshProp();draw();if(msg)toast(msg);
}
function setTool(t){
  tool=t;draft=null;dragState=null;
  document.querySelectorAll("#tools button").forEach(function(b){b.classList.toggle("on",b.dataset.tool===t);});
  $("hint").innerHTML=TOOL_HINTS[t]||"";
  cv.style.cursor=t==="pan"?"grab":"crosshair";
  draw();
}
function finishDraft(closeIt){
  if(!draft)return;
  var pts=draft.pts;
  if(draft.kind==="poly"&&pts.length>=2){
    commitEntity(newEntity("poly",pts,{closed:!!closeIt&&pts.length>2}),
      "連続線 "+pts.length+"点 / "+Engine.fmt(Engine.polyLength(pts,!!closeIt))+"mm");
  }else if(draft.kind==="cloud"&&pts.length>=3){
    commitEntity(newEntity("cloud",pts,{closed:true,lt:"cloud"}),"雲マークを配置");
  }else if(draft.kind==="hatchTool"&&pts.length>=3){
    commitEntity(newEntity("hatch",pts,{closed:true,hatch:defaults.hatch,hatchGap:defaults.hatchGap}),
      "ハッチ適用 / 面積 "+(Engine.polygonArea(pts)/1e6).toFixed(2)+" m²");
  }else draft=null;
  draw();
}
function dimNeeds(){
  var t=defaults.dimType;
  if(t==="radius"||t==="diameter")return 2;
  if(t==="angle")return 3;
  if(t==="level"||t==="coord")return 2;
  if(t==="leaderDim")return 2;
  return 3;
}
function handleDimClick(pick){
  if(!draft)draft={kind:"dim",pts:[],refs:[]};
  var t=defaults.dimType;
  if((t==="radius"||t==="diameter")&&draft.pts.length===0){
    var hit=Engine.hitTest(visibleEntities(),pick.point,snapTolMm()*1.6);
    if(hit&&(hit.type==="circle"||hit.type==="arc")){
      draft.pts.push({x:hit.pts[0].x,y:hit.pts[0].y});draft.refs.push({id:hit.id,idx:0});
      draft.r=hit.r;draft.a0=hit.a0;draft.a1=hit.a1;
      toast((t==="radius"?"半径":"直径")+"寸法：円周側の位置をクリック");
      draw();return;
    }
    toast("円／円弧をクリックしてください");return;
  }
  draft.pts.push(pick.point);
  draft.refs.push(pick.snap&&pick.snap.ref?pick.snap.ref:null);
  if(draft.pts.length>=dimNeeds()){
    var e=newEntity("dim",draft.pts,{dimType:t,dimStyle:defaults.dimStyle,arrow:defaults.arrow,
      arrowSize:defaults.arrowSize,refs:draft.refs,r:draft.r,a0:draft.a0,a1:draft.a1,
      count:+$("dimCount").value||5,prefix:$("dimPrefix").value||""});
    e.layer=layerOf("寸法・文字")?"寸法・文字":doc.currentLayer;
    commitEntity(e,dimTypeName(t)+"："+dimText(e));
  }else{
    var need=dimNeeds()-draft.pts.length;
    toast(dimTypeName(t)+"：あと"+need+"点");
    draw();
  }
}
function handleDrawClick(pick,ev){
  var p=pick.point;
  switch(tool){
    case "line":
      if(!draft)draft={kind:"line",pts:[p],refs:[pick.snap&&pick.snap.ref]};
      else{var a=draft.pts[0];
        commitEntity(newEntity("line",[a,p]),"直線 "+Engine.fmt(Engine.dist(a,p))+"mm");}
      break;
    case "poly":case "cloud":case "hatchTool":
      if(!draft)draft={kind:tool,pts:[p]};
      else{
        if(draft.pts.length>2&&Engine.dist(p,draft.pts[0])<snapTolMm()){finishDraft(true);break;}
        draft.pts.push(p);
      }
      break;
    case "rect":
      if(!draft)draft={kind:"rect",pts:[p]};
      else{var a2=draft.pts[0],b=p;
        if(ev&&ev.shiftKey){var s=Math.max(Math.abs(b.x-a2.x),Math.abs(b.y-a2.y));
          b={x:a2.x+s*Math.sign(b.x-a2.x||1),y:a2.y+s*Math.sign(b.y-a2.y||1)};}
        commitEntity(newEntity("rect",[a2,{x:b.x,y:a2.y},b,{x:a2.x,y:b.y}],{closed:true}),
          "矩形 "+Engine.fmt(Math.abs(b.x-a2.x))+"×"+Engine.fmt(Math.abs(b.y-a2.y))+"mm");}
      break;
    case "circle":
      if(!draft)draft={kind:"circle",pts:[p]};
      else{var c=draft.pts[0],r=Engine.dist(c,p);
        if(r<1){toast("半径が小さすぎます");break;}
        commitEntity(newEntity("circle",[c],{r:r}),"円 R"+Engine.fmt(r)+" / φ"+Engine.fmt(r*2));}
      break;
    case "arc":
      if(!draft)draft={kind:"arc",pts:[p]};
      else if(draft.pts.length<2)draft.pts.push(p);
      else{
        var p1=draft.pts[0],p2=draft.pts[1],p3=p;
        var d=2*(p1.x*(p2.y-p3.y)+p2.x*(p3.y-p1.y)+p3.x*(p1.y-p2.y));
        if(Math.abs(d)<1e-6){toast("3点が一直線です");draft=null;break;}
        var ux=((p1.x*p1.x+p1.y*p1.y)*(p2.y-p3.y)+(p2.x*p2.x+p2.y*p2.y)*(p3.y-p1.y)+(p3.x*p3.x+p3.y*p3.y)*(p1.y-p2.y))/d;
        var uy=((p1.x*p1.x+p1.y*p1.y)*(p3.x-p2.x)+(p2.x*p2.x+p2.y*p2.y)*(p1.x-p3.x)+(p3.x*p3.x+p3.y*p3.y)*(p2.x-p1.x))/d;
        var center={x:ux,y:uy};
        commitEntity(newEntity("arc",[center],{r:Engine.dist(center,p1),
          a0:Engine.angleOf(center,p1),a1:Engine.angleOf(center,p3)}),"円弧 R"+Engine.fmt(Engine.dist(center,p1)));
      }
      break;
    case "text":
      commitEntity(newEntity("text",[p],{text:$("textInput").value||"文字",size:defaults.textSize}),"文字を配置");
      break;
    case "leader":
      if(!draft)draft={kind:"leader",pts:[p]};
      else if(draft.pts.length<2)draft.pts.push(p);
      else commitEntity(newEntity("leader",[draft.pts[0],draft.pts[1],p],
        {text:$("textInput").value||"注記",size:defaults.textSize,arrow:defaults.arrow,arrowSize:defaults.arrowSize}),"引出線を配置");
      break;
    case "blockTool": {
      var custom=doc.customBlocks.filter(function(b){return b.id===defaults.blockId;})[0];
      var def=blockDef(defaults.blockId);
      var nb=newEntity("block",[p],{blockId:defaults.blockId,rot:defaults.blockRot,
        keepAspect:defaults.blockKeepAspect!==false});
      setBlockScale(nb,defaults.blockScaleX,defaults.blockScaleY);
      var nsz=blockSizeMm(nb);
      commitEntity(nb,"ブロック「"+blockName(defaults.blockId)+"」を配置（"+
        Engine.fmt(nsz.w)+"×"+Engine.fmt(nsz.h)+"mm）");
      break;}
    case "dimTool":handleDimClick(pick);break;
    case "centerMark": {
      var cm=newEntity("centerMark",[p],{size:+($("advCenterSize")&&$("advCenterSize").value)||900,lt:"center",lw:0.25});
      if(layerOf("中心線"))cm.layer="中心線";
      commitEntity(cm,"中心マークを配置");break;}
    case "centerLine":
      if(!draft)draft={kind:"centerLine",pts:[p]};
      else{var cl=newEntity("centerLine",[draft.pts[0],p],
        {extension:+($("advCenterExt")&&$("advCenterExt").value)||600,lt:"center",lw:0.25});
        if(layerOf("中心線"))cl.layer="中心線";
        commitEntity(cl,"中心線を配置");}
      break;
    case "tableTool": {
      var rows=typeof advTableRowsFromPanel==="function"?advTableRowsFromPanel():[["項目","数量"],["",""]];
      var tb=newEntity("table",[p],{rows:rows,
        colW:+($("advTableColW")&&$("advTableColW").value)||2400,
        rowH:+($("advTableRowH")&&$("advTableRowH").value)||700,
        size:defaults.textSize,header:!$("advTableHeader")||$("advTableHeader").checked,
        showTotals:!!($("advTableTotals")&&$("advTableTotals").checked),
        aligns:typeof advTableAligns!=="undefined"?advTableAligns.slice():[],
        colWidths:typeof advTableColWidths!=="undefined"&&advTableColWidths.length?advTableColWidths.slice():undefined,
        decimals:$("advTableDecimals")&&$("advTableDecimals").value!==""?+$("advTableDecimals").value:undefined});
      commitEntity(tb,"表を配置（"+rows.length+"行"+(tb.showTotals?"・合計行あり":"")+"）");break;}
    case "stickyTool": {
      var sopts=typeof advStickyOpts==="function"?advStickyOpts():
        {text:"メモ",shape:defaults.stickyShape,stickyColor:defaults.stickyColor,
         withDateTime:defaults.stickyWithDate,w:3600,h:2400,size:340};
      sopts.createdAt=new Date().toISOString();
      if(sopts.withDateTime)sopts.dateText=formatWolfDate(new Date(),"YYYY/MM/DD HH:mm");
      var sticky=newEntity("sticky",[p],sopts);
      commitEntity(sticky,"付箋を配置（"+stickyShapeName(sticky.shape)+"・"+
        stickyPreset(sticky.stickyColor).name+"）");break;}
    case "dateStampTool": {
      var dopts=typeof advDateStampOpts==="function"?advDateStampOpts():
        {shape:defaults.dsShape,line1:"確認",line2:"{DATE}",isDynamicDate:defaults.dsDynamic,
         dateFormat:defaults.dsFormat,separator:true,stampColor:"#dc2626",w:2400,h:2400,size:320};
      var dstamp=newEntity("dateStamp",[p],dopts);
      commitEntity(dstamp,"日時スタンプを配置（"+dateStampShapeName(dstamp.shape)+"・"+
        (dstamp.isDynamicDate===false?"固定":"自動更新")+"："+
        dateStampLines(dstamp).join(" / ")+"）");break;}
    case "extend":doExtend(p);break;
    case "breakTool":doBreak(p);break;
    case "trimNote":toast("トリム代替：分割（BR）で切って不要側を削除してください");break;
  }
  draw();
}
function doExtend(p){
  var ents=visibleEntities(),hit=Engine.hitTest(ents,p,snapTolMm()*2);
  if(!hit||!hit.pts||hit.pts.length<2||hit.type==="dim"){toast("延長したい線の端点近くをクリック");return;}
  var real=byId(hit.id),n=real.pts.length;
  var endIdx=Engine.dist(p,real.pts[0])<Engine.dist(p,real.pts[n-1])?0:n-1;
  var boundaries=[];
  doc.entities.forEach(function(e){
    if(e.id===real.id)return;
    var l=layerOf(e.layer);if(!l.visible)return;
    Engine.entitySegments(e).forEach(function(s){boundaries.push(s);});
  });
  var target=Engine.extendEndpoint(real.pts,endIdx,boundaries);
  pushUndo();
  if(target){var before=Engine.dist(real.pts[endIdx],target);real.pts[endIdx]=target;
    toast("延長しました（+"+Engine.fmt(before)+"mm）");}
  else{
    var end=real.pts[endIdx],other=real.pts[endIdx===0?1:n-2];
    var ang=Engine.angleOf(other,end);
    real.pts[endIdx]={x:end.x+Math.cos(ang)*500,y:end.y+Math.sin(ang)*500};
    toast("境界が無いため500mm延長");
  }
  selection=[real.id];refreshProp();draw();
}
function doBreak(p){
  var hit=Engine.hitTest(visibleEntities(),p,snapTolMm()*2);
  if(!hit||["line","poly","rect"].indexOf(hit.type)<0){toast("分割したい線・連続線をクリック");return;}
  var real=byId(hit.id);
  var res=Engine.breakPolyline(real.pts,!!real.closed||real.type==="rect",p);
  if(!res){toast("分割できませんでした");return;}
  pushUndo();
  var idx=doc.entities.indexOf(real);
  var news=res.parts.filter(function(part){return part.length>=2;}).map(function(part){
    var e=Engine.clone(real);e.id=uid();e.type="poly";e.pts=part;e.closed=false;return e;
  });
  doc.entities.splice(idx,1);
  news.forEach(function(e){doc.entities.push(e);});
  selection=news.map(function(e){return e.id;});
  toast(res.opened?"閉図形を開きました":"分割しました（"+news.length+"本）");
  refreshProp();draw();
}
/* 選択系編集（移動・複写・回転・鏡像・オフセット）: 2クリック方式 */
var editMode=null;
function startEdit(mode){
  if(mode==="delete"){
    if(!selection.length){toast("先に図形を選択してください");return;}
    pushUndo();
    doc.entities=doc.entities.filter(function(e){return selection.indexOf(e.id)<0;});
    toast(selection.length+"件を削除");selection=[];refreshProp();draw();return;
  }
  if(!selection.length){toast("先に図形を選択してください");return;}
  editMode={mode:mode,base:null};
  $("hint").innerHTML="<b>"+{move:"移動",copy:"複写",rotate:"回転",mirror:"鏡像",offset:"オフセット"}[mode]+
    "</b>："+(mode==="offset"?"オフセットする側をクリック（距離はコマンド欄の数値、既定500mm）":
    mode==="mirror"?"鏡像軸の1点目→2点目":"基準点→目標点")+"。Escで取消。";
}
function handleEditClick(pick){
  var p=pick.point,m=editMode.mode;
  if(m==="offset"){
    var d=parseFloat($("cmd").value)||500;
    pushUndo();var added=[];
    selection.forEach(function(id){var e=byId(id);if(!e)return;
      var c=Engine.offsetEntity(e,Math.abs(d),p);c.id=uid();added.push(c);doc.entities.push(c);});
    selection=added.map(function(e){return e.id;});editMode=null;
    toast("オフセット "+Engine.fmt(Math.abs(d))+"mm");refreshProp();draw();return;
  }
  if(!editMode.base){editMode.base=p;toast("目標点をクリック");return;}
  var base=editMode.base;
  pushUndo();
  var targets=selection.map(byId).filter(Boolean);
  var work=targets;
  if(m==="copy"||(m==="mirror"&&$("mirrorCopy").checked)){
    work=targets.map(function(e){var c=Engine.clone(e);c.id=uid();doc.entities.push(c);return c;});
  }
  work.forEach(function(e){
    if(m==="move"||m==="copy"){
      var dx=p.x-base.x,dy=p.y-base.y;
      Engine.transformEntity(e,function(v){return{x:v.x+dx,y:v.y+dy};});
      if(e.type==="dim")e.refs=[null,null,null];
    }else if(m==="rotate"){
      var ang=Engine.angleOf(base,p);
      Engine.transformEntity(e,function(v){
        var dx=v.x-base.x,dy=v.y-base.y;
        return{x:base.x+dx*Math.cos(ang)-dy*Math.sin(ang),y:base.y+dx*Math.sin(ang)+dy*Math.cos(ang)};});
      if(e.a0!==undefined){e.a0+=ang;e.a1+=ang;}
      if(e.type==="block"||e.type==="sticky"||e.type==="dateStamp")
        e.rot=(e.rot||0)+ang*180/Math.PI;
    }else if(m==="mirror"){
      var ax=p.x-base.x,ay=p.y-base.y,L2=ax*ax+ay*ay||1;
      Engine.transformEntity(e,function(v){
        var t=((v.x-base.x)*ax+(v.y-base.y)*ay)/L2;
        var fx=base.x+t*ax,fy=base.y+t*ay;
        return{x:2*fx-v.x,y:2*fy-v.y};});
      if(e.type==="block"||e.type==="sticky"||e.type==="dateStamp")e.rot=-(e.rot||0);
    }
  });
  selection=work.map(function(e){return e.id;});
  editMode=null;setTool("select");
  toast("編集を適用しました");refreshProp();draw();
}
function leaderTextAt(screenP){
  var w=S2W(screenP),tol=snapTolMm()*1.4;
  for(var i=doc.entities.length-1;i>=0;i--){
    var e=doc.entities[i];if(e.type!=="leader"||!e.pts[2])continue;
    var fs=e.size||300,tw=(e.text||"").length*fs*0.62;
    var x0=e.pts[2].x<e.pts[1].x?e.pts[2].x-tw:e.pts[2].x;
    if(w.x>=x0-tol&&w.x<=x0+tw+tol&&Math.abs(w.y-e.pts[2].y)<=Math.max(fs,tol))return e;
  }
  return null;
}
function gripAt(screenP){
  if(selection.length!==1)return null;
  var e=byId(selection[0]);if(!e||!e.pts)return null;
  if(e.type==="block"){
    var gs=blockGripPoints(e);
    for(var gi=0;gi<gs.length;gi++){
      var gp=W2S(gs[gi].point);
      if(Math.abs(gp.x-screenP.x)<=14&&Math.abs(gp.y-screenP.y)<=14)
        return{entity:e,kind:"blockScale",sx:gs[gi].sx,sy:gs[gi].sy};
    }
    var cp=W2S(e.pts[0]);
    if(Math.abs(cp.x-screenP.x)<=12&&Math.abs(cp.y-screenP.y)<=12)return{entity:e,idx:0};
    return null;
  }
  for(var i=0;i<e.pts.length;i++){
    if(e.type==="dim"&&i===2)continue;
    var s=W2S(e.pts[i]);
    var gt=(e.type==="leader"&&i===2)?18:12;
    if(Math.abs(s.x-screenP.x)<=gt&&Math.abs(s.y-screenP.y)<=gt)return{entity:e,idx:i};
  }
  if(e.type==="circle"||e.type==="arc"){
    var s2=W2S({x:e.pts[0].x+e.r,y:e.pts[0].y});
    if(Math.abs(s2.x-screenP.x)<=12&&Math.abs(s2.y-screenP.y)<=12)return{entity:e,idx:-1};
  }
  return null;
}

function layoutViewportAt(screenP){
  var layout=activeLayout(),paperP=S2W(screenP);
  for(var i=layout.viewports.length-1;i>=0;i--){
    var vp=layout.viewports[i];
    if(paperP.x>=vp.x&&paperP.x<=vp.x+vp.w&&paperP.y>=vp.y&&paperP.y<=vp.y+vp.h)
      return{layout:layout,vp:vp,paper:paperP};
  }
  return{layout:layout,vp:null,paper:paperP};
}
function layoutResizeAt(screenP){
  var layout=activeLayout(),vp=activeViewport(layout);
  if(!vp||vp.locked)return null;
  var r=viewportRectScreen(vp);
  if(Math.abs(screenP.x-(r.x+r.w))<=16&&Math.abs(screenP.y-(r.y+r.h))<=16)return vp;
  return null;
}
cv.addEventListener("pointerdown",function(ev){
  cv.setPointerCapture(ev.pointerId);
  pointers.set(ev.pointerId,canvasPos(ev));
  if(pointers.size===2){
    var ps=[...pointers.values()];
    pinchState={d:Math.hypot(ps[0].x-ps[1].x,ps[0].y-ps[1].y),scale:view.scale,
      mid:S2W({x:(ps[0].x+ps[1].x)/2,y:(ps[0].y+ps[1].y)/2})};
    dragState=null;return;
  }
  var sp=canvasPos(ev);
  if(ev.button===2){ /* 右クリック: 確定/取消 */
    if(draft&&(draft.kind==="poly"||draft.kind==="cloud"||draft.kind==="hatchTool"))finishDraft(false);
    else if(editMode){editMode=null;setTool(tool);}
    else draft=null;
    draw();return;
  }
  if(tool==="pan"||spaceDown||ev.button===1){
    dragState={kind:"pan",startScreen:sp,startView:{cx:view.cx,cy:view.cy}};
    return;
  }
  if(isLayoutSpace()){
    var resizeVp=layoutResizeAt(sp);
    var hitVp=layoutViewportAt(sp);
    if(resizeVp){
      pushUndo();
      dragState={kind:"vpResize",vp:resizeVp,startPaper:S2W(sp),
        orig:{x:resizeVp.x,y:resizeVp.y,w:resizeVp.w,h:resizeVp.h},moved:false};
      return;
    }
    if(hitVp.vp){
      hitVp.layout.activeViewportId=hitVp.vp.id;
      if(typeof refreshLayoutUI==="function")refreshLayoutUI();
      if(hitVp.vp.locked){toast("VP「"+hitVp.vp.name+"」は固定中です");draw();return;}
      pushUndo();
      dragState={kind:"vpMove",vp:hitVp.vp,startPaper:hitVp.paper,
        orig:{x:hitVp.vp.x,y:hitVp.vp.y},moved:false};
      draw();return;
    }
    toast("レイアウト図：VPを選択／ドラッグ、作図はモデル図で");
    return;
  }
  if(tool==="select"){
    var lt=leaderTextAt(sp);
    if(lt){pushUndo();selection=[lt.id];refreshProp();
      dragState={kind:"leaderText",entity:lt,moved:false};return;}
    var g=gripAt(sp);
    if(g){pushUndo();dragState={kind:"grip",grip:g,moved:false};
      if(g.kind==="blockScale"){var gsz=blockSizeMm(g.entity);
        dragState.orig={center:{x:g.entity.pts[0].x,y:g.entity.pts[0].y},
          hw:gsz.w/2,hh:gsz.h/2,baseW:gsz.baseW,baseH:gsz.baseH,rot:g.entity.rot||0};}
      return;}
    dragState={kind:"maybeWindow",startScreen:sp,curScreen:sp,shift:ev.shiftKey};
    return;
  }
  if(tool==="stretch"){
    dragState={kind:"stretchRect",startScreen:sp,curScreen:sp,phase:dragState&&dragState.phase==="move"?"move":"rect",
      rect:dragState&&dragState.rect,base:dragState&&dragState.base,orig:dragState&&dragState.orig};
    if(dragState.phase==="move"){
      dragState.base=S2W(sp);
      dragState.orig=JSON.stringify(doc.entities);
      pushUndo();
    }
    return;
  }
  var pick=pickPoint(sp);
  if(editMode){handleEditClick(pick);return;}
  handleDrawClick(pick,ev);
});
cv.addEventListener("pointermove",function(ev){
  var sp=canvasPos(ev);
  if(pointers.has(ev.pointerId))pointers.set(ev.pointerId,sp);
  if(pinchState&&pointers.size===2){
    var ps=[...pointers.values()];
    var d=Math.hypot(ps[0].x-ps[1].x,ps[0].y-ps[1].y);
    view.scale=Math.max(0.002,Math.min(isLayoutSpace()?30:3,pinchState.scale*d/Math.max(1,pinchState.d)));
    var midW=pinchState.mid,midS={x:(ps[0].x+ps[1].x)/2,y:(ps[0].y+ps[1].y)/2};
    view.cx=midW.x-(midS.x-CW/2)/view.scale;
    view.cy=midW.y+(midS.y-CH/2)/view.scale;
    draw();return;
  }
  cursorWorld=S2W(sp);
  if(isLayoutSpace()){
    hoverSnap=null;hoverGuide=null;
    if(dragState&&dragState.kind==="pan"){
      view.cx=dragState.startView.cx-(sp.x-dragState.startScreen.x)/view.scale;
      view.cy=dragState.startView.cy+(sp.y-dragState.startScreen.y)/view.scale;
    }else if(dragState&&dragState.kind==="vpMove"){
      var nowP=S2W(sp);
      dragState.vp.x=Math.round((dragState.orig.x+nowP.x-dragState.startPaper.x)*10)/10;
      dragState.vp.y=Math.round((dragState.orig.y+nowP.y-dragState.startPaper.y)*10)/10;
      dragState.moved=true;
      if(typeof syncViewportInputs==="function")syncViewportInputs();
    }else if(dragState&&dragState.kind==="vpResize"){
      var nowR=S2W(sp),vpR=dragState.vp;
      /* 右下グリップ: 左上（用紙座標では x, y+h）を固定 */
      var top=dragState.orig.y+dragState.orig.h;
      vpR.w=Math.max(10,Math.round((nowR.x-dragState.orig.x)*10)/10);
      vpR.y=Math.min(top-10,Math.round(nowR.y*10)/10);
      vpR.h=Math.max(10,Math.round((top-vpR.y)*10)/10);
      dragState.moved=true;
      if(typeof syncViewportInputs==="function")syncViewportInputs();
    }
    draw();return;
  }
  var from=currentFrom();
  hoverSnap=Engine.snap(visibleEntities(),cursorWorld,
    {tol:snapTolMm(),enabled:snapEnabled,from:from,grid:gridStep()});
  acquireTrackingRef(hoverSnap);
  hoverGuide=hoverSnap?null:guideSnapPoint(cursorWorld);
  if(draft){
    var pick=pickPoint(sp);
    draft.preview=pick.point;
  }
  if(dragState){
    if(dragState.kind==="pan"){
      view.cx=dragState.startView.cx-(sp.x-dragState.startScreen.x)/view.scale;
      view.cy=dragState.startView.cy+(sp.y-dragState.startScreen.y)/view.scale;
    }else if(dragState.kind==="grip"){
      var e=dragState.grip.entity;
      if(dragState.grip.kind==="blockScale"){
        var keep=(e.keepAspect!==false)!==!!ev.shiftKey;
        var res=resizeBlockByGrip(dragState.orig,dragState.grip,S2W(sp),keep);
        e.pts[0]=res.center;setBlockScale(e,res.scaleX,res.scaleY);
      }else{
        var pick2=pickPoint(sp);
        if(dragState.grip.idx===-1)e.r=Math.max(10,Engine.dist(e.pts[0],pick2.point));
        else e.pts[dragState.grip.idx]=pick2.point;
      }
      dragState.moved=true;
    }else if(dragState.kind==="leaderText"){
      var le=dragState.entity,free=$("leaderFree");
      var lw=S2W(sp);
      le.pts[2]=(free&&free.checked)?{x:lw.x,y:lw.y}:{x:lw.x,y:le.pts[1].y};
      dragState.moved=true;
    }else if(dragState.kind==="maybeWindow"){
      dragState.curScreen=sp;
      if(Math.hypot(sp.x-dragState.startScreen.x,sp.y-dragState.startScreen.y)>6)dragState.kind="window";
    }else if(dragState.kind==="window"||dragState.kind==="stretchRect"){
      dragState.curScreen=sp;
      if(dragState.kind==="stretchRect"&&dragState.phase==="move"&&dragState.base){
        var now=S2W(sp),dx=now.x-dragState.base.x,dy=now.y-dragState.base.y;
        doc.entities=JSON.parse(dragState.orig);
        var moved=Engine.stretchEntities(doc.entities,dragState.rect,dx,dy);
        dragState.movedCount=moved;
      }
    }
  }
  draw();
});
cv.addEventListener("pointerup",function(ev){
  pointers.delete(ev.pointerId);
  if(pointers.size<2)pinchState=null;
  var sp=canvasPos(ev);
  if(!dragState)return;
  if(dragState.kind==="vpMove"||dragState.kind==="vpResize"){
    if(dragState.moved){
      toast("VP「"+dragState.vp.name+"」"+(dragState.kind==="vpMove"?"を移動":"を拡縮")+
        "（"+dragState.vp.w+"×"+dragState.vp.h+"mm・1:"+dragState.vp.scale+"）");
      scheduleAutosave();
      if(typeof refreshLayoutUI==="function")refreshLayoutUI();
    }else{undoStack.pop();updateUndoBtns();}
    dragState=null;draw();return;
  }
  if(dragState.kind==="maybeWindow"){
    var w=S2W(sp),hit=Engine.hitTest(visibleEntities(),w,snapTolMm());
    if(hit){
      if(dragState.shift){
        var i=selection.indexOf(hit.id);
        if(i>=0)selection.splice(i,1);else selection.push(hit.id);
      }else selection=[hit.id];
    }else if(!dragState.shift)selection=[];
    refreshProp();
  }else if(dragState.kind==="leaderText"){
    if(dragState.moved){toast("引出線の文字位置を移動");scheduleAutosave();}
    else undoStack.pop(),updateUndoBtns();
    refreshProp();
  }else if(dragState.kind==="window"){
    var a=S2W(dragState.startScreen),b=S2W(sp);
    var rect={minx:Math.min(a.x,b.x),miny:Math.min(a.y,b.y),maxx:Math.max(a.x,b.x),maxy:Math.max(a.y,b.y)};
    var crossing=sp.x<dragState.startScreen.x;
    var ids=Engine.windowSelect(visibleEntities(),rect,crossing);
    selection=dragState.shift?Array.from(new Set(selection.concat(ids))):ids;
    toast((crossing?"交差選択":"窓選択")+"："+ids.length+"件");
    refreshProp();
  }else if(dragState.kind==="grip"){
    if(dragState.moved&&dragState.grip.kind==="blockScale"){
      var fsz=blockSizeMm(dragState.grip.entity);
      toast("拡縮："+Engine.fmt(fsz.w)+" × "+Engine.fmt(fsz.h)+" mm（倍率 "+
        fsz.scaleX.toFixed(2)+" × "+fsz.scaleY.toFixed(2)+"）");
      scheduleAutosave();
    }else if(dragState.moved){toast("グリップ編集（連想寸法は追従）");scheduleAutosave();}
    else undoStack.pop(),updateUndoBtns();
    refreshProp();
  }else if(dragState.kind==="stretchRect"){
    if(dragState.phase==="rect"){
      var a2=S2W(dragState.startScreen),b2=S2W(sp);
      var rect2={minx:Math.min(a2.x,b2.x),miny:Math.min(a2.y,b2.y),maxx:Math.max(a2.x,b2.x),maxy:Math.max(a2.y,b2.y)};
      if(rect2.maxx-rect2.minx<10&&rect2.maxy-rect2.miny<10){dragState=null;draw();return;}
      dragState={kind:"stretchRect",phase:"move",rect:rect2,startScreen:sp,curScreen:sp};
      $("hint").innerHTML="<b>ストレッチ</b>：範囲を決めました。次にドラッグで移動量を指定（窓内の頂点だけ動きます）。";
      draw();return;
    }else{
      toast("ストレッチ：頂点"+(dragState.movedCount||0)+"点を移動");
      dragState=null;refreshProp();draw();return;
    }
  }
  dragState=null;draw();
});
cv.addEventListener("pointercancel",function(ev){pointers.delete(ev.pointerId);pinchState=null;});
cv.addEventListener("contextmenu",function(ev){ev.preventDefault();});
cv.addEventListener("dblclick",function(){
  if(isLayoutSpace()){switchSpace("model");toast("モデル図へ戻りました");return;}
  if(draft&&(draft.kind==="poly"||draft.kind==="cloud"||draft.kind==="hatchTool"))finishDraft(false);
});
cv.addEventListener("wheel",function(ev){
  ev.preventDefault();
  var sp=canvasPos(ev),before=S2W(sp);
  view.scale=Math.max(0.002,Math.min(isLayoutSpace()?30:3,view.scale*(ev.deltaY<0?1.15:1/1.15)));
  var after=S2W(sp);
  view.cx+=before.x-after.x;view.cy+=before.y-after.y;
  draw();
},{passive:false});
function zoomFit(){
  if(isLayoutSpace()){fitLayoutView(activeLayout());return;}
  if(!doc.entities.length){view={cx:9000,cy:4500,scale:0.045};draw();return;}
  var minx=1e18,miny=1e18,maxx=-1e18,maxy=-1e18;
  doc.entities.forEach(function(e){var b=Engine.bbox(e);
    minx=Math.min(minx,b.minx);miny=Math.min(miny,b.miny);maxx=Math.max(maxx,b.maxx);maxy=Math.max(maxy,b.maxy);});
  var pad=1800;minx-=pad;miny-=pad;maxx+=pad;maxy+=pad;
  view.cx=(minx+maxx)/2;view.cy=(miny+maxy)/2;
  view.scale=Math.min(CW/(maxx-minx),CH/(maxy-miny));
  draw();
}
$("zoomFit").addEventListener("click",zoomFit);
$("zoomIn").addEventListener("click",function(){view.scale=Math.min(isLayoutSpace()?30:3,view.scale*1.3);draw();});
$("zoomOut").addEventListener("click",function(){view.scale=Math.max(0.002,view.scale/1.3);draw();});
document.addEventListener("keydown",function(ev){
  var tag=(ev.target.tagName||"").toLowerCase();
  if(tag==="input"||tag==="select"||tag==="textarea"){
    if(ev.key==="Enter"&&ev.target.id==="cmd")runCommand();
    return;
  }
  if(ev.code==="Space"){spaceDown=true;ev.preventDefault();}
  if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==="z"){ev.preventDefault();doUndo();}
  else if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==="y"){ev.preventDefault();doRedo();}
  else if(ev.key==="Escape"){draft=null;editMode=null;dragState=null;trackingRefs=[];hoverGuide=null;setTool("select");}
  else if(ev.key==="Enter"){if(draft)finishDraft(false);}
  else if(ev.key==="Backspace"&&draft&&draft.pts.length){ev.preventDefault();draft.pts.pop();draw();}
  else if(ev.key==="Delete"||ev.key==="Backspace"){startEdit("delete");}
  else if(ev.key.toLowerCase()==="c"&&draft&&draft.kind==="poly"){finishDraft(true);}
  else if(ev.key==="F8"){ev.preventDefault();$("ortho").checked=!$("ortho").checked;toast("直交 "+($("ortho").checked?"ON":"OFF"));}
});
document.addEventListener("keyup",function(ev){if(ev.code==="Space")spaceDown=false;});
/* コマンド欄: エイリアス / 座標 / 相対 / 長さ */
function runCommand(){
  var raw=$("cmd").value.trim();if(!raw)return;
  var up=raw.toUpperCase();
  var aliases={L:"line",PL:"poly",REC:"rect",C:"circle",A:"arc",T:"text",LE:"leader",REV:"cloud",
    HAT:"hatchTool",B:"blockTool",DIM:"dimTool",EX:"extend",BR:"breakTool",S:"stretch",V:"select",H:"pan",TR:"trimNote",CM:"centerMark",CL:"centerLine",TB:"tableTool",TABLE:"tableTool",
    STICKY:"stickyTool",NOTE:"stickyTool",FUSEN:"stickyTool",DS:"dateStampTool",DSTAMP:"dateStampTool",DATESTAMP:"dateStampTool"};
  if(aliases[up]){setTool(aliases[up]);$("cmd").value="";return;}
  if(up==="E"||up==="ERASE"){startEdit("delete");$("cmd").value="";return;}
  if(up==="U"){doUndo();$("cmd").value="";return;}
  if(up==="MODEL"||up==="MS"){switchSpace("model");$("cmd").value="";return;}
  if(up==="LAYOUT"||up==="PS"){switchSpace("layout");$("cmd").value="";return;}
  if(up==="ZOOM"||up==="Z"){zoomFit();$("cmd").value="";return;}
  if(["ARRAY","AR","FIELD","VIEW","DATALINK","DATAEXTRACTION","CONSTRAINT","DYNAMIC","WOLF"].indexOf(up)>=0){
    showTab("advanced");$("panel").classList.add("open");$("cmd").value="";return;}
  if(up==="DSREFRESH"||up==="REFRESHSTAMPS"){
    if(typeof refreshDynamicStamps==="function")refreshDynamicStamps();
    $("cmd").value="";return;}
  if(up==="PURGE"){if(typeof purgeUnused==="function")purgeUnused();$("cmd").value="";return;}
  var m=raw.match(/^@?(-?[\d.]+)\s*,\s*(-?[\d.]+)$/);
  if(m){
    var from=currentFrom()||{x:0,y:0};
    var p=raw.charAt(0)==="@"?{x:from.x+parseFloat(m[1]),y:from.y+parseFloat(m[2])}
      :{x:parseFloat(m[1]),y:parseFloat(m[2])};
    if(isLayoutSpace())toast("レイアウト図では座標作図できません（MODELでモデル図へ）");
    else if(editMode)handleEditClick({point:p,snap:null});
    else if(tool==="select"||tool==="pan")toast("作図ツールを選んでから座標入力してください");
    else handleDrawClick({point:p,snap:null},null);
    $("cmd").value="";return;
  }
  var num=parseFloat(raw);
  if(!isNaN(num)){
    if(draft&&draft.kind==="circle"&&draft.pts.length===1){
      commitEntity(newEntity("circle",[draft.pts[0]],{r:Math.abs(num)}),"円 R"+Engine.fmt(Math.abs(num)));
      $("cmd").value="";return;
    }
    var from2=currentFrom();
    if(from2){
      var dir=Engine.angleOf(from2,cursorWorld);
      var p2={x:from2.x+Math.cos(dir)*num,y:from2.y+Math.sin(dir)*num};
      if(editMode)handleEditClick({point:p2,snap:null});
      else handleDrawClick({point:p2,snap:null},null);
      $("cmd").value="";return;
    }
    toast("数値は作図中（長さ／半径）またはオフセット距離として使います");
    return;
  }
  toast("不明なコマンド："+raw);
}
