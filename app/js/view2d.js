/* 2D schematic view: render + interaction */
const V={x:40,y:20,k:1};
const CATFILL={G:'#ffe1d6',S:'#fff0c9',T:'#dcf3e6',W:'#e9e2fa',P:'#e3edfb',A:'#dcecfb',C:'#e8edf3'};
let GUIDES=[]; let MOUSE={x:0,y:0};
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');

function toast(msg,ok){const t=$('#toast');t.textContent=msg;t.className='toast'+(ok?' ok':'');clearTimeout(toast._t);toast._t=setTimeout(()=>t.classList.add('fade'),2200);}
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
/* Jumps: where two pipes or wires cross without being joined, one of them makes a small arch over the other. All crossings are found together, so each gets
   exactly one jump whatever the order the pipes were drawn in: the level run jumps, or the upright one when the crossing is too close to a bend of the level run.
   Returns, for each pipe id, {jump: arches on its own runs, cross: every crossing on it (the flow arrow keeps clear of them)}; seg is the run's number, at the place along it. */
const HOP=5;   // radius of a jump
function crossings2(routes){
  const ids=Object.keys(routes),out={},H=[],V_=[]; ids.forEach(id=>{ out[id]={jump:[],cross:[]};
    for(let i=1;i<routes[id].length;i++){ const a=routes[id][i-1],b=routes[id][i],lv=Math.abs(a.y-b.y)<.01,up=Math.abs(a.x-b.x)<.01; if(lv===up) continue;
      const k=lv?'x':'y'; (lv?H:V_).push({id,seg:i,at:lv?a.y:a.x,lo:Math.min(a[k],b[k]),hi:Math.max(a[k],b[k])}); } });
  H.forEach(h=>V_.forEach(v=>{ const x=v.at,y=h.at; if(h.id===v.id||x<h.lo+.5||x>h.hi-.5||y<v.lo+.5||y>v.hi-.5) return;      // a run that only ends on the other does not cross it
    const ch=Math.min(x-h.lo,h.hi-x),cv=Math.min(y-v.lo,v.hi-y),level=ch>HOP||ch>=cv,j=level?h:v;
    out[j.id].jump.push({seg:j.seg,at:level?x:y,r:Math.max(.5,Math.min(HOP,(level?ch:cv)-.2))});
    out[h.id].cross.push({seg:h.seg,at:x}); out[v.id].cross.push({seg:v.seg,at:y}); }));
  return out;
}
function hopPath(pts,jumps){
  let d=`M${pts[0].x},${pts[0].y}`;
  for(let i=1;i<pts.length;i++){ const a=pts[i-1],b=pts[i],lv=Math.abs(a.y-b.y)<.01,k=lv?'x':'y',s=Math.sign(b[k]-a[k]),sw=s>0?1:0,P=(t,off)=>lv?`${t},${a.y-off}`:`${a.x+off},${t}`;      // level runs arch upwards, upright ones to the right
    const g=[]; (jumps||[]).filter(j=>j.seg===i).sort((p,q)=>s*(p.at-q.at)).forEach(j=>{ const l=g[g.length-1];
      if(l&&Math.abs(j.at-l.to)<l.r+j.r+3){l.to=j.at;l.r=Math.min(l.r,j.r);} else g.push({from:j.at,to:j.at,r:j.r}); });      // crossings close together share one wide arch
    g.forEach(({from,to,r})=>{ d+=` L${P(from-s*r,0)} A${r},${r} 0 0 ${sw} ${P(from,r)}`+(to!==from?` L${P(to,r)}`:'')+` A${r},${r} 0 0 ${sw} ${P(to+s*r,0)}`; });
    d+=` L${b.x},${b.y}`; }
  return d;
}
let PATH2={},PTS2={};   // the drawn line of every pipe, jumps included, and its points: the simulation lays its moving flow on the same line
const pipePts2=p=>PTS2[p.id]||routePipe(p);
const pipeD2=(p,pts)=>PATH2[p.id]||hopPath(pts);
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
  const routes=PTS2=routes2();
  const arr=S.pipes,X=CFG.hops?crossings2(routes):{}; let out=''; PATH2={}; const tags=psyDrawTags()||{};
  arr.forEach((p,i)=>{
    const pts=routes[p.id]; if(pts.length<2) return;
    const f=FLUIDS[p.f]||FLUIDS.w, tg=tags[p.id], col=(tg&&tg.color)||f.color;
    const d=PATH2[p.id]=hopPath(pts,X[p.id]&&X[p.id].jump);
    const sel=!o.exp&&SEL.kind==='pipe'&&SEL.id===p.id;
    out+=`<g class="pp" data-pipe="${p.id}">`+(o.exp?'':`<path class="pipe-hit" d="${d}"/>`)+`<path class="pipe${sel?' sel':''}" d="${d}" stroke="${col}" stroke-width="1.5"${f.dash?` stroke-dasharray="${f.dash}"`:''}/>`;
    if(CFG.flowArrows){ // flow arrow on the longest segment
      let bi=0,bl=0;for(let k=1;k<pts.length;k++){const l=Math.abs(pts[k].x-pts[k-1].x)+Math.abs(pts[k].y-pts[k-1].y);if(l>bl){bl=l;bi=k;}}
      if(bl>26){const a=pts[bi-1],b=pts[bi];const dx=Math.sign(b.x-a.x),dy=Math.sign(b.y-a.y),m=pipeModeNow(p),k=dx?'x':'y',mid=(a[k]+b[k])/2,cr=X[p.id]?X[p.id].cross.filter(c=>c.seg===bi):[];
        let sh=0; for(let n=0;n*2<bl-26;n++){ const t=(n%2?1:-1)*Math.ceil(n/2)*2; if(cr.every(c=>Math.abs(mid+t-c.at)>HOP+7)){sh=t;break;} }      // in the middle, or as near to it as leaves the crossings free
        const mx=(a.x+b.x)/2+(dx?sh:0),my=(a.y+b.y)/2+(dx?0:sh);
        const tri=(cx,cy,ax,ay,cls,on)=>`<polygon class="${cls}" style="${on?'':'display:none'}" points="${cx+ax*4},${cy+ay*4} ${cx-ax*2-ay*3},${cy-ay*2+ax*3} ${cx-ax*2+ay*3},${cy-ay*2-ax*3}" fill="${col}" stroke="none"/>`;
        out+=`<g class="parr" data-pipe-arrow="${p.id}" data-m="${m}">`+tri(mx,my,dx,dy,'mf',m==='f')+tri(mx,my,-dx,-dy,'mb',m==='b')+tri(mx+dx*3.5,my+dy*3.5,dx,dy,'mx',m==='bi')+tri(mx-dx*3.5,my-dy*3.5,-dx,-dy,'mx',m==='bi')+`</g>`;}
    }
    if(tg&&tg.label){ let bi=1,bl=0;for(let k=1;k<pts.length;k++){const l=Math.abs(pts[k].x-pts[k-1].x)+Math.abs(pts[k].y-pts[k-1].y);if(l>bl){bl=l;bi=k;}}
      const a=pts[bi-1],b=pts[bi]; out+=`<text x="${(a.x+b.x)/2}" y="${(a.y+b.y)/2-6}" font-size="10" font-weight="700" text-anchor="middle" fill="#1d2430" stroke="#fff" stroke-width="3" paint-order="stroke" pointer-events="none">${tg.label}</text>`; }
    out+='</g>';
  });
  joints2(routes).forEach(j=>{ const p=pipeById(j.id),tg=tags[j.id]; out+=`<circle cx="${j.x}" cy="${j.y}" r="2.4" fill="${(tg&&tg.color)||(FLUIDS[p.f]||FLUIDS.w).color}" pointer-events="none"/>`; });
  return {svg:out,routes};
}
function overlaySVG(){
  let s='';
  GUIDES.forEach(g=>{s+= g.v?`<line x1="${g.v}" y1="-5000" x2="${g.v}" y2="5000" stroke="#f59e0b" stroke-width=".7" stroke-dasharray="4 3"/>`:`<line x1="-5000" y1="${g.h}" x2="5000" y2="${g.h}" stroke="#f59e0b" stroke-width=".7" stroke-dasharray="4 3"/>`;});
  // ports hit circles + selection handles
  S.units.forEach(u=>{defOf(u).ports.forEach(p=>{const w=portWorld(u,p);const pend=PEND&&PEND.u===u.id&&PEND.p===p.id;
    s+=`<circle class="port${pend?' pend':''}" cx="${w.x}" cy="${w.y}" r="${pend?4:3.2}" fill-opacity="${pend?1:.01}" stroke-opacity="${pend?1:.01}" data-port="${u.id}|${p.id}"><title>${u.id}.${p.id} · ${FLUIDS[p.fluid].name} · ${p.dir==='in'?'in ▶':'◀ out'}</title></circle>`;});});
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
  const r=$('#cv').getBoundingClientRect(), b=drawBounds();
  if(!r.width||!r.height) return;
  const live=typeof LIVE!=='undefined'&&LIVE.on, narrow=r.width<720;
  const wide=live&&!isCompact()&&r.width>500&&r.height>300;
  // Keep the zoom bar and clock clear. Allow extra drawing space for live labels.
  const pad=narrow?14:50;
  let left=pad, right=pad;
  if(wide){ left=44; right=80; }
  else if(live){
    left+=innerWidth<720?24:narrow?44:64;
    right+=innerWidth<720?14:narrow?50:130;
  }
  const w=r.width-left-right, h=r.height-(wide?64:pad*2+60);
  const scaleX=w/Math.max(1,b.w+(wide?60:0)), scaleY=h/(b.h+(wide?80:90));
  V.k=Math.max(.2,Math.min(wide?1.6:1.4,scaleX,scaleY));
  V.x=left+(w-b.w*V.k)/2-b.x*V.k;
  V.y=(r.height-b.h*V.k)/2-b.y*V.k+(wide?18:25*V.k);
  applyView();
}
function revealSel(){   // phones/tablets: slide the view so the selected part stays in the strip the Inspect drawer leaves free
  if(SEL.kind!=='unit'||typeof isCompact!=='function'||!isCompact()||!panelShown('right')) return; const u=unit(SEL.id); if(!u) return;
  const r=$('#cv').getBoundingClientRect(), d=$('#right').getBoundingClientRect(), b=bbox(u), m=12, sheet=d.width>r.width*.8;
  const a0=sheet?V.y+(b.y-6)*V.k:V.x+b.x*V.k, a1=sheet?V.y+(b.y+b.h+22)*V.k:V.x+(b.x+b.w)*V.k, free=sheet?d.top-r.top:d.left-r.left;
  if(a0>=m&&a1<=free-m) return; const dv=a1-a0>free-2*m?m-a0:free/2-(a0+a1)/2; if(sheet)V.y+=dv; else V.x+=dv; applyView();
}
function zoomAt(sx,sy,f){const k=Math.max(.15,Math.min(6,V.k*f));V.x=sx-(sx-V.x)*(k/V.k);V.y=sy-(sy-V.y)*(k/V.k);V.k=k;applyView();}

