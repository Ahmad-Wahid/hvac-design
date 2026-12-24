/* Buried ice tank: what the simulation shows of it. The heat balance itself is in live.js (LV_ICE_..., liveSim); this file has the badges on the parts, the tile, the charts,
   the day summary, the CSV columns and the gauge in 3D; and the same for the natural cooling box (tr[i].nc[n]: q cooling and d what the house asks, kW; cq, cd the same per floor). A tank's minute (tr[i].ice[n]) is {T water °C, Tb brine to the heat pump °C, f share of ice, blk heat pump stopped, abs, soil, ext kW, col kW per absorber}. */
const LV_ICE_COL='#2b8fd6',lvIceCol=f=>f>=LV_ICE_BACK?'#c0281c':f>=.75?'#d98a00':LV_ICE_COL;
const lvIceTxt=x=>x.f>0?`${lvf(x.f*100,0)} % ICE`:`WATER ${lvf(x.T)} °C`;
function lvIceBadges(M,B){
  const tr=LIVE.tr,f=lvf;
  (M.ices||[]).forEach((I,n)=>{
    B.push({uid:I.id,at:i=>{const x=tr[i].ice[n]; if(!I.hps.length) return ['NOT CONNECTED','#b3bcc9','pipe it to a water-to-water heat pump through a pump',false];
      return [x.blk?`${lvIceTxt(x)} · STOP`:lvIceTxt(x),lvIceCol(x.f),`${x.ext>0?`brine ${f(x.Tb)} °C · `:''}heat pump −${f(x.ext)} · absorber +${f(x.abs)} · soil ${x.soil<0?'−':'+'}${f(Math.abs(x.soil))}${x.cool>0?` · house +${f(x.cool)}`:''} kW`,x.ext>0||x.abs>0||x.cool>0];}});
    I.cols.forEach((c,j)=>B.push({uid:c.id,at:i=>{const q=tr[i].ice[n].col[j]; return q>0?[`${f(q)} kW`,'#1a9a4a',tr[i].ice[n].dir>0?`feeds the heat pump directly at ${f(tr[i].ice[n].Tb)} °C`:'warms the ice tank',true]:['OFF','#8a96a6',tr[i].ice[n].hold?'paused: keeps the ice for summer':tr[i].ice[n].T>=LV_ICE_TMAX?'the tank is warm enough':'no heat to collect',false];}})); });
  (M.ncs||[]).forEach((b,n)=>B.push({uid:b.id,at:i=>{const x=tr[i].nc[n]; if(!b.ok) return ['NOT CONNECTED','#b3bcc9','pipe it to an ice tank and to underfloor loops, each through a pump',false];
    if(x.q>0.005) return [`COOLING ${f(x.q)} kW`,LV_ICE_COL,`floor water ${LV_NC_T} °C${x.q<x.d-.05?` · asks ${f(x.d)} kW`:''} · compressor not needed`,true];
    return ['OFF','#8a96a6',x.d>0?`asks ${f(x.d)} kW · tank ${f(tr[i].ice[b.ice].T)} °C is too warm`:LIVE.sum.ices[b.ice].rm<LV_NC_ON?'heating season':'the house is cool enough',false];}}));
}
const lvIceOn=M=>!!(M.ices&&M.ices.length),lvNcOn=M=>!!(M.ncs&&M.ncs.some(b=>b.ok));
LV_TILES.push({id:'kIce',group:'storage',label:'Ice tank',unit:'',show:M=>lvIceOn(M)&&!M.power,
  update:(M,P,i)=>{const X=LIVE.tr[i].ice; if(!X||!X.length) return; const n=X.reduce((b,x,k)=>x.f>X[b].f?k:b,0),x=X[n];      // several tanks: the one with the most ice
    lvSet('kIce',lvf(x.f*100,0)+' %',x.blk?'frozen, heat pump off':`ice · water ${lvf(x.T)} °C`,lvIceCol(x.f));}});
