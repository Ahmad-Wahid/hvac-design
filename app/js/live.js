/* Live demo: a 24 h simulation of the heat-pump hot-water system that is drawn on the canvas.
   The model is read from the drawing: every heat pump, cylinder, pump and tap is simulated, and the pipes decide
   which heat pump charges which cylinder and which tap draws from which cylinder. Ratings come from each part
   (Inspect panel). The day is pre-computed minute by minute (deterministic), then replayed on the schematic.

   Adding a part type to the simulation = give its glyph a role in roles_by_glyph in hvacdesign/physics.json
   (regenerate js/physics.js) and handle that role in liveModel()/liveSim(). */
/* Ratings a part can carry (Inspect panel); a part without one uses these.
   Storage: kwh = heat it holds when full (set-point) above mains, at the nominal 47 K swing (55 / 8 °C), which fixes the water volume;
            loss = standing loss kWh per 24 h at 55 °C store / 18 °C room; chg, dis = maximum charge / discharge power in kW (0 = no limit);
            hys = control hysteresis in K (heat pumps start this far below the set-point); sensor = control sensor height in % of the cylinder.
   Standby electricity (always drawn while not running): heat pump sb in W, circulator pump sbp in W. */
/* Fixed data and physics coefficients come from LV_PHYSICS (js/physics.js, generated from
   hvacdesign/physics.json; see docs/physics.md). Edit the JSON file, not the values here. */
const LV_DEF=LV_PHYSICS.defaults, LV_PHYS=LV_PHYSICS.physics;
const LV_CP=LV_PHYSICS.water_cp_kj_per_litre_k, LV_CPW=LV_CP/3600, LV_NOM_DT=LV_PHYSICS.nominal_dt_k, LV_LOSS_DT=LV_PHYSICS.loss_dt_k;     // kWh per litre per K; nominal swing; 55 °C store vs 18 °C room
const LIVE={on:false,playing:false,t:0,spd:24,skip:true,params:{climate:'winter',sp:55,dem:1,hys:7},extra:[],tr:null,sum:null,model:null,sig:'',ref:null,raf:0,last:0,N:LV_PHYSICS.layers,summaryShown:false};
const LV_ROLE=LV_PHYSICS.roles_by_glyph;   // glyph -> role in the simulation
const LV_CLIMATES={};
for(const [k,c] of Object.entries(LV_PHYSICS.climates)) LV_CLIMATES[k]={n:c.name,m:c.mean_c,a:c.amp_c,tm:c.mains_c};
const LV_OUTLETS=LV_PHYSICS.outlets.map(o=>({kind:o.kind,name:o.name,flow:o.flow_lpm,T:o.target_c,col:o.color}));
const lvOut=kind=>LV_OUTLETS.find(o=>o.kind===kind)||LV_OUTLETS[0];
/* [start minute, duration min, outlet index]  — each tap replays the schedule of its kind, staggered per extra tap of that kind (LV_PHYS.taps.stagger_min) */
const LV_DRAWS=LV_PHYSICS.draws;
const LV_SPEEDS=[['24 h in 30 s',48],['24 h in 1 min',24],['24 h in 2 min',12],['24 h in 5 min',4.8]];
const lvRating=(u,k)=>{const v=u.s&&u.s[k];
  if((v===undefined||v===''||v===null)&&k==='kwh'&&u.s&&+u.s.vol>0) return Math.round(u.s.vol*LV_CPW*LV_NOM_DT*10)/10;   // drawings from before kWh ratings stored litres
  return (v===undefined||v===''||v===null)?LV_DEF[k]:v;};

/* ---------------- model: read the drawing ---------------- */
function liveModel(){
  const role=u=>LV_ROLE[defOf(u).glyph];
  const pick=r=>S.units.filter(u=>role(u)===r);
  const hpU=pick('src'),tkU=pick('store'),pmU=pick('mover'),tpU=pick('sink');
  const adj={}; S.units.forEach(u=>adj[u.id]=[]);
  S.pipes.forEach(p=>{if(adj[p.a.u]&&adj[p.b.u]){adj[p.a.u].push({to:p.b.u,pipe:p.id});adj[p.b.u].push({to:p.a.u,pipe:p.id});}});
  const tankIdx={}; tkU.forEach((u,i)=>tankIdx[u.id]=i);
  /* nearest cylinder reachable from a unit, passing only through circulator pumps */
  const route=(u,ban)=>{
    const prev={[u.id]:null},q=[u.id];
    while(q.length){const id=q.shift();
      if(id!==u.id&&id in tankIdx){const ids=[],pipes=[];let c=id;while(c!==u.id){ids.push(c);pipes.push(prev[c].pipe);c=prev[c].from;}ids.push(u.id);return {tank:tankIdx[id],ids:ids.reverse(),pipes:pipes.reverse()};}
      if(id!==u.id&&role(unit(id))!=='mover') continue;
      adj[id].forEach(e=>{if(!(e.to in prev)&&!(ban&&ban.has(e.pipe))){prev[e.to]={from:id,pipe:e.pipe};q.push(e.to);}});
    }
    return {tank:-1,ids:[u.id],pipes:[]};
  };
  /* everything reachable from a unit through circulator pumps only */
  const flood=id0=>{const seen=new Set([id0]),q=[id0];while(q.length){const id=q.shift();if(id!==id0&&role(unit(id))!=='mover')continue;adj[id].forEach(e=>{if(!seen.has(e.to)){seen.add(e.to);q.push(e.to);}});}return seen;};
  const hps=hpU.map(u=>{
    const h={u,id:u.id,cap:+lvRating(u,'cap')||LV_DEF.cap,sb:Math.max(0,+lvRating(u,'sb')||0)/1000,...route(u)};
    h.ret=null; h.pumpIds=[];
    if(h.tank>=0){
      const r=route(u,new Set(h.pipes)); if(r.tank===h.tank) h.ret=r;          // a second, separate path = the return leg
      const A=flood(u.id),B=flood(tkU[h.tank].id); h.pumpIds=pmU.filter(m=>A.has(m.id)&&B.has(m.id)).map(m=>m.id);   // every pump in this circuit
    }
    return h;});
  const tanks=tkU.map(u=>{const kwh=Math.max(1,+lvRating(u,'kwh')||LV_DEF.kwh),loss=Math.max(0,+lvRating(u,'loss')||0);
    const hys=Math.max(0.5,+lvRating(u,'hys')||LV_DEF.hys),sensor=Math.min(95,Math.max(5,+lvRating(u,'sensor')||LV_DEF.sensor));
    return {u,id:u.id,hys,sensor,gauge:!!(u.s&&u.s.gauge),kwh,vol:kwh/(LV_CPW*LV_NOM_DT),loss,UA:loss/24/LV_LOSS_DT,chg:Math.max(0,+lvRating(u,'chg')||0),dis:Math.max(0,+lvRating(u,'dis')||0)};});
  const kc={};
  const taps=tpU.map(u=>{const kind=lvRating(u,'kind'),rank=kc[kind]||0;kc[kind]=rank+1;return {u,id:u.id,kind,rank,...route(u)};});
  const seen={}; hps.forEach(h=>{h.stage=seen[h.tank]||0;seen[h.tank]=h.stage+1;});   // lead / lag order on a shared cylinder
  let why='';
  if(!hps.length) why='add an air-to-water heat pump'; else if(!tanks.length) why='add a hot-water cylinder';
  else if(!hps.some(h=>h.tank>=0)) why='pipe a heat pump to a cylinder, directly or through a circulator pump';
  const sig=JSON.stringify([hps.map(h=>[h.id,h.cap,h.sb,h.tank,h.pipes,h.ret&&h.ret.pipes,h.pumpIds]),tanks.map(t=>[t.id,t.kwh,t.loss,t.chg,t.dis,t.gauge,t.hys,t.sensor]),taps.map(t=>[t.id,t.kind,t.tank,t.pipes]),pmU.map(u=>[u.id,lvRating(u,'pw'),lvRating(u,'sbp')])]);
  /* each circulator pump: its electric power, and which heat pumps' circuits it belongs to (it runs while any of them runs) */
  const pumpInfo=pmU.map(u=>({id:u.id,pw:Math.max(0,+lvRating(u,'pw')||0),sb:Math.max(0,+lvRating(u,'sbp')||0)/1000,ks:hps.map((h,k)=>h.pumpIds.includes(u.id)?k:-1).filter(k=>k>=0)}));
  return {hps,tanks,pumps:pmU,pumpInfo,taps,ok:!why,why,sig};
}

