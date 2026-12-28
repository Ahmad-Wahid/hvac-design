/* Simulate (the live simulation): a 24 h simulation of the heat-pump hot-water system that is drawn on the canvas.
   The model is read from the drawing: every heat pump, cylinder, pump and tap is simulated, and the pipes decide
   which heat pump charges which cylinder and which tap draws from which cylinder. Ratings come from each part
   (Inspect panel). The day is pre-computed minute by minute (deterministic), then replayed on the schematic.

   Adding a part type to the simulation = give its glyph a role in LV_ROLE and handle that role in liveModel()/liveSim(). */
/* Ratings a part can carry (Inspect panel); a part without one uses these.
   Storage: kwh = heat it holds when full (set-point) above mains, at the nominal 47 K swing (55 / 8 °C), which fixes the water volume;
            loss = standing loss kWh per 24 h at 55 °C store / 18 °C room; chg, dis = maximum charge / discharge power in kW (0 = no limit);
            hys = control hysteresis in K (heat pumps start this far below the set-point); sensor = control sensor height in % of the cylinder.
   Standby electricity (always drawn while not running): heat pump sb in W, circulator pump sbp in W. */
const LV_DEF={ctl:'backup',swt:0,gasp:0.10,gasco2:0.20,bcap:12,beff:98,cap:3.5,kwh:16.4,loss:1.6,chg:0,dis:0,hys:7,sensor:30,sb:10,sbp:1,kind:'basin',pw:0.05,kwp:4,use:9,bkwh:5,bkwc:2.5,bkwd:3.5,bmin:10,bmax:100,bini:50,cpw:5,ceff:97,gimp:10,gexp:3,sell:'bat',pbuy:0.30,psell:0.08,pcheap:0.12,chfrom:23,chto:7,gprice:0.15,ua:0.15,room:21,fmax:55,fmin:25};
/* Heating circuit (radiators, underfloor): ua = building heat loss in kW per K (room set-point minus outdoor), room = set-point in °C, fmax = flow temperature at the design outdoor
   temperature (LV_HC_DES), fmin = flow temperature at LV_HC_OFF outdoor and warmer. The heat curve is a straight line between them; free heat (sun, people) is LV_HC_GAIN K. */
const LV_HC_DES=-3, LV_HC_OFF=15, LV_HC_GAIN=3;
const LV_CPW=4.186/3600, LV_NOM_DT=47, LV_LOSS_DT=37;     // kWh per litre per K; nominal swing; 55 °C store vs 18 °C room
const LIVE={on:false,playing:false,t:0,spd:24,skip:true,params:{climate:'winter',sp:55,dem:1,hys:7},extra:[],tr:null,sum:null,model:null,sig:'',ref:null,raf:0,last:0,N:12,summaryShown:false};
const LV_ROLE={ashp:'src',boiler:'src',gasgrid:'gasgrid',tank:'store',pump:'mover',dhw:'sink',pv:'gen',bat:'batt',grid:'grid',load:'load',inv:'inv',rect:'rect',dcbus:'dcbus',acbus:'acbus',hbus:'hbus'};   // glyph -> role in the simulation
const LV_CLIMATES={
  cold:{n:'Cold winter −4 °C',m:-4,a:4,tm:6},
  winter:{n:'Winter 3 °C',m:3,a:4.5,tm:8},
  mild:{n:'Mild 10 °C',m:10,a:5,tm:11},
  summer:{n:'Summer 23 °C',m:23,a:6,tm:16}};
const LV_OUTLETS=[{kind:'basin',name:'Kitchen / basin',flow:5,T:45,col:'#12a5a0'},{kind:'shower',name:'Shower',flow:9,T:40,col:'#6a4fd8'}];
const lvOut=kind=>LV_OUTLETS.find(o=>o.kind===kind)||LV_OUTLETS[0];
/* [start minute, duration min, outlet index]  — each tap replays the schedule of its kind, staggered by 11 min per extra tap of that kind */
const LV_DRAWS=[[400,6,1],[415,6,1],[435,2,0],[450,3,0],[730,5,0],[780,1,0],[1075,6,0],[1110,7,1],[1140,8,0],[1215,6,1],[1260,3,0],[1330,2,0]];
/* PV system: separate from the heat-pump system (own sun, own building load; it never changes the heat-pump day).
   Sun per climate: [sunrise h, sunset h, peak output as a share of the array's peak power]. Load: [from h, to h, relative level], scaled to the `use` rating. */
const LV_SUN={cold:[8.5,15.5,.35],winter:[7.5,16.5,.40],mild:[6,19,.65],summer:[4.5,21.5,.90]}, LV_SUN_SHAPE=1.3, LV_BAT_ETA=.97;      // the battery's own loss each way; converters have their own efficiency
const LV_LOAD=[[0,6.5,.4],[6.5,9,1.6],[9,17.5,.7],[17.5,22.5,2],[22.5,24,.4]];
const LV_SPEEDS=[['24 h in 30 s',48],['24 h in 1 min',24],['24 h in 2 min',12],['24 h in 5 min',4.8]];
const lvElec=p=>p.f==='p'||p.f==='d';      // a wire: AC ('p') or DC ('d') electricity
const lvRating=(u,k)=>{const v=u.s&&u.s[k];
  if((v===undefined||v===''||v===null)&&k==='kwh'&&u.s&&+u.s.vol>0) return Math.round(u.s.vol*LV_CPW*LV_NOM_DT*10)/10;   // drawings from before kWh ratings stored litres
  return (v===undefined||v===''||v===null)?lvDef(u,k):v;};
const lvDef=(u,k)=>{const d=simOf(defOf(u)).d; return d&&d[k]!==undefined?d[k]:LV_DEF[k];};      // a family part brings its own default ratings (simParts)
const LV_PASS=['mover','hbus','pass'];      // water flows through these on its way between a source, a store and a load

