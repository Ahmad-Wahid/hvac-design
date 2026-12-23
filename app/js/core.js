/* Core model: state, history, geometry, routing, calculation, checks */
const CFG={hops:true,guides:true,colorFill:true,flowArrows:true,showGrid:true,showLabels:true,calmMotion:false,pyEngine:true,route:'shortest',mode3d:'site',pipes3:'hidden',bg3:'light',view:'2d'};
const SEL={kind:null,id:null};
let PEND=null;              // pending connection {u,p}
let ADDERR='';              // why the last addPipe() refused
/* v2: the heat pump's two nozzles got their directions right (top = hot water out, bottom = return in).
   v1 drawings had them named the other way round, so swap the names to keep each pipe on the same physical nozzle. */
function blank(){return {v:2,name:'',units:[],pipes:[],uid:1,pid:1,bt:'house',psy:{on:false,T:32,RH:60,flow:3000,P:101.325}};}
function migrate(d){
  if(!d||d.v>=2) return d;
  const hp=new Set((d.units||[]).filter(u=>{const e=EQ_BY_ID[u.type];return e&&e.glyph==='ashp';}).map(u=>u.id));
  const sw=r=>{if(hp.has(r.u)){if(r.p==='cond_in')r.p='cond_out';else if(r.p==='cond_out')r.p='cond_in';}};
  (d.pipes||[]).forEach(p=>{sw(p.a);sw(p.b);});
  d.v=2; return d;
}
let S=blank();
const unit=id=>S.units.find(u=>u.id===id);
const pipeById=id=>S.pipes.find(p=>p.id===id);
const defOf=u=>EQ_BY_ID[u.type];
const num=(v,d=0)=>{const n=parseFloat(v);return isFinite(n)?n:d};
const r1=v=>Math.round(v*10)/10;

/* ---------- history / autosave ---------- */
let HIST=[],HI=-1,_lastJSON='';
function commit(){
  const j=JSON.stringify(S); if(j===_lastJSON) return; _lastJSON=j;
  HIST=HIST.slice(0,HI+1); HIST.push(j); if(HIST.length>150) HIST.shift(); HI=HIST.length-1;
  try{ localStorage.setItem('hvacdesign.autosave',JSON.stringify({t:Date.now(),name:S.name,n:S.units.length,data:S})); }catch(e){}
}
function resetHistory(){HIST=[];HI=-1;_lastJSON='';commit();}
function undo(){ if(HI<=0) return; HI--; S=JSON.parse(HIST[HI]); _lastJSON=HIST[HI]; fixSel(); renderAll(); }
function redo(){ if(HI>=HIST.length-1) return; HI++; S=JSON.parse(HIST[HI]); _lastJSON=HIST[HI]; fixSel(); renderAll(); }
function fixSel(){ if(SEL.kind==='unit'&&!unit(SEL.id)) clearSel(); if(SEL.kind==='pipe'&&!pipeById(SEL.id)) clearSel(); }
function clearSel(){SEL.kind=null;SEL.id=null;}

