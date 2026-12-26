/* ⑤パネル・入出力・自己テスト（初期化含む） */
"use strict";
/* ---------- ⑤ パネル・入出力・自己テスト ---------- */
var TOOL_ICONS={select:"↖",pan:"✋",line:"╱",poly:"⌒",rect:"▭",circle:"○",arc:"◠",text:"T",leader:"↗",cloud:"☁",hatchTool:"▦",blockTool:"⬢",dimTool:"↔",extend:"⇥",breakTool:"✂",stretch:"⇔",trimNote:"✄",centerMark:"◎",centerLine:"╪",tableTool:"▦",stickyTool:"付",dateStampTool:"日"};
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
var TABS=[["prop","選択"],["layer","レイヤー"],["layout","レイアウト"],["style","スタイル"],["dim","寸法"],["block","ブロック"],["io","集計・保存"],["advanced","拡張"],["test","テスト"]];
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
  document.querySelectorAll("#tabs button").forEach(function(b){
    b.classList.toggle("on",b.dataset.tab===name);
    if(b.dataset.tab===name&&b.scrollIntoView)b.scrollIntoView({block:"nearest",inline:"nearest"});
  });
  document.querySelectorAll(".tabpage").forEach(function(p){
    p.classList.toggle("on",p.dataset.page===name);
    if(p.dataset.page===name)p.scrollTop=0;
  });
  if(name==="io")refreshQty();
  if(name==="advanced"&&typeof refreshAdvanced==="function")refreshAdvanced();
}
$("panelToggle").addEventListener("click",function(){$("panel").classList.toggle("open");});
/* 保存・自己テスト表示は常時見えるチップから該当タブへ */
[["saveChip","io"],["testChip","test"]].forEach(function(pair){
  var el=$(pair[0]);if(!el)return;
  el.title="タップで「"+(pair[1]==="io"?"集計・保存":"テスト")+"」タブを開く";
  el.addEventListener("click",function(){showTab(pair[1]);$("panel").classList.add("open");});
});
function fillSelect(sel,items,value){
  sel.innerHTML="";
  items.forEach(function(it){
    var o=document.createElement("option");o.value=it[0];o.textContent=it[1];sel.appendChild(o);
  });
  if(value)sel.value=value;
}

var QUICK_COLORS=[
 ["#f87171","赤"],["#fb923c","橙"],["#facc15","黄"],["#a3e635","黄緑"],
 ["#34d399","緑"],["#22d3ee","シアン"],["#38bdf8","青"],["#818cf8","藍"],
 ["#a78bfa","紫"],["#e879f9","マゼンタ"],["#f472b6","ピンク"],["#b45309","茶"],
 ["#e8edf5","白"],["#94a3b8","灰"],["#64748b","濃灰"],["#111111","黒"]];
