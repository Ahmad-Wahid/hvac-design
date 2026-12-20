/* Pop-ups and dialogs: starter, options, air chart, guide, about */
function placePop(el,btn,align){
  el.style.display='block'; const r=btn.getBoundingClientRect(); const w=el.offsetWidth,h=el.offsetHeight;
  if(btn.closest('#rail')){ el.style.left=(r.right+10)+'px'; el.style.top=Math.max(62,Math.min(r.top,innerHeight-h-34))+'px'; return; }
  let left=align==='right'?r.right-w:r.left; left=Math.max(8,Math.min(innerWidth-w-8,left)); el.style.left=left+'px'; el.style.top=(r.bottom+8)+'px';
}
function closePops(except){['tplPanel','setPanel'].forEach(id=>{if(id!==except)$('#'+id).style.display='none';});}
function togglePop(id,btn,fill,align){const el=$('#'+id);const open=el.style.display==='block';closePops(id);if(open){el.style.display='none';return;}fill(el);placePop(el,btn,align);}
function saveCfg(){try{localStorage.setItem('hvacdesign.cfg',JSON.stringify(CFG));}catch(e){}}
function applyCfg(){document.body.classList.toggle('calm',!!CFG.calmMotion);}

/* ---------- starter ---------- */
function fillTemplates(el){
  el.innerHTML=`<h4>Starter system</h4>
   <p class="small muted" style="margin:2px 0 8px">Pick a starting point. The heat-pump loop and the solar system are separate drawings; wire them together if you like.</p>
   <div class="tplFile"><button class="btn" id="tplOpen">Open file…</button><button class="btn" id="tplSave">Save file</button></div>
   <div id="tplList">${TPL.map((t,i)=>`<button class="tplItem" data-t="${i}"><b>${esc(t.name)}</b><span>${esc(t.desc)}</span></button>`).join('')}</div>`;
  el.querySelector('#tplOpen').onclick=()=>{el.style.display='none';fileOpen();};
  el.querySelector('#tplSave').onclick=()=>{el.style.display='none';fileSave();};
  el.querySelector('#tplList').onclick=e=>{
    const t=e.target.closest('[data-t]'); if(!t) return;
    if(liveOn()) liveStop();
    loadTemplate(TPL[+t.dataset.t]); el.style.display='none'; renderAll(); fitView2D(); toast('Loaded “'+S.name+'”',true);
  };
}
const liveOn=()=>typeof LIVE!=='undefined'&&LIVE.on;

/* ---------- options ---------- */
function fillOptions(el){
  const ck=(k,l)=>`<label class="c"><input type="checkbox" data-c="${k}" ${CFG[k]?'checked':''}> ${l}</label>`;
  el.innerHTML=`<h4 style="margin-bottom:6px">Options</h4>
  <h5 style="margin-top:4px">Canvas</h5>
  ${ck('showGrid','Dot grid')}${ck('showLabels','Part names')}${ck('flowArrows','Flow arrows on pipes')}${ck('colorFill','Tint symbols by part type')}${ck('hops','Hop over crossing pipes')}${ck('guides','Alignment guides while dragging')}
  <div class="row">Pipe routing <select class="f" id="optRoute"><option value="shortest">Shortest</option><option value="balanced">Balanced</option><option value="fewBends">Fewest bends</option></select></div>
  <h5>Simulate</h5>
  ${ck('calmMotion','Calm mode — still pipes, fan and pump')}${ck('pyEngine','Calculate the day in the Python engine when the server offers it')}
  <h5>3D model</h5>
  <div class="row"><button class="btn" id="optTidy3">Separate overlapping 3D units</button></div>
  <h5>Saved data</h5>
  <div class="row"><button class="btn" id="optReset">Reset to the heat-pump example</button></div>
  <div class="row"><button class="btn" id="optWipe">Forget saved settings and backups</button></div>`;
  el.querySelectorAll('[data-c]').forEach(i=>i.onchange=()=>{CFG[i.dataset.c]=i.checked;saveCfg();applyCfg();renderAll();});
  const rt=el.querySelector('#optRoute'); rt.value=CFG.route; rt.onchange=()=>{CFG.route=rt.value;saveCfg();render2D();};
  el.querySelector('#optTidy3').onclick=()=>{CFG.mode3d='site';saveCfg();const s=$('#sel3d');if(s)s.value='site';tidy3D();toast('3D units separated',true);changed();};
  el.querySelector('#optReset').onclick=()=>{if(S.units.length&&!confirm('Replace the current drawing with the heat-pump example?'))return;if(liveOn())liveStop();loadTemplate(TPL[0]);el.style.display='none';renderAll();fitView2D();toast('Example restored',true);};
  el.querySelector('#optWipe').onclick=()=>{if(!confirm('Remove the settings and automatic backups HVAC Design keeps in this browser?'))return;Object.keys(localStorage).filter(k=>(k.startsWith('hvacdesign.')||k.startsWith('loopwright.'))).forEach(k=>localStorage.removeItem(k));toast('Saved data cleared',true);};
}