/* ---------------- model: read the drawing ---------------- */
function liveModel(){
  /* a part the demo does not simulate passes electricity through like a bus when all its electric nozzles are one kind (a switchboard, a meter, a charge regulator); otherwise it is left out */
  const busOf=d=>{const f=new Set(d.ports.filter(p=>p.fluid==='p'||p.fluid==='d').map(p=>p.fluid));return f.size===1?(f.has('d')?'dcbus':'acbus'):undefined;};
  const role=u=>{const d=defOf(u);return d.nosim?(SIM[d.name]?SIM[d.name].r:busOf(d)):LV_ROLE[d.glyph];};
  const pick=r=>S.units.filter(u=>role(u)===r);
  const hpU=pick('src'),pmU=pick('mover'),tpU=pick('sink'); let tkU=pick('store');
  const adj={}; S.units.forEach(u=>adj[u.id]=[]);
  S.pipes.forEach(p=>{if(!lvElec(p)&&p.f!=='g'&&adj[p.a.u]&&adj[p.b.u]){const m=pipeModeStatic(p),d=m==='f'?1:m==='b'?-1:0; adj[p.a.u].push({to:p.b.u,pipe:p.id,pipes:[p.id],via:[],d});adj[p.b.u].push({to:p.a.u,pipe:p.id,pipes:[p.id],via:[],d:-d});}});      // d: 1 = water flows this way, -1 = against it, 0 = either
  /* a splitter or a combiner is a piece of the pipe: each of its branches becomes one connection from the part at its single nozzle to the part on the branch, over
     both pipes. Two branches are not connected to each other. */
  S.units.filter(u=>simOf(defOf(u)).hdr).forEach(u=>{ const one=defOf(u).glyph==='split'?'in':'out',at=e=>{const p=pipeById(e.pipe),q=p.a.u===u.id?p.a:p.b;return q.p===one;},E=adj[u.id]; adj[u.id]=[];
    const T=E.filter(at),B=E.filter(e=>!at(e)),rev=(e,to)=>({to,pipe:e.pipes[e.pipes.length-1],pipes:[...e.pipes].reverse(),via:[...e.via].reverse(),d:-e.d}); E.forEach(e=>{adj[e.to]=adj[e.to].filter(x=>x.to!==u.id);});
    T.forEach(t=>B.forEach(b=>{ if(t.to===b.to) return; const back=rev(t,u.id),j={to:b.to,pipe:back.pipes[0],pipes:[...back.pipes,...b.pipes],via:[...back.via,u.id,...b.via],d:one==='in'?1:-1}; adj[t.to].push(j); adj[b.to].push(rev(j,t.to)); })); });
  const step=(prev,c,ids,pipes)=>{const e=prev[c].e; ids.push(c,...[...e.via].reverse()); pipes.push(...[...e.pipes].reverse()); return prev[c].from;},barred=(ban,e)=>!!ban&&e.pipes.every(x=>ban.has(x));      // one step back along a found way, with the splitters on it
  /* a store or a two-way terminal on a chiller's loop holds or uses cold, not heat: the cooling day takes it (live-cool.js) */
  const cold=new Set(pick('cstore').map(u=>u.id));
  const reaches=(id0,through,hit)=>{ const seen=new Set([id0]),q=[id0]; while(q.length){ const id=q.shift(); for(const e of adj[id]){ if(seen.has(e.to)) continue; const r=role(unit(e.to)); if(hit(e,r)) return true; seen.add(e.to); if(through(r)) q.push(e.to); } } return false; };
  const onPass=r=>LV_PASS.includes(r),port=e=>{const p=pipeById(e.pipes[e.pipes.length-1]); return p.a.u===e.to?p.a.p:p.b.p;},heated=id=>reaches(id,onPass,(e,r)=>r==='sol'||(r==='src'&&!/^evap/.test(port(e)))),twoWay=new Set();
  const isTwo=u=>(role(u)==='emit'&&simOf(defOf(u)).cool)||(role(u)==='term'&&simOf(defOf(u)).k==='fcu2');
  /* a changeover terminal can join a cold circuit (a chiller, a well, the ground) and a heating circuit at a tee. The heated store behind that tee is not on the cold one: hotSt */
  const hotSt=new Set(); S.units.filter(u=>isTwo(u)&&reaches(u.id,onPass,(e,r)=>r==='chill'||r==='amb')).forEach(u=>reaches(u.id,onPass,(e,r)=>{ if(r==='store'&&heated(e.to)) hotSt.add(e.to); return false; }));
  pick('chill').forEach(c=>{const seen=new Set([c.id,...hotSt]),q=[c.id]; while(q.length){const id=q.shift(),r=role(unit(id)); if(r==='store'||(r==='emit'&&(!hotSt.size||isTwo(unit(id))))||r==='term') cold.add(id); if(id!==c.id&&!LV_PASS.concat('store').includes(r)) continue; adj[id].forEach(e=>{if(!seen.has(e.to)){seen.add(e.to);q.push(e.to);}});}});
  /* so does a two-way terminal (2-pipe fan-coil, fan-coil terminal, air coil) on a well, the sea or a ground loop. One that also reaches a heated store changes over: it cools on warm days and heats on the others (twoWay, LV_CO_ON) */
  S.units.filter(isTwo).forEach(u=>{ if(!cold.has(u.id)&&reaches(u.id,onPass,(e,r)=>r==='amb')) cold.add(u.id);
    if(cold.has(u.id)&&reaches(u.id,onPass,(e,r)=>r==='store'&&!cold.has(e.to)&&heated(e.to))) twoWay.add(u.id); });
  tkU=tkU.filter(u=>!cold.has(u.id));
  const tankIdx={}; tkU.forEach((u,i)=>tankIdx[u.id]=i);
  /* nearest cylinder reachable from a unit, passing only through circulator pumps */
  const route=(u,ban)=>{
    const prev={[u.id]:null},q=[u.id];
    while(q.length){const id=q.shift();
      if(id!==u.id&&id in tankIdx){const ids=[],pipes=[];let c=id;while(c!==u.id){c=step(prev,c,ids,pipes);}ids.push(u.id);return {tank:tankIdx[id],ids:ids.reverse(),pipes:pipes.reverse()};}
      if(id!==u.id&&!LV_PASS.includes(role(unit(id)))) continue;       // water passes through circulator pumps and heat buses
      adj[id].forEach(e=>{if(!(e.to in prev)&&!barred(ban,e)){prev[e.to]={from:id,e};q.push(e.to);}});
    }
    return {tank:-1,ids:[u.id],pipes:[]};
  };
  /* the shortest way between two units that follows the flow (dir 1) or runs against it (dir -1), as the nozzles give it, leaving out the pipes in `ban`; null if there is none.
     route() decides what is connected to what; this tells the supply pipe from the return pipe. */
  const trace=(from,goal,dir,ban)=>{const prev={[from]:null},q=[from];
    while(q.length){const id=q.shift();
      if(id===goal){const ids=[],pipes=[];let c=id;while(c!==from){c=step(prev,c,ids,pipes);}ids.push(from);return {ids:ids.reverse(),pipes:pipes.reverse()};}
      if(id!==from&&!LV_PASS.includes(role(unit(id)))) continue;
      adj[id].forEach(e=>{if(!(e.to in prev)&&e.d!==-dir&&!barred(ban,e)){prev[e.to]={from:id,e};q.push(e.to);}});}
    return null;};
  const along=(u,r,dir)=>r.tank<0?r:{...r,...(trace(u.id,tkU[r.tank].id,dir)||{})};      // a route to a cylinder, taken along its supply pipes
  const flows=[],addFlow=(t,kind,back)=>{ if(t) flows.push({pipes:t.pipes,ids:back?[...t.ids].reverse():t.ids,kind}); };      // return pipes and source loops, for the drawing: ids in the order the water flows
  /* every cylinder reachable from a unit through circulator pumps and heat buses (a source can charge several: hot water first, then heating) */
  const routesAll=u=>{const prev={[u.id]:null},q=[u.id],out=[];
    while(q.length){const id=q.shift();
      if(id!==u.id&&id in tankIdx){const ids=[],pipes=[];let c=id;while(c!==u.id){c=step(prev,c,ids,pipes);}ids.push(u.id);out.push({tank:tankIdx[id],ids:ids.reverse(),pipes:pipes.reverse()});continue;}
      if(id!==u.id&&!LV_PASS.includes(role(unit(id)))) continue;
      adj[id].forEach(e=>{if(!(e.to in prev)){prev[e.to]={from:id,e};q.push(e.to);}});}
    return out;};
  /* everything reachable from a unit through circulator pumps only */
  const flood=id0=>{const seen=new Set([id0]),q=[id0];while(q.length){const id=q.shift();if(id!==id0&&!LV_PASS.includes(role(unit(id))))continue;adj[id].forEach(e=>{if(!seen.has(e.to)){seen.add(e.to);q.push(e.to);}});}return seen;};
  pick('sol').forEach(u=>{ if(route(u).tank>=0) hpU.push(u); });      // a solar collector piped to a store heats it; one piped to a heat pump is that heat pump's source
  const iceU=pick('ice');
  const hps=hpU.map(u=>{
    /* kind: air (air-to-water heat pump), hp (water or ground source), elec (resistance heater), boiler, dh (heat-network supply), chp (also makes electricity), sol (solar collector) */
    const sm=simOf(defOf(u)),kind=sm.r==='sol'?'sol':sm.k||(defOf(u).glyph==='boiler'?'boiler':'air'),boiler=['boiler','dh','chp'].includes(kind),capS=sm.r?+(u.s&&u.s.cap)||0:0;
    const h=boiler?{u,id:u.id,boiler,kind,flat:kind!=='boiler'||!!sm.flat,el:kind==='chp'?Math.max(0,+lvRating(u,'el')||0)/100:0,cap:Math.max(1,capS||+lvRating(u,'bcap')||LV_DEF.bcap),eff:Math.min(1,Math.max(.3,(+lvRating(u,'beff')||LV_DEF.beff)/100)),sb:0,...route(u)}      // a boiler burns fuel instead of drawing electricity: rated output, efficiency at 30 °C return (flat = no condensing gain), no standby
      :kind==='sol'?{u,id:u.id,boiler,kind,cap:Math.max(.1,capS||+lvRating(u,'cap')||1),L:+lvRating(u,'lk')||sm.L||1,cop:0,eff:0,sb:0,...route(u)}
      :{u,id:u.id,boiler,kind,cap:capS||+lvRating(u,'cap')||LV_DEF.cap,cop:kind==='elec'?1:Math.max(0,+lvRating(u,'cop')||0),eff:0,sb:kind==='elec'?0:Math.max(0,+lvRating(u,'sb')||0)/1000,...route(u)};
    if(kind==='hp'){ const a=[...flood(u.id)].map(unit).filter(x=>x&&['ice','amb','sol'].includes(role(x))&&!hpU.includes(x)).sort((x,y)=>(role(y)==='ice')-(role(x)==='ice'))[0];      // its source: a buried ice tank (first choice), a ground loop, well or sea intake (fixed temperature) or a solar collector
      if(a){h.srcId=a.id; if(role(a)==='ice') h.ice=iceU.indexOf(a); else if(role(a)==='amb') h.Tsrc=simOf(defOf(a)).T; else h.solSrc=true;} }
    h.ret=null; h.pumpIds=[];
    if(h.tank>=0){
      Object.assign(h,along(u,h,1)); const ban=new Set(h.pipes),r=route(u,ban),back=trace(u.id,tkU[h.tank].id,-1,ban); if(back) h.ret={tank:h.tank,...back}; else if(r.tank===h.tank) h.ret=r;          // a second, separate path = the return leg
      const A=flood(u.id),B=flood(tkU[h.tank].id); h.pumpIds=pmU.filter(m=>A.has(m.id)&&B.has(m.id)).map(m=>m.id);   // every pump in this circuit
    }
    h.alts=[]; h.pumpT={};      // the other cylinders this source reaches, and which cylinders each pump serves
    if(h.tank>=0){ h.pumpIds.forEach(id=>{h.pumpT[id]=[h.tank];});
      if(h.kind!=='sol') routesAll(u).filter(r=>r.tank!==h.tank).map(r=>along(u,r,1)).forEach(r=>{const A=flood(u.id),B=flood(tkU[r.tank].id),pm=pmU.filter(m=>A.has(m.id)&&B.has(m.id)).map(m=>m.id);
        h.alts.push({...r,pumpIds:pm}); pm.forEach(id=>{(h.pumpT[id]=h.pumpT[id]||[]).push(r.tank); if(!h.pumpIds.includes(id)) h.pumpIds.push(id);});}); }
    h.tanksAll=h.tank>=0?[h.tank,...h.alts.map(a=>a.tank)]:[];
    const k=hpU.indexOf(u),many=h.alts.length>0;
    if(h.ret) addFlow(h.ret,{k:'loop',ks:[k],ret:true,...(many?{tg:h.tank}:{})},true);
    h.alts.forEach(a=>addFlow(trace(u.id,tkU[a.tank].id,-1,new Set(a.pipes)),{k:'loop',ks:[k],ret:true,tg:a.tank},true));
    if(h.srcId){const s=trace(u.id,h.srcId,-1); addFlow(s,{k:'src',ks:[k]},true); if(s) addFlow(trace(u.id,h.srcId,1,new Set(s.pipes)),{k:'src',ks:[k],ret:true});}      // the source side: warm from the ground or collector, cooler on the way back
    if(h.srcId){const A=flood(u.id),B=flood(h.srcId); pmU.forEach(m=>{if(A.has(m.id)&&B.has(m.id)&&!h.pumpIds.includes(m.id)) h.pumpIds.push(m.id);});}      // and the pumps on its source side
    return h;});
  /* ground loops, wells and sea intakes that feed heat pumps: gsrc = the sources that share heat pumps, with those heat pumps and the most heat they give together, kW */
  let gsrc=[]; hps.forEach((h,k)=>{ if(h.Tsrc==null) return;
    const ids=[],seen=new Set([h.id]),q=adj[h.id].filter(e=>{const p=pipeById(e.pipe); return [p.a,p.b].some(z=>z.u===h.id&&/^evap/.test(z.p));}).map(e=>e.to);
    while(q.length){ const id=q.shift(); if(seen.has(id)) continue; seen.add(id); const r=role(unit(id)); if(r==='amb') ids.push(id); if(r==='amb'||LV_PASS.includes(r)) q.push(...adj[id].map(e=>e.to)); }
    if(!ids.length) ids.push(h.srcId); else if(!ids.includes(h.srcId)){h.srcId=ids[0]; h.Tsrc=simOf(defOf(unit(ids[0]))).T;}
    const same=gsrc.filter(G=>G.ids.some(id=>ids.includes(id))); gsrc=gsrc.filter(G=>!same.includes(G)).concat({ids:[...new Set([...same.flatMap(G=>G.ids),...ids])],hps:[...same.flatMap(G=>G.hps),k]}); });
  gsrc.forEach(G=>{ G.cap=G.ids.reduce((a,id)=>a+Math.max(0,+lvRating(unit(id),'hcap')||0),0); });
  const tanks=tkU.map(u=>{const sm=simOf(defOf(u)),sp=+lvRating(u,'sp')||0,kwh=Math.max(1,+lvRating(u,'kwh')||LV_DEF.kwh),loss=Math.max(0,+lvRating(u,'loss')||0);
    const hys=Math.max(0.5,+lvRating(u,'hys')||LV_DEF.hys),sensor=Math.min(95,Math.max(5,+lvRating(u,'sensor')||LV_DEF.sensor));
    const ctl=['cost','temp'].includes(String(lvRating(u,'ctl')))?String(lvRating(u,'ctl')):'backup',swt=Number.isFinite(+lvRating(u,'swt'))?+lvRating(u,'swt'):0;
    return {u,id:u.id,ctl,swt,sp,pool:sm.k==='pool',hys,sensor,gauge:!!(u.s&&u.s.gauge),kwh,vol:kwh/(LV_CPW*LV_NOM_DT),loss,UA:loss/24/LV_LOSS_DT,chg:Math.max(0,+lvRating(u,'chg')||0),dis:Math.max(0,+lvRating(u,'dis')||0)};});
  const kc={};
  const taps=tpU.map(u=>{const kind=lvRating(u,'kind'),rank=kc[kind]||0;kc[kind]=rank+1;return {u,id:u.id,kind,rank,...along(u,route(u),-1)};});
  /* gas: a gas grid joined by gas pipes (f 'g') to a boiler's gas inlet meters that boiler's fuel; a boiler with no gas pipe still runs, unmetered */
  const gasU=pick('gasgrid'),gadj={}; S.pipes.forEach(p=>{if(p.f!=='g'||!adj[p.a.u]||!adj[p.b.u])return;(gadj[p.a.u]=gadj[p.a.u]||[]).push(p.b.u);(gadj[p.b.u]=gadj[p.b.u]||[]).push(p.a.u);});
  const gas=gasU.map(u=>({u,id:u.id,price:Math.max(0,+lvRating(u,'gasp')||0),co2:Math.max(0,+lvRating(u,'gasco2')||0)}));
  const gasOf=uid=>{let gi=-1; const seenG=new Set([uid]),q=[uid];      // the gas grid a part's gas pipes lead to (-1 = none: its fuel is not metered)
    while(q.length&&gi<0){const id=q.shift(); (gadj[id]||[]).forEach(to=>{if(seenG.has(to))return; seenG.add(to); const k=gas.findIndex(g=>g.id===to); if(k>=0&&gi<0) gi=k; else q.push(to);});} return gi;};
  hps.forEach(h=>{h.gas=h.boiler?gasOf(h.id):-1;});
  const seen={}; hps.forEach(h=>{if(h.kind==='sol'){h.stage=0;return;} h.stage=seen[h.tank]||0;seen[h.tank]=h.stage+1;});
  /* space-heating loads (radiators, panels, hot-water coils): each draws from the store it is piped to; pumps between them run while it draws */
  const ems=pick('emit').filter(u=>!cold.has(u.id)||twoWay.has(u.id)).map(u=>{const sm=simOf(defOf(u));const e={u,id:u.id,kind:sm.k||'rad',cap:Math.max(.1,+lvRating(u,'cap')||1),...along(u,route(u),-1)};
    if(e.tank>=0){const A=flood(u.id),B=flood(tkU[e.tank].id); e.pumpIds=pmU.filter(m=>A.has(m.id)&&B.has(m.id)).map(m=>m.id);} else e.pumpIds=[]; return e;});   // lead / lag order on a shared cylinder
  /* hot-water coils of commercial air units, VAV boxes and fan-coils: their demand comes from the commercial day (ext) */
  const hotSide=u=>{const n=simOf(defOf(u)); if(n.k==='fcu2') return (!cold.has(u.id)||twoWay.has(u.id))&&adj[u.id].some(e=>LIQUIDS.includes((S.pipes.find(p=>p.id===e.pipe)||{}).f)); return S.pipes.some(p=>LIQUIDS.includes(p.f)&&[p.a,p.b].some(e=>e.u===u.id&&(findPort(u,e.p)||{}).fluid==='w'));};
  S.units.filter(u=>['vav','term','ahuc','doas','mua'].includes(role(u))&&hotSide(u)).forEach(u=>{const e={u,id:u.id,ext:true,kind:'coil',cap:Math.max(.1,+lvRating(u,'hcap')||1),...along(u,route(u),-1)};
    if(e.tank>=0){const A=flood(u.id),B=flood(tkU[e.tank].id); e.pumpIds=pmU.filter(m=>A.has(m.id)&&B.has(m.id)).map(m=>m.id);} else e.pumpIds=[]; ems.push(e);});
  /* a cylinder serves hot-water taps or space heating, never both: tap water is held hot (50 °C and up) while radiators want a low flow temperature. An emitter piped to a tap cylinder gets no heat; it needs its own buffer tank, or a heating circuit piped to the source. */
  const warns=[],shared=ems.filter(e=>e.tank>=0&&taps.some(t=>t.tank===e.tank));
  shared.forEach(e=>{ e.shared=true; e.tank=-1; e.pumpIds=[]; e.pipes=[]; e.ids=[e.u.id]; });   // no supply: it draws nothing and no water is drawn on its pipes
  if(shared.length) warns.push((shared.length>1?shared.length+' radiators share':(shared[0].u.name||'A radiator')+' shares')+' a cylinder with a hot-water tap — give heating its own buffer tank');
  ems.forEach((e,j)=>{ if(e.tank>=0) addFlow(trace(e.id,tkU[e.tank].id,1,new Set(e.pipes)),{k:'em',j,ret:true}); });
  /* heating circuits (radiators, underfloor): piped to heat sources directly or through pumps and heat buses; they take heat from every source they reach, after that source's cylinder */
  const routesTo=(u,goal)=>{const prev={[u.id]:null},q=[u.id],out=[];
    while(q.length){const id=q.shift();
      if(id!==u.id&&goal(id)){const ids=[],pipes=[];let c=id;while(c!==u.id){c=step(prev,c,ids,pipes);}ids.push(u.id);out.push({k:hps.findIndex(h=>h.id===id),ids,pipes});continue;}      // ids run from the source to the circuit
      if(id!==u.id&&!LV_PASS.includes(role(unit(id)))) continue;
      adj[id].forEach(e=>{if(!(e.to in prev)){prev[e.to]={from:id,e};q.push(e.to);}});}
    return out;};
  /* buried ice tanks: the heat pumps that draw from each, and the absorbers that warm it (a collector that also reaches a store heats that store instead) */
  const ices=iceU.map((u,n)=>({u,id:u.id,vol:Math.max(1,+lvRating(u,'icem3')||10),s0:Math.min(100*LV_ICE_MAX,Math.max(0,+lvRating(u,'ice0')||0)),hps:hps.map((h,k)=>h.ice===n?k:-1).filter(k=>k>=0),cols:[]}));
  pick('sol').filter(u=>!hpU.includes(u)).forEach(u=>{ const A=flood(u.id),n=iceU.findIndex(x=>A.has(x.id)); if(n<0) return; const I=ices[n],B=flood(I.id),capS=+(u.s&&u.s.cap)||0;
    const f={k:'abs',n,j:I.cols.length},s=trace(u.id,I.id,1); addFlow(s,f); if(s) addFlow(trace(u.id,I.id,-1,new Set(s.pipes)),{...f,ret:true},true);
    const col={id:u.id,cap:Math.max(.1,capS||+lvRating(u,'cap')||1),L:+lvRating(u,'lk')||simOf(defOf(u)).L||1,pumpIds:pmU.filter(m=>A.has(m.id)&&B.has(m.id)).map(m=>m.id)};
    /* a pipe from the absorber to the heat pump that does not go through the tank: the absorber can feed the heat pump directly (a changeover valve picks the warmer source) */
    const near=I.hps.filter(k=>A.has(hps[k].id)&&trace(u.id,hps[k].id,1)&&trace(u.id,hps[k].id,-1)); if(near.length){ I.link=col.link=true; const own=new Set([...(s?s.ids:[]),...((trace(u.id,I.id,-1)||{}).ids||[])]);
      near.forEach(k=>{ const H=hps[k],a=trace(u.id,H.id,1),b=trace(u.id,H.id,-1),src=new Set([...(trace(H.id,I.id,-1)||{ids:[]}).ids,...(trace(H.id,I.id,1)||{ids:[]}).ids]); addFlow(a,{k:'dir',n,hk:k}); addFlow(b,{k:'dir',n,hk:k,ret:true},true); H.pumpIds=H.pumpIds.filter(id=>!own.has(id)||src.has(id)); });
      col.pumpIds=pmU.filter(m=>own.has(m.id)).map(m=>m.id); }
    I.cols.push(col); });
  hps.forEach(h=>h.circs=[]);
  const circs=pick('hcirc').filter(u=>!cold.has(u.id)).map((u,j)=>{const sm=simOf(defOf(u)),fmax=Math.max(25,Math.min(80,+lvRating(u,'fmax')||LV_DEF.fmax)),fmin=Math.max(20,Math.min(fmax,+lvRating(u,'fmin')||LV_DEF.fmin));
    const srcs=routesTo(u,id=>hps.some(h=>h.id===id&&h.kind!=='sol')).map(s=>{const t=trace(u.id,hps[s.k].id,-1); return t?{k:s.k,ids:t.ids.reverse(),pipes:t.pipes.reverse()}:s;}),A=flood(u.id);
    if(srcs.some(s=>hps[s.k].ice>=0)) srcs.sort((a,b)=>(hps[a.k].kind==='elec')-(hps[b.k].kind==='elec'));      // the electric heater backs up an ice-source heat pump, so it comes last
    srcs.forEach(s=>{hps[s.k].circs.push(j); addFlow(trace(u.id,hps[s.k].id,1,new Set(s.pipes)),{k:'ch',j,hk:s.k,ret:true});});
    return {u,id:u.id,kind:sm.k||'rad',ua:Math.max(0.01,+lvRating(u,'ua')||LV_DEF.ua),room:Number.isFinite(+lvRating(u,'room'))?+lvRating(u,'room'):LV_DEF.room,fmax,fmin,srcs,pumpIds:pmU.filter(m=>A.has(m.id)).map(m=>m.id)};});
  /* natural cooling boxes: a plate exchanger between an ice tank's brine and the underfloor loops. No water passes from one side to the other. */
  const ncs=pick('ncool').map((u,n)=>{ const A=flood(u.id),B={u,id:u.id,ice:iceU.findIndex(x=>A.has(x.id)),cap:Math.max(.1,+lvRating(u,'cap')||5),room:Number.isFinite(+lvRating(u,'room'))?+lvRating(u,'room'):25,hold:Number.isFinite(+lvRating(u,'hold'))?+lvRating(u,'hold'):12,circs:[]},ids=new Set(),
      both=(goal,f,dir)=>{const s=trace(u.id,goal,dir); if(!s) return false; addFlow(s,f,dir<0); s.ids.forEach(x=>ids.add(x)); const r=trace(u.id,goal,-dir,new Set(s.pipes)); if(r){addFlow(r,{...f,ret:true},dir>0); r.ids.forEach(x=>ids.add(x));} return true;};
    if(B.ice>=0&&!both(iceU[B.ice].id,{k:'nc',n,side:'y'},-1)) B.ice=-1;
    if(B.ice>=0) circs.forEach((c,j)=>{ if(c.kind==='ufh'&&!(c.nc>=0)&&both(c.id,{k:'nc',n,j},1)){c.nc=n;B.circs.push(j);} });      // floors only: a radiator is too small to cool with 18 °C water
    B.ok=B.ice>=0&&B.circs.length>0; B.pumpIds=pmU.filter(m=>ids.has(m.id)).map(m=>m.id);
    if(B.ok) ices[B.ice].hps.forEach(k=>{ const H=hps[k],id=iceU[B.ice].id,on=new Set([1,-1].flatMap(d=>(trace(H.id,id,d)||{ids:[]}).ids)),mine=new Set([1,-1].flatMap(d=>(trace(u.id,id,d)||{ids:[]}).ids)); H.pumpIds=H.pumpIds.filter(x=>!mine.has(x)||on.has(x)); });      // a pump on the box's own brine branch does not run for the heat pump
    if(B.ok) ices[B.ice].hold=Math.min(B.hold,ices[B.ice].hold??99); return B; });
  tanks.forEach((T,i)=>{T.heating=ems.some(e=>e.tank===i)&&!taps.some(t=>t.tank===i);});      // a store that only feeds radiators: its gauge counts heat above what the radiators can use
  let why='';
  if(!hps.length) why='add an air-to-water heat pump or a boiler (or wire up solar PV, a battery or a grid connection)'; else if(!tanks.length&&!circs.length) why='add a hot-water cylinder or a heating circuit';
  else if(!hps.some(h=>h.tank>=0||h.circs.length)) why='pipe a heat pump or boiler to a cylinder, directly or through a circulator pump';
  /* Electricity. Wires (pipes of fluid 'p') join PV arrays, batteries, grid connections, building loads and the power inlets of heat pumps and
     circulator pumps. Every wired group is one network; a network that has a source (PV, battery or grid) gets its own day in livePv(). */
  const num2=(u,k)=>{const v=+lvRating(u,k);return Math.max(0,Number.isFinite(v)?v:LV_DEF[k]);};
  const sumR=(us,k)=>us.reduce((a,u)=>a+num2(u,k),0);
  const eadj={}; S.pipes.forEach(p=>{if(!lvElec(p)||!adj[p.a.u]||!adj[p.b.u]||!role(unit(p.a.u))||!role(unit(p.b.u)))return;(eadj[p.a.u]=eadj[p.a.u]||[]).push(p.b.u);(eadj[p.b.u]=eadj[p.b.u]||[]).push(p.a.u);});
  const nets=[],eseen=new Set(),src=u=>['gen','batt','grid','acgen'].includes(role(u))||(role(u)==='src'&&simOf(defOf(u)).k==='chp');
  S.units.forEach(u0=>{
    if(eseen.has(u0.id)||(!eadj[u0.id]&&!src(u0))) return;
    const comp=[u0.id]; eseen.add(u0.id);
    for(let i=0;i<comp.length;i++) (eadj[comp[i]]||[]).forEach(to=>{if(!eseen.has(to)){eseen.add(to);comp.push(to);}});
    const us=comp.map(unit),of=r=>us.filter(u=>role(u)===r); if(!us.some(src)) return;
    const wires=S.pipes.filter(p=>lvElec(p)&&comp.includes(p.a.u)&&comp.includes(p.b.u));
    const touches=(id,f)=>wires.some(w=>w.f===f&&(w.a.u===id||w.b.u===id));
    /* converters: only one wired on both its DC and its AC side is active. The DC side (PV, battery, converters' DC nozzles) splits into islands. */
    const conv=us.filter(u=>['inv','rect'].includes(role(u))&&touches(u.id,'d')&&touches(u.id,'p'));
    const dcU=us.filter(u=>['gen','batt','dcbus','elz'].includes(role(u))||conv.includes(u)),par={}; dcU.forEach(u=>par[u.id]=u.id);
    const find=i=>par[i]===i?i:(par[i]=find(par[i]));
    wires.filter(w=>w.f==='d').forEach(w=>{if(w.a.u in par&&w.b.u in par) par[find(w.a.u)]=find(w.b.u);});
    const grp={}; dcU.forEach(u=>(grp[find(u.id)]=grp[find(u.id)]||[]).push(u));
    const ceff=u=>Math.max(.5,Math.min(1,num2(u,'ceff')/100));
    const wavg=(cs,f)=>{const pw=sumR(cs,'cpw');return pw>0?cs.reduce((a,u)=>a+num2(u,'cpw')*f(u),0)/pw:1;};
    const isl=Object.values(grp).map(g=>{
      const ez=g.filter(u=>role(u)==='elz'),pv=g.filter(u=>role(u)==='gen'),bt=g.filter(u=>role(u)==='batt'),iv=g.filter(u=>role(u)==='inv'&&conv.includes(u)),rc=g.filter(u=>role(u)==='rect'&&conv.includes(u));
      const lo=u=>Math.min(100,num2(u,'bmin')),hi=u=>Math.max(lo(u),Math.min(100,num2(u,'bmax'))),ini=u=>Math.max(lo(u),Math.min(hi(u),num2(u,'bini')));
      const kw=(f)=>bt.reduce((a,u)=>a+num2(u,'bkwh')*f(u)/100,0);
      return {kwp:sumR(pv,'kwp'),cap:sumR(bt,'bkwh'),pc:sumR(bt,'bkwc'),pd:sumR(bt,'bkwd'),minK:kw(lo),maxK:kw(hi),iniK:kw(ini),
        bt:bt.map(u=>({id:u.id,cap:num2(u,'bkwh'),pc:num2(u,'bkwc'),pd:num2(u,'bkwd'),minK:num2(u,'bkwh')*lo(u)/100,maxK:num2(u,'bkwh')*hi(u)/100,iniK:num2(u,'bkwh')*ini(u)/100,gc:u.s&&u.s.gchg?num2(u,'gprice'):-1})),      // each battery keeps its own limits, charge and grid-charging choice
        elz:sumR(ez,'cap'),elzEff:ez.length?Math.min(1,num2(ez[0],'eff')/100):0,rI:sumR(iv,'cpw'),eI:wavg(iv,ceff),rR:sumR(rc,'cpw'),eR:wavg(rc,ceff),ids:g.map(u=>u.id),
        gc:bt.some(u=>u.s&&u.s.gchg)?Math.max(...bt.filter(u=>u.s&&u.s.gchg).map(u=>num2(u,'gprice'))):-1};});     // gc: charge from the grid while the price is at or below this (-1 = never)
    const where={}; isl.forEach((I,k)=>I.ids.forEach(id=>where[id]=k));
    /* nodes: every part on this network, with what it contributes (w = its share of its island's total); wires: the pipes of fluid 'p' (AC) and 'd' (DC) between them */
    const nodes=us.map(u=>{const r=role(u),n={id:u.id,r};
      if(r==='gen'){n.w=num2(u,'kwp');n.k=where[u.id];} else if(r==='batt'){n.w=num2(u,'bkwh');n.k=where[u.id];n.min=num2(u,'bmin');n.max=num2(u,'bmax');n.gauge=!!(u.s&&u.s.gauge);}
      else if(r==='inv'||r==='rect'){n.w=num2(u,'cpw');n.act=conv.includes(u);n.k=where[u.id];}
      else if(r==='dcbus')n.k=where[u.id];
      else if(r==='acbus'){}
      else if(r==='grid'){n.gi=num2(u,'gimp');n.ge=num2(u,'gexp');} else if(r==='load'){n.w=num2(u,'use');n.ev=simOf(defOf(u)).prof==='ev';}
      else if(r==='acgen'){const sm=simOf(defOf(u));n.w=num2(u,'cap');n.kind=sm.k;n.eff=Math.max(.05,num2(u,'eff')/100);n.h2=/fuel-cell/i.test(defOf(u).name);n.gas=n.kind==='disp'&&!n.h2?gasOf(u.id):-1;}      // wind, or a generator that runs on demand
      else if(r==='elz'){n.w=num2(u,'cap');n.k=where[u.id];}
      else if(r==='src'&&simOf(defOf(u)).k==='chp'){n.r='acgen';n.kind='chp';n.k=hpU.indexOf(u);}      // a CHP's electricity follows its heat day
      else if(['chill','ahuc','odu','rej','fan','aheat','doas','term','vav','mua','kfan','exhr','life','ctl'].includes(r)||(r==='coil'&&['crah','rtu'].includes(simOf(defOf(u)).k))||(r==='cload'&&simOf(defOf(u)).k==='it'))n.r='plant';      // chillers, split units, dry coolers, fans, duct heaters, server racks: their power comes from the cooling and air day
      else if(r==='src')n.k=hpU.indexOf(u); else if(r==='mover')n.k=pmU.indexOf(u); else return null; return n;}).filter(Boolean);
    const gr=of('grid'),hs=of('load')[0],pol=hs?String(lvRating(hs,'sell')):'bat';      // the house decides what happens to surplus power
    const g0=gr[0],price=g0?{b:num2(g0,'pbuy'),s:num2(g0,'psell'),c:num2(g0,'pcheap'),f:num2(g0,'chfrom'),t:num2(g0,'chto')}:{b:0,s:0,c:0,f:0,t:0};      // buy price, sell price, and a cheaper buy price between two hours
    const ep=g0?price:null; nodes.forEach(n=>{ if(n.r==='src') hps[n.k].ep=ep; });      // the price a heat pump's electricity costs: its network's grid connection
    nets.push({price,kwp:sumR(of('gen'),'kwp'),batKwh:sumR(of('batt'),'bkwh'),grid:gr.length>0,impKw:sumR(gr,'gimp'),expKw:sumR(gr,'gexp'),use:sumR(of('load'),'use'),
      sell:['bat','sell','never'].includes(pol)?pol:'bat',house:hs?hs.id:null,isl,nodes,wires:wires.map(p=>({id:p.id,a:p.a.u,b:p.b.u,f:p.f})),
      nPv:of('gen').length,nBat:of('batt').length,nLoad:of('load').length});
  });
  hps.forEach(h=>{ if(!h.ep) h.ep={b:LV_DEF.pbuy,c:LV_DEF.pbuy,f:0,t:0}; });      // a heat pump on no priced network pays the default price
  const cool=typeof lvCoolModel==='function'?lvCoolModel(role,adj,cold,twoWay,hotSt):null;      // chillers, cooling loads and air handling (live-cool.js)
  const power=!hps.length&&(nets.length>0||!!(cool&&cool.any)); if(power) why='';      // no heat source but a powered network or a cooling or air system: those days run alone
  if(cool&&twoWay.size){ const cp=new Set([...cool.wells,...cool.loops].flatMap(L=>L.pumps)); ems.filter(e=>twoWay.has(e.id)).forEach(e=>{e.co=true; e.pumpIds=e.pumpIds.filter(id=>!cp.has(id));}); }      // a changeover terminal: the pumps of its cold side rest while it heats
  const sig=JSON.stringify([[...twoWay],gsrc,power,nets,gas.map(g=>[g.id,g.price,g.co2]),hps.map(h=>[h.id,h.boiler,h.eff,h.gas,h.ep,h.cap,h.cop,h.sb,h.tank,h.pipes,h.ret&&h.ret.pipes,h.pumpIds,h.alts.map(a=>[a.tank,a.pipes])]),tanks.map(t=>[t.id,t.ctl,t.swt,t.kwh,t.loss,t.chg,t.dis,t.gauge,t.hys,t.sensor]),taps.map(t=>[t.id,t.kind,t.tank,t.pipes]),hps.map(h=>[h.kind,h.Tsrc,h.solSrc,h.flat,h.el,h.L,h.ice]),ices.map(x=>[x.id,x.vol,x.s0,x.hps,x.cols,x.link]),ncs.map(b=>[b.id,b.ice,b.cap,b.room,b.hold,b.circs,b.pumpIds]),tanks.map(t=>[t.sp,t.pool]),ems.map(e=>[e.id,e.cap,e.kind,e.tank,e.pipes,e.pumpIds]),circs.map(c=>[c.id,c.ua,c.room,c.fmax,c.fmin,c.srcs.map(s=>[s.k,s.pipes]),c.pumpIds]),cool&&cool.sig,pmU.map(u=>[u.id,lvRating(u,'pw'),lvRating(u,'sbp'),lvRating(u,'head'),lvRating(u,'eff')])]);
  /* each circulator pump: its electric power, and which heat pumps' circuits it belongs to (it runs while any of them runs) */
  const pumpInfo=pmU.map(u=>{const ks=hps.map((h,k)=>h.pumpIds.includes(u.id)?k:-1).filter(k=>k>=0),es=ems.map((e,j)=>e.pumpIds.includes(u.id)?j:-1).filter(j=>j>=0),cs=circs.map((c,j)=>c.pumpIds.includes(u.id)?j:-1).filter(j=>j>=0),ab=ices.flatMap((x,n)=>x.cols.map((c,j)=>c.pumpIds.includes(u.id)?[n,j]:null)).filter(Boolean),head=Math.max(0,+lvRating(u,'head')||0);
    /* a pump head turns the pump's power into hydraulic power: flow from its sources' rated output (each source once, whatever it serves) at a 5 K difference, divided by the pump efficiency */
    const pw=head>0?9.81*head*([...new Set([...ks,...cs.flatMap(j=>circs[j].srcs.map(s=>s.k))])].reduce((a,k)=>a+hps[k].cap,0)+es.reduce((a,j)=>a+ems[j].cap,0)+ab.reduce((a,[n,j])=>a+ices[n].cols[j].cap,0))/(4186*5)/Math.min(1,Math.max(.1,(+lvRating(u,'eff')||60)/100)):Math.max(0,+lvRating(u,'pw')||0);
    return {id:u.id,pw,sb:Math.max(0,+lvRating(u,'sbp')||0)/1000,ks,es,cs,ab,nc:ncs.map((b,n)=>b.ok&&b.pumpIds.includes(u.id)?n:-1).filter(n=>n>=0)};});
  return {warns,flows,hps,gsrc,ices,ncs,gas,tanks,pumps:pmU,pumpInfo,taps,ems,circs,cool,nets,power,hbus:S.units.some(u=>role(u)==='hbus'),ext:hps.some(h=>h.alts.length>0)||S.units.some(u=>defOf(u).nosim&&!!SIM[defOf(u).name]&&SIM[defOf(u).name].r!=='hcirc'),      // a family part the Python engine does not run (heating circuits it does)
    ok:!why,why,sig};
}

/* ---------------- physics ---------------- */
const LV_COP_HOT=0.006;   // extra COP loss per K of water above 35 °C, on top of the Carnot curve: fitted to 21 air-source and 23 brine units measured at 35, 45 and 55 °C by the WPZ test centre (EN 14511)
const LV_COP_REF=0.42*(35+5+273.15)/((35+5)-(7-6));   // the model's COP at 7 °C outdoor air and 35 °C water: what a rated COP is set against
/* Buried ice tank. Its heat is counted in kWh from water at 0 °C: above zero it is warm water, below zero part of it is ice, and the water stays at 0 °C while it freezes. */
const LV_ICE_CW=1.163,LV_ICE_LAT=92.6;      // kWh per m³: to warm water by 1 K; to melt the ice
const LV_ICE_MAX=.95,LV_ICE_BACK=.93;      // the heat pump stops at this share of ice and may start again below the second one
const LV_ICE_SOIL=8,LV_ICE_UA=.03;         // the soil around the tank, °C, and the heat it gives per K, kW
const LV_ICE_TMAX=25;                      // the absorber stops when the water is this warm, °C
const LV_ICE_PIPE=25.2,LV_ICE_DI=.0262,LV_ICE_DO=.032;      // the heat pump's brine pipe in the tank: m per m³ of tank (a 10 m³ tank on the market holds 136 L of brine in it), PE 32 x 2.9 mm
const LV_ICE_R0=1/(200*Math.PI*LV_ICE_DI)+Math.log(LV_ICE_DO/LV_ICE_DI)/(2*Math.PI*.4);      // m·K/W from brine to the outside of the pipe: brine film 200 W/m²K, PE 0.4 W/mK
const LV_ICE_BMIN=-10;                     // the coldest brine a heat pump takes, °C: below it the heat pump turns down
/* Cooling the house from the tank (natural cooling box): the compressor stays off, the brine takes the heat of the underfloor loops to the tank */
const LV_NC_T=18,LV_NC_DT=2;               // floor water, °C: colder water could make the floor wet; it comes back this much warmer
const LV_NC_TMAX=8,LV_NC_TBACK=7.5;        // the tank cools until its water is this warm, and again below the second one
const LV_NC_ON=15;                         // running mean outdoor temperature from which the floors cool instead of heat, °C
const LV_NC_SUN=8;                         // heat that full sun brings through the windows, as K of outdoor temperature
const LV_NC_UFH=.8;                        // a floor takes up less heat than it gives off at the same temperature difference
const LV_NC_REG=[.85,.90];                 // while the ice is kept for summer the absorber only runs between these shares of ice, so that the heat pump does not stop
/* How far the brine that reaches the heat pump is below the tank's water, K per kW taken out. The ice sits as a sleeve round the pipe (2.2 W/mK) and gets thicker with the share of ice f.
   cap = rated output of the heat pumps on the tank: their brine flow takes 3 K at rated output. */
function lvIceRb(f,vol,cap){ const ro=LV_ICE_DO/2,R=LV_ICE_R0+Math.log(Math.sqrt(ro*ro+f*1.09/LV_ICE_PIPE/Math.PI)/ro)/(2*Math.PI*2.2),UA=vol*LV_ICE_PIPE/R/1000,C=Math.max(.1,cap*.8/3); return 1/(C*(Math.exp(UA/C)-1)); }
const lvIceT=(E,vol)=>E>0?E/(vol*LV_ICE_CW):0,lvIceF=(E,vol)=>E<0?Math.min(1,-E/(vol*LV_ICE_LAT)):0;
/* a tank's heat at 00:00, per m³: the state carried over from the day before (LIVE.iceAt, several days), else its "ice at start"; with no ice the water is as warm as the soil */
function lvIceStart(I){const c=LIVE.iceAt&&LIVE.iceAt[I.id]; return I.vol*(c&&c.s0===I.s0?c.e:I.s0>0?-LV_ICE_LAT*I.s0/100:LV_ICE_SOIL*LV_ICE_CW);}
/* running mean of the outdoor temperature, °C: 80 % of yesterday's value and 20 % of today's mean; it tells the season without a calendar */
function lvIceRm(I,C){const c=LIVE.iceAt&&LIVE.iceAt[I.id],T=C.m+(LIVE.dayOff||0); return c&&Number.isFinite(c.rm)?.8*c.rm+.2*T:T;}
const LV_CO_ON=15;      // a changeover terminal cools on days with this mean outdoor temperature or more, °C, and heats on the others
const lvSrcKw=(G,r)=>G.hps.reduce((a,k)=>a+Math.max(0,r.hp[k].q-r.hp[k].p),0);      // heat that the heat pumps take from their well or ground loop, kW
const lvCoolDay=tout=>tout.reduce((a,b)=>a+b,0)/tout.length>=LV_CO_ON;
function lvOutdoor(h,C){return (LIVE.dayOff||0)+C.m+C.a*Math.cos(2*Math.PI*(h-15)/24)+0.8*Math.sin(h*1.3+1);}
/* heat-pump output (kW) and COP at outdoor temperature Tout and tank-water temperature Tw */
function lvHpPerf(Tout,Tw,capRated,copRated){
  const Tc=Tw+5,Te=Tout-6;
  const cap=capRated*Math.min(1.25,Math.max(0.5,1+0.028*(Tout-7)))*Math.min(1.1,Math.max(0.7,1-0.008*(Tw-40)));
  const cop=Math.min(5,Math.max(1.3,0.42*(Tc+273.15)/Math.max(8,Tc-Te)*(1-LV_COP_HOT*Math.max(0,Tw-35))));
  return {cap,cop:cop*(copRated>0?copRated/LV_COP_REF:1)};   // a rated COP scales the whole curve; blank keeps the model's own
}
/* boiler efficiency (share of the fuel's heat that reaches the water) at return-water temperature Tr: the rated value holds up to 30 °C,
   then it falls 0.3 points per K as less of the flue gas condenses */