/* ---------- ports & geometry ---------- */
function usize(u){const d=defOf(u);return {w:u.w||d.w,h:u.h||d.h};}
function findPort(u,ref){
  const ps=defOf(u).ports; let p=ps.find(p=>p.id===ref); if(p) return p;
  const m=/^([LRTB])(\d+)$/.exec(ref||''); if(m){ const a=ps.filter(p=>p.side===m[1]).sort((a,b)=>a.pos-b.pos); return a[+m[2]-1]||null; }
  return null;
}
function xf(u,lx,ly){const {w,h}=usize(u);let x=lx-w/2,y=ly-h/2;if(u.mir)x=-x;const a=(u.rot||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return {x:u.x+x*c-y*s,y:u.y+x*s+y*c};}
function xfd(u,dx,dy){if(u.mir)dx=-dx;const a=(u.rot||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return {x:Math.round(dx*c-dy*s),y:Math.round(dx*s+dy*c)};}
function portWorld(u,p){const {w,h}=usize(u);const q=portLocal(defOf(u),p,w,h);const pt=xf(u,q.x,q.y);const d=xfd(u,q.dx,q.dy);return {x:pt.x,y:pt.y,dx:d.x,dy:d.y};}
function bbox(u){const {w,h}=usize(u);const sw=((u.rot||0)/90)%2?h:w,sh=((u.rot||0)/90)%2?w:h;return {x:u.x-sw/2,y:u.y-sh/2,w:sw,h:sh};}
function worldBounds(){
  if(!S.units.length) return {x:0,y:0,w:800,h:500};
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  S.units.forEach(u=>{const b=bbox(u);x0=Math.min(x0,b.x);y0=Math.min(y0,b.y-6);x1=Math.max(x1,b.x+b.w);y1=Math.max(y1,b.y+b.h+22);});
  return {x:x0,y:y0,w:x1-x0,h:y1-y0};
}
/* Which way does a pipe or wire carry its flow? 'f' = from its a end to its b end, 'b' = the other way, 'bi' = either way.
   The nozzles decide: an 'out' nozzle pushes into the pipe, an 'in' nozzle pulls from it, and a nozzle with no stated direction
   (house, grid, battery, buses, the bottom of a tank) can do either. During a simulation the actual flow decides (pipeModeNow in view2d.js). */
function pipeModeStatic(pp){
  const ua=unit(pp.a.u),ub=unit(pp.b.u),pa=ua&&findPort(ua,pp.a.p),pb=ub&&findPort(ub,pp.b.p); if(!pa||!pb) return 'bi';
  const sc=d=>d==='out'?1:d==='in'?-1:0,n=sc(pa.dir)-sc(pb.dir); return n>0?'f':n<0?'b':'bi';
}
const snap2=(v,g=10)=>Math.round(v/g)*g;

/* ---------- routing ---------- */
function segHitsRect(p,q,r){ // axis-aligned segment vs rect
  const x0=Math.min(p.x,q.x),x1=Math.max(p.x,q.x),y0=Math.min(p.y,q.y),y1=Math.max(p.y,q.y);
  return x1>r.x&&x0<r.x+r.w&&y1>r.y&&y0<r.y+r.h;
}
function bestPath(P,Q,da,db,obst,mode){
  const pen=mode==='fewBends'?150:mode==='balanced'?40:6;
  const cands=[]; const mid=(a,b)=>(a+b)/2;
  const xs=[mid(P.x,Q.x),Math.min(P.x,Q.x)-26,Math.max(P.x,Q.x)+26,P.x+26,P.x-26,Q.x+26,Q.x-26];
  const ys=[mid(P.y,Q.y),Math.min(P.y,Q.y)-26,Math.max(P.y,Q.y)+26,P.y+26,P.y-26,Q.y+26,Q.y-26];
  if(P.x===Q.x||P.y===Q.y) cands.push([]);
  cands.push([{x:Q.x,y:P.y}],[{x:P.x,y:Q.y}]);
  xs.forEach(x=>cands.push([{x,y:P.y},{x,y:Q.y}]));
  ys.forEach(y=>cands.push([{x:P.x,y},{x:Q.x,y}]));
  // 4-seg detours
  [Math.min(P.x,Q.x)-40,Math.max(P.x,Q.x)+40].forEach(x=>ys.slice(1,3).forEach(y=>{cands.push([{x:P.x,y},{x,y},{x,y:Q.y}]);}));
  let best=null,bs=1e18;
  for(const c of cands){
    const pts=[P,...c,Q]; let len=0,bends=0,ok=true,hits=0,prev=null;
    const dirs=[];
    for(let i=0;i<pts.length-1;i++){
      const a=pts[i],b=pts[i+1]; if(a.x!==b.x&&a.y!==b.y){ok=false;break;}
      const l=Math.abs(b.x-a.x)+Math.abs(b.y-a.y); if(!l) continue; len+=l;
      dirs.push({x:Math.sign(b.x-a.x),y:Math.sign(b.y-a.y)});
      obst.forEach(r=>{ if(segHitsRect(a,b,r)) hits++; });
    }
    if(!ok) continue;
    let pr=da,s=0; dirs.forEach(d=>{ if(d.x!==pr.x||d.y!==pr.y) bends++; pr=d; });
    if(dirs.length){ if(dirs[0].x*da.x+dirs[0].y*da.y<0) s+=500; const L=dirs[dirs.length-1]; if(L.x*db.x+L.y*db.y>0) s+=500; if(L.x!==-db.x||L.y!==-db.y) bends++; } else { if(da.x*db.x+da.y*db.y>=0) s+=0; }
    s+=len+bends*pen+hits*1500;
    if(s<bs){bs=s;best=pts;}
  }
  return best||[P,Q];
}
function dedupe(pts){const o=[];pts.forEach(p=>{const l=o[o.length-1];if(l&&Math.abs(l.x-p.x)<.01&&Math.abs(l.y-p.y)<.01)return;o.push({x:p.x,y:p.y});});
  for(let i=o.length-2;i>0;i--){const a=o[i-1],b=o[i],c=o[i+1];if((a.x===b.x&&b.x===c.x)||(a.y===b.y&&b.y===c.y))o.splice(i,1);}return o;}
const _routeCache=new Map();
function routePipe(pp){
  const ua=unit(pp.a.u),ub=unit(pp.b.u); if(!ua||!ub) return [];
  const pa=findPort(ua,pp.a.p),pb=findPort(ub,pp.b.p); if(!pa||!pb) return [];
  const A=portWorld(ua,pa),B=portWorld(ub,pb),L=14;
  const P={x:A.x+A.dx*L,y:A.y+A.dy*L},Q={x:B.x+B.dx*L,y:B.y+B.dy*L};
  const obst=S.units.map(u=>{const b=bbox(u);return {x:b.x+1,y:b.y+1,w:b.w-2,h:b.h-2};});
  const mid=bestPath(P,Q,{x:A.dx,y:A.dy},{x:B.dx,y:B.dy},obst,CFG.route);
  return dedupe([{x:A.x,y:A.y},...mid,{x:B.x,y:B.y}]);
}
/* ---------- lanes: a minimum space between runs that are not joined ----------
   Every pipe finds its way on its own (routePipe), so two of them can end up on the same line, or so close that they look like one. Here such runs are moved
   apart: a run between two bends slides sideways, and a run that is held by its nozzle steps aside behind the nozzle. Of the possible places the one with the
   lowest cost is taken: never through a symbol to make room, then close runs, part names, crossings, bends and length. Pipes that share a nozzle are joined: they may keep
   to one line, and then move together. */
const LANE=8, NEAR=4;   // smallest space between two parallel runs; between a bend and another run
function segs2(pts,id){ const o=[]; for(let i=1;i<pts.length;i++){ const a=pts[i-1],b=pts[i],lv=Math.abs(a.y-b.y)<.01,k=lv?'x':'y'; if(lv&&Math.abs(a.x-b.x)<.01) continue;
  o.push({id,i,lv,at:lv?a.y:a.x,lo:Math.min(a[k],b[k]),hi:Math.max(a[k],b[k]),end:i===1||i===pts.length-1}); } return o; }
/* how much two runs of different pipes are in each other's way */
function laneCost2(s,t,joined){
  if(s.lv===t.lv){ const d=Math.abs(s.at-t.at),ov=Math.min(s.hi,t.hi)-Math.max(s.lo,t.lo); return d>=LANE-.01||ov<=0||(joined&&d<.01)?0:200+10*ov; }
  if(joined) return 0;
  const a=Math.min(t.at-s.lo,s.hi-t.at),b=Math.min(s.at-t.lo,t.hi-s.at); if(a<=-NEAR||b<=-NEAR) return 0; return a<NEAR||b<NEAR?200:10;      // a bend that touches another run looks like a joint; a clean crossing gets a jump
}
function spreadRoutes(routes){
  const P=S.pipes.filter(p=>routes[p.id]&&routes[p.id].length>1); if(P.length<2) return routes;
  const R={...routes},G={},ends={},J=new Set(),pk=(a,b)=>a+'|'+b; P.forEach(p=>{G[p.id]=segs2(R[p.id],p.id);ends[p.id]=[p.a.u+'|'+p.a.p,p.b.u+'|'+p.b.p];});
  P.forEach(p=>P.forEach(q=>{if(p!==q&&ends[p.id].some(k=>ends[q.id].includes(k)))J.add(pk(p.id,q.id));}));
  const names=CFG.showLabels?S.units.filter(u=>u.name).map(u=>{ const b=bbox(u),L=labelLines(u.name),w=Math.max(...L.map(l=>l.length))*4.4; return {x:u.x-w/2,y:b.y+b.h+1,w,h:9*L.length+1}; }):[];      // where the part names stand
  const obst=S.units.map(bbox),hit=(s,b,m)=>s.lv?s.at>b.y-m&&s.at<b.y+b.h+m&&s.hi>b.x-m&&s.lo<b.x+b.w+m:s.at>b.x-m&&s.at<b.x+b.w+m&&s.hi>b.y-m&&s.lo<b.y+b.h+m;
  const clash=s=>P.some(q=>q.id!==s.id&&G[q.id].some(t=>laneCost2(s,t,J.has(pk(s.id,q.id)))>=200));
  const cost=(ids,N)=>{ let c=0; ids.forEach((id,n)=>{ const sg=N[id]; c+=sg.length*30; sg.forEach(s=>{ c+=(s.hi-s.lo)*.5; obst.forEach(b=>{ if(hit(s,b,-1)) c+=1e5; else if(!s.end&&hit(s,b,4)) c+=60; }); names.forEach(b=>{ if(hit(s,b,0)) c+=s.lv?90:30; });
      P.forEach(q=>{ const m=ids.indexOf(q.id); if(q.id===id||(m>=0&&m<n)) return; const jn=J.has(pk(id,q.id)); (m>=0?N[q.id]:G[q.id]).forEach(t=>{c+=laneCost2(s,t,jn);}); }); }); }); return c; };
  /* the points of a pipe with run i moved to `at`; null when the pipe would no longer leave its nozzle straight */
  const moved=(pts,i,at)=>{ const n=pts.length-1,q=pts.map(p=>({...p})),k=Math.abs(pts[i].y-pts[i-1].y)<.01?'y':'x',o=k==='y'?'x':'y'; let a=i-1,b=i;
    if(i===1||i===n){ const L=14,dir=Math.sign(pts[i][o]-pts[i-1][o]),len=Math.abs(pts[i][o]-pts[i-1][o]),st=(i===1?L:0)+(i===n?L:0); if(len<st+LANE) return null;      // held by a nozzle: step aside behind it
      if(i===n) q.splice(i,0,{[k]:pts[i][k],[o]:pts[i][o]-dir*L},{[k]:pts[i][k],[o]:pts[i][o]-dir*L}); if(i===1) q.splice(1,0,{[k]:pts[0][k],[o]:pts[0][o]+dir*L},{[k]:pts[0][k],[o]:pts[0][o]+dir*L});
      a=i===1?2:i-1; b=i===1&&n===1?3:i===1?3:i; }
    q[a][k]=at; q[b][k]=at;
    const ok=(z,w,z0,w0)=>['x','y'].every(c=>Math.abs(w0[c]-z0[c])<.01?Math.abs(w[c]-z[c])<.01:(w[c]-z[c])*Math.sign(w0[c]-z0[c])>=8),e=q.length-1;
    return ok(q[0],q[1],pts[0],pts[1])&&ok(q[e],q[e-1],pts[n],pts[n-1])?dedupe(q):null; };
  for(let pass=0;pass<4;pass++){ let any=false;
    for(const p of P) for(let n=0;n<G[p.id].length;n++){ const s=G[p.id][n]; if(!clash(s)) continue;
      const grp=[s]; for(const g of grp) P.forEach(q=>{ if(J.has(pk(g.id,q.id))&&!grp.some(x=>x.id===q.id)){ const t=G[q.id].find(t=>t.lv===s.lv&&Math.abs(t.at-s.at)<.01&&t.hi>=g.lo&&t.lo<=g.hi); if(t) grp.push(t); } });      // joined pipes on this line
      const ats=new Set(); for(let k=1;k<=6;k++){ats.add(s.at+k*LANE);ats.add(s.at-k*LANE);} P.forEach(q=>G[q.id].forEach(t=>{if(t.lv===s.lv&&Math.abs(t.at-s.at)<40){ats.add(t.at+LANE);ats.add(t.at-LANE);}}));
      obst.forEach(b=>{ const e0=s.lv?b.y:b.x,e1=e0+(s.lv?b.h:b.w); for(let k=1;k<=4;k++){ats.add(e0-k*LANE);ats.add(e1+k*LANE);} });      // or round the outside of a symbol, when the way between two of them is full
      let best=null,bc=0; for(const set of grp.length>1?[grp,[s]]:[grp]){ const ids=set.map(x=>x.id),was=cost(ids,G);
        ats.forEach(at=>{ const N={},Q={}; for(const g of set){ const q=moved(R[g.id],g.i,at); if(!q) return; Q[g.id]=q; N[g.id]=segs2(q,g.id); }
          const c=cost(ids,N)+Math.abs(at-s.at)*.1-was; if(c<bc-1){bc=c;best={Q,N};} }); }
      if(best){ Object.assign(R,best.Q); Object.assign(G,best.N); any=true; } }
    if(!any) break; }
  return R;
}
function routeLength(pts){let l=0;for(let i=0;i<pts.length-1;i++)l+=Math.abs(pts[i+1].x-pts[i].x)+Math.abs(pts[i+1].y-pts[i].y);return l;}

/* ---------- creation / editing ---------- */
function newUnitId(prefix){let i=S.uid||1,id;do{id=prefix+(i++);}while(unit(id));S.uid=i;return id;}
function addUnit(defId,x,y,opt={}){
  const d=EQ_BY_ID[defId]; if(!d) return null;
  const id=opt.id||newUnitId(slug(d.name).split('-')[0].slice(0,5)+'_');
  const u={id,type:defId,name:opt.name||d.name,x:snap2(x,10),y:snap2(y,10),rot:opt.rot||0,mir:opt.mir||0,
    s:opt.s||{}};
  if(opt.w) u.w=opt.w; if(opt.h) u.h=opt.h;
  S.units.push(u); return u;
}
function removeUnit(id){S.pipes=S.pipes.filter(p=>p.a.u!==id&&p.b.u!==id);S.units=S.units.filter(u=>u.id!==id);}
function newPipeId(){let i=S.pid||1,id;do{id='e'+(i++);}while(pipeById(id));S.pid=i;return id;}
/* Liquid loops (hot water, chilled water, glycol) share pumps, valves and fittings, so their nozzles join; other fluids join only their own kind. */
const LIQUIDS=['w','c','y'];
const fluidsJoin=(x,y)=>x===y||(LIQUIDS.includes(x)&&LIQUIDS.includes(y));
function addPipe(a,b,f){
  if(a.u===b.u&&a.p===b.p) return null;
  const ua=unit(a.u),ub=unit(b.u); const pa=findPort(ua,a.p),pb=findPort(ub,b.p); if(!pa||!pb) return null;
  ADDERR='';
  if(!fluidsJoin(pa.fluid,pb.fluid)){ ADDERR=`Nozzles of different kinds cannot be joined (${FLUIDS[pa.fluid].name.toLowerCase()} to ${FLUIDS[pb.fluid].name.toLowerCase()}).`; return null; }
  if(!f) f=pa.fluid==='w'?pb.fluid:pa.fluid;   // hot water meeting chilled water or glycol: the pipe takes the loop's own liquid
  const p={id:newPipeId(),a:{u:a.u,p:pa.id},b:{u:b.u,p:pb.id},f}; S.pipes.push(p); return p;
}
function portUsed(uid,pid){return S.pipes.filter(p=>(p.a.u===uid&&p.a.p===pid)||(p.b.u===uid&&p.b.p===pid)).length;}
function pickPort(u,other,asSource,fl){
  const all=defOf(u).ports, same=all.filter(p=>p.fluid===(fl||'w')), liq=all.filter(p=>fluidsJoin(p.fluid,fl||'w')), ps=same.length?same:liq.length?liq:all; let best=null,bs=-1e9;   // a pipe without a named nozzle never lands on an electric one
  const v={x:other.x-u.x,y:other.y-u.y}; const vl=Math.hypot(v.x,v.y)||1;
  ps.forEach(p=>{const w=portWorld(u,p);let s=(w.dx*v.x+w.dy*v.y)/vl*3;
    if(fl&&p.fluid===fl) s+=6; else if(fl&&p.fluid!==fl) s-=3;
    s+= (asSource?(p.dir==='out'):(p.dir==='in'))?1.5:0; s-=portUsed(u.id,p.id)*12; if(s>bs){bs=s;best=p;}});
  return best;
}
function loadTemplate(t){
  S=blank(); S.name=t.name; if(t.bt) S.bt=t.bt; if(t.psy) S.psy.on=true;   // a starter about the air side turns the Results calculation on
  if(typeof LIVE!=='undefined'){ LIVE.params.climate=t.climate||'winter'; const c=document.getElementById('lvClim'); if(c) c.value=LIVE.params.climate; }   // each starter opens its live demo in its own season: cooling in summer, the rest in winter
  t.u.forEach(r=>{
    const [id,type,gx,gy,name,o]=r; const d=EQ_BY_NAME[type]; if(!d) return;
    const op=o||{}; const x=t.xy?gx:80+gx*150, y=t.xy?gy:90+gy*115;
    addUnit(d.id,x,y,{id,name:name||type,w:op.w,h:op.h,s:JSON.parse(JSON.stringify(op.s||{})),rot:op.rot,mir:op.mir});   // copy: editing a rating must not change the template
    const u=unit(id); u.x=x;u.y=y; if(op.loc) u.loc=op.loc; if(op.room) u.room=op.room; if(op.Z!=null) u.Z=op.Z; if(op.X!=null) u.X=op.X; if(op.Y!=null) u.Y=op.Y; if(op.nopack) u.nopack=1;      // a starter may set a part's location and height (mm) in the 3D model
  });
  (t.p||[]).forEach(r=>{
    const [A,B,f]=r; const [ua,pa]=A.split('.'),[ub,pb]=B.split('.'); const a=unit(ua),b=unit(ub); if(!a||!b) return;
    const fl=f||null; const portA=pa?findPort(a,pa):pickPort(a,b,true,fl), portB=pb?findPort(b,pb):pickPort(b,a,false,fl);
    if(!portA||!portB) return;
    addPipe({u:ua,p:portA.id},{u:ub,p:portB.id},f||null);
  });
  resetHistory(); clearSel(); PEND=null;
}

/* ---------- design calculation (steady state) ----------
   Air conditions and per-unit ratings give the coil loads, the water flow they need, the pump shaft power and the plant power (load ÷ COP).
   S.psy holds the outdoor air and airflow; on = the calculation runs and Inspect shows each unit's Computed values. */
const PSY0={on:false,T:32,RH:60,flow:3000,P:101.325};
const isCom=()=>S.bt==='commercial';      // building type: parts marked com in the library appear only for a commercial building
function psyOf(){ if(!S.psy) S.psy={...PSY0}; return S.psy; }
/* Psychrometrics (ASHRAE, SI) */
const Psy = {
  P:101.325,
  pws(T){ return 0.61094*Math.exp(17.625*T/(T+243.04)); },   // kPa (Magnus)
  W(T,RH,P){ P=P||this.P; const pw=RH/100*this.pws(T); return 0.622*pw/(P-pw)*1000; },      // g/kg
  RH(T,W,P){ P=P||this.P; const w=W/1000; const pw=P*w/(0.622+w); return Math.min(100,100*pw/this.pws(T)); },
  h(T,W){ const w=W/1000; return 1.006*T+w*(2501+1.86*T); },                                       // kJ/kg
  v(T,W,P){ P=P||this.P; const w=W/1000; return 0.287042*(T+273.15)*(1+1.607858*w)/P; },        // m3/kg
  Wsat(T,P){ return this.W(T,100,P); }
};
function specVal(u,k,d){const v=u.s&&u.s[k];return (v===undefined||v===''||v===null)?d:+v;}
const isPump=u=>['pump','vpump','subpump'].includes(defOf(u).glyph);
const isHP=u=>['hp','ashp'].includes(defOf(u).glyph)&&!/chiller/i.test(defOf(u).name);
const isChiller=u=>defOf(u).glyph==='chiller'||defOf(u).glyph==='abs';
const isFan=u=>defOf(u).glyph==='fan';
const isCoil=u=>defOf(u).glyph==='coil';
/* Room air returned to a mixing box. airFrom = the parts whose air enters a unit (at one nozzle, if given); returnsRoomAir = the box's ra nozzle
   is fed from a zone, directly or through dampers, grilles and fans; mixShare = the outdoor-air share of the mix (1 when no room air comes back);
   mixBefore = the mixing box that feeds a unit, if no other coil or room sits between them. */
const isMixBox=u=>defOf(u).name==='Air mixing box';
const airFrom=(u,port)=>S.pipes.filter(p=>p.f==='a').flatMap(p=>[[p.a,p.b],[p.b,p.a]]).filter(([e,o])=>{ if(e.u!==u.id||(port&&e.p!==port)) return false; const q=findPort(u,e.p); return q&&q.dir==='in'; }).map(([e,o])=>unit(o.u)).filter(Boolean);
function airUpstream(u,port,hit,stop){ const seen=new Set([u.id]),q=airFrom(u,port); while(q.length){ const x=q.shift(); if(seen.has(x.id)) continue; seen.add(x.id); if(hit(x)) return x; if(!stop(x)) q.push(...airFrom(x)); } return null; }
const isZone=u=>defOf(u).glyph==='zone';
const returnsRoomAir=u=>isMixBox(u)&&!!airUpstream(u,'ra',isZone,x=>isCoil(x)||isMixBox(x));
const mixShare=u=>returnsRoomAir(u)?(airFrom(u,'oa').length?Math.min(1,Math.max(0,(+lvRating(u,'oamin')||0)/100)):0):1;
const mixBefore=u=>airUpstream(u,null,returnsRoomAir,x=>isCoil(x)||isZone(x));
function runCalc(){
  const R={rows:[],totals:{}};
  const ps=psyOf(); const dens=1.2;
  let totalLoad=0,flow=0; const coilRes={};
  const airFlow=(u)=>specVal(u,'flow',ps.flow);
  S.units.forEach(u=>{ if(isCoil(u)&&ps.on){
    let T0=ps.T,RH0=ps.RH; const mb=mixBefore(u);      // behind a mixing box with a room return, the coil takes in the mix instead of outdoor air
    if(mb){ const x=mixShare(mb),W=x*Psy.W(ps.T,ps.RH,ps.P)+(1-x)*Psy.W(LV_ZONE_T,LV_ZONE_RH,ps.P); T0=x*ps.T+(1-x)*LV_ZONE_T; RH0=Psy.RH(T0,W,ps.P); }
    const Tin=specVal(u,'Tin',T0), RHin=specVal(u,'RHin',RH0); const Win=Psy.W(Tin,RHin,ps.P);
    const Tl=specVal(u,'Tl',13), RHl=specVal(u,'RHl',95); const Wl=Math.min(Win,Psy.W(Tl,RHl,ps.P));
    const af=airFlow(u); const m=af/3600*dens; const h1=Psy.h(Tin,Win),h2=Psy.h(Tl,Wl);
    const q=Math.max(0,m*(h1-h2)); const sens=Math.max(0,m*(1.006+1.86*Win/1000)*(Tin-Tl)); const lat=Math.max(0,q-sens); const cond=Math.max(0,m*(Win-Wl)/1000*3600);
    const dT=specVal(u,'dT',5); const wf=q/(4.186*dT)*3600/1000;
    coilRes[u.id]={q,sens,lat,cond,af,wf,Tin,RHin,Win,Tl,RHl,Wl,dT}; totalLoad+=q; flow=Math.max(flow,wf);
  }});
  R.coilRes=coilRes; R.totalLoad=totalLoad; R.flow=flow;
  S.units.forEach(u=>{
    const row={u,id:u.id,name:u.name,specs:[],res:[]};
    if(isPump(u)){ const H=specVal(u,'head',20),eta=specVal(u,'eff',60);
      row.specs.push(['Head',H,'m'],['Efficiency',eta,'%']);
      row.res.push(['Flow',flow,'m³/h',1],['Shaft power',flow/3600*1000*9.81*H/1000/(eta/100),'kW',1]);
    } else if(isHP(u)||isChiller(u)){ const cop=specVal(u,'cop',isChiller(u)?5:4);
      row.specs.push(['COP / efficiency',cop,'']);
      const H=20,eta=60; row.res.push(['Flow',flow,'m³/h',1],['Shaft power',flow/3600*1000*9.81*H/1000/(eta/100),'kW',1]);
      const load=u.s&&u.s.cap?+u.s.cap:totalLoad; row.res.push(['Cooling load',load,'kW',1],['Power',load/cop,'kW',1]);
    } else if(isFan(u)){ row.specs.push(['Dry-bulb',specVal(u,'T',ps.T),'°C'],['Relative humidity',specVal(u,'RH',ps.RH),'%'],['Airflow',specVal(u,'flow',ps.flow),'m³/h']);
    } else if(isCoil(u)){ const c=coilRes[u.id];
      row.specs.push(['Leaving temperature',specVal(u,'Tl',13),'°C'],['Leaving RH',specVal(u,'RHl',95),'%'],['Water ΔT',specVal(u,'dT',5),'K']);
      if(c) row.res.push(['Cooling capacity',c.q,'kW',1],['Sensible',c.sens,'kW',1],['Latent',c.lat,'kW',1],['Condensate',c.cond,'kg/h',1],['Airflow',c.af,'m³/h',0],['Water flow',c.wf,'m³/h',1]);
    } else if(u.s&&u.s.cap){ row.specs.push(['Rated capacity',+u.s.cap,'kW']); }
    if(row.specs.length||row.res.length) R.rows.push(row);
  });
  return R;
}
function runCalcSafe(){try{return runCalc();}catch(e){return null;}}
function fmtRes(v,dec){return (+v).toFixed(dec).replace(/\.0$/,dec?'.0':'');}