/* ---------- air chart: heat-pump output against outdoor air ---------- */
let AIRCAP=null;
function openAirChart(){
  {const h=S.units.find(u=>defOf(u).glyph==='ashp');AIRCAP=h?+lvRating(h,'cap'):LV_DEF.cap;}
  const m=$('#airPanel'); m.style.display='flex'; const box=m.querySelector('.modal');
  const draw=()=>{
    const P={...LIVE.params,cap:AIRCAP},C=LV_CLIMATES[P.climate];
    const W=640,H=330,ml=48,mr=48,mt=18,mb=40,pw=W-ml-mr,ph=H-mt-mb,x0=-15,x1=25,capMax=Math.max(6,Math.ceil(P.cap*1.5)),copMax=6;
    const X=t=>ml+(t-x0)/(x1-x0)*pw,Yc=v=>mt+ph*(1-v/capMax),Yp=v=>mt+ph*(1-v/copMax);
    const temps=[];for(let t=x0;t<=x1;t+=1)temps.push(t);
    const path=(f,Y)=>temps.map((t,i)=>(i?'L':'M')+X(t).toFixed(1)+','+Y(f(t)).toFixed(1)).join(' ');
    const lo=C.m-C.a-0.8,hi=C.m+C.a+0.8;
    let g='';
    g+=`<rect x="${X(x0)}" y="${mt}" width="${X(5)-X(x0)}" height="${ph}" fill="#e6f1ff" opacity=".7"/><text x="${X(x0)+6}" y="${mt+13}" font-size="10" fill="#4a6fa5">frost / defrost zone (below 5 °C)</text>`;
    g+=`<rect x="${X(Math.max(x0,lo))}" y="${mt}" width="${X(Math.min(x1,hi))-X(Math.max(x0,lo))}" height="${ph}" fill="#f59e0b" opacity=".13"/><text x="${(X(Math.max(x0,lo))+X(Math.min(x1,hi)))/2}" y="${mt+ph-6}" font-size="10" text-anchor="middle" fill="#a86400">${esc(C.n)} · today’s range</text>`;
    for(let t=x0;t<=x1;t+=5)g+=`<line x1="${X(t)}" y1="${mt}" x2="${X(t)}" y2="${mt+ph}" stroke="#e4dfd2"/><text x="${X(t)}" y="${mt+ph+16}" font-size="10.5" text-anchor="middle" fill="#6b7385">${t}</text>`;
    for(let k=0;k<=4;k++){const v=capMax*k/4,w=copMax*k/4;g+=`<line x1="${ml}" y1="${Yc(v)}" x2="${ml+pw}" y2="${Yc(v)}" stroke="#efeadf"/><text x="${ml-6}" y="${Yc(v)+3.5}" font-size="10.5" text-anchor="end" fill="#a86400">${+v.toFixed(1)}</text><text x="${ml+pw+6}" y="${Yp(w)+3.5}" font-size="10.5" fill="#0b7a70">${+w.toFixed(1)}</text>`;}
    g+=`<text x="${ml+pw/2}" y="${H-6}" font-size="11.5" text-anchor="middle" fill="#1d2430">Outdoor air temperature, °C</text><text transform="translate(12 ${mt+ph/2}) rotate(-90)" font-size="11.5" text-anchor="middle" fill="#a86400">Heat output, kW</text><text transform="translate(${W-8} ${mt+ph/2}) rotate(90)" font-size="11.5" text-anchor="middle" fill="#0b7a70">COP</text>`;
    g+=`<path d="${path(t=>lvHpPerf(t,40,P.cap).cap,Yc)}" fill="none" stroke="#f59e0b" stroke-width="2.4"/>`;
    [[35,'#5eead4'],[45,'#14b8a6'],[55,'#0b6b62']].forEach(([tw,c])=>{g+=`<path d="${path(t=>lvHpPerf(t,tw,P.cap).cop,Yp)}" fill="none" stroke="${c}" stroke-width="2"/>`;});
    if(liveOn()&&LIVE.tr){const st=lvAt(LIVE.t);if(st.tout>=x0&&st.tout<=x1)g+=`<line x1="${X(st.tout)}" y1="${mt}" x2="${X(st.tout)}" y2="${mt+ph}" stroke="#d92d3a" stroke-dasharray="4 3"/><text x="${X(st.tout)+4}" y="${mt+26}" font-size="10.5" fill="#d92d3a">now ${lvf(st.tout)} °C</text>`;}
    const rows=[-7,2,7,12].map(t=>{const a=lvHpPerf(t,35,P.cap),b=lvHpPerf(t,45,P.cap),c=lvHpPerf(t,55,P.cap);return `<tr><td>${t} °C</td><td>${lvf(b.cap,1)} kW</td><td>${lvf(a.cop,1)}</td><td>${lvf(b.cop,1)}</td><td>${lvf(c.cop,1)}</td></tr>`;});
    box.innerHTML=`<button class="x" id="airX">×</button><h3>Air chart</h3>
     <p class="small muted" style="margin:-6px 0 10px">What the outdoor air does to the heat pump: output and COP against outdoor temperature, using the same model as the simulation.</p>
     <div class="row" style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-bottom:6px"><label class="lvl">Rated output at 7 °C <input type="number" id="airCap" min="1.5" max="20" step=".5" value="${P.cap}" style="width:64px"> kW</label>
      <label class="lvl">Climate <select id="airClim" class="f">${Object.keys(LV_CLIMATES).map(k=>`<option value="${k}" ${k===P.climate?'selected':''}>${LV_CLIMATES[k].n}</option>`).join('')}</select></label></div>
     <svg viewBox="0 0 ${W} ${H}" width="100%" style="background:#fff;border:1px solid var(--line);border-radius:10px">${g}</svg>
     <div class="small" style="display:flex;gap:18px;margin:8px 0 2px;flex-wrap:wrap"><span><i style="display:inline-block;width:18px;height:3px;background:#f59e0b;vertical-align:middle"></i> heat output (tank water 40 °C)</span><span><i style="display:inline-block;width:18px;height:3px;background:#5eead4;vertical-align:middle"></i> COP, water 35 °C</span><span><i style="display:inline-block;width:18px;height:3px;background:#14b8a6;vertical-align:middle"></i> 45 °C</span><span><i style="display:inline-block;width:18px;height:3px;background:#0b6b62;vertical-align:middle"></i> 55 °C</span></div>
     <table class="tb" style="margin-top:8px"><tr><th>Outdoor air</th><th>Output @ 45 °C</th><th>COP @ 35 °C</th><th>COP @ 45 °C</th><th>COP @ 55 °C</th></tr>${rows.join('')}</table>
     <p class="small muted" style="margin-top:8px">COP is a Carnot-fraction estimate (42 %). Below 5 °C the unit also spends part of its run defrosting, which the simulation shows as a loss of output.</p>`;
    box.querySelector('#airX').onclick=()=>m.style.display='none';
    box.querySelector('#airCap').onchange=e=>{AIRCAP=Math.max(1.5,Math.min(20,+e.target.value||LV_DEF.cap));draw();};
    box.querySelector('#airClim').onchange=e=>{LIVE.params.climate=e.target.value;if(liveOn()){$('#lvClim').value=LIVE.params.climate;liveRecompute();}draw();};
  };
  draw(); m.onclick=e=>{if(e.target===m)m.style.display='none';};
}

