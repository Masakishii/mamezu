/* ⑤パネル・入出力・自己テスト（初期化含む） */
"use strict";
/* ---------- ⑤ パネル・入出力・自己テスト ---------- */
var TOOL_ICONS={select:"↖",pan:"✋",line:"╱",poly:"⌒",rect:"▭",circle:"○",arc:"◠",text:"T",leader:"↗",cloud:"☁",hatchTool:"▦",blockTool:"⬢",dimTool:"↔",extend:"⇥",breakTool:"✂",stretch:"⇔",trimNote:"✄"};
var EDIT_ICONS={move:"✥",copy:"⧉",rotate:"⟳",mirror:"⇋",offset:"◎",delete:"🗑"};
function buildTools(){
  var nav=$("tools");nav.innerHTML="";
  TOOLS.forEach(function(group){
    var h=document.createElement("h3");h.textContent=group[0];nav.appendChild(h);
    group[1].forEach(function(t){
      var b=document.createElement("button");
      b.dataset.tool=t[0];b.title=t[1]+" ("+t[2]+")";b.setAttribute("aria-label",t[1]);
      b.innerHTML='<span class="tic" aria-hidden="true">'+(TOOL_ICONS[t[0]]||"・")+'</span><span class="tlb">'+t[1]+'</span><kbd>'+t[2]+"</kbd>";
      b.addEventListener("click",function(){editMode=null;setTool(t[0]);});
      nav.appendChild(b);
    });
  });
  var sb=$("snapbar");sb.innerHTML="";
  Object.keys(SNAP_LABELS).forEach(function(k){
    var b=document.createElement("button");
    b.textContent=SNAP_LABELS[k];b.className=snapEnabled[k]?"on":"";
    b.title="スナップ："+SNAP_LABELS[k];
    b.addEventListener("click",function(){
      snapEnabled[k]=!snapEnabled[k];b.classList.toggle("on",snapEnabled[k]);
      toast("スナップ "+SNAP_LABELS[k]+" "+(snapEnabled[k]?"ON":"OFF"));
    });
    sb.appendChild(b);
  });
}
var TABS=[["prop","選択"],["layer","レイヤー"],["style","スタイル"],["dim","寸法"],["block","ブロック"],["io","集計・保存"],["test","テスト"]];
function buildTabs(){
  var bar=$("tabs");bar.innerHTML="";
  TABS.forEach(function(t){
    var b=document.createElement("button");b.textContent=t[1];b.dataset.tab=t[0];
    b.addEventListener("click",function(){showTab(t[0]);$("panel").classList.add("open");});
    bar.appendChild(b);
  });
  showTab("prop");
}
function showTab(name){
  document.querySelectorAll("#tabs button").forEach(function(b){b.classList.toggle("on",b.dataset.tab===name);});
  document.querySelectorAll(".tabpage").forEach(function(p){p.classList.toggle("on",p.dataset.page===name);});
  if(name==="io")refreshQty();
}
$("panelToggle").addEventListener("click",function(){$("panel").classList.toggle("open");});
function fillSelect(sel,items,value){
  sel.innerHTML="";
  items.forEach(function(it){
    var o=document.createElement("option");o.value=it[0];o.textContent=it[1];sel.appendChild(o);
  });
  if(value)sel.value=value;
}
function buildStyleControls(){
  fillSelect($("styleLt"),LINETYPES.map(function(l){return[l[0],l[1]];}),defaults.lt);
  fillSelect($("propLt"),LINETYPES.map(function(l){return[l[0],l[1]];}),defaults.lt);
  fillSelect($("styleHatch"),HATCHES,defaults.hatch);
  fillSelect($("styleArrow"),ARROWS,defaults.arrow);
  fillSelect($("dimType"),DIM_TYPES,defaults.dimType);
  fillSelect($("dimStyle"),DIM_STYLES,defaults.dimStyle);
  $("styleLt").addEventListener("change",function(){defaults.lt=this.value;$("propLt").value=this.value;applyToSelection({lt:this.value});});
  $("propLt").addEventListener("change",function(){defaults.lt=this.value;$("styleLt").value=this.value;applyToSelection({lt:this.value});});
  $("styleHatch").addEventListener("change",function(){defaults.hatch=this.value;});
  $("styleArrow").addEventListener("change",function(){defaults.arrow=this.value;});
  $("dimType").addEventListener("change",function(){defaults.dimType=this.value;});
  $("dimStyle").addEventListener("change",function(){defaults.dimStyle=this.value;});
  $("hatchGap").addEventListener("change",function(){defaults.hatchGap=+$("hatchGap").value||300;});
  $("arrowSize").addEventListener("change",function(){defaults.arrowSize=+$("arrowSize").value||320;});
  $("textSize").addEventListener("change",function(){defaults.textSize=+$("textSize").value||300;});
  $("propLw").addEventListener("change",function(){defaults.lw=+$("propLw").value;applyToSelection({lw:defaults.lw});});
  $("propColor").addEventListener("change",function(){defaults.color=$("propColor").value;applyToSelection({color:defaults.color});});
  $("propLayer").addEventListener("change",function(){
    if(selection.length)applyToSelection({layer:$("propLayer").value});
    else{doc.currentLayer=$("propLayer").value;refreshLayers();}
  });
  $("btnHatchApply").addEventListener("click",function(){
    var targets=selection.map(byId).filter(function(e){
      return e&&(e.type==="rect"||e.type==="circle"||(e.type==="poly"&&e.closed&&e.pts.length>=3));});
    if(!targets.length){toast("閉じた図形（矩形・閉ポリライン・円）を選択してください");return;}
    pushUndo();
    targets.forEach(function(e){
      var pts;
      if(e.type==="circle"){pts=[];for(var i=0;i<40;i++){var a=i/40*Math.PI*2;
        pts.push({x:e.pts[0].x+e.r*Math.cos(a),y:e.pts[0].y+e.r*Math.sin(a)});}}
      else pts=Engine.clone(e.pts);
      doc.entities.push(newEntity("hatch",pts,{closed:true,hatch:defaults.hatch,hatchGap:defaults.hatchGap,layer:e.layer}));
    });
    toast("ハッチを適用（"+targets.length+"件）");draw();
  });
  $("btnDimStart").addEventListener("click",function(){
    defaults.dimType=$("dimType").value;defaults.dimStyle=$("dimStyle").value;
    setTool("dimTool");$("panel").classList.remove("open");
    toast(dimTypeName(defaults.dimType)+"：点をクリック");
  });
  var st=$("stampTexts");st.innerHTML="";
  STAMP_TEXTS.forEach(function(t){
    var b=document.createElement("button");b.textContent=t;
    b.addEventListener("click",function(){$("textInput").value=t;setTool("text");toast("文字「"+t+"」：配置位置をクリック");});
    st.appendChild(b);
  });
  $("btnStampText").addEventListener("click",function(){toast("下の定型文から選んでください");});
  document.querySelectorAll("[data-edit]").forEach(function(b){
    if(!b.dataset.iconified){b.dataset.iconified="1";
      b.innerHTML='<span class="tic" aria-hidden="true">'+(EDIT_ICONS[b.dataset.edit]||"・")+'</span><span>'+b.textContent+"</span>";}
    b.addEventListener("click",function(){startEdit(b.dataset.edit);$("panel").classList.remove("open");});
  });
  $("btnArray").addEventListener("click",function(){
    if(!selection.length){toast("先に図形を選択してください");return;}
    var cols=Math.max(1,+$("arrCols").value||1),rows=Math.max(1,+$("arrRows").value||1);
    var dx=+$("arrDx").value||0,dy=+$("arrDy").value||0;
    pushUndo();var added=[];
    selection.map(byId).filter(Boolean).forEach(function(e){
      for(var r=0;r<rows;r++)for(var c=0;c<cols;c++){
        if(r===0&&c===0)continue;
        var cp=Engine.clone(e);cp.id=uid();
        Engine.transformEntity(cp,function(v){return{x:v.x+dx*c,y:v.y+dy*r};});
        doc.entities.push(cp);added.push(cp.id);
      }
    });
    toast("配列複写 "+cols+"×"+rows+"（追加"+added.length+"件）");
    selection=selection.concat(added);refreshProp();draw();
  });
  $("btnDivide").addEventListener("click",function(){
    var e=selection.map(byId).filter(function(x){return x&&x.pts&&x.pts.length>=2;})[0];
    if(!e){toast("線・連続線を選択してください");return;}
    var n=Math.max(2,+$("divN").value||5),segs=Engine.entitySegments(e);
    var total=segs.reduce(function(s,g){return s+Engine.dist(g[0],g[1]);},0);
    pushUndo();var placed=0;
    for(var k=1;k<n;k++){
      var target=total*k/n,acc=0,pt=null;
      for(var i=0;i<segs.length;i++){
        var L=Engine.dist(segs[i][0],segs[i][1]);
        if(acc+L>=target){var t=L?(target-acc)/L:0;
          pt={x:segs[i][0].x+(segs[i][1].x-segs[i][0].x)*t,y:segs[i][0].y+(segs[i][1].y-segs[i][0].y)*t};break;}
        acc+=L;
      }
      if(pt){doc.entities.push(newEntity("block",[pt],{blockId:"gridmark",scale:0.6,rot:0}));placed++;}
    }
    toast(n+"等分点（"+placed+"点）を配置");draw();
  });
}
function applyToSelection(patch){
  if(!selection.length)return;
  pushUndo();
  selection.forEach(function(id){var e=byId(id);if(e)Object.assign(e,patch);});
  refreshProp();draw();
}
function refreshLayers(){
  var list=$("layerList");list.innerHTML="";
  doc.layers.forEach(function(l){
    var count=doc.entities.filter(function(e){return e.layer===l.name;}).length;
    var row=document.createElement("div");
    row.className="layerrow"+(doc.currentLayer===l.name?" cur":"");
    var sw=document.createElement("span");sw.className="sw";
    sw.style.background=/^#[0-9a-fA-F]{6}$/.test(l.color||"")?l.color:"#94a3b8";
    var nm=document.createElement("span");nm.className="nm";
    nm.textContent=l.name+(doc.currentLayer===l.name?"（現在）":"");
    var cnt=document.createElement("span");cnt.className="chip";cnt.textContent=count;
    row.appendChild(sw);row.appendChild(nm);row.appendChild(cnt);
    var eye=document.createElement("button");eye.textContent=l.visible?"👁":"—";eye.title="表示切替";
    eye.addEventListener("click",function(ev){ev.stopPropagation();l.visible=!l.visible;refreshLayers();draw();scheduleAutosave();});
    var lock=document.createElement("button");lock.textContent=l.locked?"🔒":"🔓";lock.title="ロック切替";
    lock.addEventListener("click",function(ev){ev.stopPropagation();l.locked=!l.locked;refreshLayers();scheduleAutosave();});
    row.appendChild(eye);row.appendChild(lock);
    row.addEventListener("click",function(){doc.currentLayer=l.name;refreshLayers();refreshProp();
      toast("現在レイヤー："+l.name);});
    list.appendChild(row);
  });
  fillSelect($("propLayer"),doc.layers.map(function(l){return[l.name,l.name];}),
    selection.length&&byId(selection[0])?byId(selection[0]).layer:doc.currentLayer);
}
$("btnAddLayer").addEventListener("click",function(){
  var name=$("newLayerName").value.trim();
  if(!name){toast("レイヤー名を入れてください");return;}
  if(layerOf(name).name===name&&doc.layers.some(function(l){return l.name===name;})){toast("同名レイヤーがあります");return;}
  pushUndo();
  var colors=["#22d3ee","#a3e635","#fb923c","#e879f9","#facc15"];
  doc.layers.push({name:name,color:colors[doc.layers.length%colors.length],visible:true,locked:false});
  doc.currentLayer=name;$("newLayerName").value="";
  refreshLayers();toast("レイヤー「"+name+"」を追加");
});
function entityMeasure(e){
  if(e.type==="circle")return"円 R"+Engine.fmt(e.r)+" φ"+Engine.fmt(e.r*2)+" 面積"+(Math.PI*e.r*e.r/1e6).toFixed(2)+"m²";
  if(e.type==="arc")return"円弧 R"+Engine.fmt(e.r)+" 長さ"+Engine.fmt(e.r*Math.abs(e.a1-e.a0))+"mm";
  if(e.type==="dim")return dimTypeName(e.dimType)+" "+dimText(e);
  if(e.type==="text")return"文字「"+e.text+"」";
  if(e.type==="block"){var bsz2=blockSizeMm(e);
    return"ブロック「"+blockName(e.blockId)+"」 "+Engine.fmt(bsz2.w)+"×"+Engine.fmt(bsz2.h)+
      "mm（倍率 "+bsz2.scaleX.toFixed(2)+"×"+bsz2.scaleY.toFixed(2)+
      (e.keepAspect===false?"・縦横個別":"・縦横比固定")+"）";}
  if(e.pts&&e.pts.length>=2){
    var closed=e.closed||e.type==="rect"||e.type==="hatch"||e.type==="cloud";
    var s="長さ "+Engine.fmt(Engine.polyLength(e.pts,closed))+"mm";
    if(closed&&e.pts.length>=3)s+=" / 面積 "+(Engine.polygonArea(e.pts)/1e6).toFixed(2)+"m²";
    return s;
  }
  return e.type;
}
function refreshProp(){
  var info=$("propInfo");
  if(!selection.length){
    info.textContent="未選択\n現在レイヤー："+doc.currentLayer+"\n図形数："+doc.entities.length;
  }else if(selection.length===1){
    var e=byId(selection[0]);
    info.textContent=e.type+" / レイヤー "+e.layer+"\n"+entityMeasure(e)+
      "\n線種 "+ltDef(e.lt||"solid")[1]+" / 線幅 "+(e.lw||0.5)+
      (e.type==="dim"?"\n連想："+(e.refs&&e.refs.some(Boolean)?"あり（図形に追従）":"なし"):"");
    $("propLayer").value=e.layer;$("propLt").value=e.lt||"solid";$("propLw").value=String(e.lw||0.5);
  }else{
    var totalLen=0,totalArea=0;
    selection.map(byId).filter(Boolean).forEach(function(e){
      if(e.pts&&e.pts.length>=2){var cl=e.closed||e.type==="rect"||e.type==="hatch";
        totalLen+=Engine.polyLength(e.pts,cl);
        if(cl&&e.pts.length>=3)totalArea+=Engine.polygonArea(e.pts);}
    });
    info.textContent=selection.length+"件選択中\n合計長さ "+Engine.fmt(totalLen)+"mm"+
      (totalArea?"\n合計面積 "+(totalArea/1e6).toFixed(2)+"m²":"");
  }
  syncSelectedSizeInputs();
  updateStatus();
}
/* ---- スタンプ／ブロック拡縮UI ---- */
function selectedBlocks(){return selection.map(byId).filter(function(e){return e&&e.type==="block";});}
function fmtNum(v){return Math.round(v*100)/100;}
function syncPlacementInputs(){
  var base=blockBaseSizeForId(defaults.blockId);
  $("blockScaleX").value=fmtNum(defaults.blockScaleX);
  $("blockScaleY").value=fmtNum(defaults.blockScaleY);
  $("blockW").value=Math.round(base.w*defaults.blockScaleX);
  $("blockH").value=Math.round(base.h*defaults.blockScaleY);
  $("blockKeepAspect").checked=defaults.blockKeepAspect!==false;
  $("blockRot").value=defaults.blockRot||0;
}
function applyPlacementSize(source){
  var base=blockBaseSizeForId(defaults.blockId);
  var oldX=defaults.blockScaleX,oldY=defaults.blockScaleY,sx=oldX,sy=oldY;
  var keep=$("blockKeepAspect").checked;
  if(source==="scaleX")sx=clampBlockScale($("blockScaleX").value);
  else if(source==="scaleY")sy=clampBlockScale($("blockScaleY").value);
  else if(source==="w")sx=clampBlockScale((+$("blockW").value||base.w)/base.w);
  else if(source==="h")sy=clampBlockScale((+$("blockH").value||base.h)/base.h);
  if(keep&&(source==="scaleX"||source==="w"))sy=clampBlockScale(oldY*sx/oldX);
  if(keep&&(source==="scaleY"||source==="h"))sx=clampBlockScale(oldX*sy/oldY);
  defaults.blockScaleX=sx;defaults.blockScaleY=sy;
  defaults.blockScale=Math.sqrt(sx*sy);defaults.blockKeepAspect=keep;
  syncPlacementInputs();
}
["blockScaleX","blockScaleY","blockW","blockH"].forEach(function(id){
  $(id).addEventListener("change",function(){
    applyPlacementSize(id.replace("block","").toLowerCase().replace("scalex","scaleX").replace("scaley","scaleY"));
  });
});
$("blockKeepAspect").addEventListener("change",function(){
  defaults.blockKeepAspect=$("blockKeepAspect").checked;});