LV_CHARTS.push(
  {id:'hIce',group:'storage',title:'Ice in the tank  %',label:'Ice tank: share of ice',show:M=>lvIceOn(M)&&!M.power,
   draw:c=>{const {p,M,tr}=c,Y=v=>p.y0+p.h*(1-v/125); c.axis(Y,100,[0,50,100]);
     c.line(tr.map(()=>LV_ICE_MAX*100),Y,'#c0281c',1,[4,3]);
     M.ices.forEach((I,n)=>{ if(n===0) c.area(tr.map(r=>r.ice[n].f*100),Y,'rgba(43,143,214,.28)',LV_ICE_COL); else c.line(tr.map(r=>r.ice[n].f*100),Y,lvCol(n),1.6); });
     c.leg([['ice',LV_ICE_COL],[`stop at ${LV_ICE_MAX*100} %`,'#c0281c']],128);}},
  {id:'hIceT',group:'storage',title:'Ice tank  °C',label:'Ice tank: water and brine temperature',show:M=>lvIceOn(M)&&!M.power,
   draw:c=>{const {p,M,tr}=c,all=tr.flatMap(r=>r.ice.flatMap(x=>[x.T,x.Tb])),hi=Math.max(5,Math.ceil(Math.max(...all)/5)*5),lo=Math.min(-5,Math.floor(Math.min(...all)/5)*5),Y=v=>p.y0+p.h*(1-(v-lo)/((hi-lo)*1.2)); c.axis(Y,hi,[lo,0,hi]);
     c.line(tr.map(()=>0),Y,'#c9d1dc',1,[4,3]);
     M.ices.forEach((I,n)=>{c.line(tr.map(r=>r.ice[n].Tb),Y,n?lvCol(n):'#7d52d8',1.5,n?[4,3]:undefined); c.line(tr.map(r=>r.ice[n].T),Y,n?lvCol(n):'#e07c10',1.5);}); c.leg([['water','#e07c10'],['brine to the heat pump','#7d52d8']],128);}},
  {id:'hIceQ',group:'storage',title:'Ice tank heat  kW',label:'Ice tank: heat in and out',show:M=>lvIceOn(M)&&!M.power,
   draw:c=>{const {p,tr}=c,s=k=>tr.map(r=>r.ice.reduce((a,x)=>a+x[k],0)),ab=s('abs'),so=s('soil').map(v=>Math.max(0,v)),ex=s('ext'),dr=c.M.ices.some(I=>I.link)?s('dir').map(v=>v||0):null,nc=c.M.ncs&&c.M.ncs.some(b=>b.ok)?tr.map(r=>r.ice.reduce((a,x)=>a+(x.cool||0),0)):null,top=Math.max(2,Math.ceil(Math.max(...ab,...ex,...(nc||[0]),...(dr||[0]))*1.15)),Y=v=>p.y0+p.h*(1-v/top); c.axis(Y,top);
     c.area(ab,Y,'rgba(240,170,20,.30)','#d98a00'); c.line(so,Y,'#8a6d3b',1.3); c.line(ex,Y,LV_ICE_COL,1.6); if(nc) c.line(nc,Y,'#c0281c',1.5); if(dr) c.line(dr,Y,'#7d52d8',1.5,[4,3]); c.leg([['absorber','#d98a00'],['soil','#8a6d3b'],...(nc?[['from the house','#c0281c']]:[]),...(dr?[['absorber to heat pump','#7d52d8']]:[]),['heat pump takes',LV_ICE_COL]],128);}},
  {id:'hNc',group:'loads',title:'Cooling from the ice  kW',label:'Cooling from the ice tank',show:M=>lvNcOn(M)&&!M.power,
   draw:c=>{const {p,tr}=c,s=k=>tr.map(r=>r.nc.reduce((a,x)=>a+x[k],0)),q=s('q'),d=s('d'),top=Math.max(1,Math.ceil(Math.max(...d)*1.15)),Y=v=>p.y0+p.h*(1-v/top); c.axis(Y,top);
     c.area(q,Y,'rgba(43,143,214,.28)',LV_ICE_COL); c.line(d,Y,'#173b72',1.3,[4,3]); c.leg([['cooling',LV_ICE_COL],['house asks','#173b72']],128);}}
);
LV_TILES.push({id:'kNc',group:'loads',label:'Ice cooling',unit:'kW',show:M=>lvNcOn(M)&&!M.power,
  update:(M,P,i)=>{const X=LIVE.tr[i].nc,q=X.reduce((a,x)=>a+x.q,0),d=X.reduce((a,x)=>a+x.d,0); lvSet('kNc',lvf(q,2),d>q+.05?`asks ${lvf(d,2)} kW`:q>0?'pumps only':'off',q>0?LV_ICE_COL:'');}});
