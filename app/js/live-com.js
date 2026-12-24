/* Live demo, commercial buildings. Read from the drawing by lvCoolModel (live-cool.js) and worked out minute by minute:
   - commercial zones: each has its own size, people, loads and hours, one temperature (a heat store with a heat loss) and one CO2 level;
   - air units: a commercial AHU with a VAV box per zone (airflow follows the load, reheat, static-pressure and supply-temperature reset), and a
     dedicated outdoor-air system (DOAS) with an enthalpy wheel. The outdoor air can follow the CO2 of the zones (demand-controlled ventilation);
   - terminals in the zones: fan-coils, chilled beams, VRF indoor units;
   - kitchen hoods with make-up air, exhaust units with heat recovery;
   - a building automation system (BAS): hours, night setback, optimum start, demand limit, peak window.
   The result feeds the chilled-water day (coilQ), the electricity day (el) and the heat day: a coil piped to a heat store asks it for hot water (HW).
   The day is worked out twice in a row, so that the zones start from where the previous night left them. */
const COM_CO2_OUT=420, COM_CO2_GEN=.0052;      // ppm outdoors; litres of CO2 per second from one person doing office work
const COM_CZ=.05, COM_H=2.7, COM_TAU=.25;      // heat stored by a zone in kWh per m² and K (furniture, screed, air); room height in m; hours in which the control closes a temperature error
const COM_PPL=.075;                            // sensible heat of one person, kW
const COM_HOURS=[6,22];                        // without a BAS, air units and terminals run between these hours
const COM_DUTY={light:310,medium:465,heavy:620,extra:850};      // exhaust of a wall canopy hood, L/s per metre of hood, by cooking duty
const comZone=u=>simOf(defOf(u)).k==='com'&&simOf(defOf(u)).r==='zone';
const comNum=(u,k)=>{const v=+lvRating(u,k);return Number.isFinite(v)?v:0;};
const comOff=(z,T)=>T<z.heat-1.5?-1:T>z.cool+1.5?1:0;      // more than 1.5 K outside the zone's set-points: too cold or too warm
const comSpan=(h,a,b)=>a===b?false:a<b?h>=a&&h<b:h>=a||h<b;      // is hour h between a and b (may cross midnight)?
/* ventilation of a zone from its people and its floor area (the breathing-zone rule of ASHRAE 62.1), m³/h */
const comVent=u=>{const a=comNum(u,'ra')*comNum(u,'area')*3.6,p=comNum(u,'rp')*comNum(u,'ppl')*3.6;return {area:a,ppl:p,tot:a+p};};
/* wet-bulb temperature (Stull 2011), °C from °C and % */
const comWb=(T,RH)=>T*Math.atan(.151977*Math.sqrt(RH+8.313659))+Math.atan(T+RH)-Math.atan(RH-1.676331)+.00391838*Math.pow(RH,1.5)*Math.atan(.023101*RH)-4.686035;

/* ---------------- model: read the drawing ---------------- */
function lvComModel(role,loops,wells,twoWay){
  const R=u=>role(u),k=u=>simOf(defOf(u)).k,of=r=>S.units.filter(u=>R(u)===r);
  const air=S.pipes.filter(p=>p.f==='a');
  /* the parts whose air enters a part: along its 'in' nozzles, and through two-way nozzles (a main duct) that no 'in' nozzle feeds from */
  const feeds=u=>air.flatMap(p=>[[p.a,p.b],[p.b,p.a]]).filter(([e,o])=>{ if(e.u!==u.id) return false; const v=unit(o.u),q=findPort(u,e.p),w=v&&findPort(v,o.p); return q&&w&&q.dir!=='out'&&w.dir!=='in'; }).map(([,o])=>unit(o.u));
  const downs=u=>air.flatMap(p=>[[p.a,p.b],[p.b,p.a]]).filter(([e,o])=>{ if(e.u!==u.id) return false; const v=unit(o.u),q=findPort(u,e.p),w=v&&findPort(v,o.p); return q&&w&&q.dir!=='in'&&w.dir!=='out'; }).map(([,o])=>unit(o.u));
  const wet=(u,f)=>S.pipes.some(p=>LIQUIDS.includes(p.f)&&[p.a,p.b].some(e=>e.u===u.id&&(!f||(findPort(u,e.p)||{}).fluid===f)));
  const chilled=new Set([...loops.filter(L=>!L.split),...wells].flatMap(L=>L.loads)),mach=[...of('ahuc'),...of('doas')],isBox=u=>R(u)==='vav'||k(u)==='vav0';
  /* what follows a part along the electricity wires: the reach of a controller */
  const reach=id0=>{const seen=new Set([id0]),q=[id0]; while(q.length){const id=q.shift(); S.pipes.forEach(p=>{if(p.f!=='p')return; const o=p.a.u===id?p.b.u:p.b.u===id?p.a.u:null; if(o&&!seen.has(o)){seen.add(o);q.push(o);}});} return seen;};
  const ctl=kind=>of('ctl').filter(u=>k(u)===kind).map(u=>({u,net:reach(u.id)})).filter(c=>c.net.size>1);
  const zones=S.units.filter(comZone).map(u=>{
    const z={u,id:u.id,ahu:null,box:null,doas:null,beam:null,terms:[],idus:[]},prev={[u.id]:null},q=[u];
    while(q.length){ const x=q.shift(); feeds(x).forEach(v=>{ if(v.id in prev) return; prev[v.id]=x.id; const r=R(v);
        if(r==='term'&&k(v)!=='abeam'){z.terms.push(v);return;} if(r==='idu'){z.idus.push(v);return;} if(r==='zone') return;
        if(r==='ahuc'||r==='doas'){ const m=r==='ahuc'?'ahu':'doas'; if(z[m]) return; z[m]=v; for(let c=prev[v.id];c&&c!==u.id;c=prev[c]){const w=unit(c); if(m==='ahu'&&isBox(w)) z.box=w; if(R(w)==='term') z.beam=w;} return; }
        q.push(v); }); }
    return z; });
  zones.forEach(z=>{ if(z.beam&&!z.terms.includes(z.beam)) z.terms.push(z.beam); });
  const share={}; zones.forEach(z=>[z.box,...z.terms,...z.idus].forEach(u=>{if(u) share[u.id]=(share[u.id]||0)+1;}));      // a box or terminal that feeds two zones is shared equally
  const terms=of('term').map(u=>({u,id:u.id,k:k(u),cold:chilled.has(u.id),hot:k(u)==='fcu4'?wet(u,'w'):k(u)==='fcu2'?(!chilled.has(u.id)||twoWay.has(u.id))&&wet(u):false,co:twoWay.has(u.id),zones:zones.filter(z=>z.terms.includes(u)).length}));
  const boxes=S.units.filter(isBox).map(u=>({u,id:u.id,k:k(u),hot:k(u)==='hw'?wet(u,'w'):k(u)==='elec'}));
  const odus=loops.filter(L=>L.split&&L.loads.some(id=>zones.some(z=>z.idus.some(v=>v.id===id)))).map(L=>{const o=L.chillers[0]; return {u:o,id:o.id,idus:L.loads,vrf:k(o)==='vrf',bbox:(L.units||[]).some(id=>k(unit(id))==='bbox')};});
  const hoods=of('hood').map(u=>{ const up=new Set(),dn=new Set(),walk=(f,s)=>{const q=[u]; while(q.length){const x=q.shift(); f(x).forEach(v=>{if(v.id!==u.id&&!s.has(v.id)){s.add(v.id);q.push(v);}});}}; walk(feeds,up); walk(downs,dn);
    const pick=(s,r)=>[...s].map(unit).find(v=>R(v)===r)||null; return {u,id:u.id,mua:pick(up,'mua'),fan:pick(dn,'kfan'),pipes:air.filter(p=>(p.a.u===u.id||up.has(p.a.u)||dn.has(p.a.u))&&(p.b.u===u.id||up.has(p.b.u)||dn.has(p.b.u))).map(p=>p.id)}; });
  const exhr=of('exhr'),life=of('life'),basL=ctl('bas'),plant=ctl('plant');
  const bas=basL[0]||null,ctls=of('ctl').map(u=>({u,on:[...basL.slice(0,1),...plant].some(c=>c.u===u)}));
  zones.forEach(z=>{ z.bas=!!bas&&[z.ahu,z.doas,z.box,...z.terms,...odus.filter(o=>z.idus.some(v=>o.idus.includes(v.id))).map(o=>o.u)].some(u=>u&&bas.net.has(u.id)); });
  const ms=mach.map(u=>({u,id:u.id,doas:R(u)==='doas',zs:zones.filter(z=>z.ahu===u||z.doas===u),bas:!!bas&&bas.net.has(u.id)})).filter(m=>m.doas||m.zs.length);
  const any=!!(zones.length||ms.length||terms.length||hoods.length||exhr.length||life.length);
  const sig=JSON.stringify([zones.map(z=>[z.id,z.u.s||{},z.ahu&&z.ahu.id,z.box&&[z.box.id,z.box.s||{}],z.doas&&z.doas.id,z.terms.map(u=>u.id),z.idus.map(u=>u.id),z.bas]),ms.map(m=>[m.id,m.u.s||{},m.bas]),terms.map(t=>[t.id,t.u.s||{},t.cold,t.hot]),boxes.map(b=>[b.id,b.hot]),
    odus.map(o=>[o.id,o.bbox,o.idus.map(id=>unit(id).s||{})]),hoods.map(h=>[h.id,h.u.s||{},h.mua&&[h.mua.id,h.mua.s||{}],h.fan&&[h.fan.id,h.fan.s||{}]]),exhr.map(u=>[u.id,u.s||{}]),life.map(u=>[u.id,u.s||{}]),bas&&[bas.u.id,bas.u.s||{}],plant.map(c=>[c.u.id,c.u.s||{},[...c.net]])]);
  return {any,zones,ms,terms,boxes,odus,hoods,exhr,life,bas,plant,ctls,share,sig};
}

