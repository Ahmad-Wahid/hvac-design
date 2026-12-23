/* ---------- psychrometric chart with state points (#95) ----------
   Temperature across, moisture content up. A state point is an air state (T, RH, humidity ratio). Three kinds:
   - automatic: with the Results calculation on, the air path is followed from the outdoor intake to the room and a point is placed at every fan,
     coil, heater, mixing box and the room itself (psyAirPath);
   - on a pipe: "+ State point" on a selected air pipe (it follows the calculated air state until its T or RH is edited);
   - chart only: added in the window, not tied to the drawing.
   S.psy.chart holds what the user chose: stored points, edits of automatic points (over), range and display options.
   The old read-only view of the running simulation (outdoor, recovery, supply, extract, exhaust at a chosen time) is kept as an optional layer. */
const PSY_PROC={none:'No process',heat:'Sensible heating',cool:'Sensible cooling',dehum:'Cooling and dehumidifying',humid:'Humidifying',mix:'Mixing',room:'Supply into the room'};
const PSY_COL={none:'#8a96a6',heat:'#e8452c',cool:'#119fd6',dehum:'#7d52d8',humid:'#0f9d58',mix:'#d9a30f',room:'#555555'};
let PSYT=null;
function psyChart(){ const ps=psyOf(); return ps.chart||(ps.chart={pts:[],over:{},vals:false,labels:false,tint:false,live:true,mm:180,tmin:'',tmax:'',wmax:''}); }
function psyClassify(a,b){ const dT=b.T-a.T,dW=b.W-a.W; if(Math.abs(dW)<0.05) return dT>0.05?'heat':dT<-0.05?'cool':'none'; return dW>0?'humid':'dehum'; }
const psyLetter=i=>i<26?String.fromCharCode(65+i):'P'+(i+1);
const psyF=(v,d)=>(+v).toFixed(d);

/* Follow the air from the outdoor intake to the room. Returns the automatic points in path order and the air state in each air pipe. */
function psyAirPath(){
  const ps=psyOf(),P=ps.P,pts=[],memo={},pipeState={},pipes=[];
  S.pipes.forEach(p=>{ if(p.f!=='a') return; let a=p.a,b=p.b; const ua=unit(a.u),ub=unit(b.u); if(!ua||!ub) return;
    const pa=findPort(ua,a.p),pb=findPort(ub,b.p); if(pa&&pb&&pa.dir==='in'&&pb.dir==='out'){const t=a;a=b;b=t;}      // a pipe drawn the wrong way round
    pipes.push({id:p.id,from:a.u,to:b.u,at:b.p}); });
  const roomAir=u=>{const T=specVal(u,'T',LV_ZONE_T);return {T,W:Psy.W(T,specVal(u,'RH',LV_ZONE_RH),P),pk:u.id};};
  const res=(uid,stack,ret)=>{      // ret: on the way back from a room to a mixing box, so the room's own state is the start
    if(memo[uid]!==undefined) return memo[uid];
    if(ret&&isZone(unit(uid))) return roomAir(unit(uid));
    if(stack.has(uid)) return null; stack.add(uid);
    const u=unit(uid),def=defOf(u),g=def.glyph,nm=u.name||def.name;
    const box=returnsRoomAir(u),src=pipes.filter(q=>q.to===uid).map(q=>({q,s:res(q.from,stack,ret||(box&&q.at==='ra'))})).filter(x=>x.s),ins=src.map(x=>x.s); stack.delete(uid);
    const from=ins.length?ins[0].pk:null, emit=(T,W,proc,name)=>{pts.push({key:uid,name:name||nm,T,W,proc,from});return {T,W,pk:uid};};
    const base=()=>{const T=specVal(u,g==='coil'?'Tin':'T',ps.T),RH=specVal(u,g==='coil'?'RHin':'RH',ps.RH);return {T,W:Psy.W(T,RH,P)};};
    const inS=ins.length?ins[0]:base(), af=specVal(u,'flow',ps.flow); let st=null;
    if(g==='zone'){ const T=specVal(u,'T',LV_ZONE_T),RH=specVal(u,'RH',LV_ZONE_RH); st=emit(T,Psy.W(T,RH,P),'room'); }
    else if(g==='fan') st=emit(inS.T,inS.W,'none');
    else if(g==='coil'){
      const hot=/hot|heat|condenser/i.test(nm), Tl=specVal(u,'Tl',hot?35:13),RHl=specVal(u,'RHl',95);
      if(Tl>=inS.T) st=emit(Tl,inS.W,'heat',nm+' (leaving)');
      else{ const Wl=Math.min(inS.W,Psy.W(Tl,RHl,P)); st=emit(Tl,Wl,inS.W-Wl>0.05?'dehum':'cool',nm+' (leaving)'); }
    } else if(g==='heater'){
      const m=af/3600*1.2,cp=1.006+1.86*inS.W/1000,dT=m>0?specVal(u,'cap',0)/(m*cp):0; st=emit(inS.T+dT,inS.W,dT>0.05?'heat':'none',nm+' (leaving)');
    } else if(box&&src.some(x=>x.q.at==='oa')&&src.some(x=>x.q.at==='ra')){      // outdoor and room air in the box's own proportion
      const x=mixShare(u),av=(at,k)=>{const l=src.filter(y=>y.q.at===at);return l.reduce((s,y)=>s+y.s[k],0)/l.length;};
      st=emit(x*av('oa','T')+(1-x)*av('ra','T'),x*av('oa','W')+(1-x)*av('ra','W'),'mix');
    } else if(g==='duct'&&ins.length>=2&&/mix/i.test(def.name)){
      st=emit(ins.reduce((s,x)=>s+x.T,0)/ins.length,ins.reduce((s,x)=>s+x.W,0)/ins.length,'mix');
    } else if(g==='duct'&&!ins.length){ st=emit(inS.T,inS.W,'none'); }
    else st=ins.length?ins[0]:null;                                             // damper, filter, grille, recovery unit…: the air state passes on
    memo[uid]=st; return st;
  };
  const used=new Set(); pipes.forEach(q=>{used.add(q.from);used.add(q.to);});
  S.units.forEach(u=>{ if(used.has(u.id)) res(u.id,new Set()); });
  pipes.forEach(q=>{ const s=memo[q.from]; if(s) pipeState[q.id]=s; });
  return {pts,pipeState};
}