/* ---------- psychrometric chart: the air states of the running system ---------- */
/* Temperature across, moisture content up. The saturation line and lines of equal relative humidity are drawn from Psy; the points are the states
   in the first air system of the running simulation at the chosen time (outdoor, after recovery, supply, extract and exhaust), joined along the air's path. */
let PSYT=null;
function openPsyChart(){
  const m=$('#psyPanel'); m.style.display='flex'; const box=m.querySelector('.modal');
  if(PSYT==null) PSYT=liveOn()&&LIVE.tr?Math.floor(LIVE.t):840;
  const draw=()=>{
    const W=700,H=420,ml=46,mr=16,mt=14,mb=40,pw=W-ml-mr,ph=H-mt-mb,x0=-15,x1=45,wMax=30,X=t=>ml+(t-x0)/(x1-x0)*pw,Y=w=>mt+ph*(1-w/wMax),P=psyOf().P;
    let g='';
    for(let t=x0;t<=x1;t+=5) g+=`<line x1="${X(t)}" y1="${mt}" x2="${X(t)}" y2="${mt+ph}" stroke="#eee8da"/><text x="${X(t)}" y="${mt+ph+15}" font-size="10.5" text-anchor="middle" fill="#6b7385">${t}</text>`;
    for(let w=0;w<=wMax;w+=5) g+=`<line x1="${ml}" y1="${Y(w)}" x2="${ml+pw}" y2="${Y(w)}" stroke="#eee8da"/><text x="${ml-6}" y="${Y(w)+3.5}" font-size="10.5" text-anchor="end" fill="#6b7385">${w}</text>`;
    const curve=rh=>{let d='',pen='M'; for(let t=x0;t<=x1;t+=1){const w=Psy.W(t,rh,P); if(w>wMax){pen='M';continue;} d+=`${pen}${X(t).toFixed(1)},${Y(w).toFixed(1)} `; pen='L';} return d;};
    [10,20,30,40,50,60,70,80,90].forEach(rh=>{ g+=`<path d="${curve(rh)}" fill="none" stroke="#c9d6e6" stroke-width="1"/>`; const t=Math.min(x1-1,[10,20,30].includes(rh)?40:rh<60?36:32),w=Psy.W(t,rh,P); if(w<wMax) g+=`<text x="${X(t)}" y="${Y(w)-3}" font-size="9" fill="#8b9bb0">${rh} %</text>`; });
    g+=`<path d="${curve(100)}" fill="none" stroke="#2b6fd6" stroke-width="2"/><text x="${X(-12)}" y="${Y(Psy.W(-12,100,P))-8}" font-size="10" fill="#2b6fd6">saturation 100 %</text>`;
    g+=`<text x="${ml+pw/2}" y="${H-6}" font-size="11.5" text-anchor="middle" fill="#1d2430">Dry-bulb temperature, °C</text><text transform="translate(12 ${mt+ph/2}) rotate(-90)" font-size="11.5" text-anchor="middle" fill="#1d2430">Moisture content, g/kg dry air</text>`;
    const cx=liveOn()&&LIVE.cx&&LIVE.cx.comps[0]?LIVE.cx:null,o=cx&&cx.comps[0]; let note='',rows='';
    if(!o){ note='Start the simulation (Simulate) with an air system drawn, for example the Heat recovery ventilator starter, to plot its air states here.'; }
    else{
      const i=Math.min(1439,Math.max(0,PSYT)),tr=LIVE.tr;
      g+=`<path d="${Array.from({length:1440},(_,k)=>k).filter(k=>k%10===0).map((k,j)=>(j?'L':'M')+X(tr[k].tout).toFixed(1)+','+Y(o.Wo[k]).toFixed(1)).join(' ')}" fill="none" stroke="#b8c2d0" stroke-width="3" stroke-linecap="round" opacity=".7"/>`;
      const O={n:'Outdoor',T:tr[i].tout,W:o.Wo[i],c:'#8ea0b8'},R={n:'After recovery',T:o.Tr[i],W:o.Wr[i],c:'#f0932b'},S={n:'Supply',T:o.Ts[i],W:o.Ws[i],c:'#1a9a4a'},E={n:'Extract (room)',T:LV_ZONE_T,W:Psy.W(LV_ZONE_T,LV_ZONE_RH,P),c:'#2b6fd6'},Xh={n:'Exhaust',T:o.Tx[i],W:o.Wx[i],c:'#7d52d8'};
      const on=!!o.on[i],path=on?(o.hasRec?[O,R,S,E]:[O,S,E]):[O];
      for(let k=1;k<path.length;k++) g+=`<line x1="${X(path[k-1].T)}" y1="${Y(path[k-1].W)}" x2="${X(path[k].T)}" y2="${Y(path[k].W)}" stroke="#555" stroke-width="1.6" marker-end="url(#psyA)"/>`;
      if(on&&o.hasRec) g+=`<line x1="${X(E.T)}" y1="${Y(E.W)}" x2="${X(Xh.T)}" y2="${Y(Xh.W)}" stroke="#7d52d8" stroke-width="1.4" stroke-dasharray="4 3"/>`;
      const pts=on?(o.hasRec?[O,R,S,E,Xh]:[O,S,E]):[O];
      pts.forEach((q,k)=>{ const same=k>0&&Math.abs(pts[k-1].T-q.T)<.3&&Math.abs(pts[k-1].W-q.W)<.1;      // two states that coincide (no coil or heater after the recovery unit) share one label
        g+=`<circle cx="${X(q.T)}" cy="${Y(q.W)}" r="5.5" fill="${q.c}" stroke="#fff" stroke-width="1.5"/>`; if(!same) g+=`<text x="${X(q.T)+8}" y="${Y(q.W)-6}" font-size="10.5" font-weight="600" fill="#1d2430">${q.n}${pts[k+1]&&Math.abs(pts[k+1].T-q.T)<.3&&Math.abs(pts[k+1].W-q.W)<.1?' = '+pts[k+1].n.toLowerCase():''}</text>`; });
      g=`<defs><marker id="psyA" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#555"/></marker></defs>`+g;
      rows=pts.map(q=>`<tr><td><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${q.c}"></i> ${q.n}</td><td>${lvf(q.T,1)} °C</td><td>${lvf(Psy.RH(q.T,q.W),0)} %</td><td>${lvf(q.W,1)} g/kg</td><td>${lvf(Psy.h(q.T,q.W),1)} kJ/kg</td></tr>`).join('');
      note=on?'':'The air system is stopped at this time (it runs 06:00–22:00); only the outdoor state is shown.';
    }
    box.innerHTML=`<button class="x" id="psyX">×</button><h3>Psychrometric chart</h3>
     <p class="small muted" style="margin:-6px 0 10px">Air states of the running system. The grey trail is the outdoor air over the day; the points are the states at the chosen time.</p>
     ${o?`<div class="row" style="display:flex;gap:10px;align-items:center;margin-bottom:6px"><label class="lvl">Time <input type="range" id="psyT" min="0" max="1439" step="10" value="${PSYT}" style="width:320px"> <b id="psyTL">${lvClock(PSYT)}</b></label></div>`:''}
     <svg viewBox="0 0 ${W} ${H}" width="100%" style="background:#fff;border:1px solid var(--line);border-radius:10px">${g}</svg>
     ${rows?`<table class="tb" style="margin-top:8px"><tr><th>State</th><th>Temperature</th><th>Relative humidity</th><th>Moisture</th><th>Enthalpy</th></tr>${rows}</table>`:''}
     ${note?`<p class="small muted" style="margin-top:8px">${note}</p>`:''}`;
    box.querySelector('#psyX').onclick=()=>m.style.display='none';
    const sl=box.querySelector('#psyT'); if(sl) sl.oninput=e=>{PSYT=+e.target.value;draw();box.querySelector('#psyT').focus();};
  };
  draw(); m.onclick=e=>{if(e.target===m)m.style.display='none';};
}