function buildQuickPalette(){
  var box=$("quickPalette");if(!box)return;box.innerHTML="";
  QUICK_COLORS.forEach(function(c){
    var b=document.createElement("button");
    b.style.background=c[0];b.title=c[1]+" "+c[0];b.setAttribute("aria-label","色："+c[1]);
    b.dataset.color=c[0];
    b.classList.toggle("on",defaults.color===c[0]);
    b.addEventListener("click",function(){
      defaults.color=c[0];$("propColor").value=c[0];
      applyToSelection({color:c[0]});
      buildQuickPalette();
      toast("色："+c[1]+(selection.length?"（選択図形へ適用）":"（次に描く図形）"));
    });
    box.appendChild(b);
  });
  var lb=document.createElement("button");
  lb.className="layercol"+(defaults.color?"":" on");lb.textContent="レイヤー色に戻す";
  lb.addEventListener("click",function(){
    defaults.color=null;
    if(selection.length){pushUndo();
      selection.forEach(function(id){var e=byId(id);if(e)delete e.color;});
      draw();scheduleAutosave();}
    buildQuickPalette();toast("レイヤー色に戻しました");
  });
  box.appendChild(lb);
}
function buildStyleControls(){
  fillSelect($("styleLt"),[["","レイヤー既定（継承）"]].concat(LINETYPES.map(function(l){return[l[0],l[1]];})),defaults.lt||"");
  fillSelect($("propLt"),[["","線種：レイヤー既定"]].concat(LINETYPES.map(function(l){return[l[0],l[1]];})),defaults.lt||"");
  fillSelect($("styleHatch"),HATCHES,defaults.hatch);
  fillSelect($("styleArrow"),ARROWS,defaults.arrow);
  fillSelect($("dimType"),DIM_TYPES,defaults.dimType);
  fillSelect($("dimStyle"),DIM_STYLES,defaults.dimStyle);
  $("styleLt").addEventListener("change",function(){defaults.lt=this.value||null;$("propLt").value=this.value;applyToSelection({lt:this.value||null});});
  $("propLt").addEventListener("change",function(){defaults.lt=this.value||null;$("styleLt").value=this.value;applyToSelection({lt:this.value||null});});
  $("styleHatch").addEventListener("change",function(){defaults.hatch=this.value;});
  $("styleArrow").addEventListener("change",function(){defaults.arrow=this.value;});
  $("dimType").addEventListener("change",function(){defaults.dimType=this.value;});
  $("dimStyle").addEventListener("change",function(){defaults.dimStyle=this.value;});
  $("hatchGap").addEventListener("change",function(){defaults.hatchGap=+$("hatchGap").value||300;});
  $("arrowSize").addEventListener("change",function(){defaults.arrowSize=+$("arrowSize").value||320;});
  $("textSize").addEventListener("change",function(){defaults.textSize=+$("textSize").value||300;});
  $("propLw").addEventListener("change",function(){defaults.lw=this.value?+this.value:null;applyToSelection({lw:defaults.lw});});
  $("propColor").addEventListener("change",function(){defaults.color=$("propColor").value;applyToSelection({color:defaults.color});buildQuickPalette();});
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
    /* レイヤー別スタイル: 色・線種・太さ（図形は継承／個別上書き） */
    var srow=document.createElement("div");srow.className="layerstyle";
    var col=document.createElement("input");col.type="color";
    col.value=/^#[0-9a-fA-F]{6}$/.test(l.color||"")?l.color:"#94a3b8";
    col.title=l.name+" の色";col.setAttribute("aria-label",l.name+" の色");
    col.addEventListener("click",function(ev){ev.stopPropagation();});
    col.addEventListener("change",function(ev){ev.stopPropagation();pushUndo();
      l.color=col.value;refreshLayers();draw();scheduleAutosave();
      toast("レイヤー「"+l.name+"」の色を変更");});
    var ltsel=document.createElement("select");ltsel.title=l.name+" の線種";
    ltsel.setAttribute("aria-label",l.name+" の線種");
    LINETYPES.forEach(function(t){var o=document.createElement("option");
      o.value=t[0];o.textContent=t[1];ltsel.appendChild(o);});
    ltsel.value=l.lt||"solid";
    ltsel.addEventListener("click",function(ev){ev.stopPropagation();});
    ltsel.addEventListener("change",function(ev){ev.stopPropagation();pushUndo();
      l.lt=ltsel.value;draw();scheduleAutosave();
      toast("レイヤー「"+l.name+"」の線種："+ltDef(l.lt)[1]);});
    var lwsel=document.createElement("select");lwsel.title=l.name+" の太さ";
    lwsel.setAttribute("aria-label",l.name+" の太さ");
    [0.25,0.5,0.9,1.6,2.8].forEach(function(w){var o=document.createElement("option");
      o.value=String(w);o.textContent="太さ "+w;lwsel.appendChild(o);});
    lwsel.value=String(l.lw||0.5);
    lwsel.addEventListener("click",function(ev){ev.stopPropagation();});
    lwsel.addEventListener("change",function(ev){ev.stopPropagation();pushUndo();
      l.lw=+lwsel.value;draw();scheduleAutosave();
      toast("レイヤー「"+l.name+"」の太さ："+l.lw);});
    srow.appendChild(col);srow.appendChild(ltsel);srow.appendChild(lwsel);
    list.appendChild(srow);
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
  doc.layers.push({name:name,color:colors[doc.layers.length%colors.length],lt:"solid",lw:0.5,visible:true,locked:false});
  doc.currentLayer=name;$("newLayerName").value="";
  refreshLayers();toast("レイヤー「"+name+"」を追加");
});
function entityMeasure(e){
  if(e.type==="circle")return"円 R"+Engine.fmt(e.r)+" φ"+Engine.fmt(e.r*2)+" 面積"+(Math.PI*e.r*e.r/1e6).toFixed(2)+"m²";
  if(e.type==="arc")return"円弧 R"+Engine.fmt(e.r)+" 長さ"+Engine.fmt(e.r*Math.abs(e.a1-e.a0))+"mm";
  if(e.type==="dim")return dimTypeName(e.dimType)+" "+dimText(e);
  if(e.type==="text")return"文字「"+resolveFields(e.text)+"」";
  if(e.type==="centerMark")return"中心マーク 大きさ"+Engine.fmt(e.size||900)+"mm";
  if(e.type==="centerLine")return"中心線 長さ"+Engine.fmt(Engine.dist(e.pts[0],e.pts[1]))+"mm";
  if(e.type==="table"){var tr=tableRows(e);return"表 "+tr.length+"行×"+
    Math.max.apply(null,tr.map(function(r){return r.length;}))+"列"+
    (e.showTotals?"・合計行あり":"")+(e.dataLinkId?"（データリンク）":"");}
  if(e.type==="sticky"){var ssz=wolfSize(e,3600,2400);
    return"付箋（"+stickyShapeName(e.shape)+"・"+stickyPreset(e.stickyColor).name+"）「"+
      String(e.text||"").replace(/\n/g," / ")+"」 "+Engine.fmt(ssz.w)+"×"+Engine.fmt(ssz.h)+"mm"+
      (e.withDateTime?"・日時付き "+stickyDateText(e):"");}
  if(e.type==="dateStamp"){var dsz=wolfSize(e,2400,2400);
    return"日時スタンプ（"+dateStampShapeName(e.shape)+"・"+
      (e.isDynamicDate===false?"固定":"自動更新")+"・"+(e.dateFormat||"YYYY/MM/DD")+"）"+
      dateStampLines(e).join(" / ")+" "+Engine.fmt(dsz.w)+"×"+Engine.fmt(dsz.h)+"mm";}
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
      "\n線種 "+ltDef(effLt(e))[1]+(e.lt?"（個別）":"（レイヤー継承）")+
      " / 線幅 "+effLw(e)+(e.lw?"（個別）":"（レイヤー継承）")+
      (e.color?" / 色 個別":" / 色 レイヤー継承")+
      (e.type==="dim"?"\n連想："+(e.refs&&e.refs.some(Boolean)?"あり（図形に追従）":"なし"):"");
    $("propLayer").value=e.layer;$("propLt").value=e.lt||"";$("propLw").value=e.lw?String(e.lw):"";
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
  if(typeof wolfSyncPanel==="function")wolfSyncPanel();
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
    if(it.svg){b.innerHTML='<span class="thumb"></span><span></span>';b.children[0].innerHTML=screenSvg(it.svg);}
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
/* ---------- モデル図／レイアウト図 UI ---------- */
function buildSpaceTabs(){
  var bar=$("spacebar");if(!bar)return;
  normalizeLayoutData(doc);
  bar.innerHTML="";
  var label=document.createElement("span");label.className="spacelabel";label.textContent="空間";
  bar.appendChild(label);
  var modelBtn=document.createElement("button");
  modelBtn.textContent="モデル図";modelBtn.className=isLayoutSpace()?"":"on";
  modelBtn.title="実寸mmで作図する空間 (MODEL)";
  modelBtn.addEventListener("click",function(){switchSpace("model");});
  bar.appendChild(modelBtn);
  doc.layouts.forEach(function(layout){
    var b=document.createElement("button");
    b.textContent=layout.name;
    b.className=isLayoutSpace()&&doc.activeLayoutId===layout.id?"on":"";
    b.title="レイアウト図："+layout.paper+" "+(layout.orientation==="portrait"?"縦":"横")+
      "／VP "+layout.viewports.length+"件 (LAYOUT)";
    b.addEventListener("click",function(){switchSpace("layout",layout.id);});
    bar.appendChild(b);
  });
  var add=document.createElement("button");add.textContent="＋ レイアウト";
  add.addEventListener("click",function(){addLayout(false);});
  bar.appendChild(add);
  var hint=document.createElement("span");hint.className="spacehint";
  hint.textContent=isLayoutSpace()?
    "用紙・枠・表題欄・VP・印刷スタイルを編集（作図はモデル図）":
    "実寸で作図。印刷はレイアウト図のVP縮尺で出力";
  bar.appendChild(hint);
}
function layoutSummaryText(){
  var layout=activeLayout(),paper=paperSize(layout);
  return layout.name+"："+layout.paper+(layout.orientation==="portrait"?"縦":"横")+
    "（"+paper.w+"×"+paper.h+"mm）／VP "+layout.viewports.length+"件（"+
    layout.viewports.map(function(vp){return vp.name+" 1:"+vp.scale;}).join("、")+
    "）／印刷 "+({color:"カラー",mono:"白黒",gray:"グレー"}[layout.printStyle.mode]);
}
function syncViewportInputs(){
  var vp=activeViewport();if(!vp||!$("vpName"))return;
  $("vpName").value=vp.name;$("vpX").value=vp.x;$("vpY").value=vp.y;
  $("vpW").value=vp.w;$("vpH").value=vp.h;
  $("vpModelCx").value=Math.round(vp.modelCx);$("vpModelCy").value=Math.round(vp.modelCy);
  var scaleSel=$("frameScale");
  if(scaleSel&&!Array.prototype.some.call(scaleSel.options,function(o){return +o.value===vp.scale;})){
    var opt=document.createElement("option");opt.value=vp.scale;opt.textContent="1:"+vp.scale;
    scaleSel.appendChild(opt);
  }
  if(scaleSel)scaleSel.value=String(vp.scale);
  if($("vpLocked"))$("vpLocked").checked=!!vp.locked;
}
function refreshLayoutUI(){
  if(!$("layoutSelect"))return;
  normalizeLayoutData(doc);
  var layout=activeLayout(),vp=activeViewport(layout);
  var sel=$("layoutSelect");sel.innerHTML="";
  doc.layouts.forEach(function(l){
    var o=document.createElement("option");o.value=l.id;
    o.textContent=l.name+"（"+l.paper+(l.orientation==="portrait"?"縦":"横")+"・VP"+l.viewports.length+"）";
    sel.appendChild(o);
  });
  sel.value=layout.id;
  $("layoutName").value=layout.name;
  $("frameSize").value=layout.paper;
  $("layoutOrientation").value=layout.orientation;
  $("layoutMargin").value=layout.marginMm;
  $("frameOn").checked=!!layout.frame;
  $("titleSite").value=layout.titleSite;$("titleName").value=layout.titleName;
  $("titleNo").value=layout.titleNo;$("titleDate").value=layout.titleDate;
  $("printStyleMode").value=layout.printStyle.mode;
  $("printLwScale").value=layout.printStyle.lwScale;
  var vsel=$("viewportSelect");vsel.innerHTML="";
  layout.viewports.forEach(function(v){
    var o=document.createElement("option");o.value=v.id;
    o.textContent=v.name+"（1:"+v.scale+"・"+v.w+"×"+v.h+"mm）"+(v.locked?" 🔒":"");
    vsel.appendChild(o);
  });
  vsel.value=vp.id;
  syncViewportInputs();
  /* 印刷色ルール */
  var rules=$("printColorRules");rules.innerHTML="";
  layout.printStyle.rules.forEach(function(rule){
    var row=document.createElement("div");row.className="printrule";
    var sw=document.createElement("span");sw.className="sw";sw.style.background=rule.color;
    var nm=document.createElement("span");nm.className="nm";nm.textContent=rule.name;
    var col=document.createElement("input");col.type="color";col.value=rule.printColor;
    col.title=rule.name+" の印刷色";col.setAttribute("aria-label",rule.name+" の印刷色");
    col.addEventListener("change",function(){
      pushUndo();rule.printColor=col.value;draw();scheduleAutosave();
      toast("印刷色："+rule.name+" → "+col.value);
    });
    var lw=document.createElement("select");lw.title=rule.name+" の印刷線幅";
    [["","線幅：既定"],["0.25","0.25"],["0.5","0.5"],["0.9","0.9"],["1.6","1.6"],["2.8","2.8"]]
      .forEach(function(it){var o=document.createElement("option");o.value=it[0];o.textContent=it[1];lw.appendChild(o);});
    lw.value=rule.lw?String(rule.lw):"";
    lw.addEventListener("change",function(){
      pushUndo();rule.lw=lw.value?+lw.value:null;draw();scheduleAutosave();
      toast("印刷線幅："+rule.name+" "+(lw.value||"既定"));
    });
    row.appendChild(sw);row.appendChild(nm);row.appendChild(col);row.appendChild(lw);
    rules.appendChild(row);
  });
  /* VPレイヤー表示状態 */
  var list=$("vpLayerList");list.innerHTML="";
  doc.layers.forEach(function(layer){
    var row=document.createElement("label");row.className="vplayerrow";
    var sw=document.createElement("span");sw.className="sw";sw.style.background=layer.color;
    var nm=document.createElement("span");nm.className="nm";nm.textContent=layer.name;
    var state=document.createElement("span");state.className="note";
    state.textContent=vp.layerVisibility[layer.name]===undefined?"継承":"VP指定";
    var chk=document.createElement("input");chk.type="checkbox";
    chk.checked=vpLayerVisible(vp,layer.name);
    chk.setAttribute("aria-label",vp.name+" で "+layer.name+" を表示");
    chk.addEventListener("change",function(){
      pushUndo();vp.layerVisibility[layer.name]=chk.checked;
      state.textContent="VP指定";draw();scheduleAutosave();
      toast(vp.name+"："+layer.name+" "+(chk.checked?"表示":"非表示"));
    });
    row.appendChild(sw);row.appendChild(nm);row.appendChild(state);row.appendChild(chk);
    list.appendChild(row);
  });
  var summary=$("layoutSummaryLayer");
  if(summary)summary.textContent=layoutSummaryText();
  buildSpaceTabs();
}
function addLayout(duplicate){
  pushUndo();
  var layout;
  if(duplicate){
    layout=Engine.clone(activeLayout());
    layout.id=uid();layout.name=layout.name+" の複製";
    layout.viewports.forEach(function(vp){vp.id=uid();});
    layout.activeViewportId=layout.viewports[0].id;
  }else{
    layout=defaultLayout("レイアウト"+(doc.layouts.length+1));
    layout.titleSite=activeLayout().titleSite;
    fitViewportToModel(layout.viewports[0]);
  }
  doc.layouts.push(layout);
  switchSpace("layout",layout.id,true);
  refreshLayoutUI();scheduleAutosave();
  toast("レイアウト「"+layout.name+"」を追加");
}
function addViewport(detail){
  var layout=activeLayout(),paper=paperSize(layout);
  pushUndo();
  var vp=defaultViewport(detail?"詳細図":"全体図"+(layout.viewports.length+1));
  if(detail){
    vp.w=Math.min(180,paper.w-30);vp.h=Math.min(180,paper.h-70);
    vp.x=Math.max(layout.marginMm,(paper.w-vp.w)/2);
    vp.y=Math.max(layout.marginMm+36,(paper.h-vp.h)/2);
    var b=modelBounds();
    vp.modelCx=(b.minx+b.maxx)/2;vp.modelCy=(b.miny+b.maxy)/2;vp.scale=20;
  }else{
    vp.x=layout.marginMm+10;vp.y=layout.marginMm+28;
    vp.w=Math.max(40,paper.w-(layout.marginMm+10)*2);
    vp.h=Math.max(30,paper.h-layout.marginMm*2-38);
    fitViewportToModel(vp);
  }
  layout.viewports.push(vp);layout.activeViewportId=vp.id;
  if(!isLayoutSpace())switchSpace("layout",layout.id,true);
  refreshLayoutUI();draw();scheduleAutosave();
  toast("VP「"+vp.name+"」を追加（1:"+vp.scale+"）");
}
function bindLayoutControls(){
  if(!$("layoutSelect")||$("layoutSelect").dataset.bound)return;
  $("layoutSelect").dataset.bound="1";
  function changeLayout(mutator,msg,fit){
    pushUndo();mutator(activeLayout());normalizeLayoutData(doc);
    refreshLayoutUI();if(fit&&isLayoutSpace())fitLayoutView(activeLayout());else draw();
    scheduleAutosave();if(msg)toast(msg);
  }
  function changeViewport(mutator,msg){
    pushUndo();mutator(activeViewport(),activeLayout());normalizeLayoutData(doc);
    refreshLayoutUI();draw();scheduleAutosave();if(msg)toast(msg);
  }
  $("layoutSelect").addEventListener("change",function(){
    switchSpace("layout",this.value);refreshLayoutUI();
  });
  $("layoutName").addEventListener("change",function(){
    var v=this.value.trim();if(v)changeLayout(function(l){l.name=v;},"レイアウト名を変更");
  });
  $("btnLayoutAdd").addEventListener("click",function(){addLayout(false);});
  $("btnLayoutDup").addEventListener("click",function(){addLayout(true);});
  $("btnLayoutDel").addEventListener("click",function(){
    if(doc.layouts.length<=1){toast("最後のレイアウトは削除できません");return;}
    var layout=activeLayout();
    if(!confirm("レイアウト「"+layout.name+"」を削除しますか"))return;
    pushUndo();
    doc.layouts=doc.layouts.filter(function(l){return l.id!==layout.id;});
    doc.activeLayoutId=doc.layouts[0].id;
    switchSpace("layout",doc.activeLayoutId,true);refreshLayoutUI();scheduleAutosave();
    toast("レイアウトを削除しました");
  });
  $("btnGoModel").addEventListener("click",function(){switchSpace("model");});
  $("btnGoLayout").addEventListener("click",function(){switchSpace("layout",activeLayout().id);});
  var openTab=$("btnOpenLayoutTab");
  if(openTab)openTab.addEventListener("click",function(){showTab("layout");$("panel").classList.add("open");});
  $("frameSize").addEventListener("change",function(){
    var v=this.value;changeLayout(function(l){l.paper=v;},"用紙："+v,true);
  });
  $("layoutOrientation").addEventListener("change",function(){
    var v=this.value;changeLayout(function(l){l.orientation=v;},
      "向き："+(v==="portrait"?"縦":"横"),true);
  });
  $("layoutMargin").addEventListener("change",function(){
    var v=layoutNum(this.value,10,0,50);
    changeLayout(function(l){l.marginMm=v;},"余白 "+v+"mm");
  });
  $("frameOn").addEventListener("change",function(){
    var v=this.checked;changeLayout(function(l){l.frame=v;},"図面枠・表題欄 "+(v?"ON":"OFF"));
  });
  [["titleSite","titleSite"],["titleName","titleName"],["titleNo","titleNo"],["titleDate","titleDate"]]
    .forEach(function(pair){
      $(pair[0]).addEventListener("change",function(){
        var v=this.value;changeLayout(function(l){l[pair[1]]=v;},"表題欄を更新");
      });
    });
  $("printStyleMode").addEventListener("change",function(){
    var v=this.value;
    changeLayout(function(l){l.printStyle.mode=v;},
      "印刷スタイル："+({color:"カラー",mono:"白黒",gray:"グレー"}[v]));
  });
  $("printLwScale").addEventListener("change",function(){
    var v=layoutNum(this.value,1,0.25,4);
    changeLayout(function(l){l.printStyle.lwScale=v;},"印刷線幅倍率 ×"+v);
  });
  $("viewportSelect").addEventListener("change",function(){
    activeLayout().activeViewportId=this.value;refreshLayoutUI();draw();scheduleAutosave();
  });
  $("btnViewportAdd").addEventListener("click",function(){addViewport(false);});
  $("btnViewportDetail").addEventListener("click",function(){addViewport(true);});
  $("btnViewportDup").addEventListener("click",function(){
    var layout=activeLayout(),src=activeViewport(layout);
    pushUndo();var vp=Engine.clone(src);vp.id=uid();vp.name=src.name+" の複製";
    vp.x+=8;vp.y+=8;layout.viewports.push(vp);layout.activeViewportId=vp.id;
    refreshLayoutUI();draw();scheduleAutosave();toast("VPを複製しました");
  });
  $("btnViewportDel").addEventListener("click",function(){
    var layout=activeLayout(),vp=activeViewport(layout);
    if(layout.viewports.length<=1){toast("最後のVPは削除できません");return;}
    if(!confirm("VP「"+vp.name+"」を削除しますか"))return;
    pushUndo();
    layout.viewports=layout.viewports.filter(function(v){return v.id!==vp.id;});
    layout.activeViewportId=layout.viewports[0].id;
    refreshLayoutUI();draw();scheduleAutosave();toast("VPを削除しました");
  });
  $("vpName").addEventListener("change",function(){
    var v=this.value.trim();if(v)changeViewport(function(vp){vp.name=v;},"VP名を変更");
  });
  [["vpX","x"],["vpY","y"],["vpW","w"],["vpH","h"],["vpModelCx","modelCx"],["vpModelCy","modelCy"]]
    .forEach(function(pair){
      $(pair[0]).addEventListener("change",function(){
        var v=+this.value;if(!isFinite(v))return;
        changeViewport(function(vp){vp[pair[1]]=v;},"VPを更新");
      });
    });
  $("frameScale").addEventListener("change",function(){
    var v=+this.value||100;
    changeViewport(function(vp){vp.scale=v;},"VP縮尺 1:"+v);
  });
  $("vpLocked").addEventListener("change",function(){
    var v=this.checked;changeViewport(function(vp){vp.locked=v;},"VP固定 "+(v?"ON":"OFF"));
  });
  $("btnViewportFitModel").addEventListener("click",function(){
    changeViewport(function(vp){fitViewportToModel(vp);},
      "モデル全体に合わせました（1:"+activeViewport().scale+"）");
  });
  $("btnViewportCenter").addEventListener("click",function(){
    changeViewport(function(vp,layout){
      var paper=paperSize(layout);
      vp.x=Math.round((paper.w-vp.w)/2*10)/10;
      vp.y=Math.round((paper.h-vp.h)/2*10)/10;
    },"VPを用紙中央へ");
  });
  var pdfOne=$("btnPdfLayout");if(pdfOne)pdfOne.addEventListener("click",function(){exportPdf();});
  var pdfAll=$("btnPdfAllLayout");if(pdfAll)pdfAll.addEventListener("click",function(){exportPdfAll();});
}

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
  var f=this.files[0];this.value="";if(f)importJsonFile(f);
});
function importJsonFile(f){
  f.text().then(function(txt){
    var d=JSON.parse(txt);
    if(!d||!Array.isArray(d.entities))throw new Error("形式が違います");
    pushUndo();doc=sanitizeDoc(Object.assign(emptyDoc(),d));selection=[];draft=null;savedSpaceViews={model:null,layout:null};
    loadUnderlayImage();refreshAll();zoomFit();
    toast("JSONを読み込みました（"+doc.entities.length+"件）");
  }).catch(function(err){toast("読込失敗："+err.message);});
}
$("btnNew").addEventListener("click",function(){
  pushUndo();doc=emptyDoc();selection=[];draft=null;underlayImg=null;savedSpaceViews={model:null,layout:null};
  refreshAll();zoomFit();toast("新規図面（戻すで復旧可）");
});
$("btnSample").addEventListener("click",function(){
  pushUndo();doc=sampleDoc();selection=[];draft=null;underlayImg=null;savedSpaceViews={model:null,layout:null};
  refreshAll();zoomFit();toast("サンプル図面に戻しました");
});
$("btnUndo").addEventListener("click",doUndo);
$("btnRedo").addEventListener("click",doRedo);
$("btnPng").addEventListener("click",function(){
  /* PNGも印刷色（白地・黒線）で書き出す。画面色はキャンバス表示だけ */
  var keepSel=selection,keepSnap=hoverSnap,keepGuide=hoverGuide,keepPrint=printMode;
  selection=[];hoverSnap=null;hoverGuide=null;printMode=true;draw();
  cv.toBlob(function(blob){
    download((doc.name||"図面")+"_"+stamp()+".png",blob);
    selection=keepSel;hoverSnap=keepSnap;hoverGuide=keepGuide;printMode=keepPrint;draw();
    toast("PNGを書き出しました（白地・印刷色）");
  });
});
/* 図面枠・表題欄・縮尺はレイアウトタブで管理（bindLayoutControls） */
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
  var f=this.files[0];this.value="";if(f)importUnderFile(f);
});
function importUnderFile(f){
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
}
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
function pdfPagePt(size,orientation){
  var base=PAPER_SIZES[size]||PAPER_SIZES.A3;
  var wMm=orientation==="portrait"?base[0]:base[1];
  var hMm=orientation==="portrait"?base[1]:base[0];
  return{wMm:wMm,hMm:hMm,wPt:wMm*72/25.4,hPt:hMm*72/25.4};
}
function buildPdfBlobPages(pages){
  /* pages: [{jpegBytes,page:{wPt,hPt,pxW,pxH}}] 複数ページ対応 */
  var enc=new TextEncoder(),parts=[],offsets={},pos=0;
  function push(x){var b=typeof x==="string"?enc.encode(x):x;parts.push(b);pos+=b.length;}
  function obj(n,body){offsets[n]=pos;push(n+" 0 obj\n");push(body);push("\nendobj\n");}
  var pageObj=function(i){return 3+i*3;};
  var kids=pages.map(function(_,i){return pageObj(i)+" 0 R";}).join(" ");
  push("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");
  obj(1,"<< /Type /Catalog /Pages 2 0 R >>");
  obj(2,"<< /Type /Pages /Kids ["+kids+"] /Count "+pages.length+" >>");
  pages.forEach(function(item,i){
    var page=item.page,po=pageObj(i),io=po+1,co=po+2;
    obj(po,"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+page.wPt.toFixed(2)+" "+page.hPt.toFixed(2)+
      "] /Resources << /XObject << /Im"+i+" "+io+" 0 R >> >> /Contents "+co+" 0 R >>");
    offsets[io]=pos;
    push(io+" 0 obj\n<< /Type /XObject /Subtype /Image /Width "+page.pxW+" /Height "+page.pxH+
      " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+
      item.jpegBytes.length+" >>\nstream\n");
    push(item.jpegBytes);push("\nendstream\nendobj\n");
    var content="q "+page.wPt.toFixed(2)+" 0 0 "+page.hPt.toFixed(2)+" 0 0 cm /Im"+i+" Do Q";
    obj(co,"<< /Length "+content.length+" >>\nstream\n"+content+"\nendstream");
  });
  var total=2+pages.length*3,xref=pos;
  push("xref\n0 "+(total+1)+"\n0000000000 65535 f \n");
  for(var i=1;i<=total;i++)push(String(offsets[i]||0).padStart(10,"0")+" 00000 n \n");
  push("trailer\n<< /Size "+(total+1)+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n");
  return new Blob(parts,{type:"application/pdf"});
}
function buildPdfBlob(jpegBytes,page){
  return buildPdfBlobPages([{jpegBytes:jpegBytes,page:page}]);
}
function preloadStampImages(){
  var waits=doc.entities.filter(function(e){return e.type==="block"&&stampDef(e.blockId);})
    .map(function(e){var st=stampDef(e.blockId),key=st.id+"|print",img=stampImgCache[key];
      if(img&&img.complete&&img.naturalWidth)return Promise.resolve();
      return new Promise(function(res){
        img=new Image();stampImgCache[key]=img;
        img.onload=res;img.onerror=res;
        img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(st.svg);
      });});
  return Promise.all(waits);
}
function renderLayoutJpeg(layout){
  return preloadStampImages().then(function(){
    return new Promise(function(resolve,reject){
      var page=pdfPagePt(layout.paper,layout.orientation),DPI=300;
      page.pxW=Math.round(page.wMm/25.4*DPI);page.pxH=Math.round(page.hMm/25.4*DPI);
      var pc=document.createElement("canvas");pc.width=page.pxW;pc.height=page.pxH;
      var keep={ctx:ctx,CW:CW,CH:CH,DPR:DPR,view:view,sel:selection,snap:hoverSnap,
        guide:hoverGuide,draft:draft,printMode:printMode,override:printLayoutOverride,
        preview:layoutPreview,vp:printViewport,paperPx:currentPaperPxPerMm};
      ctx=pc.getContext("2d");CW=page.pxW;CH=page.pxH;DPR=1;
      view={cx:page.wMm/2,cy:page.hMm/2,scale:page.pxW/page.wMm};
      selection=[];hoverSnap=null;hoverGuide=null;draft=null;
      printMode=true;printLayoutOverride=layout;layoutPreview=false;
      try{draw();}finally{
        ctx=keep.ctx;CW=keep.CW;CH=keep.CH;DPR=keep.DPR;view=keep.view;
        selection=keep.sel;hoverSnap=keep.snap;hoverGuide=keep.guide;draft=keep.draft;
        printMode=keep.printMode;printLayoutOverride=keep.override;
        layoutPreview=keep.preview;printViewport=keep.vp;currentPaperPxPerMm=keep.paperPx;
        draw();
      }
      pc.toBlob(function(blob){
        if(!blob){reject(new Error("PDF描画に失敗"));return;}
        blob.arrayBuffer().then(function(buf){
          resolve({jpegBytes:new Uint8Array(buf),page:page,layout:layout});
        },reject);
      },"image/jpeg",0.92);
    });
  });
}
function exportPdfLayouts(layouts,all){
  normalizeLayoutData(doc);
  var targets=layouts&&layouts.length?layouts:[activeLayout()];
  var chain=Promise.resolve(),pages=[];
  targets.forEach(function(layout){
    chain=chain.then(function(){return renderLayoutJpeg(layout);})
      .then(function(item){pages.push(item);});
  });
  chain.then(function(){
    var first=targets[0];
    var name=(doc.name||"図面")+(all?"_全レイアウト"+targets.length+"面":
      "_"+first.name+"_"+first.paper+(first.orientation==="portrait"?"縦":"横"))+
      "_"+stamp()+".pdf";
    download(name,buildPdfBlobPages(pages));
    toast("PDFを書き出しました（"+(all?targets.length+"レイアウト・複数ページ":
      first.name+"・"+first.paper+(first.orientation==="portrait"?"縦":"横"))+
      "・300dpi・レイアウト基準）");
  }).catch(function(err){toast("PDF出力に失敗しました："+err.message);});
}
function exportPdf(){exportPdfLayouts([activeLayout()],false);}
function exportPdfAll(){
  normalizeLayoutData(doc);
  exportPdfLayouts(doc.layouts.slice(),true);
}
$("btnPdfOut").addEventListener("click",exportPdf);
var btnPdfAll=$("btnPdfAllOut");
if(btnPdfAll)btnPdfAll.addEventListener("click",exportPdfAll);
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
    P(0,"LAYER");P(2,l.name);P(70,l.locked?4:0);P(62,dxfColor(l.color));P(6,(l.lt||"solid").toUpperCase());P(370,Math.round((l.lw||0.5)*100));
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
    if(e.type==="leader"&&e.text){head("TEXT");pt3(e.pts[2]);P(40,e.size||300);P(1,resolveFields(e.text));}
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
    head("TEXT");pt3(e.pts[0]);P(40,e.size||300);P(1,resolveFields(e.text||""));
  }else if(e.type==="centerMark"||e.type==="centerLine"){
    Engine.entitySegments(e).forEach(function(seg){
      head("LINE");pt3(seg[0]);P(11,seg[1].x.toFixed(3));P(21,seg[1].y.toFixed(3));P(31,0);});
  }else if(e.type==="sticky"||e.type==="dateStamp"){
    /* 付箋・日時スタンプは輪郭＋文字へ分解（自動更新は書出時点の日時） */
    var wsz=wolfSize(e,e.type==="sticky"?3600:2400,e.type==="sticky"?2400:2400);
    var wc=e.pts[0];
    if(e.type==="dateStamp"&&(e.shape==="circle"||e.shape==="double_circle")){
      head("CIRCLE");pt3(wc);P(40,(wsz.w/2).toFixed(3));
      if(e.shape==="double_circle"){head("CIRCLE");pt3(wc);P(40,(wsz.w/2*0.88).toFixed(3));}
    }else if(!(e.type==="dateStamp"&&e.shape==="none")){
      head("LWPOLYLINE");P(90,4);P(70,1);
      [[wc.x-wsz.w/2,wc.y-wsz.h/2],[wc.x+wsz.w/2,wc.y-wsz.h/2],
       [wc.x+wsz.w/2,wc.y+wsz.h/2],[wc.x-wsz.w/2,wc.y+wsz.h/2]].forEach(function(q){
        P(10,q[0].toFixed(3));P(20,q[1].toFixed(3));});
    }
    var wlines=e.type==="sticky"?
      String(resolveFields(e.text||"")).split(/\r\n|\r|\n/)
        .concat(e.withDateTime?[stickyDateText(e)]:[]):
      dateStampLines(e);
    var wsize=e.size||320;
    wlines.forEach(function(line,li){
      head("TEXT");
      pt3({x:wc.x-wsz.w/2+150,y:wc.y+(wlines.length/2-li-0.7)*wsize*1.35});
      P(40,wsize);P(1,line);
    });
  }else if(e.type==="table"){
    var rows=tableDisplayRows(e),widths=tableColWidths(e),rowH=e.rowH||700,o=e.pts[0];
    var totalW=widths.reduce(function(a,b){return a+b;},0),totalH=rowH*rows.length;
    function line(a,b){head("LINE");pt3(a);P(11,b.x.toFixed(3));P(21,b.y.toFixed(3));P(31,0);}
    for(var r=0;r<=rows.length;r++)line({x:o.x,y:o.y-rowH*r},{x:o.x+totalW,y:o.y-rowH*r});
    var cx=o.x;line({x:cx,y:o.y},{x:cx,y:o.y-totalH});
    widths.forEach(function(w){cx+=w;line({x:cx,y:o.y},{x:cx,y:o.y-totalH});});
    rows.forEach(function(row,r){
      var cellX=o.x;
      row.forEach(function(cell,c){
        var text=resolveFields(cell),align=tableCellAlign(e,r,c,cell,!!e.showTotals&&r===rows.length-1);
        var est=String(text).length*(e.size||300)*0.62;
        var tx=align==="right"?cellX+(widths[c]||2400)-120-est:
          align==="center"?cellX+((widths[c]||2400)-est)/2:cellX+120;
        head("TEXT");pt3({x:tx,y:o.y-rowH*(r+0.72)});
        P(40,e.size||300);P(1,text);cellX+=widths[c]||2400;});
    });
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
  var f=this.files[0];this.value="";if(f)importDxfFile(f);
});
function importDxfFile(f){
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
}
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
    if(e){e.id=uid();e.layer=cur.layer||"背景図面";ents.push(e);}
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

