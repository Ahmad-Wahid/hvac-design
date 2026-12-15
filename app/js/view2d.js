/* 2D schematic view: render + interaction */
const V={x:40,y:20,k:1};
const CATFILL={G:'#ffe1d6',S:'#fff0c9',T:'#dcf3e6',W:'#e9e2fa',P:'#e3edfb'};
let GUIDES=[]; let MOUSE={x:0,y:0};
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');

function toast(msg,ok,ms){const t=$('#toast');t.textContent=msg;t.className='toast'+(ok?' ok':'');clearTimeout(toast._t);toast._t=setTimeout(()=>t.classList.add('fade'),ms||2200);}
function labelLines(n){ if(n.length<=17) return [n]; const i=n.indexOf(' ('); if(i>0) return [n.slice(0,i),n.slice(i+1)];
  let best=-1;for(let k=0;k<n.length;k++)if(n[k]===' '&&(best<0||Math.abs(k-n.length/2)<Math.abs(best-n.length/2)))best=k; return best>0?[n.slice(0,best),n.slice(best+1)]:[n]; }

function unitSVG(u,o={}){
  const d=defOf(u),{w,h}=usize(u); let body=symbolSVG(d,w,h,{uid:u.id,pm:portModes(u)});
  if(CFG.colorFill) body=body.replace(/fill="#fff"/g,`fill="${CATFILL[d.cat]}"`);
  const tf=`translate(${u.x} ${u.y}) rotate(${u.rot||0}) scale(${u.mir?-1:1} 1) translate(${-w/2} ${-h/2})`;
  const b=bbox(u); const lines=labelLines(u.name||''); let lab='';
  const fsz=o.fs||8;
  if(u.name&&CFG.showLabels) lab=lines.map((l,i)=>`<text x="${u.x}" y="${b.y+b.h+fsz+1+i*(fsz+1)}" font-size="${fsz}" text-anchor="middle" class="ulab">${esc(l)}</text>`).join('');
  return `<g class="unit${(!o.exp&&SEL.kind==='unit'&&SEL.id===u.id)?' sel':''}" data-unit="${u.id}">${o.exp?'':`<rect class="hit" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"/>`}<g transform="${tf}">${body}</g>${lab}</g>`;
}
function hopPath(pts,others){
  let d=`M${pts[0].x},${pts[0].y}`; const r=3.6;
  for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i];
    if(CFG.hops&&a.y===b.y&&a.x!==b.x){ const s=Math.sign(b.x-a.x); const cr=[];
      others.forEach(o=>{for(let j=1;j<o.length;j++){const c=o[j-1],e=o[j];if(c.x===e.x&&c.y!==e.y){const y0=Math.min(c.y,e.y),y1=Math.max(c.y,e.y);
        if(c.x>Math.min(a.x,b.x)+r+3&&c.x<Math.max(a.x,b.x)-r-3&&a.y>y0+1&&a.y<y1-1)cr.push(c.x);}}});
      cr.sort((p,q)=>s*(p-q)); cr.forEach(x=>{d+=` L${x-s*r},${a.y} A${r},${r} 0 0 ${s>0?1:0} ${x+s*r},${a.y}`;});
    }
    d+=` L${b.x},${b.y}`;}
  return d;
}
/* Which way does a pipe or wire carry its flow? 'f' = from its a end to its b end, 'b' = the other way, 'bi' = either way.
   In the Live demo the actual flow decides (LIVE.am, set every minute from the simulation). Otherwise the nozzles decide: an 'out' nozzle
   pushes into the pipe, an 'in' nozzle pulls from it, and a nozzle with no stated direction (house, grid, battery, buses) can do either. */