/* ---------------- one air unit for one minute ---------------- */
/* Economizer, wheel and coils of a commercial AHU: A = its settings, V = airflow m³/h, TR and WR = return air, xmin = least outdoor-air share, tsp = supply set-point */
function ahuAir(A,V,TR,WR,Tout,Wo,P,xmin,tsp){
  const mcp=LV_RHOCP*V,hO=Psy.h(Tout,Wo),hR=Psy.h(TR,WR),free0=A.econ===1?(Tout<A.tlim&&Tout<TR):A.econ===2?(hO<hR&&hO<A.hlim):false;      // free-cooling changeover: dry-bulb or enthalpy
  let x=xmin,free=free0; if(free) x=Tout<tsp?Math.min(1,Math.max(xmin,(TR-tsp)/(TR-Tout))):1;      // cold outdoor air: mix it back to the set-point; mild: all outdoor air
  if(free&&A.zoned&&Tout<tsp&&x<=xmin) free=false;      // no more than the least outdoor air: that is ventilation, so the wheel may run
  const wOn=A.wheel>0&&!free,eff=wOn&&A.zoned&&Tout<tsp&&x>0?Math.min(A.wheel,Math.max(0,(tsp-(1-x)*TR-x*Tout)/(x*Math.max(.5,TR-Tout)))):A.wheel,Toa=wOn?Tout+eff*(TR-Tout):Tout,Tm=(1-x)*TR+x*Toa,Wm=(1-x)*WR+x*Wo;
  let Tc=Tm,Wc=Wm,qh=0,qc=0;
  if(Tm<tsp-.05){ qh=Math.min(A.hcap,mcp*(tsp-Tm)); Tc=Tm+qh/mcp; }
  else if(Tm>Math.max(tsp,A.cmin||tsp)+.05){ const c=coolCoil(A.ccap,V,Tm,Wm,Math.max(tsp,A.cmin||tsp),P); qc=c.q; Tc=c.T; Wc=c.W; }
  return {x,free,wOn,Toa,Tm,Wm,Ts:Tc,Ws:Wc,qh,qc,rec:wOn?mcp*x*(Toa-Tout):0};
}
/* a chilled coil that cools and dries V m³/h of air to tsp, as far as its capacity goes */
function coolCoil(cap,V,T,W,tsp,P){ const Wl=Math.min(W,Psy.W(tsp,95,P)),q=Math.max(0,V/3600/Psy.v(T,W,P)*(Psy.h(T,W)-Psy.h(tsp,Wl))),qc=Math.min(cap,q),f=q>0?qc/q:0; return {q:qc,T:T-(T-tsp)*f,W:W-(W-Wl)*f}; }
/* fan power of a variable-speed air unit, kW. ps = duct static pressure held by the supply fan */
function comFanKw(u,V,Vr,ps){ if(V<=0) return 0; const D=ahuDrops(u,V),r=V/Math.max(1,Vr),dpf=comNum(u,'dpf'),dpx=comNum(u,'dpx'),eta=Math.max(.3,comNum(u,'sfe')/100);
  return V/3600*(D.sup-dpf-dpx+dpf*r+ps+D.ret-.5*dpx+.5*dpx*r*r)/1000/eta; }

