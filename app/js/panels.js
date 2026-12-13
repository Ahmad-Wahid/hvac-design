/* Left parts library + right inspector */
const CAT_BLURB={G:'Heat source',W:'Circulation',S:'Storage',T:'Draw-off'};

function renderPalette(){
  let h='';
  Object.keys(CATS).forEach(c=>{
    const items=EQ.filter(d=>d.cat===c); if(!items.length) return;
    h+=`<div class="catHead">${CAT_BLURB[c]}</div>`+items.map(d=>`<div class="eqItem" draggable="true" data-eq="${d.id}" title="Click to place, or drag onto the canvas">${iconSVG(d)}<span class="nm">${esc(d.name)}</span></div>`).join('');
  });
  $('#eqList').innerHTML=h;
}
function initPalette(){
  const list=$('#eqList');
  list.addEventListener('click',e=>{
    const it=e.target.closest('[data-eq]'); if(!it) return;
    const r=$('#cv').getBoundingClientRect(); const n=S.units.length;
    const cx=(r.width/2-V.x)/V.k+(n%5)*14, cy=(r.height/2-V.y)/V.k+(n%5)*14;
    const u=addUnit(it.dataset.eq,cx,cy);
    if(u){selectUnit(u.id);changed();toast('Placed '+u.name,true); if(isCompact())setPanel('left',false);}
  });
  list.addEventListener('dragstart',e=>{const it=e.target.closest('[data-eq]');if(it)e.dataTransfer.setData('text/eq',it.dataset.eq);});
}

/* ---------- inspector ---------- */
const EMPTY_SEL='Select a unit or a pipe to edit it. Click a part in the library to drop it on the canvas.';
/* ratings that the Live demo reads from a part */
function ratingRows(u){
  const g=defOf(u).glyph,v=k=>lvRating(u,k),n=(k,lab,unit,min,max,step)=>`<div class="fieldrow">${lab} <input type="number" data-r="${k}" min="${min}" max="${max}" step="${step}" value="${v(k)}" style="width:70px"> ${unit}</div>`;
  if(g==='ashp') return `<div class="small muted" style="margin-top:6px">Live demo rating</div>`+n('cap','Heating output at 7 °C','kW',1.5,20,0.5)+n('sb','Standby power','W',0,500,1);
  if(g==='pump') return `<div class="small muted" style="margin-top:6px">Live demo rating</div>`+n('pw','Electric power','kW',0,1,0.01)+n('sbp','Standby power','W',0,100,0.5);
  if(g==='tank'){ const kwh=+v('kwh'),l=Math.round(kwh/(LV_CPW*LV_NOM_DT));
    return `<div class="small muted" style="margin-top:6px">Live demo rating · storage</div>`+n('kwh','Capacity','kWh',1,500,0.5)+`<div class="small muted" style="margin:-2px 0 4px">≈ ${l} L of water (55 °C store, 8 °C mains)</div>`+
      `<label class="c"><input type="checkbox" data-r="gauge" ${u.s&&u.s.gauge?'checked':''}> Show stored-heat gauge (bar and %) in the live demo</label>`+
      n('loss','Standing loss','kWh / 24 h',0,20,0.1)+n('chg','Max charge power','kW',0,100,0.5)+n('dis','Max discharge power','kW',0,100,0.5)+`<div class="small muted">0 = no limit. A shower draws about 20 kW of heat, a kitchen tap about 13 kW.</div>`+
      `<div class="small muted" style="margin-top:6px">Control</div>`+n('hys','Hysteresis (start below set-point)','K',0.5,20,0.5)+n('sensor','Control sensor height','%',5,95,5)+`<div class="small muted">Lower sensor and smaller hysteresis keep the cylinder fuller, with more starts. The cylinder always loses its standing loss, running or not.</div>`; }
  if(g==='dhw') return `<div class="small muted" style="margin-top:6px">Live demo rating</div><div class="fieldrow">Draw-off profile <select data-r="kind">${LV_OUTLETS.map(o=>`<option value="${o.kind}" ${o.kind===v('kind')?'selected':''}>${o.name} · ${o.flow} L/min at ${o.T} °C</option>`).join('')}</select></div>`;
  return '';
}
function renderSelection(){
  const b=$('#selBody');
  if(SEL.kind==='unit'&&unit(SEL.id)){
    const u=unit(SEL.id),d=defOf(u); b.className='';
    b.innerHTML=`<div style="margin-bottom:8px"><b>${esc(u.id)}</b> · ${esc(d.name)} · rotation ${u.rot||0}°${u.mir?' · mirrored':''}</div>
    <div class="fieldrow">Name <input type="text" data-f="name" value="${esc(u.name)}" style="width:150px"></div>${ratingRows(u)}
    <div class="fieldrow"><button class="btn" data-act="rotL">↺ 90°</button><button class="btn" data-act="rotR">↻ 90°</button><button class="btn" data-act="mirror">Mirror</button><button class="btn" data-act="delete">Delete</button></div>`;
  } else if(SEL.kind==='pipe'&&pipeById(SEL.id)){
    const p=pipeById(SEL.id); b.className='';
    b.innerHTML=`<div style="margin-bottom:8px"><b>${p.id}</b> · ${FLUIDS[p.f].name} pipe</div>
    <div class="small">${esc(p.a.u)}.${esc(p.a.p)} → ${esc(p.b.u)}.${esc(p.b.p)}</div>
    <div class="fieldrow"><button class="btn" data-act="reverse">Reverse direction</button><button class="btn" data-act="delete">Delete</button></div>`;
  } else { b.className='boxin muted'; b.textContent=EMPTY_SEL; }
}
function initSelection(){
  const b=$('#selBody');
  b.addEventListener('change',e=>{
    const t=e.target,u=SEL.kind==='unit'?unit(SEL.id):null,f=t.dataset.f,r=t.dataset.r; if(!u||(!f&&!r)) return;
    if(f==='name') u.name=t.value;
    if(r){ u.s=u.s||{}; if(t.type==='checkbox') u.s[r]=t.checked; else if(t.tagName==='SELECT') u.s[r]=t.value; else{const lo=+t.min,hi=+t.max,x=+t.value; u.s[r]=Math.max(lo,Math.min(hi,isFinite(x)&&t.value!==''?x:LV_DEF[r]));} }
    changed();
  });
  b.addEventListener('click',e=>{
    const a=e.target.closest('[data-act]')?.dataset.act; if(!a) return;
    const u=SEL.kind==='unit'?unit(SEL.id):null;
    if(a==='delete'){ if(u)removeUnit(u.id); else if(SEL.kind==='pipe')S.pipes=S.pipes.filter(p=>p.id!==SEL.id); clearSel(); changed(); }
    else if(a==='reverse'){const p=pipeById(SEL.id);[p.a,p.b]=[p.b,p.a];changed();}
    else if(!u) return;
    else if(a==='rotL'){u.rot=((u.rot||0)+270)%360;changed();}
    else if(a==='rotR'){u.rot=((u.rot||0)+90)%360;changed();}
    else if(a==='mirror'){u.mir=u.mir?0:1;changed();}
  });
}