/* ---------- guide / about ---------- */
function openAbout(){const m=$('#aboutPanel');m.style.display='flex';m.querySelector('.modal').innerHTML=`<button class="x" id="abX">×</button><h3>About HVAC Design</h3>
 <p class="small">HVAC Design is a source-available editor and day simulator for HVAC and building energy systems. Draw sources, storage, converters, distribution and loads as a schematic, wire them, and run the whole system through a day in the <b>Simulate</b>.</p>
 <ul class="small" style="line-height:1.75"><li>${EQ.length} parts in five groups: sources, storage, converters, distribution and loads</li><li>Connect nozzles with automatic right-angle routing</li><li>A 24-hour simulation of hot water (tank layers, compressor cycles, defrost, draw-offs) and electricity (PV, battery, grid, house), with the flow animated on every pipe and wire</li></ul>
 <p class="small muted">Everything stays in your browser — nothing is uploaded. Your drawing is backed up automatically.</p>`;
 m.querySelector('#abX').onclick=()=>m.style.display='none';m.onclick=e=>{if(e.target===m)m.style.display='none';};}
function openHelp(){const m=$('#helpOverlay');m.style.display='flex';m.querySelector('.modal').innerHTML=`<button class="x" id="hlX">×</button>
 <h2>HVAC Design guide</h2><p class="muted small">Press <kbd>F1</kbd> whenever you need this page.</p>
 <h3>Build the system</h3><ol><li>Open <b>Parts</b>, then click a part (drops at the centre) or drag it onto the canvas.</li><li>Click a <b>nozzle</b> on one unit, then a nozzle on another. A pipe or wire is routed for you; arrows show which way the water or power flows.</li><li>Select anything to edit it in the <b>Inspect</b> panel. <kbd>Ctrl</kbd>+<kbd>Z</kbd> undoes.</li><li><b>Starter system</b> in the top bar loads a starting drawing: the heat-pump loop or a solar system.</li></ol>
 <h3>Run the day</h3><p><b>Simulate</b> runs the system you drew for 24 hours — every heat pump, cylinder, pump and tap wired by the pipes (add a second heat pump to a cylinder and it joins in as the lag unit), and every PV array, battery, converter, house and grid connection wired by the wires. Set each part’s rating in the Inspect panel. It runs for 24 hours: outdoor temperature, compressor cycles, defrosts, tank layers and shower and tap draw-offs, animated on the schematic and charted underneath. Change the climate, set-point, ratings or demand and the day recomputes. <kbd>Space</kbd> plays and pauses; drag the chart to scrub; <b>🚿 Shower</b> and <b>🚰 Tap</b> add a draw-off at the current time. When the clock reaches 24:00 the run ends by itself and a summary of the day appears.</p>
 <h3>3D model</h3><p>The same drawing with real sizes (mm). <i>Site</i> (the default) puts each part where it really goes: the outdoor heat pump outside on a plinth beside the plant room, PV on the south roof slope (area from its kWp), meter boxes on the front wall, cylinder, pumps, boiler, battery and inverter in the plant room, taps and radiators in the rooms, ground loops underground — change a part’s <b>Location</b> in Inspect. Each part is drawn as a model of the real thing — a heat pump with its fan, fans, recovery wheels and wind rotors that turn while the simulation plays and the part is running, a cylinder on legs with a state-of-charge gauge (SoC %, filled by the simulation; a chilled-water buffer shows its cold charge, full at 6 °C, empty at 12 °C), a pump with its motor, valves with actuators, PV modules with their cells — lit by the sun with shadows. Parts that hang on a wall — inverters, batteries, buses, switchboards, controllers, meters, expansion vessels, manifolds, radiators, split units, grilles — sit flush on a wall of their room, back to the wall, at their mounting height. Each part is turned so its nozzles face the parts it is piped to. Press <b>R</b> to turn a selected part a quarter turn or <b>F</b> to mirror it (or use the Inspect buttons); it then keeps that way. Wall-mounted parts only mirror. Point at a part to see its name. <b>Background</b> (Show menu) switches the 3D view between light, white, grey, sky blue, dark and black, to see the parts clearly. Drag a part to move it, <kbd>Alt</kbd>+drag or <kbd>E</kbd>/<kbd>Q</kbd> for height, arrows nudge; X/Y/Z and width, depth and height are in Inspect too. A part moved out of its area (an outdoor unit inside the building, a cylinder out of the plant room) gets an orange frame and a warning. <i>Concept</i> places units from the schematic. <b>Building</b> (toolbar): <i>House</i> (the default) or <i>Commercial building</i> — flat roof with a parapet, 4 m storey, offices, a bigger plant room, cooling towers, air-cooled chillers and heat pumps on the roof. <b>Pipes</b> (toolbar): <i>In the walls</i> takes each pipe and cable from its nozzle across to the nearest wall, runs it inside the walls (outer walls and the plant-room wall) under the ceiling or above the skirting, and out again beside the other part — the part inside a wall shows see-through; <i>Exposed</i> runs them on the surface. Pipes and wires run with right-angle bends and are routed so they never run along each other or touch where they cross — they pass over or under instead; overlapping parts and pipes through parts are outlined in red. <b>Flow arrows</b> (Show menu) sends dots along a pipe or wire only while the simulation has something flowing through it, the way it flows — as the schematic shows; with the simulation stopped nothing moves. Drag to orbit, right-drag or <kbd>Shift</kbd>+drag to pan, wheel or pinch to zoom.</p>
 <h3>Air chart</h3><p>Shows the heat pump’s output and COP against outdoor air temperature, with the temperature range of the chosen climate shaded.</p>
 <h3>Shortcuts</h3><p><kbd>R</kbd> rotate · <kbd>F</kbd> mirror · <kbd>Del</kbd> delete · arrows nudge (<kbd>Shift</kbd> ×5) · <kbd>+</kbd> <kbd>−</kbd> zoom · <kbd>0</kbd> fit · <kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> undo / redo · <kbd>Ctrl</kbd>+<kbd>S</kbd> / <kbd>Ctrl</kbd>+<kbd>O</kbd> save / open a .json file (or drop one on the page) · <kbd>Space</kbd> simulation play / pause · <kbd>\</kbd> hide / show both side panels · <kbd>Esc</kbd> cancel · <kbd>F1</kbd> guide</p>`;
 m.querySelector('#hlX').onclick=()=>m.style.display='none';m.onclick=e=>{if(e.target===m)m.style.display='none';};}

