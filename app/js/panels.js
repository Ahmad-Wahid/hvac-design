/* Left parts library + right inspector */
const CAT_BLURB={G:'Heat source',W:'Circulation',S:'Storage',T:'Draw-off',P:'Electricity'};

/* The library groups parts by what they do in a system, thermal and electrical together: sources, storage, converters, distribution, loads.
   A new part goes into one of these groups by its glyph; it is listed under "Other" until it is added here. */
const PALETTE_GROUPS=[['Sources',['ashp','boiler','pv','grid','gasgrid']],['Storage',['tank','bat']],['Converters',['inv','rect']],['Distribution',['pump','hbus','acbus','dcbus']],['Loads and draw-off',['dhw','load']]];
function renderPalette(){
  const item=d=>`<div class="eqItem" draggable="true" data-eq="${d.id}" title="Click to place, or drag onto the canvas">${iconSVG(d)}<span class="nm">${esc(d.name)}</span></div>`;
  /* a part with its own group (grp, from a part family) goes there; the others go by glyph */
  const groupOf=d=>d.grp||(PALETTE_GROUPS.find(g=>g[1].includes(d.glyph))||[])[0]||'Other';
  const names=[...PALETTE_GROUPS.map(g=>g[0]),'Sensing and control'];
  EQ.forEach(d=>{const g=groupOf(d); if(!names.includes(g)) names.push(g);});
  let h='';
  const q=($('#eqSearch').value||'').trim().toLowerCase();   // the search box: every word must appear in the part's name, symbol or group
  const words=q.split(/\s+/).filter(Boolean);
  const match=d=>{const t=(d.name+' '+(d.code||'')+' '+d.glyph+' '+groupOf(d)).toLowerCase();return words.every(w=>t.includes(w));};
  const rank=d=>{const g=PALETTE_GROUPS.find(g=>g[0]===groupOf(d));const i=g&&!d.grp?g[1].indexOf(d.glyph):-1;return i<0?999:i;};   // listed glyphs keep their order, family parts follow
  names.forEach(name=>{const items=EQ.filter(d=>(!d.com||isCom())&&groupOf(d)===name&&match(d)).map((d,i)=>[d,i]).sort((a,b)=>rank(a[0])-rank(b[0])||a[1]-b[1]).map(x=>x[0]); if(items.length) h+=`<div class="catHead">${name}</div>`+items.map(item).join('');});
  if(!h) h='<div class="muted small" style="padding:8px">No part matches that search.</div>';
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
  $('#eqSearch').addEventListener('input',renderPalette);
}

