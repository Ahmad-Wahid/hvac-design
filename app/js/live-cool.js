/* Live demo, cooling and air. Read from the drawing alongside the heat day (live.js):
   - air systems: parts joined by air ducts (fluid 'a'). Fans move the air; a recovery unit, an earth duct or a solar air heater changes its
     temperature; a cooling coil, air handler or computer-room unit cools it; an electric duct heater warms it.
   - chilled-water loops: chillers and the coils, chilled beams, fan-coils and cold stores on their chilled side (fluid 'c', or water and glycol
     that share pumps and valves). A chiller's condenser side finds its dry cooler or cooling tower, which sets its condensing temperature.
   The day is worked out minute by minute after the heat day, from the same outdoor temperature. It never changes the heat day.
   Every simulated part also gets a badge on the drawing: a pill with what it does this minute and a line under it (lvBadges). */
const LV_RHOCP=1.2*1.006/3600;      // kW per (m³/h · K) for air
const LV_ZONE_T=21, LV_ZONE_RH=50, LV_SUP_T=19;    // room air (the extract side of a recovery unit) and the supply temperature a duct heater holds
const lvNatK=(T,Tr)=>Math.min(1,Math.max(0,(Tr-T)/(Tr-7)));      // a fan-coil rated with 7 °C water gives less with water of T °C, in rooms of Tr °C
const lvLoadKw=(u,h,To,W)=>{const s=simOf(defOf(u)); return Math.max(0,+lvRating(u,'cap')||0)*(s.k==='it'?1:lvTermLoad(h,To))*(W&&s.r==='emit'?lvNatK(W.T,24):1);};      // what a terminal outside the air systems asks for; W = the well or ground loop it is on
const LV_NAT_DT=2;      // K: water from a well or the ground cools air no further than this above its own temperature
function lvCoolModel(role,adj,cold,twoWay,hotSt){
  const R=u=>role(u),liq=p=>['w','c','y'].includes(p.f),fl=(uid,pid)=>{const u=unit(uid),q=u&&findPort(u,pid);return q?q.fluid:'';};
  /* air systems: everything joined by air ducts */
  const aadj={}; S.units.forEach(u=>aadj[u.id]=[]);
  S.pipes.forEach(p=>{if(p.f==='a'&&aadj[p.a.u]&&aadj[p.b.u]){aadj[p.a.u].push({to:p.b.u,pipe:p.id});aadj[p.b.u].push({to:p.a.u,pipe:p.id});}});
  const seenA=new Set(),comps=[];
  S.units.forEach(u0=>{ if(seenA.has(u0.id)||!aadj[u0.id].length) return; const ids=[u0.id],pipes=new Set(); seenA.add(u0.id);
    for(let i=0;i<ids.length;i++) aadj[ids[i]].forEach(e=>{pipes.add(e.pipe); if(!seenA.has(e.to)){seenA.add(e.to);ids.push(e.to);}});
    const us=ids.map(unit),of=r=>us.filter(u=>R(u)===r),coils=of('coil'),fans=of('fan');
    if(!fans.length&&!coils.length&&!of('arec').length&&!of('ahuc').length&&!of('doas').length) return;
    const racks=of('cload').filter(u=>simOf(defOf(u)).k==='it'),crah=coils.find(u=>simOf(defOf(u)).k==='crah');
    const itKw=racks.reduce((a,u)=>a+Math.max(0,+lvRating(u,'cap')||0),0);
    const ahus=of('ahuc'),com=of('doas').length>0||(ahus.length>0&&us.some(comZone)),V=ahus.length?Math.max(100,+lvRating(ahus[0],'flow')||5000):fans.length?Math.max(...fans.map(u=>specVal(u,'flow',psyOf().flow))):crah?Math.max(500,itKw*3600/(1.2*1.006*12)):psyOf().flow;     // a computer-room unit moves enough air for a 12 K rise over the racks
    comps.push({com,ids,pipes:[...pipes],ahus,fans,recs:of('arec'),ducts:of('aduct'),heats:of('aheat'),coils,racks,zones:of('zone'),mix:us.find(returnsRoomAir)||null,V,itKw,crah:!!crah,run24:racks.length>0});});
  /* chilled loops: from each chiller's chilled nozzles, through pumps, valves, fittings and cold stores, to the cooling loads */
  const pass=LV_PASS.concat('store','cstore'),loops=[],inLoop={};
  /* the heating side of a changeover terminal: from each heated store, through pumps and valves, up to the tee where the two circuits join */
  const hotN=new Set(hotSt),hotP=new Set(); { const q=[...hotSt]; while(q.length) adj[q.shift()].forEach(e=>{ e.pipes.forEach(x=>hotP.add(x)); if(hotN.has(e.to)||!LV_PASS.includes(R(unit(e.to)))||new Set(adj[e.to].map(x=>x.to)).size>2) return; hotN.add(e.to); q.push(e.to); }); }
  S.units.filter(u=>R(u)==='chill').forEach(c=>{
    let L=inLoop[c.id]; if(!L){L={chillers:[],pumps:new Set(),stores:new Set(),loads:new Set(),pipes:new Set()};loops.push(L);}
    if(!L.chillers.includes(c)) L.chillers.push(c); inLoop[c.id]=L;      // the walk from an earlier chiller may have met this one already
    const q=[],seen=new Set([c.id,...hotN]),side=f=>adj[c.id].filter(e=>{const p=pipeById(e.pipe); return liq(p)&&((p.a.u===c.id&&fl(c.id,p.a.p)===f)||(p.b.u===c.id&&fl(c.id,p.b.p)===f));});
    side('c').forEach(e=>{e.pipes.forEach(x=>L.pipes.add(x)); const o=e.to; if(!seen.has(o)){seen.add(o);q.push(o);}});
    while(q.length){ const id=q.shift(),u=unit(id),r=R(u);
      if(r==='chill'){ if(!L.chillers.includes(u)){L.chillers.push(u);inLoop[id]=L;} continue; }
      if(r==='mover') L.pumps.add(id); else if(r==='store'||r==='cstore') L.stores.add(id); else if(['coil','cload','emit','ahuc','doas','term'].includes(r)){L.loads.add(id); continue;}
      if(!pass.includes(r)) continue;
      adj[id].forEach(e=>{const p=pipeById(e.pipe); if(!p||!liq(p)) return; e.pipes.forEach(x=>hotP.has(x)||L.pipes.add(x)); if(!seen.has(e.to)&&!(hotSt.size&&R(unit(e.to))==='emit'&&!cold.has(e.to))){seen.add(e.to);q.push(e.to);}});}
    /* the condenser side: a dry cooler or tower, and the pumps on the way */
    const cq=[],cs=new Set([c.id]); c.cpumps=[]; c.rej=null; c.cpipes=[];
    side('w').forEach(e=>{c.cpipes.push(...e.pipes); const o=e.to; if(!cs.has(o)){cs.add(o);cq.push(o);}});
    while(cq.length){ const id=cq.shift(),u=unit(id),r=R(u); if(r==='rej'){c.rej=c.rej||u;continue;} if(r==='mover') c.cpumps.push(id); if(!LV_PASS.includes(r)) continue;
      adj[id].forEach(e=>{const p=pipeById(e.pipe); if(!p||!liq(p)) return; c.cpipes.push(...e.pipes); if(!cs.has(e.to)){cs.add(e.to);cq.push(e.to);}});}
    /* the condenser water needs a way out and a way back: both condenser nozzles must reach a cooler, or another part that takes the heat */
    const way=E=>{const s=new Set([c.id]),Q=E.map(e=>e.to); while(Q.length){const id=Q.shift(); if(s.has(id)) continue; s.add(id); const r=R(unit(id)); if(LV_PASS.includes(r)) adj[id].forEach(e=>{const p=pipeById(e.pipe); if(p&&liq(p)) Q.push(e.to);}); else if(r!=='chill') return true;} return false;};
    const at=pid=>side('w').filter(e=>{const p=pipeById(e.pipe); return (p.a.u===c.id&&p.a.p===pid)||(p.b.u===c.id&&p.b.p===pid);}); c.sink=way(at('cw_out'))&&way(at('cw_in'));
  });
  /* pumps behind a hydraulic decoupler are secondary pumps: from its right-hand nozzles to the loads */
  loops.forEach(L=>{ L.sec=new Set(); L.dec=[]; const seen=new Set(); S.pipes.filter(p=>L.pipes.has(p.id)).forEach(p=>[p.a,p.b].forEach(e=>{const u=unit(e.u); if(simOf(defOf(u)).k==='decoup'&&!L.dec.includes(e.u)) L.dec.push(e.u);}));
    const q=[]; L.dec.forEach(id=>adj[id].forEach(e=>{ const p=pipeById(e.pipe); if([p.a,p.b].some(z=>z.u===id&&/^s/.test(z.p))) q.push(e.to); }));
    while(q.length){ const id=q.shift(); if(seen.has(id)||L.dec.includes(id)) continue; seen.add(id); const r=R(unit(id)); if(r==='mover') L.sec.add(id); if(pass.includes(r)) adj[id].forEach(e=>q.push(e.to)); } });
  const lp=loops.map(L=>({sec:[...L.sec],dec:L.dec,chillers:L.chillers,pumps:[...L.pumps],stores:[...L.stores],loads:[...L.loads],pipes:[...L.pipes]}));
  /* split and VRF systems: an outdoor unit and the indoor units on its refrigerant pipes. They have no water loop; each indoor unit asks for its room's cooling load. */
  S.units.filter(u=>R(u)==='odu').forEach(o=>{ const seen=new Set([o.id]),q=[o.id],idus=[],pipes=[]; o.cpumps=[]; o.rej=null; o.cpipes=[]; const units=[];
    while(q.length){ const id=q.shift(); adj[id].forEach(e=>{ const p=pipeById(e.pipe); if(!p||p.f!=='r') return; pipes.push(...e.pipes); if(seen.has(e.to)) return; seen.add(e.to); const t=unit(e.to),r=R(t); if(r==='idu') idus.push(t); else units.push(e.to); if(r!=='odu') q.push(e.to); }); }
    lp.push({units,split:true,chillers:[o],pumps:[],stores:[],loads:idus.map(u=>u.id),pipes:[...new Set(pipes)]}); });
  /* a water-cooled chiller whose condenser is not piped both ways to a cooler cannot run; a loop with only such chillers has no cold for its coils */
  const idle=c=>(simOf(defOf(c)).k||'water')==='water'&&!c.sink,wl=lp.filter(L=>!L.split),onLoop=new Set(wl.flatMap(L=>L.loads)),live=new Set(wl.filter(L=>!L.chillers.every(idle)).flatMap(L=>L.loads)),dead=new Set([...onLoop].filter(id=>!live.has(id)));
  /* neither has a coil whose chilled side is piped to no chiller. A well, the sea or the ground gives cold as well, as much as its rated output: wells = these sources with their pumps and coils */
  const natural=u=>{const o={src:[],pumps:[],pipes:[]},s=new Set([u.id,...hotN]),Q=[],go=e=>{o.pipes.push(...e.pipes.filter(x=>!hotP.has(x)));Q.push(e.to);}; adj[u.id].forEach(e=>{const p=pipeById(e.pipe); if(p&&liq(p)&&(['cload','emit'].includes(R(u))||[p.a,p.b].some(z=>z.u===u.id&&fl(u.id,z.p)==='c'))) go(e);});
    while(Q.length){const id=Q.shift(); if(s.has(id)) continue; s.add(id); const r=R(unit(id)); if(r==='amb') o.src.push(id); if(r==='mover') o.pumps.push(id); if(pass.includes(r)||r==='amb') adj[id].forEach(e=>{const p=pipeById(e.pipe); if(p&&liq(p)) go(e);});} return o.src.length?o:null;};
  /* a changeover terminal is on two circuits: only the shortest way from each of its pipes to a source belongs to the cold one */
  const natural2=u=>{const o={src:[],pumps:[],pipes:[]}; adj[u.id].forEach(e0=>{const prev={[u.id]:null,[e0.to]:{from:u.id,e:e0}},Q=[e0.to]; while(Q.length){const id=Q.shift(),r=R(unit(id)); if(r==='amb'){o.src.push(id); for(let c=id;prev[c];c=prev[c].from){o.pipes.push(...prev[c].e.pipes); if(R(unit(c))==='mover') o.pumps.push(c);} return;}
      if(LV_PASS.includes(r)) adj[id].forEach(e=>{const p=pipeById(e.pipe); if(p&&liq(p)&&!(e.to in prev)){prev[e.to]={from:id,e};Q.push(e.to);}});}}); return o.src.length?o:null;};
  let wells=[]; S.units.forEach(u=>{ const r=R(u),k=simOf(defOf(u)).k,air=['coil','ahuc','doas'].includes(r); if(!(air||r==='cload'||r==='term'||r==='emit')||live.has(u.id)||k==='rtu'||((r==='emit'||k==='fcu2')&&!cold.has(u.id))) return; const n=twoWay.has(u.id)?natural2(u):natural(u); if(!n){if(air) dead.add(u.id);return;} dead.delete(u.id);
    const same=wells.filter(W=>W.src.some(id=>n.src.includes(id))),W={loads:[u.id],...n}; same.forEach(x=>['src','pumps','pipes','loads'].forEach(k=>W[k].push(...x[k]))); wells=wells.filter(x=>!same.includes(x)).concat(W); });
  wells.forEach(W=>{['src','pumps','pipes','loads'].forEach(k=>W[k]=[...new Set(W[k])]); W.cap=W.src.reduce((a,id)=>a+Math.max(0,+lvRating(unit(id),'cap')||0),0); W.T=Math.max(...W.src.map(id=>simOf(defOf(unit(id))).T));});
  /* a rooftop unit with no chilled water cools with its own compressor: it runs like the outdoor unit of a split system */
  comps.forEach(c=>c.coils.filter(u=>simOf(defOf(u)).k==='rtu'&&!lp.some(L=>L.loads.includes(u.id))).forEach(u=>{ u.cpumps=[]; u.rej=null; u.cpipes=[]; lp.push({units:[],split:true,rtu:true,chillers:[u],pumps:[],stores:[],loads:[],pipes:[]}); }));
  const com=lvComModel(role,lp,wells,twoWay); lp.forEach(L=>{ if(L.split) return; const c=com.plant.find(p=>L.chillers.some(u=>p.net.has(u.id))); L.plant=c?c.u:null; });      // commercial zones, air units, terminals and controls (live-com.js)
  const any=comps.length>0||lp.length>0||wells.length>0||com.any;
  const sig=JSON.stringify([comps.map(c=>[c.ids,c.V,c.itKw,c.ids.map(id=>unit(id).s||{})]),lp.map(L=>[L.chillers.map(c=>[c.id,c.s||{},c.rej&&c.rej.id,c.cpumps,L.split||c.sink]),L.pumps,L.stores.map(id=>unit(id).s||{}),L.loads,L.pipes,L.sec]),[...dead],wells].concat(com.any||com.plant.length?[com.sig,lp.map(L=>L.split?0:L.chillers.map(c=>c.rej&&(c.rej.s||{})))]:[]));
  return {any,comps,loops:lp,com,sig,dead,idle,wells,twoWay,natK:(id,Tr)=>{const W=wells.find(W=>W.loads.includes(id)); return W?lvNatK(W.T,Tr):1;},coldest:id=>{const W=wells.find(W=>W.loads.includes(id)); return W?W.T+LV_NAT_DT:-99;},noCold:id=>!dead.has(id)?'':onLoop.has(id)?'its chiller cannot run':'pipe its chilled-water side to a chiller'};
}
/* ---- what the chillers and the loops share between the limiter below and the loop simulation ---- */
const lvPlantSp=L=>L.plant?comNum(L.plant,'chwsp'):7;      // chilled-water set-point
const lvLoopMass=L=>L.stores.reduce((a,id)=>a+Math.max(1,+lvRating(unit(id),'kwh')||10)/(LV_CPW*10),0)+L.chillers.reduce((a,u)=>a+Math.max(150,3.25*(Math.max(0,+lvRating(u,'cap')||0)||20)),0);      // litres: cold stores at a 10 K swing, plus the pipes: at least the 3.25 l per kW that a chiller maker asks for (Carrier 30XA)
const lvChiller=(u,off)=>{const k=simOf(defOf(u)).k||'water',rej=u.rej?simOf(defOf(u.rej)).dT:null; return {u,k,cap:Math.max(1,Math.max(0,+lvRating(u,'cap')||0)||20),cop:Math.max(.1,+lvRating(u,'cop')||5),dT:k==='air'?15:rej!=null?rej+5:10,off};};
const lvChCap=(c,Tc)=>c.cap*Math.min(1.15,Math.max(.6,1-.01*(Tc-40)));      // output at condensing temperature Tc
const lvChEer=(c,Tc,Te,cells)=>c.k==='abs'?c.cop:Math.max(1.5,Math.min(9,.5*(Te+273.15)/Math.max(6,Tc-Te)*c.cop/(.5*275.15/(cells?33.4:43))));      // Carnot-based, set against the rated value at 2 °C evaporating and 45 °C condensing (35.4 °C, or 29.4 °C water, on a tower with fan cells)
const lvTowerOf=ch=>ch.map(c=>c.u.rej).find(u=>u&&simOf(defOf(u)).k==='cells')||null;
const lvTowerAt=(twU,pl,Tout,RH,q)=>{const wb=comWb(Tout,RH),fix=pl?comNum(pl,'cwsp'):29,set=pl&&+lvRating(pl,'cwr')===1?Math.min(fix,Math.max(comNum(pl,'cwmin'),wb+comNum(twU,'app'))):fix; return {wb,t:comTower(twU,q/Math.max(1,comNum(twU,'cap')),wb,set)};};      // condenser-water reset: as cold as the weather allows
const lvTermLoad=(h,Tout)=>(h>=8&&h<18?1:.2)*Math.min(1.2,Math.max(0,(Tout-16)/14));      // a terminal's own load: occupied hours, warmer days
/* Cooling limit of each chilled loop, minute by minute. Its coils get what they ask for as long as the running chillers and the cold in the water and stores (up to 5 K above the
   set-point) cover it; after that every load on the loop gets the same share g of what it asks. now = asked in this minute by the commercial day, extra = by everything else. */