/* ---------- new drawing ---------- */
function fileNew(skip){ if(skip!==true&&S.units.length&&!confirm('Clear the canvas and start an empty drawing?'))return; if(liveOn())liveStop(); S=blank();S.name='';resetHistory();clearSel();renderAll();fitView2D(); }

/* ---------- save / open a drawing as a .json file ---------- */
const FILE_MAX=2*1024*1024, FILE_UNITS=500, FILE_PIPES=1500;
/* The saved file uses readable names; the app keeps short keys inside. Keep this table in step with hvacdesign/constants.py. */
const FILE_RATING={cap:'heat_output_kw_at_7c',sb:'standby_power_w',pw:'electric_power_kw',sbp:'pump_standby_power_w',
  kwh:'storage_capacity_kwh',gauge:'show_gauge',loss:'standing_loss_kwh_per_24h',chg:'max_charge_power_kw',dis:'max_discharge_power_kw',hys:'hysteresis_k',sensor:'sensor_height_percent',
  kwp:'peak_power_kwp',bkwh:'battery_capacity_kwh',bkwc:'battery_max_charge_power_kw',bkwd:'battery_max_discharge_power_kw',bmin:'battery_min_charge_percent',bmax:'battery_max_charge_percent',bini:'battery_initial_charge_percent',gchg:'charge_from_grid_when_cheap',gprice:'grid_charge_price_limit_per_kwh',
  cpw:'converter_rated_power_kw',ceff:'converter_efficiency_percent',gimp:'grid_import_capacity_kw',gexp:'grid_export_limit_kw',pbuy:'buy_price_per_kwh',psell:'sell_price_per_kwh',pcheap:'cheap_buy_price_per_kwh',chfrom:'cheap_period_from_hour',chto:'cheap_period_to_hour',
  use:'building_use_kwh_per_day',sell:'pv_surplus_use',kind:'draw_off_profile',
  ua:'building_heat_loss_kw_per_k',room:'room_setpoint_c',fmax:'flow_temp_at_design_outdoor_c',fmin:'flow_temp_when_mild_c'};