function lvNcSummary(){
  const s=LIVE.sum,f=lvf; if(!s||s.nc===undefined) return ''; const warm=LIVE.sum.ices.some(x=>!x.cw);
  return `<h3 style="margin-top:10px">Cooling from the ice</h3><div class="sg"><div><b>${f(s.nc,1)} of ${f(s.ncd,1)} kWh</b><span>cooling delivered of what the house asked</span></div><div><b>${f(s.ncp,2)} kWh</b><span>electricity of the pumps while cooling</span></div></div>${s.ncd>.05&&warm&&s.nc<s.ncd*.9?`<p class="lw">⚠ The tank reached ${LV_NC_TMAX} °C, too warm to cool: start with more ice or use a larger tank.</p>`:''}`;
}
function lvNcCsv(add,nm,R){ const tr=LIVE.tr; (LIVE.model.ncs||[]).forEach((b,n)=>{const p=nm(b.id); add(p+'_cooling_kw',i=>R(tr[i].nc[n].q,4)); add(p+'_cooling_asked_kw',i=>R(tr[i].nc[n].d,4));}); }
function lvIceSummary(){
  const s=LIVE.sum,f=lvf; if(!s||!s.ices||!s.ices.length) return ''; const st=(q,T)=>q>0?f(q*100,0)+' % ice':f(T)+' °C water';
  return s.ices.map(x=>{const u=unit(x.id),T0=lvIceT(x.E0,x.vol); return `<h3 style="margin-top:10px">${esc(u?u.name:'Ice tank')}</h3><div class="sg"><div><b>${st(x.f0,T0)} → ${st(x.f1,x.T1)}</b><span>start and end of the day · ${f(x.vol,0)} m³</span></div><div><b>${f(x.ext,1)} kWh</b><span>taken by the heat pump${x.Tbmin!=null?' · coldest brine '+f(x.Tbmin)+' °C':''}</span></div><div><b>${f(x.abs,1)} kWh</b><span>from the absorber · ${f(x.soil,1)} from the soil</span></div>${x.dir!==undefined?`<div><b>${f(x.dir,1)} kWh</b><span>from the absorber straight to the heat pump</span></div>`:''}${s.qel>0.05?`<div><b>${f(s.qel,1)} kWh</b><span>heat from the electric backup</span></div>`:''}</div>${x.offH>0?`<p class="lw">⚠ The tank was ${LV_ICE_MAX*100} % ice, so the heat pump stopped for ${f(x.offH,1)} h: try a larger tank or absorber.</p>`:''}`;}).join('');
}
function lvIceCsv(add,nm,R){
  const tr=LIVE.tr; (LIVE.model.ices||[]).forEach((I,n)=>{const p=nm(I.id); add(p+'_ice_pct',i=>R(tr[i].ice[n].f*100,2)); add(p+'_water_c',i=>R(tr[i].ice[n].T,2)); add(p+'_brine_c',i=>R(tr[i].ice[n].Tb,2)); add(p+'_absorber_kw',i=>R(tr[i].ice[n].abs,4)); add(p+'_soil_kw',i=>R(tr[i].ice[n].soil,4)); add(p+'_extracted_kw',i=>R(tr[i].ice[n].ext,4)); if(I.link) add(p+'_absorber_direct_kw',i=>R(tr[i].ice[n].dir,4));});
}