function pipeModeStatic(pp){
  const ua=unit(pp.a.u),ub=unit(pp.b.u),pa=ua&&findPort(ua,pp.a.p),pb=ub&&findPort(ub,pp.b.p); if(!pa||!pb) return 'f';
  const sc=d=>d==='out'?1:d==='in'?-1:0,n=sc(pa.dir)-sc(pb.dir); return n>0?'f':n<0?'b':'bi';
}
const pipeModeNow=pp=>(typeof LIVE!=='undefined'&&LIVE.on&&LIVE.am&&LIVE.am[pp.id])||pipeModeStatic(pp);
/* arrow mode of every nozzle of a part: from the pipes joined to it ('out' = flow leaves the part there), else the nozzle's own direction */
function portModes(u){
  const res={}; defOf(u).ports.forEach(p=>{const ms=[];
    S.pipes.forEach(pp=>{const m=pipeModeNow(pp); if(pp.a.u===u.id&&pp.a.p===p.id) ms.push(m==='f'?'out':m==='b'?'in':'bi'); if(pp.b.u===u.id&&pp.b.p===p.id) ms.push(m==='f'?'in':m==='b'?'out':'bi');});
    if(ms.length) res[p.id]=ms.every(x=>x===ms[0])?ms[0]:'bi';});
  return res;
}
/* the Live demo calls this after setting LIVE.am: the arrows on the drawing follow the flow without redrawing it */
function arrowsFollowFlow(){
  S.pipes.forEach(pp=>arrowSet(document.querySelector(`[data-pipe-arrow="${pp.id}"]`),pipeModeNow(pp)));
  S.units.forEach(u=>{const pm=portModes(u); defOf(u).ports.forEach(p=>{const g=document.querySelector(`[data-pa="${u.id}|${p.id}"]`); if(g) arrowSet(g,pm[p.id]||(p.dir==='bi'?'none':p.dir));});});
}
function pipesSVG(o={}){
  const routes={};S.pipes.forEach(p=>routes[p.id]=routePipe(p));
  const arr=S.pipes; let out='';
  arr.forEach((p,i)=>{
    const pts=routes[p.id]; if(pts.length<2) return;
    const f=FLUIDS[p.f]||FLUIDS.w, col=f.color;
    const d=hopPath(pts,arr.slice(0,i).map(q=>routes[q.id]));
    const sel=!o.exp&&SEL.kind==='pipe'&&SEL.id===p.id;
    out+=`<g class="pp" data-pipe="${p.id}">`+(o.exp?'':`<path class="pipe-hit" d="${d}"/>`)+`<path class="pipe${sel?' sel':''}" d="${d}" stroke="${col}" stroke-width="1.5"${f.dash?` stroke-dasharray="${f.dash}"`:''}/>`;
    if(CFG.flowArrows){ // flow arrow on the longest segment
      let bi=0,bl=0;for(let k=1;k<pts.length;k++){const l=Math.abs(pts[k].x-pts[k-1].x)+Math.abs(pts[k].y-pts[k-1].y);if(l>bl){bl=l;bi=k;}}
      if(bl>26){const a=pts[bi-1],b=pts[bi];const mx=(a.x+b.x)/2,my=(a.y+b.y)/2,dx=Math.sign(b.x-a.x),dy=Math.sign(b.y-a.y),m=pipeModeNow(p);
        const tri=(cx,cy,ax,ay,cls,on)=>`<polygon class="${cls}" style="${on?'':'display:none'}" points="${cx+ax*4},${cy+ay*4} ${cx-ax*2-ay*3},${cy-ay*2+ax*3} ${cx-ax*2+ay*3},${cy-ay*2-ax*3}" fill="${col}" stroke="none"/>`;
        out+=`<g class="parr" data-pipe-arrow="${p.id}" data-m="${m}">`+tri(mx,my,dx,dy,'mf',m==='f')+tri(mx,my,-dx,-dy,'mb',m==='b')+tri(mx+dx*3.5,my+dy*3.5,dx,dy,'mx',m==='bi')+tri(mx-dx*3.5,my-dy*3.5,-dx,-dy,'mx',m==='bi')+`</g>`;}
    }
    out+='</g>';
  });
  return {svg:out,routes};
}
function overlaySVG(){
  let s='';
  GUIDES.forEach(g=>{s+= g.v?`<line x1="${g.v}" y1="-5000" x2="${g.v}" y2="5000" stroke="#f59e0b" stroke-width=".7" stroke-dasharray="4 3"/>`:`<line x1="-5000" y1="${g.h}" x2="5000" y2="${g.h}" stroke="#f59e0b" stroke-width=".7" stroke-dasharray="4 3"/>`;});
  // ports hit circles + selection handles
  S.units.forEach(u=>{defOf(u).ports.forEach(p=>{const w=portWorld(u,p);const pend=PEND&&PEND.u===u.id&&PEND.p===p.id;
    const k=PEND&&!pend?(connectCheck(PEND,{u:u.id,p:p.id})?' bad':' ok'):'';      // while a connection is pending: green = can join, grey = cannot
    s+=`<circle class="port${pend?' pend':''}${k}" cx="${w.x}" cy="${w.y}" r="${pend?4:k===' ok'?4.2:3.2}" fill-opacity="${pend?1:.01}" stroke-opacity="${pend?1:.01}" data-port="${u.id}|${p.id}"></circle>`;});});
  if(SEL.kind==='unit'){const u=unit(SEL.id);if(u){const b=bbox(u);const x0=b.x-3,y0=b.y-3,x1=b.x+b.w+3,y1=b.y+b.h+3;
    s+=`<rect class="selbox" x="${x0}" y="${y0}" width="${x1-x0}" height="${y1-y0}" fill="none" stroke="#0d9488" stroke-dasharray="3 2" stroke-width=".9" pointer-events="none"/>`;
    [[x0,y0,'nw'],[(x0+x1)/2,y0,'n'],[x1,y0,'ne'],[x1,(y0+y1)/2,'e'],[x1,y1,'se'],[(x0+x1)/2,y1,'s'],[x0,y1,'sw'],[x0,(y0+y1)/2,'w']].forEach(([x,y,c])=>{
      s+=`<rect class="handle" data-handle="${c}" x="${x-3}" y="${y-3}" width="6" height="6" style="cursor:${c}-resize"/>`;});}}
  if(PEND){const u=unit(PEND.u);if(u){const w=portWorld(u,findPort(u,PEND.p));s+=`<line id="rubber" x1="${w.x}" y1="${w.y}" x2="${MOUSE.x}" y2="${MOUSE.y}" stroke="#0d9488" stroke-width="1.2" stroke-dasharray="4 3" pointer-events="none"/>`;}}
  return s;
}
function render2D(){
  const pp=pipesSVG();
  $('#gPipes').innerHTML=pp.svg;
  $('#gUnits').innerHTML=S.units.map(u=>unitSVG(u)).join('');
  $('#gOver').innerHTML=overlaySVG();
  if(typeof LIVE!=='undefined'&&LIVE.on)liveBuild();
  applyView();
}
function renderOverlayOnly(){ $('#gOver').innerHTML=overlaySVG(); }
function applyView(){
  const t=`translate(${V.x} ${V.y}) scale(${V.k})`; $('#world').setAttribute('transform',t); $('#gridRect').setAttribute('transform',t);
  $('#zFit').textContent=Math.round(V.k*100)+'%';
  $('#gridRect').style.display=CFG.showGrid?'':'none';
}
function svgPoint(e){const r=$('#cv').getBoundingClientRect();return {x:(e.clientX-r.left-V.x)/V.k,y:(e.clientY-r.top-V.y)/V.k,sx:e.clientX-r.left,sy:e.clientY-r.top};}
function fitView2D(){
  const r=$('#cv').getBoundingClientRect(); const b=worldBounds(); const pad=r.width<720?14:50;
  const live=typeof LIVE!=='undefined'&&LIVE.on, exL=live?(r.width<720?44:64):0, exR=live?(r.width<720?50:130):0, avail=r.width-exL-exR;
  const lg=b.h; V.k=Math.max(.2,Math.min(1.4,(avail-pad*2)/Math.max(b.w,1),(r.height-pad*2-60)/Math.max(lg+90,1)));
  V.x=exL+(avail-b.w*V.k)/2-b.x*V.k; V.y=(r.height-(b.h+90)*V.k)/2-b.y*V.k+70*V.k; applyView();
}
function zoomAt(sx,sy,f){const k=Math.max(.15,Math.min(6,V.k*f));V.x=sx-(sx-V.x)*(k/V.k);V.y=sy-(sy-V.y)*(k/V.k);V.k=k;applyView();}