const FILE_VALUE={sell:{bat:'charge_battery_first',sell:'sell_first',never:'never_sell'}};
const FILE_MEDIUM={w:'water',p:'ac_power',d:'dc_power'};
const inv=o=>Object.keys(o).reduce((a,k)=>(a[o[k]]=k,a),{});
function toFileFormat(s){
  const R=FILE_RATING; 
  return {format:'hvac-design-drawing',version:3,name:s.name||'',
    units:s.units.map(u=>{const o={id:u.id,type:u.type,name:u.name,x:u.x,y:u.y,rotation_deg:u.rot||0,mirrored:!!u.mir};
      if(u.w) o.width=u.w; if(u.h) o.height=u.h;
      o.ratings={}; Object.keys(u.s||{}).forEach(k=>{const v=u.s[k]; o.ratings[R[k]||k]=(FILE_VALUE[k]&&FILE_VALUE[k][v])||v;}); return o;}),
    pipes:s.pipes.map(p=>({id:p.id,from:{unit:p.a.u,port:p.a.p},to:{unit:p.b.u,port:p.b.p},medium:FILE_MEDIUM[p.f]||p.f})),
    next_unit_number:s.uid,next_pipe_number:s.pid};
}
function fromFileFormat(f){
  if(f.version>3) throw new Error('This drawing comes from a newer version of HVAC Design.');
  if(!Array.isArray(f.units)||!Array.isArray(f.pipes)) throw new Error('This file is not a drawing (it needs “units” and “pipes”).');
  const R=inv(FILE_RATING),M=inv(FILE_MEDIUM),isO=x=>x&&typeof x==='object'&&!Array.isArray(x);
  return {v:2,name:f.name,uid:f.next_unit_number,pid:f.next_pipe_number,
    units:f.units.map(u=>{if(!isO(u))return null; const c={id:u.id,type:u.type,name:u.name,x:u.x,y:u.y,rot:u.rotation_deg,mir:u.mirrored?1:0,w:u.width,h:u.height,s:{}};
      if(isO(u.ratings)) Object.keys(u.ratings).forEach(k=>{const sk=R[k]||k,v=u.ratings[k]; c.s[sk]=(FILE_VALUE[sk]&&inv(FILE_VALUE[sk])[v])||v;}); return c;}),
    pipes:f.pipes.map(p=>isO(p)&&isO(p.from)&&isO(p.to)?{id:p.id,a:{u:p.from.unit,p:p.from.port},b:{u:p.to.unit,p:p.to.port},f:M[p.medium]||p.medium}:null)};
}
function fileSlug(){return (S.name||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'hvac-design';}
function fileSave(){
  const a=document.createElement('a'); a.download=fileSlug()+'.json';
  a.href=URL.createObjectURL(new Blob([JSON.stringify(toFileFormat(S),null,2)+'\n'],{type:'application/json'}));
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  toast('Saved '+a.download,true);
}
function fileOpen(){const i=$('#fileIn'); if(i) i.click();}
/* A file is untrusted input: keep only what the app knows, and report what it dropped. */
function cleanDrawing(raw){
  let d=raw;
  if(d&&typeof d==='object'&&!Array.isArray(d)&&d.data&&!d.units) d=d.data;          // an automatic backup wrapper
  if(d&&typeof d==='object'&&!Array.isArray(d)&&d.version!==undefined) d=fromFileFormat(d);   // readable names (version 3)
  if(!d||typeof d!=='object'||!Array.isArray(d.units)||!Array.isArray(d.pipes)) throw new Error('This file is not a drawing (it needs “units” and “pipes”).');
  if(d.v>2) throw new Error('This drawing comes from a newer version of HVAC Design.');
  if(d.units.length>FILE_UNITS||d.pipes.length>FILE_PIPES) throw new Error('This drawing is too large.');
  d=migrate(JSON.parse(JSON.stringify(d)));
  const out=blank(), fin=x=>typeof x==='number'&&isFinite(x)&&Math.abs(x)<=1e6, by=new Map(); let skipped=0;
  out.name=typeof d.name==='string'?d.name.slice(0,80):'';
  d.units.forEach(u=>{
    if(!u||typeof u!=='object'||typeof u.id!=='string'||!/^[\w.-]{1,40}$/.test(u.id)||by.has(u.id)||!EQ_BY_ID[u.type]||!fin(u.x)||!fin(u.y)){skipped++;return;}
    const c={id:u.id,type:u.type,name:String(u.name==null?EQ_BY_ID[u.type].name:u.name).slice(0,80),x:u.x,y:u.y,rot:fin(u.rot)?u.rot:0,mir:u.mir?1:0,s:{}};
    if(fin(u.w)&&u.w>0) c.w=u.w; if(fin(u.h)&&u.h>0) c.h=u.h;
    if(u.s&&typeof u.s==='object') Object.keys(u.s).forEach(k=>{const v=u.s[k]; if(/^\w{1,12}$/.test(k)&&(fin(v)||typeof v==='boolean'||(typeof v==='string'&&v.length<=40))) c.s[k]=v;});
    by.set(c.id,c); out.units.push(c);
  });
  const pids=new Set();
  d.pipes.forEach(p=>{
    const ua=p&&p.a&&by.get(p.a.u), ub=p&&p.b&&by.get(p.b.u); if(!ua||!ub){skipped++;return;}
    const pa=findPort(ua,p.a.p), pb=findPort(ub,p.b.p); if(!pa||!pb||pa.fluid!==pb.fluid||(ua===ub&&pa.id===pb.id)){skipped++;return;}
    let id=typeof p.id==='string'&&/^[\w.-]{1,40}$/.test(p.id)&&!pids.has(p.id)?p.id:null; if(!id){let i=1;while(pids.has('e'+i))i++;id='e'+i;}
    pids.add(id); out.pipes.push({id,a:{u:ua.id,p:pa.id},b:{u:ub.id,p:pb.id},f:FLUIDS[p.f]?p.f:pa.fluid});
  });
  out.uid=Math.max(1,Math.floor(num(d.uid,1))); out.pid=Math.max(1,Math.floor(num(d.pid,1)),out.pipes.length+1);
  return {d:out,skipped};
}
function fileOpenFrom(file){
  if(!file) return;
  if(file.size>FILE_MAX){toast('That file is too large for a drawing (over 2 MB).');return;}
  const fr=new FileReader();
  fr.onerror=()=>toast('Could not read that file.');
  fr.onload=()=>{
    let raw; try{raw=JSON.parse(fr.result);}catch(e){toast('That file is not valid JSON.');return;}
    let r; try{r=cleanDrawing(raw);}catch(e){toast(e.message);return;}
    if(liveOn()) liveStop();
    S=r.d; clearSel(); PEND=null; commit();                       // a history step: Ctrl+Z brings the old drawing back
    renderAll(); fitView2D();
    toast('Opened “'+(S.name||file.name)+'”'+(r.skipped?' · skipped '+r.skipped+' unusable item'+(r.skipped>1?'s':''):''),true);
  };
  fr.readAsText(file);
}
function initFileIO(){
  const inp=$('#fileIn'); inp.onchange=()=>{fileOpenFrom(inp.files[0]);inp.value='';};
  const has=e=>e.dataTransfer&&Array.from(e.dataTransfer.types||[]).includes('Files'); let depth=0;
  addEventListener('dragenter',e=>{if(!has(e))return;e.preventDefault();depth++;document.body.classList.add('dropping');});
  addEventListener('dragover',e=>{if(!has(e))return;e.preventDefault();e.dataTransfer.dropEffect='copy';});
  addEventListener('dragleave',e=>{if(!has(e))return;if(--depth<=0){depth=0;document.body.classList.remove('dropping');}});
  addEventListener('drop',e=>{if(!has(e))return;e.preventDefault();depth=0;document.body.classList.remove('dropping');fileOpenFrom(e.dataTransfer.files[0]);});
}

/* ---------- unit results: the design calculation as a table ---------- */
function openCalc(){
  const m=$('#calcPanel'); m.style.display='flex'; const box=m.querySelector('.modal');
  const draw=()=>{const ps=psyOf(),R=runCalc();
    let rows='';R.rows.forEach(r=>{rows+=`<tr class="sepr"><td style="width:300px"><b>${esc(r.name)}</b><br><span class="small muted mono">${esc(r.id)}</span></td><td style="width:270px">${r.specs.map(([l,v,u])=>`${l} <span class="mono">${fmtRes(v,v%1?1:0)}</span> ${u}`).join('<br>')}</td><td class="res">${r.res.map(([l,v,u,d])=>`${l} <b>${fmtRes(v,d)}</b> ${u}`).join('<br>')}</td></tr>`;});
    box.innerHTML=`<button class="x" id="calcX">×</button><h3>Unit results · steady state</h3>
    <div class="row"><label class="c" style="margin:0"><input type="checkbox" id="calcOn" ${ps.on?'checked':''}> Solve the air path and unit loads</label><button class="btn" id="calcCsv">Download CSV</button></div>
    <div class="row">Outdoor air <input type="number" id="psT" value="${ps.T}" style="width:56px"> °C <input type="number" id="psRH" value="${ps.RH}" style="width:56px"> %RH · Airflow <input type="number" id="psQ" value="${ps.flow}" style="width:70px"> m³/h · Atmospheric pressure <input type="number" id="psP" value="${ps.P}" step="any" style="width:76px"> kPa</div>
    ${ps.on?`<table class="tb" style="margin-top:6px"><tr><th>Equipment</th><th>Specs &amp; design values</th><th>Results</th></tr>${rows}</table>`:'<p class="small muted" style="margin-top:12px">Solving is off. Tick the first box above to compute loads and power from the schematic.</p>'}
    <p class="small muted" style="margin-top:12px">Set per-unit ratings in the Inspect tab. Coil water flow follows from its water ΔT, a plant’s load is the sum of the coils on its loop, and its power is load ÷ COP.</p>`;
    const g=id=>box.querySelector('#'+id);
    g('calcX').onclick=()=>m.style.display='none';
    g('calcOn').onchange=e=>{ps.on=e.target.checked;changed();draw();};
    g('psT').onchange=e=>{ps.T=num(e.target.value,32);changed();draw();};g('psRH').onchange=e=>{ps.RH=num(e.target.value,60);changed();draw();};
    g('psQ').onchange=e=>{ps.flow=num(e.target.value,3000);changed();draw();};g('psP').onchange=e=>{ps.P=num(e.target.value,101.325);changed();draw();};
    g('calcCsv').onclick=()=>{const R2=runCalc();let csv='Equipment,ID,Specs,Results\n';R2.rows.forEach(r=>{csv+=`"${r.name}",${r.id},"${r.specs.map(s=>s[0]+' '+s[1]+' '+s[2]).join('; ')}","${r.res.map(s=>s[0]+' '+fmtRes(s[1],s[3])+' '+s[2]).join('; ')}"\n`;});
      const a=document.createElement('a'); a.download='unit-results.csv'; a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'})); a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000);};};
  draw(); m.onclick=e=>{if(e.target===m)m.style.display='none';};
}