/* ---------------- the day ---------------- */
function lvComDay(M,tout,lim){
  const K=M.cool&&M.cool.com; if(!K||!K.any) return null;
  const Z=()=>new Float32Array(1440),N=comNum,ps=psyOf(),[rise,set,peak]=LV_SUN[LIVE.params.climate],clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  lim=lim||lvLoopCaps(M,tout);
  const HW={},coilQ={},el={},addEl=(id,m,v)=>{(el[id]=el[id]||Z())[m]+=v;};
  const B=K.bas?(u=>({u,o1:N(u,'bo1'),o2:N(u,'bo2'),sbh:N(u,'sbh'),sbc:N(u,'sbc'),opt:+lvRating(u,'os')===1,lead:N(u,'osl'),dl:N(u,'dl'),dlk:N(u,'dlk'),pk1:N(u,'pk1'),pk2:N(u,'pk2'),pks:N(u,'pks')}))(K.bas.u):null;
  const zs=K.zones.map(z=>{const u=z.u,A=Math.max(5,N(u,'area')),v=comVent(u),n=x=>Math.max(1,K.share[x.id]||1),bx=z.box&&K.boxes.find(b=>b.id===z.box.id);
    const cav=z.ahu&&!z.box?N(z.ahu,'flow')/Math.max(1,K.zones.filter(q=>q.ahu===z.ahu).length):0;      // no VAV box: a constant share of the unit's airflow
    return {z,u,A,C:A*COM_CZ,ppl:N(u,'ppl'),lpd:N(u,'lpd'),sol:N(u,'sol'),ua:N(u,'ua'),heat:N(u,'room'),cool:Math.max(N(u,'room')+.5,N(u,'rcool')),o1:N(u,'occ1'),o2:N(u,'occ2'),v,
      vmax:z.box?N(z.box,'vmax')/n(z.box):cav,vmin:z.box?N(z.box,'vmax')*N(z.box,'vmin')/100/n(z.box):cav,rh:bx&&bx.hot?N(z.box,'hcap')/n(z.box):0,rhEl:!!bx&&bx.k==='elec',
      terms:z.terms.map(t=>{const m=K.terms.find(q=>q.u===t);return {t,k:m.k,cap:m.cold&&!M.cool.dead.has(t.id)&&lim.on(t.id)?N(t,'cap')/n(t):0,hcap:m.hot&&!(m.co&&lim.coolDay)?N(t,'hcap')/n(t):0,pw:N(t,'pw')/n(t),flow:Math.max(1,N(t,'flow'))};}),idus:z.idus.map(t=>({t,cap:N(t,'cap')/n(t),o:K.odus.findIndex(o=>o.idus.includes(t.id))})),
      T:N(u,'room')+1,co2:COM_CO2_OUT+100,pre:false,nc:false,on:false,
      r:{T:Z(),co2:Z(),V:Z(),Voa:Z(),qc:Z(),qh:Z(),need:Z(),occ:Z(),mode:Z(),hs:Z(),cs:Z()}};});
  const ms=K.ms.map(m=>{const u=m.u,g=k=>N(u,k),V=Math.max(100,g('flow')),mine=zs.filter(s=>m.zs.includes(s.z)),A={u,econ:g('econ'),tlim:g('tlim'),hlim:g('hlim'),wheel:clamp(g('wheel')/100,0,.95),tsp:g('tsp'),hcap:g('hcap'),ccap:M.cool.dead.has(u.id)?0:g('ccap'),cmin:M.cool.coldest(u.id),zoned:true};
    if(m.doas) A.lat=clamp(g('lat')/100,0,.95);
    HW[u.id]=Z(); coilQ[u.id]=Z();
    const cav=mine.length>0&&mine.every(s=>!s.z.box&&!s.terms.length&&!s.idus.length);      // constant airflow and nothing else in the rooms that heats or cools
    return {m,u,V,A,mine,cav,Ts:A.tsp,Vp:0,was:false,dcv:+lvRating(u,'dcv')===1,co2:g('co2sp'),satr:+lvRating(u,'satr')===1,tspx:Math.max(A.tsp,g('tspx')),spr:+lvRating(u,'spr')===1,oamin:clamp(g('oamin')/100,0,1),
      r:{on:Z(),Tin:Z(),Ts:Z(),rec:Z(),heat:Z(),fan:Z(),coil:Z(),V,Vm:Z(),Wo:Z(),Wr:Z(),Tr:Z(),Ws:Z(),Tx:Z(),Wx:Z(),ox:Z(),free:Z(),TR:Z(),WR:Z(),pst:Z(),hasRec:m.doas,mix:null,com:true,A}};});
  const box={},term={},odu={}; K.boxes.forEach(b=>{box[b.id]={V:Z(),q:Z()}; if(b.k==='hw') HW[b.id]=Z();}); K.terms.forEach(t=>{term[t.id]={c:Z(),h:Z(),on:Z()}; coilQ[t.id]=Z(); HW[t.id]=Z();}); K.odus.forEach(o=>{odu[o.id]={c:Z(),h:Z(),ac:Z(),ah:Z(),idu:{}}; o.idus.forEach(id=>odu[o.id].idu[id]={q:Z(),ask:Z()});});
  const shed=Z(),est=Z(),left=Z(),prof=(h,To)=>(h>=8&&h<18?1:.2)*Math.min(1.2,Math.max(0,(To-16)/14));      // a terminal with no commercial zone keeps the load profile of the other terminals
  const loopK=M.cool.loops.some(L=>!L.split&&L.chillers.some(c=>simOf(defOf(c)).k==='air'))?3:4.5;      // the demand limiter's own guess of the chillers' EER
  const people=(s,h)=>{ if(!comSpan(h,s.o1,s.o2)) return 0; const a=(h-s.o1+24)%24,b=(s.o2-h+24)%24; return a<.5||b<=.5?.5:h>=12&&h<13?.6:1; };
  const dcv=(s,co2)=>s.v.area+s.v.ppl*clamp((s.co2-500)/Math.max(100,co2-500),0,1);
  lim.start(); const gets=(id,q,m)=>{const t=lim.by[id]; return t?t.take(q,m):q;};      // a coil asks for q kW and gets its share of what the chillers can make
  let off=0,spare=null;
  for(let d=0;d<2;d++) for(let m=0;m<1440;m++){ const h=m/60,To=tout[m],Wo=Psy.W(To,ps.RH,ps.P),rec=d===1,sunS=h<=rise||h>=set?0:peak*Math.pow(Math.sin(Math.PI*(h-rise)/(set-rise)),LV_SUN_SHAPE)/.9;
    const pk=B&&B.pks>0&&comSpan(h,B.pk1,B.pk2)?B.pks:0,sh=Math.max(off,pk); let kw=0,kc=0;
    lim.begin(m,spare);
    /* 1. what each zone wants: its hours, set-points, loads */
    zs.forEach(s=>{ const pf=people(s,h); s.pf=pf; s.G=s.ppl*pf*COM_PPL+s.A*s.lpd/1000*(comSpan(h,s.o1,s.o2)?1:.1)+s.A*s.sol/1000*sunS+s.ua*(To-s.T);
      const ctrl=s.z.bas&&B; s.occ=ctrl?comSpan(h,B.o1,B.o2):h>=COM_HOURS[0]&&h<COM_HOURS[1]; s.pre=!!s.pre&&!s.occ;
      if(ctrl&&!s.occ){ const lead=(B.o1-h+24)%24;
        if(lead<=B.lead&&lead>0&&!s.pre){ const cc=LV_RHOCP*s.vmax*8+s.terms.reduce((a,t)=>a+t.cap,0)+s.idus.reduce((a,t)=>a+t.cap,0),ch=s.rh+s.terms.reduce((a,t)=>a+t.hcap,0)+s.idus.reduce((a,t)=>a+t.cap,0);
          const t=s.T<s.heat?s.C*(s.heat-s.T)/Math.max(.2,ch+s.G):s.T>s.cool?s.C*(s.T-s.cool)/Math.max(.2,cc-s.G):0; s.pre=!B.opt||(t>0&&t*1.3>=lead); }      // optimum start: no earlier than the zone needs to reach its set-point in time
        if(s.T<B.sbh||s.T>B.sbc) s.nc=true; else if(s.T>B.sbh+1&&s.T<B.sbc-1) s.nc=false; } else s.nc=false;
      s.on=s.occ||s.pre||s.nc; const x=ctrl&&(s.occ||s.pre)?sh:0; s.hs=s.nc&&!s.pre?B.sbh+1.2:s.heat-x; s.cs=s.nc&&!s.pre?Math.max(B.sbc-1.2,s.hs+.5):s.cool+x;
      s.N=s.G; s.qh=0; s.qc=0; s.Voa=0; s.V=0; s.dC=0; s.cN=()=>s.on?s.N+s.C*(s.T-s.cs)/COM_TAU:0; s.hN=()=>s.on?-s.N+s.C*(s.hs-s.T)/COM_TAU:0; s.need=Math.max(0,s.cN())-Math.max(0,s.hN()); });
    /* 2. air units. A DOAS brings each zone its ventilation; an AHU then takes the load through the VAV boxes */
    ms.filter(a=>a.m.doas).concat(ms.filter(a=>!a.m.doas)).forEach(a=>{ const {A,mine,r}=a,D=a.m.doas,run=mine.length?mine.some(s=>D?s.occ:s.on):(a.m.bas&&B?comSpan(h,B.o1,B.o2):h>=COM_HOURS[0]&&h<COM_HOURS[1]);
      const TR0=mine.length?mine.reduce((q,s)=>q+s.T,0)/mine.length:LV_ZONE_T;
      if(rec){ r.Tin[m]=To; r.Wo[m]=Wo; r.TR[m]=TR0; r.WR[m]=Psy.W(LV_ZONE_T,LV_ZONE_RH,ps.P); }
      if(!run){ a.was=false; a.Vp=0; if(rec){ r.Ts[m]=To; r.Tr[m]=To; r.Tx[m]=TR0; r.Ws[m]=Wo; r.Wr[m]=Wo; r.Wx[m]=r.WR[m]; } return; }
      const WR=Psy.W(LV_ZONE_T,LV_ZONE_RH,ps.P); let V=0,Q,TR=TR0,pst=N(a.u,'dpx');
      if(D){ const want=mine.map(s=>s.occ?(a.dcv?dcv(s,a.co2):s.v.tot):0),sum=want.reduce((p,q)=>p+q,0),f=mine.length?Math.min(1,a.V/Math.max(1,sum)):0; V=mine.length?sum*f:a.V;
        if(V<1){ if(rec) r.Ts[m]=To; return; }
        /* the wheel moves heat and moisture; it slows down so that cold air is not warmed past the set-point, and stops when outdoor air is between the set-point and the room */
        let e=0; if(To<A.tsp) e=Math.min(A.wheel,(A.tsp-To)/Math.max(.5,TR-To)); else if(To>TR) e=A.wheel; const el_=A.wheel>0?A.lat*e/A.wheel:0,Tw=To+e*(TR-To),Ww=Wo+el_*(WR-Wo),mcp=LV_RHOCP*V; let T=Tw,W=Ww,qh=0,qc=0;
        if(T<A.tsp-.05){qh=Math.min(A.hcap,mcp*(A.tsp-T));T+=qh/mcp;} else if(T>Math.max(A.tsp,A.cmin)+.05){const Tc=Math.max(A.tsp,A.cmin);let c=coolCoil(A.ccap,V,T,W,Tc,ps.P);const got=gets(a.u.id,c.q,m);if(got<c.q)c=coolCoil(got,V,T,W,Tc,ps.P);qc=c.q;T=c.T;W=c.W;}
        mine.forEach((s,i)=>{ const v=want[i]*f; s.Voa+=v; s.V+=v; s.dC+=v*(COM_CO2_OUT-s.co2); s.N-=LV_RHOCP*v*(s.T-T); s.prim=v; });
        Q={x:1,free:To>=A.tsp&&To<=TR,Tm:Tw,Wm:Ww,Ts:T,Ws:W,qh,qc,rec:mcp*(Tw-To)}; pst*=Math.pow(V/a.V,2);
        if(rec){ r.Tx[m]=TR-(Tw-To); r.Wx[m]=WR-(Ww-Wo); } }
      else { const Ts=a.was?a.Ts:A.tsp; let set=A.tsp,crit=0;
        if(a.satr) set=clamp(Math.min(a.tspx,...mine.filter(s=>s.cN()>0&&s.vmax>0).map(s=>s.T-s.cN()/(LV_RHOCP*s.vmax))),A.tsp,a.tspx);      // supply-temperature reset: as warm as the zone that needs the most cooling allows
        mine.forEach(s=>{ const lo=Math.max(s.occ||s.pre?s.vmin:0,s.rh>0&&s.hN()>0&&s.T<34?Math.min(Math.max(s.vmin,.5*s.vmax),s.hN()/(LV_RHOCP*(35-s.T))):0),cn=Math.max(0,s.cN()); s.v1=s.on?clamp(s.T>Ts+.5?cn/(LV_RHOCP*(s.T-Ts)):0,Math.max(lo,s.hN()>0?s.vmin:0),s.vmax):0; V+=s.v1; });
        const f=V>a.V?a.V/V:1; V*=f; if(V<1){ a.was=false; if(rec) r.Ts[m]=To; return; }
        TR=mine.reduce((q,s)=>q+s.v1*f*s.T,0)/V;
        const occ=mine.some(s=>s.occ),CR=mine.reduce((q,s)=>q+s.v1*f*s.co2,0)/V;
        let oa=occ?a.oamin*a.V:0; if(occ&&a.dcv){ const w=mine.map(s=>s.occ?dcv(s,a.co2):0),sum=w.reduce((p,q)=>p+q,0),zd=Math.max(...mine.map((s,i)=>s.v1>0?w[i]/(s.v1*f):0)); oa=sum/clamp(1+sum/V-zd,.3,1); }      // the zone with the largest outdoor-air share sets the system's ventilation efficiency (ASHRAE 62.1)
        /* constant airflow: the supply temperature does the work. It stays between what the rooms need to keep their heating and their cooling set-point, from the unit's own set-point up to 35 °C */
        if(a.cav){ const w=mine.filter(s=>s.v1>0),n=w.length||1,x0=clamp(oa/V,0,1),lo=w.reduce((q,s)=>q+s.T+s.hN()/(LV_RHOCP*s.v1),0)/n,hi=w.reduce((q,s)=>q+s.T-s.cN()/(LV_RHOCP*s.v1),0)/n; set=clamp(clamp(TR+x0*(1-A.wheel)*(To-TR),lo,Math.max(lo,hi)),A.tsp,35); }
        Q=ahuAir(A,V,TR,WR,To,Wo,ps.P,clamp(oa/V,0,1),set); const got=gets(a.u.id,Q.qc,m); if(got<Q.qc) Q=ahuAir({...A,ccap:got},V,TR,WR,To,Wo,ps.P,clamp(oa/V,0,1),set);
        mine.forEach(s=>{ const v=s.v1*f; crit=Math.max(crit,s.vmax>0?v/s.vmax:0); s.V+=v; s.Voa+=v*Q.x; s.dC+=v*(Q.x*COM_CO2_OUT+(1-Q.x)*CR-s.co2); s.N-=LV_RHOCP*v*(s.T-Ts); let q=0;
          if(s.rh>0&&v>0){ q=clamp(s.hN(),0,Math.min(s.rh,LV_RHOCP*v*Math.max(0,35-Ts))); s.N+=q; s.qh+=q; if(s.rhEl){ kw+=q; if(rec) addEl(s.z.box.id,m,q); } else if(rec) HW[s.z.box.id][m]+=q; }      // reheat leaves the box at 35 °C at most
          if(rec&&s.z.box){ box[s.z.box.id].V[m]+=v; box[s.z.box.id].q[m]+=q; } });
        a.Ts=Q.Ts; a.was=true; if(a.spr) pst*=clamp(crit*crit,.25,1);      // static-pressure reset: only as much pressure as the most open box needs
        if(rec){ r.Tx[m]=Q.wOn?TR-(Q.Toa-To):TR; r.Wx[m]=WR; } }
      const fan=comFanKw(a.u,V,a.V,pst); kw+=fan; kc+=Q.qc;
      if(rec){ r.on[m]=1; r.Vm[m]=V; r.TR[m]=TR; r.Tr[m]=Q.Tm; r.Wr[m]=Q.Wm; r.Ts[m]=Q.Ts; r.Ws[m]=Q.Ws; r.heat[m]=Q.qh; r.coil[m]=Q.qc; r.rec[m]=Q.rec; r.fan[m]=fan; r.ox[m]=Q.x; r.free[m]=Q.free?1:0; r.pst[m]=pst; coilQ[a.u.id][m]=Q.qc; HW[a.u.id][m]=Q.qh; addEl(a.u.id,m,fan); } });
    /* 3. terminals in the zones. VRF indoor units ask first; the outdoor unit then shares out what it has */
    const ask=K.odus.map(()=>({c:0,h:0}));
    zs.forEach(s=>{ s.terms.forEach(t=>{ let c=0,q=0,cap=t.cap; if(t.k==='abeam') cap*=Math.min(1,(s.prim||0)/t.flow); if(t.k==='pbeam') cap*=clamp((s.T-15)/9,0,1.2); if(t.k==='fcu2'||t.k==='fcu4') cap*=M.cool.natK(t.t.id,s.T);      // an active beam needs its primary air; a passive beam works by the room's temperature above its 15 °C water
        if(s.on){ if(s.cN()>0) c=gets(t.t.id,Math.min(cap,s.cN()),m); else if(s.hN()>0) q=Math.min(t.hcap,s.hN()); }
        s.N+=q-c; s.qc+=c; s.qh+=q; const f=t.pw*(s.occ||c>0||q>0?1:0)*(t.k==='fcu2'||t.k==='fcu4'?1:0); kw+=f; kc+=c;
        if(rec){ const o=term[t.t.id]; o.c[m]+=c; o.h[m]+=q; o.on[m]=f>0||c>0||q>0?1:0; coilQ[t.t.id][m]+=c; HW[t.t.id][m]+=q; if(f>0) addEl(t.t.id,m,f); } });
      s.idus.forEach(t=>{ t.c=0;t.h=0; if(t.o<0||!s.on) return; t.c=clamp(s.cN(),0,t.cap); t.h=K.odus[t.o].vrf?clamp(s.hN(),0,t.cap):0; ask[t.o].c+=t.c; ask[t.o].h+=t.h; }); });
    K.odus.forEach((o,i)=>{ const u=o.u,cap=Math.max(1,N(u,'cap')),cc=cap*Math.max(.6,1-.012*Math.max(0,To-35)),ch=cap*clamp(1+.02*(To-7),.6,1.15);
      o.idus.forEach(id=>{ if(!zs.some(s=>s.idus.some(t=>t.t.id===id))) ask[i].c+=Math.max(0,N(unit(id),'cap'))*prof(h,To); });
      const both=o.bbox||!(ask[i].c>0&&ask[i].h>0),cool=ask[i].c>=ask[i].h; o.fc=(both||cool)&&ask[i].c>0?Math.min(1,cc/ask[i].c):0; o.fh=(both||!cool)&&ask[i].h>0?Math.min(1,ch/ask[i].h):0;      // without a branch box all indoor units cool, or all heat: the larger demand decides
      kc+=ask[i].c*o.fc; kw+=ask[i].h*o.fh/3; if(rec){ const q=odu[o.id]; q.c[m]=ask[i].c*o.fc; q.h[m]=ask[i].h*o.fh; q.ac[m]=ask[i].c; q.ah[m]=ask[i].h;
        o.idus.forEach(id=>{ if(!zs.some(s=>s.idus.some(t=>t.t.id===id))){ const a=Math.max(0,N(unit(id),'cap'))*prof(h,To); q.idu[id].q[m]=a*o.fc; q.idu[id].ask[m]=a; } }); } });
    zs.forEach(s=>s.idus.forEach(t=>{ if(t.o<0) return; const o=K.odus[t.o],c=t.c*o.fc,q=t.h*o.fh; s.N+=q-c; s.qc+=c; s.qh+=q; if(rec){ const x=odu[o.id].idu[t.t.id]; x.q[m]+=c-q; x.ask[m]+=t.c-t.h; } }));
    K.terms.forEach(t=>{ if(!t.zones&&t.cold&&!M.cool.dead.has(t.id)&&lim.on(t.id)){ const c=gets(t.id,N(t.u,'cap')*prof(h,To)*(t.k==='fcu2'||t.k==='fcu4'?M.cool.natK(t.id,24):1),m); if(!rec) return; coilQ[t.id][m]=c; term[t.id].c[m]=c; term[t.id].on[m]=c>0?1:0; if(t.k==='fcu2'||t.k==='fcu4') addEl(t.id,m,c>0?N(t.u,'pw'):0); } });
    /* 4. the zones move on by one minute */
    zs.forEach(s=>{ s.T+=s.N/s.C/60; const vol=s.A*COM_H; s.co2+=(s.ppl*s.pf*COM_CO2_GEN*3600*1000+s.dC-.1*vol*(s.co2-COM_CO2_OUT))/vol/60;      // breath, supply air (recirculated air brings the CO2 of the other zones), and leaks of a tenth of the room volume per hour
      if(rec){ const r=s.r; r.T[m]=s.T; r.co2[m]=s.co2; r.V[m]=s.V; r.Voa[m]=s.Voa; r.qc[m]=Math.max(0,s.G-s.N)+s.qh; r.qh[m]=s.qh; r.need[m]=s.need; r.occ[m]=s.pf; r.mode[m]=s.occ?3:s.pre?2:s.nc?1:0; r.hs[m]=s.on?s.hs:NaN; r.cs[m]=s.on?s.cs:NaN; } s.prim=0; });
    /* 5. demand limit: above it the set-points drift apart, up to the allowed shift; well below it they come back */
    lim.end(m); spare=B&&B.dl>0?B.dl-kw:null;
    const e=kw+kc/loopK; if(B&&B.dl>0){ if(e>B.dl) off=Math.min(B.dlk,off+.05); else if(e<.9*B.dl) off=Math.max(0,off-.02); }
    if(rec){ shed[m]=sh; est[m]=e; left[m]=B?B.dl-kw:0; } }
  /* kitchen hoods, exhaust units with heat recovery */
  const hood={},ex={};
  K.hoods.forEach(H=>{ const u=H.u,o=hood[H.id]={V:Z(),mk:Z(),heat:Z(),fan:Z(),Ts:Z()},V=N(u,'len')*(COM_DUTY[lvRating(u,'duty')]||COM_DUTY.medium)*3.6,x=H.mua,f=H.fan,share=clamp(N(u,'mkup')/100,0,1); o.Vd=V; if(x) HW[x.id]=HW[x.id]||Z();
    for(let m=0;m<1440;m++){ const h=m/60,To=tout[m]; if(!f||!comSpan(h,N(u,'k1'),N(u,'k2'))) continue; const r=+lvRating(u,'dckv')===1&&!(h>=11.5&&h<14||h>=17.5&&h<21)?.6:1,v=V*r; o.V[m]=v;      // demand control: 60 % airflow between the meal times
      const pf=v/3600*N(f,'dp')*r*r/1000/Math.max(.3,N(f,'sfe')/100); o.fan[m]+=pf; addEl(f.id,m,pf);
      if(x){ const w=Math.min(N(x,'flow'),v*share),mcp=LV_RHOCP*w,q=clamp(mcp*(N(x,'tsp')-To),0,N(x,'hcap')),pm=w/3600*N(x,'dp')/1000/Math.max(.3,N(x,'sfe')/100); o.mk[m]=w; o.heat[m]=q; o.Ts[m]=w>0?To+q/mcp:To; HW[x.id][m]+=q; o.fan[m]+=pm; addEl(x.id,m,pm); } } });
  K.exhr.forEach(u=>{ const o=ex[u.id]={V:Z(),rec:Z(),fan:Z(),Ts:Z()},V=N(u,'flow'),e=clamp(N(u,'eff')/100,0,.95),ctrl=B&&K.bas.net.has(u.id);
    for(let m=0;m<1440;m++){ const h=m/60; if(!(ctrl?comSpan(h,B.o1,B.o2):h>=COM_HOURS[0]&&h<COM_HOURS[1])) continue; o.V[m]=V; o.Ts[m]=tout[m]+e*(LV_ZONE_T-tout[m]); o.rec[m]=LV_RHOCP*V*e*(LV_ZONE_T-tout[m]); o.fan[m]=2*V/3600*N(u,'dp')/1000/Math.max(.3,N(u,'sfe')/100); addEl(u.id,m,o.fan[m]); } });
  K.ctls.forEach(c=>{ if(c.on) for(let m=0;m<1440;m++) addEl(c.u.id,m,.02); });
  /* totals of the day */
  const T={fan:0,ahuH:0,coil:0,free:0,rec:0,recC:0,heater:0},X={reheat:0,termH:0,cold:0,hot:0,ppl:0,co2:0,co2z:'',kitch:0,kitchH:0,exh:0,shedMin:0}; const sum=a=>a.reduce((p,q)=>p+q,0)/60;
  const wheel=a=>{for(let m=0;m<1440;m++){if(a[m]>0)T.rec+=a[m]/60;else T.recC-=a[m]/60;}};
  ms.forEach(a=>{T.fan+=sum(a.r.fan);T.ahuH+=sum(a.r.heat);T.coil+=sum(a.r.coil);if(!a.m.doas)T.free+=sum(a.r.free);wheel(a.r.rec);});
  K.boxes.forEach(b=>{const q=sum(box[b.id].q);X.reheat+=q;if(b.k==='elec')T.heater+=q;}); K.terms.forEach(t=>{X.termH+=sum(term[t.id].h);if(el[t.id])T.fan+=sum(el[t.id]);});
  Object.values(hood).forEach(o=>{T.fan+=sum(o.fan);X.kitch+=sum(o.V);X.kitchH+=sum(o.heat);}); Object.values(ex).forEach(o=>{T.fan+=sum(o.fan);X.exh+=sum(o.rec);wheel(o.rec);});
  zs.forEach(s=>{for(let m=0;m<1440;m++){ if(s.r.co2[m]>X.co2){X.co2=s.r.co2[m];X.co2z=s.u.name;} if(s.r.occ[m]>0){X.ppl++; const o=comOff(s,s.r.T[m]); if(o<0) X.cold++; if(o>0) X.hot++;} }});
  for(let m=0;m<1440;m++) if(shed[m]>.05) X.shedMin++;
  return {zones:zs.map(s=>({id:s.u.id,u:s.u,z:s.z,cool:s.cool,heat:s.heat,...s.r})),mach:Object.fromEntries(ms.map(a=>[a.u.id,a.r])),box,term,odu,hood,ex,HW,coilQ,el,shed,est,left,limit:B?B.dl:0,T,X};
}