function selectUnit(id){SEL.kind='unit';SEL.id=id;}
function selectPipe(id){SEL.kind='pipe';SEL.id=id;}

function initView2D(){
  const cv=$('#cv'); let drag=null;
  const PTR=new Map(); let pinch=null,lp=null,lpx=0,lpy=0;          // active pointers (touch pinch), long-press timer
  const openUnitCtx=(id,x,y)=>{
    selectUnit(id); renderAll();
    const items=[['Rotate 90° (R)',()=>turnUnit(unit(id),1)],['Mirror (F)',()=>turnUnit(unit(id),0,1)],['Duplicate',()=>dupUnit(id)],['Delete',()=>{removeUnit(id);clearSel();changed();}]];
    showCtx(x,y,items);
  };
  cv.addEventListener('contextmenu',e=>{e.preventDefault();
    const t=e.target.closest('[data-unit]'); if(!t){hideCtx();return;}
    openUnitCtx(t.dataset.unit,e.clientX,e.clientY);
  });
  const nearPorts=(pt,R)=>{const c=[]; S.units.forEach(u=>defOf(u).ports.forEach(p=>{const w=portWorld(u,p),sx=V.x+w.x*V.k,sy=V.y+w.y*V.k,d=Math.hypot(sx-pt.sx,sy-pt.sy); if(d<=R)c.push({u:u.id,p:p.id,d,sx,sy});})); return c.sort((a,b)=>a.d-b.d);};   // nozzles within R screen px of the touch, nearest first
  const endPtr=e=>{PTR.delete(e.pointerId); if(lp){clearTimeout(lp);lp=null;} if(pinch){ if(PTR.size<2)pinch=null; drag=null; return true;} return false;};
  document.addEventListener('pointerdown',e=>{ if(!e.target.closest('#ctxMenu')) hideCtx(); },true);
  cv.addEventListener('pointerdown',e=>{
    if(e.button===2) return;
    const pt=svgPoint(e); let tp=e.target.closest('[data-port]'); const th=e.target.closest('[data-handle]'); const tu=e.target.closest('[data-unit]'); const tpp=e.target.closest('[data-pipe]');
    try{cv.setPointerCapture(e.pointerId);}catch(_){}
    PTR.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(PTR.size===2){ if(lp){clearTimeout(lp);lp=null;} drag=null; const [a,b]=[...PTR.values()],r=cv.getBoundingClientRect();
      pinch={d:Math.hypot(a.x-b.x,a.y-b.y)||1,mx:(a.x+b.x)/2-r.left,my:(a.y+b.y)/2-r.top,V:{x:V.x,y:V.y,k:V.k}}; return; }
    if(PTR.size>2) return;
    if(!tp&&e.pointerType==='touch'&&(PEND||!tu)){ const c=nearPorts(pt,PEND?30:14);   // a finger is wider than a nozzle: take the nearest one, or zoom in when it cannot tell
      if(c.length){ const gap=Math.min(1e9,...c.slice(1).map(o=>Math.hypot(o.sx-c[0].sx,o.sy-c[0].sy)));
        if(c.length>1&&gap<30&&c[1].d-c[0].d<12&&V.k<6){ zoomAt(pt.sx,pt.sy,Math.min(3,44/gap)); toast('Zoomed in. Tap the nozzle again'); drag={kind:'none'}; return; }
        tp=cv.querySelector(`[data-port="${c[0].u}|${c[0].p}"]`); } }
    if(tp){ const [uid,pid]=tp.dataset.port.split('|');
      if(!PEND){PEND={u:uid,p:pid};MOUSE=pt;renderOverlayOnly();toast('Click another nozzle to connect (Esc cancels)');}
      else if(PEND.u===uid&&PEND.p===pid){PEND=null;renderOverlayOnly();}
      else { const np=addPipe(PEND,{u:uid,p:pid}); PEND=null; if(np){selectPipe(np.id);toast('Connected '+np.id,true);} else if(ADDERR) toast(ADDERR); changed(); }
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
      DRAG2=u.id; render2D(); DRAG2=null; }
    else if(drag.kind==='resize'){const u=drag.u,o=drag.o,c=drag.h;let w=o.w,h=o.h,x=o.x,y=o.y;const dx=pt.x-drag.start.x,dy=pt.y-drag.start.y;
      if(c.includes('e')){w=Math.max(16,o.w+dx);x=o.x+(w-o.w)/2;} if(c.includes('w')){w=Math.max(16,o.w-dx);x=o.x-(w-o.w)/2;}
      if(c.includes('s')){h=Math.max(16,o.h+dy);y=o.y+(h-o.h)/2;} if(c.includes('n')){h=Math.max(16,o.h-dy);y=o.y-(h-o.h)/2;}
      u.w=Math.round(w);u.h=Math.round(h);u.x=x;u.y=y;
      DRAG2=u.id; render2D(); DRAG2=null;}
  });
  cv.addEventListener('pointercancel',e=>{const was=drag;endPtr(e);drag=null;if(was&&(was.kind==='move'||was.kind==='resize'))render2D();});
  cv.addEventListener('pointerup',e=>{ if(endPtr(e)) return; if(!drag) return;
    if(drag.kind==='pan'&&!drag.moved){clearSel();renderAll();}
    if(drag.kind==='move'&&!drag.moved) revealSel();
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