function selectUnit(id){SEL.kind='unit';SEL.id=id;}
function selectPipe(id){SEL.kind='pipe';SEL.id=id;}

function initView2D(){
  const cv=$('#cv'); let drag=null;
  const PTR=new Map(); let pinch=null,lp=null,lpx=0,lpy=0;          // active pointers (touch pinch), long-press timer
  const openUnitCtx=(id,x,y)=>{
    selectUnit(id); renderAll();
    const items=[['Rotate 90° (R)',()=>{unit(id).rot=((unit(id).rot||0)+90)%360;changed();}],['Mirror (F)',()=>{unit(id).mir=unit(id).mir?0:1;changed();}],['Duplicate',()=>dupUnit(id)],['Delete',()=>{removeUnit(id);clearSel();changed();}]];
    showCtx(x,y,items);
  };
  cv.addEventListener('contextmenu',e=>{e.preventDefault();
    const t=e.target.closest('[data-unit]'); if(!t){hideCtx();return;}
    openUnitCtx(t.dataset.unit,e.clientX,e.clientY);
  });
  const endPtr=e=>{PTR.delete(e.pointerId); if(lp){clearTimeout(lp);lp=null;} if(pinch){ if(PTR.size<2)pinch=null; drag=null; return true;} return false;};
  document.addEventListener('pointerdown',e=>{ if(!e.target.closest('#ctxMenu')) hideCtx(); },true);
  cv.addEventListener('pointerdown',e=>{
    if(e.button===2) return;
    const pt=svgPoint(e); const tp=e.target.closest('[data-port]'); const th=e.target.closest('[data-handle]'); const tu=e.target.closest('[data-unit]'); const tpp=e.target.closest('[data-pipe]');
    try{cv.setPointerCapture(e.pointerId);}catch(_){}
    PTR.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(PTR.size===2){ if(lp){clearTimeout(lp);lp=null;} drag=null; const [a,b]=[...PTR.values()],r=cv.getBoundingClientRect();
      pinch={d:Math.hypot(a.x-b.x,a.y-b.y)||1,mx:(a.x+b.x)/2-r.left,my:(a.y+b.y)/2-r.top,V:{x:V.x,y:V.y,k:V.k}}; return; }
    if(PTR.size>2) return;
    if(tp){ const [uid,pid]=tp.dataset.port.split('|');
      if(!PEND){PEND={u:uid,p:pid};MOUSE=pt;renderOverlayOnly();toast('Click another nozzle to connect (Esc cancels)');}
      else if(PEND.u===uid&&PEND.p===pid){PEND=null;renderOverlayOnly();}
      else { const why=connectCheck(PEND,{u:uid,p:pid}); if(why){toast(why,false,5200);drag={kind:'none'};return;}      // refused: nothing is made, the connection stays pending so another nozzle can be picked
        const np=addPipe(PEND,{u:uid,p:pid}); PEND=null; if(np){selectPipe(np.id);toast('Connected '+np.id,true);} else if(ADDERR) toast(ADDERR); changed(); }
      drag={kind:'none'}; return; }
    if(th&&SEL.kind==='unit'){ const u=unit(SEL.id); drag={kind:'resize',h:th.dataset.handle,u,start:pt,o:{w:usize(u).w,h:usize(u).h,x:u.x,y:u.y}}; return; }
    if(tu){ const id=tu.dataset.unit; const u=unit(id);
      if(PEND){PEND=null;}
      selectUnit(id); renderAll(); drag={kind:'move',u,start:pt,o:{x:u.x,y:u.y},moved:false};
      if(e.pointerType==='touch'){lpx=e.clientX;lpy=e.clientY;lp=setTimeout(()=>{lp=null;if(drag&&drag.kind==='move'&&!drag.moved){drag=null;openUnitCtx(id,lpx,lpy);}},550);}
      return; }
    if(tpp){ selectPipe(tpp.dataset.pipe); renderAll(); drag={kind:'none'}; return; }
    // empty space: pan (and, on small screens, tuck the side drawers away)
    if(PEND){PEND=null;}
    if(typeof isCompact==='function'&&isCompact()&&(panelShown('left')||panelShown('right'))){setPanel('left',false);setPanel('right',false);}
    drag={kind:'pan',sx:e.clientX,sy:e.clientY,ox:V.x,oy:V.y,moved:false};
  });
  /* hover card of a nozzle: what it is for, its fluid and direction, what it can join; while a connection is pending also whether it can join the pending nozzle */
  const tip=document.createElement('div'); tip.id='nozTip'; document.body.appendChild(tip);
  const showTip=(e,tp)=>{ const [uid,pid]=tp.dataset.port.split('|'),u=unit(uid),p=u&&findPort(u,pid); if(!p){tip.style.display='none';return;}
    const def=defOf(u),[head,...rest]=nozText(def,p).split(':'),fl=FLUIDS[p.fluid].name,dir=p.dir==='in'?'inlet ▶':p.dir==='out'?'◀ outlet':'both ways';
    const joins=p.dir==='bi'?`any ${fl.toLowerCase()} nozzle`:['w','g'].includes(p.fluid)?`${fl.toLowerCase()}: an ${p.dir==='in'?'outlet':'inlet'}`:`${fl.toLowerCase()} nozzles`;
    const used=S.pipes.filter(q=>(q.a.u===uid&&q.a.p===p.id)||(q.b.u===uid&&q.b.p===p.id)).map(q=>q.id);
    let v=''; if(PEND&&!(PEND.u===uid&&PEND.p===pid)){const why=connectCheck(PEND,{u:uid,p:pid}); v=why?`<div class="nt-bad">✕ ${esc(why)}</div>`:'<div class="nt-ok">✔ Can join the nozzle you picked</div>';}
    tip.innerHTML=`<b>${esc(head)}</b>${rest.length?`<div>${esc(rest.join(':').trim())}</div>`:''}<div class="nt-m">${esc(u.name||def.name)} · ${esc(p.id)} · ${fl} · ${dir}</div><div class="nt-m">Joins: ${joins}${used.length?` · pipes: ${esc(used.join(', '))}`:''}</div>${v}`;
    tip.style.display='block'; const r=tip.getBoundingClientRect(); let x=e.clientX+14,y=e.clientY+14; if(x+r.width>innerWidth-6)x=Math.max(6,e.clientX-r.width-14); if(y+r.height>innerHeight-6)y=Math.max(6,e.clientY-r.height-14); tip.style.left=x+'px'; tip.style.top=y+'px'; };
  cv.addEventListener('pointermove',e=>{ const tp=e.target.closest&&e.target.closest('[data-port]'); if(tp&&(!drag||drag.kind==='none')) showTip(e,tp); else tip.style.display='none'; });
  cv.addEventListener('pointerleave',()=>{tip.style.display='none';});
  cv.addEventListener('pointerdown',e=>{ if(e.pointerType==='touch'){const tp=e.target.closest('[data-port]'); if(tp){showTip(e,tp); clearTimeout(showTip._t); showTip._t=setTimeout(()=>{tip.style.display='none';},3500);}} });      // touch: the card shows for a few seconds
  cv.addEventListener('pointermove',e=>{
    if(PTR.has(e.pointerId))PTR.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(lp&&Math.hypot(e.clientX-lpx,e.clientY-lpy)>8){clearTimeout(lp);lp=null;}
    if(pinch&&PTR.size>=2){ const [a,b]=[...PTR.values()],r=cv.getBoundingClientRect(),d=Math.hypot(a.x-b.x,a.y-b.y)||1,mx=(a.x+b.x)/2-r.left,my=(a.y+b.y)/2-r.top;
      const k=Math.max(.15,Math.min(6,pinch.V.k*d/pinch.d)),wx=(pinch.mx-pinch.V.x)/pinch.V.k,wy=(pinch.my-pinch.V.y)/pinch.V.k;
      V.k=k;V.x=mx-wx*k;V.y=my-wy*k;applyView();return; }
    const pt=svgPoint(e); MOUSE=pt;
    if(PEND&&!drag){const rb=$('#rubber');if(rb){rb.setAttribute('x2',pt.x);rb.setAttribute('y2',pt.y);}}
    if(!drag) return;
    if(drag.kind==='pan'){const dx=e.clientX-drag.sx,dy=e.clientY-drag.sy;if(Math.abs(dx)+Math.abs(dy)>3)drag.moved=true;V.x=drag.ox+dx;V.y=drag.oy+dy;applyView();}
    else if(drag.kind==='move'){const u=drag.u;let nx=drag.o.x+(pt.x-drag.start.x),ny=drag.o.y+(pt.y-drag.start.y);
      if(!drag.moved&&Math.hypot(pt.x-drag.start.x,pt.y-drag.start.y)<3) return; drag.moved=true;
      nx=snap2(nx,10);ny=snap2(ny,10);GUIDES=[];
      if(CFG.guides){S.units.forEach(o=>{if(o.id===u.id)return;if(Math.abs(o.x-nx)<=5){nx=o.x;GUIDES.push({v:o.x});}if(Math.abs(o.y-ny)<=5){ny=o.y;GUIDES.push({h:o.y});}});
        // align nozzle heights with connected neighbours
        S.pipes.forEach(p=>{if(p.a.u!==u.id&&p.b.u!==u.id)return;const mine=p.a.u===u.id?p.a:p.b,th=p.a.u===u.id?p.b:p.a;const ou=unit(th.u);const bx=u.x,by=u.y;u.x=nx;u.y=ny;
          const A=portWorld(u,findPort(u,mine.p)),B=portWorld(ou,findPort(ou,th.p));u.x=bx;u.y=by;
          if(A.dx!==0&&Math.abs(A.y-B.y)<=5){ny+=B.y-A.y;GUIDES.push({h:B.y});} else if(A.dy!==0&&Math.abs(A.x-B.x)<=5){nx+=B.x-A.x;GUIDES.push({v:B.x});}});}
      u.x=nx;u.y=ny;
      render2D(); }
    else if(drag.kind==='resize'){const u=drag.u,o=drag.o,c=drag.h;let w=o.w,h=o.h,x=o.x,y=o.y;const dx=pt.x-drag.start.x,dy=pt.y-drag.start.y;
      if(c.includes('e')){w=Math.max(16,o.w+dx);x=o.x+(w-o.w)/2;} if(c.includes('w')){w=Math.max(16,o.w-dx);x=o.x-(w-o.w)/2;}
      if(c.includes('s')){h=Math.max(16,o.h+dy);y=o.y+(h-o.h)/2;} if(c.includes('n')){h=Math.max(16,o.h-dy);y=o.y-(h-o.h)/2;}
      u.w=Math.round(w);u.h=Math.round(h);u.x=x;u.y=y;
      render2D();}
  });
  cv.addEventListener('pointercancel',e=>{endPtr(e);drag=null;});
  cv.addEventListener('pointerup',e=>{ if(endPtr(e)) return; if(!drag) return;
    if(drag.kind==='pan'&&!drag.moved){clearSel();renderAll();}
    if((drag.kind==='move'&&drag.moved)||drag.kind==='resize'){GUIDES=[];changed();}
    drag=null; });
  cv.addEventListener('wheel',e=>{e.preventDefault();const p=svgPoint(e);zoomAt(p.sx,p.sy,e.deltaY<0?1.12:1/1.12);},{passive:false});
  cv.addEventListener('dragover',e=>e.preventDefault());
  cv.addEventListener('drop',e=>{e.preventDefault();const id=e.dataTransfer.getData('text/eq');if(!id)return;const p=svgPoint(e);const u=addUnit(id,p.x,p.y);if(u){selectUnit(u.id);changed();}});
  $('#zIn').onclick=()=>{const r=cv.getBoundingClientRect();zoomAt(r.width/2,r.height/2,1.2);};
  $('#zOut').onclick=()=>{const r=cv.getBoundingClientRect();zoomAt(r.width/2,r.height/2,1/1.2);};
  $('#zFit').onclick=()=>fitView2D();
}
function dupUnit(id){const u=unit(id);const d=defOf(u);const n=addUnit(d.id,u.x+30,u.y+30,{name:u.name,s:JSON.parse(JSON.stringify(u.s||{})),rot:u.rot,mir:u.mir,w:u.w,h:u.h});selectUnit(n.id);changed();}
function showCtx(x,y,items){const m=$('#ctxMenu');m.innerHTML='';items.forEach(([t,f])=>{const b=document.createElement('button');b.textContent=t;b.onclick=()=>{hideCtx();f();};m.appendChild(b);});m.style.display='block';m.style.left=Math.max(6,Math.min(x,innerWidth-m.offsetWidth-6))+'px';m.style.top=Math.max(6,Math.min(y,innerHeight-m.offsetHeight-6))+'px';}
function hideCtx(){$('#ctxMenu').style.display='none';}