function syncSelectedSizeInputs(){
  var blocks=selectedBlocks(),panel=$("blockSizePanel");
  if(!panel)return;
  var active=document.activeElement&&document.activeElement.id||"";
  if(active.indexOf("sel")===0)return; /* 入力中は上書きしない */
  if(!blocks.length){
    $("selSizeNote").innerHTML="スタンプ／ブロックを選択すると、ここで倍率・実寸（mm）を数値指定できます。キャンバス上では選択時の<b>橙グリップ8方向</b>をドラッグでも拡縮でき（対側固定・Shiftで縦横比固定の入/切）、中心グリップは移動です。";
    return;
  }
  var sz=blockSizeMm(blocks[0]);
  $("selScaleX").value=fmtNum(sz.scaleX);$("selScaleY").value=fmtNum(sz.scaleY);
  $("selW").value=Math.round(sz.w);$("selH").value=Math.round(sz.h);
  $("selKeepAspect").checked=blocks[0].keepAspect!==false;
  $("selScaleRange").value=Math.max(-1,Math.min(1,Math.log10(Math.sqrt(sz.scaleX*sz.scaleY))));
  $("selSizeNote").textContent=(blocks.length>1?blocks.length+"件のブロックに一括適用。":"")+
    "現在 "+Engine.fmt(sz.w)+" × "+Engine.fmt(sz.h)+" mm（倍率 "+
    sz.scaleX.toFixed(2)+" × "+sz.scaleY.toFixed(2)+"）。橙グリップのドラッグでも拡縮できます。";
}
function applySelectedSize(source,value){
  var blocks=selectedBlocks();
  if(!blocks.length){toast("先にスタンプ／ブロックを選択してください");return;}
  var keep=$("selKeepAspect").checked;
  pushUndo();
  blocks.forEach(function(e){
    var sz=blockSizeMm(e),sx=sz.scaleX,sy=sz.scaleY;
    if(source==="scaleX"){var nx=clampBlockScale(value);
      if(keep)sy=clampBlockScale(sy*nx/sx);sx=nx;}
    else if(source==="scaleY"){var ny=clampBlockScale(value);
      if(keep)sx=clampBlockScale(sx*ny/sy);sy=ny;}
    else if(source==="w"){var wx=clampBlockScale((+value||sz.baseW)/sz.baseW);
      if(keep)sy=clampBlockScale(sy*wx/sx);sx=wx;}
    else if(source==="h"){var hy=clampBlockScale((+value||sz.baseH)/sz.baseH);
      if(keep)sx=clampBlockScale(sx*hy/sy);sy=hy;}
    else if(source==="factor"){sx=clampBlockScale(sx*value);sy=clampBlockScale(sy*value);}
    else if(source==="uniform"){sx=clampBlockScale(value);sy=clampBlockScale(value);}
    else if(source==="reset"){sx=1;sy=1;}
    e.keepAspect=keep;setBlockScale(e,sx,sy);
  });
  var fsz=blockSizeMm(blocks[0]);
  toast("拡縮："+Engine.fmt(fsz.w)+" × "+Engine.fmt(fsz.h)+" mm（倍率 "+
    fsz.scaleX.toFixed(2)+" × "+fsz.scaleY.toFixed(2)+"）");
  refreshProp();draw();scheduleAutosave();
}
[["selScaleX","scaleX"],["selScaleY","scaleY"],["selW","w"],["selH","h"]].forEach(function(pair){
  $(pair[0]).addEventListener("change",function(){applySelectedSize(pair[1],$(pair[0]).value);});
});
$("selKeepAspect").addEventListener("change",function(){
  var blocks=selectedBlocks();if(!blocks.length)return;
  pushUndo();blocks.forEach(function(e){e.keepAspect=$("selKeepAspect").checked;});
  refreshProp();draw();scheduleAutosave();
});
$("selScaleRange").addEventListener("change",function(){
  applySelectedSize("uniform",Math.pow(10,+$("selScaleRange").value));
});
document.querySelectorAll("[data-bscale]").forEach(function(b){
  b.addEventListener("click",function(){applySelectedSize("factor",+b.dataset.bscale);});
});
$("btnBlockScaleReset").addEventListener("click",function(){applySelectedSize("reset",1);});
function buildBlocks(){
  var grid=$("blockGrid");grid.innerHTML="";
  var q=($("blockSearch").value||"").trim();
  var cat=$("blockCat")?$("blockCat").value:"";
  var items=[];
  if(!cat||cat==="__basic"){
    items=items.concat(doc.customBlocks.map(function(b){return{id:b.id,name:"★"+b.name,glyph:"★"};}))
      .concat(BLOCKS.map(function(b){return{id:b[0],name:b[1],glyph:b[2]};}));
  }
  if(cat!=="__basic"){
    var mode=$("blockColorMode")?$("blockColorMode").value:"both";
    STAMP_BLOCKS.forEach(function(it,i){
      if(cat&&it.catName!==cat)return;
      if(mode!=="color")items.push({id:"stamp:"+it.id,name:it.name,svg:it.svg,cat:it.catName,kw:it.keywords||""});
      if(mode!=="bw"){var ci=COLOR_BLOCKS[i];
        if(ci)items.push({id:"cstamp:"+it.id,name:ci.name,svg:ci.svg,cat:ci.catName,kw:ci.keywords||""});}
    });
  }
  if(cat!=="__basic"){
    EXTRA_BLOCKS.forEach(function(it){
      if(cat&&it.catName!==cat)return;
      items.push({id:it.id,name:it.name,svg:it.svg,cat:it.catName,kw:it.keywords||""});
    });
  }
  var matched=items.filter(function(it){
    return !q||it.name.indexOf(q)>=0||(it.cat||"").indexOf(q)>=0||(it.kw||"").indexOf(q)>=0;
  });
  var CAP=120;
  matched.slice(0,CAP).forEach(function(it){
    var b=document.createElement("button");
    if(defaults.blockId===it.id)b.className="on";
    b.title=(it.cat?it.cat+" / ":"")+it.name;
    if(it.svg){b.innerHTML='<span class="thumb"></span><span></span>';b.children[0].innerHTML=it.svg;}
    else{b.innerHTML='<span class="gly"></span><span></span>';b.children[0].textContent=it.glyph;}
    b.children[1].textContent=it.name;
    b.addEventListener("click",function(){
      defaults.blockId=it.id;
      defaults.blockScaleX=clampBlockScale($("blockScaleX").value);
      defaults.blockScaleY=clampBlockScale($("blockScaleY").value);
      defaults.blockKeepAspect=$("blockKeepAspect").checked;
      defaults.blockRot=+$("blockRot").value||0;
      syncPlacementInputs();
      var pbase=blockBaseSizeForId(it.id);
      buildBlocks();setTool("blockTool");$("panel").classList.remove("open");
      toast("ブロック「"+it.name+"」：配置位置をクリック（"+
        Engine.fmt(pbase.w*defaults.blockScaleX)+"×"+
        Engine.fmt(pbase.h*defaults.blockScaleY)+"mm）");
    });
    grid.appendChild(b);
  });
  var info=$("blockInfo");
  if(info)info.textContent="白黒"+STAMP_BLOCKS.length.toLocaleString()+"点＋カラー"+COLOR_BLOCKS.length.toLocaleString()+"点＋絵文字"+EMOJI_BLOCKS.length.toLocaleString()+"点＋番号"+NUMBER_BLOCKS.length.toLocaleString()+"点＋基本・現場"+BLOCKS.length+"種（絵文字・番号は色切替によらず常時表示）。該当"+matched.length.toLocaleString()+"件"+
    (matched.length>CAP?"（先頭"+CAP+"件を表示。分類・検索で絞ってください）":"");
  if(!grid.children.length)grid.innerHTML='<p class="note">該当なし</p>';
}
$("blockSearch").addEventListener("input",buildBlocks);
$("blockCat").addEventListener("change",buildBlocks);
$("blockColorMode").addEventListener("change",buildBlocks);
$("blockRot").addEventListener("change",function(){defaults.blockRot=+$("blockRot").value||0;});
$("btnCustomBlock").addEventListener("click",function(){
  var name=$("customBlockName").value.trim();
  if(!name){toast("ブロック名を入れてください");return;}
  var targets=selection.map(byId).filter(Boolean);
  if(!targets.length){toast("登録する図形を選択してください");return;}
  var minx=1e18,miny=1e18,maxx=-1e18,maxy=-1e18;
  targets.forEach(function(e){var b=Engine.bbox(e);
    minx=Math.min(minx,b.minx);miny=Math.min(miny,b.miny);maxx=Math.max(maxx,b.maxx);maxy=Math.max(maxy,b.maxy);});
  var cx=(minx+maxx)/2,cy=(miny+maxy)/2;
  pushUndo();
  var id="custom_"+Date.now().toString(36);
  doc.customBlocks.push({id:id,name:name,entities:targets.map(function(e){
    var c=Engine.clone(e);delete c.id;c.refs=null;
    c.pts=e.pts.map(function(p){return{x:p.x-cx,y:p.y-cy};});
    return c;
  })});
  defaults.blockId=id;$("customBlockName").value="";
  buildBlocks();toast("オリジナルブロック「"+name+"」を登録");
});
/* 数量集計 */
function quantityData(){
  var byLayer={},blocks={},totalLen=0,totalArea=0;
  doc.entities.forEach(function(e){
    byLayer[e.layer]=byLayer[e.layer]||{count:0,len:0,area:0};
    byLayer[e.layer].count++;
    if(e.pts&&e.pts.length>=2&&e.type!=="dim"&&e.type!=="leader"){
      var cl=e.closed||e.type==="rect"||e.type==="hatch"||e.type==="cloud";
      var L=Engine.polyLength(e.pts,cl);
      byLayer[e.layer].len+=L;totalLen+=L;
      if(cl&&e.pts.length>=3){var A=Engine.polygonArea(e.pts);byLayer[e.layer].area+=A;totalArea+=A;}
    }
    if(e.type==="circle"){var A2=Math.PI*e.r*e.r;byLayer[e.layer].area+=A2;totalArea+=A2;
      byLayer[e.layer].len+=2*Math.PI*e.r;totalLen+=2*Math.PI*e.r;}
    if(e.type==="block"){var d=blockDef(e.blockId);
      var cu=doc.customBlocks.filter(function(b){return b.id===e.blockId;})[0];
      var nm=blockName(e.blockId);blocks[nm]=(blocks[nm]||0)+1;}
  });
  return{byLayer:byLayer,blocks:blocks,totalLen:totalLen,totalArea:totalArea};
}
function refreshQty(){
  var q=quantityData(),lines=["図形 "+doc.entities.length+"件 / 合計長さ "+(q.totalLen/1000).toFixed(2)+"m / 合計面積 "+(q.totalArea/1e6).toFixed(2)+"m²",""];
  Object.keys(q.byLayer).forEach(function(k){var v=q.byLayer[k];
    lines.push(k+"："+v.count+"件 長さ"+(v.len/1000).toFixed(2)+"m 面積"+(v.area/1e6).toFixed(2)+"m²");});
  var bk=Object.keys(q.blocks);
  if(bk.length){lines.push("","ブロック個数");bk.forEach(function(k){lines.push("　"+k+" × "+q.blocks[k]);});}
  $("qtyInfo").textContent=lines.join("\n");
}
$("btnQty").addEventListener("click",refreshQty);
function download(name,content,type){
  var blob=content instanceof Blob?content:new Blob([content],{type:type||"text/plain;charset=utf-8"});
  var a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(a.href);},4000);
}
function stamp(){var d=new Date();
  return d.getFullYear()+String(d.getMonth()+1).padStart(2,"0")+String(d.getDate()).padStart(2,"0")+"_"+
    String(d.getHours()).padStart(2,"0")+String(d.getMinutes()).padStart(2,"0");}
