/* Live demo, cooling and air. Read from the drawing alongside the heat day (live.js):
   - air systems: parts joined by air ducts (fluid 'a'). Fans move the air; a recovery unit, an earth duct or a solar air heater changes its
     temperature; a cooling coil, air handler or computer-room unit cools it; an electric duct heater warms it.
   - chilled-water loops: chillers and the coils, chilled beams, fan-coils and cold stores on their chilled side (fluid 'c', or water and glycol
     that share pumps and valves). A chiller's condenser side finds its dry cooler or cooling tower, which sets its condensing temperature.
   The day is worked out minute by minute after the heat day, from the same outdoor temperature. It never changes the heat day.
   Every simulated part also gets a badge on the drawing: a pill with what it does this minute and a line under it (lvBadges). */
const LV_RHOCP=1.2*1.006/3600;      // kW per (m³/h · K) for air
const LV_ZONE_T=21, LV_ZONE_RH=50, LV_SUP_T=19;    // room air (the extract side of a recovery unit) and the supply temperature a duct heater holds
function lvCoolModel(role,adj,cold){
  const R=u=>role(u),liq=p=>['w','c','y'].includes(p.f),fl=(uid,pid)=>{const u=unit(uid),q=u&&findPort(u,pid);return q?q.fluid:'';};
  /* air systems: everything joined by air ducts */
  const aadj={}; S.units.forEach(u=>aadj[u.id]=[]);
  S.pipes.forEach(p=>{if(p.f==='a'&&aadj[p.a.u]&&aadj[p.b.u]){aadj[p.a.u].push({to:p.b.u,pipe:p.id});aadj[p.b.u].push({to:p.a.u,pipe:p.id});}});
  const seenA=new Set(),comps=[];
  S.units.forEach(u0=>{ if(seenA.has(u0.id)||!aadj[u0.id].length) return; const ids=[u0.id],pipes=new Set(); seenA.add(u0.id);
    for(let i=0;i<ids.length;i++) aadj[ids[i]].forEach(e=>{pipes.add(e.pipe); if(!seenA.has(e.to)){seenA.add(e.to);ids.push(e.to);}});
    const us=ids.map(unit),of=r=>us.filter(u=>R(u)===r),coils=of('coil'),fans=of('fan');
    if(!fans.length&&!coils.length&&!of('arec').length&&!of('ahuc').length) return;
    const racks=of('cload').filter(u=>simOf(defOf(u)).k==='it'),crah=coils.find(u=>simOf(defOf(u)).k==='crah');
    const itKw=racks.reduce((a,u)=>a+Math.max(0,+lvRating(u,'cap')||0),0);
    const ahus=of('ahuc'),V=ahus.length?Math.max(100,+lvRating(ahus[0],'flow')||5000):fans.length?Math.max(...fans.map(u=>specVal(u,'flow',psyOf().flow))):crah?Math.max(500,itKw*3600/(1.2*1.006*12)):psyOf().flow;     // a computer-room unit moves enough air for a 12 K rise over the racks
    comps.push({ids,pipes:[...pipes],ahus,fans,recs:of('arec'),ducts:of('aduct'),heats:of('aheat'),coils,racks,zones:of('zone'),mix:us.find(returnsRoomAir)||null,V,itKw,crah:!!crah,run24:racks.length>0});});
  /* chilled loops: from each chiller's chilled nozzles, through pumps, valves, fittings and cold stores, to the cooling loads */
  const pass=LV_PASS.concat('store','cstore'),loops=[],inLoop={};
  S.units.filter(u=>R(u)==='chill').forEach(c=>{
    let L=inLoop[c.id]; if(!L){L={chillers:[],pumps:new Set(),stores:new Set(),loads:new Set(),pipes:new Set()};loops.push(L);}
    L.chillers.push(c); inLoop[c.id]=L;
    const q=[],seen=new Set([c.id]),side=f=>S.pipes.filter(p=>liq(p)&&((p.a.u===c.id&&fl(c.id,p.a.p)===f)||(p.b.u===c.id&&fl(c.id,p.b.p)===f)));
    side('c').forEach(p=>{L.pipes.add(p.id); const o=p.a.u===c.id?p.b.u:p.a.u; if(!seen.has(o)){seen.add(o);q.push(o);}});
    while(q.length){ const id=q.shift(),u=unit(id),r=R(u);
      if(r==='chill'){ if(!L.chillers.includes(u)){L.chillers.push(u);inLoop[id]=L;} continue; }
      if(r==='mover') L.pumps.add(id); else if(r==='store'||r==='cstore') L.stores.add(id); else if(['coil','cload','emit','ahuc'].includes(r)){L.loads.add(id); continue;}
      if(!pass.includes(r)) continue;
      adj[id].forEach(e=>{const p=S.pipes.find(x=>x.id===e.pipe); if(!p||!liq(p)) return; L.pipes.add(p.id); if(!seen.has(e.to)){seen.add(e.to);q.push(e.to);}});}
    /* the condenser side: a dry cooler or tower, and the pumps on the way */
    const cq=[],cs=new Set([c.id]); c.cpumps=[]; c.rej=null; c.cpipes=[];
    side('w').forEach(p=>{c.cpipes.push(p.id); const o=p.a.u===c.id?p.b.u:p.a.u; if(!cs.has(o)){cs.add(o);cq.push(o);}});
    while(cq.length){ const id=cq.shift(),u=unit(id),r=R(u); if(r==='rej'){c.rej=c.rej||u;continue;} if(r==='mover') c.cpumps.push(id); if(!LV_PASS.includes(r)) continue;
      adj[id].forEach(e=>{const p=S.pipes.find(x=>x.id===e.pipe); if(!p||!liq(p)) return; c.cpipes.push(p.id); if(!cs.has(e.to)){cs.add(e.to);cq.push(e.to);}});}
  });
  const lp=loops.map(L=>({chillers:L.chillers,pumps:[...L.pumps],stores:[...L.stores],loads:[...L.loads],pipes:[...L.pipes]}));
  /* split and VRF systems: an outdoor unit and the indoor units on its refrigerant pipes. They have no water loop; each indoor unit asks for its room's cooling load. */
  S.units.filter(u=>R(u)==='odu').forEach(o=>{ const seen=new Set([o.id]),q=[o.id],idus=[],pipes=[]; o.cpumps=[]; o.rej=null; o.cpipes=[];
    while(q.length){ const id=q.shift(); adj[id].forEach(e=>{ const p=S.pipes.find(x=>x.id===e.pipe); if(!p||p.f!=='r') return; pipes.push(p.id); if(seen.has(e.to)) return; seen.add(e.to); const t=unit(e.to),r=R(t); if(r==='idu') idus.push(t); if(r!=='odu') q.push(e.to); }); }
    lp.push({split:true,chillers:[o],pumps:[],stores:[],loads:idus.map(u=>u.id),pipes:[...new Set(pipes)]}); });
  const any=comps.length>0||lp.length>0;
  const sig=JSON.stringify([comps.map(c=>[c.ids,c.V,c.itKw,c.ids.map(id=>unit(id).s||{})]),lp.map(L=>[L.chillers.map(c=>[c.id,c.s||{},c.rej&&c.rej.id,c.cpumps]),L.pumps,L.stores.map(id=>unit(id).s||{}),L.loads,L.pipes])]);
  return {any,comps,loops:lp,sig};
}
/* the cooling and air day: returns per-minute traces, day totals and the part badges */
function lvCoolAir(M,tr){
  const C=M.cool; if(!C||!C.any) return null;
  const P=LIVE.params,[rise,set,peak]=LV_SUN[P.climate],ps=psyOf(),Z=()=>new Float32Array(1440),cap=u=>Math.max(0,+lvRating(u,'cap')||0);
  const T={ahuH:0,free:0,fan:0,rec:0,recC:0,heater:0,coil:0,cool:0,chEl:0,pump:0,rej:0,heatIn:0,unmet:0,load:0};
  const occ=h=>h>=8&&h<18?1:.2,coolProf=(h,Tout)=>occ(h)*Math.min(1.2,Math.max(0,(Tout-16)/14));      // a terminal's own load: occupied hours, warmer days
  const coilQ={};      // cooling load of each coil in an air system, per minute
  const comps=C.comps.map(c=>{
    const o={on:Z(),Tin:Z(),Ts:Z(),rec:Z(),heat:Z(),fan:Z(),coil:Z(),V:c.V,Wo:Z(),Wr:Z(),Tr:Z(),Ws:Z(),Tx:Z(),Wx:Z(),hasRec:c.recs.length>0,mix:c.mix};
    c.coils.forEach(u=>coilQ[u.id]=Z()); c.ahus.forEach(u=>coilQ[u.id]=Z());
    const A=c.ahus[0]?(()=>{const u=c.ahus[0],g=k=>+lvRating(u,k),D=ahuDrops(u,c.V);return {u,econ:g('econ'),oamin:Math.min(1,Math.max(0,g('oamin')/100)),tlim:g('tlim'),hlim:g('hlim'),wheel:Math.min(.95,Math.max(0,g('wheel')/100)),tsp:g('tsp'),hcap:g('hcap'),ccap:g('ccap'),D,fan:D.supKw+D.retKw};})():null;
    o.ox=Z(); o.free=Z(); o.A=A;
    const mx=c.mix?mixShare(c.mix):1;      // a mixing box with a room return: only this share of the air comes from outdoors
    const eff=c.recs.length?1-c.recs.reduce((a,u)=>a*(1-Math.min(.95,Math.max(0,+lvRating(u,'eff')||0)/100)),1):0;
    const latF=u=>/enthalpy|desiccant/i.test(defOf(u).name)?.8:/rotary/i.test(defOf(u).name)?.6:0,lat=c.recs.length?1-c.recs.reduce((a,u)=>a*(1-latF(u)*Math.min(.95,Math.max(0,+lvRating(u,'eff')||0)/100)),1):0,Wex=Psy.W(LV_ZONE_T,LV_ZONE_RH,ps.P);      // moisture moved by a wheel or an enthalpy core: a share of the sensible effectiveness
    const mcp=LV_RHOCP*c.V,heatCap=c.heats.filter(u=>simOf(defOf(u)).k==='elec').reduce((a,u)=>a+cap(u),0),sunCap=c.heats.filter(u=>simOf(defOf(u)).k==='sun').reduce((a,u)=>a+cap(u),0);
    const fanKw=c.fans.reduce((a,u)=>a+specVal(u,'flow',ps.flow)/3600*(+lvRating(u,'sfp')||1.2),0);      // specific fan power 1.2 kW per m³/s
    for(let m=0;m<1440;m++){ const h=m/60,Tout=tr[m].tout,on=c.run24||(h>=6&&h<22); o.on[m]=on?1:0;
      const sun=h<=rise||h>=set?0:peak*Math.pow(Math.sin(Math.PI*(h-rise)/(set-rise)),LV_SUN_SHAPE);
      if(A){ const Wo=Psy.W(Tout,ps.RH,ps.P),Wex=Psy.W(LV_ZONE_T,LV_ZONE_RH,ps.P); o.Wo[m]=Wo; o.Tin[m]=Tout; o.Tx[m]=LV_ZONE_T; o.Wx[m]=Wex;
        if(!on){ o.Ts[m]=Tout; o.Ws[m]=Wo; o.Tr[m]=Tout; o.Wr[m]=Wo; continue; }      // stopped: dampers closed, nothing moves
        const hO=Psy.h(Tout,Wo),hR=Psy.h(LV_ZONE_T,Wex),free=A.econ===1?(Tout<A.tlim&&Tout<LV_ZONE_T):A.econ===2?(hO<hR&&hO<A.hlim):false;      // free-cooling changeover: dry-bulb or enthalpy
        let x=A.oamin; if(free) x=Tout<A.tsp?Math.min(1,Math.max(A.oamin,(LV_ZONE_T-A.tsp)/(LV_ZONE_T-Tout))):1;      // cold outdoor air: mix it back to the set-point; mild: all outdoor air
        const wOn=A.wheel>0&&!free,Toa=wOn?Tout+A.wheel*(LV_ZONE_T-Tout):Tout,Tm=(1-x)*LV_ZONE_T+x*Toa,Wm=(1-x)*Wex+x*Wo;
        o.rec[m]=wOn?mcp*x*(Toa-Tout):0; if(wOn) o.Tx[m]=LV_ZONE_T-(Toa-Tout);
        let Tc=Tm,Wc=Wm,qh=0,qc=0;
        if(Tm<A.tsp-.05){ qh=Math.min(A.hcap,mcp*(A.tsp-Tm)); Tc=Tm+qh/mcp; }
        else if(Tm>A.tsp+.05){ const Wl=Math.min(Wm,Psy.W(A.tsp,95,ps.P)),q=Math.max(0,c.V/3600/Psy.v(Tm,Wm,ps.P)*(Psy.h(Tm,Wm)-Psy.h(A.tsp,Wl))); qc=Math.min(A.ccap,q); const f=q>0?qc/q:0; Tc=Tm-(Tm-A.tsp)*f; Wc=Wm-(Wm-Wl)*f; }
        o.Tr[m]=Tm; o.Wr[m]=Wm; o.Ts[m]=Tc; o.Ws[m]=Wc; o.heat[m]=qh; o.coil[m]=qc; coilQ[A.u.id][m]=qc; o.fan[m]=A.fan; o.ox[m]=x; o.free[m]=free?1:0;
        T.fan+=A.fan/60; T.ahuH+=qh/60; T.coil+=qc/60; T.free+=free?1/60:0; if(o.rec[m]>0) T.rec+=o.rec[m]/60; else T.recC-=o.rec[m]/60; continue; }
      let Ti=Tout; if(c.ducts.length) Ti=Tout+.6*(10-Tout);      // an earth duct brings the air 60 % of the way to the ground's 10 °C
      if(sunCap>0) Ti+=sunCap*sun/.9/mcp;
      const Ts=Ti+eff*(LV_ZONE_T-Ti),Wo=Psy.W(Tout,ps.RH,ps.P),Wr=Wo+lat*(Wex-Wo); o.Tin[m]=Ti; o.Wo[m]=Wo; o.Wr[m]=Wr; o.Tr[m]=Ts; o.Ws[m]=Wo; o.Tx[m]=LV_ZONE_T-(Ts-Ti); o.Wx[m]=Wex-(Wr-Wo); if(!on){o.Ts[m]=Ti; continue;}      // stopped: no air moves, the temperatures are what it would take in
      o.rec[m]=mx*mcp*(Ts-Ti); let Tc=Ts,Wc=Wr; o.ox[m]=mx;
      if(c.mix){ Tc=mx*Ts+(1-mx)*LV_ZONE_T; Wc=mx*Wr+(1-mx)*Wex; o.Tr[m]=Tc; o.Wr[m]=Wc; }
      if(c.crah){ const q=c.itKw; c.coils.forEach(u=>coilQ[u.id][m]=q/c.coils.length); o.coil[m]=q; }
      else c.coils.forEach(u=>{ const Tl=specVal(u,'Tl',13),Wi=Wc,Wl=Math.min(Wi,Psy.W(Tl,specVal(u,'RHl',95),ps.P));      // leaving state set on the coil; the air keeps its moisture until the coil
        if(Tc>Tl){ const rho=1/Psy.v(Tc,Wi,ps.P),q=Math.max(0,rho*c.V/3600*(Psy.h(Tc,Wi)-Psy.h(Tl,Wl))); coilQ[u.id][m]=q; o.coil[m]+=q; Tc=Tl; Wc=Wl; } });
      const hq=Math.min(heatCap,mcp*Math.max(0,LV_SUP_T-Tc)); o.heat[m]=hq; o.Ts[m]=Tc+hq/mcp; o.Ws[m]=Wc;
      o.fan[m]=fanKw+(c.crah&&!c.fans.length?.04*c.itKw:0);
      T.fan+=o.fan[m]/60; T.heater+=hq/60; T.coil+=o.coil[m]/60; if(o.rec[m]>0) T.rec+=o.rec[m]/60; else T.recC-=o.rec[m]/60; }
    return o;});
  /* chilled loops: the chillers hold 7 °C. They modulate down to a quarter of their output, stop below that, and start again 1.5 K above. */
  const loops=C.loops.map(L=>{
    if(L.split){      /* split / VRF: capacity falls and EER drops as the outdoor air warms past 35 °C; an inverter compressor does better at part load. The room asks for the rated output of its indoor units, in occupied hours and on warm days. */
      const u=L.chillers[0],sm=simOf(defOf(u)),rcap=Math.max(1,cap(u)||7),r0=Math.max(.5,+lvRating(u,'cop')||3.2),vrf=sm.k==='vrf';
      const c={u,k:sm.k||'split',cap:rcap,cop:r0,q:Z(),p:Z(),eer:Z(),run:Z()},o={Tl:Z(),L:Z(),Q:Z(),pump:Z(),ch:[c],split:true,Tout:Z()};
      for(let m=0;m<1440;m++){ const h=m/60,Tout=tr[m].tout,ld=L.loads.reduce((a,id)=>a+cap(unit(id)),0)*coolProf(h,Tout),capNow=rcap*Math.max(.6,1-.012*Math.max(0,Tout-35));
        const Q=Math.min(capNow,ld),plr=Math.min(1,Q/capNow); o.L[m]=ld; o.Tout[m]=Tout; if(Q<=.05) continue;
        const eer=Math.max(1.5,Math.min(1.5*r0,r0*(1-.03*(Tout-35))*(1+(vrf?.35:.25)*(1-plr))));      // full-load EER falls 3 % per K above 35 °C; part load adds up to 25 % (35 % for a VRF)
        c.q[m]=Q;c.eer[m]=eer;c.p[m]=Q/eer;c.run[m]=1;o.Q[m]=Q;o.pump[m]=.03*Q;      // the indoor-unit fans
        T.chEl+=c.p[m]/60; T.pump+=o.pump[m]/60; T.cool+=Q/60; if(ld>Q+.05) T.unmet++; }
      for(let m=0;m<1440;m++) T.load+=o.L[m]/60;
      return o; }
    const sp=7,mass=L.stores.reduce((a,id)=>a+Math.max(1,+lvRating(unit(id),'kwh')||10)/(LV_CPW*10),0)+150*L.chillers.length;      // litres: cold stores at a 10 K swing, plus the pipes
    const ch=L.chillers.map(u=>{const sm=simOf(defOf(u)),k=sm.k||'water',rej=u.rej?simOf(defOf(u.rej)).dT:null;
      return {u,k,cap:Math.max(1,cap(u)||20),cop:Math.max(.1,+lvRating(u,'cop')||5),dT:k==='air'?15:rej!=null?rej+5:10,on:false,onFor:0,q:Z(),p:Z(),eer:Z(),run:Z()};});
    const o={Tl:Z(),Tr:Z(),L:Z(),Q:Z(),pump:Z(),ch},capAll=ch.reduce((a,c)=>a+c.cap,0)||1;
    let Tl=sp+.5;
    for(let m=0;m<1440;m++){ const h=m/60,Tout=tr[m].tout;
      let Ld=0; L.loads.forEach(id=>{const u=unit(id); Ld+=coilQ[id]?coilQ[id][m]:cap(u)*(simOf(defOf(u)).k==='it'?1:coolProf(h,Tout));});
      let need=Ld+(Tl-sp)*mass*LV_CPW*60,Q=0;
      ch.forEach((c,s)=>{ if(!c.on&&Tl>sp+1.5+s){c.on=true;c.onFor=0;}
        const Tc=Tout+c.dT,Te=Tl-5,capNow=c.cap*Math.min(1.15,Math.max(.6,1-.01*(Tc-40)));
        if(c.on){ c.onFor++; if(need<.25*capNow&&c.onFor>=5&&Tl<sp+.5){c.on=false;return;}
          const q=Math.min(capNow,Math.max(.25*capNow,need)); need-=q; Q+=q;
          const eer=c.k==='abs'?c.cop:Math.max(1.5,Math.min(9,.5*(Te+273.15)/Math.max(6,Tc-Te)*c.cop/(.5*275.15/43)));      // Carnot-based, set against the rated value at 2 °C evaporating and 45 °C condensing
          c.q[m]=q; c.eer[m]=eer; c.p[m]=c.k==='abs'?.02*q:q/eer; c.run[m]=1;
          T.chEl+=c.p[m]/60; T.rej+=c.u.rej?(q+c.p[m])*.02/60:0; if(c.k==='abs') T.heatIn+=q/c.cop/60; } });
      Tl+=(Ld-Q)/60/(mass*LV_CPW); o.Tl[m]=Tl; o.Tr[m]=Tl+(Ld>0?Math.min(8,5*Ld/capAll+.5):0); o.L[m]=Ld; o.Q[m]=Q; if(Tl>12) T.unmet++;
      const pw=(Ld>0||Q>0)?L.pumps.reduce((a,id)=>a+Math.max(0,+lvRating(unit(id),'pw')||0),0):0; o.pump[m]=pw;
      ch.forEach(c=>{ if(c.run[m]) o.pump[m]+=c.u.cpumps.reduce((a,id)=>a+Math.max(0,+lvRating(unit(id),'pw')||0),0); });
      T.pump+=o.pump[m]/60; T.cool+=Q/60; T.load+=Ld/60; }
    return o;});
  T.eer=T.chEl>0?T.cool/T.chEl:0;
  /* electric power of each part, minute by minute (kW), for the wires and the grid connection (livePv) */
  const el={},add=(id,at)=>{const a=el[id]=el[id]||Z(); for(let m=0;m<1440;m++) a[m]+=at(m);},pwOf=id=>Math.max(0,+lvRating(unit(id),'pw')||0);
  loops.forEach((o,i)=>{ const L=C.loops[i];
    o.ch.forEach(c=>{ add(c.u.id,m=>c.p[m]+(o.split?o.pump[m]:0));      // the indoor units of a split system get their fan power from the outdoor unit
      if(o.split) return; c.u.cpumps.forEach(id=>add(id,m=>c.run[m]?pwOf(id):0)); if(c.u.rej) add(c.u.rej.id,m=>c.run[m]?(c.q[m]+c.p[m])*.02:0); });
    if(!o.split) L.pumps.forEach(id=>add(id,m=>o.L[m]>0||o.Q[m]>0?pwOf(id):0)); });
  comps.forEach((o,i)=>{ const c=C.comps[i]; if(o.A){ add(o.A.u.id,m=>o.fan[m]); return; }
    c.fans.forEach(u=>{const kw=specVal(u,'flow',ps.flow)/3600*(+lvRating(u,'sfp')||1.2); add(u.id,m=>o.on[m]*kw);});
    const hs=c.heats.filter(u=>simOf(defOf(u)).k==='elec'),hc=hs.reduce((a,u)=>a+cap(u),0); hs.forEach(u=>add(u.id,m=>hc>0?o.heat[m]*cap(u)/hc:0));
    if(c.crah&&!c.fans.length) add(c.coils.find(u=>simOf(defOf(u)).k==='crah').id,m=>o.fan[m]); });
  S.units.forEach(u=>{const s=simOf(defOf(u)); if(s&&s.r==='cload'&&s.k==='it') add(u.id,()=>cap(u));});      // a rack turns all its electricity into heat
  return {comps,loops,coilQ,T,el};
}
/* ---------------- badges: a pill over each simulated family part and a line under it ---------------- */
function lvBadges(M){
  const B=[],tr=LIVE.tr,pv=LIVE.pv,cx=LIVE.cx,f=lvf,G='#1a9a4a',GR='#8a96a6',BL='#2b6fd6';
  (M.ems||[]).forEach((e,j)=>B.push({uid:e.id,at:i=>{const x=tr[i].em&&tr[i].em[j]; if(e.tank<0) return ['NOT CONNECTED','#b3bcc9','pipe it to a store, directly or through a pump',false];
    return x&&x.q>0.005?[`${f(x.q,2)} kW`,x.q<x.d-.05?'#d98a00':G,x.q<x.d-.05?`asks ${f(x.d,2)} kW · store too cool`:'space heating',true]:['OFF',GR,'',false];}}));
  (M.circs||[]).forEach((c,j)=>B.push({uid:c.id,at:i=>{const x=tr[i].sh&&tr[i].sh[j]; if(!c.srcs.length) return ['NOT CONNECTED','#b3bcc9','pipe it to a heat pump or boiler, directly or through a pump',false];
    return x&&x.q>0.005?[`${f(x.q,2)} kW`,x.q<x.d-.05?'#d98a00':G,x.q<x.d-.05?`asks ${f(x.d,2)} kW · source busy or too weak at ${f(x.T,0)} °C`:`flow ${f(x.T,0)} °C · room ${f(c.room,0)} °C`,true]:['OFF',GR,x&&x.d>0?`asks ${f(x.d,2)} kW · hot water first`:`outdoor ${f(tr[i].tout)} °C: no heating needed`,false];}}));
  const [rise,set,peak]=LV_SUN[LIVE.params.climate],sunAt=i=>{const h=i/60;return h<=rise||h>=set?0:peak*Math.pow(Math.sin(Math.PI*(h-rise)/(set-rise)),LV_SUN_SHAPE);};
  (M.hps||[]).forEach((H,k)=>{ if(!H.srcId) return;      // a ground loop, well, sea intake or solar collector that a heat pump draws its heat from
    B.push({uid:H.srcId,at:i=>{const T=H.Tsrc!=null?H.Tsrc:tr[i].tout+25*sunAt(i),on=tr[i].hp[k]&&tr[i].hp[k].on; return on?[`SOURCE ${f(T)} °C`,G,'feeds the heat pump',true]:['IDLE',GR,`${f(T)} °C`,false];}});});
  if(pv&&pv.nd) Object.keys(pv.nd).forEach(id=>{const u=unit(id); if(!u) return; const r=SIM[defOf(u).name]||{},a=pv.nd[id];
    B.push({uid:id,at:i=>{const v=a[i]; if(r.r==='elz') return v>.005?[`${f(v,2)} kW`,BL,'making hydrogen from surplus',true]:['IDLE',GR,`hydrogen in store ${f(pv.h2[i],1)} kWh`,false];
      if(r.r==='load') return v>.005?[`CHARGING ${f(v,1)} kW`,BL,'',true]:['IDLE',GR,'charges 18:00–23:00',false];
      return v>.005?[`${f(v,2)} kW`,G,r.k==='wind'?'wind':r.k==='chp'?'from the CHP':'on demand',true]:['OFF',GR,'',false];}});});
  if(cx){
    (M.cool.comps||[]).forEach((c,ci)=>{const o=cx.comps[ci]; if(!o) return;
      c.ahus.forEach(u=>B.push({uid:u.id,at:i=>o.on[i]?[o.free[i]?'FREE COOLING':o.heat[i]>.05?`HEATS ${f(o.heat[i],1)} kW`:o.coil[i]>.05?`COOLS ${f(o.coil[i],1)} kW`:'HOLDING',o.free[i]?G:o.heat[i]>.05?'#d98a00':BL,`outdoor air ${f(o.ox[i]*100,0)} % · mixed ${f(o.Tr[i])} → supply ${f(o.Ts[i])} °C · fans ${f(o.fan[i],1)} kW`,true]:['OFF',GR,'runs 06:00–22:00',false]}));
      c.fans.forEach(u=>B.push({uid:u.id,at:i=>o.on[i]?[`${f(o.fan[i]/Math.max(1,c.fans.length),2)} kW`,G,`${f(specVal(u,'flow',psyOf().flow),0)} m³/h`,true]:['OFF',GR,'runs 06:00–22:00',false]}));
      c.recs.forEach(u=>B.push({uid:u.id,at:i=>o.on[i]?[o.rec[i]>=0?`RECOVERS ${f(o.rec[i],1)} kW`:`PRE-COOLS ${f(-o.rec[i],1)} kW`,G,`air ${f(o.Tin[i])} → ${f(o.Tin[i]+o.rec[i]/(LV_RHOCP*o.V))} °C`,true]:['OFF',GR,'',false]}));
      if(c.mix) B.push({uid:c.mix.id,at:i=>o.on[i]?[`MIXED ${f(o.Tr[i])} °C`,G,`outdoor air ${f(o.ox[i]*100,0)} %`,true]:['OFF',GR,'',false]});
      c.ducts.forEach(u=>B.push({uid:u.id,at:i=>o.on[i]?[`${f(o.Tin[i])} °C OUT`,G,`outdoor ${f(tr[i].tout)} °C`,true]:['OFF',GR,'',false]}));
      c.heats.forEach(u=>B.push({uid:u.id,at:i=>o.on[i]&&o.heat[i]>.005?[`${f(o.heat[i],2)} kW`,'#d98a00',`supply ${f(o.Ts[i])} °C`,true]:['OFF',GR,'',false]}));
      c.coils.forEach(u=>{const q=cx.coilQ[u.id]; B.push({uid:u.id,at:i=>q&&q[i]>.005?[`COOLS ${f(q[i],1)} kW`,BL,c.crah?'IT racks':'from the air',true]:['OFF',GR,'',false]});});
      c.racks.forEach(u=>B.push({uid:u.id,at:i=>[`${f(+lvRating(u,'cap')||0,1)} kW HEAT`,'#c0281c','runs 24 h',true]}));
      c.zones.forEach(u=>B.push({uid:u.id,at:i=>o.on[i]?[`SUPPLY ${f(o.Ts[i])} °C`,G,`${f(c.V,0)} m³/h`,true]:['NO AIR',GR,'',false]}));});
    M.cool.loops.forEach((L,li)=>{const o=cx.loops[li]; if(!o) return;
      if(L.split){ const c=o.ch[0]; B.push({uid:c.u.id,at:i=>c.run[i]?[`COOLING ${f(c.q[i],1)} kW`,BL,`EER ${f(c.eer[i],1)} · ${f(c.p[i],2)} kW el · outdoor ${f(o.Tout[i])} °C`,true]:['STANDBY',GR,`outdoor ${f(o.Tout[i])} °C`,false]});
        const tot=L.loads.reduce((a,x)=>a+Math.max(0,+lvRating(unit(x),'cap')||0),0)||1;
        L.loads.forEach(id=>{ const sh=Math.max(0,+lvRating(unit(id),'cap')||0)/tot; B.push({uid:id,at:i=>o.L[i]>.005?[`${f(o.Q[i]*sh,1)} kW`,BL,o.Q[i]<o.L[i]-.05?`asks ${f(o.L[i]*sh,1)} kW · outdoor unit too small`:'cooling the room',true]:['OFF',GR,'',false]}); }); return; }
      o.ch.forEach(c=>B.push({uid:c.u.id,at:i=>c.run[i]?[`COOLING ${f(c.q[i],1)} kW`,BL,c.k==='abs'?`needs ${f(c.q[i]/c.cop,1)} kW of heat`:`EER ${f(c.eer[i],1)} · ${f(c.p[i],2)} kW el`,true]:['STANDBY',GR,`loop ${f(o.Tl[i])} °C`,false]}));
      L.loads.forEach(id=>{ if(cx.coilQ[id]) return; B.push({uid:id,at:i=>o.L[i]>.005?[`${f(o.L[i]/L.loads.length,1)} kW`,BL,`chilled water ${f(o.Tl[i])} °C`,true]:['OFF',GR,'',false]});});
      L.stores.forEach(id=>B.push({uid:id,at:i=>[`${f(o.Tl[i])} °C`,o.Tl[i]>12?'#c0281c':BL,'chilled store',true]}));
      L.pumps.forEach(id=>B.push({uid:id,at:i=>o.pump[i]>0?[`${f(+lvRating(unit(id),'pw')*1000||0,0)} W`,G,'',true]:['OFF',GR,'',false]}));
      o.ch.forEach(c=>{ c.u.cpumps.forEach(id=>B.push({uid:id,at:i=>c.run[i]?[`${f(+lvRating(unit(id),'pw')*1000||0,0)} W`,G,'condenser',true]:['OFF',GR,'',false]}));
        if(c.u.rej) B.push({uid:c.u.rej.id,at:i=>c.run[i]?[`REJECTS ${f(c.q[i]+c.p[i],1)} kW`,'#d98a00',`outdoor ${f(tr[i].tout)} °C`,true]:['OFF',GR,'',false]}); });});
  }
  return B;
}
/* pipes and ducts the cooling and air day animates: [pipe id, is it flowing at minute i] */
function lvCoolPipes(M){
  const cx=LIVE.cx,o=[]; if(!cx||!M.cool) return o;
  M.cool.comps.forEach((c,ci)=>c.pipes.forEach(pid=>o.push({pid,col:'#7b8da6',on:i=>!!cx.comps[ci].on[i]})));
  M.cool.loops.forEach((L,li)=>{const x=cx.loops[li]; L.pipes.forEach(pid=>o.push({pid,col:'#2b6fd6',on:i=>x.pump[i]>0||x.Q[i]>0}));
    x.ch.forEach(c=>(c.u.cpipes||[]).forEach(pid=>o.push({pid,col:'#d98a00',on:i=>!!c.run[i]})));});
  return o;
}
/* dock tiles for these parts (the tile registry in live.js) */
LV_TILES.push(
  {id:'kHeat',group:'loads',label:'Heating circuit',unit:'kW',show:M=>!!(M.circs&&M.circs.length),
   update:(M,P,i)=>{const e=LIVE.tr[i].sh||[],q=e.reduce((a,x)=>a+x.q,0),d=e.reduce((a,x)=>a+x.d,0),T=e.length?e[0].T:0; lvSet('kHeat',lvf(q,2),`flow ${lvf(T,0)} °C${q<d-.05?` · asks ${lvf(d,2)} kW`:''}`,q<d-.05?'#d98a00':'');}},
  {id:'kSpace',group:'loads',label:'Space heating',unit:'kW',show:M=>!!(M.ems&&M.ems.some(e=>e.tank>=0)),
   update:(M,P,i)=>{const e=LIVE.tr[i].em||[],q=e.reduce((a,x)=>a+x.q,0),d=e.reduce((a,x)=>a+x.d,0); lvSet('kSpace',lvf(q,2),q<d-.05?`asks ${lvf(d,2)} kW`:`${M.ems.length} emitter${M.ems.length===1?'':'s'}`,q<d-.05?'#d98a00':'');}},
  {id:'kCool',group:'sources',label:'Cooling',unit:'kW',show:M=>!!(LIVE.cx&&LIVE.cx.loops.length),
   update:(M,P,i)=>{const L=LIVE.cx.loops,q=L.reduce((a,o)=>a+o.Q[i],0),el=L.reduce((a,o)=>a+o.ch.reduce((b,c)=>b+c.p[i],0),0),W=L.find(o=>!o.split);
     lvSet('kCool',lvf(q,1),`${el>0?'EER '+lvf(q/el,1)+(W?' · ':''):''}${W?'loop '+lvf(W.Tl[i])+' °C':''}`,q>0?'#2b6fd6':'');}},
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
  if(x&&(x.cool>0||x.load>0)) h+=`<h3 style="margin-top:10px">Cooling</h3><div class="sg"><div><b>${f(x.cool,1)} kWh</b><span>cooling delivered · load ${f(x.load,1)} kWh</span></div><div><b>${f(x.chEl,1)} kWh</b><span>cooling-machine electricity${x.eer>0?' · daily EER (COP) '+f(x.eer,1):''}</span></div><div><b>${f(x.pump+x.rej,2)} kWh</b><span>pumps and heat-rejection fans</span></div>${x.heatIn>0?`<div><b>${f(x.heatIn,1)} kWh</b><span>heat that drives the absorption or adsorption machine</span></div>`:''}</div>${x.unmet?`<p class="lw">⚠ The chilled water was above 12 °C for ${x.unmet} min: add chiller capacity or a cold store.</p>`:''}`;
  if(x&&x.fan>0) h+=`<h3 style="margin-top:10px">Air</h3><div class="sg"><div><b>${f(x.fan,1)} kWh</b><span>fan electricity</span></div>${x.rec>0.05||x.recC>0.05?`<div><b>${f(x.rec,1)} kWh</b><span>heat recovered from extract air${x.recC>0.05?' · '+f(x.recC,1)+' kWh of cooling':''}</span></div>`:''}${x.heater>0?`<div><b>${f(x.heater,1)} kWh</b><span>duct heater electricity</span></div>`:''}${x.ahuH>0?`<div><b>${f(x.ahuH,1)} kWh</b><span>AHU heating coil</span></div>`:''}${x.free>0?`<div><b>${f(x.free,1)} h</b><span>free cooling (economizer open)</span></div>`:''}${x.coil>0?`<div><b>${f(x.coil,1)} kWh</b><span>coil cooling</span></div>`:''}</div>`;
  if(p&&(p.acGen>0||p.elz>0||p.ev>0)) h+=`<h3 style="margin-top:10px">Generators, hydrogen and EV</h3><div class="sg">${p.acGen>0?`<div><b>${f(p.acGen,1)} kWh</b><span>from wind, CHP, gensets and fuel cells${p.acFuel>0?' · '+f(p.acFuel,1)+' kWh fuel':''}</span></div>`:''}${p.gasK>0?`<div><b>${f(p.gasC,2)}</b><span>cost of generator gas · ${f(p.gasK,1)} kWh from the gas grid</span></div><div><b>${f(p.gasCo2,1)} kg</b><span>CO₂ from generator gas</span></div>`:''}${p.elz>0||p.h2out>0?`<div><b>${f(p.h2in,1)} kWh in · ${f(p.h2out,1)} out</b><span>hydrogen made and used (${f(p.elz,1)} kWh into electrolysers)</span></div>`:''}${p.ev>0?`<div><b>${f(p.ev,1)} kWh</b><span>EV charging</span></div>`:''}</div>`;
  return h;
}
/* dock charts for these parts (the chart registry in live.js) */
LV_CHARTS.push(
  {id:'cCool',group:'sources',title:'Cooling  kW',label:'Cooling load and chiller output',show:()=>!!(LIVE.cx&&LIVE.cx.loops.length),
   draw:c=>{const L=LIVE.cx.loops,sum=k=>Array.from({length:1440},(_,i)=>L.reduce((a,o)=>a+o[k][i],0)),ld=sum('L'),q=sum('Q'),mx=Math.max(1,...ld,...q)*1.1,Y=v=>c.p.y0+c.p.h*(1-v/mx);
     c.axis(Y,mx,[0,mx/2,mx]); c.line(ld,Y,'#8ea0b8',1.4); c.line(q,Y,'#2b6fd6',1.8); c.leg([['load','#8ea0b8'],['chillers','#2b6fd6']],104);}},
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