/* All the points as the table and chart show them: automatic first (path order), then the stored ones. */
function psyPoints(){
  const c=psyChart(),ps=psyOf(),P=ps.P; let ap={pts:[],pipeState:{}}; if(ps.on){try{ap=psyAirPath();}catch(e){}}
  const items=[];
  ap.pts.forEach(a=>{ const ov=c.over[a.key]||{}; if(ov.hide) return; let T=a.T,W=a.W; if(ov.T!==undefined){T=ov.T;W=Psy.W(T,ov.RH,P);}
    items.push({key:a.key,kind:'auto',name:a.name,T,W,proc:ov.proc||a.proc,procSet:!!ov.proc,from:a.from}); });
  c.pts.forEach(s=>{ if(s.pipe&&!S.pipes.some(p=>p.id===s.pipe)) return; let T=s.T,W;
    const st=s.pipe&&s.follow!==false?ap.pipeState[s.pipe]:null; if(st){T=st.T;W=st.W;} else W=Psy.W(T,s.RH,P);
    items.push({key:s.id,kind:s.pipe?'pipe':'chart',name:s.name||(s.pipe?'Pipe '+s.pipe:'Point'),T,W,proc:s.proc||null,procSet:!!s.proc,stored:s,pipe:s.pipe}); });
  items.forEach((q,i)=>{ q.i=i; q.label=psyLetter(i); q.RH=Psy.RH(q.T,q.W,P); q.h=Psy.h(q.T,q.W);
    if(q.kind!=='auto') q.from=i?items[i-1].key:null;                            // a stored point comes after the one above it
    const f=items.find(x=>x.key===q.from&&x!==q);
    if(!q.proc) q.proc=f?psyClassify(f,q):'none';
    q.prev=f||null; });
  return {items,pipeState:ap.pipeState};
}

/* Labels and process colours for the air pipes on the drawing (null when both options are off). */
function psyDrawTags(){
  const c=S.psy&&S.psy.chart; if(!c||(!c.labels&&!c.tint)) return null;
  let pp; try{pp=psyPoints();}catch(e){return null;}
  const by={},tags={}; pp.items.forEach(q=>by[q.key]=q);
  const tag=q=>({label:q.label,color:c.tint&&q.proc!=='none'&&q.proc!=='room'?PSY_COL[q.proc]:null});
  Object.keys(pp.pipeState).forEach(id=>{ const q=by[pp.pipeState[id].pk]; if(q) tags[id]=tag(q); });
  pp.items.forEach(q=>{ if(q.pipe) tags[q.pipe]=tag(q); });
  return tags;
}