/* ---------------- chilled-water plant: staging, cooling-tower cells, pumps ---------------- */
/* Tower with fan cells. l = heat rejected as a share of its rating, Twb = wet-bulb temperature, Tset = the water temperature asked for.
   The approach (water minus wet-bulb) grows with the load and shrinks with the airflow. Returns the leaving water, the fan speed or share of cells, and fan kW. */
function comTower(u,l,Twb,Tset){
  const app=Math.max(1,comNum(u,'app')),n=Math.max(1,Math.round(comNum(u,'cells'))),kw=n*comNum(u,'fankw'),vs=+lvRating(u,'fctl')===1,gap=Tset-Twb; if(l<=0) return {T:Math.max(Tset,Twb+.5),f:0,kw:0,on:0};
  let f=gap<=.5?1:Math.min(1,Math.pow(app*l/gap,1.25)); if(!vs) f=Math.ceil(f*n-1e-6)/n; f=Math.max(vs?.2:1/n,f);
  return {T:Math.max(vs?Tset:15,Twb+Math.max(.5,app*l/Math.pow(f,.8))),f,kw:vs?kw*f*f*f:kw*f,on:vs?n:Math.round(f*n)};
}
const comPump=r=>Math.pow(Math.min(1,Math.max(.3,r)),2.7);      // power of a variable-speed pump at flow ratio r, 30 % speed at least

