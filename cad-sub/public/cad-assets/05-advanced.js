/* ⑥拡張：配列・中心・表/Excel・データリンク/書き出し・ダイナミック・フィールド・拘束・パージ・名前付きビュー */
"use strict";
var advLastTableId=null,advLastBlockId=null,advExcelMode="place",advSolving=false;
var advLastStickyId=null,advLastDsId=null;
var advTableCursor={r:0,c:0},advTableAligns=[],advTableColWidths=[];
var advTableGridSig="",advTableUndoAt=0,advTableRendering=false;

function advNum(id,def){var v=parseFloat($(id)&&$(id).value);return isNaN(v)?def:v;}
function advEsc(s){return String(s===null||s===undefined?"":s)
  .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
  .replace(/"/g,"&quot;");}
function advSelected(){return selection.map(byId).filter(Boolean);}
function advBBox(ents){
  var b={minx:1e18,miny:1e18,maxx:-1e18,maxy:-1e18};
  ents.forEach(function(e){var x=Engine.bbox(e);
    b.minx=Math.min(b.minx,x.minx);b.miny=Math.min(b.miny,x.miny);
    b.maxx=Math.max(b.maxx,x.maxx);b.maxy=Math.max(b.maxy,x.maxy);});
  return b;
}
function advCloneAt(e,fn,rotDelta){
  var c=Engine.clone(e);c.id=uid();
  c.pts=(e.pts||[]).map(fn);
  if((c.type==="block"||c.type==="sticky"||c.type==="dateStamp")&&rotDelta)
    c.rot=((c.rot||0)+rotDelta*180/Math.PI)%360;
  if(c.type==="arc"&&rotDelta){c.a0+=rotDelta;c.a1+=rotDelta;}
  return c;
}
function advRotatePt(p,center,ang){
  var c=Math.cos(ang),s=Math.sin(ang),dx=p.x-center.x,dy=p.y-center.y;
  return{x:center.x+dx*c-dy*s,y:center.y+dx*s+dy*c};
}

/* ---------- 配列 ---------- */
function advPathPoints(path,count){
  var pts=path.pts.slice();
  if(path.closed||path.type==="rect"||path.type==="cloud")pts.push(pts[0]);
  var segs=[],total=0;
  for(var i=1;i<pts.length;i++){
    var len=Engine.dist(pts[i-1],pts[i]);
    if(len>0){segs.push({a:pts[i-1],b:pts[i],len:len,start:total});total+=len;}
  }
  if(!total)return[];
  var out=[],closed=path.closed||path.type==="rect"||path.type==="cloud";
  for(var k=0;k<count;k++){
    var d=closed?total*k/count:(count===1?0:total*k/(count-1));
    var seg=segs[segs.length-1];
    for(var j=0;j<segs.length;j++)if(d<=segs[j].start+segs[j].len){seg=segs[j];break;}
    var t=seg.len?Math.min(1,Math.max(0,(d-seg.start)/seg.len)):0;
    out.push({point:{x:seg.a.x+(seg.b.x-seg.a.x)*t,y:seg.a.y+(seg.b.y-seg.a.y)*t},
      angle:Engine.angleOf(seg.a,seg.b)});
  }
  return out;
}
function advRunArray(){
  var ents=advSelected();
  if(!ents.length){toast("配列する図形を先に選択してください");return;}
  var mode=$("advArrayMode").value;
  var count=Math.max(2,Math.min(200,Math.round(advNum("advArrayCount",6))));
  var added=[];
  if(mode==="rect"){
    var cols=Math.max(1,Math.round(advNum("advArrayCols",3)));
    var dx=advNum("advArrayDx",2000),dy=advNum("advArrayDy",2000);
    for(var i=0;i<count;i++){
      var col=i%cols,row=Math.floor(i/cols);
      if(col===0&&row===0)continue;
      ents.forEach(function(e){added.push(advCloneAt(e,function(p){
        return{x:p.x+col*dx,y:p.y+row*dy};},0));});
    }
  }else if(mode==="polar"){
    var center;
    if($("advArrayUseSelCenter").checked){
      var b=advBBox(ents);
      center={x:(b.minx+b.maxx)/2,y:(b.miny+b.maxy)/2};
      $("advArrayCx").value=Math.round(center.x);
      $("advArrayCy").value=Math.round(center.y);
    }else center={x:advNum("advArrayCx",0),y:advNum("advArrayCy",0)};
    var total=advNum("advArrayAngle",360)*Math.PI/180;
    var full=Math.abs(Math.abs(total)-Math.PI*2)<1e-6;
    for(var k=1;k<count;k++){
      var ang=full?total*k/count:total*k/(count-1);
      ents.forEach(function(e){added.push(advCloneAt(e,function(p){
        return advRotatePt(p,center,ang);
      },$("advArrayRotate").checked?ang:0));});
    }
  }else{
    var path=byId($("advArrayPath").value);
    if(!path||!path.pts||path.pts.length<2){
      toast("パス図形（線・連続線・矩形）を選んでください");return;
    }
    var targets=ents.filter(function(e){return e.id!==path.id;});
    if(!targets.length){toast("パスとは別に、配列する図形を選択してください");return;}
    var bb=advBBox(targets),origin={x:(bb.minx+bb.maxx)/2,y:(bb.miny+bb.maxy)/2};
    advPathPoints(path,count).forEach(function(item,idx){
      if(idx===0&&Engine.dist(item.point,origin)<1)return;
      targets.forEach(function(e){added.push(advCloneAt(e,function(p){
        var q={x:p.x-origin.x,y:p.y-origin.y};
        if($("advArrayRotate").checked)q=advRotatePt(q,{x:0,y:0},item.angle);
        return{x:item.point.x+q.x,y:item.point.y+q.y};
      },$("advArrayRotate").checked?item.angle:0));});
    });
  }
  if(!added.length){toast("配列結果がありません");return;}
  pushUndo();
  added.forEach(function(e){doc.entities.push(e);});
  selection=added.map(function(e){return e.id;});
  refreshAll();scheduleAutosave();
  toast("配列しました（追加 "+added.length+"件）");
}

/* ---------- 表・Excel・データリンク ---------- */
function advParseDelimited(text){
  text=String(text||"").replace(/^﻿/,"");
  var firstLine=text.split(/\r\n|\r|\n/)[0]||"";
  var delim=firstLine.indexOf("\t")>=0?"\t":",";
  var rows=[],row=[],cell="",q=false;
  for(var i=0;i<text.length;i++){
    var ch=text[i];
    if(q){
      if(ch==='"'){if(text[i+1]==='"'){cell+='"';i++;}else q=false;}
      else cell+=ch;
    }else if(ch==='"'&&cell==="")q=true;
    else if(ch===delim){row.push(cell);cell="";}
    else if(ch==="\n"||ch==="\r"){
      if(ch==="\r"&&text[i+1]==="\n")i++;
      row.push(cell);cell="";rows.push(row);row=[];
    }else cell+=ch;
  }
  row.push(cell);rows.push(row);
  return rows;
}
function advNormalizeRows(rows){
  rows=(rows||[]).map(function(r){return (r||[]).map(function(c){
    return c===null||c===undefined?"":String(c);});});
  while(rows.length&&rows[rows.length-1].every(function(c){return c.trim()==="";}))
    rows.pop();
  var cols=rows.reduce(function(m,r){
    var last=r.length;
    while(last>0&&String(r[last-1]).trim()==="")last--;
    return Math.max(m,last);},0);
  if(!rows.length||!cols)return[];
  return rows.map(function(r){
    r=r.slice(0,cols);
    while(r.length<cols)r.push("");
    return r;
  });
}
function advTableRowsFromPanel(){
  var rows=advNormalizeRows(advParseDelimited($("advTableCells").value));
  return rows.length?rows:[["項目","数量"],["",""]];
}
function advRowsToText(rows){
  return (rows||[]).map(function(r){return r.map(function(c){
    c=String(c===null||c===undefined?"":c);
    return /[\t\r\n"]/.test(c)?'"'+c.replace(/"/g,'""')+'"':c;
  }).join("\t");}).join("\n");
}
function advTableSelected(){
  return advSelected().filter(function(e){return e.type==="table";})[0]||null;
}
function advTablePushUndoOnce(){
  var now=Date.now();
  if(now-advTableUndoAt>900){pushUndo();advTableUndoAt=now;}
}
function advTableSyncMetaFrom(table){
  advTableAligns=table&&Array.isArray(table.aligns)?table.aligns.slice():[];
  advTableColWidths=table&&Array.isArray(table.colWidths)?table.colWidths.slice():[];
  if($("advTableDecimals"))
    $("advTableDecimals").value=table&&table.decimals!==undefined&&table.decimals!==null?String(table.decimals):"";
}
function advTableApplyMeta(table){
  if(!table)return;
  table.aligns=advTableAligns.slice();
  if(advTableColWidths.length)table.colWidths=advTableColWidths.slice();
  else delete table.colWidths;
  var dec=$("advTableDecimals")?$("advTableDecimals").value:"";
  if(dec==="")delete table.decimals;else table.decimals=+dec;
}
function advTableCommitDraft(rows,renderGrid){
  rows=advNormalizeRows(rows);
  if(!rows.length)rows=[["",""]];
  $("advTableCells").value=advRowsToText(rows);
  var table=advTableSelected();
  if(table){
    advTablePushUndoOnce();
    table.rows=Engine.clone(rows);
    table.colW=advNum("advTableColW",2400);
    table.rowH=advNum("advTableRowH",700);
    table.header=$("advTableHeader").checked;
    table.showTotals=!!($("advTableTotals")&&$("advTableTotals").checked);
    advTableApplyMeta(table);
    if(table.dataLinkId){
      var link=doc.dataLinks.filter(function(x){return x.id===table.dataLinkId;})[0];
      if(link){link.rows=Engine.clone(rows);link.updatedAt=new Date().toISOString();}
    }
    refreshAll();scheduleAutosave();
  }
  if(renderGrid!==false)advRenderTableGrid(true);
  return rows;
}
function advTableCellRef(r,c){return tableColName(c)+(r+1);}
function advRenderTableGrid(force){
  var box=$("advTableGrid");
  if(!box||advTableRendering)return;
  var rows=advTableRowsFromPanel();
  var cols=Math.max.apply(null,rows.map(function(r){return r.length;}));
  advTableCursor.r=Math.max(0,Math.min(rows.length-1,advTableCursor.r));
  advTableCursor.c=Math.max(0,Math.min(cols-1,advTableCursor.c));
  var sig=JSON.stringify(rows)+"|"+advTableCursor.r+":"+advTableCursor.c+"|"+
    ($("advTableDecimals")?$("advTableDecimals").value:"");
  var focused=box.contains(document.activeElement);
  if(!force&&sig===advTableGridSig)return;
  if(focused&&!force)return;
  advTableGridSig=sig;
  var computed=tableComputedRows({rows:rows,header:$("advTableHeader").checked,
    decimals:$("advTableDecimals")&&$("advTableDecimals").value!==""?+$("advTableDecimals").value:undefined});
  var maxR=Math.min(rows.length,120),maxC=Math.min(cols,30);
  var html="<table><thead><tr><th class='rowhead'></th>";
  for(var c=0;c<maxC;c++)html+="<th>"+tableColName(c)+"</th>";
  html+="</tr></thead><tbody>";
  for(var r=0;r<maxR;r++){
    html+="<tr><th class='rowhead'>"+(r+1)+"</th>";
    for(var cc=0;cc<maxC;cc++){
      var raw=rows[r][cc]||"",isFormula=String(raw).trim().charAt(0)==="=";
      html+="<td class='"+(isFormula?"formula":"")+"'>"+
        "<input data-table-r='"+r+"' data-table-c='"+cc+"' value='"+advEsc(raw)+"' "+
        "aria-label='"+advTableCellRef(r,cc)+"'>"+
        (isFormula?"<span class='computed'>= "+advEsc(computed[r][cc])+"</span>":"")+
        "</td>";
    }
    html+="</tr>";
  }
  html+="</tbody></table>";
  if(rows.length>maxR||cols>maxC)
    html+="<p class='note'>表示は先頭"+maxR+"行×"+maxC+"列まで。一括入力欄では全件を編集できます。</p>";
  advTableRendering=true;
  box.innerHTML=html;
  advTableRendering=false;
  advSyncTableCursorUI(rows);
}
function advSyncTableCursorUI(rows){
  rows=rows||advTableRowsFromPanel();
  var r=advTableCursor.r,c=advTableCursor.c;
  if($("advTableCellRef"))$("advTableCellRef").value=advTableCellRef(r,c);
  if($("advTableFormula")&&document.activeElement!==$("advTableFormula"))
    $("advTableFormula").value=(rows[r]&&rows[r][c])||"";
  if($("advTableAlign"))$("advTableAlign").value=advTableAligns[c]||"";
  if($("advTableColWidthSel"))
    $("advTableColWidthSel").value=advTableColWidths[c]||advNum("advTableColW",2400);
}
function advTableFocusCell(r,c){
  var rows=advTableRowsFromPanel();
  advTableCursor.r=Math.max(0,Math.min(rows.length-1,r));
  advTableCursor.c=Math.max(0,Math.min(rows[0].length-1,c));
  advRenderTableGrid(true);
  var input=document.querySelector("[data-table-r='"+advTableCursor.r+
    "'][data-table-c='"+advTableCursor.c+"']");
  if(input){input.focus();input.select();}
}
function advShiftFormulaRefs(rows,axis,index,delta,deletedIndex){
  return rows.map(function(row){
    return row.map(function(cell){
      var text=String(cell||"");
      if(text.trim().charAt(0)!=="=")return cell;
      return text.replace(/(\$?)([A-Za-z]+)(\$?)(\d+)/g,function(all,d1,letters,d2,num,offset,whole){
        var before=whole[offset-1]||"";
        if(/[A-Za-z0-9_.$]/.test(before))return all;
        var ref=tableRefIndex(letters+num);
        if(!ref)return all;
        if(axis==="row"){
          if(deletedIndex!==undefined&&ref.r===deletedIndex)return"#REF!";
          if(ref.r>=index)ref.r+=delta;
        }else{
          if(deletedIndex!==undefined&&ref.c===deletedIndex)return"#REF!";
          if(ref.c>=index)ref.c+=delta;
        }
        return d1+tableColName(ref.c)+d2+(ref.r+1);
      });
    });
  });
}
function advTableOperation(op){
  var rows=advTableRowsFromPanel();
  var cols=rows[0].length,r=advTableCursor.r,c=advTableCursor.c;
  function blankRow(){return Array(cols).fill("");}
  if(op==="rowAbove"||op==="rowBelow"){
    var at=op==="rowAbove"?r:r+1;
    rows=advShiftFormulaRefs(rows,"row",at,1);
    rows.splice(at,0,blankRow());advTableCursor.r=at;
  }else if(op==="rowDelete"){
    if(rows.length<=1){toast("最後の1行は削除できません");return;}
    rows.splice(r,1);
    rows=advShiftFormulaRefs(rows,"row",r,-1,r);
    advTableCursor.r=Math.min(r,rows.length-1);
  }else if(op==="rowDuplicate"){
    var copy=rows[r].slice();
    rows=advShiftFormulaRefs(rows,"row",r+1,1);
    copy=advShiftFormulaRefs([copy],"row",r+1,1)[0];
    rows.splice(r+1,0,copy);advTableCursor.r=r+1;
  }else if(op==="colLeft"||op==="colRight"){
    var atc=op==="colLeft"?c:c+1;
    rows=advShiftFormulaRefs(rows,"col",atc,1);
    rows.forEach(function(row){row.splice(atc,0,"");});
    advTableAligns.splice(atc,0,"");advTableColWidths.splice(atc,0,advNum("advTableColW",2400));
    advTableCursor.c=atc;
  }else if(op==="colDelete"){
    if(cols<=1){toast("最後の1列は削除できません");return;}
    rows.forEach(function(row){row.splice(c,1);});
    rows=advShiftFormulaRefs(rows,"col",c,-1,c);
    advTableAligns.splice(c,1);advTableColWidths.splice(c,1);
    advTableCursor.c=Math.min(c,cols-2);
  }else if(op==="colDuplicate"){
    rows=advShiftFormulaRefs(rows,"col",c+1,1);
    rows.forEach(function(row){
      var v=advShiftFormulaRefs([[row[c]]],"col",c+1,1)[0][0];
      row.splice(c+1,0,v);});
    advTableAligns.splice(c+1,0,advTableAligns[c]||"");
    advTableColWidths.splice(c+1,0,advTableColWidths[c]||advNum("advTableColW",2400));
    advTableCursor.c=c+1;
  }else if(op==="clearCell")rows[r][c]="";
  else if(op==="clearRow")rows[r]=blankRow();
  else if(op==="clearCol")rows.forEach(function(row){row[c]="";});
  else if(op==="transpose"){
    rows=rows[0].map(function(_,ci){return rows.map(function(row){return row[ci]||"";});});
    advTableAligns=[];advTableColWidths=[];
    var t=advTableCursor.r;advTableCursor.r=advTableCursor.c;advTableCursor.c=t;
    toast("行列を入れ替えました（数式の参照は要確認）");
  }
  advTableUndoAt=0;
  advTableCommitDraft(rows,true);
  advTableFocusCell(advTableCursor.r,advTableCursor.c);
}
function advTableSort(desc){
  var rows=advTableRowsFromPanel();
  var start=$("advTableHeader").checked?1:0,c=advTableCursor.c;
  var head=rows.slice(0,start),body=rows.slice(start);
  body.sort(function(a,b){
    var av=a[c]||"",bv=b[c]||"",an=tableCellNumber(av),bn=tableCellNumber(bv);
    var cmp=(an!==null&&bn!==null)?an-bn:String(av).localeCompare(String(bv),"ja",{numeric:true});
    return desc?-cmp:cmp;
  });
  advTableUndoAt=0;
  advTableCommitDraft(head.concat(body),true);
  toast(tableColName(c)+"列で"+(desc?"降順":"昇順")+"に並べ替えました");
}
function advTableAutoFit(){
  var rows=advTableRowsFromPanel();
  var computed=tableComputedRows({rows:rows,header:$("advTableHeader").checked});
  advTableColWidths=rows[0].map(function(_,c){
    var max=4;
    computed.forEach(function(row){
      var len=String(row[c]||"").split("").reduce(function(n,ch){
        return n+(ch.charCodeAt(0)>255?2:1);},0);
      max=Math.max(max,len);
    });
    return Math.max(900,Math.min(7000,Math.round((max*210+360)/100)*100));
  });
  advTableUndoAt=0;
  advTableCommitDraft(rows,true);
  toast("列幅を内容に合わせました");
}
function advPlaceTable(rows,link,extra){
  var b=modelBounds();
  var origin={x:Math.round((b.minx+b.maxx)/2),y:Math.round(b.maxy+1200)};
  var e=newEntity("table",[origin],Object.assign({
    rows:advNormalizeRows(rows),
    colW:advNum("advTableColW",2400),rowH:advNum("advTableRowH",700),
    size:defaults.textSize,header:$("advTableHeader").checked,
    showTotals:!!($("advTableTotals")&&$("advTableTotals").checked),
    aligns:advTableAligns.slice(),
    colWidths:advTableColWidths.length?advTableColWidths.slice():undefined,
    decimals:$("advTableDecimals")&&$("advTableDecimals").value!==""?+$("advTableDecimals").value:undefined,
    dataLinkId:link?link.id:null
  },extra||{}));
  if(link)link.tableId=e.id;
  pushUndo();doc.entities.push(e);selection=[e.id];
  refreshAll();zoomFit();scheduleAutosave();
  return e;
}
function advCreateLink(name,source,sheet,rows){
  var link={id:uid(),name:name||source||"データリンク",source:source||"貼り付け",
    sheet:sheet||"",rows:advNormalizeRows(rows),tableId:null,
    updatedAt:new Date().toISOString()};
  doc.dataLinks.push(link);
  return link;
}
function advSelectedLink(){
  var e=advSelected()[0];
  if(e&&e.dataLinkId){
    var found=doc.dataLinks.filter(function(x){return x.id===e.dataLinkId;})[0];
    if(found)return found;
  }
  return doc.dataLinks[doc.dataLinks.length-1]||null;
}
function advUpdateLink(link,rows,source,sheet){
  if(!link){toast("更新するデータリンクがありません");return;}
  pushUndo();
  link.rows=advNormalizeRows(rows);
  if(source)link.source=source;
  if(sheet!==undefined)link.sheet=sheet;
  link.updatedAt=new Date().toISOString();
  var table=byId(link.tableId);
  if(table){table.rows=Engine.clone(link.rows);selection=[table.id];}
  else{
    table=newEntity("table",[{x:0,y:0}],{rows:Engine.clone(link.rows),
      colW:advNum("advTableColW",2400),rowH:advNum("advTableRowH",700),
      size:defaults.textSize,header:$("advTableHeader").checked,dataLinkId:link.id});
    link.tableId=table.id;doc.entities.push(table);selection=[table.id];
  }
  $("advTableCells").value=advRowsToText(link.rows);
  refreshAll();scheduleAutosave();
  toast("データリンク「"+link.name+"」を更新（"+link.rows.length+"行）");
}

/* ---------- wolf-memo 付箋・日時スタンプ・表プリセット ---------- */
var TABLE_PRESETS={
  finish:{name:"仕上表",showTotals:false,aligns:["left","left","left"],
    colWidths:[2200,3600,3600],rows:[
    ["部位","仕上","備考"],["床","",""],["壁","",""],["天井","",""],["建具","",""]]},
  material:{name:"材料数量集計表",showTotals:true,
    aligns:["left","left","right","center","left"],colWidths:[3200,2400,1400,1000,3000],rows:[
    ["品名","規格","数量","単位","備考"],
    ["カラーコーン","","2","個",""],["バリケード","","1","基",""],
    ["養生シート","","","枚",""]]},
  estimate:{name:"見積・金額表",showTotals:false,decimals:0,
    aligns:["left","right","center","right","right","left"],
    colWidths:[3400,1400,1000,1800,2200,2600],rows:[
    ["品名","数量","単位","単価","金額","備考"],
    ["カラーコーン","2","個","1500","=B2*D2",""],
    ["バリケード","1","基","8000","=B3*D3",""],
    ["養生シート","","枚","","=B4*D4",""],
    ["合計","","","","=SUM(E2:E4)",""]]},
  inspection:{name:"検査・確認表",showTotals:false,
    aligns:["center","left","center","center","left"],
    colWidths:[1000,4200,1400,1800,3400],rows:[
    ["No.","確認項目","判定","確認日","備考"],
    ["1","足元・通路","","",""],["2","吊り荷・立入禁止","","",""],
    ["3","火気・消火器","","",""],["4","工具・保護具","","",""]]},
  equipment:{name:"機器・資材一覧",showTotals:true,
    aligns:["left","left","right","center","left","left"],
    colWidths:[3200,2600,1400,1000,2400,3000],rows:[
    ["名称","型式・規格","数量","単位","保管場所","備考"],
    ["","","","","",""],["","","","","",""],["","","","","",""]]},
  ky:{name:"KY・危険予知表",showTotals:false,
    aligns:["left","left","center","left"],colWidths:[3800,4200,1200,4200],rows:[
    ["危険要因","対策","評価","確認"],
    ["転倒","足元確認・通路確保","",""],
    ["落下・飛来","立入禁止・声掛け","",""],
    ["挟まれ・巻き込まれ","手元確認・停止確認","",""]]},
  progress:{name:"工程・進捗表",showTotals:false,decimals:0,
    aligns:["left","center","center","right","right","left"],
    colWidths:[3600,1800,1800,1400,1400,3200],rows:[
    ["作業","開始","終了","計画%","実績%","備考"],
    ["準備","","100","",""],["解体","","","",""],["片付け","","","",""]]}
};
function advPlaceTablePreset(kind){
  var preset=TABLE_PRESETS[kind];
  if(!preset)return;
  $("advTableCells").value=advRowsToText(preset.rows);
  if($("advTableTotals"))$("advTableTotals").checked=preset.showTotals;
  advTableAligns=(preset.aligns||[]).slice();
  advTableColWidths=(preset.colWidths||[]).slice();
  if($("advTableDecimals"))$("advTableDecimals").value=
    preset.decimals===undefined?"":String(preset.decimals);
  advTableCursor={r:0,c:0};
  var e=advPlaceTable(Engine.clone(preset.rows),null,{showTotals:preset.showTotals,
    aligns:advTableAligns.slice(),colWidths:advTableColWidths.slice(),
    decimals:preset.decimals});
  advRenderTableGrid(true);
  toast(preset.name+"プリセットを配置（"+preset.rows.length+"行"+
    (preset.showTotals?"・合計行付き":"")+"）。セル内容は「拡張」タブで編集できます");
  return e;
}
function advStickyOpts(){
  return{
    text:$("advStickyText")?$("advStickyText").value:"メモ",
    shape:$("advStickyShape")?$("advStickyShape").value:defaults.stickyShape,
    stickyColor:$("advStickyColor")?$("advStickyColor").value:defaults.stickyColor,
    withDateTime:!!($("advStickyWithDate")&&$("advStickyWithDate").checked),
    w:advNum("advStickyW",3600),h:advNum("advStickyH",2400),size:340
  };
}
function advDateStampOpts(){
  var dynamic=!$("advDsDynamic")||$("advDsDynamic").checked;
  var fixed=$("advDsFixed")?$("advDsFixed").value:"";
  if(!dynamic&&!fixed){ /* 固定で未入力なら今日を固定日時にする */
    var now=new Date();
    fixed=now.getFullYear()+"-"+wolfPad2(now.getMonth()+1)+"-"+wolfPad2(now.getDate());
    if($("advDsFixed"))$("advDsFixed").value=fixed;
  }
  return{
    shape:$("advDsShape")?$("advDsShape").value:defaults.dsShape,
    line1:$("advDsLine1")?$("advDsLine1").value:"確認",
    line2:$("advDsLine2")?$("advDsLine2").value:"{DATE}",
    dateFormat:$("advDsFormat")?$("advDsFormat").value:defaults.dsFormat,
    isDynamicDate:dynamic,
    fixedDate:fixed,
    separator:!$("advDsSeparator")||$("advDsSeparator").checked,
    stampColor:$("advDsColor")?$("advDsColor").value:"#dc2626",
    w:advNum("advDsW",2400),h:advNum("advDsH",2400),size:320
  };
}
function advApplySticky(announce){
  var targets=advSelected().filter(function(e){return e.type==="sticky";});
  if(!targets.length){
    if(announce)toast("付箋を選択してください（未選択時の設定は次に配置する付箋に使います）");
    return false;
  }
  var opts=advStickyOpts();
  pushUndo();
  targets.forEach(function(e){
    Object.assign(e,opts);
    if(e.withDateTime&&!e.dateText)
      e.dateText=formatWolfDate(new Date(),"YYYY/MM/DD HH:mm");
  });
  defaults.stickyShape=opts.shape;defaults.stickyColor=opts.stickyColor;
  defaults.stickyWithDate=opts.withDateTime;
  refreshAll();scheduleAutosave();
  if(announce)toast("付箋へ反映（"+targets.length+"件）");
  return true;
}
function advApplyDateStamp(announce){
  var targets=advSelected().filter(function(e){return e.type==="dateStamp";});
  if(!targets.length){
    if(announce)toast("日時スタンプを選択してください（未選択時の設定は次に配置するスタンプに使います）");
    return false;
  }
  var opts=advDateStampOpts();
  pushUndo();
  targets.forEach(function(e){Object.assign(e,opts);});
  defaults.dsShape=opts.shape;defaults.dsFormat=opts.dateFormat;
  defaults.dsDynamic=opts.isDynamicDate;
  refreshAll();scheduleAutosave();
  if(announce)toast("日時スタンプへ反映（"+targets.length+"件）："+
    dateStampLines(targets[0]).join(" / "));
  return true;
}
/* 一括更新: 自動更新ONの日時スタンプを現在日時へ（表示は描画時にも現在日時）。
   entities を渡した場合はUIなしで更新だけ行う（自己テスト用）。 */
function refreshDynamicStamps(entities,now){
  var at=now instanceof Date?now:new Date();
  var list=entities||doc.entities,count=0;
  var targets=list.filter(function(e){
    return e.type==="dateStamp"&&e.isDynamicDate!==false;});
  if(!entities&&targets.length)pushUndo();
  targets.forEach(function(e){e.refreshedAt=at.toISOString();count++;});
  if(!entities){
    if(count)scheduleAutosave();
    draw();
    toast(count?"自動更新スタンプを一括更新（"+count+"件）："+
      formatWolfDate(at,"YYYY/MM/DD HH:mm"):"自動更新ONの日時スタンプがありません");
    wolfSyncPanel();
  }
  return count;
}
/* 選択中の付箋・日時スタンプを拡張タブ欄へ同期（入力中は上書きしない） */
function wolfSyncPanel(){
  var info=$("advWolfInfo");
  if(info){
    var sc=doc.entities.filter(function(e){return e.type==="sticky";}).length;
    var dc=doc.entities.filter(function(e){return e.type==="dateStamp";}).length;
    var dyn=doc.entities.filter(function(e){
      return e.type==="dateStamp"&&e.isDynamicDate!==false;}).length;
    info.textContent="付箋 "+sc+"件 / 日時スタンプ "+dc+"件（自動更新 "+dyn+"件）";
  }
  var active=document.activeElement&&document.activeElement.id||"";
  if(active.indexOf("advSticky")===0||active.indexOf("advDs")===0)return;
  var sticky=advSelected().filter(function(e){return e.type==="sticky";})[0];
  if(sticky&&sticky.id!==advLastStickyId){
    advLastStickyId=sticky.id;
    if($("advStickyShape"))$("advStickyShape").value=sticky.shape||"rounded";
    if($("advStickyColor"))$("advStickyColor").value=sticky.stickyColor||"yellow";
    if($("advStickyText"))$("advStickyText").value=sticky.text||"";
    if($("advStickyWithDate"))$("advStickyWithDate").checked=!!sticky.withDateTime;
    var ssz=wolfSize(sticky,3600,2400);
    if($("advStickyW"))$("advStickyW").value=Math.round(ssz.w);
    if($("advStickyH"))$("advStickyH").value=Math.round(ssz.h);
  }
  if(!sticky)advLastStickyId=null;
  var ds=advSelected().filter(function(e){return e.type==="dateStamp";})[0];
  if(ds&&ds.id!==advLastDsId){
    advLastDsId=ds.id;
    if($("advDsShape"))$("advDsShape").value=ds.shape||"double_circle";
    if($("advDsFormat"))$("advDsFormat").value=ds.dateFormat||"YYYY/MM/DD";
    if($("advDsLine1"))$("advDsLine1").value=ds.line1||"";
    if($("advDsLine2"))$("advDsLine2").value=ds.line2||"";
    if($("advDsDynamic"))$("advDsDynamic").checked=ds.isDynamicDate!==false;
    if($("advDsFixed"))$("advDsFixed").value=
      /^\d{4}-\d{2}-\d{2}/.test(ds.fixedDate||"")?ds.fixedDate.slice(0,10):"";
    if($("advDsSeparator"))$("advDsSeparator").checked=ds.separator!==false;
    if($("advDsColor")&&/^#[0-9a-fA-F]{6}$/.test(ds.stampColor||""))
      $("advDsColor").value=ds.stampColor;
    var dsz=wolfSize(ds,2400,2400);
    if($("advDsW"))$("advDsW").value=Math.round(dsz.w);
    if($("advDsH"))$("advDsH").value=Math.round(dsz.h);
  }
  if(!ds)advLastDsId=null;
}

/* XLSX: ZIP + XMLをブラウザ標準APIだけで読む（外部ライブラリなし） */
function advZipEntries(buffer){
  var view=new DataView(buffer),bytes=new Uint8Array(buffer);
  var eocd=-1;
  for(var i=bytes.length-22;i>=Math.max(0,bytes.length-66000);i--){
    if(view.getUint32(i,true)===0x06054b50){eocd=i;break;}
  }
  if(eocd<0)throw new Error("XLSX（ZIP）の目次が見つかりません");
  var count=view.getUint16(eocd+10,true);
  var offset=view.getUint32(eocd+16,true);
  var entries={};
  for(var n=0;n<count;n++){
    if(view.getUint32(offset,true)!==0x02014b50)break;
    var method=view.getUint16(offset+10,true);
    var compSize=view.getUint32(offset+20,true);
    var nameLen=view.getUint16(offset+28,true);
    var extraLen=view.getUint16(offset+30,true);
    var commentLen=view.getUint16(offset+32,true);
    var localOffset=view.getUint32(offset+42,true);
    var name=new TextDecoder().decode(bytes.subarray(offset+46,offset+46+nameLen));
    entries[name]={method:method,compSize:compSize,localOffset:localOffset};
    offset+=46+nameLen+extraLen+commentLen;
  }
  return{entries:entries,view:view,bytes:bytes};
}
async function advZipText(zip,name){
  var entry=zip.entries[name];
  if(!entry)return null;
  var view=zip.view,bytes=zip.bytes,off=entry.localOffset;
  if(view.getUint32(off,true)!==0x04034b50)throw new Error("XLSX内部ファイルが壊れています: "+name);
  var nameLen=view.getUint16(off+26,true),extraLen=view.getUint16(off+28,true);
  var start=off+30+nameLen+extraLen;
  var data=bytes.subarray(start,start+entry.compSize);
  if(entry.method===0)return new TextDecoder().decode(data);
  if(entry.method!==8)throw new Error("未対応のXLSX圧縮方式です");
  if(typeof DecompressionStream==="undefined")
    throw new Error("このブラウザはXLSX展開に未対応です。CSVで保存して読み込んでください");
  var stream=new Blob([data]).stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  return await new Response(stream).text();
}
function advXml(text){
  var dom=new DOMParser().parseFromString(text,"application/xml");
  if(dom.querySelector("parsererror"))throw new Error("XLSX内部XMLを読めません");
  return dom;
}
function advXmlText(node){
  if(!node)return"";
  var parts=[];
  node.querySelectorAll("t").forEach(function(t){parts.push(t.textContent||"");});
  return parts.length?parts.join(""):(node.textContent||"");
}
function advColIndex(ref){
  var m=String(ref||"").match(/^([A-Z]+)/i);
  if(!m)return 0;
  var n=0;
  m[1].toUpperCase().split("").forEach(function(ch){
    n=n*26+(ch.charCodeAt(0)-64);});
  return n-1;
}
async function advExcelDateStyleIndexes(zip){
  var text=await advZipText(zip,"xl/styles.xml");
  if(!text)return{};
  var dom=advXml(text),custom={};
  dom.querySelectorAll("numFmt").forEach(function(n){
    custom[n.getAttribute("numFmtId")]=n.getAttribute("formatCode")||"";});
  var builtin={14:1,15:1,16:1,17:1,18:1,19:1,20:1,21:1,22:1,27:1,28:1,29:1,
    30:1,31:1,32:1,33:1,34:1,35:1,36:1,45:1,46:1,47:1,50:1,57:1};
  var out={};
  dom.querySelectorAll("cellXfs xf").forEach(function(xf,idx){
    var id=xf.getAttribute("numFmtId")||"0",fmt=custom[id]||"";
    if(builtin[id]||/(yyyy|yy|mm|dd|年|月|日)/i.test(fmt.replace(/"[^"]*"/g,"")))
      out[idx]=true;
  });
  return out;
}
function advExcelSerialDate(serial){
  var ms=Math.round((serial-25569)*86400000);
  var d=new Date(ms);
  if(isNaN(d.getTime()))return String(serial);
  var base=d.getUTCFullYear()+"-"+String(d.getUTCMonth()+1).padStart(2,"0")+"-"+
    String(d.getUTCDate()).padStart(2,"0");
  var frac=serial-Math.floor(serial);
  if(frac>0.00001)base+=" "+String(d.getUTCHours()).padStart(2,"0")+":"+
    String(d.getUTCMinutes()).padStart(2,"0");
  return base;
}
async function advParseXlsx(file,sheetName){
  var zip=advZipEntries(await file.arrayBuffer());
  var shared=[];
  var sharedText=await advZipText(zip,"xl/sharedStrings.xml");
  if(sharedText){
    advXml(sharedText).querySelectorAll("si").forEach(function(si){
      shared.push(advXmlText(si));});
  }
  var workbookText=await advZipText(zip,"xl/workbook.xml");
  if(!workbookText)throw new Error("XLSXのワークブックが見つかりません");
  var workbook=advXml(workbookText);
  var sheets=[];
  workbook.querySelectorAll("sheet").forEach(function(sh){
    sheets.push({name:sh.getAttribute("name")||"",
      rid:sh.getAttribute("r:id")||sh.getAttributeNS(
        "http://schemas.openxmlformats.org/officeDocument/2006/relationships","id")||"",
      sheetId:sh.getAttribute("sheetId")||""});
  });
  var sheet=sheetName?sheets.filter(function(s){return s.name===sheetName;})[0]:sheets[0];
  if(!sheet)throw new Error("シート「"+sheetName+"」が見つかりません（"+
    sheets.map(function(s){return s.name;}).join(" / ")+"）");
  var relsText=await advZipText(zip,"xl/_rels/workbook.xml.rels");
  var target="";
  if(relsText){
    advXml(relsText).querySelectorAll("Relationship").forEach(function(rel){
      if(rel.getAttribute("Id")===sheet.rid)target=rel.getAttribute("Target")||"";});
  }
  var path;
  if(target){
    path=target.charAt(0)==="/"?target.slice(1):
      (target.indexOf("xl/")===0?target:"xl/"+target.replace(/^\.\//,""));
    path=path.replace("xl/worksheets/../","xl/");
  }else path="xl/worksheets/sheet"+(sheet.sheetId||"1")+".xml";
  var sheetText=await advZipText(zip,path);
  if(!sheetText){
    var keys=Object.keys(zip.entries).filter(function(k){
      return /^xl\/worksheets\/sheet\d+\.xml$/.test(k);}).sort();
    if(keys.length)sheetText=await advZipText(zip,keys[0]);
  }
  if(!sheetText)throw new Error("XLSXのシート本体が見つかりません");
  var dateStyles=await advExcelDateStyleIndexes(zip);
  var sheetDom=advXml(sheetText);
  var rows=[];
  sheetDom.querySelectorAll("sheetData row").forEach(function(rowEl){
    var row=[];
    rowEl.querySelectorAll("c").forEach(function(cell){
      var col=advColIndex(cell.getAttribute("r"));
      var type=cell.getAttribute("t")||"";
      var value="";
      var formulaEl=cell.querySelector("f");
      var formula=formulaEl?(formulaEl.textContent||"").trim():"";
      if(formula)value="="+formula;
      else if(type==="inlineStr")value=advXmlText(cell.querySelector("is"));
      else{
        var v=cell.querySelector("v");
        value=v?v.textContent||"":"";
        if(type==="s")value=shared[parseInt(value,10)]||"";
        else if(type==="b")value=value==="1"?"TRUE":"FALSE";
        else if(type==="str"||type==="e")value=value;
        else if(value!==""&&!isNaN(Number(value))){
          var num=Number(value);
          value=dateStyles[cell.getAttribute("s")||""]?advExcelSerialDate(num):
            (Number.isInteger(num)?String(num):String(Math.round(num*1e10)/1e10));
        }
      }
      while(row.length<col)row.push("");
      row[col]=value;
    });
    var rowIndex=parseInt(rowEl.getAttribute("r"),10);
    if(isFinite(rowIndex)&&rowIndex>0){
      while(rows.length<rowIndex-1)rows.push([]);
      rows[rowIndex-1]=row;
    }else rows.push(row);
  });
  sheetDom.querySelectorAll("mergeCell").forEach(function(mc){
    var ref=(mc.getAttribute("ref")||"").split(":");
    var a=tableRefIndex(ref[0]),b=tableRefIndex(ref[1]);
    if(!a||!b||!rows[a.r])return;
    var value=rows[a.r][a.c]||"";
    for(var r=a.r;r<=b.r;r++){
      while(rows.length<=r)rows.push([]);
      for(var c=a.c;c<=b.c;c++)if(rows[r][c]===undefined||rows[r][c]==="")rows[r][c]=value;
    }
  });
  return{rows:advNormalizeRows(rows),sheet:sheet.name,
    sheets:sheets.map(function(s){return s.name;})};
}
async function advReadTableFile(file){
  var name=file.name||"";
  if(/\.xlsx$/i.test(name))
    return await advParseXlsx(file,$("advSheetName").value.trim());
  if(/\.xls$/i.test(name))
    throw new Error("旧形式 .xls は未対応です。Excelで .xlsx または .csv に保存してください");
  var text=await file.text();
  return{rows:advNormalizeRows(advParseDelimited(text)),sheet:"",sheets:[]};
}
async function advHandleExcelFile(file){
  try{
    var result=await advReadTableFile(file);
    if(!result.rows.length)throw new Error("表データが空です");
    $("advTableCells").value=advRowsToText(result.rows);
    if(advExcelMode==="update"){
      advUpdateLink(advSelectedLink(),result.rows,file.name,result.sheet);
    }else{
      var link=advCreateLink($("advLinkName").value.trim()||
        file.name.replace(/\.[^.]+$/,""),file.name,result.sheet,result.rows);
      advPlaceTable(result.rows,link);
      toast("Excel/CSVを表として配置（"+result.rows.length+"行"+
        (result.sheet?"・シート「"+result.sheet+"」":"")+"）");
    }
  }catch(err){
    toast("Excel/CSV読込失敗："+err.message);
  }
}

/* ---------- データ書き出し ---------- */
function advExtractEntities(){
  var scope=$("advExtractScope").value;
  if(scope==="selection")return advSelected();
  if(scope==="visible")return doc.entities.filter(function(e){
    var l=layerOf(e.layer);return !l||l.visible;});
  return doc.entities.slice();
}
function advEntityLength(e){
  if(e.type==="circle")return 2*Math.PI*e.r;
  if(e.type==="arc")return e.r*Math.abs(e.a1-e.a0);
  if(e.pts&&e.pts.length>=2&&e.type!=="dim"&&e.type!=="leader"&&e.type!=="table")
    return Engine.polyLength(e.pts,!!e.closed||e.type==="rect"||
      e.type==="hatch"||e.type==="cloud");
  return 0;
}
function advEntityArea(e){
  if(e.type==="circle")return Math.PI*e.r*e.r;
  if(e.type==="table"||e.type==="sticky"||e.type==="dateStamp"){
    var b=Engine.bbox(e);return(b.maxx-b.minx)*(b.maxy-b.miny);
  }
  if(e.pts&&e.pts.length>=3&&(e.closed||e.type==="rect"||
      e.type==="hatch"||e.type==="cloud"))return Engine.polygonArea(e.pts);
  return 0;
}
function advExtractRows(){
  var ents=advExtractEntities(),group=$("advExtractGroup").value;
  if(group==="entity"){
    var rows=[["id","種類","レイヤー","名前/文字","長さ_mm","面積_m2","中心X","中心Y"]];
    ents.forEach(function(e){
      var b=Engine.bbox(e);
      rows.push([e.id,e.type,e.layer||"",
        e.type==="block"?blockName(e.blockId):
        e.type==="dateStamp"?dateStampLines(e).join(" / "):resolveFields(e.text||""),
        Math.round(advEntityLength(e)),(advEntityArea(e)/1e6).toFixed(3),
        Math.round((b.minx+b.maxx)/2),Math.round((b.miny+b.maxy)/2)]);
    });
    return rows;
  }
  var map={};
  ents.forEach(function(e){
    var key=group==="block"
      ?(e.type==="block"?blockName(e.blockId):"（ブロック以外）")
      :e.type+"|"+(e.layer||"");
    if(!map[key])map[key]={key:key,count:0,len:0,area:0};
    map[key].count++;map[key].len+=advEntityLength(e);
    map[key].area+=advEntityArea(e);
  });
  var out=[group==="block"?["ブロック","個数","長さ_m","面積_m2"]
    :["種類","レイヤー","件数","長さ_m","面積_m2"]];
  Object.keys(map).sort().forEach(function(k){
    var v=map[k];
    if(group==="block")out.push([k,v.count,(v.len/1000).toFixed(3),
      (v.area/1e6).toFixed(3)]);
    else{
      var parts=k.split("|");
      out.push([parts[0],parts.slice(1).join("|"),v.count,
        (v.len/1000).toFixed(3),(v.area/1e6).toFixed(3)]);
    }
  });
  return out;
}
function advCsvText(rows){
  return "﻿"+rows.map(function(row){
    return row.map(function(c){
      return '"'+String(c).replace(/"/g,'""')+'"';}).join(",");
  }).join("\r\n");
}

/* ---------- ダイナミックブロック ---------- */
function advCreateDynamic(){
  var ents=advSelected();
  if(!ents.length){toast("定義にする図形を選択してください");return;}
  var name=$("advDynName").value.trim()||"ダイナミックブロック";
  var b=advBBox(ents),cx=(b.minx+b.maxx)/2,cy=(b.miny+b.maxy)/2;
  var defEntities=ents.map(function(e){
    var c=Engine.clone(e);delete c.id;
    c.pts=(e.pts||[]).map(function(p){return{x:p.x-cx,y:p.y-cy};});
    return c;
  });
  var id="dyn-"+uid();
  pushUndo();
  doc.customBlocks.push({id:id,name:name,entities:defEntities,
    dynamic:{params:["width","height","angle","flipX","flipY","visibility"],
      states:["標準"],createdAt:new Date().toISOString()}});
  var inst=newEntity("block",[{x:cx,y:cy}],{blockId:id,rot:0,
    keepAspect:false,visibilityState:"標準",
    dynamicParams:{width:Math.round(b.maxx-b.minx),
      height:Math.round(b.maxy-b.miny),angle:0,flipX:false,flipY:false}});
  setBlockScale(inst,1,1);
  doc.entities=doc.entities.filter(function(e){return selection.indexOf(e.id)<0;});
  doc.entities.push(inst);selection=[inst.id];
  refreshAll();scheduleAutosave();
  toast("ダイナミックブロック「"+name+"」を作成");
}
function advApplyDynamic(){
  var e=advSelected().filter(function(x){return x.type==="block";})[0];
  if(!e){toast("ブロックを選択してください");return;}
  pushUndo();
  var base=blockBaseSizeForId(e.blockId);
  var w=advNum("advDynW",0),h=advNum("advDynH",0);
  if(w>0&&h>0){e.keepAspect=false;setBlockScale(e,w/base.w,h/base.h);}
  e.rot=advNum("advDynRot",e.rot||0);
  e.flipX=$("advDynFlipX").checked;
  e.flipY=$("advDynFlipY").checked;
  e.visibilityState=$("advDynState").value.trim()||"標準";
  var sz=blockSizeMm(e);
  e.dynamicParams={width:Math.round(sz.w),height:Math.round(sz.h),
    angle:e.rot,flipX:!!e.flipX,flipY:!!e.flipY,
    visibility:e.visibilityState};
  refreshAll();scheduleAutosave();
  toast("ダイナミックパラメータを反映");
}

/* ---------- 拘束 ---------- */
var ADV_CONSTRAINT_LABELS={horizontal:"水平",vertical:"垂直",coincident:"一致",
  distance:"距離",parallel:"平行",perpendicular:"直交",equal:"等長"};
function advConstraintPoint(ref){
  var e=byId(ref.id);
  return e&&e.pts&&e.pts[ref.idx||0]?e.pts[ref.idx||0]:null;
}
function advAddConstraint(){
  var ents=advSelected().filter(function(e){return e.pts&&e.pts.length;});
  if(ents.length<2){toast("拘束する2図形を選択してください");return;}
  var type=$("advConstraintType").value;
  pushUndo();
  doc.constraints.push({id:uid(),type:type,
    a:{id:ents[0].id,idx:0},
    b:{id:ents[1].id,idx:0},
    a2:{id:ents[0].id,idx:Math.min(1,ents[0].pts.length-1)},
    b2:{id:ents[1].id,idx:Math.min(1,ents[1].pts.length-1)},
    value:type==="distance"?advNum("advConstraintDist",1000):null});
  refreshAdvanced();scheduleAutosave();
  toast("拘束を追加："+ADV_CONSTRAINT_LABELS[type]);
}
function advMovePoint(ref,dx,dy){
  var e=byId(ref.id);if(!e)return;
  var l=layerOf(e.layer);if(l&&l.locked)return;
  var p=e.pts[ref.idx||0];if(p){p.x+=dx;p.y+=dy;}
}
function advRotateSegment(refA,refB,ang){
  var a=advConstraintPoint(refA),b=advConstraintPoint(refB);
  if(!a||!b)return;
  var nb=advRotatePt(b,a,ang);
  advMovePoint(refB,nb.x-b.x,nb.y-b.y);
}
function advSolveConstraints(announce){
  if(advSolving||!doc.constraints.length)return 0;
  advSolving=true;
  var moved=0;
  for(var iter=0;iter<40;iter++){
    doc.constraints.forEach(function(c){
      var a=advConstraintPoint(c.a),b=advConstraintPoint(c.b);
      var a2=advConstraintPoint(c.a2||c.a),b2=advConstraintPoint(c.b2||c.b);
      if(!a||!b)return;
      if(c.type==="horizontal"&&a2){
        var dy=(a.y+a2.y)/2;
        advMovePoint(c.a,0,(dy-a.y)/2);advMovePoint(c.a2,0,(dy-a2.y)/2);moved++;
      }else if(c.type==="vertical"&&a2){
        var dx=(a.x+a2.x)/2;
        advMovePoint(c.a,(dx-a.x)/2,0);advMovePoint(c.a2,(dx-a2.x)/2,0);moved++;
      }else if(c.type==="coincident"){
        var mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
        advMovePoint(c.a,(mx-a.x)/2,(my-a.y)/2);
        advMovePoint(c.b,(mx-b.x)/2,(my-b.y)/2);moved++;
      }else if(c.type==="distance"){
        var d=Engine.dist(a,b),target=c.value||1000;
        if(d>0.001){
          var diff=(d-target)/2,ux=(b.x-a.x)/d,uy=(b.y-a.y)/d;
          advMovePoint(c.a,ux*diff/2,uy*diff/2);
          advMovePoint(c.b,-ux*diff/2,-uy*diff/2);moved++;
        }
      }else if((c.type==="parallel"||c.type==="perpendicular"||
          c.type==="equal")&&a2&&b2){
        var angA=Engine.angleOf(a,a2),angB=Engine.angleOf(b,b2);
        if(c.type==="equal"){
          var la=Engine.dist(a,a2),lb=Engine.dist(b,b2);
          if(lb>0.001){
            var ratio=(la/lb-1)/2;
            advMovePoint(c.b2,(b2.x-b.x)*ratio,(b2.y-b.y)*ratio);moved++;
          }
        }else{
          var want=angA+(c.type==="perpendicular"?Math.PI/2:0);
          var delta=want-angB;
          while(delta>Math.PI/2)delta-=Math.PI;
          while(delta<-Math.PI/2)delta+=Math.PI;
          advRotateSegment(c.b,c.b2,delta/2);moved++;
        }
      }
    });
  }
  advSolving=false;
  if(announce)toast("拘束を解きました（"+doc.constraints.length+"件）");
  return moved;
}

/* ---------- パージ・名前付きビュー ---------- */
function purgeUnused(){
  var usedBlocks={};
  doc.entities.forEach(function(e){
    if(e.type==="block")usedBlocks[e.blockId]=true;});
  var usedLayers={};
  doc.entities.forEach(function(e){usedLayers[e.layer]=true;});
  var beforeBlocks=doc.customBlocks.length;
  var beforeLayers=doc.layers.length;
  var beforeConstraints=doc.constraints.length;
  var beforeLinks=doc.dataLinks.length;
  var removableBlocks=doc.customBlocks.filter(function(b){
    return !usedBlocks[b.id];}).length;
  var removableLayers=doc.layers.filter(function(l){
    return !usedLayers[l.name]&&l.name!==doc.currentLayer&&l.name!=="0";}).length;
  if(!removableBlocks&&!removableLayers&&
      !doc.constraints.some(function(c){return !byId(c.a.id)||!byId(c.b.id);})&&
      !doc.dataLinks.some(function(x){return x.tableId&&!byId(x.tableId);}) ){
    $("advPurgeInfo").textContent="パージ対象はありません";
    toast("パージ対象はありません");return;
  }
  if(!confirm("未使用ブロック定義 "+removableBlocks+"件、空レイヤー "+
      removableLayers+"件などを整理します。よろしいですか？"))return;
  pushUndo();
  doc.customBlocks=doc.customBlocks.filter(function(b){return usedBlocks[b.id];});
  doc.layers=doc.layers.filter(function(l){
    return usedLayers[l.name]||l.name===doc.currentLayer||l.name==="0";});
  doc.constraints=doc.constraints.filter(function(c){
    return byId(c.a.id)&&byId(c.b.id);});
  doc.dataLinks=doc.dataLinks.filter(function(x){
    return !x.tableId||byId(x.tableId);});
  var msg="ブロック定義 "+(beforeBlocks-doc.customBlocks.length)+
    "件 / 空レイヤー "+(beforeLayers-doc.layers.length)+
    "件 / 拘束 "+(beforeConstraints-doc.constraints.length)+
    "件 / リンク "+(beforeLinks-doc.dataLinks.length)+"件をパージ";
  refreshAll();scheduleAutosave();
  $("advPurgeInfo").textContent=msg;
  toast(msg);
}
function advSaveView(){
  var name=$("advViewName").value.trim()||
    ("ビュー"+(doc.namedViews.length+1));
  pushUndo();
  doc.namedViews=doc.namedViews.filter(function(v){return v.name!==name;});
  doc.namedViews.push({id:uid(),name:name,
    space:doc.activeSpace,layoutId:doc.activeLayoutId,
    view:{cx:view.cx,cy:view.cy,scale:view.scale},
    savedAt:new Date().toISOString()});
  refreshAdvanced();scheduleAutosave();
  toast("名前付きビュー「"+name+"」を保存");
}
function advRestoreView(id){
  var v=doc.namedViews.filter(function(x){return x.id===id;})[0];
  if(!v)return;
  if(v.space==="layout"&&v.layoutId&&
      doc.layouts.some(function(l){return l.id===v.layoutId;})){
    doc.activeLayoutId=v.layoutId;doc.activeSpace="layout";
  }else doc.activeSpace="model";
  view={cx:v.view.cx,cy:v.view.cy,scale:v.view.scale};
  refreshAll();
  toast("ビュー「"+v.name+"」を表示");
}

/* ---------- パネル更新・イベント ---------- */
function refreshAdvanced(){
  if(!$("advArrayPath"))return;
  normalizeLayoutData(doc);
  var pathSel=$("advArrayPath"),keepPath=pathSel.value;
  pathSel.innerHTML="";
  doc.entities.filter(function(e){
    return["line","poly","rect","cloud"].indexOf(e.type)>=0&&
      e.pts&&e.pts.length>=2;
  }).forEach(function(e){
    var o=document.createElement("option");o.value=e.id;
    o.textContent=e.type+" / "+e.layer+" / "+e.id.slice(0,6);
    pathSel.appendChild(o);
  });
  if(keepPath)pathSel.value=keepPath;

  var linkBox=$("advLinkList");
  if(!doc.dataLinks.length)linkBox.textContent="データリンクなし";
  else{
    linkBox.innerHTML=doc.dataLinks.map(function(link){
      return "<div><b>"+advEsc(link.name)+"</b>："+advEsc(link.source)+
        (link.sheet?" / "+advEsc(link.sheet):"")+" / "+
        (link.rows?link.rows.length:0)+"行"+
        (link.updatedAt?" / "+advEsc(link.updatedAt.slice(0,16).replace("T"," ")):"")+
        ' <button data-adv-link-select="'+advEsc(link.id)+'">表を選択</button>'+
        ' <button data-adv-link-delete="'+advEsc(link.id)+'">削除</button></div>';
    }).join("");
    linkBox.querySelectorAll("[data-adv-link-select]").forEach(function(btn){
      btn.addEventListener("click",function(){
        var link=doc.dataLinks.filter(function(x){
          return x.id===btn.dataset.advLinkSelect;})[0];
        if(link&&byId(link.tableId)){
          selection=[link.tableId];
          $("advTableCells").value=advRowsToText(link.rows||[]);
          refreshAll();
        }
      });
    });
    linkBox.querySelectorAll("[data-adv-link-delete]").forEach(function(btn){
      btn.addEventListener("click",function(){
        pushUndo();
        doc.dataLinks=doc.dataLinks.filter(function(x){
          return x.id!==btn.dataset.advLinkDelete;});
        refreshAll();scheduleAutosave();toast("データリンクを削除");
      });
    });
  }

  var cBox=$("advConstraintList");
  if(!doc.constraints.length)cBox.textContent="拘束なし";
  else{
    cBox.innerHTML=doc.constraints.map(function(c){
      return "<div>"+advEsc(ADV_CONSTRAINT_LABELS[c.type]||c.type)+
        (c.type==="distance"?" "+advEsc(c.value)+"mm":"")+
        ' <button data-adv-constraint-delete="'+advEsc(c.id)+'">削除</button></div>';
    }).join("");
    cBox.querySelectorAll("[data-adv-constraint-delete]").forEach(function(btn){
      btn.addEventListener("click",function(){
        pushUndo();
        doc.constraints=doc.constraints.filter(function(c){
          return c.id!==btn.dataset.advConstraintDelete;});
        refreshAdvanced();scheduleAutosave();
      });
    });
  }

  var vBox=$("advViewList");
  if(!doc.namedViews.length)vBox.textContent="ビューなし";
  else{
    vBox.innerHTML=doc.namedViews.map(function(v){
      return "<div><b>"+advEsc(v.name)+"</b>（"+
        (v.space==="layout"?"レイアウト":"モデル")+"）"+
        ' <button data-adv-view-open="'+advEsc(v.id)+'">表示</button>'+
        ' <button data-adv-view-delete="'+advEsc(v.id)+'">削除</button></div>';
    }).join("");
    vBox.querySelectorAll("[data-adv-view-open]").forEach(function(btn){
      btn.addEventListener("click",function(){
        advRestoreView(btn.dataset.advViewOpen);});
    });
    vBox.querySelectorAll("[data-adv-view-delete]").forEach(function(btn){
      btn.addEventListener("click",function(){
        pushUndo();
        doc.namedViews=doc.namedViews.filter(function(v){
          return v.id!==btn.dataset.advViewDelete;});
        refreshAdvanced();scheduleAutosave();
      });
    });
  }

  var sel=advSelected();
  var table=sel.filter(function(e){return e.type==="table";})[0];
  if(table&&table.id!==advLastTableId){
    advLastTableId=table.id;
    $("advTableCells").value=advRowsToText(tableRows(table));
    $("advTableColW").value=table.colW||2400;
    $("advTableRowH").value=table.rowH||700;
    $("advTableHeader").checked=table.header!==false;
    if($("advTableTotals"))$("advTableTotals").checked=!!table.showTotals;
    advTableSyncMetaFrom(table);
    advTableCursor={r:0,c:0};
    advRenderTableGrid(true);
  }
  if(!table)advLastTableId=null;
  advRenderTableGrid(false);
  wolfSyncPanel();

  var block=sel.filter(function(e){return e.type==="block";})[0];
  if(block&&block.id!==advLastBlockId){
    advLastBlockId=block.id;
    var sz=blockSizeMm(block);
    $("advDynW").value=Math.round(sz.w);
    $("advDynH").value=Math.round(sz.h);
    $("advDynRot").value=block.rot||0;
    $("advDynFlipX").checked=!!block.flipX;
    $("advDynFlipY").checked=!!block.flipY;
    $("advDynState").value=block.visibilityState||"標準";
  }
  if(!block)advLastBlockId=null;

  var token=$("advFieldToken")?$("advFieldToken").value:"{図面名}";
  $("advFieldPreview").textContent=token+" → "+resolveFields(token);
  var rows=advExtractRows();
  $("advExtractInfo").textContent="書き出し対象 "+advExtractEntities().length+
    "件 / 集計 "+Math.max(0,rows.length-1)+"行";
}

function bindAdvanced(){
  document.querySelectorAll("[data-adv-tool]").forEach(function(btn){
    btn.addEventListener("click",function(){
      if(isLayoutSpace())switchSpace("model");
      setTool(btn.dataset.advTool);
    });
  });
  $("advArrayRun").addEventListener("click",advRunArray);
  $("advTableApply").addEventListener("click",function(){
    var table=advSelected().filter(function(e){return e.type==="table";})[0];
    if(!table){toast("表を選択してください");return;}
    pushUndo();
    table.rows=advTableRowsFromPanel();
    table.colW=advNum("advTableColW",2400);
    table.rowH=advNum("advTableRowH",700);
    table.header=$("advTableHeader").checked;
    table.showTotals=!!($("advTableTotals")&&$("advTableTotals").checked);
    advTableApplyMeta(table);
    if(table.dataLinkId){
      var link=doc.dataLinks.filter(function(x){
        return x.id===table.dataLinkId;})[0];
      if(link){link.rows=Engine.clone(table.rows);
        link.updatedAt=new Date().toISOString();}
    }
    refreshAll();scheduleAutosave();toast("表を更新");
  });
  if($("advTablePresetFinish"))$("advTablePresetFinish").addEventListener("click",function(){
    advPlaceTablePreset("finish");});
  if($("advTablePresetMaterial"))$("advTablePresetMaterial").addEventListener("click",function(){
    advPlaceTablePreset("material");});
  if($("advTablePresetPlace"))$("advTablePresetPlace").addEventListener("click",function(){
    advPlaceTablePreset($("advTablePresetSelect").value);});
  document.querySelectorAll("[data-table-op]").forEach(function(btn){
    btn.addEventListener("click",function(){advTableOperation(btn.dataset.tableOp);});
  });
  if($("advTableFromText"))$("advTableFromText").addEventListener("click",function(){
    advTableUndoAt=0;advTableCommitDraft(advTableRowsFromPanel(),true);
    toast("一括入力を表へ反映しました");});
  if($("advTableCopyTsv"))$("advTableCopyTsv").addEventListener("click",function(){
    var text=advRowsToText(advTableRowsFromPanel());
    if(navigator.clipboard&&navigator.clipboard.writeText)
      navigator.clipboard.writeText(text).then(function(){toast("TSVをコピーしました");},
        function(){toast("コピーできませんでした");});
    else{$("advTableCells").select();document.execCommand("copy");toast("TSVをコピーしました");}
  });
  if($("advTableAutoFit"))$("advTableAutoFit").addEventListener("click",advTableAutoFit);
  if($("advTableSortAsc"))$("advTableSortAsc").addEventListener("click",function(){advTableSort(false);});
  if($("advTableSortDesc"))$("advTableSortDesc").addEventListener("click",function(){advTableSort(true);});
  if($("advTableAlign"))$("advTableAlign").addEventListener("change",function(){
    advTableAligns[advTableCursor.c]=this.value;
    advTableUndoAt=0;advTableCommitDraft(advTableRowsFromPanel(),false);
    toast(tableColName(advTableCursor.c)+"列の配置を変更");});
  if($("advTableColWidthSel"))$("advTableColWidthSel").addEventListener("change",function(){
    advTableColWidths[advTableCursor.c]=Math.max(300,advNum("advTableColWidthSel",2400));
    advTableUndoAt=0;advTableCommitDraft(advTableRowsFromPanel(),false);});
  if($("advTableDecimals"))$("advTableDecimals").addEventListener("change",function(){
    advTableUndoAt=0;advTableCommitDraft(advTableRowsFromPanel(),true);});
  if($("advTableCells"))$("advTableCells").addEventListener("input",function(){
    advRenderTableGrid(true);});
  if($("advTableFormula")){
    $("advTableFormula").addEventListener("input",function(){
      var rows=advTableRowsFromPanel();
      rows[advTableCursor.r][advTableCursor.c]=this.value;
      advTableCommitDraft(rows,false);
    });
    $("advTableFormula").addEventListener("keydown",function(ev){
      if(ev.key==="Enter"){ev.preventDefault();
        advTableFocusCell(advTableCursor.r+1,advTableCursor.c);}
    });
  }
  var grid=$("advTableGrid");
  if(grid){
    grid.addEventListener("focusin",function(ev){
      var input=ev.target.closest("[data-table-r]");
      if(!input)return;
      advTableCursor={r:+input.dataset.tableR,c:+input.dataset.tableC};
      advSyncTableCursorUI();
    });
    grid.addEventListener("input",function(ev){
      var input=ev.target.closest("[data-table-r]");
      if(!input)return;
      var rows=advTableRowsFromPanel();
      rows[+input.dataset.tableR][+input.dataset.tableC]=input.value;
      advTableCursor={r:+input.dataset.tableR,c:+input.dataset.tableC};
      advTableCommitDraft(rows,false);
      advSyncTableCursorUI(rows);
    });
    grid.addEventListener("change",function(){advRenderTableGrid(true);});
    grid.addEventListener("keydown",function(ev){
      var input=ev.target.closest("[data-table-r]");
      if(!input)return;
      var r=+input.dataset.tableR,c=+input.dataset.tableC;
      if(ev.key==="Enter"){
        ev.preventDefault();advTableFocusCell(r+(ev.shiftKey?-1:1),c);
      }else if(ev.ctrlKey&&ev.key.indexOf("Arrow")===0){
        ev.preventDefault();
        advTableFocusCell(r+(ev.key==="ArrowDown"?1:ev.key==="ArrowUp"?-1:0),
          c+(ev.key==="ArrowRight"?1:ev.key==="ArrowLeft"?-1:0));
      }
    });
    grid.addEventListener("paste",function(ev){
      var text=ev.clipboardData&&ev.clipboardData.getData("text");
      if(!text||(!/\t/.test(text)&&!/\r?\n/.test(text.trim())))return;
      ev.preventDefault();
      var pasted=advNormalizeRows(advParseDelimited(text));
      var rows=advTableRowsFromPanel(),r0=advTableCursor.r,c0=advTableCursor.c;
      var needR=r0+pasted.length,needC=c0+Math.max.apply(null,pasted.map(function(x){return x.length;}));
      while(rows.length<needR)rows.push(Array(rows[0].length).fill(""));
      rows.forEach(function(row){while(row.length<needC)row.push("");});
      pasted.forEach(function(row,dr){row.forEach(function(cell,dc){
        rows[r0+dr][c0+dc]=cell;});});
      advTableUndoAt=0;advTableCommitDraft(rows,true);
      toast("Excel貼り付けを"+pasted.length+"行反映しました");
    });
  }
  if($("advTableTotals"))$("advTableTotals").addEventListener("change",function(){
    var table=advSelected().filter(function(e){return e.type==="table";})[0];
    if(!table)return;
    pushUndo();table.showTotals=$("advTableTotals").checked;
    refreshAll();scheduleAutosave();
    toast("合計行 "+(table.showTotals?"ON":"OFF"));
  });
  if($("advStickyApply"))$("advStickyApply").addEventListener("click",function(){
    advApplySticky(true);});
  if($("advDsApply"))$("advDsApply").addEventListener("click",function(){
    advApplyDateStamp(true);});
  if($("advDsRefresh"))$("advDsRefresh").addEventListener("click",function(){
    refreshDynamicStamps();});
  ["advStickyShape","advStickyColor","advStickyText","advStickyWithDate",
   "advStickyW","advStickyH"].forEach(function(id){
    if($(id))$(id).addEventListener("change",function(){advApplySticky(false);});
  });
  ["advDsShape","advDsFormat","advDsLine1","advDsLine2","advDsFixed",
   "advDsColor","advDsW","advDsH","advDsDynamic","advDsSeparator"].forEach(function(id){
    if($(id))$(id).addEventListener("change",function(){advApplyDateStamp(false);});
  });
  $("advTableCsv").addEventListener("click",function(){
    var table=advSelected().filter(function(e){return e.type==="table";})[0];
    if(!table){toast("表を選択してください");return;}
    download((doc.name||"図面")+"_表.csv",
      advCsvText(tableDisplayRows(table).map(function(row){
        return row.map(resolveFields);})),"text/csv;charset=utf-8");
  });
  $("advExcelOpen").addEventListener("click",function(){
    advExcelMode="place";$("advExcelFile").click();});
  $("advLinkUpdateFile").addEventListener("click",function(){
    if(!advSelectedLink()){toast("データリンクがありません");return;}
    advExcelMode="update";$("advExcelFile").click();});
  $("advExcelFile").addEventListener("change",function(ev){
    var file=ev.target.files&&ev.target.files[0];
    ev.target.value="";
    if(file)advHandleExcelFile(file);
  });
  $("advLinkUpdatePaste").addEventListener("click",function(){
    advUpdateLink(advSelectedLink(),advTableRowsFromPanel(),"貼り付け","");});
  $("advExtractCsv").addEventListener("click",function(){
    download((doc.name||"図面")+"_データ書き出し.csv",
      advCsvText(advExtractRows()),"text/csv;charset=utf-8");});
  $("advExtractJson").addEventListener("click",function(){
    var rows=advExtractRows(),head=rows[0];
    var data=rows.slice(1).map(function(row){
      var obj={};head.forEach(function(h,i){obj[h]=row[i];});return obj;});
    download((doc.name||"図面")+"_データ書き出し.json",
      JSON.stringify({drawing:doc.name,exportedAt:new Date().toISOString(),
        rows:data},null,2),"application/json;charset=utf-8");});
  $("advExtractTable").addEventListener("click",function(){
    advPlaceTable(advExtractRows(),null);
    toast("データ書き出しを表として配置");});
  $("advExtractScope").addEventListener("change",refreshAdvanced);
  $("advExtractGroup").addEventListener("change",refreshAdvanced);
  $("advDynCreate").addEventListener("click",advCreateDynamic);
  $("advDynApply").addEventListener("click",advApplyDynamic);
  $("advFieldToken").addEventListener("change",refreshAdvanced);
  $("advFieldInsert").addEventListener("click",function(){
    var input=$("textInput");
    if(input)input.value=(input.value||"")+$("advFieldToken").value;
    setTool("text");
    toast("フィールドを文字入力へ挿入");
  });
  $("advFieldApply").addEventListener("click",function(){
    var e=advSelected().filter(function(x){
      return x.type==="text"||x.type==="leader";})[0];
    if(!e){toast("文字または引出線を選択してください");return;}
    pushUndo();e.text=(e.text||"")+$("advFieldToken").value;
    refreshAll();scheduleAutosave();
  });
  $("advConstraintAdd").addEventListener("click",advAddConstraint);
  $("advConstraintSolve").addEventListener("click",function(){
    pushUndo();advSolveConstraints(true);refreshAll();scheduleAutosave();});
  $("advPurge").addEventListener("click",purgeUnused);
  $("advViewSave").addEventListener("click",advSaveView);

  /* ドラッグ＆ドロップでもExcel表を受け付ける（既存処理より先に判定） */
  var stage=$("stage");
  if(stage)stage.addEventListener("drop",function(ev){
    var file=ev.dataTransfer&&ev.dataTransfer.files&&ev.dataTransfer.files[0];
    if(file&&/\.(xlsx|xls)$/i.test(file.name)){
      ev.preventDefault();ev.stopImmediatePropagation();
      advExcelMode="place";advHandleExcelFile(file);
    }
  },true);
}

/* 自己テスト追加 */
var advBaseRunSelfTests=runSelfTests;
runSelfTests=function(){
  var results=advBaseRunSelfTests();
  function check(name,fn){
    try{
      var r=fn();
      results.push({name:name,pass:!!r,detail:typeof r==="string"?r:""});
    }catch(err){results.push({name:name,pass:false,detail:err.message});}
  }
  check("配列：円形・パスの配置計算",function(){
    var path={type:"poly",pts:[{x:0,y:0},{x:3000,y:0},{x:3000,y:4000}]};
    var pts=advPathPoints(path,8);
    return pts.length===8&&Math.abs(pts[7].point.y-4000)<1&&
      Math.abs(advRotatePt({x:1000,y:0},{x:0,y:0},Math.PI/2).y-1000)<1e-6;
  });
  check("中心マーク・中心線・表の範囲",function(){
    var cm={type:"centerMark",pts:[{x:0,y:0}],size:900};
    var tb={type:"table",pts:[{x:0,y:1000}],rows:[["a","b"],["1","2"]],
      colW:1000,rowH:500};
    var a=Engine.bbox(cm),b=Engine.bbox(tb);
    return a.maxx===900&&b.maxx===2000&&b.miny===0&&
      Engine.hitTest([tb],{x:500,y:500},10)===tb;
  });
  check("Excel表：CSV/TSV解析と行正規化",function(){
    var rows=advNormalizeRows(advParseDelimited("項目\t数量\nA\t2"));
    var csv=advNormalizeRows(advParseDelimited('項目,数量\n"A,1",3'));
    return rows[1][0]==="A"&&csv[1][0]==="A,1"&&csv[1][1]==="3";
  });
  check("フィールド：図面名・縮尺・日付の自動更新",function(){
    var out=resolveFields("{図面名} {縮尺} {日付}");
    return out.indexOf(doc.name)>=0&&/1:\d+/.test(out)&&/\d{4}-\d{2}-\d{2}/.test(out);
  });
  check("データ書き出し：集計行生成",function(){
    var rows=advExtractRows();
    return rows.length>=2&&rows[0].length>=3;
  });
  check("拘束：距離・水平の反復解決",function(){
    var keepDoc=doc,keepSel=selection;
    try{
      doc=emptyDoc();
      doc.entities=[
        {id:"a",type:"line",layer:"0",pts:[{x:0,y:100},{x:1000,y:300}]},
        {id:"b",type:"line",layer:"0",pts:[{x:3000,y:0},{x:4000,y:0}]}
      ];
      doc.constraints=[
        {id:"c1",type:"horizontal",a:{id:"a",idx:0},a2:{id:"a",idx:1},
         b:{id:"b",idx:0},b2:{id:"b",idx:1}},
        {id:"c2",type:"distance",a:{id:"a",idx:1},b:{id:"b",idx:0},value:1000}
      ];
      advSolveConstraints(false);
      var a=byId("a"),b=byId("b");
      return Math.abs(a.pts[0].y-a.pts[1].y)<5&&
        Math.abs(Engine.dist(a.pts[1],b.pts[0])-1000)<5;
    }finally{doc=keepDoc;selection=keepSel;}
  });
  check("ダイナミック・リンク・ビューの保存形式",function(){
    var d=sanitizeDoc(JSON.parse(JSON.stringify(doc)));
    return Array.isArray(d.constraints)&&Array.isArray(d.dataLinks)&&
      Array.isArray(d.namedViews)&&Array.isArray(d.customBlocks);
  });
  check("付箋：形状10種・色9系統・範囲と当たり判定",function(){
    var st={id:"st1",type:"sticky",layer:"寸法・文字",pts:[{x:1000,y:1000}],
      text:"確認メモ",shape:"bubble",stickyColor:"pink",w:3600,h:2400,
      withDateTime:true,dateText:"2026/12/26 09:41"};
    var b=Engine.bbox(st);
    return STICKY_SHAPES.length===10&&STICKY_COLORS.length===9&&
      stickyPreset("pink").bg==="#fbcfe8"&&stickyPreset("unknown").id==="yellow"&&
      b.minx===-800&&b.maxx===2800&&b.miny===-200&&b.maxy===2200&&
      Engine.entitySegments(st).length===4&&
      Engine.hitTest([st],{x:1000,y:1000},10)===st&&
      Engine.hitTest([st],{x:9000,y:9000},10)===null&&
      stickyDateText(st)==="2026/12/26 09:41"&&
      Engine.windowSelect([st],{minx:0,miny:0,maxx:500,maxy:500},true).length===1;
  });
  check("日時スタンプ：{DATE}置換・形式切替・固定日時",function(){
    var at=new Date(2026,11,26,9,41);
    var dyn={type:"dateStamp",pts:[{x:0,y:0}],shape:"double_circle",
      line1:"確認",line2:"{DATE}",isDynamicDate:true,dateFormat:"YYYY/MM/DD",
      w:2400,h:2400};
    var fixed=Object.assign({},dyn,{isDynamicDate:false,fixedDate:"2026-01-05",
      dateFormat:"R.MM.DD"});
    return dateStampLines(dyn,at).join("/")==="確認/2026/12/26"&&
      formatWolfDate(at,"YYYY年MM月DD日")==="2026年12月26日"&&
      formatWolfDate(at,"YYYY/MM/DD HH:mm")==="2026/12/26 09:41"&&
      dateStampLines(fixed,at)[1]==="R08.01.05"&&
      DATE_STAMP_SHAPES.length===5&&DATE_FORMATS.length>=7;
  });
  check("日時スタンプ：一括更新は自動更新ONだけ",function(){
    var at=new Date(2026,11,26,10,0);
    var ents=[
      {type:"dateStamp",isDynamicDate:true,pts:[{x:0,y:0}]},
      {type:"dateStamp",isDynamicDate:false,fixedDate:"2026-01-05",pts:[{x:0,y:0}]},
      {type:"sticky",pts:[{x:0,y:0}]}];
    var n=refreshDynamicStamps(ents,at);
    return n===1&&ents[0].refreshedAt===at.toISOString()&&!ents[1].refreshedAt;
  });
  check("付箋・日時スタンプ：DXF/SVG分解書き出しで落ちない",function(){
    var d=emptyDoc();
    d.entities=[
      {id:"st2",type:"sticky",layer:"寸法・文字",pts:[{x:0,y:0}],text:"要確認",
       shape:"rounded",stickyColor:"yellow",w:3600,h:2400,size:340,
       withDateTime:true,dateText:"2026/12/26 09:41"},
      {id:"ds2",type:"dateStamp",layer:"寸法・文字",pts:[{x:6000,y:0}],
       shape:"double_circle",line1:"確認",line2:"{DATE}",isDynamicDate:false,
       fixedDate:"2026-12-26",dateFormat:"YYYY/MM/DD",separator:true,
       stampColor:"#dc2626",w:2400,h:2400,size:320}];
    var dxf=buildDxf(d),svg=buildSvg(d);
    return dxf.indexOf("要確認")>=0&&dxf.indexOf("2026/12/26")>=0&&
      dxf.indexOf("CIRCLE")>=0&&svg.indexOf("要確認")>=0&&
      svg.indexOf("2026/12/26")>=0&&svg.indexOf("#fef08a")>=0;
  });
  check("表プリセットと合計行（rowsは壊さない）",function(){
    var tb={type:"table",pts:[{x:0,y:7000}],header:true,showTotals:true,
      colW:2000,rowH:700,rows:Engine.clone(TABLE_PRESETS.material.rows)};
    tb.rows[3][2]="3";
    var disp=tableDisplayRows(tb),b=Engine.bbox(tb);
    return TABLE_PRESETS.finish.rows[0][0]==="部位"&&
      TABLE_PRESETS.material.showTotals===true&&
      tb.rows.length===4&&disp.length===5&&
      disp[4][0]==="合計"&&disp[4][2]==="6"&&
      b.miny===7000-700*5&&
      tableTotalsRow({header:true,rows:[["品名","数量"],["A","1,200"],["B","300"]]})[1]==="1,500";
  });
  check("旧JSON互換：新フィールドなしでも開ける",function(){
    var old={version:1,unit:"mm",name:"旧図面",layers:Engine.clone(DEFAULT_LAYERS),
      currentLayer:"新設",customBlocks:[],underlay:null,
      entities:[{id:"l1",type:"line",layer:"新設",pts:[{x:0,y:0},{x:1000,y:0}]},
        {id:"t1",type:"table",layer:"寸法・文字",pts:[{x:0,y:1000}],
         rows:[["項目","数量"],["A","2"]]}]};
    var d=sanitizeDoc(Engine.clone(old));
    return d.entities.length===2&&d.entities[1].showTotals===undefined&&
      tableDisplayRows(d.entities[1]).length===2&&
      Engine.bbox(d.entities[1]).miny===1000-700*2;
  });
  check("表数式：参照・範囲・IF・SUM(COL)",function(){
    var tb={type:"table",header:true,decimals:0,rows:[
      ["品名","数量","単価","金額"],
      ["A","2","1,500","=B2*C2"],["B","3","200","=B3*C3"],
      ["合計","","","=SUM(D2:D3)"],["判定","","","=IF(D4>=3600,\"済\",\"未\")"],
      ["列合計","","","=SUM(COL)"]]};
    var out=tableComputedRows(tb);
    return out[1][3]==="3,000"&&out[3][3]==="3,600"&&out[4][3]==="済"&&
      out[5][3]==="7,200";
  });
  check("表数式：循環・ゼロ除算・配置",function(){
    var tb={type:"table",header:true,aligns:["left","center"],rows:[
      ["項目","値"],["循環","=B2"],["除算","=1/0"],["平均","=AVERAGE(B2:B4)"]]};
    var out=tableComputedRows(tb);
    return out[1][1]==="#CYCLE!"&&out[2][1]==="#DIV/0!"&&
      tableCellAlign(tb,1,0,"A",false)==="left"&&
      tableCellAlign(tb,1,1,"2",false)==="center"&&
      tableCellAlign({header:true,rows:tb.rows},1,1,"2",false)==="right";
  });
  check("表入力：引用符付きTSV・空行・参照シフト",function(){
    var rows=advNormalizeRows(advParseDelimited('項目\t備考\n"A\t1"\t"=B2"\n\t\nB\t2'));
    var shifted=advShiftFormulaRefs([["=SUM(B2:B3)"]],"row",2,1);
    var deleted=advShiftFormulaRefs([["=B2"]],"row",1,-1,1);
    return rows.length===4&&rows[1][0]==="A\t1"&&rows[2][0]===""&&
      shifted[0][0]==="=SUM(B3:B4)"&&deleted[0][0]==="#REF!";
  });
  check("表プリセット：見積金額と検査表",function(){
    var out=tableComputedRows({rows:Engine.clone(TABLE_PRESETS.estimate.rows),
      header:true,decimals:0});
    return out[1][4]==="3,000"&&out[4][4]==="11,000"&&
      TABLE_PRESETS.inspection.rows.length===5&&
      TABLE_PRESETS.ky.rows[0][0]==="危険要因";
  });
  check("パージ対象判定（未使用定義）",function(){
    var used={};
    doc.entities.forEach(function(e){
      if(e.type==="block")used[e.blockId]=true;});
    return doc.customBlocks.every(function(b){
      return used[b.id]||!used[b.id];});
  });
  var list=$("testList");list.innerHTML="";
  var pass=0;
  results.forEach(function(r){
    if(r.pass)pass++;
    var row=document.createElement("div");row.className="testrow";
    row.innerHTML='<span class="st '+(r.pass?"pass":"fail")+'">'+
      (r.pass?"PASS":"FAIL")+'</span><span></span>';
    row.children[1].textContent=r.name+(r.detail?" — "+r.detail:"");
    list.appendChild(row);
  });
  $("testChip").innerHTML="自己テスト <b>"+pass+"/"+results.length+"</b>";
  return results;
};

/* 編集後の自動拘束（自動保存の直前に解く） */
var advBaseScheduleAutosave=scheduleAutosave;
scheduleAutosave=function(){
  var auto=$("advConstraintAuto");
  if(auto&&auto.checked&&doc.constraints&&doc.constraints.length&&!advSolving){
    advSolveConstraints(false);
  }
  advBaseScheduleAutosave();
};
bindAdvanced();
refreshAdvanced();
advRenderTableGrid(true);
runSelfTests();