/* The running simulation as a layer: the outdoor trail and the states of the first air system at the chosen time. */
function psyLive(X,Y,P){
  const cx=liveOn()&&LIVE.cx&&LIVE.cx.comps[0]?LIVE.cx:null,o=cx&&cx.comps[0]; if(!o) return null;
  const i=Math.min(1439,Math.max(0,PSYT)),tr=LIVE.tr; let g='',rows='';
  g+=`<path d="${Array.from({length:144},(_,k)=>k*10).map((k,j)=>(j?'L':'M')+X(tr[k].tout).toFixed(1)+','+Y(o.Wo[k]).toFixed(1)).join(' ')}" fill="none" stroke="#b8c2d0" stroke-width="3" stroke-linecap="round" opacity=".7"/>`;
  const O={n:'Outdoor',T:tr[i].tout,W:o.Wo[i],c:'#8ea0b8'},R={n:o.mix?'Mixed':'After recovery',T:o.Tr[i],W:o.Wr[i],c:'#f0932b'},Sp={n:'Supply',T:o.Ts[i],W:o.Ws[i],c:'#1a9a4a'},E={n:'Extract (room)',T:LV_ZONE_T,W:Psy.W(LV_ZONE_T,LV_ZONE_RH,P),c:'#2b6fd6'},Xh={n:'Exhaust',T:o.Tx[i],W:o.Wx[i],c:'#7d52d8'};
  const on=!!o.on[i],path=on?(o.hasRec||o.mix?[O,R,Sp,E]:[O,Sp,E]):[O],pts=on?(o.hasRec?[O,R,Sp,E,Xh]:o.mix?[O,R,Sp,E]:[O,Sp,E]):[O],near=(a,b)=>Math.abs(a.T-b.T)<.3&&Math.abs(a.W-b.W)<.1;
  for(let k=1;k<path.length;k++) g+=`<line x1="${X(path[k-1].T)}" y1="${Y(path[k-1].W)}" x2="${X(path[k].T)}" y2="${Y(path[k].W)}" stroke="#555" stroke-width="1.6" stroke-dasharray="5 3" marker-end="url(#psyA_room)"/>`;
  if(on&&o.hasRec) g+=`<line x1="${X(E.T)}" y1="${Y(E.W)}" x2="${X(Xh.T)}" y2="${Y(Xh.W)}" stroke="#7d52d8" stroke-width="1.4" stroke-dasharray="4 3"/>`;
  pts.forEach((q,k)=>{ const same=k>0&&near(pts[k-1],q);
    g+=`<rect x="${X(q.T)-4.5}" y="${Y(q.W)-4.5}" width="9" height="9" fill="${q.c}" stroke="#fff" stroke-width="1.5"/>`;
    if(!same) g+=`<text x="${X(q.T)+8}" y="${Y(q.W)+14}" font-size="10" fill="#555">${q.n}${pts[k+1]&&near(pts[k+1],q)?' = '+pts[k+1].n.toLowerCase():''}</text>`; });
  rows=pts.map(q=>`<tr><td><i style="display:inline-block;width:10px;height:10px;background:${q.c}"></i> ${q.n}</td><td>${psyF(q.T,1)} °C</td><td>${psyF(Psy.RH(q.T,q.W,P),0)} %</td><td>${psyF(q.W,1)} g/kg</td><td>${psyF(Psy.h(q.T,q.W),1)} kJ/kg</td></tr>`).join('');
  return {g,rows,note:on?'':'The air system is stopped at this time (it runs 06:00–22:00); only the outdoor state is shown.'};
}