/* ---------------- sizing-only results of the life-safety fans ---------------- */
/* Stair pressurization: the larger of (a) leakage of all closed doors at the design pressure plus 50 % for unknown paths, (b) one or more open doors at the design air speed
   plus the leakage of the closed ones at 10 Pa. Leakage through a gap: 0.83 x area x square root of the pressure (m³/s, m², Pa). */
function comStair(u){ const g=k=>comNum(u,k),q=(n,p)=>.83*n*g('leak')*Math.sqrt(p),n=Math.round(g('doors')),o=Math.min(n,Math.round(g('open'))),a=1.5*q(n,g('dps')),b=o*g('darea')*g('vdoor')+q(n-o,10),V=Math.max(a,b)*3600;
  return {a:a*3600,b:b*3600,V,kw:V/3600*(g('dps')+g('dp'))/1000/Math.max(.3,g('sfe')/100)}; }
/* Smoke extract: mass flow of an axisymmetric fire plume at the height of the smoke layer (NFPA 92), at the smoke's temperature */
function comSmoke(u){ const g=k=>comNum(u,k),Qc=.7*Math.max(100,g('fire')),z=Math.max(.5,g('clear')),zl=.166*Math.pow(Qc,.4),m=z>zl?.071*Math.cbrt(Qc)*Math.pow(z,5/3)+.0018*Qc:.032*Math.pow(Qc,.6)*z,Ts=20+Qc/(m*1.005),V=m*(Ts+273.15)/353*3600;
  return {m,Ts,V,zl,kw:V/3600*g('dp')/1000/Math.max(.3,g('sfe')/100)}; }