/* ---------------- physics ---------------- */
function lvOutdoor(h,C){const o=LV_PHYS.outdoor;return C.m+C.a*Math.cos(2*Math.PI*(h-o.peak_hour)/24)+o.ripple_amp_c*Math.sin(h*o.ripple_rate+o.ripple_phase);}
/* heat-pump output (kW) and COP at outdoor temperature Tout and tank-water temperature Tw */
function lvHpPerf(Tout,Tw,capRated){
  const p=LV_PHYS.heat_pump,Tc=Tw+p.condenser_approach_k,Te=Tout-p.evaporator_approach_k,a=p.capacity_air,w=p.capacity_water,c=p.cop;
  const cap=capRated*Math.min(a.max_factor,Math.max(a.min_factor,1+a.slope_per_c*(Tout-a.reference_c)))*Math.min(w.max_factor,Math.max(w.min_factor,1-w.slope_per_c*(Tw-w.reference_c)));
  const cop=Math.min(c.max,Math.max(c.min,c.factor*(Tc+273.15)/Math.max(c.lift_floor_k,Tc-Te)));
  return {cap,cop};
}
function liveSim(M){
  const P=LIVE.params,C=LV_CLIMATES[P.climate],N=LIVE.N,Tm=C.tm,cp=LV_CPW,Tamb=LV_PHYSICS.ambient_c,nT=M.tanks.length,nH=M.hps.length,nP=M.taps.length;
  const CT=LV_PHYS.control,DF=LV_PHYS.defrost,TK=LV_PHYS.tank;
  const totVol=M.tanks.reduce((a,t)=>a+t.vol,0)||1;
  const tk=M.tanks.map((t,i)=>({m:t.vol/N,UA:t.UA,ci:Math.min(N-1,Math.max(0,Math.floor(N*t.sensor/100))),hys:t.hys,T:new Float64Array(N).fill(TK.initial_c),Tw:TK.initial_c,hps:M.hps.map((h,k)=>h.tank===i?k:-1).filter(k=>k>=0)}));
  const hs=M.hps.map(()=>({on:false,onFor:0,offFor:99,runAcc:0,defLeft:0}));
  const ev=[]; M.taps.forEach((p,k)=>{const oi=Math.max(0,LV_OUTLETS.findIndex(o=>o.kind===p.kind));
    LV_DRAWS.forEach(e=>{if(e[2]===oi)ev.push({s:(e[0]+p.rank*LV_PHYS.taps.stagger_min)%1440,d:Math.max(1,Math.round(e[1]*P.dem)),k});});});
  LIVE.extra.forEach(e=>{const k=M.taps.findIndex(t=>t.id===e.tap);if(k>=0)ev.push({s:e.s,d:e.d,k});});
  const tr=[]; let limChg=0,limDis=0,Eel=0,EelPump=0,EelSb=0,Qc=0,Vt=0,Ed=0,Eloss=0,runMin=0,minDel=99,lukeMin=0,hsStarts=new Array(nH).fill(0);
  for(let pass=0;pass<2;pass++){
    limChg=0;limDis=0;Eel=0;EelPump=0;EelSb=0;Qc=0;Vt=0;Ed=0;Eloss=0;runMin=0;minDel=99;lukeMin=0;hsStarts=new Array(nH).fill(0);
    for(let i=0;i<1440;i++){
      const h=i/60,Tout=lvOutdoor(h,C);
      const fl=new Array(nP).fill(0),td=new Array(nP).fill(0),tgt=new Array(nP).fill(0),qhT=new Array(nT).fill(0),top0=tk.map(t=>t.T[N-1]);
      /* draw-offs: first what every open tap asks for, then the cylinders' discharge limits are applied (a tap gets less flow if its cylinder cannot give the power) */
      const act=[]; ev.forEach(e=>{ if(((i-e.s)%1440+1440)%1440<e.d){ const p=M.taps[e.k]; if(p.tank<0) return; const sp=lvOut(p.kind),t=p.tank;
        const frac=Math.min(1,Math.max(0,(sp.T-Tm)/(Math.max(top0[t],Tm+1)-Tm))); act.push({k:e.k,t,sp,frac,Td:frac>=1?top0[t]:sp.T}); } });
      const askKW=new Array(nT).fill(0); act.forEach(a=>{askKW[a.t]+=a.sp.flow*a.frac*LV_CP/60*Math.max(0,top0[a.t]-Tm);});
      const dlim=M.tanks.map((T,t)=>T.dis>0&&askKW[t]>T.dis?T.dis/askKW[t]:1);
      act.forEach(a=>{ const q=a.sp.flow*dlim[a.t],sp=a.sp;
        qhT[a.t]+=q*a.frac; td[a.k]=fl[a.k]>0?(td[a.k]*fl[a.k]+a.Td*q)/(fl[a.k]+q):a.Td; fl[a.k]+=q; tgt[a.k]=sp.T;
        if(pass){Vt+=q;Ed+=q*cp*(a.Td-Tm);minDel=Math.min(minDel,a.Td);if(a.Td<sp.T-LV_PHYS.taps.lukewarm_k)lukeMin++;if(dlim[a.t]<1)limDis++;} });
      // control (once per minute): the lead heat pump of a cylinder starts first, lag pumps start at deeper dips and stop earlier
      const qth=new Array(nH).fill(0),pel=new Array(nH).fill(0),cop=new Array(nH).fill(0),def=new Array(nH).fill(false);
      tk.forEach(t=>{ const ctrl=t.T[t.ci]; t.Tw=t.T.slice(0,TK.heat_layers).reduce((a,x)=>a+x,0)/TK.heat_layers;
        t.hps.forEach((k,stage)=>{ const s=hs[k];
          if(s.on){s.onFor++; if(s.onFor>=CT.min_on_min&&(ctrl>=P.sp-CT.stop_stage_k*stage||t.T[0]>=P.sp+CT.bottom_stop_offset_c||t.T[0]>=CT.bottom_stop_c)){s.on=false;s.offFor=0;s.defLeft=0;s.runAcc=0;}}
          else{s.offFor++; if(s.offFor>=CT.min_off_min&&ctrl<P.sp-t.hys-CT.start_stage_k*stage){s.on=true;s.onFor=0;if(pass)hsStarts[k]++;}}
          if(s.on){ const perf=lvHpPerf(Tout,t.Tw,M.hps[k].cap); let Q=perf.cap,Pe=Q/perf.cop; cop[k]=perf.cop;
            if(Tout<DF.below_c){s.runAcc++; if(s.runAcc>=DF.after_run_min){s.defLeft=DF.duration_min;s.runAcc=0;}}
            if(s.defLeft>0){s.defLeft--;def[k]=true;Q=0;Pe=DF.power_fraction_of_rated*M.hps[k].cap;}
            qth[k]=Q; pel[k]=Pe; if(pass)runMin++; } });
      });
      // charge limit: a cylinder can only take so much power, so the heat pumps feeding it are throttled (output and electricity scale together)
      const chgLim=new Array(nH).fill(false);
      tk.forEach((t,ti)=>{ const T=M.tanks[ti]; if(!(T.chg>0)) return; const Qt=t.hps.reduce((a,k)=>a+qth[k],0);
        if(Qt>T.chg){ const f=T.chg/Qt; t.hps.forEach(k=>{qth[k]*=f;pel[k]*=f;chgLim[k]=true;}); if(pass)limChg++; } });
      // physics, sub-steps per cylinder (TK.substeps_per_minute per minute)
      const dt=1/TK.substeps_per_minute, lossKW=new Array(nT).fill(0);
      tk.forEach((t,ti)=>{ const T=t.T,m=t.m,Qt=t.hps.reduce((a,k)=>a+qth[k],0);
        for(let s=0;s<TK.substeps_per_minute;s++){
          const f=qhT[ti]*dt/m;
          if(f>0){ for(let k=N-1;k>=1;k--)T[k]+=f*(T[k-1]-T[k]); T[0]+=f*(Tm-T[0]); }
          if(Qt>0){ const dT=Qt*dt/60/TK.heat_layers/(m*cp); for(let k=0;k<TK.heat_layers;k++)T[k]+=dT; }
          let lossE=0; for(let k=0;k<N;k++){const l=t.UA/N*(T[k]-Tamb)*dt/60; T[k]-=l/(m*cp); lossE+=l;} lossKW[ti]+=lossE*60; if(pass)Eloss+=lossE;
          for(let it=0;it<TK.mix_passes;it++){ for(let k=0;k<N-1;k++){ if(T[k]>T[k+1]+1e-9){const a=(T[k]+T[k+1])/2;T[k]=a;T[k+1]=a;} } }
          for(let k=0;k<N;k++) if(T[k]>TK.max_c)T[k]=TK.max_c;
        } });
      if(pass){
        const pp=M.pumpInfo.map(pi=>pi.ks.some(k=>hs[k].on)?pi.pw:0),sumPump=pp.reduce((a,b)=>a+b,0);   // circulator pumps run while their heat pump runs
        // standby: a heat pump that is not running, and a pump that is not turning, still draw their standby power
        const sumSb=M.hps.reduce((a,h,k)=>a+(hs[k].on?0:h.sb),0)+M.pumpInfo.reduce((a,pi)=>a+(pi.ks.some(k=>hs[k].on)?0:pi.sb),0);
        const sumQ=qth.reduce((a,b)=>a+b,0),sumP=pel.reduce((a,b)=>a+b,0)+sumPump+sumSb; Eel+=sumP/60; EelPump+=sumPump/60; EelSb+=sumSb/60; Qc+=sumQ/60;
        const store=new Float32Array(N); for(let k=0;k<N;k++){let a=0;tk.forEach((t,ti)=>a+=t.T[k]*M.tanks[ti].vol);store[k]=a/totVol;}
        const tq=tk.map((t,ti)=>({chg:t.hps.reduce((a,k)=>a+qth[k],0),dis:qhT[ti]*LV_CP/60*Math.max(0,top0[ti]-Tm),loss:lossKW[ti],chgLim:t.hps.some(k=>chgLim[k]),disLim:dlim[ti]<1}));
        tr.push({tout:Tout,store,tk:tk.map(t=>Float32Array.from(t.T)),qh:qhT,tq,
          hp:M.hps.map((hh,k)=>({on:hs[k].on,def:def[k],q:qth[k],p:pel[k],cop:cop[k],starts:hsStarts[k],lim:chgLim[k],Tsup:hs[k].on&&hh.tank>=0?tk[hh.tank].Tw+TK.supply_offset_c:(hh.tank>=0?tk[hh.tank].Tw:20)})),
          tp:fl.map((f,j)=>({fl:f,td:td[j],tgt:tgt[j]})),
          pp,pw:sumPump,sb:sumSb,q:sumQ,p:sumP,eel:Eel,qc:Qc,vt:Vt,ed:Ed,starts:hsStarts.reduce((a,b)=>a+b,0)}); }
    }
  }
  const tops=tr.map(r=>r.store[N-1]);
  LIVE.sum={eel:Eel,eelPump:EelPump,eelSb:EelSb,qc:Qc,spf:Eel>0?Qc/Eel:0,vol:Vt,ed:Ed,starts:hsStarts.reduce((a,b)=>a+b,0),loss:Eloss,limChg,limDis,runH:runMin/60,minDel:minDel>90?null:minDel,luke:lukeMin,
    toutMin:Math.min(...tr.map(r=>r.tout)),toutMax:Math.max(...tr.map(r=>r.tout)),topMin:Math.min(...tops),topMax:Math.max(...tops)};
  return tr;
}
/* The day is calculated by the Python engine behind serve.py (hvacdesign/, POST /api/simulate) when the page is served by it.
   If that is not there, or fails, the page's own liveSim() above does the same calculation. A newer request always wins:
   an answer to an older one is dropped. */