/* The chart as one SVG string, for the window and for the download (o.mm = width in mm). */
function psySVG(items,o){
  const c=psyChart(),P=psyOf().P,W=720,H=460,ml=48,mr=18,mt=16,mb=42,pw=W-ml-mr,ph=H-mt-mb,n=v=>v===''||v==null||!isFinite(+v)?null:+v;
  const Ts=items.map(q=>q.T),Ws=items.map(q=>q.W);
  let x0=n(c.tmin),x1=n(c.tmax),wMax=n(c.wmax);
  if(x0===null) x0=Ts.length?Math.min(0,Math.floor((Math.min(...Ts)-5)/5)*5):-15;
  if(x1===null) x1=Ts.length?Math.max(40,Math.ceil((Math.max(...Ts)+5)/5)*5):45;
  if(x1<=x0+5) x1=x0+5;
  if(wMax===null||wMax<=0) wMax=Ws.length?Math.max(20,Math.ceil((Math.max(...Ws)+3)/5)*5):30;
  const X=t=>ml+(t-x0)/(x1-x0)*pw,Y=w=>mt+ph*(1-w/wMax),tStep=(x1-x0)<=40?5:(x1-x0)<=100?10:20,wStep=wMax<=12?2:wMax<=30?5:wMax<=60?10:20;
  let g='';
  for(let t=Math.ceil(x0/tStep)*tStep;t<=x1;t+=tStep) g+=`<line x1="${X(t)}" y1="${mt}" x2="${X(t)}" y2="${mt+ph}" stroke="#eee8da"/><text x="${X(t)}" y="${mt+ph+15}" font-size="10.5" text-anchor="middle" fill="#6b7385">${t}</text>`;
  for(let w=0;w<=wMax;w+=wStep) g+=`<line x1="${ml}" y1="${Y(w)}" x2="${ml+pw}" y2="${Y(w)}" stroke="#eee8da"/><text x="${ml-6}" y="${Y(w)+3.5}" font-size="10.5" text-anchor="end" fill="#6b7385">${w}</text>`;
  const step=Math.max(.25,(x1-x0)/160),curve=rh=>{let d='',pen='M'; for(let t=x0;t<=x1+1e-9;t+=step){const w=Psy.W(t,rh,P); if(w>wMax){pen='M';continue;} d+=`${pen}${X(t).toFixed(1)},${Y(w).toFixed(1)} `; pen='L';} return d;};
  [10,20,30,40,50,60,70,80,90].forEach(rh=>{ g+=`<path d="${curve(rh)}" fill="none" stroke="#c9d6e6" stroke-width="1"/>`;
    const t=Math.min(x1-1,x0+(x1-x0)*([10,20,30].includes(rh)?.87:rh<60?.8:.73)),w=Psy.W(t,rh,P); if(w<wMax&&t>x0) g+=`<text x="${X(t)}" y="${Y(w)-3}" font-size="9" fill="#8b9bb0">${rh} %</text>`; });
  g+=`<path d="${curve(100)}" fill="none" stroke="#2b6fd6" stroke-width="2"/>`;
  { const t=x0+(x1-x0)*.05,w=Psy.W(t,100,P); if(w<wMax) g+=`<text x="${X(t)}" y="${Y(w)-8}" font-size="10" fill="#2b6fd6">saturation 100 %</text>`; }
  g+=`<text x="${ml+pw/2}" y="${H-6}" font-size="11.5" text-anchor="middle" fill="#1d2430">Dry-bulb temperature, °C</text><text transform="translate(13 ${mt+ph/2}) rotate(-90)" font-size="11.5" text-anchor="middle" fill="#1d2430">Humidity ratio, g/kg dry air</text>`;
  g+=`<text x="${ml+pw}" y="${mt-3}" font-size="9" text-anchor="end" fill="#8b9bb0">${psyF(P,1)} kPa</text>`;
  let body='',live=null; const lv=c.live!==false?psyLive(X,Y,P):null; if(lv){live=lv;body+=lv.g;}
  items.forEach(q=>{ if(q.prev&&q.proc!=='none'){ const col=PSY_COL[q.proc]||'#555'; body+=`<line x1="${X(q.prev.T)}" y1="${Y(q.prev.W)}" x2="${X(q.T)}" y2="${Y(q.W)}" stroke="${col}" stroke-width="2" marker-end="url(#psyA_${q.proc})"/>`; } });
  const groups=[]; items.forEach(q=>{ const gr=groups.find(x=>Math.abs(x.T-q.T)<.3&&Math.abs(x.W-q.W)<.1); if(gr) gr.l.push(q.label); else groups.push({T:q.T,W:q.W,l:[q.label]}); });
  groups.forEach(q=>{ body+=`<circle cx="${X(q.T)}" cy="${Y(q.W)}" r="4.8" fill="#1d2430" stroke="#fff" stroke-width="1.5"/><text x="${X(q.T)+7}" y="${Y(q.W)-6}" font-size="11.5" font-weight="700" fill="#1d2430" stroke="#fff" stroke-width="3" paint-order="stroke">${q.l.join(', ')}</text>`; });
  let tab='';
  if(c.vals&&items.length){ const rows=items.slice(0,16),w=292,h=rows.length*13+10;
    tab=`<rect x="${ml+8}" y="${mt+8}" width="${w}" height="${h}" fill="#fff" fill-opacity=".92" stroke="#c9d6e6"/>`+rows.map((q,k)=>`<text x="${ml+14}" y="${mt+21+k*13}" font-size="9.5" fill="#1d2430"><tspan font-weight="700">${q.label}</tspan> ${esc(q.name).slice(0,22)}: ${psyF(q.T,1)} °C · ${psyF(q.RH,0)} % · ${psyF(q.W,1)} g/kg</text>`).join(''); }
  const defs=`<defs><clipPath id="psyClip"><rect x="${ml}" y="${mt}" width="${pw}" height="${ph}"/></clipPath>`+Object.keys(PSY_COL).map(k=>`<marker id="psyA_${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${PSY_COL[k]}"/></marker>`).join('')+`</defs>`;
  const size=o&&o.mm?`width="${o.mm}mm" height="${(o.mm*H/W).toFixed(1)}mm"`:`width="100%"`;
  return {live,svg:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" ${size} font-family="Helvetica, Arial, sans-serif"><rect width="${W}" height="${H}" fill="#fff"/>${defs}${g}<g clip-path="url(#psyClip)">${body}</g>${tab}<rect x="${ml}" y="${mt}" width="${pw}" height="${ph}" fill="none" stroke="#9aa5b6"/></svg>`};
}

function psyDownload(kind){
  const c=psyChart(),mm=Math.max(60,Math.min(1000,num(c.mm,180))),items=psyPoints().items,svg=psySVG(items,{mm}).svg,fn=fileSlug()+'-psychrometric';
  const save=(blob,ext)=>{const a=document.createElement('a');a.download=fn+'.'+ext;a.href=URL.createObjectURL(blob);document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);};
  if(kind==='svg'){ save(new Blob([svg],{type:'image/svg+xml'}),'svg'); return; }
  const px=Math.round(mm/25.4*300),img=new Image();
  img.onload=()=>{ const cv=document.createElement('canvas'); cv.width=px; cv.height=Math.round(px*460/720); const x=cv.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,cv.width,cv.height); x.drawImage(img,0,0,cv.width,cv.height);
    cv.toBlob(b=>b?save(b,'png'):toast('Could not make the PNG.'),'image/png'); };
  img.onerror=()=>toast('Could not make the PNG.');
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
}