/* ---------------- badges, pipes, tiles, charts, summary, export ---------------- */
function lvComBadges(M,B){
  const K=M.cool&&M.cool.com,X=LIVE.cx&&LIVE.cx.com; if(!K||!X) return; const f=lvf,G='#1a9a4a',GR='#8a96a6',BL='#2b6fd6',OR='#d98a00',RD='#c0281c',NC=t=>['NOT CONNECTED','#b3bcc9',t,false];
  const got=id=>{const j=(M.ems||[]).findIndex(e=>e.ext&&e.id===id);return j<0?null:{e:M.ems[j],at:i=>(LIVE.tr[i].em||[])[j]};},short=(id,i)=>{const g=got(id);if(!g)return '';if(g.e.tank<0)return ' · no heat store on its hot-water pipes';const x=g.at(i);return x&&x.q<x.d-.05?` · store gives only ${f(x.q,1)} kW`:'';};
  X.zones.forEach(z=>B.push({uid:z.id,at:i=>{ if(!z.z.ahu&&!z.z.doas&&!z.z.terms.length&&!z.z.idus.length) return NC('duct an air unit or a terminal to it'); const bad=z.occ[i]>0&&(comOff(z,z.T[i]));
    return [`${f(z.T[i])} °C · ${f(z.co2[i],0)} ppm`,bad?RD:z.mode[i]?G:GR,`${['off','night setback','pre-start','occupied hours'][z.mode[i]]} · ${f(z.V[i],0)} m³/h${z.V[i]>0?`, ${f(z.Voa[i],0)} outdoor`:''}`,z.mode[i]>0];}}));
  K.ms.filter(m=>m.doas).forEach(m=>{const o=X.mach[m.id]; B.push({uid:m.id,at:i=>o.on[i]?[o.coil[i]>.05?`COOLS ${f(o.coil[i],1)} kW`:o.heat[i]>.05?`HEATS ${f(o.heat[i],1)} kW`:'VENTILATES',o.coil[i]>.05?BL:o.heat[i]>.05?OR:G,`${f(o.Vm[i],0)} m³/h · ${f(o.Tin[i])} → wheel ${f(o.Tr[i])} → ${f(o.Ts[i])} °C · fans ${f(o.fan[i],2)} kW${comNum(m.u,'ccap')>0&&M.cool.dead.has(m.id)?` · no cooling: ${M.cool.noCold(m.id)}`:''}${o.coil[i]>.05?lvLow(LIVE.cx,m.id,i):''}`,true]:['OFF',GR,'',false]});});
  K.boxes.forEach(b=>{ if(!K.share[b.id]) return; const o=X.box[b.id],vm=comNum(b.u,'vmax'); B.push({uid:b.id,at:i=>o.V[i]>0?[`${f(o.V[i],0)} m³/h`,o.q[i]>.02?OR:G,o.q[i]>.02?`reheat ${f(o.q[i],1)} kW${b.k==='hw'?short(b.id,i):''}`:`${f(o.V[i]/vm*100,0)} % open${b.k==='hw'&&!b.hot?' · no hot water piped':''}`,true]:['CLOSED',GR,'',false]}); });
  K.terms.forEach(t=>{const o=X.term[t.id]; B.push({uid:t.id,at:i=>!t.cold&&!t.hot?NC('pipe it to a chiller loop, a well or a ground loop'+(t.k==='fcu2'||t.k==='fcu4'?' or a heat store':'')):o.c[i]>.01?[`COOLS ${f(o.c[i],1)} kW`,BL,(t.zones?'':'no commercial zone: standard load profile')+lvLow(LIVE.cx,t.id,i).replace(t.zones?' · ':/^$/,''),true]:o.h[i]>.01?[`HEATS ${f(o.h[i],1)} kW`,OR,short(t.id,i).replace(' · ',''),true]:o.on[i]?['FAN ONLY',G,t.co?LIVE.cx.lim.coolDay?'cooling day':'heating day':'',true]:['OFF',GR,t.co?LIVE.cx.lim.coolDay?'cooling day':'heating day':'',false]});});
  K.hoods.forEach(H=>{const o=X.hood[H.id]; B.push({uid:H.id,at:i=>!H.fan?NC('duct it to a kitchen exhaust fan'):o.V[i]>0?[`${f(o.V[i],0)} m³/h`,o.V[i]<o.Vd-1?BL:G,H.mua?`${f(o.mk[i]/o.V[i]*100,0)} % make-up air, the rest from the building`:'no make-up air unit: all air comes from the building',true]:['OFF',GR,'',false]});
    if(H.fan) B.push({uid:H.fan.id,at:i=>X.el[H.fan.id]&&X.el[H.fan.id][i]>0?[`${f(X.el[H.fan.id][i],2)} kW`,G,`${f(o.V[i],0)} m³/h`,true]:['OFF',GR,'',false]});
    if(H.mua) B.push({uid:H.mua.id,at:i=>o.mk[i]>0?[o.heat[i]>.05?`HEATS ${f(o.heat[i],1)} kW`:'SUPPLIES',o.heat[i]>.05?OR:G,`${f(o.mk[i],0)} m³/h at ${f(o.Ts[i])} °C${short(H.mua.id,i)}`,true]:['OFF',GR,'',false]});});
  K.exhr.forEach(u=>{const o=X.ex[u.id]; B.push({uid:u.id,at:i=>o.V[i]>0?[o.rec[i]>=0?`RECOVERS ${f(o.rec[i],1)} kW`:`PRE-COOLS ${f(-o.rec[i],1)} kW`,G,`${f(o.V[i],0)} m³/h · supply ${f(o.Ts[i])} °C · fans ${f(o.fan[i],2)} kW`,true]:['OFF',GR,'',false]});});
  K.life.forEach(u=>{const st=simOf(defOf(u)).k==='stair',q=st?comStair(u):comSmoke(u); B.push({uid:u.id,at:()=>['SIZING ONLY','#7d52d8',`standby · design ${f(q.V,0)} m³/h, ${f(q.kw,1)} kW`,false]});});
  K.ctls.forEach(c=>{const bas=simOf(defOf(c.u)).k==='bas'; B.push({uid:c.u.id,at:i=>{ if(!c.on) return NC('wire it to the electricity of the parts it controls'); if(!bas) return ['STAGING',G,'chillers, pumps and towers',true];
    const mo=Math.max(0,...X.zones.filter(z=>z.z.bas).map(z=>z.mode[i])); return [X.shed[i]>.05?`SHEDDING ${f(X.shed[i])} K`:['UNOCCUPIED','NIGHT SETBACK','PRE-START','OCCUPIED'][mo],X.shed[i]>.05?OR:mo?G:GR,`HVAC about ${f(X.est[i],1)} kW${X.limit>0?` of ${f(X.limit,0)}`:''}`,mo>0];}});});
}
function lvComPipes(M,o){ const K=M.cool.com,X=LIVE.cx.com; if(!K||!X) return; const A='#7b8da6';
  K.hoods.forEach(H=>H.pipes.forEach(pid=>o.push({pid,col:A,on:i=>X.hood[H.id].V[i]>0})));
  const done=new Set(M.cool.comps.flatMap(c=>c.pipes)),own=(id,on)=>S.pipes.forEach(p=>{if(p.f==='a'&&!done.has(p.id)&&(p.a.u===id||p.b.u===id)){done.add(p.id);o.push({pid:p.id,col:A,on});}});
  K.terms.forEach(t=>own(t.id,i=>!!X.term[t.id].on[i])); K.odus.forEach(d=>d.idus.forEach(id=>own(id,i=>Math.abs(X.odu[d.id].idu[id].q[i])>.01))); K.exhr.forEach(u=>own(u.id,i=>X.ex[u.id].V[i]>0)); }