/* ---------- inspector ---------- */
/* design ratings of a part: [label, key, default shown as placeholder, unit]; the design calculation (runCalc) reads them */
function specFields(u){
  const ps=psyOf(); let f=[];
  if(isPump(u)) f=[['Head','head',20,'m'],['Efficiency','eff',60,'%']];
  else if(isHP(u)||isChiller(u)) f=[['Rated capacity','cap','','kW'],['COP / efficiency','cop',isChiller(u)?5:4,'']];
  else if(isFan(u)) f=[['Dry-bulb','T',ps.T,'°C'],['Relative humidity','RH',ps.RH,'%'],['Airflow','flow',ps.flow,'m³/h']];
  else if(simOf(defOf(u)).k==='rtu') f=[['Rated cooling','cap',15,'kW'],['COP at 35 °C outdoors','cop',3.2,''],['Leaving temperature','Tl',13,'°C'],['Leaving RH','RHl',95,'%']];
  else if(isCoil(u)) f=[['Leaving temperature','Tl',13,'°C'],['Leaving RH','RHl',95,'%'],['Water ΔT','dT',5,'K']];
  else if(defOf(u).glyph==='ahuc'||COM_FIELDS[defOf(u).name]) f=[];      // its ratings are in the simulation rating block
  else if(simOf(defOf(u)).r==='amb') f=[['Largest cooling output','cap',10,'kW'],['Largest heat output','hcap',10,'kW']];
  else if(['ice','ncool'].includes(simOf(defOf(u)).r)) f=[];
  else f=[['Rated capacity','cap','','kW']];
  return f;
}
const EMPTY_SEL='Select a unit or a pipe to edit it. Click a part in the library to drop it on the canvas.';
/* ratings that the simulation reads from a part */
function ratingRows(u){
  if(simOf(defOf(u)).r==='hcirc') return heatRows(u);
  if(COM_FIELDS[defOf(u).name]&&defOf(u).glyph!=='ahuc') return comRows(u);      // commercial parts list their fields in parts/commercial.js
  if(simOf(defOf(u)).r==='ice') return iceRows(u);
  if(simOf(defOf(u)).r==='ncool') return ncRows(u);
  if(simOf(defOf(u)).r==='amb'){ const q=Math.max(0,+lvRating(u,'cap')||0),qh=Math.max(0,+lvRating(u,'hcap')||0),well=/well|intake/i.test(defOf(u).name); return `<div class="small muted" style="margin-top:6px">The largest cooling output limits what the cooling coils, fan-coils and chilled beams piped to it can take. The largest heat output limits what heat pumps take from it, which is their heat less their electricity. 10 kW is an assumption for both: enter what yours can give.${well?` ${q} kW needs about ${(q/(1.163*6)).toFixed(1)} m³/h of water when it cools (warmed by 6 °C), and ${qh} kW of heat needs about ${(qh/(1.163*3)).toFixed(1)} m³/h (cooled by 3 °C).`:''} Its water stays at ${simOf(defOf(u)).T} °C all day and cools air to ${simOf(defOf(u)).T+LV_NAT_DT} °C at best. A fan-coil gives less than its rating, which is for water of 7 °C.</div>`; }
  if((simOf(defOf(u)).d||{}).lk!==undefined) return `<div class="small muted" style="margin-top:6px">Simulation rating · absorber</div><div class="fieldrow">Heat exchange with the air <input type="number" data-r="lk" min="0.5" max="15" step="0.5" value="${lvRating(u,'lk')}" style="width:70px"> % per K</div>
    <div class="small muted">Share of the rated capacity that it takes from the air for each K it is colder, and loses for each K it is warmer. A two-layer pipe absorber measured about 6.5 % at 1.5 m/s wind; a flat mat has less. Piped to an ice tank and also to its heat pump, it feeds the heat pump directly whenever it is the warmer source.</div>`;
  if(defOf(u).nosim&&defOf(u).glyph!=='ahuc'&&!isMixBox(u)) return '';   // a part the simulation does not simulate has no live rating
  const g0=defOf(u).glyph,tick=['ashp','boiler','tank','pv','bat'].includes(g0)?`<label class="c" style="margin-top:6px"><input type="checkbox" data-r="plot" ${u.s&&u.s.plot===false?'':'checked'}> Show in the live charts</label>`:'';   // off = this part's line is left out of the simulation's plots
  return tick+ratingRows0(u);
}
/* buried ice tank: its two settings; the soil and the 95 % limit are fixed (LV_ICE_... in live.js) */
function iceRows(u){
  const n=(k,lab,unit,min,max,step)=>`<div class="fieldrow">${lab} <input type="number" data-r="${k}" min="${min}" max="${max}" step="${step}" value="${lvRating(u,k)}" style="width:70px"> ${unit}</div>`,V=Math.max(1,+lvRating(u,'icem3')||10);
  return `<div class="small muted" style="margin-top:6px">Simulation rating · ice tank</div>`+n('icem3','Tank volume','m³',1,2000,1)+n('ice0','Ice at start','%',0,LV_ICE_MAX*100,5)+
    `<div class="small muted">Freezing all of it gives about ${Math.round(V*LV_ICE_LAT)} kWh of heat. With 0 % ice the day starts with water at ${LV_ICE_SOIL} °C. The brine to the heat pump gets colder as ice thickens on its pipes, most of all with a large heat pump on a small tank; at ${LV_ICE_BMIN} °C the heat pump turns down. Pipe the right side to a water-to-water heat pump and the left side to an unglazed absorber, each through a pump. At ${LV_ICE_MAX*100} % ice the heat pump stops and an electric heater or boiler on the same system takes over.</div>`;
}
/* natural cooling box: what it can do, the room it cools to and when the ice is kept for summer (LV_NC_... in live.js) */
function ncRows(u){
  const n=(k,lab,unit,min,max,step)=>`<div class="fieldrow">${lab} <input type="number" data-r="${k}" min="${min}" max="${max}" step="${step}" value="${lvRating(u,k)}" style="width:70px"> ${unit}</div>`;
  return `<div class="small muted" style="margin-top:6px">Simulation rating · cooling from an ice tank</div>`+n('cap','Largest cooling output','kW',0.5,500,0.5)+n('room','Room when cooling','°C',22,30,0.5)+n('hold','Keep the ice from','°C outdoor',0,30,1)+
    `<div class="small muted">Pipe the left side to the ice tank's brine, beside the heat pump, and the right side to underfloor loops. When the running mean outdoor temperature is ${LV_NC_ON} °C or more, the loops cool instead of heat: water of ${LV_NC_T} °C goes to the floors, so they stay dry, and their heat melts the ice. Cooling stops when the tank reaches ${LV_NC_TMAX} °C.</div>
    <div class="small muted" style="margin-top:4px">From the outdoor temperature above, the absorber pauses so that ice is left for summer; it only runs when the tank is nearly frozen. A lower value keeps more ice, but the tank then starts winter colder.</div>`;
}
/* heating circuit: a building model (heat loss, room set-point) and a heat curve (flow temperature against outdoor temperature) */
function heatRows(u){
  const n=(k,lab,unit,min,max,step)=>`<div class="fieldrow">${lab} <input type="number" data-r="${k}" min="${min}" max="${max}" step="${step}" value="${lvRating(u,k)}" style="width:70px"> ${unit}</div>`;
  return `<div class="small muted" style="margin-top:6px">Simulation rating · building</div>`+n('ua','Heat loss','kW per K',0.02,2,0.01)+n('room','Room set-point','°C',10,28,0.5)+
    `<div class="small muted" style="margin:-2px 0 4px">The building asks for heat loss × (set-point − 3 K free heat − outdoor temperature).</div>`+
    `<div class="small muted" style="margin-top:6px">Heat curve · weather compensation</div>`+n('fmax',`Flow at ${LV_HC_DES} °C outdoor`,'°C',25,80,1)+n('fmin',`Flow at ${LV_HC_OFF} °C outdoor and warmer`,'°C',20,45,1)+
    `<div class="small muted">The flow temperature follows a straight line between the two. Pipe it to a heat pump or boiler (directly, or through a pump or heat bus). A source charging its cylinder serves hot water first.</div>`;
}
function ratingRows0(u){
  const g=defOf(u).glyph,v=k=>lvRating(u,k),n=(k,lab,unit,min,max,step)=>`<div class="fieldrow">${lab} <input type="number" data-r="${k}" min="${min}" max="${max}" step="${step}" value="${v(k)}" style="width:70px"> ${unit}</div>`;
  const nb=(k,lab,unit,min,max,step,ph)=>`<div class="fieldrow">${lab} <input type="number" data-r="${k}" min="${min}" max="${max}" step="${step}" value="${v(k)===undefined?'':v(k)}" placeholder="${ph}" style="width:70px"> ${unit}</div>`;   // a rating that may stay blank
  if(g==='ashp') return `<div class="small muted" style="margin-top:6px">Simulation rating</div>`+n('sb','Standby power','W',0,500,1);
  if(g==='boiler') return `<div class="small muted" style="margin-top:6px">Simulation rating</div>`+n('bcap','Rated output','kW',3,60,0.5)+n('beff','Efficiency, return water 30 °C or colder','%',80,100,0.5)+`<div class="small muted" style="margin:-2px 0 4px">Efficiency falls about 0.3 points per K as the return water gets hotter (condensing is lost above ~55 °C).</div>`;
  if(g==='gasgrid') return `<div class="small muted" style="margin-top:6px">Simulation rating · gas grid</div>`+n('gasp','Gas price','/ kWh',0,10,0.01)+n('gasco2','CO₂ emission','kg / kWh',0,1,0.01)+`<div class="small muted" style="margin:-2px 0 4px">Wire its gas nozzle to the gas inlet of one or more boilers. Natural gas is about 0.2 kg CO₂ per kWh.</div>`;
  if(g==='pump') return `<div class="small muted" style="margin-top:6px">Simulation rating</div>`+n('pw','Electric power','kW',0,1,0.01)+n('sbp','Standby power','W',0,100,0.5);
  if(g==='tank'){ const kwh=+v('kwh'),l=Math.round(kwh/(LV_CPW*LV_NOM_DT));
    return `<div class="small muted" style="margin-top:6px">Simulation rating · storage</div>`+n('kwh','Capacity','kWh',1,500,0.5)+`<div class="small muted" style="margin:-2px 0 4px">≈ ${l} L of water (55 °C store, 8 °C mains)</div>`+
      `<label class="c"><input type="checkbox" data-r="gauge" ${u.s&&u.s.gauge?'checked':''}> Show stored-heat gauge (bar and %) in the simulation</label>`+
      n('loss','Standing loss','kWh / 24 h',0,20,0.1)+n('chg','Max charge power','kW',0,100,0.5)+n('dis','Max discharge power','kW',0,100,0.5)+`<div class="small muted">0 = no limit. A shower draws about 20 kW of heat, a kitchen tap about 13 kW.</div>`+
      `<div class="small muted" style="margin-top:6px">Heating control · when a heat pump and a boiler share this cylinder</div>`+
      `<div class="fieldrow">Strategy <select data-r="ctl" style="max-width:190px">${[['backup','Back-up: first source leads, the other helps'],['cost','Cheapest heat wins'],['temp','Outdoor changeover']].map(([k,t])=>`<option value="${k}"${String(v('ctl'))===k?' selected':''}>${t}</option>`).join('')}</select></div>`+
      (String(v('ctl'))==='temp'?n('swt','Heat pump at or above, boiler below','°C outdoor',-25,25,0.5):'')+
      (String(v('ctl'))==='cost'?`<div class="small muted">Per kWh of heat: heat pump = electricity price ÷ COP, boiler = gas price ÷ efficiency. Electricity price comes from the grid connection wired to the heat pump, gas price from the gas grid wired to the boiler.</div>`:'')+
      `<div class="small muted" style="margin-top:6px">Control</div>`+n('hys','Hysteresis (start below set-point)','K',0.5,20,0.5)+n('sensor','Control sensor height','%',5,95,5)+`<div class="small muted">Lower sensor and smaller hysteresis keep the cylinder fuller, with more starts. The cylinder always loses its standing loss, running or not.</div>`; }
  if(g==='pv') return `<div class="small muted" style="margin-top:6px">Simulation rating · solar PV (DC)</div>`+n('kwp','Peak power','kWp',0.5,50,0.5)+`<div class="small muted">PV makes DC. Wire it to a battery on the DC side and to an inverter, which gives AC to the house. PV serves the house first.</div>`;
  if(g==='bat') return `<div class="small muted" style="margin-top:6px">Simulation rating · battery (DC)</div>`+n('bkwh','Capacity','kWh',0.5,200,0.5)+
    `<label class="c"><input type="checkbox" data-r="gauge" ${u.s&&u.s.gauge?'checked':''}> Show charge gauge (bar and %) in the simulation</label>`+
    n('bkwc','Max charge power','kW',0.1,100,0.1)+n('bkwd','Max discharge power','kW',0.1,100,0.1)+n('bmin','Minimum charge (SOC)','%',0,100,1)+n('bmax','Maximum charge (SOC)','%',0,100,1)+n('bini','Initial charge at 00:00','%',0,100,1)+
    `<label class="c"><input type="checkbox" data-r="gchg" ${u.s&&u.s.gchg?'checked':''}> Charge from the grid when the price is low</label>`+n('gprice','…while the grid price is at or below','/ kWh',0,10,0.01)+
    `<div class="small muted">Charging comes from PV on the same DC side, or from the house through a rectifier (PV the house does not use, and, if ticked, grid power while its price is at or below your limit; the battery then holds its charge instead of serving the load). Grid charging needs a rectifier and a grid connection. Discharging goes through an inverter. The battery loses 3 % each way, on top of the converters.</div>`;
  if(g==='dcbus') return `<div class="small muted" style="margin-top:6px">DC busbar</div><div class="small muted">Wire PV, a battery, an inverter and a rectifier to it. It joins DC wires only and has no rating. Several parts share it, so none sits in series with another.</div>`;
  if(g==='inv'||g==='rect') return `<div class="small muted" style="margin-top:6px">Simulation rating · ${g==='inv'?'inverter, DC to AC':'rectifier, AC to DC'}</div>`+n('cpw','Rated power (AC side)','kW',0.1,100,0.1)+n('ceff','Efficiency','%',50,100,0.5)+`<div class="small muted">${g==='inv'?'DC in on the left (PV, battery), AC out on the right (house or grid). Power above the rating is not passed on.':'AC in on the right (house), DC out on the left (battery). It is the only way to charge a battery from the AC side.'} It is active only when both sides are wired.</div>`;
  if(g==='grid') return `<div class="small muted" style="margin-top:6px">Simulation rating · grid connection</div>`+n('gimp','Import capacity (to the site)','kW',0,100,0.5)+n('gexp','Export limit (from the site)','kW',0,100,0.5)+`<div class="small muted" style="margin-top:6px">Prices (per kWh)</div>`+n('pbuy','Buy price (import)','/ kWh',0,10,0.01)+n('psell','Sell price (export)','/ kWh',0,10,0.01)+n('pcheap','Cheap buy price','/ kWh',0,10,0.01)+n('chfrom','…from hour','h',0,24,1)+n('chto','…to hour','h',0,24,1)+`<div class="small muted">The cheap price applies between those two hours (it can cross midnight; equal hours = no cheap period). Use any currency; the summary shows cost and income in the same unit.</div>`+`<div class="small muted">The grid supplies what PV and battery cannot, up to its import capacity, and takes surplus up to its export limit. Beyond that, use is left unserved and PV is lost. 0 = none. Without a grid connection on the wire both are 0.</div>`;
  if(g==='load') return `<div class="small muted" style="margin-top:6px">Simulation rating · house</div>`+n('use','Building use','kWh / day',1,100,0.5)+`<div class="fieldrow">When PV makes a surplus <select data-r="sell">${[['bat','charge the battery first, then sell the rest'],['sell','sell first (up to the grid export limit), battery gets the rest'],['never','never sell: battery only, the rest is lost']].map(o=>`<option value="${o[0]}" ${o[0]===v('sell')?'selected':''}>${o[1]}</option>`).join('')}</select></div><div class="small muted">The house is the hub: wire PV, battery and grid to its left inputs and the heat pump, pump or other loads to its right outputs. It uses a fixed daily shape (morning and evening peak), covers a shortfall from the battery and then the grid, and decides what happens to a surplus. Wired heat pumps and pumps add their own electricity.</div>`;
  if(g==='ahuc'){ const V=+v('flow'),D=ahuDrops(u,V),sel=(k,opts)=>`<div class="fieldrow">${opts[0]} <select data-r="${k}" style="max-width:190px">${opts[1].map(([a,t])=>`<option value="${a}"${String(v(k))===String(a)?' selected':''}>${t}</option>`).join('')}</select></div>`,
      row=([a,b])=>`<tr><td>${a}</td><td style="text-align:right">${Math.round(b)} Pa</td></tr>`;
    return `<div class="small muted" style="margin-top:6px">Simulation rating · air-handling unit</div>`+n('flow','Airflow','m³/h',500,60000,100)+n('tsp','Supply-air set-point','°C',12,26,0.5)+
      `<div class="small muted" style="margin-top:6px">Mixing box and economizer</div>`+n('oamin','Minimum outdoor air','%',0,100,1)+
      sel('econ',['Free cooling',[[0,'Off: minimum outdoor air only'],[1,'Dry-bulb changeover'],[2,'Enthalpy changeover']]])+n('tlim','Dry-bulb limit (outdoor below)','°C',5,30,0.5)+n('hlim','Enthalpy limit (outdoor below)','kJ/kg',20,80,1)+
      `<div class="small muted" style="margin-top:6px">Sections</div>`+n('wheel','Heat wheel effectiveness (0 = none)','%',0,90,1)+n('hcap','Heating coil capacity','kW',0,500,1)+n('ccap','Cooling coil capacity','kW',0,500,1)+n('dpf','Filter bank pressure drop','Pa',20,500,5)+n('dpx','External duct pressure','Pa',0,1000,10)+n('sfe','Fan total efficiency','%',30,85,1)+
      `<div class="small muted" style="margin-top:8px">Section pressure drops at ${Math.round(V)} m³/h</div><table class="small" style="width:100%">${D.sec.map(row).join('')}${row(['External duct',+v('dpx')])}<tr><td><b>Supply fan total</b></td><td style="text-align:right"><b>${Math.round(D.sup)} Pa</b> · ${D.supKw.toFixed(2)} kW</td></tr><tr><td><b>Return fan total</b></td><td style="text-align:right"><b>${Math.round(D.ret)} Pa</b> · ${D.retKw.toFixed(2)} kW</td></tr></table>`+
      `<div class="small muted" style="margin:4px 0">Wire the fresh-air intake to <b>oa_in</b>, the zone's return to <b>ra_in</b> and the supply to the zone. The chilled-water nozzles go to a chiller loop; coil loads show in the simulation.</div>`+comRows(u); }
  if(isMixBox(u)) return `<div class="small muted" style="margin-top:6px">Simulation rating · mixing box</div>`+n('oamin','Outdoor air','%',0,100,1)+`<div class="small muted" style="margin:-2px 0 4px">Wire the fresh-air intake to <b>oa</b> and the room's return to <b>ra</b>. The rest of the air is room air. Without a room return it passes outdoor air only.</div>`;
  if(g==='dhw') return `<div class="small muted" style="margin-top:6px">Simulation rating</div><div class="fieldrow">Draw-off profile <select data-r="kind">${LV_OUTLETS.map(o=>`<option value="${o.kind}" ${o.kind===v('kind')?'selected':''}>${o.name} · ${o.flow} L/min at ${o.T} °C</option>`).join('')}</select></div>`;
  return '';
}
/* 3D placement: X/Y = unit corner, Z = height of its underside, W/D/H = its size (mm). Empty = from the schematic and the part's real size. */
function place3D(u){
  const e=eff(u),nf=(k,w)=>`<input type="number" data-f="${k}" step="50" value="${u[k]!=null&&u[k]!==''?u[k]:''}" placeholder="${e[k]}" style="width:${w}px">`;
  const auto=(()=>{const k=u.loc;delete u.loc;const l=locOf(u);if(k!==undefined)u.loc=k;return l;})();   // where this kind of part goes by default
  const autoRoom=(()=>{const k=u.room;delete u.room;const r=rooms3()[u.id];if(k!==undefined)u.room=k;return r;})();
  // Keep the disclosure open through field edits, with a different default in each view.
  const previous=$('#selBody details[data-view]');
  const open=previous?.dataset.view===CFG.view?previous.open:CFG.view==='3d';
  return `<details data-view="${CFG.view}" ${open?'open':''}><summary>3D placement</summary>
    <div><span class="small muted">mm · X/Y = unit corner, Z = height of its underside${CFG.mode3d==='concept'?' · used in Site placement':' · empty = where its location puts it'}</span></div>
    <div class="fieldrow">Location <select data-f="loc"><option value="">Automatic: ${LOC3[auto]}</option>${Object.entries(LOC3).map(([k,t])=>`<option value="${k}"${u.loc===k?' selected':''}>${t}</option>`).join('')}</select></div>${locOf(u)==='room'?`
    <div class="fieldrow">Room <select data-f="room"><option value="">Automatic: ${roomNames3()[autoRoom]}</option>${Object.entries(roomNames3()).map(([k,t])=>`<option value="${k}"${u.room===k?' selected':''}>${t}</option>`).join('')}</select></div>`:''}
    <div class="fieldrow">X ${nf('X',66)} Y ${nf('Y',66)} Z ${nf('Z',56)}</div>
    <div class="fieldrow dimensions">Width ${nf('W',62)} Depth ${nf('D',62)} Height ${nf('H',62)}</div>
    <div class="fieldrow">3D edge weight (px) <input type="number" data-f="outline" min="0.5" max="6" step="0.5" value="${u.outline||''}" placeholder="All" style="width:62px"></div></details>`;
}
function renderSelection(){
  const b=$('#selBody');
  if(SEL.kind==='unit'&&unit(SEL.id)){
    const u=unit(SEL.id),d=defOf(u); b.className='';
    const calc=runCalcSafe(); const row=calc&&calc.rows.find(r=>r.id===u.id);
    b.innerHTML=`<div class="part-title"><b>${esc(u.id)}</b> · ${esc(d.name)} · rotation ${u.rot||0}°${u.mir?' · mirrored':''}</div>
    <div class="fieldrow">Name <input type="text" data-f="name" value="${esc(u.name)}" style="width:150px"></div>${ratingRows(u)}
    <div class="fieldrow"><button class="btn" data-act="rotL">↺ 90°</button><button class="btn" data-act="rotR">↻ 90°</button><button class="btn" data-act="mirror">Mirror</button><button class="btn" data-act="delete">Delete</button></div>
    ${place3D(u)}
    ${specFields(u).length?`<hr class="sp"><div><b>Ratings</b> <span class="small muted">leave empty for the default</span></div>`:''}
    ${specFields(u).map(([l,k,ph,un])=>`<label class="fieldrow spec">${l} <input type="number" data-s="${k}" value="${(u.s&&u.s[k]!==undefined)?u.s[k]:''}" placeholder="${ph}"> ${un}</label>`).join('')}${simOf(d).k==='hp'?`<div class="small muted">The COP is for a 7 °C source and 35 °C water. Brine datasheets give it at 0 °C (B0/W35): enter about 1.18 × that value, so 4.7 becomes 5.5.</div>`:''}
    ${row&&row.res.length&&psyOf().on?`<div class="small" style="margin-top:6px"><b>Computed</b><br>${row.res.map(([l,v,un,dp])=>`${l} ${fmtRes(v,dp)} ${un}`).join('<br>')}</div>`:''}`;
  } else if(SEL.kind==='pipe'&&pipeById(SEL.id)){
    const p=pipeById(SEL.id); b.className='';
    b.innerHTML=`<div style="margin-bottom:8px"><b>${p.id}</b> · ${p.f==='p'||p.f==='d'?FLUIDS[p.f].name+' wire':FLUIDS[p.f].name+' pipe'}</div>
    <div class="small">${esc(p.a.u)}.${esc(p.a.p)} → ${esc(p.b.u)}.${esc(p.b.p)}</div>
    <div class="fieldrow"><button class="btn" data-act="reverse">Reverse direction</button><button class="btn" data-act="delete">Delete</button></div>${p.f==='a'?`<div class="fieldrow"><button class="btn" data-act="psypt">+ State point</button></div><div class="small muted">Adds a point on this air pipe to the Psychro chart.</div>`:''}`;
  } else { b.className='boxin muted'; b.textContent=EMPTY_SEL; }
}
function initSelection(){
  const b=$('#selBody');
  b.addEventListener('change',e=>{
    const t=e.target,u=SEL.kind==='unit'?unit(SEL.id):null,f=t.dataset.f,r=t.dataset.r;
    if(t.dataset.s&&u){ u.s=u.s||{}; if(t.value==='') delete u.s[t.dataset.s]; else u.s[t.dataset.s]=+t.value; changed(); return; }
    if(!u||(!f&&!r)) return;
    if(f==='name') u.name=t.value;
    if(f==='room'){ if(t.value) u.room=t.value; else delete u.room; delete u.X; delete u.Y; }
    if(f==='loc'){ if(t.value) u.loc=t.value; else delete u.loc; delete u.X; delete u.Y; delete u.Z; }   // a new location places it afresh
    if(['X','Y','Z','W','D','H','outline'].includes(f)){ const x=+t.value; if(t.value===''||!isFinite(x)) delete u[f]; else u[f]=['W','D','H','outline'].includes(f)?Math.max(f==='outline'?.5:10,x):f==='Z'?Math.max(zMin3(u),x):x; }
    if(r){ u.s=u.s||{}; if(t.type==='checkbox') u.s[r]=t.checked; else if(t.tagName==='SELECT') u.s[r]=t.value; else if(t.value===''&&LV_DEF[r]===undefined) delete u.s[r]; else{const lo=+t.min,hi=+t.max,x=+t.value; u.s[r]=Math.max(lo,Math.min(hi,isFinite(x)&&t.value!==''?x:LV_DEF[r]));} }
    changed();
  });
  b.addEventListener('click',e=>{
    const a=e.target.closest('[data-act]')?.dataset.act; if(!a) return;
    const u=SEL.kind==='unit'?unit(SEL.id):null;
    if(a==='delete'){ if(u)removeUnit(u.id); else if(SEL.kind==='pipe')S.pipes=S.pipes.filter(p=>p.id!==SEL.id); clearSel(); changed(); }
    else if(a==='psypt'&&SEL.kind==='pipe'){psyAddPipePoint(SEL.id);}
    else if(a==='reverse'){const p=pipeById(SEL.id);[p.a,p.b]=[p.b,p.a];changed();}
    else if(!u) return;
    else if(a==='rotL'){turnUnit(u,3);}
    else if(a==='rotR'){turnUnit(u,1);}
    else if(a==='mirror'){turnUnit(u,0,1);}
  });
}