function lvBoilerEff(Tr,rated){return Math.max(.75,rated-0.003*Math.max(0,Tr-30));}
/* Which sources of a cylinder may run this minute (same order as `ks`, the model indexes of the sources that feed it).
   backup: all (the lead source starts first, the others start at deeper dips).
   temp: heat pumps at or above the changeover outdoor temperature, boilers below it.
   cost: only the sources with the lowest cost per kWh of heat (heat pump: electricity price / COP, boiler: gas price / efficiency).
   Only a cylinder fed by both a heat pump and a boiler is switched; any other cylinder runs all its sources. */
const lvCheap=(p,h)=>p.f<p.t?(h>=p.f&&h<p.t):p.f>p.t?(h>=p.f||h<p.t):false;
function lvEligible(M,ti,ks0,Tout,Tw,h){
  const sol=k=>M.hps[k].kind==='sol',ks=ks0.filter(k=>!sol(k)),r=lvEligible0(M,ti,ks,Tout,Tw,h); return ks0.map(k=>sol(k)||r[ks.indexOf(k)]);
}
function lvEligible0(M,ti,ks,Tout,Tw,h){
  const T=M.tanks[ti]; if(T.ctl==='backup'||!ks.some(k=>M.hps[k].boiler)||!ks.some(k=>!M.hps[k].boiler)) return ks.map(()=>true);
  if(T.ctl==='temp') return ks.map(k=>M.hps[k].boiler?Tout<T.swt:Tout>=T.swt);
  const c=ks.map(k=>{const H=M.hps[k]; if(H.boiler) return (H.gas>=0?M.gas[H.gas].price:LV_DEF.gasp)/lvBoilerEff(Tw,H.eff);
    return (lvCheap(H.ep,h)?H.ep.c:H.ep.b)/lvHpPerf(Tout,Tw,H.cap).cop;});
  const lo=Math.min(...c); return c.map(x=>x<=lo*(1+1e-9));
}
function liveSim(M){
  const P=LIVE.params,C=LV_CLIMATES[P.climate],N=LIVE.N,Tm=C.tm,cp=4.186/3600,Tamb=18,nT=M.tanks.length,nH=M.hps.length,nP=M.taps.length,ems=M.ems||[],nE=ems.length,cs=M.circs||[],nC=cs.length,[rise,set,peak]=LV_SUN[P.climate];
  const totVol=M.tanks.reduce((a,t)=>a+t.vol,0)||1;
  const tk=M.tanks.map((t,i)=>({m:t.vol/N,UA:t.UA,ci:Math.min(N-1,Math.max(0,Math.floor(N*t.sensor/100))),hys:t.hys,T:new Float64Array(N).fill(t.sp?Math.min(48,t.sp-2):48),Tw:48,sp:t.sp||P.sp,pool:t.pool,hps:M.hps.map((h,k)=>(h.tanksAll||[h.tank]).includes(i)?k:-1).filter(k=>k>=0)}));
  tk.forEach(t=>{t.Tmax=t.hps.some(k=>M.hps[k].kind==='sol')?85:62;});      // a solar store may run hotter than the set-point
  const ices=M.ices||[],ncs=(M.ncs||[]).filter(b=>b.ok),rm=ices.map(I=>lvIceRm(I,C)),cools=c=>c.nc>=0&&rm[M.ncs[c.nc].ice]>=LV_NC_ON; let ic=[],Ecl=0,Ecd=0,Ecp=0;      // ic: each ice tank's heat E, whether it is frozen up (blk), and its sums for the day
  const srcT=(H,Tout,sun)=>H.ice>=0?ic[H.ice].Tb:H.Tsrc!=null?H.Tsrc:H.solSrc?Tout+25*sun:Tout,frozen=k=>M.hps[k].ice>=0&&ic[M.hps[k].ice].blk&&!ic[M.hps[k].ice].dir;      // the temperature a heat pump draws its heat from
  const iceCap=ices.map(I=>I.hps.reduce((a,k)=>a+M.hps[k].cap,0));
  const iceMax=(H,cop)=>{ if(!(H.ice>=0)) return Infinity; const x=ic[H.ice],I=ices[H.ice]; if(x.dir) return x.dmax/I.hps.length/(1-1/cop); return (lvIceT(x.E,I.vol)-LV_ICE_BMIN)/x.rb/I.hps.length/(1-1/cop); };      // the output at which its brine reaches the coldest allowed
  const hs=M.hps.map(()=>({on:false,onFor:0,offFor:99,runAcc:0,defLeft:0,tgt:-1}));      // tgt: the cylinder a running source is charging
  /* an air-source heat pump that also serves heating circuits: it frosts there as well, and the heat missed during a defrost is made up afterwards (owe, kW x minutes per circuit) */
  const hcAir=M.hps.map((H,k)=>!H.boiler&&H.kind!=='elec'&&H.kind!=='sol'&&H.Tsrc==null&&!H.solSrc&&!(H.ice>=0)&&cs.some(c=>c.srcs.some(s=>s.k===k))),owe=new Array(nC).fill(0);
  const ord=M.tanks.map((_,i)=>i).sort((a,b)=>M.taps.some(p=>p.tank===b)-M.taps.some(p=>p.tank===a));      // a source charges the hot-water cylinders first, then the heating stores
  const feeds=ti=>tk[ti].hps.filter(k=>hs[k].tgt===ti),pumpServes=(k,id)=>{const pt=M.hps[k].pumpT&&M.hps[k].pumpT[id]; return !pt||pt.includes(hs[k].tgt);};
  const ev=[]; M.taps.forEach((p,k)=>{const oi=Math.max(0,LV_OUTLETS.findIndex(o=>o.kind===p.kind));
    LV_DRAWS.forEach(e=>{if(e[2]===oi)ev.push({s:(e[0]+p.rank*11)%1440,d:Math.max(1,Math.round(e[1]*P.dem)),k});});});
  LIVE.extra.forEach(e=>{const k=M.taps.findIndex(t=>t.id===e.tap);if(k>=0)ev.push({s:e.s,d:e.d,k});});
  const coolDay=lvCoolDay(Array.from({length:1440},(_,m)=>lvOutdoor(m/60,C)));
  const comDay=ems.some(e=>e.ext)&&typeof lvComDay==='function'?lvComDay(M,Array.from({length:1440},(_,m)=>lvOutdoor(m/60,C))):null,comHW=comDay&&comDay.HW;      // hot water the commercial coils ask for, per minute
  const tr=[]; let Esp=0,Esd=0,Qs=0,Egen=0,limChg=0,limDis=0,Eel=0,EelPump=0,EelSb=0,Fuel=0,Qb=0,Gk=0,Gc=0,Gco=0,Qc=0,Vt=0,Ed=0,Eloss=0,runMin=0,minDel=99,lukeMin=0,Esh=0,Eshd=0,hsStarts=new Array(nH).fill(0);
  for(let pass=0;pass<2;pass++){
    Esp=0;Esd=0;Qs=0;Egen=0;limChg=0;limDis=0;Eel=0;EelPump=0;EelSb=0;Fuel=0;Qb=0;Gk=0;Gc=0;Gco=0;Qc=0;Vt=0;Ed=0;Eloss=0;runMin=0;minDel=99;lukeMin=0;Esh=0;Eshd=0;hsStarts=new Array(nH).fill(0);
    ic=ices.map(I=>{const E=lvIceStart(I); return {E,E0:E,Tb:lvIceT(E,I.vol),rb:lvIceRb(lvIceF(E,I.vol),I.vol,iceCap[ices.indexOf(I)]),Tbmin:99,blk:lvIceF(E,I.vol)>=LV_ICE_MAX-1e-9||!!(LIVE.iceAt&&LIVE.iceAt[I.id]&&LIVE.iceAt[I.id].s0===I.s0&&LIVE.iceAt[I.id].blk),abs:0,soil:0,ext:0,off:0,cool:0,reg:false,dir:false,par:false,mk:false,dmax:0,dq:0,cw:lvIceT(E,I.vol)<LV_NC_TBACK||!!(LIVE.iceAt&&LIVE.iceAt[I.id]&&LIVE.iceAt[I.id].cw)};}); Ecl=Ecd=Ecp=0;      // both passes start with the same ice, so the warm-up does not use any up
    for(let i=0;i<1440;i++){
      const h=i/60,Tout=lvOutdoor(h,C),sun=h<=rise||h>=set?0:peak*Math.pow(Math.sin(Math.PI*(h-rise)/(set-rise)),LV_SUN_SHAPE);
      const fl=new Array(nP).fill(0),td=new Array(nP).fill(0),tgt=new Array(nP).fill(0),qhT=new Array(nT).fill(0),top0=tk.map(t=>t.T[N-1]);
      /* draw-offs: first what every open tap asks for, then the cylinders' discharge limits are applied (a tap gets less flow if its cylinder cannot give the power) */
      const act=[]; ev.forEach(e=>{ if(((i-e.s)%1440+1440)%1440<e.d){ const p=M.taps[e.k]; if(p.tank<0) return; const sp=lvOut(p.kind),t=p.tank;
        const frac=Math.min(1,Math.max(0,(sp.T-Tm)/(Math.max(top0[t],Tm+1)-Tm))); act.push({k:e.k,t,sp,frac,Td:frac>=1?top0[t]:sp.T}); } });
      const askKW=new Array(nT).fill(0); act.forEach(a=>{askKW[a.t]+=a.sp.flow*a.frac*4.186/60*Math.max(0,top0[a.t]-Tm);});
      const dlim=M.tanks.map((T,t)=>T.dis>0&&askKW[t]>T.dis?T.dis/askKW[t]:1);
      act.forEach(a=>{ const q=a.sp.flow*dlim[a.t],sp=a.sp;
        qhT[a.t]+=q*a.frac; td[a.k]=fl[a.k]>0?(td[a.k]*fl[a.k]+a.Td*q)/(fl[a.k]+q):a.Td; fl[a.k]+=q; tgt[a.k]=sp.T;
        if(pass){Vt+=q;Ed+=q*cp*(a.Td-Tm);minDel=Math.min(minDel,a.Td);if(a.Td<sp.T-3)lukeMin++;if(dlim[a.t]<1)limDis++;} });
      // control (once per minute): the lead heat pump of a cylinder starts first, lag pumps start at deeper dips and stop earlier
      const qth=new Array(nH).fill(0),pel=new Array(nH).fill(0),cop=new Array(nH).fill(0),def=new Array(nH).fill(false),eff=new Array(nH).fill(0),fuel=new Array(nH).fill(0);
      const claimed=new Array(nH).fill(false);
      ord.forEach(ti=>{ const t=tk[ti],ctrl=t.T[t.ci]; t.Tw=(t.T[0]+t.T[1]+t.T[2]+t.T[3])/4;
        const okU=lvEligible(M,ti,t.hps,Tout,t.Tw,h).map((ok,j)=>ok&&!frozen(t.hps[j])); let stg=0;      // a source that may not run is switched off (after its minimum run time) and does not start
        t.hps.forEach((k,j)=>{ const s=hs[k],H=M.hps[k],ok=okU[j];
          /* a solar collector gives what the sun brings, less its heat loss at the store's bottom temperature; it runs whenever that is worth pumping */
          if(H.kind==='sol'){ s.tgt=ti; const q=H.cap*sun/0.9-H.cap*H.L*Math.max(0,t.Tw-Tout)/100; s.on=q>0.03*H.cap&&t.T[0]<t.Tmax-5; if(s.on){qth[k]=q; if(pass)runMin++;} return; }
          const stage=stg; if(ok) stg++;
          if(claimed[k]) return;
          if(s.on&&s.tgt!==ti){ if(ok&&ctrl<t.sp-t.hys-4*stage) s.tgt=ti; else return; }      // running for another cylinder: switch only when this one, served first, calls for heat
          if(s.on){s.onFor++; if(s.onFor>=8&&(!ok||ctrl>=t.sp-3*stage||t.T[0]>=t.sp+3||t.T[0]>=t.sp+4)){s.on=false;s.offFor=0;if(!hcAir[k]){s.defLeft=0;s.runAcc=0;}}}
          else{s.offFor++; if(ok&&s.offFor>=3&&ctrl<t.sp-t.hys-4*stage){s.on=true;s.onFor=0;if(pass)hsStarts[k]++;}}
          if(s.on){s.tgt=ti;claimed[k]=true;}
          if(s.on&&H.boiler){ eff[k]=H.flat?H.eff:lvBoilerEff(t.Tw,H.eff); qth[k]=H.cap; pel[k]=0; if(pass)runMin++; }
          else if(s.on&&H.kind==='elec'){ qth[k]=H.cap; pel[k]=H.cap; cop[k]=1; if(pass)runMin++; }
          else if(s.on){ const air=H.Tsrc==null&&!H.solSrc&&!(H.ice>=0),Ts=srcT(H,Tout,sun);      // water and ground sources hold their own temperature; a solar source is warmed by the sun
            const perf=lvHpPerf(Ts,t.Tw,H.cap,H.cop); let Q=Math.min(perf.cap,iceMax(H,perf.cop)),Pe=Q/perf.cop; cop[k]=perf.cop;
            if(air&&Tout<5){s.runAcc++; if(s.runAcc>=45){s.defLeft=4;s.runAcc=0;}}
            if(s.defLeft>0){s.defLeft--;def[k]=true;Q=0;Pe=0.22*M.hps[k].cap;}
            qth[k]=Q; pel[k]=Pe; if(pass)runMin++; } });
      });
      // charge limit: a cylinder can only take so much power, so the heat pumps feeding it are throttled (output and electricity scale together)
      const chgLim=new Array(nH).fill(false);
      tk.forEach((t,ti)=>{ const T=M.tanks[ti]; if(!(T.chg>0)) return; const fd=feeds(ti),Qt=fd.reduce((a,k)=>a+qth[k],0);
        if(Qt>T.chg){ const f=T.chg/Qt; fd.forEach(k=>{qth[k]*=f;pel[k]*=f;chgLim[k]=true;}); if(pass)limChg++; } });
      /* a well or ground loop gives so much heat and no more. The heat pumps on it take their output less their electricity from it; when they ask for too much, those that charge cylinders are throttled by the same share */
      const srcLim=new Array(nH).fill(false);
      M.gsrc.forEach(G=>{ const x=G.hps.reduce((a,k)=>a+Math.max(0,qth[k]-pel[k]),0); if(x>G.cap+1e-9) G.hps.forEach(k=>{ if(qth[k]>0){qth[k]*=G.cap/x;pel[k]*=G.cap/x;srcLim[k]=true;} }); });
      /* space heating: a circuit asks for what the building loses (heat-loss coefficient x room set-point less free heat, minus outdoor) and runs at the flow temperature of its heat curve
         (a straight line from fmax at the design outdoor temperature to fmin at LV_HC_OFF). A source that is charging its cylinder serves hot water first; the others give what they can at that flow temperature.
         Circuits on one source share what it can give in proportion to what they ask for. */
      const qhc=new Array(nH).fill(0),peh=new Array(nH).fill(0),fuh=new Array(nH).fill(0),coh=new Array(nH).fill(0),cq=new Array(nC).fill(0),cd=new Array(nC).fill(0),cT=new Array(nC).fill(0);
      const hcDem=c=>cools(c)?0:c.ua*Math.max(0,c.room-LV_HC_GAIN-Tout),later=(k,j)=>cs.reduce((a,c,n)=>n>j&&c.srcs.some(s=>s.k===k)?a+hcDem(c):a,0);
      const srcLeft=k=>{ const G=M.gsrc.find(G=>G.hps.includes(k)); return G?Math.max(0,G.cap-G.hps.reduce((a,n)=>a+Math.max(0,qth[n]-pel[n]+qhc[n]-peh[n]),0)):Infinity; };      // heat that the source of heat pump k still has, kW
      /* defrost, as for a cylinder: 4 minutes after 45 minutes at full output below 5 °C; at part load frost builds up more slowly. An electric backup waits, a boiler or another heat pump steps in */
      const hcd=M.hps.map((H,k)=>{ const s=hs[k]; if(!hcAir[k]||s.on||!(s.defLeft>0)) return false; s.defLeft--; def[k]=true; peh[k]+=.22*H.cap; return true; }),avk=new Array(nH).fill(0);
      cs.forEach((c,j)=>{ const base=hcDem(c),late=c.srcs.some(s=>hcd[s.k]),dem=base+(late||!(base>0)?0:owe[j]/10),Tf=c.fmin+(c.fmax-c.fmin)*Math.min(1,Math.max(0,(LV_HC_OFF-Tout)/(LV_HC_OFF-LV_HC_DES))); let rem=dem; cd[j]=base; cT[j]=Tf;
        c.srcs.forEach(s=>{ const k=s.k,H=M.hps[k]; if(rem<=1e-9||(H.tank>=0&&hs[k].on)||hcd[k]||frozen(k)) return;
          if(H.kind==='elec'&&late) return;
          if(H.kind==='elec'&&c.srcs.some(z=>M.hps[z.k].ice>=0&&hs[z.k].on&&!frozen(z.k))) return;      // the backup waits while the ice-source heat pump is only busy with hot water
          let av,cp0=0,ef=0,full=0;
          if(H.boiler){av=H.cap;ef=H.flat?H.eff:lvBoilerEff(Tf-10,H.eff);} else if(H.kind==='elec'){av=H.cap;cp0=1;}
          else{const pf=lvHpPerf(srcT(H,Tout,sun),Tf,H.cap,H.cop); av=full=Math.min(pf.cap,iceMax(H,pf.cop)); cp0=pf.cop; if(cp0>1) av=Math.min(av,qhc[k]+srcLeft(k)/(1-1/cp0));}
          avk[k]=av; const part=rem/(rem+later(k,j)),q=Math.min(Math.max(0,av-qhc[k])*part,rem); if(full>av&&Math.min(Math.max(0,full-qhc[k])*part,rem)>q+1e-6) srcLim[k]=true; rem-=q; qhc[k]+=q; if(H.boiler) fuh[k]+=q/ef; else{peh[k]+=q/cp0; coh[k]=cp0;} });
        cq[j]=dem-rem; owe[j]=late?Math.min(30*base,owe[j]+base-cq[j]):Math.max(0,owe[j]-Math.max(0,cq[j]-base)); });
      if(Tout<5) hcAir.forEach((a,k)=>{ const s=hs[k]; if(a&&qhc[k]>0){ s.runAcc+=Math.min(1,qhc[k]/avk[k]); if(s.runAcc>=45){s.defLeft=4;s.runAcc=0;} } });
      M.hps.forEach((h,k)=>{ pel[k]+=peh[k]; if(!(cop[k]>0)) cop[k]=coh[k]; if(h.boiler) fuel[k]=(qth[k]>0?qth[k]/eff[k]:0)+fuh[k]; });      // fuel burnt, after any charge limit
      /* cooling from the ice: the building asks for heat loss x (outdoor + free heat + sun through the windows - cooling set-point). A floor takes up what its size allows at 18 °C water
         (its size comes from the heat curve), the box gives up to its rating, and the brine has to be 3 K colder than the floor water. The compressor stays off. */
      const icool=ices.map(()=>0),ncr=(M.ncs||[]).map(b=>{ const o={q:0,d:0,cq:[],cd:[]}; if(!b.ok) return o; const x=ic[b.ice],T=lvIceT(x.E,ices[b.ice].vol);
        const D=b.circs.map(j=>{const c=cs[j]; return cools(c)?c.ua*Math.max(0,Tout+LV_HC_GAIN+LV_NC_SUN*sun-b.room):0;}); o.cd=D; o.cq=D.map(()=>0); o.d=D.reduce((a,v)=>a+v,0); if(!(o.d>0)||!x.cw) return o;
        const G=b.circs.map((j,n)=>{const c=cs[j],K=LV_NC_UFH*c.ua*(c.room-LV_HC_GAIN-LV_HC_DES)/Math.max(3,c.fmax-4-c.room); return Math.min(D[n],K*Math.max(0,b.room-LV_NC_T-LV_NC_DT/2));}),g=G.reduce((a,v)=>a+v,0);
        const av=Math.max(0,Math.min(b.cap,(LV_NC_T-3-T)/lvIceRb(0,ices[b.ice].vol,iceCap[b.ice])-icool[b.ice])),f=g>0?Math.min(1,av/g):0; o.cq=G.map(v=>v*f); o.q=g*f; icool[b.ice]+=o.q; return o; });
      /* ice tanks: the heat pumps take their heat less their electricity; the absorbers give what sun and air bring at the tank's temperature (air warmer than the tank adds heat, also at night); the soil gives a little */
      const icr=ic.map((x,n)=>{ const I=ices[n],T=lvIceT(x.E,I.vol),tot=I.hps.reduce((a,k)=>a+Math.max(0,qth[k]+qhc[k]-pel[k]),0),dir=x.dir?tot:0,ext=tot-dir,ls=I.link?I.cols.filter(c=>c.link):[],lU=ls.reduce((a,c)=>a+c.cap*c.L/100,0),lS=ls.reduce((a,c)=>a+c.cap*sun/.9,0),lC=ls.reduce((a,c)=>a+c.cap,0),
          spare=dir>0&&x.par?Math.max(0,lS-lU*(T-Tout)-dir):0,soil=LV_ICE_UA*(LV_ICE_SOIL-T);
        const col=I.cols.map(c=>{const q=dir>0&&c.link?spare*c.cap/lC:c.cap*sun/0.9-c.cap*c.L*(T-Tout)/100; return q>0.03*c.cap&&T<LV_ICE_TMAX&&(!(rm[n]>=I.hold)||x.reg)?q:0;}),abs=col.reduce((a,b)=>a+b,0);
        x.E+=(abs+soil+icool[n]-ext)/60; const f=lvIceF(x.E,I.vol); x.reg=x.reg?f>LV_NC_REG[0]:f>=LV_NC_REG[1]; if(I.hold!=null){const t=lvIceT(x.E,I.vol); x.cw=x.cw?t<LV_NC_TMAX:t<LV_NC_TBACK;} x.blk=x.blk?f>LV_ICE_BACK:f>=LV_ICE_MAX; const T1=lvIceT(x.E,I.vol); x.rb=lvIceRb(f,I.vol,iceCap[n]); x.Tb=T1-x.rb*tot;
        /* the changeover valve for the next minute (w = what the heat pump takes, Td = how far the absorber cools down to bring that much):
           - the absorber brings more than w at the tank's temperature, and the tank may be warmed: it feeds the heat pump at that temperature and the rest warms the tank (par)
           - otherwise it feeds the heat pump alone while it is warmer than the brine from the tank would be
           - in the cooling season a tank without ice (mk) feeds the heat pump, which cools it down again */
        if(I.link){ const w=tot>0?tot:.8*iceCap[n],Td=Tout+(lS-w)/lU,warm=(!(rm[n]>=I.hold)||x.reg)&&T1<LV_ICE_TMAX;
          x.mk=I.hold!=null&&rm[n]>=LV_NC_ON&&rm[n]>=I.hold&&(x.mk?f<.05:T1>2); x.par=warm&&lS-lU*(T1-Tout)>=w;
          x.dir=!x.mk&&(x.par||Td>=LV_ICE_BMIN&&(x.blk||Td>T1-x.rb*w+(x.dir?-.5:.5))); x.dmax=lU*(Tout-LV_ICE_BMIN)+lS;
          x.Tb=x.dir?(x.par?T1:Math.min(LV_ICE_TMAX,Td)):Math.max(LV_ICE_BMIN,x.Tb); }      // next minute's brine: colder the more heat is taken and the thicker the ice
        if(pass){x.dq+=dir/60;if(tot>0)x.Tbmin=Math.min(x.Tbmin,x.Tb);x.abs+=abs/60;x.soil+=soil/60;x.ext+=ext/60;x.cool+=icool[n]/60;if(x.blk&&!x.dir)x.off++;}
        return {T:T1,Tb:x.Tb,f,blk:x.blk&&!x.dir,abs,soil,ext,col:dir>0?col.map((q,j)=>q+(I.cols[j].link?dir*I.cols[j].cap/lC:0)):col,...(I.link?{dir}:{}),...(I.hold!=null?{cool:icool[n],hold:rm[n]>=I.hold&&!x.reg}:{})}; });
      const gen=M.hps.map((h,k)=>h.el>0?fuel[k]*h.el:0);      // a CHP makes electricity from the same fuel
      /* space heating: each emitter asks for its rated output scaled by how cold it is outside (full at −3 °C, none at 20 °C), half at night;
         it gets less when the store is not hot enough, and its water goes back to the bottom of the store */
      const emq=new Array(nE).fill(0),emd=new Array(nE).fill(0),qeT=new Array(nT).fill(0),TrS=new Array(nT).fill(0);
      ems.forEach((e,j)=>{ const dem=e.ext?(comHW&&comHW[e.id]?comHW[e.id][i]:0):e.co&&coolDay?0:e.cap*Math.min(1.2,Math.max(0,(20-Tout)/23))*(h>=6&&h<22?1:.5); emd[j]=dem; if(e.tank<0||dem<=0) return;
        const top=tk[e.tank].T[N-1],Td=e.kind==='panel'?35:50,dT=e.kind==='panel'?5:10,a=Math.max(0,(top-22)/(Td-22)),q=dem*Math.min(1,Math.pow(a,1.3)),Tr=Math.max(Tm,top-dT);
        if(q>0&&top>Tr+0.5){ const L=q/60/(LV_CPW*(top-Tr)); qeT[e.tank]+=L; TrS[e.tank]+=L*Tr; emq[j]=q; } });
      // physics, 4 sub-steps per cylinder
      const dt=0.25, lossKW=new Array(nT).fill(0);
      tk.forEach((t,ti)=>{ const T=t.T,m=t.m,Qt=feeds(ti).reduce((a,k)=>a+qth[k],0);
        for(let s=0;s<4;s++){
          const fw=qhT[ti]+qeT[ti],f=fw*dt/m;      // tap water comes back as mains water, emitter water at its return temperature
          if(f>0){ const Tin=(qhT[ti]*Tm+TrS[ti])/fw; for(let k=N-1;k>=1;k--)T[k]+=f*(T[k-1]-T[k]); T[0]+=f*(Tin-T[0]); }
          if(Qt>0){ const dT=Qt*dt/60/4/(m*cp); for(let k=0;k<4;k++)T[k]+=dT; }
          let lossE=0; for(let k=0;k<N;k++){const l=t.UA/N*(T[k]-(t.pool?Tout:Tamb))*dt/60; T[k]-=l/(m*cp); lossE+=l;} lossKW[ti]+=lossE*60; if(pass)Eloss+=lossE;
          for(let it=0;it<6;it++){ for(let k=0;k<N-1;k++){ if(T[k]>T[k+1]+1e-9){const a=(T[k]+T[k+1])/2;T[k]=a;T[k+1]=a;} } }
          for(let k=0;k<N;k++) if(T[k]>t.Tmax)T[k]=t.Tmax;
        } });
      if(pass){
        const run=pi=>pi.ks.some(k=>hs[k].on&&pumpServes(k,pi.id))||(pi.es||[]).some(j=>emq[j]>0)||(pi.cs||[]).some(j=>cq[j]>0||cs[j].srcs.some(s=>hcd[s.k]))||(pi.ab||[]).some(([n,j])=>icr[n].col[j]>0)||(pi.nc||[]).some(n=>ncr[n].q>0);
        const pp=M.pumpInfo.map(pi=>run(pi)?pi.pw:0),sumPump=pp.reduce((a,b)=>a+b,0);   // circulator pumps run while their heat source runs or their emitters draw
        // standby: a heat pump that is not running, and a pump that is not turning, still draw their standby power
        const sumSb=M.hps.reduce((a,h,k)=>a+(hs[k].on||qhc[k]>0||hcd[k]?0:h.sb),0)+M.pumpInfo.reduce((a,pi)=>a+(run(pi)?0:pi.sb),0);
        const sumQ=qth.reduce((a,b)=>a+b,0)+qhc.reduce((a,b)=>a+b,0),sumSh=cq.reduce((a,b)=>a+b,0),sumF=fuel.reduce((a,b)=>a+b,0),sumB=qth.reduce((a,b,k)=>a+(M.hps[k].boiler?b+qhc[k]:0),0),sumP=pel.reduce((a,b)=>a+b,0)+sumPump+sumSb; Eel+=sumP/60; Fuel+=sumF/60; Qb+=sumB/60; M.hps.forEach((h,k)=>{ if(h.gas>=0&&fuel[k]>0){const g=M.gas[h.gas],e=fuel[k]/60; Gk+=e; Gc+=e*g.price; Gco+=e*g.co2;} }); EelPump+=sumPump/60; EelSb+=sumSb/60; Qc+=sumQ/60;
        const sumS=qth.reduce((a,b,k)=>a+(M.hps[k].kind==='sol'?b:0),0),sumG=gen.reduce((a,b)=>a+b,0),sumE=emq.reduce((a,b)=>a+b,0); Qs+=sumS/60; Egen+=sumG/60; Esp+=sumE/60; Esd+=emd.reduce((a,b)=>a+b,0)/60; Esh+=sumSh/60; Eshd+=cd.reduce((a,b)=>a+b,0)/60; M.hps.forEach((h,k)=>{ if((qhc[k]>0||hcd[k])&&!hs[k].on) runMin++; });
        if(ncs.length){ ncr.forEach(o=>{Ecl+=o.q/60;Ecd+=o.d/60;}); Ecp+=M.pumpInfo.reduce((a,pi)=>a+(pi.nc.some(n=>ncr[n].q>0)?pi.pw:0),0)/60; }
        const store=new Float32Array(N); for(let k=0;k<N;k++){let a=0;tk.forEach((t,ti)=>a+=t.T[k]*M.tanks[ti].vol);store[k]=a/totVol;}
        const tq=tk.map((t,ti)=>({chg:feeds(ti).reduce((a,k)=>a+qth[k],0),dis:qhT[ti]*4.186/60*Math.max(0,top0[ti]-Tm)+ems.reduce((a,e,j)=>a+(e.tank===ti?emq[j]:0),0),loss:lossKW[ti],chgLim:t.hps.some(k=>chgLim[k]),disLim:dlim[ti]<1}));
        tr.push({tout:Tout,store,tk:tk.map(t=>Float32Array.from(t.T)),qh:qhT,tq,
          hp:M.hps.map((hh,k)=>({on:hs[k].on||qhc[k]>0||hcd[k],def:def[k],q:qth[k]+qhc[k],qh:qhc[k],p:pel[k],cop:cop[k],eff:eff[k],fuel:fuel[k],gen:gen[k],starts:hsStarts[k],lim:chgLim[k],...(srcLim[k]?{sl:true}:{}),tg:hs[k].tgt,Tsup:hh.tank>=0?tk[hs[k].tgt>=0?hs[k].tgt:hh.tank].Tw+(hs[k].on?8:0):20})),
          tp:fl.map((f,j)=>({fl:f,td:td[j],tgt:tgt[j]})),em:emq.map((q,j)=>({q,d:emd[j]})),sh:cq.map((q,j)=>({q,d:cd[j],T:cT[j]})),...((M.ncs||[]).length?{nc:ncr}:{}),qsh:sumSh,qdw:qth.reduce((a,b)=>a+b,0),qs:Qs,esp:Esp,egen:Egen,
          pp,ice:icr,pw:sumPump,sb:sumSb,q:sumQ,p:sumP,fk:sumF,eel:Eel,fuel:Fuel,qb:Qb,qc:Qc,vt:Vt,ed:Ed,starts:hsStarts.reduce((a,b)=>a+b,0)}); }
    }
  }
  /* solar heat and what it saved: the heat pumps' running minutes and their average output while running give the hours that Qs would have taken them */
  let solSavedH=0,hpH=0;
  { const hpk=M.hps.map((h,k)=>k).filter(k=>!M.hps[k].boiler&&M.hps[k].kind!=='sol'&&M.hps[k].kind!=='elec'),on=hpk.reduce((a,k)=>a+tr.filter(r=>r.hp[k]&&r.hp[k].q>0).length,0),qh=hpk.reduce((a,k)=>a+tr.reduce((b,r)=>b+(r.hp[k]?r.hp[k].q:0),0),0)/60;
    solSavedH=on>0&&qh>0?Qs/(qh/(on/60)):0; hpH=on/60; }
  const tops=tr.map(r=>r.store[N-1]);
  const ices_=ic.map((x,n)=>({id:ices[n].id,vol:ices[n].vol,s0:ices[n].s0,E0:x.E0,E1:x.E,f0:lvIceF(x.E0,ices[n].vol),f1:lvIceF(x.E,ices[n].vol),T1:lvIceT(x.E,ices[n].vol),Tbmin:x.Tbmin<99?x.Tbmin:null,abs:x.abs,soil:x.soil,ext:x.ext,cool:x.cool,...(ices[n].link?{dir:x.dq}:{}),rm:rm[n],cw:x.cw,blk:x.blk,offH:x.off/60})),qel=ic.length?tr.reduce((a,r)=>a+r.hp.reduce((b,q,k)=>b+(M.hps[k].kind==='elec'?q.q:0),0),0)/60:0;      // qel: heat from the electric backup
  const gs_=M.gsrc.map(G=>({ids:G.ids,cap:G.cap,q:tr.reduce((a,r)=>a+lvSrcKw(G,r),0)/60,lim:tr.filter(r=>G.hps.some(k=>r.hp[k].sl)).length}));      // heat from each well or ground loop, kWh, and its minutes at the limit
  LIVE.sum={ices:ices_,...(gs_.length?{gs:gs_}:{}),qel,...(ncs.length?{nc:Ecl,ncd:Ecd,ncp:Ecp}:{}),solSavedH,hpH,eel:Eel,eelPump:EelPump,eelSb:EelSb,fuel:Fuel,qb:Qb,gasKwh:Gk,gasCost:Gc,gasCo2:Gco,qc:Qc,spf:Eel>0?(Qc-Qb-Qs)/Eel:0,dh:M.hps.some(h=>h.kind==='dh'),qs:Qs,esp:Esp,esd:Esd,sh:Esh,shd:Eshd,egen:Egen,vol:Vt,ed:Ed,starts:hsStarts.reduce((a,b)=>a+b,0),loss:Eloss,limChg,limDis,runH:runMin/60,minDel:minDel>90?null:minDel,luke:lukeMin,
    toutMin:Math.min(...tr.map(r=>r.tout)),toutMax:Math.max(...tr.map(r=>r.tout)),topMin:Math.min(...tops),topMax:Math.max(...tops)};
  return tr;
}
/* Electricity networks. A network is everything wired together. Its AC side is one bus: the house and other loads (a daily shape scaled to their
   `use`, plus every wired heat pump and circulator pump, taken from the heat-pump day `tr`) and the grid connection. PV and batteries sit on
   DC islands and reach the AC bus only through inverters; a battery is charged from the AC bus only through a rectifier. Per minute, for each island:
     1. PV goes through the inverter to the AC loads (limited by the inverter's rated power; it loses its efficiency).
     2. A surplus is handled as the house decides: 'bat' = charge the battery first (straight from the DC side, no converter), then AC-charge
        other batteries through rectifiers, then sell through the inverter up to the grid's export limit; 'sell' = sell first; 'never' = never sell.
     3. A shortfall comes from the batteries through their inverter (down to their minimum SOC, at their own discharge power) and then from the
        grid up to its import capacity; whatever is left is unserved. PV that cannot go anywhere is lost.
   One day, starting at each battery's initial charge. The heat-pump day itself is never changed by this.
   Also returns the power on every wire, minute by minute (o.wf[wireId][m], kW, + = from the wire's a end to its b end). A converter's wires carry
   its own throughput; the rest of each domain (AC bus, a DC island) is a tree and a wire carries the net power of everything beyond it. */
