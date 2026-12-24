/* Several days: a week, a month or a year.
   Each day is the same 24 h simulation as the single day (liveSim, livePv, lvCoolAir), run with that day's weather. The weather changes from day to day:
   a drifting offset around the climate's temperature (and, for a year, a seasonal swing of ±10 K, coldest in mid-January). The sun profile and the mains
   water temperature follow the nearest climate to the day's mean. A day starts from its own warm-up, so heat does not carry over from one day to the next,
   except in a buried ice tank: each day starts with the ice the day before left (LIVE.iceAt). A year runs twice, so that it starts with the ice it ends with.
   Only each day's totals are kept (a few numbers), never its 1440 minutes, so a year stays small. The browser engine runs these; the Python engine is for one day.
   The summary adds up the period, with a daily table, and a chart you can zoom and scroll. Click a table row to play that day. */
const LV_PERIODS=[[1,'1 day'],[7,'7 days'],[30,'30 days'],[365,'A year']];
const LV_KEYS=[['cold',-4],['winter',3],['mild',10],['summer',23]];
/* weather for n days: [{T: mean temperature, key: nearest climate, off: offset from that climate}]; a week or a month starts on the chosen climate as it is */
function lvPerWeather(n,climate){
  let s=1234567; const rnd=()=>{s=(s*1664525+1013904223)>>>0; return s/4294967296;},gauss=()=>{let a=0;for(let i=0;i<6;i++)a+=rnd();return (a-3)*1.41;};
  const C=LV_CLIMATES[climate],out=[]; let ar=0;
  for(let d=0;d<n;d++){
    if(d>0) ar=.75*ar+gauss()*2;
    const season=n>=300?-10*Math.cos(2*Math.PI*(d-15)/365):0,T=C.m+season+(d?ar:0);
    let key=LV_KEYS[0][0],best=1e9; LV_KEYS.forEach(([k,m])=>{const e=Math.abs(m-T); if(e<best){best=e;key=k;}});
    out.push({T,key,off:T-LV_CLIMATES[key].m}); }
  return out;
}
let lvPerReq=0;
async function lvRunPeriod(n){
  const id=++lvPerReq,M=liveModel(); if(!M.ok){ toast('The simulation needs a complete system — '+M.why); return; }
  const P=LIVE.params,keep={c:P.climate,o:LIVE.dayOff||0,i:LIVE.iceAt||null},ice=!M.power&&(M.ices||[]).length>0,W=lvPerWeather(n,keep.c),days=[],t0=performance.now(),bar=$('#lvPerBar');
  LIVE.periodBusy=true; LIVE.period=n; const status=t=>{ if(bar) bar.textContent=t; };
  const iceNext=()=>Object.fromEntries(LIVE.sum.ices.map(x=>[x.id,{e:x.E1/x.vol,s0:x.s0,blk:x.blk,rm:x.rm,cw:x.cw}]));
  try{
    LIVE.iceAt=null;      // a period starts with the "ice at start" of each tank
    if(ice&&n>=300) for(let d=0;d<n;d++){      // the first run of the year only settles the tank
      if(id!==lvPerReq) return;
      P.climate=W[d].key; LIVE.dayOff=W[d].off; liveSim(M); LIVE.iceAt=iceNext();
      if(d%4===3){ status(`Settling the ice tank, day ${d+1} of ${n}…`); await new Promise(r=>setTimeout(r,0)); } }
    for(let d=0;d<n;d++){
      if(id!==lvPerReq) return;
      P.climate=W[d].key; LIVE.dayOff=W[d].off; const iceAt=LIVE.iceAt;
      const tr=M.power?lvStubDay():liveSim(M),cx=typeof lvCoolAir==='function'?lvCoolAir(M,tr):null,pv=livePv(M,tr,cx),s=M.power?null:LIVE.sum,x=cx?cx.T:null,p=pv&&pv.sum?pv.sum:null;
      days.push({d,T:W[d].T,key:W[d].key,off:W[d].off,tmin:Math.min(...tr.map(r=>r.tout)),tmax:Math.max(...tr.map(r=>r.tout)),
        eel:s?s.eel:0,qc:s?s.qc:0,fuel:s?s.fuel:0,qs:s?s.qs:0,vol:s?s.vol:0,runH:s?s.runH:0,
        cool:x?x.cool:0,coolEl:x?x.chEl+x.pump:0,airEl:x?x.fan+x.heater:0,...(ice?{iceAt:iceAt||null,ice:Math.max(...s.ices.map(q=>q.f1))*100,abs:s.ices.reduce((a,q)=>a+q.abs,0),qel:s.qel,...(s.nc!==undefined?{nc:s.nc}:{})}:{}),gen:p?p.gen:0,imp:p?p.imp:0,exp:p?p.exp:0});
      if(ice) LIVE.iceAt=iceNext();
      if(d%4===3){ status(`Running day ${d+1} of ${n}…`); await new Promise(r=>setTimeout(r,0)); } }
  } finally { P.climate=keep.c; LIVE.dayOff=keep.o; LIVE.iceAt=keep.i; LIVE.periodBusy=false; }
  if(id!==lvPerReq) return;
  LIVE.perDays=days; LIVE.perMs=performance.now()-t0; status('');
  liveRecompute(); lvShowPeriod(n);      // the dock goes back to the chosen day and the table opens
}
const lvPerSum=(days,k)=>k==='ice'?Math.max(...days.map(d=>d.ice||0)):days.reduce((a,d)=>a+(d[k]||0),0);      // ice is a level, not an amount: its "total" is the highest one
function lvShowPeriod(n){
  const days=LIVE.perDays; if(!days||!days.length) return; const f=lvf,sum=k=>lvPerSum(days,k),e=liveSumEl(); e.classList.add('wide');
  const cols=[['eel','Heat system kWh',1],['qc','Heat to tank kWh',1],['fuel','Fuel kWh',1],['qs','Solar heat kWh',1],['ice','Ice at midnight %',1],['abs','Absorber kWh',1],['qel','Backup kWh',1],['nc','Ice cooling kWh',1],['cool','Cooling kWh',1],['coolEl','Cooling el. kWh',1],['gen','PV kWh',1],['imp','Grid import kWh',1]].filter(c=>sum(c[0])>0.005);
  const tot=k=>f(sum(k),k==='cool'||k==='eel'?0:0),N=days.length,tm=sum('T')/N,el=sum('eel')+sum('coolEl')+sum('airEl'),qh=sum('qc'),spf=sum('eel')>0?(sum('qc')-0)/sum('eel'):0;
  const px=lvPerZoom(N);
  e.innerHTML=`<h3>${N} days · period summary</h3><div class="sg">
    <div><b>${f(tm,1)} °C</b><span>mean outdoor · ${f(Math.min(...days.map(d=>d.tmin)),0)}…${f(Math.max(...days.map(d=>d.tmax)),0)} °C</span></div>
    ${sum('eel')>0?`<div><b>${f(sum('eel'),0)} kWh</b><span>heat-system electricity · ${f(sum('eel')/N,1)} per day</span></div>`:''}
    ${sum('qc')>0&&sum('eel')>0?`<div><b>${f(spf,2)}</b><span>period COP (heat to tank ÷ electricity)</span></div>`:''}
    ${sum('fuel')>0?`<div><b>${f(sum('fuel'),0)} kWh</b><span>fuel</span></div>`:''}${sum('qs')>0?`<div><b>${f(sum('qs'),0)} kWh</b><span>solar heat</span></div>`:''}
    ${days[0].iceAt!==undefined?`<div><b>${f(sum('ice'),0)} %</b><span>most ice in the tank, at midnight</span></div><div><b>${f(sum('qel'),0)} kWh</b><span>heat from the electric backup · ${f(sum('qc')>0?sum('qel')/sum('qc')*100:0,0)} % of the heat</span></div>`:''}${sum('nc')>0?`<div><b>${f(sum('nc'),0)} kWh</b><span>cooling from the ice, compressor off</span></div>`:''}
    ${sum('cool')>0?`<div><b>${f(sum('cool'),0)} kWh</b><span>cooling · ${f(sum('coolEl'),0)} kWh electricity</span></div>`:''}${sum('gen')>0?`<div><b>${f(sum('gen'),0)} kWh</b><span>PV generation</span></div>`:''}
    <div><b>${f(sum('vol')/1000,1)} m³</b><span>tap water</span></div></div>
    <div class="small" style="margin-top:10px;display:flex;gap:14px;align-items:center;flex-wrap:wrap"><b>Daily electricity and outdoor temperature</b><label>Zoom <input type="range" id="perZ" min="2" max="40" value="${px}" style="width:110px"></label><span class="muted">scroll sideways</span></div>
    <div id="perChart" style="overflow-x:auto;border:1px solid var(--line2);border-radius:8px;margin-top:4px"></div>
    <div style="max-height:200px;overflow:auto;margin-top:10px;border:1px solid var(--line2);border-radius:8px"><table class="tb" style="width:100%;font-size:11.5px"><tr><th>Day</th><th>Mean °C</th>${cols.map(c=>`<th>${c[1]}</th>`).join('')}</tr>
      ${days.map(d=>`<tr class="perRow" data-d="${d.d}" style="cursor:pointer" title="Play this day"><td>${d.d+1}</td><td>${f(d.T,1)}</td>${cols.map(c=>`<td>${f(d[c[0]],1)}</td>`).join('')}</tr>`).join('')}
      <tr style="font-weight:600"><td>Total</td><td>${f(tm,1)}</td>${cols.map(c=>`<td>${c[0]==='ice'?'max ':''}${f(sum(c[0]),0)}</td>`).join('')}</tr></table></div>
    <p class="small muted">Each day is the 24 h simulation with that day's weather; ${days[0].iceAt!==undefined?`the ice tank starts each day as the day before left it${N>=300?', and the year starts with the ice it ends with':''}. Other heat`:'heat'} does not carry over from one day to the next. Click a day to play it.</p>
    <div class="sb"><button class="lvb" id="perCsv">Daily table CSV</button><button class="lvb" id="perX">Close</button></div>`;
  e.style.display='block'; lvPerChart(px);
  e.querySelector('#perZ').oninput=ev=>lvPerChart(+ev.target.value);
  e.querySelector('#perX').onclick=()=>{e.style.display='none';};
  e.querySelector('#perCsv').onclick=()=>lvPerCsv(cols);
  e.querySelectorAll('.perRow').forEach(r=>r.onclick=()=>{ const d=days[+r.dataset.d]; LIVE.params.climate=d.key; LIVE.dayOff=d.off; LIVE.iceAt=d.iceAt||null; $('#lvClim').value=d.key; e.style.display='none'; liveRecompute(); toast(`Day ${d.d+1}: mean ${f(d.T,1)} °C`,true); });
}
const lvPerZoom=N=>N<=31?20:N<=100?10:3;
function lvPerChart(px){
  const days=LIVE.perDays,N=days.length,host=document.getElementById('perChart'); if(!host) return; const mt=10,mb=22,H=150,ml=34,W=Math.max(300,ml+N*px+8),ph=H-mt-mb;
  const el=days.map(d=>d.eel+d.coolEl+d.airEl),mx=Math.max(1,...el)*1.1,tmin=Math.min(...days.map(d=>d.T))-1,tmax=Math.max(...days.map(d=>d.T))+1,Yt=t=>mt+ph*(1-(t-tmin)/(tmax-tmin||1)),Ye=v=>mt+ph*(1-v/mx),bw=Math.max(1,px-1);
  let g=`<text x="${ml-4}" y="${mt+8}" font-size="9" text-anchor="end" fill="#2b6fd6">${lvf(mx,0)}</text><text x="${ml-4}" y="${mt+ph}" font-size="9" text-anchor="end" fill="#2b6fd6">0 kWh</text>`;
  days.forEach((d,i)=>{ g+=`<rect x="${ml+i*px}" y="${Ye(el[i])}" width="${bw}" height="${mt+ph-Ye(el[i])}" fill="#9db9ea"><title>Day ${i+1}: ${lvf(el[i],1)} kWh, ${lvf(d.T,1)} °C</title></rect>`; });
  g+=`<path d="${days.map((d,i)=>(i?'L':'M')+(ml+i*px+bw/2).toFixed(1)+','+Yt(d.T).toFixed(1)).join(' ')}" fill="none" stroke="#e07c10" stroke-width="1.6"/>`;
  const step=px>=20?1:px>=8?5:px>=3?30:60; for(let i=0;i<N;i+=step) g+=`<text x="${ml+i*px+bw/2}" y="${H-6}" font-size="9" text-anchor="middle" fill="#6b7385">${i+1}</text>`;
  g+=`<text x="${W-4}" y="${mt+8}" font-size="9" text-anchor="end" fill="#e07c10">outdoor ${lvf(tmin+1,0)}…${lvf(tmax-1,0)} °C (line)</text>`;
  host.innerHTML=`<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
function lvPerCsv(cols){
  const days=LIVE.perDays,q=v=>String(v).replace('.',','),hdr=['day','mean_outdoor_c',...cols.map(c=>c[1].replace(/ /g,'_'))].join(';');
  const rows=days.map(d=>[d.d+1,q(d.T.toFixed(2)),...cols.map(c=>q(d[c[0]].toFixed(3)))].join(';'));
  const b=new Blob(['\ufeff'+hdr+'\n'+rows.join('\n')],{type:'text/csv'}),a=document.createElement('a'); a.href=URL.createObjectURL(b); a.download='period-daily.csv'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
/* the Period choice in the dock */
function lvPeriodInit(){
  const sel=document.getElementById('lvPer'); if(!sel||sel.dataset.on) return; sel.dataset.on='1';
  sel.onchange=()=>{ const n=+sel.value; LIVE.perDays=null; const e=$('#liveSum'); if(e&&e.classList.contains('wide')) e.style.display='none';
    if(n===1){ lvPerReq++; LIVE.period=1; LIVE.dayOff=0; LIVE.iceAt=null; $('#lvPerBar').textContent=''; liveRecompute(); return; }
    lvRunPeriod(n); };
}