function lvLoopCaps(M,tout){
  const C=M.cool,ps=psyOf(),Z=()=>new Float32Array(1440),isCom=c=>c.com&&C.com.any&&C.com.ms.some(m=>c.ids.includes(m.id));
  const own=new Set([...C.com.ms.map(m=>m.id),...C.com.terms.map(t=>t.id),...C.comps.filter(c=>!isCom(c)).flatMap(c=>[...c.coils,...c.ahus].map(u=>u.id))]),by={};
  const coolDay=lvCoolDay(tout),on=id=>coolDay||!C.twoWay.has(id);      // is this part cooling today? A changeover terminal heats on cold days
  const limit=(loads,capAt,E1,base)=>{ const t={g:Z().fill(1),ask:Z(),own:Z(),base,extra:base.slice(),E:0,E1,prev:0,now:0,given:0,cap:0,
      begin(m,left){ this.cap=capAt(m,left); const a=this.prev+this.extra[m],have=Math.max(0,this.cap+this.E*60); this.g[m]=a>have+1e-6?have/a:1; },
      end(m){ const a=this.now+this.extra[m]; this.ask[m]=a; this.own[m]=this.now; this.E=Math.max(-this.E1,Math.min(this.E1,this.E+(this.cap-a*this.g[m])/60)); this.prev=this.now; this.now=0; this.given=0; },
      /* a coil of the commercial day asks for q kW. The share g comes from the minute before; a source without a store (a well) never gives more than its output, also when the demand jumps */
      take(q,m){ this.now+=q; let r=this.g[m]<1?q*this.g[m]:q; if(this.natural){ r=Math.min(r,Math.max(0,this.cap-this.extra[m]*this.g[m]-this.given)); this.given+=r; } return r; },
      start(){ this.E=this.E1; this.prev=0; this.now=0; this.given=0; }}; loads.forEach(id=>{by[id]=by[id]||t;}); return t; };
  const list=C.loops.filter(L=>!L.split&&!L.chillers.every(C.idle)).map(L=>{
    const ch=L.chillers.filter(u=>!C.idle(u)).map(u=>lvChiller(u,false)),all=ch.reduce((a,c)=>a+c.cap,0),tw=lvTowerOf(ch),base=Z(),bas=C.com.bas;
    L.loads.filter(id=>!own.has(id)).forEach(id=>{const u=unit(id),q=Math.max(0,+lvRating(u,'cap')||0),it=simOf(defOf(u)).k==='it'; if(on(id)) for(let m=0;m<1440;m++) base[m]+=q*(it?1:lvTermLoad(m/60,tout[m]));});
    const cond=Float32Array.from(tout,To=>tw?lvTowerAt(tw,L.plant,To,ps.RH,all*1.2).t.T+6:0);
    const capAt=(m,left)=>ch.reduce((a,c)=>{const cells=tw&&c.u.rej===tw,Tc=cells?cond[m]:tout[m]+c.dT,q=lvChCap(c,Tc); return a+(left!=null&&c.k!=='abs'&&bas&&bas.net.has(c.u.id)?Math.min(q,Math.max(.25*q,left*lvChEer(c,Tc,lvPlantSp(L),cells)*c.cap/all)):q);},0);
    return L.lim=limit(L.loads,capAt,lvLoopMass(L)*LV_CPW*4.5,base); });
  C.wells.forEach(W=>{ const base=Z(); W.loads.filter(id=>!own.has(id)).forEach(id=>{if(on(id)) for(let m=0;m<1440;m++) base[m]+=lvLoadKw(unit(id),m/60,tout[m],W);}); list.push(W.lim=limit(W.loads,()=>W.cap,0,base)); W.lim.natural=true; });      // a well or ground loop: its rated output, and no store
  return {list,by,coolDay,on,
    start(){list.forEach(t=>t.start());}, begin(m,left){list.forEach(t=>t.begin(m,left));}, end(m){list.forEach(t=>t.end(m));},
    day(){ this.start(); for(let m=0;m<1440;m++){this.begin(m);this.end(m);} },
    share:(id,m)=>by[id]?by[id].g[m]:1,
    /* the coils of the plain air systems have asked: does that change what the loops can give? */
    changed(asks){ let far=false; list.forEach(t=>{ const g0=t.g.slice(),own=t.own.slice(),e=t.base.slice(); Object.keys(asks).forEach(id=>{ if(by[id]===t) for(let m=0;m<1440;m++) e[m]+=asks[id][m]; });
        t.extra=e; if(!Object.keys(asks).some(id=>by[id]===t)) return; t.start(); for(let m=0;m<1440;m++){ t.begin(m); t.now=own[m]; t.end(m); if(Math.abs(t.g[m]-g0[m])>.002) far=true; } }); return far; }};
}
/* the cooling and air day: returns per-minute traces, day totals and the part badges */
function lvCoolAir(M,tr){
  const C=M.cool; if(!C||!C.any) return null;
  const P=LIVE.params,[rise,set,peak]=LV_SUN[P.climate],ps=psyOf(),Z=()=>new Float32Array(1440),cap=u=>Math.max(0,+lvRating(u,'cap')||0);
  const T={ahuH:0,free:0,fan:0,rec:0,recC:0,heater:0,coil:0,cool:0,chEl:0,pump:0,rej:0,heatIn:0,unmet:0,load:0,short:0,nat:0,shortN:0};
  const dxEer=(r0,Tout,plr,gain)=>Math.max(1.5,Math.min(1.5*r0,r0*(1-.03*(Tout-35))*(1+gain*(1-plr))));      // full-load EER falls 3 % per K above 35 °C; part load adds up to 25 % (35 % for a VRF)
  const coolProf=lvTermLoad,T0={...T},tout=tr.map(r=>r.tout),lim=lvLoopCaps(M,tout);
  let X,coilQ,dx,comps;      // X: the commercial day; coilQ: what each coil in an air system gets, per minute; dx: rooftop units on their own compressor
  /* one more round when the coils ask for more than their chillers can make: the limit then holds for all of them together */
  for(let round=0;round<5;round++){ Object.assign(T,T0); const asks={}; coilQ={}; dx={};
  X=lvComDay(M,tout,lim); if(!X) lim.day();
  if(X){ Object.assign(coilQ,X.coilQ); Object.keys(X.T).forEach(k=>T[k]+=X.T[k]); }
  C.loops.forEach(L=>{ if(L.rtu) dx[L.chillers[0].id]={q:Z(),p:Z(),eer:Z(),ask:Z()}; });
  comps=C.comps.map(c=>{
    if(c.com&&X){ const m=C.com.ms.filter(m=>c.ids.includes(m.id)).sort((a,b)=>a.doas-b.doas)[0]; if(m) return X.mach[m.id]; }      // an air unit with commercial zones or a DOAS runs in the commercial day
    const o={on:Z(),Tin:Z(),Ts:Z(),rec:Z(),heat:Z(),fan:Z(),coil:Z(),V:c.V,Wo:Z(),Wr:Z(),Tr:Z(),Ws:Z(),Tx:Z(),Wx:Z(),hasRec:c.recs.length>0,mix:c.mix};
    [...c.coils,...c.ahus].forEach(u=>{coilQ[u.id]=Z(); asks[u.id]=Z();}); const gets=(u,q,m)=>{asks[u.id][m]=q; const g=lim.share(u.id,m); return g<1?q*g:q;};      // a coil asks for q and gets its share
    const A=c.ahus[0]?(()=>{const u=c.ahus[0],g=k=>+lvRating(u,k),D=ahuDrops(u,c.V);return {u,econ:g('econ'),oamin:Math.min(1,Math.max(0,g('oamin')/100)),tlim:g('tlim'),hlim:g('hlim'),wheel:Math.min(.95,Math.max(0,g('wheel')/100)),tsp:g('tsp'),hcap:g('hcap'),ccap:C.dead.has(u.id)?0:g('ccap'),cmin:C.coldest(u.id),D,fan:D.supKw+D.retKw};})():null;
    o.ox=Z(); o.free=Z(); o.A=A;
    const mx=c.mix?mixShare(c.mix):1;      // a mixing box with a room return: only this share of the air comes from outdoors
    const eff=c.recs.length?1-c.recs.reduce((a,u)=>a*(1-Math.min(.95,Math.max(0,+lvRating(u,'eff')||0)/100)),1):0;
    const latF=u=>/enthalpy|desiccant/i.test(defOf(u).name)?.8:/rotary/i.test(defOf(u).name)?.6:0,lat=c.recs.length?1-c.recs.reduce((a,u)=>a*(1-latF(u)*Math.min(.95,Math.max(0,+lvRating(u,'eff')||0)/100)),1):0,Wex=Psy.W(LV_ZONE_T,LV_ZONE_RH,ps.P);      // moisture moved by a wheel or an enthalpy core: a share of the sensible effectiveness
    const ownFan=!c.fans.length&&c.coils.find(u=>dx[u.id]);      // a rooftop unit brings its own supply fan
    o.ownFan=ownFan;
    const mcp=LV_RHOCP*c.V,heatCap=c.heats.filter(u=>simOf(defOf(u)).k==='elec').reduce((a,u)=>a+cap(u),0),sunCap=c.heats.filter(u=>simOf(defOf(u)).k==='sun').reduce((a,u)=>a+cap(u),0);
    const fanKw=c.fans.reduce((a,u)=>a+specVal(u,'flow',ps.flow)/3600*(+lvRating(u,'sfp')||1.2),0);      // specific fan power 1.2 kW per m³/s
    for(let m=0;m<1440;m++){ const h=m/60,Tout=tr[m].tout,on=c.run24||(h>=6&&h<22); o.on[m]=on?1:0;
      const sun=h<=rise||h>=set?0:peak*Math.pow(Math.sin(Math.PI*(h-rise)/(set-rise)),LV_SUN_SHAPE);
      if(A){ const Wo=Psy.W(Tout,ps.RH,ps.P),Wex=Psy.W(LV_ZONE_T,LV_ZONE_RH,ps.P); o.Wo[m]=Wo; o.Tin[m]=Tout; o.Tx[m]=LV_ZONE_T; o.Wx[m]=Wex;
        if(!on){ o.Ts[m]=Tout; o.Ws[m]=Wo; o.Tr[m]=Tout; o.Wr[m]=Wo; continue; }      // stopped: dampers closed, nothing moves
        let Q=ahuAir(A,c.V,LV_ZONE_T,Wex,Tout,Wo,ps.P,A.oamin,A.tsp); const got=gets(A.u,Q.qc,m); if(got<Q.qc) Q=ahuAir({...A,ccap:got},c.V,LV_ZONE_T,Wex,Tout,Wo,ps.P,A.oamin,A.tsp); const {x,free,qh,qc}=Q;
        o.rec[m]=Q.rec; if(Q.wOn) o.Tx[m]=LV_ZONE_T-(Q.Toa-Tout);
        o.Tr[m]=Q.Tm; o.Wr[m]=Q.Wm; o.Ts[m]=Q.Ts; o.Ws[m]=Q.Ws; o.heat[m]=qh; o.coil[m]=qc; coilQ[A.u.id][m]=qc; o.fan[m]=A.fan; o.ox[m]=x; o.free[m]=free?1:0;
        T.fan+=A.fan/60; T.ahuH+=qh/60; T.coil+=qc/60; T.free+=free?1/60:0; if(o.rec[m]>0) T.rec+=o.rec[m]/60; else T.recC-=o.rec[m]/60; continue; }
      let Ti=Tout; if(c.ducts.length) Ti=Tout+.6*(10-Tout);      // an earth duct brings the air 60 % of the way to the ground's 10 °C
      if(sunCap>0) Ti+=sunCap*sun/.9/mcp;
      const Ts=Ti+eff*(LV_ZONE_T-Ti),Wo=Psy.W(Tout,ps.RH,ps.P),Wr=Wo+lat*(Wex-Wo); o.Tin[m]=Ti; o.Wo[m]=Wo; o.Wr[m]=Wr; o.Tr[m]=Ts; o.Ws[m]=Wo; o.Tx[m]=LV_ZONE_T-(Ts-Ti); o.Wx[m]=Wex-(Wr-Wo); if(!on){o.Ts[m]=Ti; continue;}      // stopped: no air moves, the temperatures are what it would take in
      o.rec[m]=mx*mcp*(Ts-Ti); let Tc=Ts,Wc=Wr; o.ox[m]=mx;
      if(c.mix){ Tc=mx*Ts+(1-mx)*LV_ZONE_T; Wc=mx*Wr+(1-mx)*Wex; o.Tr[m]=Tc; o.Wr[m]=Wc; }
      if(c.crah){ const q=c.coils.every(u=>C.dead.has(u.id))?0:c.itKw; c.coils.forEach(u=>{o.coil[m]+=coilQ[u.id][m]=gets(u,q/c.coils.length,m);}); }
      else c.coils.forEach(u=>{ if(C.dead.has(u.id)) return; const Tl=Math.max(specVal(u,'Tl',13),C.coldest(u.id)),Wi=Wc,Wl=Math.min(Wi,Psy.W(Tl,specVal(u,'RHl',95),ps.P));      // leaving state set on the coil; the air keeps its moisture until the coil
        if(Tc>Tl){ const rho=1/Psy.v(Tc,Wi,ps.P),q=Math.max(0,rho*c.V/3600*(Psy.h(Tc,Wi)-Psy.h(Tl,Wl))),D=dx[u.id];
          if(D){ const r0=Math.max(.5,+lvRating(u,'cop')||3.2),cc=Math.max(.1,cap(u))*Math.max(.6,1-.012*Math.max(0,Tout-35)),qd=Math.min(cc,q),f=q>0?qd/q:0; D.ask[m]=q; D.q[m]=qd; D.eer[m]=dxEer(r0,Tout,qd/cc,.25); D.p[m]=qd/D.eer[m]; coilQ[u.id][m]=qd; o.coil[m]+=qd; Tc-=(Tc-Tl)*f; Wc-=(Wi-Wl)*f; return; }
          const got=gets(u,q,m); coilQ[u.id][m]=got; o.coil[m]+=got; if(got<q){Tc-=(Tc-Tl)*got/q;Wc-=(Wi-Wl)*got/q;} else {Tc=Tl;Wc=Wl;} } });
      const hq=Math.min(heatCap,mcp*Math.max(0,LV_SUP_T-Tc)); o.heat[m]=hq; o.Ts[m]=Tc+hq/mcp; o.Ws[m]=Wc;
      o.fan[m]=fanKw+(c.crah&&!c.fans.length?.04*c.itKw:0)+(ownFan?c.V/3600*1.2:0);
      T.fan+=o.fan[m]/60; T.heater+=hq/60; T.coil+=o.coil[m]/60; if(o.rec[m]>0) T.rec+=o.rec[m]/60; else T.recC-=o.rec[m]/60; }
    return o;});
  if(!lim.changed(asks)) break; }
  /* chilled loops: the chillers hold 7 °C. They modulate down to a quarter of their output, stop below that, and start again 1.5 K above. */
  const loops=C.loops.map(L=>{
    if(L.split){      /* split / VRF: capacity falls and EER drops as the outdoor air warms past 35 °C; an inverter compressor does better at part load. The room asks for the rated output of its indoor units, in occupied hours and on warm days. */
      const u=L.chillers[0],sm=simOf(defOf(u)),rcap=Math.max(1,cap(u)||7),r0=Math.max(.5,+lvRating(u,'cop')||3.2),vrf=sm.k==='vrf';
      const c={u,k:sm.k||'split',cap:rcap,cop:r0,q:Z(),p:Z(),eer:Z(),run:Z()},o={Tl:Z(),L:Z(),Q:Z(),pump:Z(),ch:[c],split:true,Tout:Z()};
      if(L.rtu){ const x=dx[u.id]; for(let m=0;m<1440;m++){ o.Tout[m]=tr[m].tout; o.L[m]=x.ask[m]; T.load+=x.ask[m]/60; if(!(x.q[m]>.005)) continue; c.q[m]=x.q[m]; c.p[m]=x.p[m]; c.eer[m]=x.eer[m]; c.run[m]=1; o.Q[m]=x.q[m]; T.chEl+=x.p[m]/60; T.cool+=x.q[m]/60; if(x.ask[m]>x.q[m]+.05) T.unmet++; } return o; }
      const D=X&&X.odu[u.id];
      if(D){ o.com=true; T.vrfH=T.vrfH||0; T.vrfR=T.vrfR||0;      /* heating and cooling at once (branch box): the heat taken from the cooled rooms warms the others, so only the larger of the two needs the outdoor coil */
        for(let m=0;m<1440;m++){ const Tout=tr[m].tout,qc=D.c[m],qh=D.h[m]; o.L[m]=D.ac[m]; o.Tout[m]=Tout; if(qc+qh<=.05) continue; const part=q=>1+(vrf?.35:.25)*(1-Math.min(1,q/rcap)),eer=Math.max(1.5,Math.min(1.5*r0,r0*(1-.03*(Tout-35))*part(qc))),cop=Math.max(1.6,Math.min(1.5*r0,r0*(1+.025*(Tout-7))*part(qh)));
          const pc=qc/eer,free=Math.min(qh,qc+pc),p=qc>=qh?pc:Math.max(pc,qh/cop); c.q[m]=qc; c.eer[m]=p>0?(qc+qh)/p:0; c.p[m]=p; c.run[m]=1; o.Q[m]=qc; o.pump[m]=.03*(qc+qh); T.chEl+=p/60; T.pump+=o.pump[m]/60; T.cool+=qc/60; T.vrfH+=qh/60; T.vrfR+=qc>.05?free/60:0; if(D.ac[m]>qc+.05) T.unmet++; }
        for(let m=0;m<1440;m++) T.load+=o.L[m]/60; return o; }
      for(let m=0;m<1440;m++){ const h=m/60,Tout=tr[m].tout,ld=L.loads.reduce((a,id)=>a+cap(unit(id)),0)*coolProf(h,Tout),capNow=rcap*Math.max(.6,1-.012*Math.max(0,Tout-35));
        const Q=Math.min(capNow,ld),plr=Math.min(1,Q/capNow); o.L[m]=ld; o.Tout[m]=Tout; if(Q<=.05) continue;
        const eer=dxEer(r0,Tout,plr,vrf?.35:.25);
        c.q[m]=Q;c.eer[m]=eer;c.p[m]=Q/eer;c.run[m]=1;o.Q[m]=Q;o.pump[m]=.03*Q;      // the indoor-unit fans
        T.chEl+=c.p[m]/60; T.pump+=o.pump[m]/60; T.cool+=Q/60; if(ld>Q+.05) T.unmet++; }
      for(let m=0;m<1440;m++) T.load+=o.L[m]/60;
      return o; }
    const pl=L.plant,sp=lvPlantSp(L),mass=lvLoopMass(L),lm=L.lim;
    const ch=L.chillers.map(u=>({...lvChiller(u,C.idle(u)),on:false,onFor:0,q:Z(),p:Z(),eer:Z(),run:Z()})),up=ch.filter(c=>!c.off);      // up: the chillers that can run
    const o={Tl:Z(),Tr:Z(),L:Z(),Q:Z(),pump:Z(),ch},capAll=(up.length?up:ch).reduce((a,c)=>a+c.cap,0)||1;
    /* a tower with fan cells: its water temperature follows the wet-bulb temperature, the load and the fans (comTower in live-com.js) */
    const twU=lvTowerOf(ch),tw=twU?{u:twU,T:Z(),wb:Z(),f:Z(),kw:Z(),on:Z()}:null; let qrej=0,nOn=1,tUp=0,tDn=0; if(tw){o.tw=tw;T.tower=0;} if(pl) o.plant=pl;
    const vary=L.dec.length?new Set(L.sec):pl&&+lvRating(pl,'vpf')===1?new Set(L.pumps):null; if(vary){o.pumpOf={};L.pumps.forEach(id=>o.pumpOf[id]=Z());} if(L.dec.length){o.dec={p:Z(),s:Z()};}
    let Tl=up.length?sp+.5:LV_ZONE_T;      // with no chiller that can run, the water is as warm as the building
    for(let m=0;m<1440;m++){ const h=m/60,Tout=tr[m].tout;
      let Ld=0; const gm=lm?lm.g[m]:1; if(up.length) L.loads.forEach(id=>{const u=unit(id); Ld+=coilQ[id]?coilQ[id][m]:!lim.on(id)?0:cap(u)*(simOf(defOf(u)).k==='it'?1:coolProf(h,Tout))*gm;});
      let need=Ld+(Tl-sp)*mass*LV_CPW*60,Q=0;
      let Tw=0; if(tw){ const {wb,t}=lvTowerAt(twU,pl,Tout,ps.RH,qrej); Tw=t.T; tw.T[m]=Tw; tw.wb[m]=wb; tw.f[m]=t.f; tw.kw[m]=t.kw; tw.on[m]=t.on; T.tower+=t.kw/60; T.rej+=t.kw/60; qrej=0; }
      if(pl){ const cap_=n=>up.slice(0,n).reduce((a,c)=>a+c.cap,0);      // staging: the next chiller starts after 5 min above the upper share, the last one stops after 10 min when the others can carry the load
        if(nOn<up.length&&need>comNum(pl,'up')/100*cap_(nOn)&&up.slice(0,nOn).every(c=>c.on)) tUp++; else tUp=0; if(nOn>1&&need<comNum(pl,'dn')/100*cap_(nOn-1)) tDn++; else tDn=0; if(tUp>=5){nOn++;tUp=0;} if(tDn>=10){nOn--;tDn=0;} }
      if(pl) up.forEach((c,s)=>{ if(s>=nOn) c.on=false; else if(!c.on&&(s?up[s-1].on&&Tl>sp:Tl>sp+1)){c.on=true;c.onFor=0;} });      // the lead starts first
      const all=pl?up.reduce((a,c)=>a+(c.on?c.cap:0),0)||1:0,need0=need;
      up.forEach((c,s)=>{ if(pl){ if(!c.on) return; need=need0*c.cap/all; }      // the running chillers share the load by size
        else if(!c.on&&Tl>sp+1.5+s){c.on=true;c.onFor=0;}
        const Tc=tw&&c.u.rej===twU?Tw+6:Tout+c.dT,Te=Tl-5,capNow=lvChCap(c,Tc);
        if(c.on&&Tl<=Math.min(4,sp-2)){c.on=false;return;}      // frost protection: water near freezing stops the chiller at once
        if(c.on){ c.onFor++; if(need<.25*capNow&&c.onFor>=5&&Tl<sp+.5){c.on=false;return;}
          let q=Math.min(capNow,Math.max(.25*capNow,need));
          const eer=lvChEer(c,Tc,Te,tw&&c.u.rej===twU);
          if(X&&X.limit>0&&c.k!=='abs'&&C.com.bas.net.has(c.u.id)) q=Math.min(q,Math.max(.25*capNow,X.left[m]*eer*c.cap/capAll));      // demand limit of the BAS: the chiller may use what the fans and heaters leave
          need-=q; Q+=q;
          c.q[m]=q; c.eer[m]=eer; c.p[m]=c.k==='abs'?.02*q:q/eer; c.run[m]=1;
          T.chEl+=c.p[m]/60; if(tw&&c.u.rej===twU) qrej+=q+c.p[m]; else T.rej+=c.u.rej?(q+c.p[m])*.02/60:0; if(c.k==='abs') T.heatIn+=q/c.cop/60; } });
      Tl+=(Ld-Q)/60/(mass*LV_CPW); o.Tl[m]=Tl; o.Tr[m]=Tl+(Ld>0?Math.min(8,5*Ld/capAll+.5):0); const La=gm<1?lm.ask[m]:Ld; o.L[m]=La; o.Q[m]=Q; if(gm<.99) T.short++; else if(Tl>12) T.unmet++;      // L: what the loads ask for
      if(o.pumpOf){ const fr=Ld/capAll,run=ch.filter(c=>c.run[m]).length/ch.length; L.pumps.forEach(id=>{o.pumpOf[id][m]=!(Ld>0||Q>0)?0:Math.max(0,+lvRating(unit(id),'pw')||0)*(vary.has(id)?comPump(L.dec.length?fr:Math.max(.4,fr)):run);});      // secondary or variable-primary pumps follow the load, primary pumps run with their chillers
        if(o.dec){ const flow=q=>q/(1.163*5.5); o.dec.p[m]=flow(ch.reduce((a,c)=>a+(c.run[m]?c.cap:0),0)); o.dec.s[m]=Ld>0?flow(Math.max(.3*capAll,Ld)):0; } }
      const pw=o.pumpOf?L.pumps.reduce((a,id)=>a+o.pumpOf[id][m],0):(Ld>0||Q>0)?L.pumps.reduce((a,id)=>a+Math.max(0,+lvRating(unit(id),'pw')||0),0):0; o.pump[m]=pw;
      ch.forEach(c=>{ if(c.run[m]) o.pump[m]+=c.u.cpumps.reduce((a,id)=>a+Math.max(0,+lvRating(unit(id),'pw')||0),0); });
      T.pump+=o.pump[m]/60; T.cool+=Q/60; T.load+=La/60; }
    return o;});
  /* wells and ground loops: what their coils took, and their pumps. A pump that already runs for a heat pump is counted there */
  const pumpK=id=>(M.pumps||[]).findIndex(u=>u.id===id),wells=C.wells.map(W=>{ const o={L:Z(),Q:Z(),pump:Z(),ch:[],pumpOf:{},cap:W.cap,T:W.T}; W.pumps.forEach(id=>o.pumpOf[id]=Z());
    for(let m=0;m<1440;m++){ const g=W.lim.g[m],q=W.loads.reduce((a,id)=>a+(coilQ[id]?coilQ[id][m]:!lim.on(id)?0:lvLoadKw(unit(id),m/60,tout[m],W)*g),0); o.Q[m]=q; o.L[m]=g<1?W.lim.ask[m]:q; T.nat+=q/60; T.load+=o.L[m]/60; if(g<.99&&o.L[m]>.05) T.shortN++;
      if(q>.005) W.pumps.forEach(id=>{const k=pumpK(id); if(((tr[m].pp||[])[k]||0)>0) return; const w=Math.max(0,+lvRating(unit(id),'pw')||0); o.pumpOf[id][m]=w; o.pump[m]+=w; T.pump+=w/60;}); }
    return o; });
  T.eer=T.chEl>0?(T.cool+(T.vrfH||0))/T.chEl:0; T.cool+=T.nat;
  /* electric power of each part, minute by minute (kW), for the wires and the grid connection (livePv) */
  const el={},add=(id,at)=>{const a=el[id]=el[id]||Z(); for(let m=0;m<1440;m++) a[m]+=at(m);},pwOf=id=>Math.max(0,+lvRating(unit(id),'pw')||0);
  loops.forEach((o,i)=>{ const L=C.loops[i];
    o.ch.forEach(c=>{ add(c.u.id,m=>c.p[m]+(o.split?o.pump[m]:0));      // the indoor units of a split system get their fan power from the outdoor unit
      if(o.split) return; c.u.cpumps.forEach(id=>add(id,m=>c.run[m]?pwOf(id):0)); if(c.u.rej&&!(o.tw&&o.tw.u===c.u.rej)) add(c.u.rej.id,m=>c.run[m]?(c.q[m]+c.p[m])*.02:0); }); if(o.tw) add(o.tw.u.id,m=>o.tw.kw[m]);
    if(!o.split) L.pumps.forEach(id=>add(id,m=>o.pumpOf?o.pumpOf[id][m]:o.L[m]>0||o.Q[m]>0?pwOf(id):0)); });
  wells.forEach(o=>Object.keys(o.pumpOf).forEach(id=>add(id,m=>o.pumpOf[id][m])));
  comps.forEach((o,i)=>{ const c=C.comps[i]; if(o.com){ c.fans.forEach(u=>{const kw=specVal(u,'flow',ps.flow)/3600*(+lvRating(u,'sfp')||1.2); add(u.id,m=>o.on[m]*kw); T.fan+=o.on.reduce((a,b)=>a+b,0)/60*kw;}); return; } if(o.A){ add(o.A.u.id,m=>o.fan[m]); return; }
    c.fans.forEach(u=>{const kw=specVal(u,'flow',ps.flow)/3600*(+lvRating(u,'sfp')||1.2); add(u.id,m=>o.on[m]*kw);});
    const hs=c.heats.filter(u=>simOf(defOf(u)).k==='elec'),hc=hs.reduce((a,u)=>a+cap(u),0); hs.forEach(u=>add(u.id,m=>hc>0?o.heat[m]*cap(u)/hc:0));
    if(o.ownFan) add(o.ownFan.id,m=>o.fan[m]);
    if(c.crah&&!c.fans.length) add(c.coils.find(u=>simOf(defOf(u)).k==='crah').id,m=>o.fan[m]); });
  S.units.forEach(u=>{const s=simOf(defOf(u)); if(s&&s.r==='cload'&&s.k==='it') add(u.id,()=>cap(u));});      // a rack turns all its electricity into heat
  if(X) Object.keys(X.el).forEach(id=>add(id,m=>X.el[id][m]));
  const hvac=Z(); if(C.com&&(C.com.any||loops.some(o=>o.tw||o.plant||o.dec))){ S.units.forEach(u=>{ if(el[u.id]&&!(simOf(defOf(u)).k==='it')) for(let m=0;m<1440;m++) hvac[m]+=el[u.id][m]; }); T.peak=0; T.peakAt=0; let w=0; hvac.forEach((v,m)=>{w+=v-(m>=15?hvac[m-15]:0); if(m>=14&&w/15>T.peak+1e-6){T.peak=w/15;T.peakAt=m;}}); }      // the demand a meter reads: a 15-minute average
       // everything but the server racks
  return {comps,loops,wells,cold:[...loops,...wells],coilQ,T,el,com:X,hvac,lim};
}
const lvLow=(cx,id,i)=>{const g=cx.lim.share(id,i); return g<.99?` · ${cx.lim.by[id].natural?'the source':'chiller'} cannot keep up: gets ${lvf(g*100,0)} % of what it asks`:'';};
/* ---------------- badges: a pill over each simulated family part and a line under it ---------------- */
function lvBadges(M){
  const B=[],tr=LIVE.tr,pv=LIVE.pv,cx=LIVE.cx,f=lvf,G='#1a9a4a',GR='#8a96a6',BL='#2b6fd6';
  (M.ems||[]).forEach((e,j)=>e.ext||(e.co&&cx&&cx.lim.coolDay)||B.push({uid:e.id,at:i=>{const x=tr[i].em&&tr[i].em[j]; if(e.tank<0) return ['NOT CONNECTED','#b3bcc9','pipe it to a store, directly or through a pump',false];
    return x&&x.q>0.005?[`${f(x.q,2)} kW`,x.q<x.d-.05?'#d98a00':G,x.q<x.d-.05?`asks ${f(x.d,2)} kW · store too cool`:'space heating',true]:['OFF',GR,'',false];}}));
  (M.circs||[]).forEach((c,j)=>B.push({uid:c.id,at:i=>{const x=tr[i].sh&&tr[i].sh[j]; if(!c.srcs.length) return ['NOT CONNECTED','#b3bcc9','pipe it to a heat pump or boiler, directly or through a pump',false];
    if(c.nc>=0&&LIVE.sum.ices[M.ncs[c.nc].ice].rm>=LV_NC_ON){const b=M.ncs[c.nc],n=b.circs.indexOf(j),y=tr[i].nc[c.nc],q=y.cq[n]||0; return q>0.005?[`COOLS ${f(q,2)} kW`,BL,`flow ${LV_NC_T} °C · room ${f(b.room,0)} °C`,true]:['OFF',GR,'cooling season',false];}
    return x&&x.q>0.005?[`${f(x.q,2)} kW`,x.q<x.d-.05?'#d98a00':G,x.q<x.d-.05?`asks ${f(x.d,2)} kW · source busy or too weak at ${f(x.T,0)} °C`:`flow ${f(x.T,0)} °C · room ${f(c.room,0)} °C`,true]:['OFF',GR,x&&x.d>0?`asks ${f(x.d,2)} kW · hot water first`:`outdoor ${f(tr[i].tout)} °C: no heating needed`,false];}}));
  const [rise,set,peak]=LV_SUN[LIVE.params.climate],sunAt=i=>{const h=i/60;return h<=rise||h>=set?0:peak*Math.pow(Math.sin(Math.PI*(h-rise)/(set-rise)),LV_SUN_SHAPE);};
  lvIceBadges(M,B);
  /* a well, sea intake or ground loop that cools: its share of the cooling at minute i */
  const natAt=(id,i)=>{ const n=cx&&M.cool&&M.cool.wells?M.cool.wells.findIndex(W=>W.src.includes(id)):-1; if(n<0) return null; const W=M.cool.wells[n],o=cx.wells[n],u=unit(id),sh=W.cap>0?Math.max(0,+lvRating(u,'cap')||0)/W.cap:0;
    return o.Q[i]*sh>.005?[`COOLS ${f(o.Q[i]*sh,1)} kW`,BL,`${simOf(defOf(u)).T} °C${o.Q[i]<o.L[i]-.05?` · asks ${f(o.L[i]*sh,1)} kW: at its limit`:''}`,true]:null; };
  (M.hps||[]).forEach((H,k)=>{ if(!H.srcId||H.ice>=0||H.Tsrc!=null) return;      // a ground loop, well, sea intake or solar collector that a heat pump draws its heat from
    B.push({uid:H.srcId,at:i=>{const T=H.Tsrc!=null?H.Tsrc:tr[i].tout+25*sunAt(i),on=tr[i].hp[k]&&tr[i].hp[k].on; const n=natAt(H.srcId,i); return on?[`SOURCE ${f(T)} °C`,G,'feeds the heat pump'+(n?` · also ${n[0].toLowerCase().replace('kw','kW')}`:''),true]:n||['IDLE',GR,`${f(T)} °C`,false];}});});
  (M.gsrc||[]).forEach(g=>g.ids.forEach(id=>{ const u=unit(id),T=simOf(defOf(u)).T,sh=g.cap>0?Math.max(0,+lvRating(u,'hcap')||0)/g.cap:0;      // several sources on the same heat pumps give in proportion to their size
    B.push({uid:id,at:i=>{const on=g.hps.some(k=>tr[i].hp[k]&&tr[i].hp[k].on),n=natAt(id,i); return on?[`SOURCE ${f(T)} °C`,g.hps.some(k=>tr[i].hp[k].sl)?'#d98a00':G,`gives ${f(lvSrcKw(g,tr[i])*sh,1)} kW to the heat pump${g.hps.some(k=>tr[i].hp[k].sl)?': at its limit':''}`+(n?` · also ${n[0].toLowerCase().replace('kw','kW')}`:''),true]:n||['IDLE',GR,`${f(T)} °C`,false];}}); }));
  if(pv&&pv.nd) Object.keys(pv.nd).forEach(id=>{const u=unit(id); if(!u) return; const r=SIM[defOf(u).name]||{},a=pv.nd[id];
    B.push({uid:id,at:i=>{const v=a[i]; if(r.r==='elz') return v>.005?[`${f(v,2)} kW`,BL,'making hydrogen from surplus',true]:['IDLE',GR,`hydrogen in store ${f(pv.h2[i],1)} kWh`,false];
      if(r.r==='load') return v>.005?[`CHARGING ${f(v,1)} kW`,BL,'',true]:['IDLE',GR,'charges 18:00–23:00',false];
      return v>.005?[`${f(v,2)} kW`,G,r.k==='wind'?'wind':r.k==='chp'?'from the CHP':'on demand',true]:['OFF',GR,'',false];}});});
  if(cx){
    lvComBadges(M,B);
    const dry=u=>+lvRating(u,'ccap')>0&&M.cool.dead.has(u.id)?` · no cooling: ${M.cool.noCold(u.id)}`:'',low=(id,i)=>lvLow(cx,id,i);      // an air unit whose cooling coil has no cold water
    (M.cool.comps||[]).forEach((c,ci)=>{const o=cx.comps[ci]; if(!o) return;
      if(o.com){ c.ahus.filter(u=>o.A.u===u).forEach(u=>B.push({uid:u.id,at:i=>o.on[i]?[o.coil[i]>.05?`COOLS ${f(o.coil[i],1)} kW`:o.heat[i]>.05?`HEATS ${f(o.heat[i],1)} kW`:o.free[i]?'FREE COOLING':'HOLDING',o.coil[i]>.05?BL:o.heat[i]>.05?'#d98a00':G,`${f(o.Vm[i],0)} m³/h · outdoor air ${f(o.ox[i]*100,0)} % · supply ${f(o.Ts[i])} °C · duct ${f(o.pst[i],0)} Pa · fans ${f(o.fan[i],1)} kW${dry(u)}${o.coil[i]>.05?low(u.id,i):''}`,true]:['OFF',GR,'',false]}));
        c.fans.forEach(u=>B.push({uid:u.id,at:i=>o.on[i]?[`${f(cx.el[u.id][i],2)} kW`,G,'',true]:['OFF',GR,'',false]})); return; }
      c.ahus.forEach(u=>B.push({uid:u.id,at:i=>o.on[i]?[o.free[i]?'FREE COOLING':o.heat[i]>.05?`HEATS ${f(o.heat[i],1)} kW`:o.coil[i]>.05?`COOLS ${f(o.coil[i],1)} kW`:'HOLDING',o.free[i]?G:o.heat[i]>.05?'#d98a00':BL,`outdoor air ${f(o.ox[i]*100,0)} % · mixed ${f(o.Tr[i])} → supply ${f(o.Ts[i])} °C · fans ${f(o.fan[i],1)} kW${dry(u)}${o.coil[i]>.05?low(u.id,i):''}`,true]:['OFF',GR,'runs 06:00–22:00',false]}));
      c.fans.forEach(u=>B.push({uid:u.id,at:i=>o.on[i]?[`${f(o.fan[i]/Math.max(1,c.fans.length),2)} kW`,G,`${f(specVal(u,'flow',psyOf().flow),0)} m³/h`,true]:['OFF',GR,'runs 06:00–22:00',false]}));
      c.recs.forEach(u=>B.push({uid:u.id,at:i=>o.on[i]?[o.rec[i]>=0?`RECOVERS ${f(o.rec[i],1)} kW`:`PRE-COOLS ${f(-o.rec[i],1)} kW`,G,`air ${f(o.Tin[i])} → ${f(o.Tin[i]+o.rec[i]/(LV_RHOCP*o.V))} °C`,true]:['OFF',GR,'',false]}));
      if(c.mix) B.push({uid:c.mix.id,at:i=>o.on[i]?[`MIXED ${f(o.Tr[i])} °C`,G,`outdoor air ${f(o.ox[i]*100,0)} %`,true]:['OFF',GR,'',false]});
      c.ducts.forEach(u=>B.push({uid:u.id,at:i=>o.on[i]?[`${f(o.Tin[i])} °C OUT`,G,`outdoor ${f(tr[i].tout)} °C`,true]:['OFF',GR,'',false]}));
      c.heats.forEach(u=>B.push({uid:u.id,at:i=>o.on[i]&&o.heat[i]>.005?[`${f(o.heat[i],2)} kW`,'#d98a00',`supply ${f(o.Ts[i])} °C`,true]:['OFF',GR,'',false]}));
      c.coils.filter(u=>!M.cool.loops.some(L=>L.rtu&&L.chillers[0]===u)).forEach(u=>{const q=cx.coilQ[u.id]; const nc=M.cool.noCold(u.id); B.push({uid:u.id,at:i=>nc?[M.cool.loops.some(L=>L.loads.includes(u.id))?'NO COLD':'NOT CONNECTED','#b3bcc9',nc,false]:q&&q[i]>.005?[`COOLS ${f(q[i],1)} kW`,BL,(c.crah?'IT racks':'from the air')+low(u.id,i),true]:['OFF',GR,'',false]});});
      c.racks.forEach(u=>B.push({uid:u.id,at:i=>[`${f(+lvRating(u,'cap')||0,1)} kW HEAT`,'#c0281c','runs 24 h',true]}));
      c.zones.forEach(u=>B.push({uid:u.id,at:i=>o.on[i]?[`SUPPLY ${f(o.Ts[i])} °C`,G,`${f(c.V/c.zones.length,0)} m³/h`,true]:['NO AIR',GR,'',false]}));});
    M.cool.wells.forEach((W,n)=>{const o=cx.wells[n];
      W.src.filter(id=>!(M.hps||[]).some(H=>H.srcId===id)&&!(M.gsrc||[]).some(g=>g.ids.includes(id))).forEach(id=>B.push({uid:id,at:i=>natAt(id,i)||['IDLE',GR,`${simOf(defOf(unit(id))).T} °C`,false]}));
      W.loads.filter(id=>!cx.coilQ[id]&&cx.lim.on(id)).forEach(id=>B.push({uid:id,at:i=>{const q=lvLoadKw(unit(id),i/60,tr[i].tout,W)*W.lim.g[i]; return q>.005?[`${f(q,1)} kW`,BL,`water ${W.T} °C${low(id,i)}`,true]:['OFF',GR,'',false];}}));
      W.pumps.forEach(id=>B.push({uid:id,at:i=>o.pumpOf[id][i]>0?[`${f(o.pumpOf[id][i]*1000,0)} W`,G,'',true]:['OFF',GR,'',false]})); });
    M.cool.loops.forEach((L,li)=>{const o=cx.loops[li]; if(!o) return;
      if(L.split){ const c=o.ch[0]; B.push({uid:c.u.id,at:i=>{const D=cx.com&&cx.com.odu[c.u.id],qh=D?D.h[i]:0; return c.run[i]?[qh>.05?c.q[i]>.05?`COOL ${f(c.q[i],1)} + HEAT ${f(qh,1)} kW`:`HEATING ${f(qh,1)} kW`:`COOLING ${f(c.q[i],1)} kW`,qh>c.q[i]?'#d98a00':BL,`${qh>.05?'COP':'EER'} ${f(c.eer[i],1)} · ${f(c.p[i],2)} kW el · outdoor ${f(o.Tout[i])} °C`,true]:['STANDBY',GR,`outdoor ${f(o.Tout[i])} °C`,false];}});
        const tot=L.loads.reduce((a,x)=>a+Math.max(0,+lvRating(unit(x),'cap')||0),0)||1;
        const D=cx.com&&cx.com.odu[c.u.id]; if(D){ L.loads.forEach(id=>{const x=D.idu[id]; B.push({uid:id,at:i=>x.q[i]>.01?[`COOLS ${f(x.q[i],1)} kW`,BL,x.q[i]<x.ask[i]-.05?`asks ${f(x.ask[i],1)} kW`:'',true]:x.q[i]<-.01?[`HEATS ${f(-x.q[i],1)} kW`,'#d98a00',x.q[i]>x.ask[i]+.05?`asks ${f(-x.ask[i],1)} kW`:'',true]:Math.abs(x.ask[i])>.05?['WAITING','#d98a00','the outdoor unit serves the other mode: add a branch box',false]:['OFF',GR,'',false]});}); return; }
        L.loads.forEach(id=>{ const sh=Math.max(0,+lvRating(unit(id),'cap')||0)/tot; B.push({uid:id,at:i=>o.L[i]>.005?[`${f(o.Q[i]*sh,1)} kW`,BL,o.Q[i]<o.L[i]-.05?`asks ${f(o.L[i]*sh,1)} kW · outdoor unit too small`:'cooling the room',true]:['OFF',GR,'',false]}); }); return; }
      o.ch.forEach(c=>B.push({uid:c.u.id,at:i=>c.off?['NOT CONNECTED','#b3bcc9','pipe both its condenser nozzles to a dry cooler or cooling tower',false]:c.run[i]?[`COOLING ${f(c.q[i],1)} kW`,BL,c.k==='abs'?`needs ${f(c.q[i]/c.cop,1)} kW of heat`:`EER ${f(c.eer[i],1)} · ${f(c.p[i],2)} kW el`,true]:['STANDBY',GR,`loop ${f(o.Tl[i])} °C`,false]}));
      L.loads.forEach(id=>{ if(cx.coilQ[id]||!cx.lim.on(id)) return; B.push({uid:id,at:i=>o.L[i]>.005?[`${f(o.L[i]*cx.lim.share(id,i)/L.loads.length,1)} kW`,BL,`chilled water ${f(o.Tl[i])} °C${low(id,i)}`,true]:['OFF',GR,'',false]});});
      L.stores.forEach(id=>B.push({uid:id,at:i=>[`${f(o.Tl[i])} °C`,o.Tl[i]>12?'#c0281c':BL,'chilled store',true]}));
      if(o.dec) L.dec.forEach(id=>B.push({uid:id,at:i=>{const d=o.dec.p[i]-o.dec.s[i]; return o.dec.p[i]+o.dec.s[i]>0?[`BYPASS ${f(Math.abs(d),1)} m³/h`,d<-.05?'#d98a00':G,`primary ${f(o.dec.p[i],1)} · secondary ${f(o.dec.s[i],1)} m³/h${d<-.05?' · return water mixes into the supply':''}`,true]:['OFF',GR,'',false];}}));
      if(o.pumpOf) L.pumps.forEach(id=>B.push({uid:id,at:i=>o.pumpOf[id][i]>0?[`${f(o.pumpOf[id][i]*1000,0)} W`,G,L.sec.includes(id)?'secondary, follows the load':L.dec.length?'primary, runs with its chiller':'variable primary',true]:['OFF',GR,'',false]}));
      else L.pumps.forEach(id=>B.push({uid:id,at:i=>o.pump[i]>0?[`${f(+lvRating(unit(id),'pw')*1000||0,0)} W`,G,'',true]:['OFF',GR,'',false]}));
      o.ch.forEach(c=>{ c.u.cpumps.forEach(id=>B.push({uid:id,at:i=>c.run[i]?[`${f(+lvRating(unit(id),'pw')*1000||0,0)} W`,G,'condenser',true]:['OFF',GR,'',false]}));
        if(o.tw&&c.u.rej===o.tw.u){ if(c===o.ch.find(x=>x.u.rej===o.tw.u)) B.push({uid:o.tw.u.id,at:i=>o.ch.some(x=>x.run[i])?[`WATER ${f(o.tw.T[i])} °C`,'#d98a00',`${o.tw.on[i]?`${o.tw.on[i]} cell${o.tw.on[i]===1?'':'s'} at ${+lvRating(o.tw.u,'fctl')===1?f(o.tw.f[i]*100,0)+' %':'full'} speed · ${f(o.tw.kw[i],1)} kW`:'fans off'} · wet-bulb ${f(o.tw.wb[i])} °C`,true]:['OFF',GR,'',false]}); }
        else if(c.u.rej) B.push({uid:c.u.rej.id,at:i=>c.run[i]?[`REJECTS ${f(c.q[i]+c.p[i],1)} kW`,'#d98a00',`outdoor ${f(tr[i].tout)} °C`,true]:['OFF',GR,'',false]}); });});
  }
  return B;
}
/* pipes and ducts the cooling and air day animates: [pipe id, is it flowing at minute i] */
function lvCoolPipes(M){
  const cx=LIVE.cx,o=[]; if(!cx||!M.cool) return o;
  M.cool.comps.forEach((c,ci)=>c.pipes.forEach(pid=>o.push({pid,col:'#7b8da6',on:i=>!!cx.comps[ci].on[i]})));
  M.cool.wells.forEach((W,n)=>W.pipes.forEach(pid=>o.push({pid,col:'#2b6fd6',on:i=>cx.wells[n].Q[i]>.005})));
  M.cool.loops.forEach((L,li)=>{const x=cx.loops[li]; L.pipes.forEach(pid=>o.push({pid,col:'#2b6fd6',on:i=>x.pump[i]>0||x.Q[i]>0}));
    x.ch.forEach(c=>(c.u.cpipes||[]).forEach(pid=>o.push({pid,col:'#d98a00',on:i=>!!c.run[i]})));});
  if(cx.com) lvComPipes(M,o);
  return o;
}
/* dock tiles for these parts (the tile registry in live.js) */
LV_TILES.push(
  {id:'kHeat',group:'loads',label:'Heating circuit',unit:'kW',show:M=>!!(M.circs&&M.circs.length),
   update:(M,P,i)=>{const e=LIVE.tr[i].sh||[],q=e.reduce((a,x)=>a+x.q,0),d=e.reduce((a,x)=>a+x.d,0),T=e.length?e[0].T:0; lvSet('kHeat',lvf(q,2),`flow ${lvf(T,0)} °C${q<d-.05?` · asks ${lvf(d,2)} kW`:''}`,q<d-.05?'#d98a00':'');}},
  {id:'kSpace',group:'loads',label:'Space heating',unit:'kW',show:M=>!!(M.ems&&M.ems.some(e=>e.tank>=0)),
   update:(M,P,i)=>{const e=LIVE.tr[i].em||[],q=e.reduce((a,x)=>a+x.q,0),d=e.reduce((a,x)=>a+x.d,0); lvSet('kSpace',lvf(q,2),q<d-.05?`asks ${lvf(d,2)} kW`:`${M.ems.length} emitter${M.ems.length===1?'':'s'}`,q<d-.05?'#d98a00':'');}},
  {id:'kCool',group:'sources',label:'Cooling',unit:'kW',show:M=>!!(LIVE.cx&&LIVE.cx.cold.length),
   update:(M,P,i)=>{const L=LIVE.cx.loops,n=LIVE.cx.wells.reduce((a,o)=>a+o.Q[i],0),q0=L.reduce((a,o)=>a+o.Q[i],0),q=q0+n,el=L.reduce((a,o)=>a+o.ch.reduce((b,c)=>b+c.p[i],0),0),W=L.find(o=>!o.split);
     lvSet('kCool',lvf(q,1),`${el>0?'EER '+lvf(q0/el,1)+(W?' · ':''):''}${W?'loop '+lvf(W.Tl[i])+' °C':''}${n>0?(L.length?' · ':'')+lvf(n,1)+' kW from the ground or water':''}`,q>0?'#2b6fd6':'');}},
  {id:'kVent',group:'distribution',label:'Ventilation',unit:'kW',show:M=>!!(LIVE.cx&&LIVE.cx.comps.length),
   update:(M,P,i)=>{const C=LIVE.cx.comps,fan=C.reduce((a,o)=>a+o.fan[i],0),rec=C.reduce((a,o)=>a+o.rec[i],0); lvSet('kVent',lvf(fan,2),Math.abs(rec)>.005?`fans · recovers ${lvf(rec,1)} kW`:'fans','');}},
  {id:'kAcGen',group:'sources',label:'Generators',unit:'kW',show:(M,P)=>!!P&&M.nets.some(n=>n.nodes.some(q=>q.r==='acgen')),
   update:(M,P,i)=>{let v=0; M.nets.forEach(n=>n.nodes.forEach(q=>{if(q.r==='acgen'&&P.nd[q.id]) v+=P.nd[q.id][i];})); lvSet('kAcGen',lvf(v,2),'wind, CHP, gensets, fuel cells',v>.005?'#1a9a4a':'');}},
  {id:'kH2',group:'storage',label:'Hydrogen',unit:'kWh',show:(M,P)=>!!P&&M.nets.some(n=>n.nodes.some(q=>q.r==='elz'||q.h2)),
   update:(M,P,i)=>lvSet('kH2',lvf(P.h2[i],1),'in store','')}
);
/* the day's totals for these parts, under the summary */
function lvXSummary(){
  const s=LIVE.sum,p=LIVE.pv&&LIVE.pv.sum,x=LIVE.cx&&LIVE.cx.T,f=lvf; let h='';
  if(s&&(s.esd>0||s.shd>0||s.qs>0||s.egen>0)) h+=`<h3 style="margin-top:10px">Heating</h3><div class="sg">${s.shd>0?`<div><b>${f(s.sh,1)} of ${f(s.shd,1)} kWh</b><span>heating circuit: heat delivered of what the building needed</span></div>`:''}${s.esd>0?`<div><b>${f(s.esp,1)} of ${f(s.esd,1)} kWh</b><span>space heat delivered of what the emitters asked</span></div>`:''}${s.qs>0?`<div><b>${f(s.qs,1)} kWh</b><span>solar heat</span></div>`:''}${s.egen>0?`<div><b>${f(s.egen,1)} kWh</b><span>electricity from the CHP</span></div>`:''}</div>`;
  if(x&&(x.cool>0||x.load>0)) h+=`<h3 style="margin-top:10px">Cooling</h3><div class="sg"><div><b>${f(x.cool,1)} kWh</b><span>cooling delivered · load ${f(x.load,1)} kWh</span></div><div><b>${f(x.chEl,1)} kWh</b><span>cooling-machine electricity${x.eer>0?' · daily EER (COP) '+f(x.eer,1):''}</span></div><div><b>${f(x.pump+x.rej,2)} kWh</b><span>pumps and heat-rejection fans</span></div>${x.nat>0?`<div><b>${f(x.nat,1)} kWh</b><span>of the cooling comes from a well, the sea or the ground</span></div>`:''}${x.heatIn>0?`<div><b>${f(x.heatIn,1)} kWh</b><span>heat that drives the absorption or adsorption machine</span></div>`:''}</div>${x.unmet?`<p class="lw">⚠ The chilled water was above 12 °C for ${x.unmet} min: add chiller capacity or a cold store.</p>`:''}${x.short?`<p class="lw">⚠ The chillers could not keep up for ${x.short} min, so the coils cooled less than they asked for: add chiller capacity or a cold store, or raise a demand limit.</p>`:''}${x.shortN?`<p class="lw">⚠ The well, sea intake or ground loop was at its limit for ${x.shortN} min, so the coils cooled less than they asked for: raise its largest cooling output if yours can give more, or add a chiller.</p>`:''}`;
  if(x&&x.fan>0) h+=`<h3 style="margin-top:10px">Air</h3><div class="sg"><div><b>${f(x.fan,1)} kWh</b><span>fan electricity</span></div>${x.rec>0.05||x.recC>0.05?`<div><b>${f(x.rec,1)} kWh</b><span>heat recovered from extract air${x.recC>0.05?' · '+f(x.recC,1)+' kWh of cooling':''}</span></div>`:''}${x.heater>0?`<div><b>${f(x.heater,1)} kWh</b><span>duct heater electricity</span></div>`:''}${x.ahuH>0?`<div><b>${f(x.ahuH,1)} kWh</b><span>AHU heating coil</span></div>`:''}${x.free>0?`<div><b>${f(x.free,1)} h</b><span>free cooling (economizer open)</span></div>`:''}${x.coil>0?`<div><b>${f(x.coil,1)} kWh</b><span>coil cooling</span></div>`:''}</div>`;
  if(p&&(p.acGen>0||p.elz>0||p.ev>0)) h+=`<h3 style="margin-top:10px">Generators, hydrogen and EV</h3><div class="sg">${p.acGen>0?`<div><b>${f(p.acGen,1)} kWh</b><span>from wind, CHP, gensets and fuel cells${p.acFuel>0?' · '+f(p.acFuel,1)+' kWh fuel':''}</span></div>`:''}${p.gasK>0?`<div><b>${f(p.gasC,2)}</b><span>cost of generator gas · ${f(p.gasK,1)} kWh from the gas grid</span></div><div><b>${f(p.gasCo2,1)} kg</b><span>CO₂ from generator gas</span></div>`:''}${p.elz>0||p.h2out>0?`<div><b>${f(p.h2in,1)} kWh in · ${f(p.h2out,1)} out</b><span>hydrogen made and used (${f(p.elz,1)} kWh into electrolysers)</span></div>`:''}${p.ev>0?`<div><b>${f(p.ev,1)} kWh</b><span>EV charging</span></div>`:''}</div>`;
  return h+lvComSummary();
}
/* dock charts for these parts (the chart registry in live.js) */
LV_CHARTS.push(
  {id:'cCool',group:'sources',title:'Cooling  kW',label:'Cooling load and chiller output',show:()=>!!(LIVE.cx&&LIVE.cx.cold.length),
   draw:c=>{const L=LIVE.cx.cold,sum=k=>Array.from({length:1440},(_,i)=>L.reduce((a,o)=>a+o[k][i],0)),ld=sum('L'),q=sum('Q'),mx=Math.max(1,...ld,...q)*1.1,Y=v=>c.p.y0+c.p.h*(1-v/mx);
     c.axis(Y,mx,[0,mx/2,mx]); c.line(ld,Y,'#8ea0b8',1.4); c.line(q,Y,'#2b6fd6',1.8); c.leg([['load','#8ea0b8'],[LIVE.cx.loops.length?'chillers':'cooling','#2b6fd6']],104);}},
  {id:'cLoop',group:'storage',title:'Chilled water  °C',label:'Chilled-water supply and return temperature',show:()=>!!(LIVE.cx&&LIVE.cx.loops.some(o=>!o.split)),
   draw:c=>{const L=LIVE.cx.loops.filter(o=>!o.split),Y=v=>c.p.y0+c.p.h*(1-Math.min(20,Math.max(0,v))/20); c.axis(Y,20,[0,7,12,20]);
     L.forEach((o,j)=>{c.line(Array.from(o.Tl),Y,lvCol(j),lvW(j)); c.line(Array.from(o.Tr),Y,lvCol(j),1.2,[4,3]);}); c.leg([['supply','#e07c10'],['return (dashed)','#e07c10'],['set 7 °C','#9aa7ba']],104);}},
  {id:'cChEl',group:'sources',title:'Chiller electricity  kW',label:'Chiller electricity and COP',show:()=>!!(LIVE.cx&&LIVE.cx.loops.some(o=>!o.split)),
   draw:c=>{const L=LIVE.cx.loops.filter(o=>!o.split),el=Array.from({length:1440},(_,i)=>L.reduce((a,o)=>a+o.ch.reduce((b,x)=>b+x.p[i],0),0)),q=Array.from({length:1440},(_,i)=>L.reduce((a,o)=>a+o.Q[i],0)),
     cop=el.map((e,i)=>e>0?q[i]/e:0),mx=Math.max(1,...el)*1.15,cm=Math.max(6,...cop)*1.1,Y=v=>c.p.y0+c.p.h*(1-v/mx),Yc=v=>c.p.y0+c.p.h*(1-v/cm);
     c.axis(Y,mx,[0,mx/2,mx]); c.line(cop,Yc,'#9aa7ba',1.2); c.line(el,Y,'#2b6fd6',1.8); c.leg([['electricity kW','#2b6fd6'],['COP (own scale)','#9aa7ba']],104);}},
  {id:'cEer',group:'sources',title:'EER of split / VRF units',label:'Split and VRF efficiency (EER) and outdoor temperature',show:()=>!!(LIVE.cx&&LIVE.cx.loops.some(o=>o.split&&o.Q.some(v=>v>0))),
   draw:c=>{const S_=LIVE.cx.loops.filter(o=>o.split),mx=Math.max(4,...S_.map(o=>Math.max(...o.ch[0].eer)))*1.15,Y=v=>c.p.y0+c.p.h*(1-v/mx),Yt=v=>c.p.y0+c.p.h*(1-Math.min(45,Math.max(0,v))/45);
     c.axis(Y,mx,[0,mx/2,mx]); c.line(c.tr.map(r=>r.tout),Yt,'#c9d1dc',1.2); S_.forEach((o,j)=>c.line(Array.from(o.ch[0].eer),Y,lvCol(j),lvW(j))); c.leg([['EER','#2b6fd6'],['outdoor (0–45 °C)','#c9d1dc']],104);}},
  {id:'cAhu',group:'distribution',title:'Air-handling unit  kW',label:'AHU coil loads, wheel recovery and outdoor-air share',show:()=>!!(LIVE.cx&&LIVE.cx.comps.some(o=>o.A)),
   draw:c=>{const o=LIVE.cx.comps.find(o=>o.A),mx=Math.max(5,...o.heat,...o.coil,...o.rec)*1.15,Y=v=>c.p.y0+c.p.h*(1-v/mx),Yp=v=>c.p.y0+c.p.h*(1-v);
     c.axis(Y,mx,[0,mx/2,mx]); c.line(Array.from(o.ox),Yp,'#c9d1dc',1.2,[4,3]); c.line(Array.from(o.rec,v=>Math.max(0,v)),Y,'#7d52d8',1.4); c.line(Array.from(o.heat),Y,'#d98a00',1.8); c.line(Array.from(o.coil),Y,'#2b6fd6',1.8);
     c.leg([['heating coil','#d98a00'],['cooling coil','#2b6fd6'],['wheel recovery','#7d52d8'],['outdoor air share (0–100 %)','#c9d1dc']],104);}},
  {id:'cAir',group:'distribution',title:'Air  °C',label:'Outdoor, intake, supply, extract and exhaust air',show:()=>!!(LIVE.cx&&LIVE.cx.comps.length),
   draw:c=>{const o=LIVE.cx.comps[0],tr=c.tr,Y=v=>c.p.y0+c.p.h*(1-(Math.min(40,Math.max(-10,v))+10)/50); c.axis(Y,40,[-10,0,20,40]);
     c.line(tr.map(r=>r.tout),Y,'#8ea0b8',1.2); c.line(Array.from(o.Tin),Y,'#f0932b',1.4); if(o.mix) c.line(Array.from(o.Tr),Y,'#2b6fd6',1.4); c.line(Array.from(o.Ts),Y,'#1a9a4a',1.8);
     if(o.hasRec){ c.line(Array.from(o.Tx),Y,'#7d52d8',1.4,[4,3]); c.leg([['outdoor','#8ea0b8'],['intake','#f0932b'],['supply','#1a9a4a'],['exhaust (dashed)','#7d52d8']],104); } else c.leg([['outdoor','#8ea0b8'],['intake','#f0932b'],...(o.mix?[['mixed','#2b6fd6']]:[]),['supply','#1a9a4a']],104);}},
  {id:'cAirW',group:'distribution',title:'Air humidity  %',label:'Outdoor, supply, extract and exhaust air humidity',show:()=>!!(LIVE.cx&&LIVE.cx.comps.length),
   draw:c=>{const o=LIVE.cx.comps[0],tr=c.tr,Y=v=>c.p.y0+c.p.h*(1-Math.min(100,Math.max(0,v))/100); c.axis(Y,100,[0,50,100]);
     c.line(tr.map((r,i)=>Psy.RH(r.tout,o.Wo[i])),Y,'#8ea0b8',1.2); c.line(Array.from(o.Ts,(T,i)=>Psy.RH(T,o.Ws[i])),Y,'#1a9a4a',1.8); c.line(tr.map(()=>LV_ZONE_RH),Y,'#2b6fd6',1.2);
     if(o.hasRec) c.line(Array.from(o.Tx,(T,i)=>Psy.RH(T,o.Wx[i])),Y,'#7d52d8',1.4,[4,3]);
     c.leg([['outdoor','#8ea0b8'],['supply','#1a9a4a'],['extract','#2b6fd6']].concat(o.hasRec?[['exhaust (dashed)','#7d52d8']]:[]),104);}}
);