let lvReq=0;
async function lvRun(M){
  const id=++lvReq; LIVE.pending=true;
  const done=r=>{ if(id===lvReq) LIVE.pending=false; return id===lvReq?r:null; };
  if(CFG.pyEngine!==false&&!LIVE.pyOff&&location.protocol!=='file:'&&!/\.github\.io$/.test(location.hostname)){   // a static host (file, GitHub Pages) has no engine behind it
    try{
      const P=LIVE.params,drawing={units:S.units.map(u=>({id:u.id,type:u.type,s:u.s||{}})),pipes:S.pipes.map(p=>({id:p.id,a:{u:p.a.u},b:{u:p.b.u}}))};
      const r=await fetch('api/simulate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({drawing,params:{climate:P.climate,sp:P.sp,dem:P.dem,extra:LIVE.extra}})});
      if(id!==lvReq) return null;
      if(r.ok){ const d=await r.json();
        if(id!==lvReq) return null;
        if(d.tr&&d.tr.length===1440&&d.n&&d.n.hps===M.hps.length&&d.n.tanks===M.tanks.length&&d.n.taps===M.taps.length){ LIVE.sum=d.sum; LIVE.engine='python'; return done(d.tr); } }
      else if([404,405,501].includes(r.status)) LIVE.pyOff=true;                        // no engine on this server: stop asking
      else if(r.status>=500&&!LIVE.pyWarned){ LIVE.pyWarned=true; toast('The Python engine failed, so the page calculates the day itself.'); }
    }catch(e){ if(id!==lvReq) return null; }
  }
  LIVE.engine='browser'; return done(liveSim(M));
}
function liveApply(tr){
  LIVE.tr=tr; liveSystemLabel(); liveBuild(); liveBuildCharts();
  if(LIVE.starting){ LIVE.starting=false; LIVE.playing=true; liveLoopStart(); }
  liveRender();
}
async function liveRecompute(M){
  M=M||liveModel();
  if(!M.ok){liveStop();toast('Live demo stopped — '+M.why);return;}
  LIVE.model=M; LIVE.sig=M.sig;
  const tr=await lvRun(M); if(tr&&LIVE.on) liveApply(tr);
}
/* the drawing changed (edit, undo, new part): re-simulate if the system itself is different */
function liveSync(){ if(!LIVE.on) return; const M=liveModel(); if((LIVE.tr||LIVE.pending)&&M.sig===LIVE.sig){LIVE.model=M;return;} liveRecompute(M); }

/* ---------------- helpers ---------------- */
const lvf=(v,d=1)=>(+v).toFixed(d);
function lvTcol(T){const k=Math.max(0,Math.min(1,(T-8)/54));return `hsl(${(220-k*215).toFixed(0)},78%,${(52-k*5).toFixed(0)}%)`;}
function lvClock(t){const m=Math.floor(t)%1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');}
function lvAt(t){
  const tr=LIVE.tr,i=Math.min(1439,Math.max(0,Math.floor(t))),j=Math.min(1439,i+1),f=Math.min(1,Math.max(0,t-i)),A=tr[i],B=tr[j],L=(a,b)=>a+(b-a)*f;
  return {A,i,tout:L(A.tout,B.tout),store:Array.from(A.store,(v,k)=>L(v,B.store[k])),tk:A.tk.map((n,ti)=>Array.from(n,(v,k)=>L(v,B.tk[ti][k]))),
    hp:A.hp.map((h,k)=>({...h,q:L(h.q,B.hp[k].q),p:L(h.p,B.hp[k].p),Tsup:L(h.Tsup,B.hp[k].Tsup)})),tp:A.tp,
    tq:A.tq,pp:A.pp,pw:A.pw,sb:A.sb,q:L(A.q,B.q),p:L(A.p,B.p),eel:L(A.eel,B.eel),qc:L(A.qc,B.qc),vt:L(A.vt,B.vt),starts:A.starts};
}
/* Stored heat of a storage as a share of its rated capacity (kWh). 0 % = all water at mains temperature, 100 % = the rated capacity.
   Any storage part (the 'store' role) gets this gauge; the same formula works for any tank model that gives layer temperatures. */
function lvStore(M,st,ti){
  const Tm=LV_CLIMATES[LIVE.params.climate].tm,T=M.tanks[ti],k=LV_CPW*T.vol/LIVE.N;
  const kwh=Math.max(0,st.tk[ti].reduce((a,t)=>a+k*(t-Tm),0)),cap=T.kwh;       // % of the rated capacity; above 100 % when it is charged hotter than nominal
  return {kwh,cap,pct:kwh/cap*100};
}
const lvSocCol=p=>p<20?'#d6402b':p<45?'#e8a21a':'#1a9a4a';
const lvLuke=st=>st.tp.some(x=>x.fl>0&&x.td<x.tgt-LV_PHYS.taps.lukewarm_k);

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
  const retOfPipe={};
  M.hps.forEach((h,k)=>{h.pipes.forEach(pid=>{(hpOfPipe[pid]=hpOfPipe[pid]||[]).push(k);}); if(h.ret)h.ret.pipes.forEach(pid=>{if(!(pid in hpOfPipe))retOfPipe[pid]=k;});});
  M.taps.forEach((t,j)=>t.pipes.forEach(pid=>{tapOfPipe[pid]=j;}));
  // pipes
  S.pipes.forEach(p=>{
    let kind=null;
    if(p.id in tapOfPipe){const j=tapOfPipe[p.id],t=M.taps[j];kind={k:'out',j,rev:t.ids.indexOf(p.a.u)<t.ids.indexOf(p.b.u)};}      // water flows from the cylinder to the tap
    else if(p.id in hpOfPipe){const ks=hpOfPipe[p.id],h=M.hps[ks[0]];kind={k:'loop',ks,rev:h.ids.indexOf(p.a.u)>h.ids.indexOf(p.b.u)};} // supply: heat pump to cylinder
    else if(p.id in retOfPipe){const k=retOfPipe[p.id],h=M.hps[k];kind={k:'loop',ks:[k],ret:true,rev:h.ret.ids.indexOf(p.a.u)<h.ret.ids.indexOf(p.b.u)};} // return: cylinder back to heat pump
    if(!kind) return; const pts=routePipe(p); if(pts.length<2) return; const d=hopPath(pts,[]);
    const id='lvp'+ref.pipes.length; ref.pipes.push({id,gid:id+'g',kind});
    s+=`<path id="${id}g" d="${d}" fill="none" stroke="#f90" stroke-width="6" stroke-linecap="round" opacity="0"/><path id="${id}" class="lv-flow${kind.rev?' rev':''}" d="${d}" stroke="#f90" stroke-width="3" opacity="0"/>`;
  });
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
      lvRotor('lvFan'+k,hx,hcy,13,'fan')+`<rect id="lvHPpill${k}" x="${hb.x}" y="${hb.y-23}" width="${hb.w}" height="14" rx="7" fill="#8a96a6"/><text id="lvHPtxt${k}" x="${hx}" y="${hb.y-13.2}" font-size="7.6" font-weight="bold" text-anchor="middle" fill="#fff" style="font-family:Inter,Arial,sans-serif"></text>`+
      `<text id="lvHPsub${k}" x="${hx}" y="${hb.y+hb.h+30}" font-size="8" text-anchor="middle" class="lv-t"></text>`+
      `<g id="lvAir${k}" opacity=".9">${[0,1,2].map(i=>`<path class="lv-air" style="animation-delay:${i*.35}s" d="M${hb.x-34},${hb.y+18+i*16} h20 m-5,-4 l5,4 l-5,4" fill="none" stroke="#7b8da6" stroke-width="1.4" stroke-linecap="round"/>`).join('')}<text id="lvAirT${k}" x="${hb.x-24}" y="${hb.y+8}" font-size="8.5" font-weight="bold" text-anchor="middle" class="lv-t"></text></g></g>`;
    ref.hps.push(k); ref.rotors.push({id:'lvFan'+k,base:1.1,speed:st=>{const h=st.hp[k];return h.on&&!h.def?Math.min(1,h.q/Math.max(.1,H.cap*1.1)+.3):h.def?0:0;}});
  });
  // pumps: they turn while a heat pump whose circuit they sit in is running
  M.pumps.forEach((u,i)=>{const pb=bbox(u),px=pb.x+pb.w/2,py=pb.y+pb.h/2;
    s+=`<g id="lvPump${i}"><circle id="lvPumpGlow${i}" cx="${px}" cy="${py}" r="${pb.w/2+3}" fill="none" stroke="#1a9a4a" stroke-width="2" opacity="0" class="lv-pulse"/>${lvRotor('lvImp'+i,px,py,pb.w*.42,'impeller')}</g>`;
    const ks=M.hps.map((h,k)=>h.pumpIds.includes(u.id)?k:-1).filter(k=>k>=0);
    s+=`<text id="lvPumpT${i}" x="${px}" y="${pb.y+pb.h+22}" font-size="7.5" text-anchor="middle" class="lv-t sub"></text>`;
    ref.pumps.push({i,ks}); ref.rotors.push({id:'lvImp'+i,base:.9,speed:st=>ks.some(k=>st.hp[k].on)?1:0});});
  // taps
  M.taps.forEach((T,j)=>{const ob=bbox(T.u),ox=ob.x+ob.w/2,oy=ob.y+ob.h/2,id='lvo'+j;
    s+=`<g id="${id}"><circle id="${id}h" cx="${ox}" cy="${oy}" r="${ob.w/2+3}" fill="#9cc7ff" opacity="0"/>`+
      [0,1,2].map(i=>`<circle class="lv-drop" style="animation-delay:${i*.3}s" cx="${ox-5+i*5}" cy="${oy+ob.h/2}" r="1.7" fill="#2b6fd6" opacity="0"/>`).join('')+
      `<text id="${id}t" x="${ob.x+ob.w+6}" y="${oy-1}" font-size="8.5" font-weight="bold" class="lv-t" style="text-anchor:start"></text><text id="${id}s" x="${ob.x+ob.w+6}" y="${oy+8}" font-size="7" class="lv-t sub" style="text-anchor:start"></text></g>`;
    ref.taps.push(id);});
  g.innerHTML=s; LIVE.ref=ref; liveRender();
}
function liveRender(){
  if(!LIVE.on||!LIVE.tr||!LIVE.model||!LIVE.ref) return; const M=LIVE.model,ref=LIVE.ref;
  if(LIVE.tr[0].hp.length!==M.hps.length||LIVE.tr[0].tp.length!==M.taps.length) return;   // model changed, waiting for re-simulation
  const st=lvAt(LIVE.t),P=LIVE.params,N=LIVE.N,E=id=>document.getElementById(id),Tm=LV_CLIMATES[P.climate].tm;
  // pipes
  ref.pipes.forEach(p=>{const e=E(p.id),gl=E(p.gid); if(!e)return; let act=false,T=48;
    if(p.kind.k==='loop'){const on=p.kind.ks.filter(k=>st.hp[k].on);act=on.length>0;T=Math.min(LV_PHYS.tank.max_c,st.hp[on.length?on[0]:p.kind.ks[0]].Tsup)-(p.kind.ret?LV_PHYS.tank.supply_offset_c:0);}
    else{const j=p.kind.j,t=M.taps[j];act=st.tp[j].fl>0;T=st.tk[t.tank][N-1];}
    const c=lvTcol(T); e.setAttribute('stroke',c);e.setAttribute('opacity',act?1:0); gl.setAttribute('stroke',c);gl.setAttribute('opacity',act?.28:0);});
  // cylinders
  ref.tanks.forEach(ti=>{for(let k=0;k<N;k++){const sEl=E(`lvs${ti}_${k}`); if(sEl)sEl.setAttribute('stop-color',lvTcol(st.tk[ti][N-1-k]));}
    const so=lvStore(M,st,ti),f=E('lvSocF'+ti),pc=Math.min(100,so.pct),g=ref.soc.find(x=>x.ti===ti);
    if(f&&g){const h=g.rh*pc/100;f.setAttribute('y',g.ry+g.rh-h);f.setAttribute('height',Math.max(0,h-1));f.setAttribute('fill',lvSocCol(so.pct));}
    const st1=E('lvSocT'+ti),st2=E('lvSocK'+ti); if(st1)st1.textContent=lvf(so.pct,0)+' %'; if(st2)st2.textContent=`heat stored ${lvf(so.kwh,1)} of ${lvf(so.cap,1)} kWh`;
    const q=st.tq&&st.tq[ti],fl=E('lvTkFl'+ti); if(fl&&q){fl.textContent=`in ${lvf(q.chg,1)} kW${q.chgLim?' (limit)':''} · out ${lvf(q.dis,1)} kW${q.disLim?' (limit)':''} · loss ${lvf(q.loss*1000,0)} W`; fl.setAttribute('fill',(q.chgLim||q.disLim)?'#c0281c':'#6b7385');}
    const tt=E('lvTkTop'+ti); if(tt)tt.textContent=`${lvf(st.tk[ti][N-1])} / ${lvf(st.tk[ti][Math.floor(N/2)])} / ${lvf(st.tk[ti][0])} °C`;});
  // heat pumps
  ref.hps.forEach(k=>{const h=st.hp[k],H=M.hps[k],heat=h.on&&!h.def,pill=E('lvHPpill'+k),txt=E('lvHPtxt'+k),free=H.tank<0;
    if(pill){pill.setAttribute('fill',free?'#b3bcc9':h.def?'#d98a00':heat?'#1a9a4a':'#8a96a6');txt.textContent=free?'NOT CONNECTED':h.def?'DEFROST':heat?(h.lim?`LIMITED ${lvf(h.q)} kW`:`HEATING ${lvf(h.q)} kW`):'STANDBY';}
    const hs=E('lvHPsub'+k); if(hs)hs.textContent=h.on?`COP ${lvf(h.cop)} · ${lvf(h.p,2)} kW el`:(H.sb>0?`standby ${lvf(H.sb*1000,0)} W`:'');
    const gl=E('lvHPglow'+k); if(gl){gl.setAttribute('opacity',heat?.9:h.def?.8:0);gl.setAttribute('stroke',h.def?'#d98a00':'#1a9a4a');}
    const at=E('lvAirT'+k); if(at){at.textContent=`${lvf(st.tout)} °C`; at.setAttribute('fill',lvTcol(Math.max(8,st.tout+8)));}
    const air=E('lvAir'+k); if(air)air.setAttribute('class',h.on?'lv-airon':'lv-airoff');});
  // pumps
  ref.pumps.forEach(p=>{const on=p.ks.some(k=>st.hp[k].on),pg=E('lvPumpGlow'+p.i),pt=E('lvPumpT'+p.i); if(pg)pg.setAttribute('opacity',on?.9:0); if(pt)pt.textContent=on?`${lvf(M.pumpInfo[p.i].pw*1000,0)} W`:'';});
  lvRotors(st);
  // taps
  ref.taps.forEach((id,j)=>{const x=st.tp[j],T=M.taps[j],f=x.fl,h=E(id+'h'),t=E(id+'t'),s2=E(id+'s'),g=E(id); if(!g)return;
    h.setAttribute('opacity',f>0?.55:0); if(f>0)h.setAttribute('fill',lvTcol(x.td));
    g.querySelectorAll('.lv-drop').forEach(d=>d.setAttribute('opacity',f>0?1:0)); g.classList.toggle('lv-on',f>0);
    if(T.tank<0){t.textContent='no supply';t.setAttribute('fill','#c0281c');s2.textContent='not piped to a cylinder';return;}
    t.textContent=f>0?`${lvf(f)} L/min · ${lvf(x.td)} °C`:'closed'; t.setAttribute('fill',f>0?(x.td<x.tgt-LV_PHYS.taps.lukewarm_k?'#c0281c':'#173b72'):'#8a96a6');
    const top=st.tk[T.tank][N-1];
    s2.textContent=f>0?(x.td<x.tgt-LV_PHYS.taps.lukewarm_k?'⚠ lukewarm — tank depleted':`target ${lvf(x.tgt,0)} °C · hot-water share ${lvf(Math.min(100,100*(x.tgt-Tm)/Math.max(1,top-Tm)),0)} %`):'';});
  liveKpis(st); liveClockCard(st); liveChartFrame();
}