/* Add a state point on an air pipe (Inspect > + State point). */
function psyAddPipePoint(pid){
  const c=psyChart(),ps=psyOf(); if(c.pts.some(s=>s.pipe===pid)){toast('That pipe already has a state point.');return;}
  let T=ps.T,RH=ps.RH; const st=ps.on?(()=>{try{return psyAirPath().pipeState[pid];}catch(e){return null;}})():null; if(st){T=st.T;RH=Psy.RH(st.T,st.W,ps.P);}
  c.pts.push({id:'s'+Date.now().toString(36)+c.pts.length,pipe:pid,name:'Pipe '+pid,T:+psyF(T,1),RH:+psyF(RH,0),follow:true});
  c.labels=true; changed(); toast('State point added on '+pid+' · see the Psychro chart',true);
}

function openPsyChart(){
  const m=$('#psyPanel'); m.style.display='flex'; const box=m.querySelector('.modal'); box.style.width='900px';
  if(PSYT==null) PSYT=liveOn()&&LIVE.tr?Math.floor(LIVE.t):840;
  const draw=()=>{
    const c=psyChart(),ps=psyOf(),pp=psyPoints(),items=pp.items,ch=psySVG(items,{}),live=ch.live;
    const opt=(v,cur)=>Object.keys(PSY_PROC).map(k=>`<option value="${k}"${k===cur?' selected':''}>${PSY_PROC[k]}</option>`).join('');
    const rows=items.map((q,k)=>{
      const ed=q.kind==='auto'?'<span class="small muted" title="Follows the air path; editing T or RH fixes this point">auto</span>':q.kind==='pipe'?'<span class="small muted">pipe '+esc(q.pipe)+'</span>':'<span class="small muted">chart</span>';
      const sel=`<select data-f="proc" data-i="${k}" style="max-width:190px"><option value="">${q.procSet?'Automatic':'Automatic: '+PSY_PROC[q.proc]}</option>${opt(0,q.procSet?q.proc:'')}</select>`;
      return `<tr><td><b>${q.label}</b></td><td>${q.kind==='chart'?`<input data-f="name" data-i="${k}" value="${esc(q.name)}" style="width:120px">`:esc(q.name)}<br>${ed}</td>
        <td><input type="number" data-f="T" data-i="${k}" value="${psyF(q.T,1)}" step="any" style="width:62px"> °C</td><td><input type="number" data-f="RH" data-i="${k}" value="${psyF(q.RH,0)}" min="1" max="100" step="any" style="width:56px"> %</td>
        <td>${psyF(q.W,2)} g/kg</td><td>${psyF(q.h,1)} kJ/kg</td><td>${k?sel:'<span class="small muted">first point</span>'}</td>
        <td style="white-space:nowrap">${q.kind!=='auto'&&k>0&&items[k-1].kind!=='auto'?`<button class="btn" data-a="up" data-i="${k}" title="Move up">↑</button> `:''}<button class="btn" data-a="del" data-i="${k}" title="Delete">✕</button></td></tr>`; }).join('');
    const hidden=Object.keys(c.over).length;
    box.innerHTML=`<button class="x" id="psyX">×</button><h3>Psychrometric chart</h3>
     <p class="small muted" style="margin:-6px 0 10px">State points of the air side. With the calculation on, points are placed along the air path (fans, coils, heaters, mixing boxes, the room); add your own below, or on an air pipe from Inspect.</p>
     <div class="row" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:6px"><label class="c" style="margin:0"><input type="checkbox" id="psOn" ${ps.on?'checked':''}> Results calculation (same as in Results)</label>
      Outdoor air <input type="number" id="psT" value="${ps.T}" style="width:56px"> °C <input type="number" id="psRH" value="${ps.RH}" style="width:56px"> %RH · Airflow <input type="number" id="psQ" value="${ps.flow}" style="width:70px"> m³/h · Pressure <input type="number" id="psP" value="${ps.P}" step="any" style="width:76px"> kPa</div>
     <div class="row" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:8px">Range: dry-bulb <input type="number" id="rTmin" value="${c.tmin}" placeholder="auto" style="width:58px"> to <input type="number" id="rTmax" value="${c.tmax}" placeholder="auto" style="width:58px"> °C · humidity ratio max <input type="number" id="rWmax" value="${c.wmax}" placeholder="auto" style="width:58px"> g/kg
      <label class="c" style="margin:0"><input type="checkbox" id="oVals" ${c.vals?'checked':''}> Value table on chart</label>
      <label class="c" style="margin:0"><input type="checkbox" id="oLab" ${c.labels?'checked':''}> Labels on air pipes</label>
      <label class="c" style="margin:0"><input type="checkbox" id="oTint" ${c.tint?'checked':''}> Tint pipes by process</label></div>
     ${live?`<div class="row" style="margin-bottom:6px"><label class="lvl">Running simulation, time <input type="range" id="psyT" min="0" max="1439" step="10" value="${PSYT}" style="width:300px"> <b>${lvClock(PSYT)}</b></label> <label class="c" style="margin:0 0 0 8px"><input type="checkbox" id="oLive" checked> show</label></div>`:(liveOn()&&LIVE.cx&&LIVE.cx.comps[0]?`<div class="row" style="margin-bottom:6px"><label class="c" style="margin:0"><input type="checkbox" id="oLive"> Show the running simulation (squares)</label></div>`:'')}
     <div style="border:1px solid var(--line);border-radius:10px;overflow:hidden">${ch.svg}</div>
     <div class="small" style="margin:6px 0 4px;display:flex;flex-wrap:wrap;gap:12px">${['heat','cool','dehum','humid','mix'].map(k=>`<span><i style="display:inline-block;width:16px;height:3px;background:${PSY_COL[k]};vertical-align:middle"></i> ${PSY_PROC[k]}</span>`).join('')}</div>
     ${items.length?`<table class="tb" style="margin-top:6px"><tr><th></th><th>Point</th><th>Temperature</th><th>RH</th><th>Humidity ratio</th><th>Enthalpy</th><th>Process into this point</th><th></th></tr>${rows}</table>`
       :`<p class="small muted" style="margin-top:8px">No points yet. Tick the Results calculation with an air system drawn (for example the Dehumidifying air handler starter), or add a chart point.</p>`}
     <div class="row" style="margin-top:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button class="btn" id="psAdd">+ Chart point</button>${hidden?`<button class="btn" id="psReset">Restore automatic points</button>`:''}
      <span style="flex:1"></span>Download width <input type="number" id="psMM" value="${c.mm}" min="60" max="1000" style="width:64px"> mm <button class="btn" id="psSvg">SVG</button><button class="btn" id="psPng">PNG</button></div>
     ${live&&live.rows?`<table class="tb" style="margin-top:8px"><tr><th>Running simulation</th><th>Temperature</th><th>RH</th><th>Humidity ratio</th><th>Enthalpy</th></tr>${live.rows}</table>`:''}
     ${live&&live.note?`<p class="small muted" style="margin-top:6px">${live.note}</p>`:''}`;
    const g=id=>box.querySelector('#'+id), numOr=(v,d)=>v===''?'':num(v,d);
    g('psyX').onclick=()=>m.style.display='none';
    g('psOn').onchange=e=>{ps.on=e.target.checked;changed();draw();};
    g('psT').onchange=e=>{ps.T=num(e.target.value,32);changed();draw();}; g('psRH').onchange=e=>{ps.RH=Math.max(1,Math.min(100,num(e.target.value,60)));changed();draw();};
    g('psQ').onchange=e=>{ps.flow=num(e.target.value,3000);changed();draw();}; g('psP').onchange=e=>{ps.P=Math.max(30,num(e.target.value,101.325));changed();draw();};
    g('rTmin').onchange=e=>{c.tmin=numOr(e.target.value);draw();}; g('rTmax').onchange=e=>{c.tmax=numOr(e.target.value);draw();}; g('rWmax').onchange=e=>{c.wmax=numOr(e.target.value);draw();};
    g('oVals').onchange=e=>{c.vals=e.target.checked;draw();};
    g('oLab').onchange=e=>{c.labels=e.target.checked;changed();draw();}; g('oTint').onchange=e=>{c.tint=e.target.checked;changed();draw();};
    const ol=g('oLive'); if(ol) ol.onchange=e=>{c.live=e.target.checked;draw();};
    const sl=g('psyT'); if(sl) sl.oninput=e=>{PSYT=+e.target.value;draw();g('psyT').focus();};
    g('psAdd').onclick=()=>{c.pts.push({id:'s'+Date.now().toString(36)+c.pts.length,name:'Point',T:22,RH:50});changed();draw();};
    const rs=g('psReset'); if(rs) rs.onclick=()=>{c.over={};changed();draw();};
    g('psMM').onchange=e=>{c.mm=Math.max(60,Math.min(1000,num(e.target.value,180)));draw();};
    g('psSvg').onclick=()=>psyDownload('svg'); g('psPng').onclick=()=>psyDownload('png');
    box.querySelectorAll('[data-f]').forEach(el=>el.onchange=()=>{
      const q=items[+el.dataset.i],f=el.dataset.f,v=el.value; if(!q) return;
      if(f==='name'){ q.stored.name=v.slice(0,40); }
      else if(f==='proc'){ if(q.kind==='auto'){ (c.over[q.key]=c.over[q.key]||{}); if(v) c.over[q.key].proc=v; else delete c.over[q.key].proc; } else if(v) q.stored.proc=v; else delete q.stored.proc; }
      else{ const T=f==='T'?num(v,q.T):q.T,RH=Math.max(1,Math.min(100,f==='RH'?num(v,q.RH):q.RH));
        if(q.kind==='auto'){ const o=c.over[q.key]=c.over[q.key]||{}; o.T=T; o.RH=RH; } else { q.stored.T=T; q.stored.RH=RH; q.stored.follow=false; } }
      changed(); draw(); });
    box.querySelectorAll('[data-a]').forEach(el=>el.onclick=()=>{
      const q=items[+el.dataset.i]; if(!q) return;
      if(el.dataset.a==='del'){ if(q.kind==='auto'){(c.over[q.key]=c.over[q.key]||{}).hide=true;} else c.pts=c.pts.filter(s=>s!==q.stored); }
      else{ const k=c.pts.indexOf(q.stored); if(k>0){c.pts.splice(k,1);c.pts.splice(k-1,0,q.stored);} }
      changed(); draw(); });
  };
  draw(); m.onclick=e=>{if(e.target===m)m.style.display='none';};
}