$("btnCsv").addEventListener("click",function(){
  var q=quantityData(),rows=[["区分","名前","件数","長さ_m","面積_m2"]];
  Object.keys(q.byLayer).forEach(function(k){var v=q.byLayer[k];
    rows.push(["レイヤー",k,v.count,(v.len/1000).toFixed(3),(v.area/1e6).toFixed(3)]);});
  Object.keys(q.blocks).forEach(function(k){rows.push(["ブロック",k,q.blocks[k],"",""]);});
  var csv="﻿"+rows.map(function(r){return r.map(function(c){
    return '"'+String(c).replace(/"/g,'""')+'"';}).join(",");}).join("\r\n");
  download("数量集計_"+stamp()+".csv",csv,"text/csv;charset=utf-8");
  toast("数量CSVを書き出しました");
});
/* JSON / 新規 / サンプル */
$("btnJsonSave").addEventListener("click",function(){
  download((doc.name||"図面")+"_"+stamp()+".json",JSON.stringify(doc,null,1),"application/json");
  toast("JSONを保存しました");
});
$("btnJsonLoad").addEventListener("click",function(){$("fileJson").click();});
$("fileJson").addEventListener("change",function(){
  var f=this.files[0];if(!f)return;
  f.text().then(function(txt){
    var d=JSON.parse(txt);
    if(!d||!Array.isArray(d.entities))throw new Error("形式が違います");
    pushUndo();doc=sanitizeDoc(Object.assign(emptyDoc(),d));selection=[];draft=null;
    loadUnderlayImage();refreshAll();zoomFit();
    toast("JSONを読み込みました（"+doc.entities.length+"件）");
  }).catch(function(err){toast("読込失敗："+err.message);});
  this.value="";
});
$("btnNew").addEventListener("click",function(){
  pushUndo();doc=emptyDoc();selection=[];draft=null;underlayImg=null;
  refreshAll();zoomFit();toast("新規図面（戻すで復旧可）");
});
$("btnSample").addEventListener("click",function(){
  pushUndo();doc=sampleDoc();selection=[];draft=null;underlayImg=null;
  refreshAll();zoomFit();toast("サンプル図面に戻しました");
});
$("btnUndo").addEventListener("click",doUndo);
$("btnRedo").addEventListener("click",doRedo);
$("btnPng").addEventListener("click",function(){
  var keepSel=selection,keepSnap=hoverSnap;
  selection=[];hoverSnap=null;draw();
  cv.toBlob(function(blob){
    download((doc.name||"図面")+"_"+stamp()+".png",blob);
    selection=keepSel;hoverSnap=keepSnap;draw();
    toast("PNGを書き出しました");
  });
});
["frameOn","frameSize","frameScale","titleSite","titleName"].forEach(function(id){
  $(id).addEventListener("input",draw);$(id).addEventListener("change",draw);
});
/* 下絵 */
function loadUnderlayImage(){
  underlayImg=null;
  if(doc.underlay&&doc.underlay.dataUrl){
    var img=new Image();
    img.onload=function(){underlayImg=img;draw();};
    img.src=doc.underlay.dataUrl;
    $("underInfo").textContent="下絵："+doc.underlay.name+" / 幅"+Engine.fmt(doc.underlay.widthMm)+"mm";
    $("underW").value=doc.underlay.widthMm;$("underOp").value=Math.round(doc.underlay.opacity*100);
    $("underX").value=doc.underlay.x;$("underY").value=doc.underlay.y;
  }else{
    $("underInfo").textContent="下絵なし。上部の「PDF/画像下絵」から読み込み（PDFは1ページ目）。";
  }
}
$("btnUnder").addEventListener("click",function(){$("fileUnder").click();});
$("fileUnder").addEventListener("change",function(){
  var f=this.files[0];if(!f)return;this.value="";
  function setUnder(dataUrl){
    pushUndo();
    doc.underlay={name:f.name,dataUrl:dataUrl,widthMm:+$("underW").value||20000,
      opacity:(+$("underOp").value||45)/100,x:+$("underX").value||0,y:+$("underY").value||0};
    loadUnderlayImage();scheduleAutosave();
    toast("下絵を読み込みました。幅mmで実寸合わせをしてください");
    showTab("layer");
  }
  if(f.type==="application/pdf"||/\.pdf$/i.test(f.name)){
    if(!window.pdfjsLib){toast("PDFライブラリ読込中です。少し待って再試行してください");return;}
    pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    f.arrayBuffer().then(function(buf){return pdfjsLib.getDocument({data:buf}).promise;})
      .then(function(pdf){return pdf.getPage(1);})
      .then(function(page){
        var vp=page.getViewport({scale:2});
        var c=document.createElement("canvas");c.width=vp.width;c.height=vp.height;
        return page.render({canvasContext:c.getContext("2d"),viewport:vp}).promise.then(function(){
          setUnder(c.toDataURL("image/png"));
        });
      }).catch(function(err){toast("PDF読込失敗："+err.message);});
  }else{
    var reader=new FileReader();
    reader.onload=function(){setUnder(reader.result);};
    reader.readAsDataURL(f);
  }
});
$("btnUnderApply").addEventListener("click",function(){
  if(!doc.underlay){toast("下絵がありません");return;}
  pushUndo();
  doc.underlay.widthMm=+$("underW").value||20000;
  doc.underlay.opacity=Math.max(0.05,Math.min(1,(+$("underOp").value||45)/100));
  doc.underlay.x=+$("underX").value||0;doc.underlay.y=+$("underY").value||0;
  loadUnderlayImage();draw();toast("下絵設定を適用");
});
$("btnUnderDel").addEventListener("click",function(){
  if(!doc.underlay)return;
  pushUndo();doc.underlay=null;underlayImg=null;loadUnderlayImage();draw();toast("下絵を外しました");
});

/* ---------- PDF出力（用紙・縮尺・表題欄、300dpi白地） ---------- */
function pdfPagePt(size){
  var sizes={A4:[297,210],A3:[420,297],A2:[594,420]},sz=sizes[size]||sizes.A3;
  return{wMm:sz[0],hMm:sz[1],wPt:sz[0]*72/25.4,hPt:sz[1]*72/25.4};
}
function buildPdfBlob(jpegBytes,page){
  var enc=new TextEncoder(),parts=[],offsets=[],pos=0;
  function push(x){var b=typeof x==="string"?enc.encode(x):x;parts.push(b);pos+=b.length;}
  function obj(n,body){offsets[n]=pos;push(n+" 0 obj\n");push(body);push("\nendobj\n");}
  push("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");
  obj(1,"<< /Type /Catalog /Pages 2 0 R >>");
  obj(2,"<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(3,"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+page.wPt.toFixed(2)+" "+page.hPt.toFixed(2)+
    "] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>");
  offsets[4]=pos;
  push("4 0 obj\n<< /Type /XObject /Subtype /Image /Width "+page.pxW+" /Height "+page.pxH+
    " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+jpegBytes.length+" >>\nstream\n");
  push(jpegBytes);push("\nendstream\nendobj\n");
  var content="q "+page.wPt.toFixed(2)+" 0 0 "+page.hPt.toFixed(2)+" 0 0 cm /Im1 Do Q";
  obj(5,"<< /Length "+content.length+" >>\nstream\n"+content+"\nendstream");
  var xref=pos;
  push("xref\n0 6\n0000000000 65535 f \n");
  for(var i=1;i<=5;i++)push(String(offsets[i]).padStart(10,"0")+" 00000 n \n");
  push("trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n");
  return new Blob(parts,{type:"application/pdf"});
}
function exportPdf(){
  var waits=doc.entities.filter(function(e){return e.type==="block"&&stampDef(e.blockId);})
    .map(function(e){var st=stampDef(e.blockId),img=stampImgCache[st.id];
      if(img&&img.complete&&img.naturalWidth)return Promise.resolve();
      return new Promise(function(res){
        img=new Image();stampImgCache[st.id]=img;
        img.onload=res;img.onerror=res;
        img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(st.svg);
      });});
  Promise.all(waits).then(function(){exportPdfNow();});
}
function exportPdfNow(){
  var size=$("frameSize").value,sc=+$("frameScale").value||100;
  var page=pdfPagePt(size),DPI=300;
  page.pxW=Math.round(page.wMm/25.4*DPI);page.pxH=Math.round(page.hMm/25.4*DPI);
  var pc=document.createElement("canvas");pc.width=page.pxW;pc.height=page.pxH;
  var keep={ctx:ctx,CW:CW,CH:CH,DPR:DPR,view:view,sel:selection,snap:hoverSnap,draft:draft};
  ctx=pc.getContext("2d");CW=page.pxW;CH=page.pxH;DPR=1;
  view={cx:page.wMm*sc/2,cy:page.hMm*sc/2,scale:page.pxW/(page.wMm*sc)};
  selection=[];hoverSnap=null;draft=null;printMode=true;
  try{draw();}finally{
    printMode=false;ctx=keep.ctx;CW=keep.CW;CH=keep.CH;DPR=keep.DPR;view=keep.view;
    selection=keep.sel;hoverSnap=keep.snap;draft=keep.draft;draw();
  }
  pc.toBlob(function(blob){
    if(!blob){toast("PDF出力に失敗しました");return;}
    blob.arrayBuffer().then(function(buf){
      download((doc.name||"図面")+"_"+size+"_1-"+sc+"_"+stamp()+".pdf",
        buildPdfBlob(new Uint8Array(buf),page));
      toast("PDFを書き出しました（"+size+"横・縮尺1:"+sc+"・300dpi・表題欄付き）");
    });
  },"image/jpeg",0.92);
}
$("btnPdfOut").addEventListener("click",exportPdf);
/* ---------- DXF ---------- */
function dxfColor(hex){
  var table={"#f87171":1,"#facc15":2,"#34d399":3,"#22d3ee":4,"#38bdf8":5,"#e879f9":6,"#e8edf5":7,"#94a3b8":8,"#64748b":9,"#fb923c":30,"#f472b6":211,"#a78bfa":171};
  return table[(hex||"").toLowerCase()]||7;
}
function buildDxf(d){
  var out=[];
  function P(c,v){out.push(String(c));out.push(String(v));}
  P(0,"SECTION");P(2,"HEADER");
  P(9,"$ACADVER");P(1,"AC1024");
  P(9,"$INSUNITS");P(70,4);            /* 4 = mm */
  P(9,"$MEASUREMENT");P(70,1);
  P(0,"ENDSEC");
  P(0,"SECTION");P(2,"TABLES");
  P(0,"TABLE");P(2,"LTYPE");P(70,LINETYPES.length);
  LINETYPES.forEach(function(l){
    P(0,"LTYPE");P(2,l[0].toUpperCase());P(70,0);P(3,l[1]);P(72,65);
    var pat=l[2]||[];P(73,pat.length);P(40,pat.reduce(function(s,v){return s+v;},0));
    pat.forEach(function(v,i){P(49,i%2===0?v:-v);P(74,0);});
  });
  P(0,"ENDTAB");
  P(0,"TABLE");P(2,"LAYER");P(70,d.layers.length);
  d.layers.forEach(function(l){
    P(0,"LAYER");P(2,l.name);P(70,l.locked?4:0);P(62,dxfColor(l.color));P(6,"CONTINUOUS");
  });
  P(0,"ENDTAB");P(0,"ENDSEC");
  if(d.customBlocks&&d.customBlocks.length){
    P(0,"SECTION");P(2,"BLOCKS");
    d.customBlocks.forEach(function(b){
      P(0,"BLOCK");P(8,"0");P(2,b.id);P(70,0);P(10,0);P(20,0);P(30,0);P(3,b.id);P(1,"");
      b.entities.forEach(function(e){dxfEntity(P,e,d,true);});
      P(0,"ENDBLK");P(8,"0");
    });
    P(0,"ENDSEC");
  }
  P(0,"SECTION");P(2,"ENTITIES");
  d.entities.forEach(function(e){
    var l=d.layers.filter(function(x){return x.name===e.layer;})[0];
    if(l&&!l.visible)return;
    dxfEntity(P,e,d,false);
  });
  P(0,"ENDSEC");P(0,"EOF");
  return out.join("\r\n")+"\r\n";
}
function dxfEntity(P,e,d,inBlock){
  function head(type){P(0,type);P(8,e.layer||"0");
    if(e.color)P(62,dxfColor(e.color));
    if(e.lt&&e.lt!=="solid")P(6,e.lt.toUpperCase());
    if(e.lw)P(370,Math.round(e.lw*100));}
  function pt3(p){P(10,p.x.toFixed(3));P(20,p.y.toFixed(3));P(30,0);}
  var i;
  if(e.type==="line"||e.type==="leader"){
    for(i=1;i<e.pts.length;i++){head("LINE");pt3(e.pts[i-1]);
      P(11,e.pts[i].x.toFixed(3));P(21,e.pts[i].y.toFixed(3));P(31,0);}
    if(e.type==="leader"&&e.text){head("TEXT");pt3(e.pts[2]);P(40,e.size||300);P(1,e.text);}
  }else if(e.type==="poly"||e.type==="rect"||e.type==="cloud"||e.type==="hatch"){
    head("LWPOLYLINE");P(90,e.pts.length);
    P(70,(e.closed||e.type!=="poly")?1:0);
    e.pts.forEach(function(p){P(10,p.x.toFixed(3));P(20,p.y.toFixed(3));});
    if(e.type==="hatch"){head("TEXT");pt3(e.pts[0]);P(40,240);
      P(1,"HATCH:"+(e.hatch||"")+" gap"+(e.hatchGap||300));}
  }else if(e.type==="circle"){
    head("CIRCLE");pt3(e.pts[0]);P(40,e.r.toFixed(3));
  }else if(e.type==="arc"){
    head("ARC");pt3(e.pts[0]);P(40,e.r.toFixed(3));
    P(50,(e.a0*180/Math.PI).toFixed(3));P(51,(e.a1*180/Math.PI).toFixed(3));
  }else if(e.type==="text"){
    head("TEXT");pt3(e.pts[0]);P(40,e.size||300);P(1,e.text||"");
  }else if(e.type==="block"){
    var cu=(d.customBlocks||[]).filter(function(b){return b.id===e.blockId;})[0];
    if(cu&&!inBlock){
      var isc=blockScaleXY(e);
      head("INSERT");P(2,e.blockId);pt3(e.pts[0]);
      P(41,isc.x);P(42,isc.y);P(50,e.rot||0);
    }else{
      var def=blockDef(e.blockId),r=620*blockScaleXY(e).x;
      head("TEXT");P(10,(e.pts[0].x-r).toFixed(3));P(20,(e.pts[0].y-r-420).toFixed(3));P(30,0);
      var sd=stampDef(e.blockId);
      P(40,340);P(1,sd&&sd.label?sd.label:"BLOCK:"+blockName(e.blockId));
    }
  }else if(e.type==="dim"){
    /* 寸法はLINE+TEXTへ分解（見た目優先・再編集時は寸法に戻らない） */
    var p=resolveDimPoints(e);
    var pairs=[[p[0],p[1]]];
    if(p[2])pairs.push([p[0],p[2]],[p[1],p[2]]);
    pairs.forEach(function(pr){head("LINE");pt3(pr[0]);
      P(11,pr[1].x.toFixed(3));P(21,pr[1].y.toFixed(3));P(31,0);});
    var mid=p[2]||Engine.mid(p[0],p[1]);
    head("TEXT");pt3(mid);P(40,e.dimStyle==="siteBig"?700:340);P(1,dimText(e));
  }
}
$("btnDxfOut").addEventListener("click",function(){
  download((doc.name||"図面")+"_"+stamp()+".dxf",buildDxf(doc),"application/dxf");
  toast("DXFを書き出しました（mm単位宣言・レイヤー・線種付き）");
});
$("btnDxfIn").addEventListener("click",function(){$("fileDxf").click();});
$("fileDxf").addEventListener("change",function(){
  var f=this.files[0];if(!f)return;this.value="";
  f.text().then(function(txt){
    var ents=parseDxf(txt);
    if(!ents.length){toast("DXFから図形を読めませんでした");return;}
    pushUndo();
    ents.forEach(function(e){
      if(!doc.layers.some(function(l){return l.name===e.layer;}))
        doc.layers.push({name:e.layer,color:"#e8edf5",visible:true,locked:false});
      doc.entities.push(e);
    });
    refreshAll();zoomFit();
    toast("DXF読込："+ents.length+"件を追加");
  }).catch(function(err){toast("DXF読込失敗："+err.message);});
});
function parseDxf(txt){
  var lines=txt.split(/\r\n|\r|\n/),pairs=[];
  for(var i=0;i+1<lines.length;i+=2)pairs.push([lines[i].trim(),lines[i+1]]);
  var ents=[],cur=null;
  function flush(){
    if(!cur)return;
    var e=null;
    if(cur.type==="LINE"&&cur.x1!==undefined)
      e={type:"line",pts:[{x:cur.x,y:cur.y},{x:cur.x1,y:cur.y1}]};
    else if(cur.type==="LWPOLYLINE"&&cur.pts.length>=2)
      e={type:"poly",pts:cur.pts,closed:!!(cur.flags&1)};
    else if(cur.type==="CIRCLE"&&cur.r)
      e={type:"circle",pts:[{x:cur.x,y:cur.y}],r:cur.r};
    else if(cur.type==="ARC"&&cur.r)
      e={type:"arc",pts:[{x:cur.x,y:cur.y}],r:cur.r,a0:(cur.a0||0)*Math.PI/180,a1:(cur.a1||0)*Math.PI/180};
    else if(cur.type==="TEXT"&&cur.text)
      e={type:"text",pts:[{x:cur.x||0,y:cur.y||0}],text:cur.text,size:cur.h||300};
    else if(cur.type==="POINT")
      e={type:"block",pts:[{x:cur.x||0,y:cur.y||0}],blockId:"gridmark",scale:0.6,rot:0};
    if(e){e.id=uid();e.layer=cur.layer||"背景図面";e.lt="solid";e.lw=0.5;ents.push(e);}
    cur=null;
  }
  var inEntities=false;
  pairs.forEach(function(pr){
    var code=pr[0],val=pr[1];
    if(code==="2"&&val.trim()==="ENTITIES")inEntities=true;
    if(!inEntities)return;
    if(code==="0"){
      flush();
      var t=val.trim();
      if(["LINE","LWPOLYLINE","CIRCLE","ARC","TEXT","POINT"].indexOf(t)>=0)
        cur={type:t,pts:[],layer:"背景図面"};
      if(t==="ENDSEC")inEntities=false;
      return;
    }
    if(!cur)return;
    var num=parseFloat(val);
    if(code==="8")cur.layer=val.trim();
    else if(code==="10"){cur.x=num;if(cur.type==="LWPOLYLINE")cur._px=num;}
    else if(code==="20"){cur.y=num;if(cur.type==="LWPOLYLINE"&&cur._px!==undefined){cur.pts.push({x:cur._px,y:num});cur._px=undefined;}}
    else if(code==="11")cur.x1=num;
    else if(code==="21")cur.y1=num;
    else if(code==="40"){if(cur.type==="TEXT")cur.h=num;else cur.r=num;}
    else if(code==="50")cur.a0=num;
    else if(code==="51")cur.a1=num;
    else if(code==="70")cur.flags=parseInt(val,10)||0;
    else if(code==="1")cur.text=val;
  });
  flush();
  return ents;
}
/* ---------- 自己テスト ---------- */
function runSelfTests(){
  var results=[];
  function check(name,fn){
    try{var r=fn();results.push({name:name,pass:!!r,detail:typeof r==="string"?r:""});}
    catch(err){results.push({name:name,pass:false,detail:err.message});}
  }
  check("座標変換の往復（Y反転含む）",function(){
    var v={cx:5000,cy:3000,scale:0.05},p={x:12345,y:-678};
    var s=Engine.worldToScreen(p,v,1200,800),b=Engine.screenToWorld(s,v,1200,800);
    return Math.abs(b.x-p.x)<1e-6&&Math.abs(b.y-p.y)<1e-6;
  });
  check("連続線：長さ・面積・閉判定",function(){
    var pts=[{x:0,y:0},{x:3000,y:0},{x:3000,y:4000}];
    return Engine.polyLength(pts,false)===7000&&
      Math.abs(Engine.polygonArea([{x:0,y:0},{x:2000,y:0},{x:2000,y:1000},{x:0,y:1000}])-2e6)<1;
  });
  check("スナップ優先順位：端点＞中点＞近接",function(){
    var ents=[{id:"a",type:"line",pts:[{x:0,y:0},{x:2000,y:0}]},
              {id:"b",type:"line",pts:[{x:1000,y:-500},{x:1000,y:500}]}];
    var s1=Engine.snap(ents,{x:60,y:40},{tol:300,enabled:{}});
    var s2=Engine.snap(ents,{x:1030,y:30},{tol:300,enabled:{}});
    return s1.type==="endpoint"&&s2.type==="intersection";
  });
  check("スナップ：中心・四半円・垂線・接線",function(){
    var ents=[{id:"c",type:"circle",pts:[{x:0,y:0}],r:1000},
              {id:"l",type:"line",pts:[{x:3000,y:0},{x:3000,y:4000}]}];
    var cen=Engine.snap(ents,{x:50,y:50},{tol:300,enabled:{}});
    var quad=Engine.snap(ents,{x:1020,y:40},{tol:300,enabled:{}});
    var perp=Engine.snap(ents,{x:3020,y:1520},{tol:300,enabled:{},from:{x:0,y:1500}});
    var tan=Engine.snapCandidates(ents,{x:600,y:820},{tol:400,enabled:{},from:{x:3000,y:0}})
      .some(function(c){return c.type==="tangent";});
    return cen.type==="center"&&quad.type==="quadrant"&&perp.type==="perpendicular"&&tan;
  });
  check("延長（EXTEND）：境界交点まで",function(){
    var target=Engine.extendEndpoint([{x:0,y:0},{x:2000,y:0}],1,
      [[{x:5000,y:-1000},{x:5000,y:1000}]]);
    return target&&Math.abs(target.x-5000)<1e-6;
  });
  check("分割（BREAK）：連続線を2本に",function(){
    var r=Engine.breakPolyline([{x:0,y:0},{x:4000,y:0},{x:4000,y:3000}],false,{x:2000,y:80});
    return r&&r.parts.length===2&&Math.abs(r.point.x-2000)<1e-6;
  });
  check("ストレッチ：窓内の頂点だけ移動",function(){
    var ents=[{id:"s",type:"poly",pts:[{x:0,y:0},{x:4000,y:0}]}];
    var moved=Engine.stretchEntities(ents,{minx:3000,miny:-500,maxx:5000,maxy:500},1000,0);
    return moved===1&&ents[0].pts[0].x===0&&ents[0].pts[1].x===5000;
  });
  check("窓選択／交差選択の区別",function(){
    var ents=[{id:"in",type:"line",pts:[{x:100,y:100},{x:900,y:900}]},
              {id:"cross",type:"line",pts:[{x:-500,y:500},{x:1500,y:500}]}];
    var rect={minx:0,miny:0,maxx:1000,maxy:1000};
    var win=Engine.windowSelect(ents,rect,false),cro=Engine.windowSelect(ents,rect,true);
    return win.length===1&&win[0]==="in"&&cro.length===2;
  });
  check("連想寸法：図形移動に追従",function(){
    var keep=doc;
    doc=emptyDoc();
    var wall={id:"w1",type:"rect",layer:"既存",pts:[{x:0,y:0},{x:6000,y:0},{x:6000,y:3000},{x:0,y:3000}],closed:true};
    var dim={id:"d1",type:"dim",layer:"寸法・文字",dimType:"horiz",dimStyle:"std",
      pts:[{x:0,y:0},{x:6000,y:0},{x:3000,y:-1000}],refs:[{id:"w1",idx:0},{id:"w1",idx:1},null]};
    doc.entities=[wall,dim];
    var before=dimValue(dim);
    wall.pts[1].x=9000;
    var after=dimValue(dim);
    doc=keep;
    return before===6000&&after===9000;
  });
  check("種類数：ハッチ15・矢印15・線種20・ブロック基本+50",function(){
    return HATCHES.length===15&&ARROWS.length===15&&LINETYPES.length===20&&BLOCKS.length>=58;
  });
  check("寸法タイプ17種・スタイル13種",function(){
    return DIM_TYPES.length>=17&&DIM_STYLES.length>=13;
  });
  check("DXF：mm単位宣言（INSUNITS=4）・レイヤー・線種",function(){
    var dxf=buildDxf(sampleDoc());
    return dxf.indexOf("$INSUNITS")>=0&&/\$INSUNITS\r\n70\r\n4/.test(dxf)&&
      dxf.indexOf("LWPOLYLINE")>=0&&dxf.indexOf("解体")>=0&&dxf.indexOf("CENTER")>=0;
  });
  check("DXF往復：書出→読込で図形が戻る",function(){
    var ents=parseDxf(buildDxf(sampleDoc()));
    return ents.length>=10&&ents.some(function(e){return e.type==="circle";});
  });
  check("スタンプブロック3,909点を取り込み",function(){
    return STAMP_BLOCKS.length===3909&&!!stampDef("stamp:"+STAMP_BLOCKS[0].id);
  });
  check("カラーブロック3,909点（分類別2色・黒残りなし）",function(){
    return COLOR_BLOCKS.length===3909&&COLOR_BLOCKS.every(function(it){
      return it.svg.indexOf("#111111")<0&&/#[0-9a-f]{6}/i.test(it.svg);})&&
      !!stampDef("cstamp:"+STAMP_BLOCKS[0].id);
  });
  check("PDF：A3横ページ寸法（420×297mm→pt）",function(){
    var pg=pdfPagePt("A3");
    return Math.abs(pg.wPt-1190.55)<1&&Math.abs(pg.hPt-841.89)<1;
  });
  check("ブロック拡縮：グリップで縦横個別・対側固定",function(){
    var orig={center:{x:0,y:0},hw:620,hh:620,baseW:1240,baseH:1240,rot:0};
    var r=resizeBlockByGrip(orig,{sx:1,sy:1},{x:1240,y:620},false);
    return Math.abs(r.w-1860)<1e-6&&Math.abs(r.h-1240)<1e-6&&
      Math.abs(r.scaleX-1.5)<1e-6&&Math.abs(r.scaleY-1)<1e-6&&
      Math.abs(r.center.x-310)<1e-6&&Math.abs(r.center.y-0)<1e-6;
  });
  check("ブロック拡縮：縦横比固定・実寸mm・回転グリップ",function(){
    var orig={center:{x:0,y:0},hw:620,hh:620,baseW:1240,baseH:1240,rot:0};
    var r=resizeBlockByGrip(orig,{sx:1,sy:1},{x:1240,y:620},true);
    var e={type:"block",blockId:"cone",pts:[{x:0,y:0}],rot:90};
    setBlockScale(e,2,0.5);
    var sz=blockSizeMm(e),gps=blockGripPoints(e);
    return Math.abs(r.w-1860)<1e-6&&Math.abs(r.h-1860)<1e-6&&
      sz.w===2480&&sz.h===620&&gps.length===8&&
      Math.abs(gps[4].point.x-(-310))<1e-6&&Math.abs(gps[4].point.y-1240)<1e-6;
  });
  check("絵文字ブロック：全カテゴリ3,700点超",function(){
    var cats={};EMOJI_BLOCKS.forEach(function(it){cats[it.catName]=1;});
    return EMOJI_BLOCKS.length>=3700&&Object.keys(cats).length>=9&&
      EMOJI_BLOCKS.every(function(it){return it.svg.indexOf("<text")>=0&&!!stampDef(it.id);});
  });
  check("番号ブロック：通り芯・部屋・設備など大量生成",function(){
    var cats={};NUMBER_BLOCKS.forEach(function(it){cats[it.catName]=1;});
    var ids={};var dup=NUMBER_BLOCKS.some(function(it){
      if(ids[it.id])return true;ids[it.id]=1;return false;});
    return NUMBER_BLOCKS.length>=5000&&Object.keys(cats).length>=6&&!dup&&
      NUMBER_BLOCKS.some(function(it){return it.label==="X1"&&it.catName.indexOf("通り芯")>=0;})&&
      NUMBER_BLOCKS.some(function(it){return it.label==="AHU-1";})&&
      NUMBER_BLOCKS.some(function(it){return it.label==="101";})&&
      NUMBER_BLOCKS.every(function(it){return it.svg.indexOf(escSvgText(it.label))>=0;});
  });
  check("絵文字・番号：拡縮とDXFラベル",function(){
    var e1={type:"block",blockId:EMOJI_BLOCKS[0].id,pts:[{x:0,y:0}],rot:0};
    setBlockScale(e1,2,0.5);
    var sz=blockSizeMm(e1);
    var num=NUMBER_BLOCKS.filter(function(it){return it.label==="X10";})[0];
    var d=emptyDoc();d.entities=[{id:"n1",type:"block",layer:"寸法・文字",
      pts:[{x:0,y:0}],blockId:num.id,rot:0}];
    var dxf=buildDxf(d);
    return sz.w===2800&&sz.h===700&&dxf.indexOf("\r\nX10\r\n")>=0;
  });
  check("オフセット：平行線が距離どおり",function(){
    var e={id:"o",type:"line",pts:[{x:0,y:0},{x:4000,y:0}],layer:"新設"};
    var c=Engine.offsetEntity(e,500,{x:2000,y:1000});
    return Math.abs(Math.abs(c.pts[0].y)-500)<1&&c.pts[0].y>0;
  });
  var list=$("testList");list.innerHTML="";
  var pass=0;
  results.forEach(function(r){
    if(r.pass)pass++;
    var row=document.createElement("div");row.className="testrow";
    row.innerHTML='<span class="st '+(r.pass?"pass":"fail")+'">'+(r.pass?"PASS":"FAIL")+'</span><span></span>';
    row.children[1].textContent=r.name+(r.detail?" — "+r.detail:"");
    list.appendChild(row);
  });
  $("testChip").innerHTML="自己テスト <b>"+pass+"/"+results.length+"</b>";
  return results;
}
$("btnRetest").addEventListener("click",function(){
  var r=runSelfTests();
  toast("自己テスト "+r.filter(function(x){return x.pass;}).length+"/"+r.length+" 合格");
});
function sanitizeDoc(d){
  /* 読込JSON・自動保存の検証: 色は16進のみ、下絵はdata:imageのみ許可 */
  var hex=/^#[0-9a-fA-F]{6}$/;
  (d.layers||[]).forEach(function(l){if(!hex.test(l.color||""))l.color="#94a3b8";
    l.name=String(l.name||"レイヤー");l.visible=l.visible!==false;l.locked=!!l.locked;});
  (d.entities||[]).forEach(function(e){if(e.color&&!hex.test(e.color))delete e.color;
    if(e.type==="block"){var sc=blockScaleXY(e);setBlockScale(e,sc.x,sc.y);}});
  if(d.underlay&&!/^data:image\//.test(d.underlay.dataUrl||""))d.underlay=null;
  if(!Array.isArray(d.customBlocks))d.customBlocks=[];
  return d;
}
function refreshAll(){
  refreshLayers();refreshProp();buildBlocks();syncPlacementInputs();refreshQty();draw();
}

/* ---------- メニュー / Nextcloud / 自動バックアップ ---------- */
document.querySelectorAll(".menuBtn").forEach(function(b){
  b.addEventListener("click",function(ev){
    ev.stopPropagation();
    var panel=$(b.dataset.menu),was=panel.classList.contains("open");
    document.querySelectorAll(".menuPanel").forEach(function(x){x.classList.remove("open");});
    if(!was)panel.classList.add("open");
  });
});
document.addEventListener("click",function(){
  document.querySelectorAll(".menuPanel").forEach(function(x){x.classList.remove("open");});
});
var csv2=$("btnCsv2");if(csv2)csv2.addEventListener("click",function(){$("btnCsv").click();});
function ncSettings(){
  try{return JSON.parse(localStorage.getItem("cadNcSettings")||"{}");}catch(e){return{};}
}
function ncSaveSettings(){
  var s={url:$("ncUrl").value.trim(),user:$("ncUser").value.trim(),
    appPassword:$("ncPass").value,dir:$("ncDir").value.trim()||"CAD"};
  try{localStorage.setItem("cadNcSettings",JSON.stringify(s));}catch(e){}
  return s;
}
function ncInitInputs(){
  var s=ncSettings();
  $("ncUrl").value=s.url||"";$("ncUser").value=s.user||"";
  $("ncPass").value=s.appPassword||"";$("ncDir").value=s.dir||"CAD";
  ["ncUrl","ncUser","ncPass","ncDir"].forEach(function(id){
    $(id).addEventListener("change",ncSaveSettings);});
}
function ncApi(action,extra){
  var s=ncSaveSettings();
  if(!s.url||!s.user||!s.appPassword){
    toast("Nextcloud接続設定を入れてください（集計・保存タブ）");
    showTab("io");$("panel").classList.add("open");
    return Promise.reject(new Error("未設定"));
  }
  return fetch("api/nextcloud",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify(Object.assign({action:action,nc:s},extra||{}))})
    .then(function(r){return r.json().then(function(j){
      if(!j.ok)throw new Error(j.error||"Nextcloudエラー");return j;});});
}
function ncSaveDoc(name){
  return ncApi("save",{name:name||((doc.name||"図面")+".json"),
    content:JSON.stringify(doc,null,1)});
}
function ncListFiles(){
  ncApi("list").then(function(j){
    var box=$("ncFiles");box.innerHTML="";
    var files=(j.files||[]).filter(function(f){return /\.json$/i.test(f.name);});
    if(!files.length){box.innerHTML='<p class="note">JSONファイルがありません</p>';}
    files.forEach(function(f){
      var row=document.createElement("div");row.className="ncrow";
      var nm=document.createElement("span");nm.className="nm";
      nm.textContent=f.name+"（"+Math.round((f.size||0)/1024)+"KB）";
      var open=document.createElement("button");open.textContent="読込";
      open.addEventListener("click",function(){
        ncApi("open",{name:f.name}).then(function(r){
          var d=JSON.parse(r.content);
          if(!d||!Array.isArray(d.entities))throw new Error("形式が違います");
          pushUndo();doc=sanitizeDoc(Object.assign(emptyDoc(),d));
          selection=[];draft=null;loadUnderlayImage();refreshAll();zoomFit();
          toast("Nextcloudから読み込みました："+f.name);
        }).catch(function(e){toast("読込失敗："+e.message);});
      });
      var del=document.createElement("button");del.textContent="削除";
      del.addEventListener("click",function(){
        if(!confirm(f.name+" を削除しますか"))return;
        ncApi("delete",{name:f.name}).then(function(){toast("削除しました");ncListFiles();})
          .catch(function(e){toast("削除失敗："+e.message);});
      });
      row.appendChild(nm);row.appendChild(open);row.appendChild(del);box.appendChild(row);
    });
    showTab("io");$("panel").classList.add("open");
  }).catch(function(e){if(e.message!=="未設定")toast("一覧失敗："+e.message);});
}
function bkSettings(){
  try{return JSON.parse(localStorage.getItem("cadBackupSettings")||"{}");}catch(e){return{};}
}
function bkSaveSettings(){
  var s={where:$("bkWhere").value,min:+$("bkMin").value||5,keep:+$("bkKeep").value||10};
  try{localStorage.setItem("cadBackupSettings",JSON.stringify(s));}catch(e){}
  return s;
}
function bkLocalList(){
  try{return JSON.parse(localStorage.getItem("cadBackups")||"[]");}catch(e){return[];}
}
function bkRenderList(){
  var box=$("bkList");if(!box)return;box.innerHTML="";
  bkLocalList().slice().reverse().forEach(function(b){
    var row=document.createElement("div");row.className="ncrow";
    var nm=document.createElement("span");nm.className="nm";nm.textContent="ローカル "+b.at;
    var btn=document.createElement("button");btn.textContent="復元";
    btn.addEventListener("click",function(){
      pushUndo();doc=sanitizeDoc(Object.assign(emptyDoc(),JSON.parse(b.json)));
      selection=[];draft=null;loadUnderlayImage();refreshAll();zoomFit();
      toast("バックアップから復元しました（"+b.at+"）");
    });
    row.appendChild(nm);row.appendChild(btn);box.appendChild(row);
  });
}
var bkLastJson="";
function bkRun(manual){
  var s=bkSaveSettings();
  if(s.where==="none"&&!manual)return;
  var json=JSON.stringify(doc);
  if(!manual&&json===bkLastJson)return;
  bkLastJson=json;
  var now=new Date(),at=now.getFullYear()+"-"+String(now.getMonth()+1).padStart(2,"0")+"-"+
    String(now.getDate()).padStart(2,"0")+" "+String(now.getHours()).padStart(2,"0")+":"+
    String(now.getMinutes()).padStart(2,"0")+":"+String(now.getSeconds()).padStart(2,"0");
  if(s.where==="local"||s.where==="both"||manual){
    try{
      var list=bkLocalList();list.push({at:at,json:json});
      while(list.length>Math.max(1,s.keep))list.shift();
      localStorage.setItem("cadBackups",JSON.stringify(list));bkRenderList();
    }catch(e){if(manual)toast("ローカル保存容量超過");}
  }
  if(s.where==="nextcloud"||s.where==="both"){
    var fn="backup_"+(doc.name||"図面")+"_"+at.replace(/[^0-9]/g,"")+".json";
    ncSaveDoc(fn).then(function(){toast("自動バックアップ（Nextcloud）："+fn);})
      .catch(function(e){if(manual)toast("Nextcloudバックアップ失敗："+e.message);});
  }
  if(manual&&(s.where==="local"||s.where==="none"))toast("バックアップしました（ローカル）");
}
var bkTimer=null;
function bkArm(){
  clearInterval(bkTimer);
  var s=bkSettings(),min=Math.max(1,s.min||5);
  bkTimer=setInterval(function(){bkRun(false);},min*60000);
}
function ncBackupInit(){
  ncInitInputs();
  var s=bkSettings();
  if(s.where)$("bkWhere").value=s.where;
  if(s.min)$("bkMin").value=s.min;
  if(s.keep)$("bkKeep").value=s.keep;
  ["bkWhere","bkMin","bkKeep"].forEach(function(id){
    $(id).addEventListener("change",function(){bkSaveSettings();bkArm();});});
  $("btnBkNow").addEventListener("click",function(){bkRun(true);});
  $("btnNcTest").addEventListener("click",function(){
    ncApi("test").then(function(){toast("Nextcloud接続OK");})
      .catch(function(e){if(e.message!=="未設定")toast("接続失敗："+e.message);});});
  var save=function(){ncSaveDoc().then(function(r){toast("Nextcloudへ保存："+r.name);})
    .catch(function(e){if(e.message!=="未設定")toast("保存失敗："+e.message);});};
  $("btnNcSave").addEventListener("click",save);
  $("btnNcSave2").addEventListener("click",save);
  $("btnNcList").addEventListener("click",ncListFiles);
  $("btnNcList2").addEventListener("click",ncListFiles);
  $("btnNcSettings").addEventListener("click",function(){
    showTab("io");$("panel").classList.add("open");});
  bkRenderList();bkArm();
}

/* ---------- 初期化 ---------- */
buildTools();buildTabs();buildStyleControls();ncBackupInit();
(function init(){
  var restored=false;
  try{
    var saved=localStorage.getItem("cadPdfSubAutosave");
    if(saved){
      var d=JSON.parse(saved);
      if(d&&Array.isArray(d.entities)&&d.entities.length){
        doc=sanitizeDoc(Object.assign(emptyDoc(),d));restored=true;
        $("saveChip").innerHTML="自動保存から<b>復旧</b>";
      }
    }
  }catch(err){}
  if(!restored)doc=sampleDoc();
  loadUnderlayImage();
  setTool("select");
  refreshAll();
  resizeCanvas();zoomFit();
  refreshBlockCats();updateBlockHead();
  runSelfTests();updateUndoBtns();loadStampBlocks();loadEmojiBlocks();
  if(restored)toast("前回の図面を自動保存から復旧しました（サンプルは上部ボタン）");
  else toast("サンプル図面です。連続線（PL）や寸法（DIM）から触ってみてください");
})();
window.addEventListener("resize",resizeCanvas);