/* ---------------- dock UI ---------------- */
function liveDock(){
  let d=$('#liveDock'); if(d) return d;
  d=document.createElement('div'); d.id='liveDock';
  d.innerHTML=`<div class="ld-r1">
      <button class="lvb" id="lvFold" title="Hide or show the charts and tiles">▾</button><button class="lvb pri" id="lvPlay">▶ Play</button><button class="lvb" id="lvRestart" title="Back to 00:00">⏮</button><button class="lvb" id="lvBack" title="Back 1 hour">−1 h</button><button class="lvb" id="lvFwd" title="Forward 1 hour">+1 h</button>
      <label class="lvl">Speed <select id="lvSpd">${LV_SPEEDS.map(s=>`<option value="${s[1]}">${s[0]}</option>`).join('')}</select></label>
      <label class="lvl" title="Run 4× faster while nothing is happening (no draw-off, heat pumps off)"><input type="checkbox" id="lvSkip" checked> Skip idle</label>
      <span class="ld-title"><i class="ld-dot"></i>LIVE</span><span class="grow"></span>
      <button class="lvb" id="lvShower" title="Open a shower for 8 minutes at the current time">🚿 Shower</button><button class="lvb" id="lvTap" title="Open a kitchen tap for 5 minutes at the current time">🚰 Tap</button><button class="lvb" id="lvClear" title="Remove the extra draw-offs you added">Clear</button><button class="lvb x" id="lvClose" title="Close live demo">✕</button></div>
    <div class="ld-r2"><b>Scenario</b>
      <label class="lvl">Climate <select id="lvClim">${Object.keys(LV_CLIMATES).map(k=>`<option value="${k}">${LV_CLIMATES[k].n}</option>`).join('')}</select></label>
      <label class="lvl">Set <input type="number" id="lvSp" min="45" max="65" step="1"> °C</label>
      <label class="lvl">Use <input type="range" id="lvDem" min=".5" max="2" step=".25" style="width:70px" title="Hot-water demand multiplier"> <output id="lvDemV"></output></label>
      <span class="lvsys" id="lvSys" title="Read from the drawing. Select a part and edit its rating in the Inspect panel."></span></div>
    <div class="ld-body"><div class="ld-charts" id="lvChWrap"><canvas id="lvChart"></canvas></div><div class="ld-kpis" id="lvKpis"></div></div>`;
  $('#center').appendChild(d);
  const clock=document.createElement('div'); clock.id='liveClock'; clock.innerHTML=`<div class="lc-top"><span id="lcIcon">☀</span><span id="lcTime">00:00</span></div><div class="lc-sub" id="lcSub"></div><div class="lc-bar"><i id="lcMark"></i></div><div class="lc-warn" id="lcWarn"></div>`; $('#center').appendChild(clock);
  // wiring
  $('#lvPlay').onclick=liveToggle; $('#lvRestart').onclick=()=>{LIVE.t=0;LIVE.summaryShown=false;hideSum();liveRender();};
  $('#lvBack').onclick=()=>{LIVE.t=Math.max(0,LIVE.t-60);liveRender();}; $('#lvFwd').onclick=()=>{LIVE.t=Math.min(1439.99,LIVE.t+60);liveRender();};
  $('#lvSpd').onchange=e=>{LIVE.spd=+e.target.value;}; $('#lvSkip').onchange=e=>{LIVE.skip=e.target.checked;};
  $('#lvShower').onclick=()=>liveExtra('shower',8); $('#lvTap').onclick=()=>liveExtra('basin',5); $('#lvClear').onclick=()=>{LIVE.extra=[];liveRecompute();toast('Extra draw-offs cleared',true);};
  $('#lvClose').onclick=()=>liveStop();
  $('#lvFold').onclick=()=>liveFold();
  const bind=(id,key,conv)=>{$(id).addEventListener('change',e=>{LIVE.params[key]=conv(e.target.value);liveRecompute();});};
  bind('#lvClim','climate',v=>v); bind('#lvSp','sp',v=>Math.max(45,Math.min(65,+v||55)));
  $('#lvDem').addEventListener('input',e=>{LIVE.params.dem=+e.target.value;$('#lvDemV').textContent='×'+(+e.target.value).toFixed(2).replace(/0$/,'');});
  $('#lvDem').addEventListener('change',()=>liveRecompute());
  const cv=$('#lvChart'); let drag=false; const seek=e=>{const r=cv.getBoundingClientRect(),W=r.width,ml=44,mr=8;LIVE.t=Math.max(0,Math.min(1439.99,(e.clientX-r.left-ml)/(W-ml-mr)*1440));hideSum();liveRender();};
  cv.addEventListener('pointerdown',e=>{drag=true;cv.setPointerCapture(e.pointerId);seek(e);}); cv.addEventListener('pointermove',e=>{if(drag)seek(e);}); cv.addEventListener('pointerup',()=>{drag=false;});
  new ResizeObserver(()=>{if(LIVE.on&&LIVE.tr){liveBuildCharts();liveChartFrame();}}).observe($('#lvChWrap'));
  // kpi tiles
  const K=[['kOut','Outdoor air','°C'],['kHp','Heat pumps',''],['kQ','Heat output','kW'],['kP','Electric input','kW'],['kCop','COP now',''],['kTop','Tank top','°C'],['kMid','Stored heat',''],['kBot','Tank bottom','°C'],['kFl','Tap flow','L/min'],['kE','Electricity today','kWh'],['kSpf','Daily COP so far',''],['kV','Tap water used','L']];
  $('#lvKpis').innerHTML=K.map(k=>`<div class="kpi" id="${k[0]}"><div class="kl">${k[1]}</div><div class="kv2"><b>–</b><small>${k[2]}</small></div><div class="ks"></div></div>`).join('');
  return d;
}
function liveSystemLabel(){
  const e=$('#lvSys'),M=LIVE.model; if(!e||!M) return; const pl=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
  e.textContent=`${pl(M.hps.length,'heat pump')} · ${lvf(M.hps.reduce((a,h)=>a+h.cap,0),1)} kW  |  ${pl(M.tanks.length,'cylinder')} · ${lvf(M.tanks.reduce((a,t)=>a+t.kwh,0),1)} kWh  |  ${pl(M.taps.length,'tap')}  |  ${LIVE.engine==='python'?'Python engine':'browser engine'}`;
}
function lvSet(id,v,sub,col){const e=$('#'+id); if(!e)return; e.querySelector('b').textContent=v; e.querySelector('.ks').textContent=sub||''; e.querySelector('b').style.color=col||'';}
function liveKpis(st){
  const M=LIVE.model,N=LIVE.N,Tm=LV_CLIMATES[LIVE.params.climate].tm,flow=st.tp.reduce((a,x)=>a+x.fl,0),nH=st.hp.length;
  const on=st.hp.filter(h=>h.on).length,heating=st.hp.filter(h=>h.on&&!h.def),defr=st.hp.some(h=>h.def),sumQ=heating.reduce((a,h)=>a+h.q,0);
  lvSet('kOut',lvf(st.tout));
  lvSet('kHp',nH===1?(defr?'DEFROST':on?'HEATING':'STANDBY'):(on?`${on} of ${nH} ON`:'STANDBY'),`${st.starts} start${st.starts===1?'':'s'} today`,defr?'#d98a00':on?'#1a9a4a':'#6b7686');
  lvSet('kQ',lvf(st.q),`rated ${lvf(M.hps.reduce((a,h)=>a+h.cap,0),1)} kW at 7 °C air`);
  lvSet('kP',lvf(st.p,2),[st.pw>0?`pumps ${lvf(st.pw*1000,0)} W`:'',st.sb>0?`standby ${lvf(st.sb*1000,0)} W`:''].filter(Boolean).join(' · '));
  lvSet('kCop',sumQ>0?lvf(heating.reduce((a,h)=>a+h.cop*h.q,0)/sumQ):'–',sumQ>0?'Carnot-based':'');
  const mid=Math.floor(N/2),sub=M.tanks.length>1?`avg of ${M.tanks.length} cylinders`:'';
  lvSet('kTop',lvf(st.store[N-1]),sub,lvTcol(st.store[N-1])); {const tot=M.tanks.reduce((a,_,ti)=>{const x=lvStore(M,st,ti);return {kwh:a.kwh+x.kwh,cap:a.cap+x.cap};},{kwh:0,cap:0}),pc=tot.kwh/tot.cap*100;
    lvSet('kMid',lvf(pc,0)+' %',`${lvf(tot.kwh,1)} / ${lvf(tot.cap,1)} kWh`,lvSocCol(pc));} lvSet('kBot',lvf(st.store[0]),'',lvTcol(st.store[0]));
  const td=st.tp.reduce((a,x)=>a+x.fl*x.td,0)/(flow||1);
  lvSet('kFl',lvf(flow),flow>0?`delivered ${lvf(td)} °C`:'no draw-off',lvLuke(st)?'#c0281c':'');
  lvSet('kE',lvf(st.eel,2),'since 00:00'); lvSet('kSpf',st.eel>0.01?lvf(st.qc/st.eel,2):'–',`${lvf(st.qc,1)} kWh heat`); lvSet('kV',lvf(st.vt,0),`mains ${lvf(Tm,0)} °C`);
}
function liveClockCard(st){
  const h=(LIVE.t/60)%24,day=h>=7&&h<18.5;
  $('#lcIcon').textContent=h>=6&&h<8?'🌅':h>=17.5&&h<20?'🌇':day?'☀️':'🌙'; $('#lcTime').textContent=lvClock(LIVE.t);
  $('#lcSub').innerHTML=`Outdoor <b style="color:${lvTcol(Math.max(8,st.tout+8))}">${lvf(st.tout)} °C</b> · ${LIVE.playing?'running':'paused'}`;
  $('#lcMark').style.left=(LIVE.t/1440*100)+'%';
  const lw=lvLuke(st),def=st.hp.some(h=>h.def); $('#lcWarn').textContent=lw?'⚠ Lukewarm water — tank depleted':def?'❄ Defrost cycle':''; $('#lcWarn').style.display=(lw||def)?'block':'none';
  $('#lvPlay').textContent=LIVE.playing?'⏸ Pause':(LIVE.t>=1439?'↻ Replay':'▶ Play');
}
/* charts */
function lvPane(H,i){const mt=6,mb=16,gap=6,ph=(H-mt-mb-3*gap)/4;return {y0:mt+i*(ph+gap),h:ph};}
function liveBuildCharts(){
  const wrap=$('#lvChWrap'),cv=$('#lvChart'),M=LIVE.model; if(!wrap||!LIVE.tr||!M) return; const W=wrap.clientWidth,H=wrap.clientHeight; if(W<50||H<50) return; const dpr=window.devicePixelRatio||1;
  cv.width=W*dpr;cv.height=H*dpr;cv.style.width=W+'px';cv.style.height=H+'px';
  const b=document.createElement('canvas'); b.width=W*dpr;b.height=H*dpr; const x=b.getContext('2d'); x.scale(dpr,dpr); LIVE.base=b; LIVE.cw=W;LIVE.ch=H;
  const ml=44,mr=8,pw=W-ml-mr,X=m=>ml+m/1440*pw,tr=LIVE.tr,P=LIVE.params,N=LIVE.N,capSum=M.hps.reduce((a,h)=>a+h.cap,0); x.font='10px Inter,Arial,sans-serif'; x.textBaseline='middle';
  const panes=[0,1,2,3].map(i=>lvPane(H,i));
  // grid + frame
  panes.forEach((p,i)=>{x.fillStyle='#fafbfd';x.fillRect(ml,p.y0,pw,p.h);x.strokeStyle='#e3e8ef';x.lineWidth=1;for(let h=0;h<=24;h+=3){x.beginPath();x.moveTo(X(h*60)+.5,p.y0);x.lineTo(X(h*60)+.5,p.y0+p.h);x.stroke();}x.strokeStyle='#c9d2de';x.strokeRect(ml+.5,p.y0+.5,pw,p.h);});
  x.fillStyle='#667';x.textAlign='center';for(let h=0;h<=24;h+=3){x.fillText(String(h).padStart(2,'0'),X(h*60),H-7);}
  // pane 1: temperatures (storage = volume-weighted mean of the cylinders)
  let p=panes[0],Y=T=>p.y0+p.h*(1-T/70); x.textAlign='right';[0,35,70].forEach(v=>{x.fillStyle='#778';x.fillText(v,ml-5,Y(v));});
  x.setLineDash([4,3]);x.strokeStyle='#9aa7ba';x.beginPath();x.moveTo(ml,Y(P.sp));x.lineTo(ml+pw,Y(P.sp));x.stroke();x.setLineDash([1.5,3]);x.beginPath();x.moveTo(ml,Y(P.sp-M.tanks[0].hys));x.lineTo(ml+pw,Y(P.sp-M.tanks[0].hys));x.stroke();x.setLineDash([]);
  const line=(get,col,w)=>{x.strokeStyle=col;x.lineWidth=w;x.beginPath();tr.forEach((r,i)=>{const px=X(i),py=Y(get(r));i?x.lineTo(px,py):x.moveTo(px,py);});x.stroke();};
  line(r=>r.tout,'#8ea0b8',1.2);line(r=>r.store[0],'#2b6fd6',1.5);line(r=>r.store[Math.floor(N/2)],'#f0932b',1.5);line(r=>r.store[N-1],'#d6402b',1.8);
  // pane 2: stored heat, % of what the storages can hold (all storages together)
  p=panes[1]; const Ys=v=>p.y0+p.h*(1-v/100); x.textAlign='right';[0,50,100].forEach(v=>{x.fillStyle='#778';x.fillText(v,ml-5,Ys(v));});
  x.strokeStyle='#e3e8ef';x.lineWidth=1;x.beginPath();x.moveTo(ml,Ys(50)+.5);x.lineTo(ml+pw,Ys(50)+.5);x.stroke();
  const soc=tr.map(r=>{let e=0,c=0;M.tanks.forEach((_,ti)=>{const q=lvStore(M,r,ti);e+=q.kwh;c+=q.cap;});return Math.min(100,e/c*100);});
  x.fillStyle='rgba(26,154,74,.22)';x.beginPath();x.moveTo(X(0),Ys(0));soc.forEach((v,i)=>x.lineTo(X(i),Ys(v)));x.lineTo(X(1439),Ys(0));x.closePath();x.fill();
  x.strokeStyle='#1a9a4a';x.lineWidth=1.6;x.beginPath();soc.forEach((v,i)=>{i?x.lineTo(X(i),Ys(v)):x.moveTo(X(i),Ys(v));});x.stroke();
  // pane 3: heat pumps (all together)
  p=panes[2];const ymax=Math.max(6,Math.ceil(capSum*1.4)),Y2=v=>p.y0+p.h*(1-v/ymax);x.textAlign='right';[0,ymax/2,ymax].forEach(v=>{x.fillStyle='#778';x.fillText(Math.round(v*10)/10,ml-5,Y2(v));});
  x.fillStyle='rgba(240,147,43,.38)';x.beginPath();x.moveTo(X(0),Y2(0));tr.forEach((r,i)=>x.lineTo(X(i),Y2(r.q)));x.lineTo(X(1439),Y2(0));x.closePath();x.fill();
  x.strokeStyle='#e07c10';x.lineWidth=1.2;x.beginPath();tr.forEach((r,i)=>{i?x.lineTo(X(i),Y2(r.q)):x.moveTo(X(i),Y2(r.q));});x.stroke();
  x.strokeStyle='#173b72';x.lineWidth=1.3;x.beginPath();tr.forEach((r,i)=>{i?x.lineTo(X(i),Y2(r.p)):x.moveTo(X(i),Y2(r.p));});x.stroke();
  x.fillStyle='#d98a00';tr.forEach((r,i)=>{if(r.hp.some(h=>h.def))x.fillRect(X(i)-.5,p.y0+p.h-4,Math.max(1.5,pw/1440),4);});
  // pane 4: draw-offs, stacked over all taps
  p=panes[3];const peak=Math.max(15,...tr.map(r=>r.tp.reduce((a,t)=>a+t.fl,0))),Y3=v=>p.y0+p.h*(1-v/peak);x.textAlign='right';[0,peak/2,peak].forEach(v=>{x.fillStyle='#778';x.fillText(Math.round(v*10)/10,ml-5,Y3(v));});
  const bw=Math.max(1,pw/1440+.3);
  tr.forEach((r,i)=>{let acc=0;r.tp.forEach((t,j)=>{if(t.fl>0){x.fillStyle=lvOut(M.taps[j].kind).col;x.fillRect(X(i),Y3(acc+t.fl),bw,Y3(acc)-Y3(acc+t.fl));acc+=t.fl;}});});
  // pane titles + legend
  x.textAlign='left';x.font='bold 10px Inter,Arial,sans-serif';[['Tank & air  °C',0],['Stored heat  %',1],['Heat pumps  kW',2],['Tap flow  L/min',3]].forEach(([t,i])=>{x.fillStyle='#173b72';x.fillText(t,ml+6,panes[i].y0+9);});
  x.font='10px Inter,Arial,sans-serif';let lx=ml+104;[['top','#d6402b'],['mid','#f0932b'],['bottom','#2b6fd6'],['air','#8ea0b8']].forEach(([t,c])=>{if(lx+t.length*6+13>W-mr)return;x.fillStyle=c;x.fillRect(lx,panes[0].y0+5,10,3);x.fillStyle='#556';x.fillText(t,lx+13,panes[0].y0+9);lx+=t.length*6+28;});
  lx=ml+112;[['thermal','#e07c10'],['electric','#173b72'],['defrost','#d98a00']].forEach(([t,c])=>{if(lx+t.length*6+13>W-mr)return;x.fillStyle=c;x.fillRect(lx,panes[2].y0+5,10,3);x.fillStyle='#556';x.fillText(t,lx+13,panes[2].y0+9);lx+=t.length*6+28;});
  lx=ml+112;[...new Set(M.taps.map(t=>t.kind))].forEach(k=>{const o=lvOut(k);if(lx+o.name.length*6+13>W-mr)return;x.fillStyle=o.col;x.fillRect(lx,panes[3].y0+5,10,5);x.fillStyle='#556';x.fillText(o.name,lx+13,panes[3].y0+9);lx+=o.name.length*6+28;});
  x.fillStyle='#9aa7ba';x.textAlign='right';x.fillText('set-point',ml+pw-4,Y(P.sp)-5);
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
function liveShowSummary(){
  const s=LIVE.sum,e=liveSumEl(); if(!s||LIVE.summaryShown) return; LIVE.summaryShown=true;
  e.innerHTML=`<h3>Day complete · 24 h summary</h3><div class="sg">
   <div><b>${lvf(s.eel,1)} kWh</b><span>electricity · pumps ${lvf(s.eelPump,2)} · standby ${lvf(s.eelSb,2)}</span></div><div><b>${lvf(s.qc,1)} kWh</b><span>heat to tank</span></div><div><b>${lvf(s.spf,2)}</b><span>daily COP, whole system</span></div>
   <div><b>${lvf(s.vol,0)} L</b><span>tap water</span></div><div><b>${s.starts}</b><span>compressor starts</span></div><div><b>${lvf(s.runH,1)} h</b><span>heat-pump running time</span></div>
   <div><b>${lvf(s.loss,1)} kWh</b><span>tank losses</span></div><div><b>${s.minDel==null?'–':lvf(s.minDel,1)+' °C'}</b><span>coldest tap water</span></div><div><b>${lvf(s.toutMin,0)}…${lvf(s.toutMax,0)} °C</b><span>outdoor range</span></div></div>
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
  let k=1; if(LIVE.skip&&LIVE.tr){const ix=Math.max(0,Math.min(1439,Math.floor(LIVE.t))),A=LIVE.tr[ix],B=LIVE.tr[Math.min(1439,ix+8)]; if(A&&B&&!A.hp.some(h=>h.on)&&A.tp.every(x=>x.fl===0)&&!B.tp.some(x=>x.fl>0))k=4;}
  LIVE.t+=dt*LIVE.spd*k;
  if(LIVE.t>=1439.99){liveFinish();return;}
  liveRender(); LIVE.raf=requestAnimationFrame(liveTick);
}
function liveStart(){
  if(!S.units.length){ loadTemplate(TPL[0]); commit(); clearSel(); toast('Loaded the “Heat-pump hot-water loop” starter for the live demo',true); }
  const M=liveModel();
  if(!M.ok){toast('The live demo needs a complete system — '+M.why);return;}
  if(isCompact()){ setPanel('left',false); setPanel('right',false); }
  LIVE.on=true; LIVE.model=M; LIVE.sig=M.sig; liveDock(); $('#center').classList.add('live'); document.body.classList.add('live-on'); $('#btnLive').classList.add('on');
  const P=LIVE.params; $('#lvClim').value=P.climate;$('#lvSp').value=P.sp;$('#lvDem').value=P.dem;$('#lvDemV').textContent='×'+(+P.dem).toFixed(2).replace(/0$/,''); $('#lvSpd').value=LIVE.spd;
  LIVE.t=0;LIVE.extra=[];hideSum();
  if(innerHeight<520) liveFold(true);
  if(CFG.calmMotion) toast('Calm mode is on, so fans, pumps and pipes stay still. Turn it off in Options to see them move.');
  render2D();
  LIVE.starting=true;
  setTimeout(async()=>{ fitView2D(); const tr=await lvRun(M); if(tr&&LIVE.on) liveApply(tr); },60);
}
/* the day is over: end the run by itself, leave the summary on screen */
function liveFinish(){ LIVE.t=1439.99; liveRender(); liveStop(true); liveShowSummary(); }
function liveStop(keepSummary){
  lvReq++; LIVE.pending=false; LIVE.starting=false;
  LIVE.on=false;LIVE.playing=false; cancelAnimationFrame(LIVE.raf);LIVE.raf=0; const g=$('#gLive'); if(g)g.innerHTML='';
  (keepSummary===true?['#liveDock','#liveClock']:['#liveDock','#liveClock','#liveSum']).forEach(s=>{const e=$(s);if(e)e.remove();}); $('#center').classList.remove('live','fold'); document.body.classList.remove('live-on','lv-paused'); $('#btnLive').classList.remove('on');
  LIVE.tr=null;LIVE.base=null;LIVE.model=null;LIVE.sig=''; render2D();setTimeout(fitView2D,30);
}
/* fold the dock down to its control row so the schematic gets the room (handy on phones) */
function liveFold(force){
  const d=$('#liveDock'); if(!d) return; const f=force===undefined?!d.classList.contains('fold'):force;
  d.classList.toggle('fold',f); $('#center').classList.toggle('fold',f); $('#lvFold').textContent=f?'▴':'▾';
  setTimeout(()=>{fitView2D(); if(!f&&LIVE.tr){liveBuildCharts();liveChartFrame();}},40);
}
function liveToggleMode(){ LIVE.on?liveStop():liveStart(); }
window.addEventListener('DOMContentLoaded',()=>{const b=$('#btnLive'); if(b)b.onclick=liveToggleMode;});