function livePv(M,tr,cx){
  if(!tr||!M.nets||!M.nets.length) return null;
  const [rise,set,peak]=LV_SUN[LIVE.params.climate],eb=LV_BAT_ETA;
  const raw=[];for(let m=0;m<1440;m++){const h=m/60;raw.push(LV_LOAD.find(x=>h>=x[0]&&h<x[1])[2]);}
  const rs=raw.reduce((a,b)=>a+b,0),Z=()=>new Array(1440).fill(0),unit1=rs>0?60/rs:0;
  const o={g:Z(),l:Z(),c:Z(),d:Z(),s:Z(),i:Z(),e:Z(),u:Z(),x:Z(),ug:Z(),xg:Z(),cv:Z(),pb:Z(),ps:Z(),cap:0,wf:{},net:[],bat:{},pv:{}};
  const T={gen:0,load:0,direct:0,toBat:0,fromBat:0,imp:0,exp:0,unserved:0,curtailed:0,hp:0,hpSolar:0,convLoss:0,expDc:0,gridChg:0,cost:0,income:0,chgCost:0,acGen:0,acFuel:0,gasK:0,gasC:0,gasCo2:0,elz:0,h2in:0,h2out:0,ev:0};
  /* hydrogen: one store for the whole drawing, filled by electrolysers and used by fuel cells; it starts the day with LV_H2_0 kWh */
  const anyH2=M.nets.some(N=>N.nodes.some(n=>n.r==='elz'||n.h2)); let h2=anyH2?LV_H2_0:0; o.h2=Z(); o.nd={};
  const plantKw=cx?cx.el:{};      // kW of each cooling and air part, and of the pumps in chilled and condenser loops
  M.nets.forEach(N=>{
    N.nodes.forEach(n=>{if(n.r==='acgen'||n.r==='elz'||(n.r==='load'&&n.ev)) o.nd[n.id]=Z();});
    const hz={i:Z(),e:Z(),l:Z(),g:Z()}; o.net.push(hz);
    const impMax=N.grid?N.impKw:0,expMax=N.grid&&N.sell!=='never'?N.expKw:0,K=N.isl.length,st=N.isl.map(I=>({b:I.bt.map(b=>({soc:b.iniK,cm:0}))})); N.isl.forEach(I=>o.cap+=I.cap);
    N.nodes.forEach(n=>{if(n.r==='batt') o.bat[n.id]={s:Z(),cap:n.w,min:n.min,max:n.max};})
    N.nodes.forEach(n=>{if(n.r==='gen') o.pv[n.id]=Z();});
    // domains: the converters are cut out, so the AC bus and each DC island are separate trees
    const idx={}; N.nodes.forEach((n,i)=>idx[n.id]=i); const isC=i=>N.nodes[i].r==='inv'||N.nodes[i].r==='rect';
    const ord=[],par=N.nodes.map(()=>null),seen=new Set();
    N.nodes.forEach((_,i0)=>{ if(seen.has(i0)||isC(i0)) return; seen.add(i0); const q=[i0];
      for(let h=0;h<q.length;h++){const a=q[h]; ord.push(a);
        N.wires.forEach(w=>{const ia=idx[w.a],ib=idx[w.b]; if(ia===undefined||ib===undefined||isC(ia)||isC(ib)) return; const to=ia===a?ib:ib===a?ia:-1; if(to<0||seen.has(to)) return; seen.add(to); par[to]={p:a,w}; q.push(to);});}});
    const wf={}; N.wires.forEach(w=>{wf[w.id]=Z(); o.wf[w.id]=wf[w.id];});
    const cnt={}; N.wires.forEach(w=>[w.a,w.b].forEach(id=>{const c=idx[id]; if(c!==undefined&&isC(c)) cnt[id+w.f]=(cnt[id+w.f]||0)+1;}));
    for(let pass=1;pass<2;pass++) for(let m=0;m<1440;m++){      // one day, starting at the battery's initial charge
      const h=m/60,prof=h<=rise||h>=set?0:peak*Math.pow(Math.sin(Math.PI*(h-rise)/(set-rise)),LV_SUN_SHAPE);
      let hpL=0,l=0;
      const ld=N.nodes.map(n=>{let v=0;
        if(n.r==='load') v=n.ev?(h>=18&&h<23?n.w/5:0):raw[m]*n.w*unit1;      // an EV charges its daily kWh between 18:00 and 23:00
        else if(n.r==='src'){v=tr[m].hp[n.k].p+(tr[m].hp[n.k].on?0:M.hps[n.k].sb); hpL+=v;}
        else if(n.r==='mover'&&plantKw[n.id]) v=plantKw[n.id][m]+(tr[m].pp[n.k]||0);
        else if(n.r==='mover'&&M.power) v=M.pumpInfo[n.k].sb;      // no heat day and no chilled loop: standing by
        else if(n.r==='mover'){const pi=M.pumpInfo[n.k]; v=tr[m].pp[n.k]+(tr[m].pp[n.k]>0||pi.ks.some(q=>tr[m].hp[q].on)?0:pi.sb); hpL+=v;}
        else if(n.r==='plant') v=plantKw[n.id]?plantKw[n.id][m]:0;
        l+=v; return v;});
      let rem=l;
      /* AC generation that does not wait for demand (wind, a CHP that runs for its heat) serves the loads first; any surplus is exported later */
      const acg=N.nodes.map(n=>n.r!=='acgen'?0:n.kind==='wind'?n.w*lvWind(h,LIVE.params.climate):n.kind==='chp'?((tr[m].hp[n.k]||{}).gen||0):0),agT=acg.reduce((a,b)=>a+b,0),agU=Math.min(rem,agT); rem-=agU;
      const ez=new Array(K).fill(0),dsp=N.nodes.map(()=>0);
      const A=N.isl.map(I=>({g:I.kwp*prof,dAC:0,xAC:0,pAC:0,disAC:0,chDC:0,chAC:0,rIn:0,gl:0}));
      st.forEach(q=>q.b.forEach(b=>b.cm=0));      // DC charge power each battery has taken this minute
      const used=a=>a.dAC+a.xAC+a.pAC+a.disAC;                                       // AC power an island's inverters are putting out
      N.isl.forEach((I,k)=>{const a=A[k]; a.dAC=Math.min(I.rI>0?Math.min(a.g*I.eI,I.rI):0,rem); rem-=a.dAC; a.gl=a.g-a.dAC/I.eI;});    // 1. PV serves the loads
      /* batteries are simulated one by one: a charge is shared out in proportion to each one's free room, a discharge in proportion to what each can give */
      const rm=(k,j)=>{const b=N.isl[k].bt[j],q=st[k].b[j]; return Math.max(0,Math.min(b.pc-q.cm,(b.maxK-q.soc)*60/eb));};      // DC charge power one battery can still take
      const room=(k,sel)=>N.isl[k].bt.reduce((t,_,j)=>t+(!sel||sel(j)?rm(k,j):0),0);
      const put=(k,c,sel)=>{const tot=room(k,sel); if(!(tot>0)||!(c>0)) return; N.isl[k].bt.forEach((_,j)=>{if(sel&&!sel(j)) return; const x=c*rm(k,j)/tot,q=st[k].b[j]; q.soc+=x*eb/60; q.cm+=x;});};
      const elz=k=>{const I=N.isl[k]; if(!(I.elz>0)) return; const x=Math.min(A[k].gl,I.elz); A[k].gl-=x; ez[k]+=x; h2+=x*I.elzEff/60;};      // an electrolyser takes DC surplus after the batteries
      const chargeDC=k=>{const c=Math.min(A[k].gl,room(k)); A[k].chDC+=c; A[k].gl-=c; put(k,c);};
      let expRem=expMax;
      const sell=k=>{const I=N.isl[k],a=A[k],e=Math.max(0,Math.min(a.gl*I.eI,I.rI-used(a),expRem)); a.xAC+=e; a.gl-=e/I.eI; expRem-=e;};
      const acCharge=()=>N.isl.forEach((I,k)=>{ if(!(I.cap>0&&I.rR>0)) return; let want=Math.min(I.rR,room(k)/I.eR);
        for(let j=0;j<K&&want>1e-9;j++){const b=A[j],J=N.isl[j],t=Math.min(Math.max(0,Math.min(b.gl*J.eI,J.rI-used(b))),want); if(t<=0) continue;
          b.pAC+=t; b.gl-=t/J.eI; want-=t; A[k].rIn+=t; A[k].chAC+=t*I.eR; put(k,t*I.eR);}});
      if(N.sell==='sell'){ A.forEach((_,k)=>sell(k)); N.isl.forEach((_,k)=>{chargeDC(k);elz(k);}); acCharge(); }
      else { N.isl.forEach((_,k)=>{chargeDC(k);elz(k);}); acCharge(); A.forEach((_,k)=>sell(k)); }
      const pr=N.price,cheap=pr.f<pr.t?(h>=pr.f&&h<pr.t):pr.f>pr.t?(h>=pr.f||h<pr.t):false,pBuy=cheap?pr.c:pr.b;       // the price of a kWh bought from the grid right now
      const gridB=(k,j)=>{const I=N.isl[k]; return !!(N.grid&&I.rR>0&&I.bt[j].gc>=0&&pBuy<=I.bt[j].gc+1e-9);},gridOn=N.isl.map((I,k)=>I.bt.some((_,j)=>gridB(k,j)));      // a battery that charges from the grid while the price is low holds its charge instead of serving the load
      if(rem>1e-12) N.isl.forEach((I,k)=>{const a=A[k]; if(!(I.cap>0)||rem<=0||a.chDC+a.chAC>1e-9) return;     // 3. a shortfall: the batteries through their inverter (one that is charging from the grid holds its charge)
        const av=I.bt.map((b,j)=>gridB(k,j)?0:Math.min(b.pd,Math.max(0,st[k].b[j].soc-b.minK)*60*eb)),avT=av.reduce((t,v)=>t+v,0);
        const x=Math.max(0,Math.min(rem,I.rI-used(a),avT*I.eI)); a.disAC=x; rem-=x; if(avT>0) st[k].b.forEach((q,j)=>{q.soc-=x/I.eI*av[j]/avT/eb/60;});});
      N.nodes.forEach((n,i)=>{ if(n.r!=='acgen'||n.kind!=='disp'||rem<=1e-9) return;      // a generator or fuel cell covers what is left before the grid
        let x=Math.min(rem,n.w); if(n.h2) x=Math.min(x,Math.max(0,h2*n.eff*60)); if(x<=0) return; rem-=x; dsp[i]=x; if(n.h2) h2-=x/n.eff/60; else if(pass){const f=x/n.eff/60; T.acFuel+=f; if(n.gas>=0){const g=M.gas[n.gas]; T.gasK+=f; T.gasC+=f*g.price; T.gasCo2+=f*g.co2;}}});      // a genset or microturbine piped to a gas grid burns metered gas
      let imp=Math.min(rem,impMax),gch=0; const uns=rem-imp;
      const agS=agT-agU,agE=Math.max(0,Math.min(agS,expRem)); expRem-=agE;
      if(A.every(a=>a.xAC<1e-9)) N.isl.forEach((I,k)=>{ if(!gridOn[k]) return; const a=A[k];       // grid charging: through the rectifier, with the import capacity left after the load
        const sel=j=>gridB(k,j),t=Math.max(0,Math.min(I.rR-a.rIn,room(k,sel)/I.eR,impMax-imp)); if(t<=1e-9) return; a.rIn+=t; a.chAC+=t*I.eR; put(k,t*I.eR,sel); imp+=t; gch+=t;});
      let g=0,direct=0,exp=0,chg=0,dis=0,disAC=0,cur=0,loss=0,expDc=0,soc=0;
      A.forEach((a,k)=>{const I=N.isl[k]; g+=a.g; direct+=a.dAC; exp+=a.xAC; chg+=a.chDC+a.chAC; dis+=a.disAC/I.eI; disAC+=a.disAC; cur+=a.gl; expDc+=a.xAC/I.eI;
        loss+=used(a)*(1/I.eI-1)+a.rIn*(1-I.eR); soc+=st[k].b.reduce((t,q)=>t+q.soc,0);});
      exp+=agE; cur+=agS-agE; const dspT=dsp.reduce((a,b)=>a+b,0),ezT=ez.reduce((a,b)=>a+b,0);
      if(pass){
        T.acGen+=(agU+agE+dspT)/60; T.elz+=ezT/60; T.h2in+=N.isl.reduce((a,I,k)=>a+ez[k]*I.elzEff,0)/60; T.h2out+=N.nodes.reduce((a,n,i)=>a+(n.h2?dsp[i]/n.eff:0),0)/60; o.h2[m]=h2;
        N.nodes.forEach((n,i)=>{ if(!o.nd[n.id]) return; o.nd[n.id][m]=n.r==='acgen'?(agT>0?acg[i]*(agU+agE)/agT:0)+dsp[i]:n.r==='elz'?(N.isl[n.k].elz>0?n.w/N.isl[n.k].elz*ez[n.k]:0):ld[i]; if(n.ev) T.ev+=ld[i]/60; });
        T.gen+=g/60;T.load+=l/60;T.direct+=direct/60;T.toBat+=chg/60;T.fromBat+=dis/60;T.imp+=imp/60;T.exp+=exp/60;T.unserved+=uns/60;T.curtailed+=cur/60;T.convLoss+=loss/60;T.expDc+=expDc/60;
        T.gridChg+=gch/60; T.cost+=imp*pBuy/60; T.income+=exp*pr.s/60; T.chgCost+=gch*pBuy/60; o.pb[m]=pBuy; o.ps[m]=pr.s;
        T.hp+=hpL/60; T.hpSolar+=l>0?hpL*(direct+disAC)/l/60:0;
        o.g[m]+=g;o.l[m]+=l;o.c[m]+=chg;o.d[m]+=dis;o.s[m]+=soc;o.i[m]+=imp;o.e[m]+=exp;o.u[m]+=uns;o.x[m]+=cur;o.cv[m]+=loss;
        if(N.grid){o.ug[m]+=uns;o.xg[m]+=cur;}
        hz.i[m]=imp;hz.e[m]=exp;hz.l[m]=l;hz.g[m]=g;
        N.nodes.forEach(n=>{if(n.r==='gen') o.pv[n.id][m]=n.w*prof;});
        N.nodes.forEach(n=>{if(n.r==='batt'){const j=N.isl[n.k].bt.findIndex(b=>b.id===n.id); o.bat[n.id].s[m]=j>=0?st[n.k].b[j].soc:0;}});
        if(N.wires.length){
          const sf=l>0?(l-uns)/l:1;
          const inj=N.nodes.map((n,i)=>{const I=N.isl[n.k],a=A[n.k];      // + = the part puts power on its wire(s)
            if(n.r==='gen') return I.kwp>0?n.w/I.kwp*(a.g-a.gl):0;
            if(n.r==='acgen'||n.r==='elz') return n.r==='acgen'?o.nd[n.id][m]:-o.nd[n.id][m];
            if(n.r==='batt') return I.cap>0?n.w/I.cap*(a.disAC/I.eI-a.chDC-a.chAC):0;
            if(n.r==='grid') return (impMax>0?n.gi/impMax:0)*imp-(expMax>0?n.ge/expMax:0)*exp;
            if(n.r==='load'||n.r==='src'||n.r==='mover'||n.r==='plant') return -ld[i]*sf;
            return 0;});
          // converters: each wire on a converter's side carries an equal share of that side's power
          N.nodes.forEach((n,ci)=>{ if(!isC(ci)||!n.act) return; const I=N.isl[n.k],a=A[n.k];
            const share=n.r==='inv'?(I.rI>0?n.w/I.rI:0):(I.rR>0?n.w/I.rR:0);
            const acP=(n.r==='inv'?used(a):a.rIn)*share, dcP=n.r==='inv'?acP/I.eI:acP*I.eR;      // AC-side and DC-side power of this converter
            N.wires.forEach(w=>{ const ca=w.a===n.id,cb=w.b===n.id; if(!ca&&!cb) return; const other=idx[ca?w.b:w.a]; if(isC(other)) return;
              const sideP=w.f==='d'?dcP:acP,sup=(n.r==='inv')===(w.f==='p');      // inverter: AC side supplies the bus, DC side draws; rectifier: the other way
              const q=sideP/(cnt[n.id+w.f]||1); inj[other]+=sup?q:-q; wf[w.id][m]=ca?(sup?q:-q):(sup?-q:q);});});
          const sub=inj.slice(); for(let q=ord.length-1;q>=0;q--){const c=ord[q],pr=par[c]; if(!pr) continue; sub[pr.p]+=sub[c]; wf[pr.w.id][m]=pr.w.a===N.nodes[c].id?sub[c]:-sub[c];}
        }
      }
    }
  });
  T.selfCons=T.gen>0?Math.max(0,(T.gen-T.expDc-T.curtailed)/T.gen):0; T.selfSuff=T.load>0?(T.load-(T.imp-T.gridChg)-T.unserved)/T.load:0;
  o.sum=T; return o;
}
/* a day with no heat pump: only the electricity networks run, so the heat-pump trace is an empty stand-in */
const LV_H2_0=20;      // kWh of hydrogen in store at 00:00
/* wind power as a share of the rated output: a breeze that is stronger in the afternoon, and stronger in winter */
function lvWind(h,cl){return Math.max(0,Math.min(1,(.32+.14*Math.sin(2*Math.PI*(h-9)/24)+.07*Math.sin(h*1.7+.4))*({cold:1.15,winter:1,mild:.8,summer:.55}[cl]||1)));}
function lvStubDay(){
  const C=LV_CLIMATES[LIVE.params.climate],N=LIVE.N;
  return Array.from({length:1440},(_,m)=>({tout:lvOutdoor(m/60,C),hp:[],pp:[],tp:[],tk:[],tq:[],store:new Array(N).fill(0),pw:0,sb:0,q:0,p:0,fk:0,eel:0,fuel:0,qb:0,qc:0,vt:0,starts:0}));
}
/* The day is calculated by the Python engine behind serve.py (hvacdesign/, POST /api/simulate) when the page is served by it.
   If that is not there, or fails, the page's own liveSim() above does the same calculation. A newer request always wins:
   an answer to an older one is dropped. */