const comX=()=>LIVE.cx&&LIVE.cx.com, comHasZ=()=>!!(comX()&&comX().zones.length);
const comPlant=()=>LIVE.cx?LIVE.cx.loops.filter(o=>o.plant||o.tw):[], comAny=()=>!!(LIVE.cx&&LIVE.cx.T.peak>0);
LV_TILES.push(
  {id:'kZone',group:'loads',label:'Commercial zones',unit:'°C',show:comHasZ,update:(M,P,i)=>{const z=comX().zones,t=z.reduce((a,x)=>a+x.T[i],0)/z.length,bad=z.filter(x=>x.occ[i]>0&&(comOff(x,x.T[i]))).length; lvSet('kZone',lvf(t),bad?`${bad} of ${z.length} out of range`:'average, all in range',bad?'#c0281c':'');}},
  {id:'kCo2',group:'loads',label:'Highest CO₂',unit:'ppm',show:comHasZ,update:(M,P,i)=>{const z=comX().zones.reduce((a,x)=>x.co2[i]>a.co2[i]?x:a); lvSet('kCo2',lvf(z.co2[i],0),z.u.name,z.co2[i]>1500?'#c0281c':'');}},
  {id:'kHvac',group:'loads',label:'HVAC electricity',unit:'kW',show:comAny,update:(M,P,i)=>{const v=LIVE.cx.hvac[i]; lvSet('kHvac',lvf(v,1),`peak ${lvf(LIVE.cx.T.peak,1)} kW at ${lvClock(LIVE.cx.T.peakAt)}`,'');}},
  {id:'kCw',group:'sources',label:'Condenser water',unit:'°C',show:()=>comPlant().some(o=>o.tw),update:(M,P,i)=>{const o=comPlant().find(q=>q.tw); lvSet('kCw',lvf(o.tw.T[i]),o.tw.on[i]?`${o.tw.on[i]} cell${o.tw.on[i]===1?'':'s'} · fans ${lvf(o.tw.kw[i],1)} kW`:'fans off','');}}
);
LV_CHARTS.push(
  {id:'cZoneT',group:'loads',title:'Commercial zones  °C',label:'Temperature of each commercial zone',show:comHasZ,
   draw:c=>{const z=comX().zones,lo=Math.floor(Math.min(16,...z.map(x=>Math.min(...x.T)))),hi=Math.ceil(Math.max(28,...z.map(x=>Math.max(...x.T)))),Y=v=>c.p.y0+c.p.h*(1-(v-lo)/(hi-lo)); c.axis(Y,hi,[lo,Math.round((lo+hi)/2),hi]);
     z.forEach((x,j)=>c.line(Array.from(x.T),Y,lvCol(j),lvW(j))); c.leg(z.slice(0,5).map((x,j)=>[x.u.name.slice(0,16),lvCol(j)]),185);}},
  {id:'cCo2',group:'loads',title:'CO₂ in the zones  ppm',label:'CO₂ of each commercial zone',show:comHasZ,
   draw:c=>{const z=comX().zones,mx=Math.max(1200,...z.map(x=>Math.max(...x.co2)))*1.05,Y=v=>c.p.y0+c.p.h*(1-v/mx); c.axis(Y,mx,[0,500,1000]); z.forEach((x,j)=>c.line(Array.from(x.co2),Y,lvCol(j),lvW(j))); c.leg(z.slice(0,5).map((x,j)=>[x.u.name.slice(0,16),lvCol(j)]),185);}},
  {id:'cZoneV',group:'distribution',title:'Air to the zones  m³/h',label:'Supply and outdoor air of the commercial zones',show:()=>comHasZ()&&comX().zones.some(z=>z.z.ahu||z.z.doas),
   draw:c=>{const z=comX().zones,s=k=>Array.from({length:1440},(_,i)=>z.reduce((a,x)=>a+x[k][i],0)),v=s('V'),oa=s('Voa'),mx=Math.max(100,...v)*1.1,Y=q=>c.p.y0+c.p.h*(1-q/mx); c.axis(Y,mx,[0,Math.round(mx/2),Math.round(mx)]); c.line(v,Y,'#2b6fd6',1.8); c.line(oa,Y,'#1a9a4a',1.6); c.leg([['supply air','#2b6fd6'],['outdoor air','#1a9a4a']],185);}},
  {id:'cHvac',group:'loads',title:'HVAC electricity  kW',label:'HVAC electricity and the demand limit',show:comAny,
   draw:c=>{const v=Array.from(LIVE.cx.hvac),L=comX()?comX().limit:0,mx=Math.max(1,L,...v)*1.1,Y=q=>c.p.y0+c.p.h*(1-q/mx); c.axis(Y,mx,[0,mx/2,mx]); if(L>0) c.line(v.map(()=>L),Y,'#c0281c',1.2,[4,3]); c.line(v,Y,'#2b6fd6',1.8); c.leg([['HVAC','#2b6fd6']].concat(L>0?[['demand limit','#c0281c']]:[]),185);}},
  {id:'cStage',group:'sources',title:'Chillers and tower cells on',label:'Chillers and cooling-tower cells running',show:()=>comPlant().length>0,
   draw:c=>{const o=comPlant()[0],n=Array.from({length:1440},(_,i)=>o.ch.reduce((a,x)=>a+x.run[i],0)),t=o.tw?Array.from(o.tw.on):null,mx=Math.max(o.ch.length,...(t||[0]))+.5,Y=q=>c.p.y0+c.p.h*(1-q/mx); c.axis(Y,mx,[0,1,2,3].filter(x=>x<=mx)); if(t) c.line(t,Y,'#d98a00',1.4); c.line(n,Y,'#2b6fd6',1.8); c.leg([['chillers','#2b6fd6']].concat(t?[['tower cells','#d98a00']]:[]),185);}},
  {id:'cCw',group:'sources',title:'Condenser water  °C',label:'Condenser water and wet-bulb temperature',show:()=>comPlant().some(o=>o.tw),
   draw:c=>{const o=comPlant().find(q=>q.tw),Y=v=>c.p.y0+c.p.h*(1-Math.min(40,Math.max(0,v))/40); c.axis(Y,40,[0,20,40]); c.line(Array.from(o.tw.wb),Y,'#8ea0b8',1.2); c.line(Array.from(o.tw.T),Y,'#d98a00',1.8); c.leg([['tower leaving water','#d98a00'],['wet-bulb','#8ea0b8']],185);}}
);
function lvComSummary(){ if(!comAny()) return ''; const X=comX()||{zones:[]},x=X.X||{},f=lvf,T=LIVE.cx.T,d=(v,t)=>`<div><b>${v}</b><span>${t}</span></div>`,h=[];
  if(X.zones.length){ h.push(d(`${f(x.ppl>0?100*(x.ppl-x.cold-x.hot)/x.ppl:100,0)} %`,`of the hours with people in range${x.cold?` · ${f(x.cold/60,1)} h too cold`:''}${x.hot?` · ${f(x.hot/60,1)} h too warm`:''}`),d(`${f(x.co2,0)} ppm`,`highest CO₂ (${esc(x.co2z)})`)); }
  if(x.reheat>.05) h.push(d(`${f(x.reheat,1)} kWh`,'VAV reheat')); if(x.termH>.05) h.push(d(`${f(x.termH,1)} kWh`,'heat from fan-coils')); if(T.vrfH>.05) h.push(d(`${f(T.vrfH,1)} kWh`,`VRF heating${T.vrfR>.05?` · ${f(T.vrfR,1)} kWh of it recovered from cooling`:''}`));
  if(x.kitch>0) h.push(d(`${f(x.kitch,0)} m³`,`kitchen exhaust${x.kitchH>.05?` · ${f(x.kitchH,1)} kWh to warm the make-up air`:''}`)); if(x.exh>.05) h.push(d(`${f(x.exh,1)} kWh`,'recovered by the exhaust unit'));
  if(T.tower>0) h.push(d(`${f(T.tower,1)} kWh`,'cooling-tower fans')); h.push(d(`${f(T.peak,1)} kW`,`highest HVAC demand (15 min average), at ${lvClock(T.peakAt)}${x.shedMin?` · set-points shifted for ${f(x.shedMin/60,1)} h`:''}`));
  return `<h3 style="margin-top:10px">Commercial building</h3><div class="sg">${h.join('')}</div>`; }