/* ---------- SVG / CSV / JPG / ドラッグ＆ドロップ ---------- */
function svgEsc(t){return String(t==null?"":t).replace(/&/g,"&amp;").replace(/</g,"&lt;")
  .replace(/>/g,"&gt;").replace(/"/g,"&quot;");}
function buildSvg(d){
  var ents=d.entities.filter(function(e){
    var l=d.layers.filter(function(x){return x.name===e.layer;})[0];return !l||l.visible;});
  var minx=0,miny=0,maxx=10000,maxy=10000;
  if(ents.length){minx=1e18;miny=1e18;maxx=-1e18;maxy=-1e18;
    ents.forEach(function(e){var b=Engine.bbox(e);
      minx=Math.min(minx,b.minx);miny=Math.min(miny,b.miny);
      maxx=Math.max(maxx,b.maxx);maxy=Math.max(maxy,b.maxy);});}
  var pad=Math.max(500,(maxx-minx)*0.05);minx-=pad;miny-=pad;maxx+=pad;maxy+=pad;
  var W=maxx-minx,H=maxy-miny,out=[];
  out.push('<?xml version="1.0" encoding="UTF-8"?>');
  out.push('<svg xmlns="http://www.w3.org/2000/svg" data-cad="cad-sub" data-unit="mm" '+
    'viewBox="'+minx+" "+(-maxy)+" "+W+" "+H+'" width="'+W+'mm" height="'+H+'mm">');
  out.push("<title>"+svgEsc(d.name||"図面")+"（単位mm・Y上向き）</title>");
  out.push('<rect x="'+minx+'" y="'+(-maxy)+'" width="'+W+'" height="'+H+'" fill="#ffffff"/>');
  out.push('<g transform="scale(1,-1)">');
  function style(e){
    var l=d.layers.filter(function(x){return x.name===e.layer;})[0];
    var col=toPrintColor(e.color||(l?l.color:"#111111"));
    var pat=(ltDef(effLt(e))[2]||[]).join(" ");
    return ' data-layer="'+svgEsc(e.layer||"")+'" stroke="'+col+'" fill="none" stroke-width="'+
      Math.max(8,effLw(e)*60)+'"'+(pat?' stroke-dasharray="'+pat+'"':"");
  }
  function ptsAttr(pts){return pts.map(function(q){return q.x.toFixed(1)+","+q.y.toFixed(1);}).join(" ");}
  function textEl(x,y,txt,size,col,layer){
    return '<text data-layer="'+svgEsc(layer||"")+'" transform="translate('+x+" "+y+
      ') scale(1,-1)" font-size="'+(size||300)+'" font-family="sans-serif" font-weight="700" fill="'+
      col+'">'+svgEsc(txt)+"</text>";
  }
  ents.forEach(function(e){
    var l=d.layers.filter(function(x){return x.name===e.layer;})[0];
    var col=toPrintColor(e.color||(l?l.color:"#111111"));
    if(e.type==="line"||e.type==="leader"){
      out.push('<polyline points="'+ptsAttr(e.pts)+'"'+style(e)+'/>');
      if(e.type==="leader"&&e.text)out.push(textEl(e.pts[2].x,e.pts[2].y,resolveFields(e.text),e.size,col,e.layer));
    }else if(e.type==="poly"||e.type==="rect"||e.type==="cloud"||e.type==="hatch"){
      var fill=e.type==="hatch"?' fill="'+col+'" fill-opacity="0.22"':"";
      out.push(((e.closed||e.type!=="poly")?'<polygon points="':'<polyline points="')+
        ptsAttr(e.pts)+'"'+style(e).replace('fill="none"',fill||'fill="none"')+'/>');
    }else if(e.type==="circle"){
      out.push('<circle cx="'+e.pts[0].x+'" cy="'+e.pts[0].y+'" r="'+e.r+'"'+style(e)+'/>');
    }else if(e.type==="arc"){
      var a0=e.a0,a1=e.a1;if(a1<a0)a1+=Math.PI*2;
      var sx=e.pts[0].x+e.r*Math.cos(a0),sy=e.pts[0].y+e.r*Math.sin(a0);
      var ex=e.pts[0].x+e.r*Math.cos(a1),ey=e.pts[0].y+e.r*Math.sin(a1);
      out.push('<path d="M '+sx+" "+sy+" A "+e.r+" "+e.r+" 0 "+((a1-a0)>Math.PI?1:0)+
        " 1 "+ex+" "+ey+'"'+style(e)+'/>');
    }else if(e.type==="text"){
      out.push(textEl(e.pts[0].x,e.pts[0].y,resolveFields(e.text),e.size,col,e.layer));
    }else if(e.type==="centerMark"||e.type==="centerLine"){
      Engine.entitySegments(e).forEach(function(seg){
        out.push('<polyline points="'+ptsAttr(seg)+'"'+style(e)+'/>');});
    }else if(e.type==="sticky"||e.type==="dateStamp"){
      /* 付箋・日時スタンプは矩形／円＋文字へ分解（自動更新は書出時点の日時） */
      var wsz=wolfSize(e,e.type==="sticky"?3600:2400,e.type==="sticky"?2400:2400);
      var wc=e.pts[0];
      function centerText(y,txt,size,fill){
        return '<text data-layer="'+svgEsc(e.layer||"")+'" transform="translate('+wc.x+" "+y+
          ') scale(1,-1)" font-size="'+size+'" font-family="sans-serif" font-weight="700" '+
          'text-anchor="middle" fill="'+fill+'">'+svgEsc(txt)+"</text>";
      }
      if(e.type==="sticky"){
        var preset=stickyPreset(e.stickyColor);
        out.push('<rect x="'+(wc.x-wsz.w/2)+'" y="'+(wc.y-wsz.h/2)+'" width="'+wsz.w+
          '" height="'+wsz.h+'" rx="'+(e.shape==="rounded"||e.shape==="bubble"?180:0)+
          '" fill="'+preset.bg+'" stroke="'+preset.border+'" stroke-width="40"/>');
        var slines=String(resolveFields(e.text||"")).split(/\r\n|\r|\n/)
          .concat(e.withDateTime?[stickyDateText(e)]:[]);
        slines.forEach(function(line,li){
          out.push(centerText(wc.y+(slines.length/2-li-0.7)*(e.size||340)*1.35,
            line,e.size||340,preset.text));
        });
      }else{
        var scol=e.stampColor||"#dc2626";
        if(e.shape==="circle"||e.shape==="double_circle"){
          out.push('<circle cx="'+wc.x+'" cy="'+wc.y+'" r="'+(wsz.w/2)+
            '" fill="none" stroke="'+scol+'" stroke-width="50"/>');
          if(e.shape==="double_circle")
            out.push('<circle cx="'+wc.x+'" cy="'+wc.y+'" r="'+(wsz.w/2*0.88)+
              '" fill="none" stroke="'+scol+'" stroke-width="32"/>');
        }else if(e.shape!=="none"){
          out.push('<rect x="'+(wc.x-wsz.w/2)+'" y="'+(wc.y-wsz.h/2)+'" width="'+wsz.w+
            '" height="'+wsz.h+'" rx="'+(e.shape==="rounded_rect"?180:0)+
            '" fill="none" stroke="'+scol+'" stroke-width="50"/>');
        }
        var dlines=dateStampLines(e);
        dlines.forEach(function(line,li){
          out.push(centerText(wc.y+(dlines.length/2-li-0.7)*(e.size||320)*1.45,
            line,e.size||320,scol));
          if(e.separator!==false&&e.shape!=="none"&&li<dlines.length-1){
            var sy=wc.y+(dlines.length/2-li-1)*(e.size||320)*1.45;
            out.push('<polyline points="'+(wc.x-wsz.w/2*0.92)+","+sy+" "+
              (wc.x+wsz.w/2*0.92)+","+sy+'" stroke="'+scol+'" stroke-width="24" fill="none"/>');
          }
        });
      }
    }else if(e.type==="table"){
      var rows=tableDisplayRows(e),widths=tableColWidths(e),rowH=e.rowH||700,o=e.pts[0];
      var totalW=widths.reduce(function(a,b){return a+b;},0),totalH=rowH*rows.length;
      out.push('<rect x="'+o.x+'" y="'+(o.y-totalH)+'" width="'+totalW+'" height="'+totalH+
        '" fill="#ffffff"'+style(e).replace('fill="none"','')+'/>');
      for(var r=1;r<rows.length;r++)
        out.push('<polyline points="'+o.x+","+(o.y-rowH*r)+" "+(o.x+totalW)+","+(o.y-rowH*r)+'"'+style(e)+'/>');
      var cx=o.x;
      widths.forEach(function(w,i){if(i<widths.length-1){cx+=w;
        out.push('<polyline points="'+cx+","+o.y+" "+cx+","+(o.y-totalH)+'"'+style(e)+'/>');}});
      rows.forEach(function(row,r){
        var cellX=o.x;
        row.forEach(function(cell,c){
          var text=resolveFields(cell),align=tableCellAlign(e,r,c,cell,!!e.showTotals&&r===rows.length-1);
          var est=String(text).length*(e.size||300)*0.62;
          var tx=align==="right"?cellX+(widths[c]||2400)-120-est:
            align==="center"?cellX+((widths[c]||2400)-est)/2:cellX+120;
          out.push(textEl(tx,o.y-rowH*(r+0.72),text,e.size||300,col,e.layer));
          cellX+=widths[c]||2400;});
      });
    }else if(e.type==="dim"){
      var dp=resolveDimPoints(e);
      out.push('<polyline points="'+ptsAttr(dp)+'"'+style(e)+'/>');
      var mid=dp[2]||Engine.mid(dp[0],dp[1]);
      out.push(textEl(mid.x,mid.y,dimText(e),340,col,e.layer));
    }else if(e.type==="block"){
      var st=stampDef(e.blockId),sz=blockSizeMm(e);
      if(st&&st.svg){
        out.push('<g data-layer="'+svgEsc(e.layer||"")+'" transform="translate('+e.pts[0].x+" "+
          e.pts[0].y+') rotate('+(e.rot||0)+') scale(1,-1)"><image x="'+(-sz.w/2)+'" y="'+(-sz.h/2)+
          '" width="'+sz.w+'" height="'+sz.h+'" href="data:image/svg+xml;charset=utf-8,'+
          encodeURIComponent(st.svg)+'"/></g>');
      }else{
        out.push(textEl(e.pts[0].x,e.pts[0].y,blockName(e.blockId),360,col,e.layer));
      }
    }
  });
  out.push("</g></svg>");
  return out.join("\n");
}
function parseSvg(txt){
  var dom=new DOMParser().parseFromString(txt,"image/svg+xml");
  if(dom.querySelector("parsererror"))throw new Error("SVGとして読めません");
  var ents=[];
  function matMul(m,n){return[m[0]*n[0]+m[2]*n[1],m[1]*n[0]+m[3]*n[1],
    m[0]*n[2]+m[2]*n[3],m[1]*n[2]+m[3]*n[3],m[0]*n[4]+m[2]*n[5]+m[4],m[1]*n[4]+m[3]*n[5]+m[5]];}
  function parseTransform(t){
    var m=[1,0,0,1,0,0];if(!t)return m;
    var re=/(matrix|translate|scale|rotate)\s*\(([^)]*)\)/g,mm;
    while((mm=re.exec(t))){
      var v=mm[2].split(/[\s,]+/).filter(Boolean).map(Number),n=[1,0,0,1,0,0];
      if(mm[1]==="matrix"&&v.length>=6)n=v.slice(0,6);
      else if(mm[1]==="translate")n=[1,0,0,1,v[0]||0,v[1]||0];
      else if(mm[1]==="scale")n=[v[0]||1,0,0,v.length>1?v[1]:v[0]||1,0,0];
      else if(mm[1]==="rotate"){var a=(v[0]||0)*Math.PI/180,c=Math.cos(a),sn=Math.sin(a);
        n=[c,sn,-sn,c,0,0];
        if(v.length>=3)n=matMul(matMul([1,0,0,1,v[1],v[2]],n),[1,0,0,1,-v[1],-v[2]]);}
      m=matMul(m,n);
    }
    return m;
  }
  function apply(m,x,y){return{x:m[0]*x+m[2]*y+m[4],y:m[1]*x+m[3]*y+m[5]};}
  function num(el,name,def){var v=parseFloat(el.getAttribute(name));return isNaN(v)?(def||0):v;}
  function add(e,el){
    e.id=uid();e.layer=el.getAttribute("data-layer")||doc.currentLayer;
    var col=el.getAttribute("stroke")||el.getAttribute("fill");
    if(col&&/^#[0-9a-f]{6}$/i.test(col))e.color=col;
    ents.push(e);
  }
  function parsePoints(str,m){
    var nums=String(str||"").split(/[\s,]+/).filter(Boolean).map(Number),pts=[];
    for(var i=0;i+1<nums.length;i+=2)pts.push(apply(m,nums[i],nums[i+1]));
    return pts;
  }
  function parsePath(d,m){
    var toks=String(d||"").match(/[MLHVCSQAZmlhvcsqaz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g)||[];
    var i=0,cmd="",cur={x:0,y:0},start=null,pts=[],closed=false;
    function isCmd(t){return /^[A-Za-z]$/.test(t);}
    function nextNum(){return parseFloat(toks[i++]);}
    while(i<toks.length){
      if(isCmd(toks[i]))cmd=toks[i++];
      var rel=cmd===cmd.toLowerCase(),C=cmd.toUpperCase();
      if(C==="Z"){closed=true;if(start)cur=start;continue;}
      if(C==="M"||C==="L"){
        var x=nextNum(),y=nextNum();if(rel){x+=cur.x;y+=cur.y;}
        cur={x:x,y:y};if(C==="M"&&!start)start=cur;
        pts.push(apply(m,cur.x,cur.y));
        if(C==="M")cmd=rel?"l":"L";
      }else if(C==="H"){var hx=nextNum();cur={x:rel?cur.x+hx:hx,y:cur.y};pts.push(apply(m,cur.x,cur.y));}
      else if(C==="V"){var vy=nextNum();cur={x:cur.x,y:rel?cur.y+vy:vy};pts.push(apply(m,cur.x,cur.y));}
      else if(C==="C"||C==="S"||C==="Q"){
        var n=C==="C"?6:4,vals=[];
        for(var k=0;k<n;k++)vals.push(nextNum());
        var p0=cur,p3=C==="Q"?{x:vals[2],y:vals[3]}:{x:vals[4],y:vals[5]};
        if(rel){p3={x:p0.x+p3.x,y:p0.y+p3.y};}
        for(var t2=1;t2<=12;t2++){var tt=t2/12;
          /* 制御点は近似として直線補間でサンプリング（曲線は折れ線化） */
          pts.push(apply(m,p0.x+(p3.x-p0.x)*tt,p0.y+(p3.y-p0.y)*tt));}
        cur=p3;
      }else if(C==="A"){
        var av=[];for(var k2=0;k2<7;k2++)av.push(nextNum());
        cur={x:rel?cur.x+av[5]:av[5],y:rel?cur.y+av[6]:av[6]};
        pts.push(apply(m,cur.x,cur.y));
      }else break;
    }
    return{pts:pts,closed:closed};
  }
  function walk(el,m){
    var nm=(el.localName||"").toLowerCase();
    var mm=matMul(m,parseTransform(el.getAttribute&&el.getAttribute("transform")));
    if(nm==="line"){
      add({type:"line",pts:[apply(mm,num(el,"x1"),num(el,"y1")),apply(mm,num(el,"x2"),num(el,"y2"))]},el);
    }else if(nm==="polyline"||nm==="polygon"){
      var pts=parsePoints(el.getAttribute("points"),mm);
      if(pts.length>=2)add({type:"poly",pts:pts,closed:nm==="polygon"},el);
    }else if(nm==="rect"){
      var x=num(el,"x"),y=num(el,"y"),w=num(el,"width"),h=num(el,"height");
      if(w&&h)add({type:"rect",closed:true,pts:[apply(mm,x,y),apply(mm,x+w,y),
        apply(mm,x+w,y+h),apply(mm,x,y+h)]},el);
    }else if(nm==="circle"){
      var c=apply(mm,num(el,"cx"),num(el,"cy"));
      var r=num(el,"r")*Math.hypot(mm[0],mm[1]);
      if(r>0)add({type:"circle",pts:[c],r:r},el);
    }else if(nm==="ellipse"){
      var c2=apply(mm,num(el,"cx"),num(el,"cy")),rx=num(el,"rx"),ry=num(el,"ry"),ep=[];
      for(var i=0;i<36;i++){var a=i/36*Math.PI*2;
        ep.push(apply(mm,num(el,"cx")+rx*Math.cos(a),num(el,"cy")+ry*Math.sin(a)));}
      if(rx&&ry)add({type:"poly",pts:ep,closed:true},el);
    }else if(nm==="path"){
      var pr=parsePath(el.getAttribute("d"),mm);
      if(pr.pts.length>=2)add({type:"poly",pts:pr.pts,closed:pr.closed},el);
    }else if(nm==="text"){
      var tx=num(el,"x"),ty=num(el,"y");
      var tr=el.getAttribute("transform")||"";
      var tm=/translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/.exec(tr);
      if(tm&&(tx===0&&ty===0)){tx=parseFloat(tm[1]);ty=parseFloat(tm[2]);
        /* 自前SVGの文字は translate+scale(1,-1) 済み。親行列だけ適用 */
        var p=apply(m,tx,ty);
        add({type:"text",pts:[p],text:el.textContent.trim(),
          size:num(el,"font-size",300)},el);
      }else{
        add({type:"text",pts:[apply(mm,tx,ty)],text:el.textContent.trim(),
          size:num(el,"font-size",300)},el);
      }
    }
    Array.prototype.forEach.call(el.children||[],function(ch){walk(ch,mm);});
  }
  walk(dom.documentElement,[1,0,0,1,0,0]);
  return ents;
}
function addImported(ents,label){
  if(!ents.length){toast(label+"から図形を読めませんでした");return;}
  pushUndo();
  ents.forEach(function(e){
    if(!doc.layers.some(function(l){return l.name===e.layer;}))
      doc.layers.push({name:e.layer,color:"#e8edf5",visible:true,locked:false});
    doc.entities.push(e);
  });
  refreshAll();zoomFit();
  toast(label+"読込："+ents.length+"件を追加");
}
function importSvgFile(f){
  f.text().then(function(txt){addImported(parseSvg(txt),"SVG");})
    .catch(function(err){toast("SVG読込失敗："+err.message);});
}
/* 図形CSV: type,layer,pts(x:y;x:y),r,text,size,color ／ 簡易形 x,y,label・x1,y1,x2,y2・x,y,r にも対応 */
function buildEntityCsv(d){
  var rows=[["type","layer","pts","r","text","size","color"]];
  d.entities.forEach(function(e){
    rows.push([e.type,e.layer||"",e.pts.map(function(q){
      return Math.round(q.x)+":"+Math.round(q.y);}).join(";"),
      e.r?Math.round(e.r):"",e.type==="table"?JSON.stringify(e.rows||[]):
      e.type==="dateStamp"?dateStampLines(e).join(" / "):resolveFields(e.text||""),e.size||"",e.color||""]);
  });
  return "﻿"+rows.map(function(r){return r.map(function(c){
    return '"'+String(c).replace(/"/g,'""')+'"';}).join(",");}).join("\r\n");
}
function parseCsvRows(txt){
  var rows=[],row=[],cell="",q=false;
  txt=String(txt).replace(/^﻿/,"");
  for(var i=0;i<txt.length;i++){
    var ch=txt[i];
    if(q){if(ch==='"'){if(txt[i+1]==='"'){cell+='"';i++;}else q=false;}else cell+=ch;}
    else if(ch==='"')q=true;
    else if(ch===","){row.push(cell);cell="";}
    else if(ch==="\n"||ch==="\r"){if(ch==="\r"&&txt[i+1]==="\n")i++;
      row.push(cell);cell="";if(row.some(function(c){return c.trim()!=="";}))rows.push(row);row=[];}
    else cell+=ch;
  }
  row.push(cell);if(row.some(function(c){return c.trim()!=="";}))rows.push(row);
  return rows;
}
function parseEntityCsv(txt){
  var rows=parseCsvRows(txt);if(rows.length<2)return[];
  var head=rows[0].map(function(h){return h.trim().toLowerCase();});
  function idx(names){for(var i=0;i<names.length;i++){var j=head.indexOf(names[i]);if(j>=0)return j;}return -1;}
  var iType=idx(["type","種別"]),iLayer=idx(["layer","レイヤー"]),iPts=idx(["pts","points","座標"]),
    iR=idx(["r","radius","半径"]),iText=idx(["text","label","文字","名前"]),iSize=idx(["size","文字高"]),
    iColor=idx(["color","色"]),iX=idx(["x"]),iY=idx(["y"]),
    iX1=idx(["x1"]),iY1=idx(["y1"]),iX2=idx(["x2"]),iY2=idx(["y2"]);
  var ents=[];
  rows.slice(1).forEach(function(r){
    function v(i){return i>=0?(r[i]||"").trim():"";}
    function n(i){return parseFloat(v(i));}
    var type=v(iType)||(iX1>=0?"line":(iR>=0&&v(iR)?"circle":"point"));
    var e=null;
    if(iPts>=0&&v(iPts)){
      var pts=v(iPts).split(";").map(function(pair){
        var a=pair.split(":");return{x:parseFloat(a[0]),y:parseFloat(a[1])};})
        .filter(function(q){return isFinite(q.x)&&isFinite(q.y);});
      if(pts.length)e={type:type==="point"?"text":type,pts:pts};
    }else if(type==="line"&&iX1>=0){
      e={type:"line",pts:[{x:n(iX1),y:n(iY1)},{x:n(iX2),y:n(iY2)}]};
    }else if(iX>=0&&iY>=0){
      if(type==="circle")e={type:"circle",pts:[{x:n(iX),y:n(iY)}],r:n(iR)||500};
      else e={type:"text",pts:[{x:n(iX),y:n(iY)}],text:v(iText)||"点",size:n(iSize)||300};
    }
    if(!e||!e.pts||!e.pts.length||e.pts.some(function(q){return !isFinite(q.x)||!isFinite(q.y);}))return;
    if(["line","poly","rect","circle","arc","text","leader","cloud","hatch","sticky","dateStamp"].indexOf(e.type)<0)e.type="poly";
    if(e.type==="rect"||e.type==="cloud"||e.type==="hatch")e.closed=true;
    if(v(iR)&&e.type==="circle")e.r=n(iR);
    if(e.type==="dateStamp"){e.line1=v(iText)||"確認";e.line2="{DATE}";
      e.shape="double_circle";e.isDynamicDate=true;e.dateFormat="YYYY/MM/DD";
      e.w=2400;e.h=2400;}
    else if(e.type==="sticky"){e.text=v(iText)||"メモ";e.shape="rounded";
      e.stickyColor="yellow";e.w=3600;e.h=2400;}
    else if(v(iText)&&e.type!=="circle")e.text=v(iText);
    if(v(iSize))e.size=n(iSize);
    e.id=uid();e.layer=v(iLayer)||doc.currentLayer;
    if(/^#[0-9a-f]{6}$/i.test(v(iColor)))e.color=v(iColor);
    ents.push(e);
  });
  return ents;
}
function importCsvFile(f){
  f.text().then(function(txt){addImported(parseEntityCsv(txt),"CSV");})
    .catch(function(err){toast("CSV読込失敗："+err.message);});
}
function exportImage(kind){
  var keepSel=selection,keepSnap=hoverSnap,keepGuide=hoverGuide,keepPrint=printMode;
  selection=[];hoverSnap=null;hoverGuide=null;
  printMode=true; /* JPG/PNGとも印刷色（白地） */
  draw();
  cv.toBlob(function(blob){
    download((doc.name||"図面")+"_"+stamp()+"."+(kind==="jpg"?"jpg":"png"),blob);
    selection=keepSel;hoverSnap=keepSnap;hoverGuide=keepGuide;printMode=keepPrint;draw();
    toast(kind.toUpperCase()+"を書き出しました");
  },kind==="jpg"?"image/jpeg":"image/png",0.92);
}
function handleDroppedFile(f){
  var name=(f.name||"").toLowerCase();
  if(/\.json$/.test(name))importJsonFile(f);
  else if(/\.dxf$/.test(name))importDxfFile(f);
  else if(/\.svg$/.test(name))importSvgFile(f);
  else if(/\.csv$/.test(name))importCsvFile(f);
  else if(/\.pdf$/.test(name)||/^image\//.test(f.type))importUnderFile(f);
  else toast("未対応の形式です："+f.name+"（JSON/DXF/SVG/CSV/PDF/画像）");
}
function initFileMenus(){
  var bind=function(id,fn){var el=$(id);if(el)el.addEventListener("click",fn);};
  bind("btnSvgOut",function(){
    download((doc.name||"図面")+"_"+stamp()+".svg",buildSvg(doc),"image/svg+xml");
    toast("SVGを書き出しました（mm・ベクター）");});
  bind("btnSvgIn",function(){$("fileSvg").click();});
  bind("btnCsvIn",function(){$("fileCsv").click();});
  bind("btnEntityCsv",function(){
    download("図形一覧_"+stamp()+".csv",buildEntityCsv(doc),"text/csv;charset=utf-8");
    toast("図形CSVを書き出しました（再読込可）");});
  bind("btnJpg",function(){exportImage("jpg");});
  var fs=$("fileSvg");if(fs)fs.addEventListener("change",function(){
    var f=this.files[0];this.value="";if(f)importSvgFile(f);});
  var fc=$("fileCsv");if(fc)fc.addEventListener("change",function(){
    var f=this.files[0];this.value="";if(f)importCsvFile(f);});
  var stage=$("stage");
  if(stage){
    stage.addEventListener("dragover",function(ev){ev.preventDefault();});
    stage.addEventListener("drop",function(ev){
      ev.preventDefault();
      Array.prototype.forEach.call(ev.dataTransfer.files||[],handleDroppedFile);
    });
  }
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
  check("丸猫50点＋面白40点×白黒・カラー180種",function(){
    return CAT_BLOCKS.length===180&&!!stampDef("cat:fun_yoshi")&&
      !!stampDef("cat:blobcat_helmet")&&!!stampDef("catc:blobcat_helmet")&&
      stampDef("catc:blobcat_helmet").svg.indexOf("#111111")<0;
  });
  check("画面色と印刷色の分離（黒線が暗画面で見える）",function(){
    return colorLum(toScreenColor("#111111"))>170&&toPrintColor("#facc15")==="#111111"&&
      toPrintColor("#111111")==="#111111"&&
      screenSvg('<path stroke="#111111" fill="#ffffff"/>').indexOf("#111111")<0&&
      screenSvg('<path stroke="#dc2626"/>').indexOf("#dc2626")>=0;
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

  check("ガイド：端点・中点の水平／垂直／直角へ吸着",function(){
    var ents=[{id:"g1",type:"line",pts:[{x:0,y:0},{x:4000,y:0}]},
              {id:"g2",type:"line",pts:[{x:0,y:3000},{x:3000,y:6000}]}];
    var refs=Engine.guideRefsFromEntities(ents);
    var refs1=Engine.guideRefsFromEntities([ents[0]]);
    var h=Engine.guideSnap(refs1,{x:9000,y:120},{tol:300});
    var v=Engine.guideSnap(refs1,{x:4120,y:9000},{tol:300});
    var mid=refs.filter(function(r){return r.type==="midpoint";})[0];
    var perp=Engine.guideSnap([refs.filter(function(r){
      return r.type==="endpoint"&&r.point.x===0&&r.point.y===3000;})[0]],
      {x:1620,y:1380},{tol:300});
    return refs.some(function(r){return r.type==="endpoint";})&&mid&&mid.point.x===2000&&
      h&&h.point.y===0&&h.kind==="水平"&&v&&v.point.x===4000&&v.kind==="垂直"&&
      perp&&perp.kind==="直角";
  });
  check("ガイド交点：水平×垂直の交点へ吸着",function(){
    var refs=[{point:{x:0,y:1000},type:"endpoint",dir:null},
              {point:{x:5000,y:0},type:"midpoint",dir:null}];
    var g=Engine.guideSnap(refs,{x:5120,y:1120},{tol:300});
    return g&&g.kind==="ガイド交点"&&Math.abs(g.point.x-5000)<1&&Math.abs(g.point.y-1000)<1&&
      g.guides.length===2;
  });
  check("SVG書出・図形CSV往復",function(){
    var svg=buildSvg(sampleDoc());
    var ents=parseEntityCsv(buildEntityCsv(sampleDoc()));
    var simple=parseEntityCsv("x,y,label\r\n100,200,点A\r\n");
    var line=parseEntityCsv("x1,y1,x2,y2\r\n0,0,3000,0\r\n");
    return svg.indexOf('data-unit="mm"')>=0&&svg.indexOf("<circle")>=0&&
      svg.indexOf("解体範囲")>=0&&ents.length>=10&&
      simple.length===1&&simple[0].text==="点A"&&line.length===1&&line[0].type==="line";
  });

  check("レイヤー別スタイル：継承と個別上書き",function(){
    var keep=doc;doc=emptyDoc();
    var lay=doc.layers.filter(function(l){return l.name==="中心線";})[0];
    var inherit={type:"line",layer:"中心線",pts:[{x:0,y:0},{x:1000,y:0}]};
    var override={type:"line",layer:"中心線",lt:"dashed",lw:2.8,color:"#f87171",
      pts:[{x:0,y:0},{x:1000,y:0}]};
    var ok1=effLt(inherit)==="center"&&effLw(inherit)===0.25;
    lay.lt="phantom";lay.lw=1.6;
    var ok2=effLt(inherit)==="phantom"&&effLw(inherit)===1.6&&
      effLt(override)==="dashed"&&effLw(override)===2.8;
    doc=keep;
    return ok1&&ok2;
  });
  check("レイアウト：旧JSON互換（既定レイアウト自動生成）",function(){
    var old={version:1,unit:"mm",name:"旧図面",layers:Engine.clone(DEFAULT_LAYERS),
      currentLayer:"新設",entities:[],customBlocks:[],underlay:null,
      frame:{size:"A4",scale:200,site:"旧現場",name:"旧図面名",on:true}};
    var d=normalizeLayoutData(Engine.clone(old));
    return d.version===2&&d.layouts.length===1&&d.activeSpace==="model"&&
      d.layouts[0].paper==="A4"&&d.layouts[0].viewports[0].scale===200&&
      d.layouts[0].titleSite==="旧現場"&&d.layouts[0].frame===true;
  });
  check("レイアウト：複数・用紙向き・VPモデル範囲",function(){
    var d=sampleDoc();
    var a3=paperSize(d.layouts[0]),a4p=paperSize(d.layouts[1]);
    var rect=viewportModelRect(d.layouts[0].viewports[0]);
    return d.layouts.length===2&&a3.w===420&&a3.h===297&&a4p.w===210&&a4p.h===297&&
      Math.abs((rect.maxx-rect.minx)-19000)<1&&Math.abs((rect.maxy-rect.miny)-11200)<1;
  });
  check("ビューポート：変換とレイヤー表示状態",function(){
    var keep=doc;doc=sampleDoc();
    var layout=doc.layouts[1],vp=layout.viewports[0];
    var paperView={cx:105,cy:148.5,scale:2};
    var v=viewportView(vp,paperView);
    var center=Engine.worldToScreen({x:vp.modelCx,y:vp.modelCy},v,800,600);
    var vpCenterPaper={x:vp.x+vp.w/2,y:vp.y+vp.h/2};
    var expected=Engine.worldToScreen(vpCenterPaper,paperView,800,600);
    var ok=Math.abs(center.x-expected.x)<1e-6&&Math.abs(center.y-expected.y)<1e-6&&
      Math.abs(v.scale-0.1)<1e-9&&vpLayerVisible(vp,"中心線")===false&&
      vpLayerVisible(vp,"解体")===true;
    doc=keep;
    return ok;
  });
  check("印刷スタイル：白黒・グレー・色→線幅",function(){
    var keep=doc;doc=sampleDoc();
    var layout=doc.layouts[0];
    layout.printStyle.mode="mono";
    var mono=printStyleColor("#38bdf8",layout)==="#111111";
    layout.printStyle.mode="gray";
    var gray=grayColor("#38bdf8");
    var grayOk=/^#([0-9a-f]{2})\1\1$/i.test(gray);
    layout.printStyle.mode="color";layout.printStyle.lwScale=2;
    var rule=layout.printStyle.rules.filter(function(r){return r.color==="#f87171";})[0];
    rule.printColor="#7f1d1d";rule.lw=2.8;
    var e={type:"line",layer:"解体",color:"#f87171",lw:0.5,pts:[{x:0,y:0},{x:1,y:0}]};
    var keepOverride=printLayoutOverride;printLayoutOverride=layout;
    var lwOk=effPrintLw(e)===2.8&&printStyleColor("#f87171",layout)==="#7f1d1d";
    printLayoutOverride=keepOverride;doc=keep;
    return mono&&grayOk&&lwOk;
  });
  check("PDF：全レイアウト複数ページ構造",function(){
    var pages=[{jpegBytes:new Uint8Array([255,216,255,217]),page:pdfPagePt("A3","landscape")},
               {jpegBytes:new Uint8Array([255,216,255,217]),page:pdfPagePt("A4","portrait")}];
    pages.forEach(function(item){item.page.pxW=100;item.page.pxH=80;});
    return buildPdfBlobPages(pages).type==="application/pdf"&&
      Math.abs(pages[1].page.wPt-595.28)<1&&Math.abs(pages[1].page.hPt-841.89)<1;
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
    l.name=String(l.name||"レイヤー");l.visible=l.visible!==false;l.locked=!!l.locked;
    if(!LINETYPES.some(function(t){return t[0]===l.lt;}))l.lt="solid";
    l.lw=[0.25,0.5,0.9,1.6,2.8].indexOf(+l.lw)>=0?+l.lw:0.5;});
  (d.entities||[]).forEach(function(e){if(e.color&&!hex.test(e.color))delete e.color;
    if(e.type==="block"){var sc=blockScaleXY(e);setBlockScale(e,sc.x,sc.y);}
    /* wolf-memo 新図形: 任意フィールドのみ検証（旧JSONはそのまま） */
    if(e.type==="sticky"){
      if(!STICKY_SHAPES.some(function(s){return s[0]===e.shape;}))e.shape="rounded";
      if(!STICKY_COLORS.some(function(s){return s.id===e.stickyColor;}))e.stickyColor="yellow";
      var ssz=wolfSize(e,3600,2400);e.w=ssz.w;e.h=ssz.h;
      e.text=String(e.text||"");e.withDateTime=!!e.withDateTime;
    }
    if(e.type==="dateStamp"){
      if(!DATE_STAMP_SHAPES.some(function(s){return s[0]===e.shape;}))e.shape="double_circle";
      if(!DATE_FORMATS.some(function(s){return s[0]===e.dateFormat;}))e.dateFormat="YYYY/MM/DD";
      if(e.stampColor&&!hex.test(e.stampColor))e.stampColor="#dc2626";
      var dsz=wolfSize(e,2400,2400);e.w=dsz.w;e.h=dsz.h;
      e.isDynamicDate=e.isDynamicDate!==false;
    }
    if(e.type==="table"){
      if(e.showTotals!==undefined)e.showTotals=!!e.showTotals;
      if(Array.isArray(e.rows))e.rows=e.rows.map(function(row){
        return Array.isArray(row)?row.map(function(c){return String(c===null||c===undefined?"":c);}):[String(row||"")];});
      if(Array.isArray(e.aligns))e.aligns=e.aligns.map(function(a){
        return ["left","center","right"].indexOf(a)>=0?a:"";});
      if(Array.isArray(e.colWidths))e.colWidths=e.colWidths.map(function(w){
        return Math.max(300,Math.min(20000,+w||2400));});
      if(e.decimals!==undefined&&e.decimals!==null)
        e.decimals=Math.max(0,Math.min(6,Math.round(+e.decimals||0)));
    }});
  if(d.underlay&&!/^data:image\//.test(d.underlay.dataUrl||""))d.underlay=null;
  if(!Array.isArray(d.customBlocks))d.customBlocks=[];
  normalizeLayoutData(d); /* 旧JSONは既定レイアウト自動生成で互換 */
  return d;
}
function refreshAll(){
  normalizeLayoutData(doc);
  refreshLayers();refreshProp();buildBlocks();syncPlacementInputs();refreshQty();
  refreshLayoutUI();buildSpaceTabs();
  if(typeof refreshAdvanced==="function")refreshAdvanced();
  draw();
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
buildTools();buildTabs();buildStyleControls();buildQuickPalette();bindLayoutControls();ncBackupInit();initFileMenus();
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
  runSelfTests();updateUndoBtns();loadStampBlocks();loadEmojiBlocks();loadCatBlocks();
  if(restored)toast("前回の図面を自動保存から復旧しました（サンプルは上部ボタン）");
  else toast("サンプル図面です。連続線（PL）や寸法（DIM）から触ってみてください");
})();
window.addEventListener("resize",resizeCanvas);