let lvReq=0;
async function lvRun(M){
  const id=++lvReq; LIVE.pending=true;
  const done=r=>{ if(id===lvReq) LIVE.pending=false; return id===lvReq?r:null; };
  LIVE.powerOnly=!!M.power;
  const fin=tr=>{ LIVE.cx=typeof lvCoolAir==='function'?lvCoolAir(M,tr):null; LIVE.pv=livePv(M,tr,LIVE.cx); return done(tr); };      // electricity, cooling and air follow the heat day
  if(M.power){ LIVE.sum=null; LIVE.engine='browser'; return fin(lvStubDay()); }
  if(CFG.pyEngine!==false&&!M.ext&&!LIVE.pyOff&&location.protocol!=='file:'&&!/\.github\.io$/.test(location.hostname)){   // a static host (file, GitHub Pages) has no engine behind it
    try{
      const P=LIVE.params,drawing={units:S.units.map(u=>({id:u.id,type:u.type,s:u.s||{}})),pipes:S.pipes.filter(p=>!lvElec(p)).map(p=>({id:p.id,a:{u:p.a.u},b:{u:p.b.u}}))};   // the Python engine simulates the water system only: no wires
      const r=await fetch('api/simulate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({drawing,params:{climate:P.climate,sp:P.sp,dem:P.dem,extra:LIVE.extra}})});
      if(id!==lvReq) return null;
      if(r.ok){ const d=await r.json();
        if(id!==lvReq) return null;
        if(d.tr&&d.tr.length===1440&&d.n&&d.n.hps===M.hps.length&&d.n.tanks===M.tanks.length&&d.n.taps===M.taps.length&&d.n.circs===M.circs.length){ LIVE.sum=d.sum; LIVE.engine='python'; return fin(d.tr); } }   /* electricity networks are always worked out here, from the day the engine returned */
      else if([404,405,501].includes(r.status)) LIVE.pyOff=true;                        // no engine on this server: stop asking
      else if(r.status>=500&&!LIVE.pyWarned){ LIVE.pyWarned=true; toast('The Python engine failed, so the page calculates the day itself.'); }
    }catch(e){ if(id!==lvReq) return null; }
  }
  LIVE.engine='browser'; return fin(liveSim(M));
}
function liveApply(tr){
  LIVE.tr=tr; LIVE.nameSig=null; const dk=$('#liveDock'); if(dk) dk.classList.toggle('pwr',!!(LIVE.model&&LIVE.model.power)); liveSystemLabel(); liveBuild(); liveBuildCharts();
  if(LIVE.starting){ LIVE.starting=false; LIVE.playing=false; document.body.classList.add('lv-paused'); }   // the demo opens paused: the user presses Play
  liveRender();
}
async function liveRecompute(M){
  M=M||liveModel();
  if(!M.ok){liveStop();toast('Simulation stopped — '+M.why);return;}
  LIVE.model=M; LIVE.sig=M.sig;
  const tr=await lvRun(M); if(tr&&LIVE.on) liveApply(tr);
}
/* the drawing changed (edit, undo, new part): re-simulate if the system itself is different */
const lvNameSig=()=>Object.keys(LV_KINDS).map(k=>lvParts(k).map(q=>q.name+(lvShown(q.id)?'':'\u0003')).join('\u0001')).join('\u0002');      // names and ticks: a change redraws the plots
function liveSync(){ if(!LIVE.on) return; const M=liveModel(); if((LIVE.tr||LIVE.pending)&&M.sig===LIVE.sig){LIVE.model=M;
    if(LIVE.tr){const ns=lvNameSig(); if(ns!==LIVE.nameSig){LIVE.nameSig=ns; lvChartPicker(); liveBuildCharts(); liveChartFrame();}}      // a part was renamed: its legend and the Parts list follow
    return;} liveRecompute(M); }

/* ---------------- helpers ---------------- */
const lvf=(v,d=1)=>(+v).toFixed(d);
function lvTcol(T){const k=Math.max(0,Math.min(1,(T-8)/54));return `hsl(${(220-k*215).toFixed(0)},78%,${(52-k*5).toFixed(0)}%)`;}
function lvClock(t){const m=Math.floor(t)%1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');}
function lvAt(t){
  const tr=LIVE.tr,i=Math.min(1439,Math.max(0,Math.floor(t))),j=Math.min(1439,i+1),f=Math.min(1,Math.max(0,t-i)),A=tr[i],B=tr[j],L=(a,b)=>a+(b-a)*f;
  return {A,i,tout:L(A.tout,B.tout),store:Array.from(A.store,(v,k)=>L(v,B.store[k])),tk:A.tk.map((n,ti)=>Array.from(n,(v,k)=>L(v,B.tk[ti][k]))),
    hp:A.hp.map((h,k)=>({...h,q:L(h.q,B.hp[k].q),p:L(h.p,B.hp[k].p),fuel:L(h.fuel,B.hp[k].fuel),Tsup:L(h.Tsup,B.hp[k].Tsup)})),tp:A.tp,ice:A.ice||[],nc:A.nc||[],em:A.em||[],sh:A.sh||[],qs:A.qs||0,
    tq:A.tq,pp:A.pp,pw:A.pw,sb:A.sb,q:L(A.q,B.q),p:L(A.p,B.p),fk:L(A.fk,B.fk),eel:L(A.eel,B.eel),fuel:L(A.fuel,B.fuel),qb:L(A.qb,B.qb),qc:L(A.qc,B.qc),vt:L(A.vt,B.vt),starts:A.starts};
}
const LV_HEAT_MIN=22;      // the coolest water a radiator can still use (its heat output falls to zero here)
/* Stored heat of a storage as a share of its rated capacity (kWh). 0 % = all water at mains temperature (22 °C for a store that only feeds radiators), 100 % = the rated capacity.
   Any storage part (the 'store' role) gets this gauge; the same formula works for any tank model that gives layer temperatures. */
function lvStore(M,st,ti){
  const T=M.tanks[ti],Tm=T.heating?LV_HEAT_MIN:LV_CLIMATES[LIVE.params.climate].tm,k=LV_CPW*T.vol/LIVE.N;
  const kwh=Math.max(0,st.tk[ti].reduce((a,t)=>a+k*(t-Tm),0)),cap=T.kwh;       // % of the rated capacity; above 100 % when it is charged hotter than nominal
  return {kwh,cap,pct:kwh/cap*100};
}
const lvSocCol=p=>p<20?'#d6402b':p<45?'#e8a21a':'#1a9a4a';
const lvLuke=st=>st.tp.some(x=>x.fl>0&&x.td<x.tgt-3);

/* ---------------- moving parts ----------------
   Anything that turns in real life turns here while it is running. A rotor is drawn once by lvRotor() and driven by a
   0..1 "speed" each frame (0 = stopped). To animate a new part (a wind turbine, a fan coil...) draw it with
   lvRotor(id,cx,cy,r,kind) in liveBuild, then push {id,speed:st=>0..1,base:secondsPerTurn} to ref.rotors.
   kind: 'impeller' (pump), 'fan' (heat-pump outdoor fan), 'turbine' (three long blades). */
function lvRotor(id,cx,cy,r,kind){
  const rot=(n,f)=>Array.from({length:n},(_,i)=>f(i*360/n)).join('');
  let b='';
  if(kind==='impeller'){
    b=`<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff" stroke="#173b72" stroke-width="1.2"/>`+
      `<g id="${id}">`+rot(6,a=>`<path d="M${cx},${cy} C${cx+r*.25},${cy-r*.08} ${cx+r*.62},${cy-r*.2} ${cx+r*.84},${cy-r*.62}" transform="rotate(${a} ${cx} ${cy})" fill="none" stroke="#2b6fd6" stroke-width="${(r*.17).toFixed(2)}" stroke-linecap="round"/>`)+
      `<circle cx="${cx}" cy="${cy}" r="${(r*.2).toFixed(2)}" fill="#173b72"/></g>`;
  } else if(kind==='fan'){
    b=`<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff" fill-opacity=".95" stroke="#222" stroke-width=".9"/>`+
      `<g id="${id}">`+rot(4,a=>`<path d="M${cx},${cy} q${-r*.34},${-r*.5} 0,${-r*.9} q${r*.34},${r*.4} 0,${r*.9}z" transform="rotate(${a} ${cx} ${cy})" fill="#2b6fd6" stroke="#173b72" stroke-width=".6"/>`)+
      `<circle cx="${cx}" cy="${cy}" r="${(r*.16).toFixed(2)}" fill="#173b72"/></g>`;
  } else if(kind==='turbine'){
    b=`<g id="${id}">`+rot(3,a=>`<path d="M${cx},${cy} L${cx-r*.07},${cy-r*.15} L${cx},${cy-r} L${cx+r*.07},${cy-r*.15}z" transform="rotate(${a} ${cx} ${cy})" fill="#f4f7fb" stroke="#173b72" stroke-width=".8"/>`)+
      `<circle cx="${cx}" cy="${cy}" r="${(r*.09).toFixed(2)}" fill="#173b72"/></g>`;
  }
  return `<g>${b}</g>`.replace(`<g id="${id}">`,`<g id="${id}" class="lv-spin" style="transform-origin:${cx}px ${cy}px">`);
}
/* apply speed 0..1 to every registered rotor */
function lvRotors(st){
  (LIVE.ref&&LIVE.ref.rotors||[]).forEach(r=>{
    const e=document.getElementById(r.id); if(!e) return; const v=Math.max(0,Math.min(1,r.speed(st)));
    e.style.animationDuration=(v>0?r.base/(0.35+0.65*v):r.base)+'s';
    e.style.animationPlayState=(v>0&&LIVE.playing)?'running':'paused';
  });
}

/* ---------------- schematic overlay ---------------- */
function liveBuild(){
  const g=$('#gLive'); if(!g) return; const M=LIVE.model;
  if(!LIVE.on||!M||!M.ok){g.innerHTML='';LIVE.ref=null;return;}
  const ref={pipes:[],tanks:[],hps:[],pumps:[],taps:[],rotors:[]}; let s='';
  const hpOfPipe={},tapOfPipe={};
  const altOfPipe={},flowOfPipe={};
  M.hps.forEach((h,k)=>{h.pipes.forEach(pid=>{(hpOfPipe[pid]=hpOfPipe[pid]||[]).push(k);}); (h.alts||[]).forEach(a=>a.pipes.forEach(pid=>{altOfPipe[pid]=altOfPipe[pid]||{k,tank:a.tank,ids:a.ids};}));});
  M.taps.forEach((t,j)=>t.pipes.forEach(pid=>{tapOfPipe[pid]=j;}));
  const chOfPipe={}; (M.circs||[]).forEach((c,j)=>c.srcs.forEach(sr=>sr.pipes.forEach(pid=>{if(!(pid in hpOfPipe)&&!(pid in tapOfPipe)&&!(pid in chOfPipe)) chOfPipe[pid]={j,k:sr.k,ids:sr.ids};})));      // water flows from the heat source to the heating circuit
  const emOfPipe={}; (M.ems||[]).forEach((e,j)=>e.pipes.forEach(pid=>{if(!(pid in tapOfPipe))emOfPipe[pid]=j;}));      // water flows from the store to the emitter
  (M.flows||[]).forEach(f=>f.pipes.forEach(pid=>(flowOfPipe[pid]=flowOfPipe[pid]||[]).push(f)));      // return pipes and source loops; one return pipe can serve several circuits
  // pipes
  S.pipes.forEach(p=>{
    let kind=null;
    if(p.id in tapOfPipe){const j=tapOfPipe[p.id],t=M.taps[j];kind={k:'out',j,rev:t.ids.indexOf(p.a.u)<t.ids.indexOf(p.b.u)};}      // water flows from the cylinder to the tap
    else if(p.id in hpOfPipe){const ks=hpOfPipe[p.id],h=M.hps[ks[0]];kind={k:'loop',ks,rev:h.ids.indexOf(p.a.u)>h.ids.indexOf(p.b.u)}; if(ks.length===1&&h.alts&&h.alts.length&&!(p.id in altOfPipe)) kind.tg=h.tank;}      // a pipe only on the way to one of several cylinders shows flow only while that one is charging
    else if(p.id in altOfPipe){const o=altOfPipe[p.id];kind={k:'loop',ks:[o.k],tg:o.tank,rev:o.ids.indexOf(p.a.u)>o.ids.indexOf(p.b.u)};} // supply: heat pump to cylinder
    else if(p.id in emOfPipe){const j=emOfPipe[p.id],e=M.ems[j];kind={k:'em',j,rev:e.ids.indexOf(p.a.u)<e.ids.indexOf(p.b.u)};}
    else if(p.id in chOfPipe){const o=chOfPipe[p.id];kind={k:'ch',j:o.j,hk:o.k,rev:o.ids.indexOf(p.a.u)>o.ids.indexOf(p.b.u)};}
    else if(p.id in flowOfPipe){const fs=flowOfPipe[p.id],f=fs[0];kind={k:'any',of:fs.map(x=>x.kind),rev:f.ids.indexOf(p.a.u)>f.ids.indexOf(p.b.u)};}
    if(kind&&kind.k!=='any'){const cw=(flowOfPipe[p.id]||[]).filter(f=>f.kind.k==='nc').map(f=>f.kind); if(cw.length) kind={k:'any',of:[kind,...cw],rev:kind.rev};}      // a supply pipe of the heating that also brings cooling water to the floors
    if(!kind) return; const pts=pipePts2(p); if(pts.length<2) return; const d=pipeD2(p,pts);
    const id='lvp'+ref.pipes.length; ref.pipes.push({id,gid:id+'g',kind,pid:p.id});
    s+=`<path id="${id}g" d="${d}" fill="none" stroke="#f90" stroke-width="6" stroke-linecap="round" opacity="0"/><path id="${id}" class="lv-flow${kind.rev?' rev':''}" d="${d}" stroke="#f90" stroke-width="3" opacity="0"/>`;
  });
  // electricity wires: the flow on each wire this minute (LIVE.pv.wf), drawn like the water pipes plus a kW label
  ref.wires=[];
  S.pipes.forEach(p=>{
    if(!lvElec(p)||!LIVE.pv||!LIVE.pv.wf[p.id]) return; const pts=pipePts2(p); if(pts.length<2) return; const d=pipeD2(p,pts),id='lvw'+ref.wires.length;
    let bi=1,bl=0; for(let k=1;k<pts.length;k++){const l=Math.abs(pts[k].x-pts[k-1].x)+Math.abs(pts[k].y-pts[k-1].y);if(l>bl){bl=l;bi=k;}}
    const A=pts[bi-1],B=pts[bi],mx=(A.x+B.x)/2,my=(A.y+B.y)/2,horiz=Math.abs(B.x-A.x)>=Math.abs(B.y-A.y);
    ref.wires.push({id,gid:id+'g',tid:id+'t',wid:p.id}); const wc=p.f==='d'?'#d9480f':'#2563eb';
    s+=`<path id="${id}g" d="${d}" fill="none" stroke="${wc}" stroke-width="6" stroke-linecap="round" opacity="0"/><path id="${id}" class="lv-flow" d="${d}" stroke="${wc}" stroke-width="2.6" opacity="0"/>`+
       `<text id="${id}t" x="${mx+(horiz?0:6)}" y="${my+(horiz?-5:3)}" font-size="7.5" font-weight="bold" text-anchor="${horiz?'middle':'start'}" class="lv-t" fill="${p.f==='d'?'#9a3412':'#1d4ed8'}"></text>`;
  });
  // the house: what it is doing with the grid right now
  ref.houses=[]; M.nets.forEach((N,ni)=>{ const hu=N.house&&unit(N.house); if(!hu) return; const hb=bbox(hu); ref.houses.push({ni,id:'lvHs'+ni});
    s+=`<text id="lvHs${ni}" x="${hb.x+hb.w/2}" y="${hb.y+hb.h+20}" font-size="8.5" font-weight="bold" text-anchor="middle" class="lv-t"></text><text id="lvHs${ni}b" x="${hb.x+hb.w/2}" y="${hb.y+hb.h+30}" font-size="7" text-anchor="middle" class="lv-t sub"></text>`; });
  // batteries: a bar with the charge, the min and max limits, and kWh (a battery has the gauge only when "Show charge gauge" is ticked)
  ref.bats=[]; M.nets.forEach(N=>N.nodes.forEach(n=>{ if(n.r!=='batt'||!n.gauge||!LIVE.pv||!LIVE.pv.bat[n.id]) return; const bu=unit(n.id),bb=bbox(bu),id='lvB'+ref.bats.length,gy=bb.y+bb.h+25,gw=Math.max(44,bb.w);
    ref.bats.push({id,uid:n.id,x:bb.x+(bb.w-gw)/2,w:gw});
    s+=`<g id="${id}"><rect x="${bb.x+(bb.w-gw)/2}" y="${gy}" width="${gw}" height="8" rx="2.5" fill="#fff" stroke="#173b72" stroke-width="1"/><rect id="${id}f" x="${bb.x+(bb.w-gw)/2+1}" y="${gy+1}" width="0" height="6" rx="1.5" fill="#1a9a4a"/>`+
       `<line x1="${bb.x+(bb.w-gw)/2+gw*n.min/100}" y1="${gy-2}" x2="${bb.x+(bb.w-gw)/2+gw*n.min/100}" y2="${gy+10}" stroke="#c0281c" stroke-width="1"/><line x1="${bb.x+(bb.w-gw)/2+gw*n.max/100}" y1="${gy-2}" x2="${bb.x+(bb.w-gw)/2+gw*n.max/100}" y2="${gy+10}" stroke="#173b72" stroke-width="1"/>`+
       `<text id="${id}t" x="${bb.x+bb.w/2}" y="${gy+19}" font-size="8" font-weight="bold" text-anchor="middle" class="lv-t"></text><text id="${id}k" x="${bb.x+bb.w/2}" y="${gy+28}" font-size="7" text-anchor="middle" class="lv-t sub"></text></g>`; }));
  // cylinders: stratification
  M.tanks.forEach((T,ti)=>{
    const tk=T.u,tb=bbox(tk),td=defOf(tk),us=usize(tk),ir=innerRect(td,us.w,us.h),sx=tb.w/us.w,sy=tb.h/us.h;
    const rx=tb.x+ir.x*sx,ry=tb.y+ir.y*sy,rw=ir.w*sx,rh=ir.h*sy,rr=Math.min(rw/2.4,16);
    let stops='';for(let k=0;k<LIVE.N;k++)stops+=`<stop id="lvs${ti}_${k}" offset="${((k+.5)/LIVE.N).toFixed(3)}" stop-color="#888"/>`;
    s+=`<defs><linearGradient id="lvTG${ti}" x1="0" y1="0" x2="0" y2="1">${stops}</linearGradient><clipPath id="lvTC${ti}"><rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" rx="${rr}"/></clipPath></defs>`;
    s+=`<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" fill="url(#lvTG${ti})" clip-path="url(#lvTC${ti})" style="mix-blend-mode:multiply" opacity=".9"/>`;
    s+=`<text id="lvTkTop${ti}" x="${tb.x+tb.w/2}" y="${tb.y+tb.h+30}" font-size="8.5" font-weight="bold" text-anchor="middle" class="lv-t"></text><text x="${tb.x+tb.w/2}" y="${tb.y+tb.h+39}" font-size="6.5" text-anchor="middle" class="lv-t sub">top / mid / bottom</text>`;
    const gx=tb.x-22,gw=9;
    if(T.gauge) s+=`<g id="lvSoc${ti}"><rect x="${gx}" y="${ry}" width="${gw}" height="${rh}" rx="2.5" fill="#fff" stroke="#173b72" stroke-width="1"/>`+
      `<rect id="lvSocF${ti}" x="${gx+1}" y="${ry+rh}" width="${gw-2}" height="0" rx="1.5" fill="#1a9a4a"/>`+
      [25,50,75].map(q=>`<line x1="${gx-2}" y1="${ry+rh*(1-q/100)}" x2="${gx+gw+2}" y2="${ry+rh*(1-q/100)}" stroke="#173b72" stroke-width=".6" opacity=".55"/>`).join('')+
      `<text id="lvSocT${ti}" x="${gx+gw/2}" y="${ry-5}" font-size="8.5" font-weight="bold" text-anchor="middle" class="lv-t"></text></g>`+
      `<text id="lvSocK${ti}" x="${tb.x+tb.w/2}" y="${tb.y+tb.h+48}" font-size="7.5" text-anchor="middle" class="lv-t sub"></text>`;
    s+=`<text id="lvTkFl${ti}" x="${tb.x+tb.w/2}" y="${tb.y+tb.h+(T.gauge?57:48)}" font-size="7.5" text-anchor="middle" class="lv-t sub"></text>`;
    ref.tanks.push(ti); ref.soc=ref.soc||[]; if(T.gauge) ref.soc.push({ti,ry,rh});
  });
  // heat pumps
  M.hps.forEach((H,k)=>{
    const hb=bbox(H.u),hx=hb.x+hb.w/2,hcy=hb.y+hb.h*0.72;
    s+=`<g id="lvHP${k}"><rect id="lvHPglow${k}" x="${hb.x-3}" y="${hb.y-3}" width="${hb.w+6}" height="${hb.h+6}" rx="4" fill="none" stroke="#1a9a4a" stroke-width="2.2" opacity="0" class="lv-pulse"/>`+
      (H.boiler||H.kind!=='air'?'':lvRotor('lvFan'+k,hx,hcy,13,'fan'))+`<rect id="lvHPpill${k}" x="${hb.x}" y="${hb.y-23}" width="${hb.w}" height="14" rx="7" fill="#8a96a6"/><text id="lvHPtxt${k}" x="${hx}" y="${hb.y-13.2}" font-size="7.6" font-weight="bold" text-anchor="middle" fill="#fff" style="font-family:Inter,Arial,sans-serif"></text>`+
      `<text id="lvHPsub${k}" x="${hx}" y="${hb.y+hb.h+30}" font-size="8" text-anchor="middle" class="lv-t"></text>`+
      (H.boiler||H.kind!=='air'?'':`<g id="lvAir${k}" opacity=".9">${[0,1,2].map(i=>`<path class="lv-air" style="animation-delay:${i*.35}s" d="M${hb.x-34},${hb.y+18+i*16} h20 m-5,-4 l5,4 l-5,4" fill="none" stroke="#7b8da6" stroke-width="1.4" stroke-linecap="round"/>`).join('')}<text id="lvAirT${k}" x="${hb.x-24}" y="${hb.y+8}" font-size="8.5" font-weight="bold" text-anchor="middle" class="lv-t"></text></g>`)+`</g>`;
    ref.hps.push(k); if(!H.boiler&&H.kind==='air') ref.rotors.push({id:'lvFan'+k,base:1.1,speed:st=>{const h=st.hp[k];return h.on&&!h.def?Math.min(1,h.q/Math.max(.1,H.cap*1.1)+.3):h.def?0:0;}});
  });
  // pumps: they turn while a heat pump whose circuit they sit in is running
  M.pumps.forEach((u,i)=>{const pb=bbox(u),px=pb.x+pb.w/2,py=pb.y+pb.h/2;
    s+=`<g id="lvPump${i}"><circle id="lvPumpGlow${i}" cx="${px}" cy="${py}" r="${pb.w/2+3}" fill="none" stroke="#1a9a4a" stroke-width="2" opacity="0" class="lv-pulse"/>${lvRotor('lvImp'+i,px,py,pb.w*.42,'impeller')}</g>`;
    const ks=M.hps.map((h,k)=>h.pumpIds.includes(u.id)?k:-1).filter(k=>k>=0);
    s+=`<text id="lvPumpT${i}" x="${px}" y="${pb.y+pb.h+22}" font-size="7.5" text-anchor="middle" class="lv-t sub"></text>`;
    ref.pumps.push({i,ks}); ref.rotors.push({id:'lvImp'+i,base:.9,speed:st=>lvPumpOn(M,i,st)?1:0});});
  // taps
  M.taps.forEach((T,j)=>{const ob=bbox(T.u),ox=ob.x+ob.w/2,oy=ob.y+ob.h/2,id='lvo'+j;
    s+=`<g id="${id}"><circle id="${id}h" cx="${ox}" cy="${oy}" r="${ob.w/2+3}" fill="#9cc7ff" opacity="0"/>`+
      [0,1,2].map(i=>`<circle class="lv-drop" style="animation-delay:${i*.3}s" cx="${ox-5+i*5}" cy="${oy+ob.h/2}" r="1.7" fill="#2b6fd6" opacity="0"/>`).join('')+
      `<text id="${id}t" x="${ob.x+ob.w+6}" y="${oy-1}" font-size="8.5" font-weight="bold" class="lv-t" style="text-anchor:start"></text><text id="${id}s" x="${ob.x+ob.w+6}" y="${oy+8}" font-size="7" class="lv-t sub" style="text-anchor:start"></text></g>`;
    ref.taps.push(id);});
  // family parts: a pill over each one and a line under it (lvBadges); the pipes and ducts of the cooling and air day (lvCoolPipes)
  ref.badges=[]; lvBadges(M).forEach((b,j)=>{const u=unit(b.uid); if(!u) return; const bb=bbox(u),id='lvX'+j,pw=Math.max(bb.w,86); ref.badges.push({id,at:b.at});
    s+=`<rect id="${id}g" x="${bb.x-3}" y="${bb.y-3}" width="${bb.w+6}" height="${bb.h+6}" rx="4" fill="none" stroke="#1a9a4a" stroke-width="2" opacity="0" class="lv-pulse"/>`+
      `<rect id="${id}p" x="${bb.x+bb.w/2-pw/2}" y="${bb.y-21}" width="${pw}" height="13" rx="6.5" fill="#8a96a6"/><text id="${id}t" x="${bb.x+bb.w/2}" y="${bb.y-11.8}" font-size="7.2" font-weight="bold" text-anchor="middle" fill="#fff"></text>`+
      `<text id="${id}s" x="${bb.x+bb.w/2}" y="${bb.y+bb.h+30}" font-size="7" text-anchor="middle" class="lv-t sub"></text>`;});
  ref.cpipes=[]; lvCoolPipes(M).forEach((c,j)=>{const p=S.pipes.find(x=>x.id===c.pid); if(!p) return; const pts=pipePts2(p); if(pts.length<2) return; const id='lvc'+j; ref.cpipes.push({id,on:c.on,pid:c.pid});
    s+=`<path id="${id}" class="lv-flow" d="${pipeD2(p,pts)}" stroke="${c.col}" stroke-width="2.6" opacity="0"/>`;});
  g.innerHTML=s; LIVE.ref=ref; liveRender();
}
/* does a pipe carry water this minute, and how warm is it (°C, for its colour)? A return pipe is drawn cooler than its supply. */
function lvPipeNow(M,st,kind){
  const top=LIVE.N-1; let act=false,T=48;
  if(kind.k==='any'){const r=kind.of.map(x=>lvPipeNow(M,st,x)); return r.find(x=>x.act)||r[0];}
  if(kind.k==='ch'){const x=st.sh[kind.j]||{};act=x.q>0&&(st.hp[kind.hk].qh||0)>0;T=(x.T||48)-(kind.ret?8:0);}
  else if(kind.k==='abs'){const x=st.ice[kind.n];act=!!x&&(x.dir>0?x.abs>0:x.col[kind.j]>0);T=(x?x.T:0)+(kind.ret?0:3);}
  else if(kind.k==='nc'){const b=M.ncs[kind.n],x=st.nc[kind.n]||{q:0,cq:[]},w=st.ice[b.ice];act=kind.side?x.q>0:x.cq[b.circs.indexOf(kind.j)]>0;T=kind.side?(w?w.T:0)+(kind.ret?3:0):LV_NC_T+(kind.ret?LV_NC_DT:0);}
  else if(kind.k==='dir'){const x=st.ice[kind.n];act=!!x&&x.dir>0&&!!st.hp[kind.hk].on;T=(x?x.Tb:0)-(kind.ret?3:0);}
  else if(kind.k==='src'){const k=kind.ks[0],H=M.hps[k];act=!!st.hp[k].on&&!(H.ice>=0&&(st.ice[H.ice]||{}).dir>0);T=(H.ice>=0?(st.ice[H.ice]||{Tb:0}).Tb:H.Tsrc!=null?H.Tsrc:Math.max(10,st.tout))-(kind.ret?3:0);}
  else if(kind.k==='loop'){const on=kind.ks.filter(k=>st.hp[k].on&&(kind.tg==null||st.hp[k].tg===kind.tg));act=on.length>0;T=Math.min(62,st.hp[on.length?on[0]:kind.ks[0]].Tsup)-(kind.ret?8:0);}
  else if(kind.k==='em'){const e=M.ems[kind.j];act=(st.em[kind.j]||{}).q>0;T=st.tk[e.tank][top]-(kind.ret?8:0);}
  else{const t=M.taps[kind.j];act=st.tp[kind.j].fl>0;T=st.tk[t.tank][top];}
  return {act,T};
}
function liveRender(){
  if(!LIVE.on||!LIVE.tr||!LIVE.model||!LIVE.ref) return; const M=LIVE.model,ref=LIVE.ref;
  if(LIVE.tr[0].hp.length!==M.hps.length||LIVE.tr[0].tp.length!==M.taps.length) return;   // model changed, waiting for re-simulation
  const st=lvAt(LIVE.t),P=LIVE.params,N=LIVE.N,E=id=>document.getElementById(id),Tm=LV_CLIMATES[P.climate].tm;
  // pipes. am = which way each pipe or wire is carrying its flow now (the arrows on the drawing follow it)
  const am={};
  ref.pipes.forEach(p=>{const e=E(p.id),gl=E(p.gid); if(!e)return; const {act,T}=lvPipeNow(M,st,p.kind);
    if(act) am[p.pid]=p.kind.rev?'b':'f';
    const c=lvTcol(T); e.setAttribute('stroke',c);e.setAttribute('opacity',act?1:0); gl.setAttribute('stroke',c);gl.setAttribute('opacity',act?.28:0);});
  // battery gauges
  (ref.bats||[]).forEach(b=>{const B=LIVE.pv&&LIVE.pv.bat[b.uid],f=E(b.id+'f'); if(!B||!f) return; const kwh=B.s[st.i],pc=B.cap>0?kwh/B.cap*100:0,t1=E(b.id+'t'),t2=E(b.id+'k');
    f.setAttribute('width',Math.max(0,(b.w-2)*Math.min(100,pc)/100)); f.setAttribute('fill',lvSocCol(pc)); t1.textContent=lvf(pc,0)+' %'; t2.textContent=`${lvf(kwh,1)} of ${lvf(B.cap,1)} kWh · limits ${lvf(B.min,0)}–${lvf(B.max,0)} %`;});
  // the house
  (ref.houses||[]).forEach(h=>{const z=LIVE.pv&&LIVE.pv.net[h.ni],t1=E(h.id),t2=E(h.id+'b'); if(!z||!t1)return; const i=st.i,imp=z.i[i],exp=z.e[i],net=M.nets[h.ni];
    const txt=exp>0.005?`sells ${lvf(exp,2)} kW to the grid`:imp>0.005?`buys ${lvf(imp,2)} kW from the grid`:'self-supplied';
    t1.textContent=txt; t1.setAttribute('fill',exp>0.005?'#1a9a4a':imp>0.005?'#c0281c':'#173b72');
    t2.textContent=`uses ${lvf(z.l[i],2)} kW · ${net.sell==='never'?'never sells':net.sell==='sell'?'sells first':'battery first, then sells'}`;});
  // electricity wires
  (ref.wires||[]).forEach(w=>{const e=E(w.id),gl=E(w.gid),tx=E(w.tid),wf=LIVE.pv&&LIVE.pv.wf[w.wid]; if(!e||!wf) return;
    const f=wf[st.i],a=Math.abs(f),on=a>0.005; if(on) am[w.wid]=f>0?'f':'b'; e.setAttribute('opacity',on?1:0); gl.setAttribute('opacity',on?.25:0); e.classList.toggle('rev',f<0);
    e.setAttribute('stroke-width',Math.min(5,2.4+a*.45).toFixed(2)); e.style.animationDuration=(on?Math.max(.25,Math.min(1.6,1.2/(.4+a))):1.6).toFixed(2)+'s';
    if(tx) tx.textContent=on?lvf(a,a<10?2:1)+' kW':'';});
  (ref.cpipes||[]).forEach(c=>{const e=E(c.id),on=c.on(st.i); if(e) e.setAttribute('opacity',on?1:0); if(on&&!(c.pid in am)) am[c.pid]='f';});
  { const sg=JSON.stringify(am); if(sg!==LIVE.amSig){ LIVE.amSig=sg; LIVE.am=am; arrowsFollowFlow(); } }
  // cylinders
  if(typeof live3D==='function') live3D(M,st);
  ref.tanks.forEach(ti=>{for(let k=0;k<N;k++){const sEl=E(`lvs${ti}_${k}`); if(sEl)sEl.setAttribute('stop-color',lvTcol(st.tk[ti][N-1-k]));}
    const so=lvStore(M,st,ti),f=E('lvSocF'+ti),pc=Math.min(100,so.pct),g=ref.soc.find(x=>x.ti===ti);
    if(f&&g){const h=g.rh*pc/100;f.setAttribute('y',g.ry+g.rh-h);f.setAttribute('height',Math.max(0,h-1));f.setAttribute('fill',lvSocCol(so.pct));}
    const st1=E('lvSocT'+ti),st2=E('lvSocK'+ti); if(st1)st1.textContent=lvf(so.pct,0)+' %'; if(st2)st2.textContent=`heat stored ${lvf(so.kwh,1)} of ${lvf(so.cap,1)} kWh`;
    const q=st.tq&&st.tq[ti],fl=E('lvTkFl'+ti); if(fl&&q){fl.textContent=`in ${lvf(q.chg,1)} kW${q.chgLim?' (limit)':''} · out ${lvf(q.dis,1)} kW${q.disLim?' (limit)':''} · loss ${lvf(q.loss*1000,0)} W`; fl.setAttribute('fill',(q.chgLim||q.disLim)?'#c0281c':'#6b7385');}
    const tt=E('lvTkTop'+ti); if(tt)tt.textContent=`${lvf(st.tk[ti][N-1])} / ${lvf(st.tk[ti][Math.floor(N/2)])} / ${lvf(st.tk[ti][0])} °C`;});
  // heat pumps
  ref.hps.forEach(k=>{const h=st.hp[k],H=M.hps[k],heat=h.on&&!h.def,pill=E('lvHPpill'+k),txt=E('lvHPtxt'+k),free=H.tank<0&&!H.circs.length,ice=H.ice>=0&&st.ice[H.ice]&&st.ice[H.ice].blk&&!h.on;
    if(pill){pill.setAttribute('fill',free?'#b3bcc9':ice?'#c0281c':h.def?'#d98a00':heat?'#1a9a4a':'#8a96a6');txt.textContent=free?'NOT CONNECTED':ice?'TANK FROZEN':h.def?'DEFROST':heat?(h.lim||h.sl?`LIMITED ${lvf(h.q)} kW`:`${H.kind==='sol'?'SOLAR':H.boiler?'FIRING':'HEATING'} ${lvf(h.q)} kW`):'STANDBY';}
    const hs=E('lvHPsub'+k); if(hs)hs.textContent=H.kind==='sol'?(h.on?'from the sun':''):H.boiler?(h.on?`${lvf(h.eff*100,0)} % efficient · ${lvf(h.fuel,1)} kW ${H.kind==='dh'?'from the network':'fuel'}${h.gen>0?' · '+lvf(h.gen,1)+' kW el':''}`:''):h.on?`COP ${lvf(h.cop)} · ${lvf(h.p,2)} kW el${h.sl?' · source at its limit':''}`:(H.sb>0?`standby ${lvf(H.sb*1000,0)} W`:'');
    const gl=E('lvHPglow'+k); if(gl){gl.setAttribute('opacity',heat?.9:h.def?.8:0);gl.setAttribute('stroke',h.def?'#d98a00':'#1a9a4a');}
    const at=E('lvAirT'+k); if(at){at.textContent=`${lvf(st.tout)} °C`; at.setAttribute('fill',lvTcol(Math.max(8,st.tout+8)));}
    const air=E('lvAir'+k); if(air)air.setAttribute('class',h.on?'lv-airon':'lv-airoff');});
  // pumps
  ref.pumps.forEach(p=>{const on=lvPumpOn(M,p.i,st),pg=E('lvPumpGlow'+p.i),pt=E('lvPumpT'+p.i); if(pg)pg.setAttribute('opacity',on?.9:0); if(pt)pt.textContent=on?`${lvf(M.pumpInfo[p.i].pw*1000,0)} W`:'';});
  lvRotors(st);
  // taps
  ref.taps.forEach((id,j)=>{const x=st.tp[j],T=M.taps[j],f=x.fl,h=E(id+'h'),t=E(id+'t'),s2=E(id+'s'),g=E(id); if(!g)return;
    h.setAttribute('opacity',f>0?.55:0); if(f>0)h.setAttribute('fill',lvTcol(x.td));
    g.querySelectorAll('.lv-drop').forEach(d=>d.setAttribute('opacity',f>0?1:0)); g.classList.toggle('lv-on',f>0);
    if(T.tank<0){t.textContent='no supply';t.setAttribute('fill','#c0281c');s2.textContent='not piped to a cylinder';return;}
    t.textContent=f>0?`${lvf(f)} L/min · ${lvf(x.td)} °C`:'closed'; t.setAttribute('fill',f>0?(x.td<x.tgt-3?'#c0281c':'#173b72'):'#8a96a6');
    const top=st.tk[T.tank][N-1];
    s2.textContent=f>0?(x.td<x.tgt-3?'⚠ lukewarm — tank depleted':`target ${lvf(x.tgt,0)} °C · hot-water share ${lvf(Math.min(100,100*(x.tgt-Tm)/Math.max(1,top-Tm)),0)} %`):'';});
  (ref.badges||[]).forEach(b=>{const v=b.at(st.i),p=E(b.id+'p'),t=E(b.id+'t'),s2=E(b.id+'s'),g2=E(b.id+'g'); if(!p) return; p.setAttribute('fill',v[1]); t.textContent=v[0]; s2.textContent=v[2]||''; g2.setAttribute('opacity',v[3]?.7:0); g2.setAttribute('stroke',v[1]);});
  livePvKpis(); if(!M.power) liveKpis(st); liveClockCard(st); liveChartFrame();
}

/* a circulator pump turns while a heat source of its circuit runs, an emitter it feeds draws, or its chilled or condenser loop runs */
function lvPumpOn(M,i,st){const pi=M.pumpInfo[i]; if(pi.ks.some(k=>{const pt=M.hps[k].pumpT&&M.hps[k].pumpT[pi.id]; return st.hp[k].on&&(!pt||st.hp[k].tg==null||pt.includes(st.hp[k].tg));})||(pi.es||[]).some(j=>(st.em[j]||{}).q>0)||(pi.ab||[]).some(([n,j])=>st.ice[n]&&st.ice[n].col[j]>0)||(pi.nc||[]).some(n=>(st.nc[n]||{}).q>0)) return true;
  const cx=LIVE.cx; if(!cx||!M.cool) return false; const id=pi.id;
  return cx.wells.some(o=>o.pumpOf[id]&&o.pumpOf[id][st.i]>0)||M.cool.loops.some((L,li)=>{const o=cx.loops[li]; return (L.pumps.includes(id)&&o.pump[st.i]>0)||o.ch.some(c=>c.u.cpumps.includes(id)&&c.run[st.i]);});}
/* ---------------- dock UI ---------------- */
function liveDock(){
  let d=$('#liveDock'); if(d) return d;
  d=document.createElement('div'); d.id='liveDock';
  d.innerHTML=`<div class="ld-grip" id="lvGrip" title="Drag up or down to resize the charts and tiles · double-click: default height"></div><div class="ld-r1">
      <button class="lvb" id="lvFold" title="Hide or show the charts and tiles">▾</button><button class="lvb pri" id="lvPlay">▶ Play</button><button class="lvb" id="lvRestart" title="Back to 00:00">⏮</button><button class="lvb" id="lvBack" title="Back 1 hour">−1 h</button><button class="lvb" id="lvFwd" title="Forward 1 hour">+1 h</button>
      <label class="lvl">Speed <select id="lvSpd">${LV_SPEEDS.map(s=>`<option value="${s[1]}">${s[0]}</option>`).join('')}</select></label>
      <label class="lvl" title="Run 4× faster while nothing is happening (no draw-off, heat pumps off)"><input type="checkbox" id="lvSkip" checked> Skip idle</label>
      <span class="ld-title"><i class="ld-dot"></i><span id="lvState">PAUSED</span></span><span class="grow"></span>
      <button class="lvb" id="lvShower" title="Open a shower for 8 minutes at the current time">+ Shower</button><button class="lvb" id="lvTap" title="Open a kitchen tap for 5 minutes at the current time">+ Tap</button><button class="lvb" id="lvClear" title="Remove the extra draw-offs you added">Clear</button><button class="lvb x" id="lvClose" title="Close the simulation">✕</button></div>
    <div class="ld-r2"><b>Scenario</b>
      <label class="lvl">Climate <select id="lvClim">${Object.keys(LV_CLIMATES).map(k=>`<option value="${k}">${LV_CLIMATES[k].n}</option>`).join('')}</select></label>
      <label class="lvl" title="Run several days: the weather changes from day to day. Results go in a summary with a daily table">Period <select id="lvPer">${LV_PERIODS.map(([n,t])=>`<option value="${n}">${t}</option>`).join('')}</select></label><span id="lvPerBar" class="small muted"></span>
      <label class="lvl">Set <input type="number" id="lvSp" min="45" max="65" step="1"> °C</label>
      <label class="lvl">Use <input type="range" id="lvDem" min=".5" max="2" step=".25" style="width:70px" title="Hot-water demand multiplier"> <output id="lvDemV"></output></label>
      <span id="lvChSel" style="display:none"></span>
      <span class="lvsys" id="lvSys" title="Read from the drawing. Select a part and edit its rating in the Inspect panel."></span><select id="lvExp" title="Save the day as a CSV table or a PNG of the schematic and charts, or print the 24 h summary" style="width:84px"><option value="">Export…</option><option value="csv">CSV table</option><option value="png">PNG image</option><option value="print">Print summary</option></select></div>
    <div class="ld-body"><div class="ld-charts" id="lvChWrap"><canvas id="lvChart"></canvas></div><div class="ld-kpis" id="lvKpis"></div></div>`;
  // Share the entire workspace width with charts, independent of the two panel widths.
  $('main').appendChild(d);
  const clock=document.createElement('div'); clock.id='liveClock'; clock.innerHTML=`<div class="lc-top"><span id="lcIcon">☀</span><span id="lcTime">00:00</span></div><div class="lc-sub" id="lcSub"></div><div class="lc-bar"><i id="lcMark"></i></div><div class="lc-warn" id="lcWarn"></div>`; $('#center').appendChild(clock);
  // wiring
  $('#lvPlay').onclick=liveToggle; $('#lvRestart').onclick=()=>{LIVE.t=0;LIVE.summaryShown=false;hideSum();liveRender();};
  $('#lvBack').onclick=()=>{LIVE.t=Math.max(0,LIVE.t-60);liveRender();}; $('#lvFwd').onclick=()=>{LIVE.t=Math.min(1439.99,LIVE.t+60);liveRender();};
  $('#lvSpd').onchange=e=>{LIVE.spd=+e.target.value;}; $('#lvSkip').onchange=e=>{LIVE.skip=e.target.checked;};
  $('#lvShower').onclick=()=>liveExtra('shower',8); $('#lvTap').onclick=()=>liveExtra('basin',5); $('#lvClear').onclick=()=>{LIVE.extra=[];liveRecompute();toast('Extra draw-offs cleared',true);};
  $('#lvExp').onchange=e=>{const v=e.target.value; e.target.value=''; ({csv:liveCsv,png:livePng,print:livePrint})[v]();};
  $('#lvClose').onclick=()=>liveStop();
  $('#lvFold').onclick=()=>liveFold();
  // drag the top edge to make the dock taller or shorter (double-click: back to the default height)
  const gr=$('#lvGrip'); let gy=null;
  const setH=h=>{const c=$('#center').getBoundingClientRect(); document.documentElement.style.setProperty('--dock-h',Math.round(Math.max(120,Math.min(c.height-110,h)))+'px');};
  gr.addEventListener('pointerdown',e=>{if(d.classList.contains('fold'))return; gy=e.clientY; gr.setPointerCapture(e.pointerId); e.preventDefault();});
  gr.addEventListener('pointermove',e=>{if(gy===null)return; setH($('#center').getBoundingClientRect().bottom-e.clientY);});
  const gend=()=>{if(gy===null)return; gy=null; fitView2D(); if(LIVE.tr){liveBuildCharts();liveChartFrame();}};
  gr.addEventListener('pointerup',gend); gr.addEventListener('pointercancel',gend);
  gr.addEventListener('dblclick',()=>{document.documentElement.style.removeProperty('--dock-h'); setTimeout(()=>{fitView2D(); if(LIVE.tr){liveBuildCharts();liveChartFrame();}},40);});
  const bind=(id,key,conv)=>{$(id).addEventListener('change',e=>{LIVE.params[key]=conv(e.target.value);liveRecompute();});};
  bind('#lvClim','climate',v=>{LIVE.dayOff=0;LIVE.iceAt=null;return v;}); bind('#lvSp','sp',v=>Math.max(45,Math.min(65,+v||55)));
  $('#lvDem').addEventListener('input',e=>{LIVE.params.dem=+e.target.value;$('#lvDemV').textContent='×'+(+e.target.value).toFixed(2).replace(/0$/,'');});
  $('#lvDem').addEventListener('change',()=>liveRecompute());
  const cv=$('#lvChart'); let drag=false,sx=0; const seek=e=>{const r=cv.getBoundingClientRect(),W=r.width,ml=44,mr=8;LIVE.t=Math.max(0,Math.min(1439.99,(e.clientX-r.left-ml)/(W-ml-mr)*1440));hideSum();liveRender();};
  cv.addEventListener('pointerdown',e=>{drag=true;sx=e.clientX;cv.setPointerCapture(e.pointerId);if(e.pointerType!=='touch')seek(e);}); cv.addEventListener('pointermove',e=>{if(drag&&(e.pointerType!=='touch'||Math.abs(e.clientX-sx)>8))seek(e);}); cv.addEventListener('pointerup',e=>{if(drag&&e.pointerType==='touch')seek(e); drag=false;}); cv.addEventListener('pointercancel',()=>{drag=false;});   // touch: vertical swipes scroll the charts (pan-y), a tap or horizontal drag scrubs
  new ResizeObserver(()=>{if(LIVE.on&&LIVE.tr){liveBuildCharts();liveChartFrame();}}).observe($('#lvChWrap'));
  // kpi tiles
  const K=[['kOut','Outdoor air','°C'],['kHp','Heat sources',''],['kQ','Heat output','kW'],['kP','Electric input','kW'],['kF','Fuel input','kW'],['kCop','COP now',''],['kTop','Tank top','°C'],['kMid','Stored heat',''],['kBot','Tank bottom','°C'],['kFl','Tap flow','L/min'],['kE','Electricity today','kWh'],['kFu','Fuel today','kWh'],['kSpf','Daily COP so far',''],['kV','Tap water used','L']];
  LV_TILES.forEach(t=>K.push([t.id,t.label,t.unit]));   // electricity tiles come from the registry; each shows only when its part is in the drawing
  const elec=new Set(LV_TILES.map(t=>t.id)),grp=Object.fromEntries(LV_TILES.map(t=>[t.id,t.group]));
  $('#lvKpis').innerHTML=K.map(k=>`<div class="kpi${elec.has(k[0])?'':' hw'}" id="${k[0]}"${grp[k[0]]?` data-grp="${grp[k[0]]}" style="order:${LV_GROUPS.indexOf(grp[k[0]])+1}"`:''}><div class="kl">${k[1]}</div><div class="kv2"><b>–</b><small>${k[2]}</small></div><div class="ks"></div></div>`).join('');
  ['lvSp','lvDem'].forEach(id=>{const l=$('#'+id).closest('label'); if(l) l.classList.add('hw');}); ['lvShower','lvTap','lvClear'].forEach(id=>$('#'+id).classList.add('hw'));
  return d;
}
function liveSystemLabel(){
  const e=$('#lvSys'),M=LIVE.model; if(!e||!M) return; const pl=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
  if(M.power){ const c=M.cool||{loops:[],comps:[]},nc=c.loops.reduce((a,L)=>a+L.chillers.length,0);
    e.textContent=[M.nets.length?`${lvf(M.nets.reduce((a,n)=>a+n.kwp,0),1)} kWp PV  |  battery ${lvf(M.nets.reduce((a,n)=>a+n.batKwh,0),1)} kWh  |  grid ${M.nets.some(n=>n.grid)?'connected':'none'}`:'',
      nc?pl(nc,'chiller'):'',c.comps.length?pl(c.comps.length,'air system'):'','browser engine'].filter(Boolean).join('  |  '); return; }
  e.textContent=`${pl(M.hps.length,'heat pump')} · ${lvf(M.hps.reduce((a,h)=>a+h.cap,0),1)} kW  |  ${pl(M.tanks.length,'cylinder')} · ${lvf(M.tanks.reduce((a,t)=>a+t.kwh,0),1)} kWh  |  ${pl(M.taps.length,'tap')}  |  ${LIVE.engine==='python'?'Python engine':'browser engine'}`;
}
function lvSet(id,v,sub,col){const e=$('#'+id); if(!e)return; e.querySelector('b').textContent=v; e.querySelector('.ks').textContent=sub||''; e.querySelector('b').style.color=col||'';}
function liveKpis(st){
  const M=LIVE.model,N=LIVE.N,Tm=LV_CLIMATES[LIVE.params.climate].tm,flow=st.tp.reduce((a,x)=>a+x.fl,0),nH=st.hp.length;
  const on=st.hp.filter(h=>h.on).length,heating=st.hp.filter((h,k)=>h.on&&!h.def&&!M.hps[k].boiler),defr=st.hp.some(h=>h.def),sumQ=heating.reduce((a,h)=>a+h.q,0);
  lvSet('kOut',lvf(st.tout));
  lvSet('kHp',nH===1?(defr?'DEFROST':on?'HEATING':'STANDBY'):(on?`${on} of ${nH} ON`:'STANDBY'),`${st.starts} start${st.starts===1?'':'s'} today`,defr?'#d98a00':on?'#1a9a4a':'#6b7686');
  ['kTop','kMid','kBot','kFl','kV'].forEach(id=>{const e=$('#'+id); if(e) e.style.display=M.tanks.length?'':'none';});      // a heating-only system has no cylinder
  const hasB=M.hps.some(h=>h.boiler),hasH=M.hps.some(h=>!h.boiler); ['kF','kFu'].forEach(id=>{const e=$('#'+id); if(e) e.style.display=hasB?'':'none';}); ['kCop','kSpf'].forEach(id=>{const e=$('#'+id); if(e) e.style.display=hasH?'':'none';});
  lvSet('kF',lvf(st.fk,1),st.fk>0?`${lvf(st.q-st.hp.reduce((a,h,k)=>a+(M.hps[k].boiler?0:h.q),0),1)} kW heat from the boiler`:'boiler off');
  lvSet('kFu',lvf(st.fuel,1),'fuel burnt so far');
  lvSet('kQ',lvf(st.q),`rated ${lvf(M.hps.reduce((a,h)=>a+h.cap,0),1)} kW${hasH&&!hasB?' at 7 °C air':''}`);
  lvSet('kP',lvf(st.p,2),[st.pw>0?`pumps ${lvf(st.pw*1000,0)} W`:'',st.sb>0?`standby ${lvf(st.sb*1000,0)} W`:''].filter(Boolean).join(' · '));
  lvSet('kCop',sumQ>0?lvf(heating.reduce((a,h)=>a+h.cop*h.q,0)/sumQ):'–',sumQ>0?'Carnot-based':'');
  const mid=Math.floor(N/2),sub=M.tanks.length>1?`avg of ${M.tanks.length} cylinders`:'';
  lvSet('kTop',lvf(st.store[N-1]),sub,lvTcol(st.store[N-1])); {const tot=M.tanks.reduce((a,_,ti)=>{const x=lvStore(M,st,ti);return {kwh:a.kwh+x.kwh,cap:a.cap+x.cap};},{kwh:0,cap:0}),pc=tot.cap>0?tot.kwh/tot.cap*100:0;
    lvSet('kMid',lvf(pc,0)+' %',`${lvf(tot.kwh,1)} / ${lvf(tot.cap,1)} kWh`,lvSocCol(pc));} lvSet('kBot',lvf(st.store[0]),'',lvTcol(st.store[0]));
  const td=st.tp.reduce((a,x)=>a+x.fl*x.td,0)/(flow||1);
  lvSet('kFl',lvf(flow),flow>0?`delivered ${lvf(td)} °C`:'no draw-off',lvLuke(st)?'#c0281c':'');
  lvSet('kE',lvf(st.eel,2),'since 00:00'); lvSet('kSpf',st.eel>0.01?lvf((st.qc-st.qb)/st.eel,2):'–',`${lvf(st.qc-st.qb,1)} kWh heat`); lvSet('kV',lvf(st.vt,0),`mains ${lvf(Tm,0)} °C`);
}
/* Tiles for the electricity side, one registry entry per part type: group = its role family (LV_GROUPS), show(M,P) = is the part in the drawing,
   update(M,P,i) = fill the tile for minute i through lvSet. A new part type adds an entry here, not code in the dock. */
const LV_GROUPS=['sources','storage','converters','distribution','loads'];
const LV_TILES=[
  {id:'kPv',group:'sources',label:'Solar output',unit:'kW',show:(M,P)=>!!P&&M.nets.length>0,
   update:(M,P,i)=>lvSet('kPv',lvf(P.g[i],2),`wired load ${lvf(P.l[i],2)} kW`,P.g[i]>0?'#d98a00':'')},
  {id:'kBat',group:'storage',label:'Battery',unit:'',show:(M,P)=>!!P&&M.nets.length>0,
   update:(M,P,i)=>{ if(P.cap>0){const pc=P.s[i]/P.cap*100; lvSet('kBat',lvf(pc,0)+' %',P.c[i]>0.005?`charging ${lvf(P.c[i],2)} kW`:P.d[i]>0.005?`discharging ${lvf(P.d[i],2)} kW`:`${lvf(P.s[i],1)} / ${lvf(P.cap,1)} kWh`,lvSocCol(pc));}
     else lvSet('kBat','–','no battery'); }},
  {id:'kGrid',group:'sources',label:'Grid',unit:'kW',show:(M,P)=>!!P&&M.nets.length>0,
   update:(M,P,i)=>{ const net=P.i[i]-P.e[i],lim=k=>M.nets.reduce((a,n)=>a+(n.grid?n[k]:0),0);
     if(P.u[i]>0.005) lvSet('kGrid',lvf(P.u[i],2),P.ug[i]>0.005?`unserved — import capacity ${lvf(lim('impKw'),1)} kW reached`:'unserved — no grid wired','#c0281c');
     else if(P.x[i]>0.005) lvSet('kGrid',lvf(P.x[i],2),P.xg[i]>0.005?`PV lost — export limit ${lvf(lim('expKw'),1)} kW reached`:'PV lost — no grid wired','#c0281c');
     else lvSet('kGrid',lvf(Math.abs(net),2),net>0.005?`importing · ${lvf(P.pb[i],2)} / kWh`:net<-0.005?`exporting · ${lvf(P.ps[i],2)} / kWh`:'idle',net>0.005?'#c0281c':net<-0.005?'#1a9a4a':''); }},
  {id:'kConv',group:'converters',label:'Converter losses',unit:'W',show:(M,P)=>!!P&&M.nets.some(n=>n.nodes.some(q=>(q.r==='inv'||q.r==='rect')&&q.act)),
   update:(M,P,i)=>{ let tot=0; for(let m=0;m<=i;m++) tot+=P.cv[m]/60; 
     lvSet('kConv',lvf(P.cv[i]*1000,0),`${lvf(tot,2)} kWh so far`,P.cv[i]>0.0005?'#c0281c':''); }}
];
function livePvKpis(){
  const M=LIVE.model,P=LIVE.pv,on=!!M,i=Math.min(1439,Math.max(0,Math.floor(LIVE.t)));
  LV_TILES.forEach(t=>{const e=$('#'+t.id),v=on&&t.show(M,P); if(e) e.style.display=v?'':'none'; if(v) t.update(M,P,i);});
}
function liveClockCard(st){
  const h=(LIVE.t/60)%24,day=h>=7&&h<18.5;
  $('#lcIcon').textContent=h>=6&&h<8?'🌅':h>=17.5&&h<20?'🌇':day?'☀️':'🌙'; $('#lcTime').textContent=lvClock(LIVE.t);
  $('#lcSub').innerHTML=`Outdoor <b style="--outdoor-color:${lvTcol(Math.max(8,st.tout+8))}">${lvf(st.tout)} °C</b> · ${LIVE.playing?'running':'paused'}`;
  $('#lcMark').style.left=(LIVE.t/1440*100)+'%';
  const lw=lvLuke(st),def=st.hp.some(h=>h.def),wn=(LIVE.model.warns||[])[0]; $('#lcWarn').textContent=wn?'⚠ '+wn:lw?'⚠ Lukewarm water — tank depleted':def?'❄ Defrost cycle':''; $('#lcWarn').style.display=(lw||def||wn)?'block':'none';
  $('#lvState').textContent=LIVE.playing?'LIVE':'PAUSED';
  $('#lvPlay').textContent=LIVE.playing?'⏸ Pause':(LIVE.t>=1439?'↻ Replay':'▶ Play');
  const lb=$('#btnLive'); if(lb){lb.classList.toggle('run',!!LIVE.playing); lb.title=LIVE.playing?'The simulation is running. Click to close it':'The simulation is paused. Press Play in the dock to run it, or click here to close it';}
}
/* charts */
function liveBuildCharts(){
  const wrap=$('#lvChWrap'),cv=$('#lvChart'),M=LIVE.model; if(!wrap||!LIVE.tr||!M) return; lvChartPicker(); const W=wrap.clientWidth,H0=wrap.clientHeight; if(W<50||H0<50) return; const H=Math.max(H0,lvCharts().length*LV_MINPANE+22+(lvCharts().length-1)*6);   /* many plots: each keeps a readable height and the dock scrolls */ const dpr=window.devicePixelRatio||1;
  cv.width=W*dpr;cv.height=H*dpr;cv.style.width=W+'px';cv.style.height=H+'px';
  const b=document.createElement('canvas'); b.width=W*dpr;b.height=H*dpr; const x=b.getContext('2d'); x.scale(dpr,dpr); LIVE.base=b; LIVE.cw=W;LIVE.ch=H;
  lvDrawCharts(x,W,H);
}
/* Charts, one registry entry per chart (a part brings its plots with it): group = role family, show(M,P) = is the part in the drawing,
   draw(c) paints one pane (c.x canvas, c.p {y0,h}, c.X minute->px, c.area/line/axis/leg helpers). Any mix works: a heat pump with PV and a battery
   shows both sets. The user adds or drops a plot in the "Plots" picker (LIVE.hide holds the ids switched off). */
const LV_MINPANE=64,LV_HP=(M)=>M.hps.length>0;
const LV_CHARTS=[
  {id:'hTemp',group:'sources',title:'Tank & air  °C',label:'Tank and air temperatures',show:(M)=>M.hps.length>0&&lvVis('tank').length>0,
   draw:c=>{const {x,p,M,tr,P,N}=c,Y=T=>p.y0+p.h*(1-T/70),tk=lvVis('tank'); c.axis(Y,70,[0,35,70]);
     x.setLineDash([4,3]);x.strokeStyle='#9aa7ba';x.beginPath();x.moveTo(c.ml,Y(P.sp));x.lineTo(c.ml+c.pw,Y(P.sp));x.stroke();x.setLineDash([1.5,3]);x.beginPath();x.moveTo(c.ml,Y(P.sp-M.tanks[0].hys));x.lineTo(c.ml+c.pw,Y(P.sp-M.tanks[0].hys));x.stroke();x.setLineDash([]);
     const ln=(get,col,w,d)=>c.line(tr.map(get),Y,col,w,d); ln(r=>r.tout,'#8ea0b8',1.2);
     if(tk.length===1){const ti=tk[0].k; ln(r=>r.tk[ti][0],'#2b6fd6',1.5);ln(r=>r.tk[ti][Math.floor(N/2)],'#f0932b',1.5);ln(r=>r.tk[ti][N-1],'#d6402b',1.8);
       c.leg([['top','#d6402b'],['mid','#f0932b'],['bottom','#2b6fd6'],['air','#8ea0b8']],104);}
     else{tk.forEach((q,j)=>c.line(tr.map(r=>r.tk[q.k][N-1]),Y,lvCol(q.i),lvW(j))); c.leg([...tk.map(q=>[q.name+' top',lvCol(q.i)]),['air','#8ea0b8']],104);}
     x.fillStyle='#9aa7ba';x.textAlign='right';x.fillText('set-point',c.ml+c.pw-4,Y(P.sp)-5);}},
  {id:'hStore',group:'storage',title:'Stored heat  %',label:'Stored heat',show:(M)=>M.hps.length>0&&lvVis('tank').length>0,
   draw:c=>{const {x,p,M,tr}=c,Y=v=>p.y0+p.h*(1-v/100),tk=lvVis('tank'); c.axis(Y,100,[0,50,100]);
     x.strokeStyle='#e3e8ef';x.lineWidth=1;x.beginPath();x.moveTo(c.ml,Y(50)+.5);x.lineTo(c.ml+c.pw,Y(50)+.5);x.stroke();
     const soc=q=>tr.map(r=>{const o=lvStore(M,r,q.k);return Math.min(100,o.kwh/o.cap*100);});
     if(tk.length===1) c.area(soc(tk[0]),Y,'rgba(26,154,74,.22)','#1a9a4a'); else {tk.forEach((q,j)=>c.line(soc(q),Y,lvCol(q.i),lvW(j))); c.leg(tk.map(q=>[q.name,lvCol(q.i)]));}}},
  {id:'hHp',group:'sources',title:'Heat sources  kW',label:'Heat source output',show:(M)=>M.hps.length>0&&lvVis('hp').length>0,
   draw:c=>{const {x,p,M,tr}=c,hs=lvVis('hp'),top=Math.max(6,Math.ceil(hs.reduce((a,q)=>a+M.hps[q.k].cap,0)*1.4)),Y=v=>p.y0+p.h*(1-v/top); c.axis(Y,top);
     if(hs.length===1){const k=hs[0].k; c.area(tr.map(r=>r.hp[k].q),Y,'rgba(240,147,43,.38)','#e07c10'); c.line(tr.map(r=>r.hp[k].p),Y,'#173b72'); c.leg([['thermal','#e07c10'],['electric','#173b72'],['defrost','#d98a00']],112);}
     else{hs.forEach((q,j)=>{c.line(tr.map(r=>r.hp[q.k].q),Y,lvCol(q.i),lvW(j)); c.line(tr.map(r=>r.hp[q.k].p),Y,lvCol(q.i),1.1,[3,2]);}); c.leg([...hs.map(q=>[q.name,lvCol(q.i)]),['dashed = electric','#556']],112);}
     x.fillStyle='#d98a00';tr.forEach((r,i)=>{if(hs.some(q=>r.hp[q.k].def))x.fillRect(c.X(i)-.5,p.y0+p.h-4,Math.max(1.5,c.pw/1440),4);});}},
  {id:'hTap',group:'loads',title:'Tap flow  L/min',label:'Tap flow',show:(M)=>M.hps.length>0&&M.taps.length>0,
   draw:c=>{const {x,p,M,tr}=c,peak=Math.max(15,...tr.map(r=>r.tp.reduce((a,t)=>a+t.fl,0))),Y=v=>p.y0+p.h*(1-v/peak); c.axis(Y,peak); const bw=Math.max(1,c.pw/1440+.3);
     tr.forEach((r,i)=>{let acc=0;r.tp.forEach((t,j)=>{if(t.fl>0){x.fillStyle=lvOut(M.taps[j].kind).col;x.fillRect(c.X(i),Y(acc+t.fl),bw,Y(acc)-Y(acc+t.fl));acc+=t.fl;}});});
     c.leg([...new Set(M.taps.map(t=>t.kind))].map(k=>{const o=lvOut(k);return [o.name,o.col];}),112);}},
  {id:'hHeat',group:'loads',title:'Heating and hot water  kW',label:'Heating and hot water',show:(M)=>M.hps.length>0&&!!M.circs&&M.circs.length>0,
   draw:c=>{const {x,p,tr}=c,sh=tr.map(r=>r.qsh),dw=tr.map(r=>r.qdw),dm=tr.map(r=>r.sh.reduce((a,q)=>a+q.d,0)),top=Math.max(2,Math.ceil(Math.max(...tr.map((r,i)=>sh[i]+dw[i]),...dm)*1.15)),Y=v=>p.y0+p.h*(1-v/top); c.axis(Y,top);
     c.area(tr.map((r,i)=>sh[i]+dw[i]),Y,'rgba(224,124,16,.42)','#e07c10'); c.area(dw,Y,'rgba(43,111,214,.45)','#2b6fd6'); c.line(dm,Y,'#173b72',1.3,[4,3]);
     c.leg([['hot water','#2b6fd6'],['space heating','#e07c10'],['building asks','#173b72']],150);}},
  {id:'hCurve',group:'loads',title:'Flow temperature  °C',label:'Heat curve: flow and outdoor temperature',show:(M)=>M.hps.length>0&&!!M.circs&&M.circs.length>0,
   draw:c=>{const {p,M,tr}=c,Y=T=>p.y0+p.h*(1-(T+10)/80); c.axis(Y,70,[-10,20,50,70]); c.line(tr.map(r=>r.tout),Y,'#8ea0b8',1.2);
     M.circs.forEach((q,j)=>c.line(tr.map(r=>r.sh[j].T),Y,lvCol(j),lvW(j))); c.leg([['outdoor','#8ea0b8'],...M.circs.map((q,j)=>[q.u.name+' flow',lvCol(j)])],128);}},
  {id:'cSolar',group:'sources',title:'Solar and use  kW',label:'Solar and use',show:(M,P)=>!!P&&M.nets.length>0&&lvVis('pv').length>0,
   draw:c=>{const P=LIVE.pv,pv=lvVis('pv'),ser=pv.map(q=>P.pv[q.id]),top=Math.max(2,Math.ceil(Math.max(...ser.flat(),...P.l)*1.15)),Y=v=>c.p.y0+c.p.h*(1-v/top); c.axis(Y,top);
     if(pv.length===1){c.area(ser[0],Y,'rgba(240,170,20,.38)','#d98a00'); c.line(P.l,Y,'#173b72'); c.leg([['solar','#d98a00'],['use','#173b72']]);}
     else{pv.forEach((q,j)=>c.line(ser[j],Y,lvCol(q.i),lvW(j))); c.line(P.l,Y,'#173b72',1.6); c.leg([...pv.map(q=>[q.name,lvCol(q.i)]),['use','#173b72']]);}}},
  {id:'cBat',group:'storage',title:()=>lvVis('bat').length>1?'Battery charge  kWh':'Battery charge  %',label:'Battery charge',show:(M,P)=>!!P&&M.nets.length>0&&(lvParts('bat').length===0||lvVis('bat').length>0),
   draw:c=>{const P=LIVE.pv,bt=lvVis('bat'),multi=bt.length>1;      // several batteries: kWh, because they share one charge level and would sit on the same % line
     const top=multi?Math.max(1,Math.ceil(Math.max(...bt.map(q=>P.bat[q.id].cap))*1.1)):100,Y=v=>c.p.y0+c.p.h*(1-v/top); c.axis(Y,top,multi?undefined:[0,50,100]);
     const soc=q=>{const b=P.bat[q.id];return multi?b.s:b.s.map(v=>b.cap>0?v/b.cap*100:0);};
     if(!bt.length){c.x.fillStyle='#9aa7ba';c.x.textAlign='center';c.x.fillText('no battery',c.ml+c.pw/2,c.p.y0+c.p.h/2);}
     else if(!multi) c.area(soc(bt[0]),Y,'rgba(26,154,74,.22)','#1a9a4a');
     else {bt.forEach((q,j)=>{c.line(Array(1440).fill(P.bat[q.id].cap),Y,lvCol(q.i),1,[2,3]); c.line(soc(q),Y,lvCol(q.i),lvW(j));}); c.leg(bt.map(q=>[`${q.name} (${lvf(P.bat[q.id].cap,1)} kWh)`,lvCol(q.i)]));}}},
  {id:'cGrid',group:'sources',title:'Grid  kW',label:'Grid import and export',show:(M,P)=>!!P&&M.nets.length>0,
   draw:c=>{const P=LIVE.pv,top=Math.max(1,Math.ceil(Math.max(...P.i,...P.e,...P.u,...P.x)*1.15)),Y=v=>c.p.y0+c.p.h*(1-v/top); c.axis(Y,top);
     c.area(P.i,Y,'rgba(192,40,28,.30)','#c0281c'); c.area(P.e,Y,'rgba(26,154,74,.30)','#1a9a4a');
     c.x.fillStyle='rgba(192,40,28,.9)';P.u.forEach((v,i)=>{if(v>.005)c.x.fillRect(c.X(i)-.5,c.p.y0+c.p.h-4,Math.max(1.5,c.pw/1440),4);}); c.leg([['import','#c0281c'],['export','#1a9a4a']]);}},
  {id:'cConv',group:'converters',title:'Converter losses  W',label:'Converter losses',show:(M,P)=>!!P&&M.nets.some(n=>n.nodes.some(q=>(q.r==='inv'||q.r==='rect')&&q.act)),
   draw:c=>{const P=LIVE.pv,w=P.cv.map(v=>v*1000),top=Math.max(10,Math.ceil(Math.max(...w)*1.15)),Y=v=>c.p.y0+c.p.h*(1-v/top); c.axis(Y,top);
     c.area(w,Y,'rgba(192,40,28,.22)','#c0281c'); c.leg([['loss','#c0281c']]);}}
];
const lvW=j=>Math.max(1.2,3.2-.9*j);      // the first of several lines is the thickest, so two identical lines both stay visible
const lvCol=i=>['#e07c10','#2b6fd6','#1a9a4a','#8e44ad','#c0281c','#0e9aa7','#b8860b','#6b7385'][i%8];      // one colour per part of a kind, so two sources of the same type tell apart
const LV_KINDS={hp:'heat source',tank:'cylinder',pv:'solar array',bat:'battery'};
/* the parts of one kind in the running system: {id,name,k = index in the model,i = number within its kind (its colour)} */
function lvParts(kind){const M=LIVE.model; if(!M) return []; const nm=id=>{const u=unit(id);return u?u.name:id;};
  if(kind==='hp') return M.hps.map((h,k)=>({id:h.id,name:nm(h.id),k,i:k}));
  if(kind==='tank') return M.tanks.map((t,k)=>({id:t.id,name:nm(t.id),k,i:k}));
  const r=kind==='pv'?'gen':'batt',o=[]; (M.nets||[]).forEach(N=>N.nodes.forEach(n=>{if(n.r===r) o.push({id:n.id,name:nm(n.id),k:o.length,i:o.length});})); return o;}
const lvShown=id=>{const u=unit(id); return !(u&&u.s&&u.s.plot===false);};      // the "Show in the live charts" tick of the part (Inspect panel), saved with the drawing
const lvVis=kind=>lvParts(kind).filter(q=>lvShown(q.id));
const lvAvail=()=>LIVE.model?LV_CHARTS.filter(t=>t.show(LIVE.model,LIVE.pv)):[];
const lvCharts=()=>lvAvail().filter(t=>!(LIVE.hide||{})[t.id]);
function lvChartPicker(){
  const e=$('#lvChSel'); if(!e) return; const all=lvAvail(),parts=Object.keys(LV_KINDS).flatMap(k=>lvParts(k).map(q=>({...q,kind:k})));
  e.style.display=(all.length>1||parts.length>1)?'':'none'; if(all.length<2&&parts.length<2){e.innerHTML='';return;}
  const open=e.querySelector('details')&&e.querySelector('details').open,hid=LIVE.hide||{},nOn=all.filter(t=>!hid[t.id]).length;
  const chk=(attr,id,on,txt,grp)=>`<label${grp?` data-grp="${grp}"`:''}><input type="checkbox" ${attr}="${id}"${on?' checked':''}> ${txt}</label>`;
  e.innerHTML=`<details${open?' open':''}><summary title="Add or drop a plot or a part">Plots · ${nOn} of ${all.length}</summary><div class="pl">`+
    `<b>Plots</b>`+all.map(t=>chk('data-ch',t.id,!hid[t.id],t.label,t.group)).join('')+
    (parts.length>1?`<b>Parts</b>`+parts.map(q=>chk('data-pt',q.id,lvShown(q.id),`${q.name} <small>${LV_KINDS[q.kind]}</small>`)).join(''):'')+'</div></details>';
  const dt=e.querySelector('details'),place=()=>{const r=dt.querySelector('summary').getBoundingClientRect(),l=dt.querySelector('.pl'); l.style.left=Math.max(4,Math.min(r.left,innerWidth-l.offsetWidth-4))+'px'; l.style.top=(r.bottom+4)+'px';};      // fixed, so the dock's rows cannot clip it
  dt.addEventListener('toggle',()=>{if(dt.open)place();}); if(dt.open)place();
  if(!LIVE.pickerOut){LIVE.pickerOut=true; document.addEventListener('pointerdown',ev=>{const d=document.querySelector('#lvChSel details'); if(d&&d.open&&!d.contains(ev.target))d.open=false;});}
  const redo=()=>{lvChartPicker();liveBuildCharts();liveChartFrame();};
  e.querySelectorAll('input[data-ch]').forEach(i=>i.onchange=()=>{LIVE.hide=LIVE.hide||{};if(i.checked)delete LIVE.hide[i.dataset.ch];else LIVE.hide[i.dataset.ch]=1; if(!lvCharts().length){delete LIVE.hide[i.dataset.ch];} redo();});
  e.querySelectorAll('input[data-pt]').forEach(i=>i.onchange=()=>{const u=unit(i.dataset.pt); if(!u) return; u.s=u.s||{}; const was=u.s.plot; u.s.plot=i.checked; if(!lvCharts().length){u.s.plot=was; lvChartPicker(); return;} changed();});      // the same flag as the Inspect tick
}
function lvDrawCharts(x,W,H){
  const list=lvCharts(),n=list.length; if(!n) return;
  const ml=44,mr=8,pw=W-ml-mr,X=m=>ml+m/1440*pw,mt=6,mb=16,gap=6,ph=(H-mt-mb-(n-1)*gap)/n,pane=i=>({y0:mt+i*(ph+gap),h:ph});
  x.font='10px Inter,Arial,sans-serif'; x.textBaseline='middle';
  list.forEach((_,i)=>{const p=pane(i);x.fillStyle='#fafbfd';x.fillRect(ml,p.y0,pw,p.h);x.strokeStyle='#e3e8ef';x.lineWidth=1;for(let h=0;h<=24;h+=3){x.beginPath();x.moveTo(X(h*60)+.5,p.y0);x.lineTo(X(h*60)+.5,p.y0+p.h);x.stroke();}x.strokeStyle='#c9d2de';x.strokeRect(ml+.5,p.y0+.5,pw,p.h);});
  x.fillStyle='#667';x.textAlign='center';for(let h=0;h<=24;h+=3){x.fillText(String(h).padStart(2,'0'),X(h*60),H-7);}
  list.forEach((t,i)=>{const p=pane(i);
    const c={x,p,ml,pw,X,M:LIVE.model,tr:LIVE.tr,P:LIVE.params,N:LIVE.N,
      area:(arr,Y,col,line)=>{x.fillStyle=col;x.beginPath();x.moveTo(X(0),Y(0));arr.forEach((v,k)=>x.lineTo(X(k),Y(v)));x.lineTo(X(1439),Y(0));x.closePath();x.fill();if(line)c.line(arr,Y,line);},
      line:(arr,Y,col,w,dash)=>{x.strokeStyle=col;x.lineWidth=w||1.3;x.setLineDash(dash||[]);x.beginPath();arr.forEach((v,k)=>{k?x.lineTo(X(k),Y(v)):x.moveTo(X(k),Y(v));});x.stroke();x.setLineDash([]);},
      axis:(Y,top,ticks)=>{x.textAlign='right';(ticks||[0,top/2,top]).forEach(v=>{x.fillStyle='#778';x.fillText(Math.round(v*10)/10,ml-5,Y(v));});},
      leg:(set,off)=>{x.font='10px Inter,Arial,sans-serif';x.textAlign='left';let lx=ml+(off||118);set.forEach(([tx,col])=>{if(lx+tx.length*6+13>W-mr)return;x.fillStyle=col;x.fillRect(lx,p.y0+5,10,3);x.fillStyle='#556';x.fillText(tx,lx+13,p.y0+9);lx+=tx.length*6+28;});}};
    t.draw(c); x.textAlign='left';x.font='bold 10px Inter,Arial,sans-serif';x.fillStyle='#173b72';x.fillText(typeof t.title==='function'?t.title():t.title,ml+6,p.y0+9);});
}
function liveChartFrame(){
  const cv=$('#lvChart'); if(!cv||!LIVE.base) return; const c=cv.getContext('2d'),dpr=window.devicePixelRatio||1,W=LIVE.cw,H=LIVE.ch;
  c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,cv.width,cv.height);c.drawImage(LIVE.base,0,0);c.setTransform(dpr,0,0,dpr,0,0);
  const ml=44,mr=8,pw=W-ml-mr,xc=ml+LIVE.t/1440*pw;
  c.fillStyle='rgba(255,255,255,.74)';c.fillRect(xc,3,ml+pw-xc+1,H-18);
  c.strokeStyle='#173b72';c.lineWidth=1.4;c.beginPath();c.moveTo(xc,2);c.lineTo(xc,H-16);c.stroke();
  c.font='bold 10px Inter,Arial,sans-serif'; const lab=lvClock(LIVE.t),w=c.measureText(lab).width+10;c.fillStyle='#173b72';const bx=Math.min(Math.max(xc-w/2,ml),ml+pw-w);c.fillRect(bx,H-15,w,14);c.fillStyle='#fff';c.textAlign='center';c.textBaseline='middle';c.fillText(lab,bx+w/2,H-8);
}

/* ---------------- control ---------------- */
/* open a tap of the given kind (the first one that is piped to a cylinder) for dur minutes, starting now */
function liveExtra(kind,dur){
  if(!LIVE.tr||!LIVE.model) return; const t=LIVE.model.taps.find(t=>t.kind===kind&&t.tank>=0);
  if(!t){toast(kind==='shower'?'No shower in the drawing — set a tap’s profile to Shower in the Inspect panel':'No kitchen tap piped to a cylinder');return;}
  LIVE.extra.push({s:Math.floor(LIVE.t),d:dur,tap:t.id}); liveRecompute(); toast(`${t.u.name} opened at ${lvClock(LIVE.t)} for ${dur} min`,true);
}
function liveSumEl(){let e=$('#liveSum');if(!e){e=document.createElement('div');e.id='liveSum';$('#center').appendChild(e);}return e;}
function hideSum(){const e=$('#liveSum');if(e)e.style.display='none';LIVE.summaryShown=false;}
function lvPvSummary(){
  const p=LIVE.pv&&LIVE.pv.sum; if(!p) return '';      // LIVE.model is already gone when the day ends, so this reads only LIVE.pv
  const bat=LIVE.pv.cap>0,pct=x=>lvf(x*100,0)+' %';
  return `<h3 style="margin-top:10px">Electricity networks · solar${bat?', battery':''} and grid</h3><div class="sg">
   <div><b>${lvf(p.gen,1)} kWh</b><span>PV generation</span></div><div><b>${pct(p.selfCons)}</b><span>self-consumption (PV used on site)</span></div><div><b>${pct(p.selfSuff)}</b><span>self-sufficiency (use covered by PV${bat?' and battery':''})</span></div>
   <div><b>${lvf(p.imp,1)} kWh</b><span>grid import</span></div><div><b>${lvf(p.exp,1)} kWh</b><span>grid export</span></div><div><b>${lvf(p.load,1)} kWh</b><span>wired use${bat?' · battery gave '+lvf(p.fromBat,1):''}</span></div>
   ${(p.cost>0||p.income>0)?`<div><b>${lvf(p.cost,2)}</b><span>cost of grid import${p.gridChg>0.005?' · '+lvf(p.chgCost,2)+' of it to charge the battery ('+lvf(p.gridChg,1)+' kWh)':''}</span></div><div><b>${lvf(p.income,2)}</b><span>income from grid export</span></div><div><b>${lvf(p.cost-p.income,2)}</b><span>net cost of the day${p.cost-p.income<0?' (a profit)':''}</span></div>`:''}
   ${p.convLoss>0.0005?`<div><b>${lvf(p.convLoss,2)} kWh</b><span>lost in converters</span></div>`:''}
   ${p.hp>0.001?`<div><b>${lvf(p.hpSolar,1)} of ${lvf(p.hp,1)} kWh</b><span>heat-pump and pump electricity from PV${bat?'/battery':''} (${pct(p.hpSolar/p.hp)})</span></div>`:''}</div>
   ${p.unserved>0.005?`<p class="lw">⚠ ${lvf(p.unserved,1)} kWh of use was not supplied: wire a grid connection to the network or raise its import capacity.</p>`:''}${p.curtailed>0.005?`<p class="lw">⚠ ${lvf(p.curtailed,1)} kWh of PV was lost: wire a grid connection, raise its export limit, or add a battery or a load.</p>`:''}`;
}
function lvSrcSummary(){ const g=(LIVE.sum&&LIVE.sum.gs)||[]; if(!g.length) return ''; const lim=Math.max(...g.map(x=>x.lim));
  return `<h3 style="margin-top:10px">Heat from the ground or water</h3><div class="sg"><div><b>${lvf(g.reduce((a,x)=>a+x.q,0),1)} kWh</b><span>taken by the heat pumps from a well, the sea or a ground loop</span></div></div>${lim?`<p class="lw">⚠ The well, sea intake or ground loop was at its limit for ${lim} min, so the heat pumps gave less heat: raise its largest heat output if yours can give more, or add another source.</p>`:''}`; }
function liveShowSummary(){
  const s=LIVE.sum,e=liveSumEl(); if(LIVE.summaryShown) return; e.classList.remove('wide');
  if(!s&&LIVE.powerOnly&&(LIVE.pv||LIVE.cx)){ LIVE.summaryShown=true; e.innerHTML=`<h3>Day complete · 24 h summary</h3>`+lvPvSummary().replace(/^<h3[^>]*>.*?<\/h3>/,'')+lvXSummary()+`<div class="sb"><button class="lvb pri" id="lsRe">↻ Run again</button><button class="lvb" id="lsX">Close</button></div>`; e.style.display='block'; $('#lsRe').onclick=()=>{hideSum();liveStart();}; $('#lsX').onclick=hideSum; return; }
  if(!s) return; LIVE.summaryShown=true;
  e.innerHTML=`<h3>Day complete · 24 h summary</h3><div class="sg">
   <div><b>${lvf(s.eel,1)} kWh</b><span>electricity · pumps ${lvf(s.eelPump,2)} · standby ${lvf(s.eelSb,2)}</span></div>${s.fuel>0?`<div><b>${lvf(s.fuel,1)} kWh</b><span>${s.dh?'heat from the network':'fuel (gas, oil or pellets)'} · boiler heat ${lvf(s.qb,1)} kWh · ${lvf(s.fuel>0?s.qb/s.fuel*100:0,0)} % efficient</span></div>`:''}<div><b>${lvf(s.qc,1)} kWh</b><span>heat to tank</span></div>${s.gasKwh>0?`<div><b>${lvf(s.gasCost,2)}</b><span>cost of gas · ${lvf(s.gasKwh,1)} kWh from the gas grid</span></div><div><b>${lvf(s.gasCo2,1)} kg</b><span>CO₂ from gas</span></div>`:''}${s.qc-s.qb>0?`<div><b>${lvf(s.spf,2)}</b><span>daily COP${s.qb>0?', heat pump heat':', whole system'}</span></div>`:''}
   <div><b>${lvf(s.vol,0)} L</b><span>tap water</span></div><div><b>${s.starts}</b><span>starts (compressor or burner)</span></div><div><b>${lvf(s.runH,1)} h</b><span>heat-source running time</span></div>
   ${s.qs>0.005?`<div><b>${lvf(s.qs,1)} kWh</b><span>solar collector heat (${lvf(s.qc>0?s.qs/s.qc*100:0,0)} % of the heat to the tank)</span></div><div><b>about ${lvf(s.solSavedH,1)} h</b><span>heat-pump running time it saved · pumps ran ${lvf(s.hpH,1)} h</span></div>`:''}<div><b>${lvf(s.loss,1)} kWh</b><span>tank losses</span></div><div><b>${s.minDel==null?'–':lvf(s.minDel,1)+' °C'}</b><span>coldest tap water</span></div><div><b>${lvf(s.toutMin,0)}…${lvf(s.toutMax,0)} °C</b><span>outdoor range</span></div></div>
   ${lvSrcSummary()}${lvIceSummary()}${lvNcSummary()}${lvPvSummary()}${lvXSummary()}
   ${s.limChg?`<p class="lw">⚠ A cylinder’s charge limit held the heat pumps back for ${s.limChg} min.</p>`:''}${s.limDis?`<p class="lw">⚠ A cylinder’s discharge limit cut tap flow for ${s.limDis} tap-minute${s.limDis===1?'':'s'}.</p>`:''}${s.luke?`<p class="lw">⚠ ${s.luke} tap-minute${s.luke===1?'':'s'} with lukewarm water — try a larger cylinder, a higher set-point or a bigger heat pump.</p>`:'<p class="ok">✔ Hot water available at every draw-off.</p>'}
   <div class="sb"><button class="lvb pri" id="lsRe">↻ Run again</button><button class="lvb" id="lsX">Close</button></div>`;
  e.style.display='block'; $('#lsRe').onclick=()=>{hideSum();liveStart();}; $('#lsX').onclick=hideSum;
}
function liveToggle(){
  if(!LIVE.on) return; if(LIVE.t>=1439){LIVE.t=0;hideSum();}
  LIVE.playing=!LIVE.playing; document.body.classList.toggle('lv-paused',!LIVE.playing); if(LIVE.playing)liveLoopStart(); liveRender();
}
function liveLoopStart(){ LIVE.last=performance.now(); document.body.classList.remove('lv-paused'); if(!LIVE.raf)LIVE.raf=requestAnimationFrame(liveTick); }
function liveTick(now){
  LIVE.raf=0; if(!LIVE.on||!LIVE.playing) return;
  const dt=Math.min(.1,Math.max(0,(now-LIVE.last)/1000||0)); LIVE.last=now; if(!isFinite(LIVE.t))LIVE.t=0;
  let k=1; if(LIVE.skip&&LIVE.tr&&!(LIVE.model&&LIVE.model.power)){const ix=Math.max(0,Math.min(1439,Math.floor(LIVE.t))),A=LIVE.tr[ix],B=LIVE.tr[Math.min(1439,ix+8)]; if(A&&B&&!A.hp.some(h=>h.on)&&A.tp.every(x=>x.fl===0)&&!B.tp.some(x=>x.fl>0))k=4;}
  LIVE.t+=dt*LIVE.spd*k;
  if(LIVE.t>=1439.99){liveFinish();return;}
  liveRender(); LIVE.raf=requestAnimationFrame(liveTick);
}
function liveStart(){
  if(!S.units.length){ loadTemplate(TPL[0]); commit(); renderAll(); toast('Loaded the “Heat-pump hot-water loop” starter for the simulation',true); }
  const M=liveModel();
  if(!M.ok){toast('The simulation needs a complete system — '+M.why);return;}
  if(isCompact()){ setPanel('left',false); setPanel('right',false); }
  LIVE.on=true; LIVE.model=M; LIVE.sig=M.sig; liveDock(); LIVE.dayOff=0; LIVE.iceAt=null; LIVE.perDays=null; LIVE.period=1; lvPeriodInit(); {const pe=$('#lvPer'); if(pe) pe.value='1';} $('#center').classList.add('live'); document.body.classList.add('live-on'); $('#btnLive').classList.add('on');
  const P=LIVE.params; $('#lvClim').value=P.climate;$('#lvSp').value=P.sp;$('#lvDem').value=P.dem;$('#lvDemV').textContent='×'+(+P.dem).toFixed(2).replace(/0$/,''); $('#lvSpd').value=LIVE.spd;
  LIVE.t=0;LIVE.extra=[];LIVE.pv=null;LIVE.cx=null;hideSum();      // results of an earlier drawing must not label this one
  if(innerHeight<520) liveFold(true);
  if(CFG.calmMotion) toast('Calm mode is on, so fans, pumps and pipes stay still. Turn it off in Options to see them move.');
  render2D();
  LIVE.starting=true;
  setTimeout(async()=>{ fitView2D(); const tr=await lvRun(M); if(tr&&LIVE.on) liveApply(tr); },60);
}
/* the day is over: end the run by itself, leave the summary on screen */
function liveFinish(){ LIVE.t=1439.99; liveRender(); liveShowSummary(); liveStop(true); }   // the summary reads the day's results, and liveStop clears them
/* export: the minute-by-minute day as CSV (one column per part, ';' and decimal commas), a PNG of the schematic and charts, a one-page print of the summary */
function lvSave(a,name){ a.download=name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),4000); toast('Saved '+name,true); }
function liveCsv(){      // decimal comma and ';' between fields, as Excel expects in most European regions (it reads 0.491 there as 491)
  const M=LIVE.model,tr=LIVE.tr,P=LIVE.pv,X=LIVE.cx; if(LIVE.pending||!tr||!M||(!M.power&&(tr[0].tk.length!==M.tanks.length||tr[0].hp.length!==M.hps.length))){toast('Wait for the day to be calculated');return;}
  const R=(v,d)=>Math.round(v*10**d)/10**d,col=[],add=(h,f)=>col.push([h,f]),names={},taken={};
  /* one column per part, named after the part in the drawing (a second part with the same name gets _2, _3 ...) */
  const uniq=b=>{ let n=b,k=1; while(taken[n]) n=b+'_'+(++k); taken[n]=1; return n; };
  const nm=id=>{ if(names[id]) return names[id]; const u=unit(id); return names[id]=uniq(((u&&u.name)||id).toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'')||'part'); };
  add('outdoor_c',i=>R(tr[i].tout,3));
  if(!M.power){
    M.hps.forEach((H,k)=>{const n=nm(H.id); add(n+'_heat_kw',i=>R(tr[i].hp[k].q,4));
      if(H.boiler) add(n+'_fuel_kw',i=>R(tr[i].hp[k].fuel,4)); else if(H.kind!=='sol') add(n+'_power_kw',i=>R(tr[i].hp[k].p+(tr[i].hp[k].on?0:H.sb),4));      // electricity, standby included
      if(H.el>0) add(n+'_generation_kw',i=>R(tr[i].hp[k].gen||0,4));});
    M.pumpInfo.forEach((pi,k)=>add(nm(pi.id)+'_power_kw',i=>R(tr[i].pp[k]+(tr[i].pp[k]>0||pi.ks.some(h=>tr[i].hp[h].on)?0:pi.sb),4)));
    M.ems.forEach((e,j)=>add(nm(e.id)+'_heat_kw',i=>R(((tr[i].em||[])[j]||{}).q||0,4)));
    M.tanks.forEach((t,ti)=>{const n=nm(t.id); add(n+'_top_c',i=>R(tr[i].tk[ti][LIVE.N-1],2)); add(n+'_bottom_c',i=>R(tr[i].tk[ti][0],2)); add(n+'_stored_pct',i=>R(lvStore(M,tr[i],ti).pct,2));});
    M.gsrc.forEach(G=>add(G.ids.map(nm).join('_')+'_heat_given_kw',i=>R(lvSrcKw(G,tr[i]),4)));
    lvIceCsv(add,nm,R); lvNcCsv(add,nm,R);
    M.taps.forEach((t,j)=>add(nm(t.id)+'_flow_lpm',i=>R(tr[i].tp[j].fl,3)));
  }
  if(P){
    Object.keys(P.pv).forEach(id=>add(nm(id)+'_power_kw',i=>R(P.pv[id][i],4)));
    Object.keys(P.bat).forEach(id=>{const b=P.bat[id]; add(nm(id)+'_soc_pct',i=>R(b.cap>0?b.s[i]/b.cap*100:0,2));});
    if(P.cap>0){ add('battery_charge_kw',i=>R(P.c[i],4)); add('battery_discharge_kw',i=>R(P.d[i],4)); }
    Object.keys(P.nd).forEach(id=>add(nm(id)+'_power_kw',i=>R(P.nd[id][i],4)));
    add('wired_load_kw',i=>R(P.l[i],4)); add('grid_import_kw',i=>R(P.i[i],4)); add('grid_export_kw',i=>R(P.e[i],4)); add('unserved_kw',i=>R(P.u[i],4)); add('pv_lost_kw',i=>R(P.x[i],4));
    if(M.nets.some(n=>n.nodes.some(q=>(q.r==='inv'||q.r==='rect')&&q.act))) add('converter_loss_kw',i=>R(P.cv[i],4));
    if(M.nets.some(n=>n.grid)){ add('grid_buy_price',i=>R(P.pb[i],4)); add('grid_sell_price',i=>R(P.ps[i],4)); }
  }
  if(X&&M.cool) X.loops.forEach(L=>L.ch.forEach(c=>{const n=nm(c.u.id); add(n+'_cooling_kw',i=>R(c.q[i],4)); add(n+'_power_kw',i=>R(c.p[i],4));}));
  if(X&&M.cool) X.wells.forEach((o,n)=>add(uniq('natural_cooling_'+(n+1))+'_kw',i=>R(o.Q[i],4)));
  if(X&&X.com) lvComCsv(add,nm,R);
  if(X&&M.cool) X.comps.forEach((o,ci)=>{const n=uniq('air_system_'+(ci+1));      // an air system has no single part to name it after
    add(n+'_fan_kw',i=>R(o.fan[i],4)); add(n+'_intake_c',i=>R(o.Tin[i],2)); add(n+'_supply_c',i=>R(o.Ts[i],2)); add(n+'_recovery_kw',i=>R(o.rec[i],4)); add(n+'_heater_kw',i=>R(o.heat[i],4)); add(n+'_coil_kw',i=>R(o.coil[i],4));});
  if(col.length<2){toast('This drawing has nothing to export yet');return;}
  /* the day has no date of its own: the rows run from 00:00 to 23:59 of today, one per minute */
  const d0=new Date(),p2=n=>String(n).padStart(2,'0'),day=d0.getFullYear()+'-'+p2(d0.getMonth()+1)+'-'+p2(d0.getDate());
  const sep=';',num=v=>String(v).replace('.',',');
  const L=[['datetime'].concat(col.map(c=>c[0])).join(sep)];
  for(let i=0;i<1440;i++) L.push([day+' '+p2(Math.floor(i/60))+':'+p2(i%60)+':00'].concat(col.map(c=>num(c[1](i)))).join(sep));
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([L.join('\r\n')+'\r\n'],{type:'text/csv'})); lvSave(a,fileSlug()+'-day.csv');
}
function livePng(){
  const sv=$('#cv'),dk=$('#liveDock'),r=sv.getBoundingClientRect(),h=Math.max(1,Math.min(r.height,dk?dk.getBoundingClientRect().top-r.top:r.height)),dpr=window.devicePixelRatio||1,cl=sv.cloneNode(true),o=sv.querySelectorAll('*'),c=cl.querySelectorAll('*');
  const P=['fill','stroke','stroke-width','stroke-dasharray','stroke-linecap','stroke-linejoin','opacity','fill-opacity','stroke-opacity','font-family','font-size','font-weight','text-anchor','paint-order','display','visibility'];
  o.forEach((e,i)=>{const cs=getComputedStyle(e); P.forEach(p=>c[i].style.setProperty(p,cs.getPropertyValue(p)));});      // the page's CSS does not travel with the SVG, so each element carries its own look
  const g=cl.querySelector('#gridRect'); if(g) g.remove(); cl.setAttribute('width',r.width); cl.setAttribute('height',r.height);
  const ch=LIVE.base?LIVE.ch:0,cv=document.createElement('canvas'),x=cv.getContext('2d'); cv.width=Math.round(r.width*dpr); cv.height=Math.round((h+ch)*dpr);
  x.fillStyle='#fff'; x.fillRect(0,0,cv.width,cv.height);
  const img=new Image(),u=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(cl)],{type:'image/svg+xml;charset=utf-8'}));
  img.onload=()=>{ x.fillStyle=getComputedStyle(sv).backgroundColor; x.fillRect(0,0,r.width*dpr,h*dpr); x.drawImage(img,0,0,r.width,h,0,0,r.width*dpr,h*dpr); URL.revokeObjectURL(u); if(LIVE.base){ const b=document.createElement('canvas'),bx=b.getContext('2d'); b.width=cv.width; b.height=Math.round(ch*dpr); bx.scale(dpr,dpr); lvDrawCharts(bx,r.width,ch); x.drawImage(b,0,Math.round(h*dpr)); }      // the charts are drawn again at the schematic's width
    cv.toBlob(b=>{ const a=document.createElement('a'); a.href=URL.createObjectURL(b); lvSave(a,fileSlug()+'-live.png'); }); };
  img.onerror=()=>{ URL.revokeObjectURL(u); toast('Could not make the PNG'); };
  img.src=u;
}
function livePrint(){
  if(!LIVE.tr||!(LIVE.sum||LIVE.pv||LIVE.cx)){toast('Wait for the day to be calculated');return;}
  const P=LIVE.params; LIVE.summaryShown=false; liveShowSummary(); if(!LIVE.summaryShown) return;
  const e=$('#liveSum'); e.querySelector('h3').textContent='24 h summary';
  e.insertAdjacentHTML('afterbegin',`<p class="lpr">${esc(S.name||'HVAC design')} · ${LV_CLIMATES[P.climate].n} · set-point ${P.sp} °C · demand ×${P.dem}</p>`);
  document.body.classList.add('lv-print'); addEventListener('afterprint',()=>{document.body.classList.remove('lv-print'); hideSum();},{once:true});
  window.print();
}
function liveStop(keepSummary){
  lvReq++; LIVE.pending=false; LIVE.starting=false;
  LIVE.on=false;LIVE.playing=false; cancelAnimationFrame(LIVE.raf);LIVE.raf=0; const g=$('#gLive'); if(g)g.innerHTML='';
  (keepSummary===true?['#liveDock','#liveClock']:['#liveDock','#liveClock','#liveSum']).forEach(s=>{const e=$(s);if(e)e.remove();}); $('#center').classList.remove('live'); $('main').classList.remove('fold'); document.body.classList.remove('live-on','lv-paused'); $('#btnLive').classList.remove('on','run'); $('#btnLive').title='Run a live 24-hour simulation of the system you drew';
  LIVE.am=null;LIVE.amSig='';LIVE.tr=null;LIVE.pv=null;LIVE.cx=null;LIVE.base=null;LIVE.model=null;LIVE.sig=''; render2D();setTimeout(fitView2D,30);
}
/* fold the dock down to its control row so the schematic gets the room (handy on phones) */
function liveFold(force){
  const d=$('#liveDock'); if(!d) return; const f=force===undefined?!d.classList.contains('fold'):force;
  d.classList.toggle('fold',f); $('main').classList.toggle('fold',f); $('#lvFold').textContent=f?'▴':'▾';
  setTimeout(()=>{fitView2D(); if(!f&&LIVE.tr){liveBuildCharts();liveChartFrame();}},40);
}
function liveToggleMode(){ LIVE.on?liveStop():liveStart(); }
window.addEventListener('DOMContentLoaded',()=>{const b=$('#btnLive'); if(b)b.onclick=liveToggleMode;});