function lvComCsv(add,nm,R){ const X=comX(); if(!X) return; X.zones.forEach(z=>{const n=nm(z.id); add(n+'_temp_c',i=>R(z.T[i],2)); add(n+'_co2_ppm',i=>R(z.co2[i],0)); add(n+'_supply_m3h',i=>R(z.V[i],0)); add(n+'_outdoor_air_m3h',i=>R(z.Voa[i],0));});
  Object.keys(X.box).forEach(id=>{if(comShared(id)) add(nm(id)+'_reheat_kw',i=>R(X.box[id].q[i],4));}); Object.keys(X.term).forEach(id=>{const n=nm(id); add(n+'_cooling_kw',i=>R(X.term[id].c[i],4)); add(n+'_heating_kw',i=>R(X.term[id].h[i],4));});
  Object.keys(X.hood).forEach(id=>add(nm(id)+'_exhaust_m3h',i=>R(X.hood[id].V[i],0))); comPlant().forEach(o=>{if(o.tw){const n=nm(o.tw.u.id); add(n+'_water_c',i=>R(o.tw.T[i],2)); add(n+'_fan_kw',i=>R(o.tw.kw[i],4));}}); add('hvac_kw',i=>R(LIVE.cx.hvac[i],4)); }
const comShared=id=>{const K=LIVE.model&&LIVE.model.cool&&LIVE.model.cool.com;return !!(K&&K.share[id]);};
