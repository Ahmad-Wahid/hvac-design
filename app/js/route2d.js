/* Schematic router: every pipe and wire gets a line of its own.
   The drawing is laid out on lines 10 units apart, plus one line through every nozzle. Pipes are routed one after the other with an A* search that knows
   the parts, the part names and every pipe already drawn. Lying on another pipe, or closer than LANE beside it, and running through a part cost far more
   than any detour, so they only happen when there is no other way. Afterwards each pipe is taken out and routed again with all the others in place.
   A very large drawing stops improving after a few seconds.
   Pipes on one nozzle have to meet there: they share only a short stub in front of it (TRUNK, one lane longer per extra pipe), and a dot marks where they part. */
const LANE=10, STUB=6, TRUNK=20, R2={cross:14,name:3,near:1.2,over:60,over0:500,body:400,touch:400};
function segs2(pts){ const o=[]; for(let i=1;i<pts.length;i++){ const a=pts[i-1],b=pts[i],lv=Math.abs(a.y-b.y)<.01,k=lv?'x':'y'; if(lv&&Math.abs(a.x-b.x)<.01) continue;
  o.push({lv,at:lv?a.y:a.x,lo:Math.min(a[k],b[k]),hi:Math.max(a[k],b[k])}); } return o; }
function routeAll2(){
  const E=[]; S.pipes.forEach(p=>{ const ua=unit(p.a.u),ub=unit(p.b.u),pa=ua&&findPort(ua,p.a.p),pb=ub&&findPort(ub,p.b.p); if(!pa||!pb) return;
    E.push({id:p.id,A:portWorld(ua,pa),B:portWorld(ub,pb),ka:p.a.u+'|'+pa.id,kb:p.b.u+'|'+pb.id}); });
  const out={}; S.pipes.forEach(p=>out[p.id]=[]); if(!E.length) return out;
  /* the lines */
  const boxes=S.units.map(bbox),r2=v=>Math.round(v*100)/100,wb=worldBounds(),M=96+LANE*Math.min(40,Math.ceil(E.length/3)),t0=Date.now(),late=ms=>Date.now()-t0>ms;
  const lines=(lo,hi,own)=>{ const s=new Set(own.map(r2)); for(let v=Math.floor(lo/LANE)*LANE;v<=hi;v+=LANE) s.add(v); return Float64Array.from(s).sort(); };
  const ends=E.flatMap(e=>[e.A,e.B]),X=lines(wb.x-M,wb.x+wb.w+M,ends.filter(q=>q.dy).map(q=>q.x)),Y=lines(wb.y-M,wb.y+wb.h+M,ends.filter(q=>q.dx).map(q=>q.y)),nx=X.length,ny=Y.length,N=nx*ny;
  const lb=(L,v)=>{ let a=0,b=L.length; while(a<b){ const m=(a+b)>>1; if(L[m]<v) a=m+1; else b=m; } return a; };      // first line at or after v
  /* cost of a step: H = from (i,j) to (i+1,j), V = from (i,j) to (i,j+1). Fixed part: parts and names */
  const fH=new Float32Array(N),fV=new Float32Array(N),oH=new Int16Array(N),oV=new Int16Array(N),nH=new Int16Array(N),nV=new Int16Array(N),tc=new Int16Array(N);
  const area=(b,m,cH,cV)=>{ const i0=lb(X,b.x-m+.01),i1=lb(X,b.x+b.w+m-.01),j0=lb(Y,b.y-m+.01),j1=lb(Y,b.y+b.h+m-.01);
    if(cH) for(let j=j0;j<j1;j++) for(let i=Math.max(0,i0-1);i<Math.min(nx-1,i1);i++) fH[j*nx+i]+=cH*(Math.min(X[i+1],b.x+b.w+m)-Math.max(X[i],b.x-m));
    if(cV) for(let i=i0;i<i1;i++) for(let j=Math.max(0,j0-1);j<Math.min(ny-1,j1);j++) fV[j*nx+i]+=cV*(Math.min(Y[j+1],b.y+b.h+m)-Math.max(Y[j],b.y-m)); };
  boxes.forEach(b=>{ area(b,-1,R2.body,R2.body); area(b,7,R2.near,R2.near); });
  if(CFG.showLabels) S.units.forEach((u,n)=>{ if(!u.name) return; const b=boxes[n],L=labelLines(u.name),w=Math.max(...L.map(l=>l.length))*4.4; area({x:u.x-w/2,y:b.y+b.h+1,w,h:9*L.length+1},0,R2.name,R2.name); });
  /* a drawn pipe on the lines: o = steps too close beside it, n = nodes it passes, tc = nodes at its bends and ends */
  const mark=(pts,v)=>{ segs2(pts).forEach(s=>{ const Lp=s.lv?Y:X,La=s.lv?X:Y,o=s.lv?oH:oV,n=s.lv?nH:nV,at=s.lv?(p,a)=>p*nx+a:(p,a)=>a*nx+p; const a0=lb(La,s.lo-.01),a1=lb(La,s.hi+.01)-1;
      for(let p=lb(Lp,s.at-LANE+.01);p<Lp.length&&Lp[p]<s.at+LANE-.01;p++) for(let a=Math.max(0,a0-1);a<=a1&&a<La.length-1;a++) if(Math.min(La[a+1],s.hi)-Math.max(La[a],s.lo)>.01) o[at(p,a)]+=v;
      const p=lb(Lp,s.at-.01); if(p<Lp.length&&Math.abs(Lp[p]-s.at)<.02) for(let a=a0;a<=a1;a++) n[at(p,a)]+=v; });
    pts.forEach(q=>{ for(let j=lb(Y,q.y-4);j<ny&&Y[j]<q.y+4;j++) for(let i=lb(X,q.x-4);i<nx&&X[i]<q.x+4;i++) tc[j*nx+i]+=v; }); };
  /* the search */
  const pen=CFG.route==='fewBends'?110:CFG.route==='balanced'?45:22,G=new Float64Array(N*4),stamp=new Int32Array(N*4),from=new Int32Array(N*4); let run=0,heapK=new Float64Array(4096),heapV=new Int32Array(4096),hn=0;
  const push=(k,v)=>{ if(hn===heapK.length){ const a=new Float64Array(hn*2),b=new Int32Array(hn*2); a.set(heapK); b.set(heapV); heapK=a; heapV=b; } let i=hn++; while(i){ const p=(i-1)>>1; if(heapK[p]<=k) break; heapK[i]=heapK[p]; heapV[i]=heapV[p]; i=p; } heapK[i]=k; heapV[i]=v; };
  const pop=()=>{ const v=heapV[0],k=heapK[--hn],w=heapV[hn]; let i=0; for(;;){ let c=2*i+1; if(c>=hn) break; if(c+1<hn&&heapK[c+1]<heapK[c]) c++; if(heapK[c]>=k) break; heapK[i]=heapK[c]; heapV[i]=heapV[c]; i=c; } heapK[i]=k; heapV[i]=w; return v; };
  const DX=[1,0,-1,0],DY=[0,1,0,-1],dirOf=(x,y)=>x>0?0:y>0?1:x<0?2:3;
  /* the node in front of a nozzle where its pipe may turn */
  const front=q=>{ if(q.dx){ const j=lb(Y,q.y-.02); let i=q.dx>0?lb(X,q.x+STUB):lb(X,q.x-STUB+.01)-1; return [i,j]; } const i=lb(X,q.x-.02); let j=q.dy>0?lb(Y,q.y+STUB):lb(Y,q.y-STUB+.01)-1; return [i,j]; };
  const search=e=>{ const [si,sj]=front(e.A),[ti,tj]=front(e.B),d0=dirOf(e.A.dx,e.A.dy),dT=dirOf(-e.B.dx,-e.B.dy),tx=X[ti],ty=Y[tj];
    const straight=e.A.dx===-e.B.dx&&e.A.dy===-e.B.dy&&(e.A.dx?Math.abs(e.A.y-e.B.y)<.02&&(e.B.x-e.A.x)*e.A.dx>0&&Math.abs(e.B.x-e.A.x)<3*LANE:Math.abs(e.A.x-e.B.x)<.02&&(e.B.y-e.A.y)*e.A.dy>0&&Math.abs(e.B.y-e.A.y)<3*LANE);
    if(straight) return [e.A,e.B];      // two nozzles that face each other close by
    run++; hn=0; const s=(sj*nx+si)*4+d0; G[s]=0; stamp[s]=run; from[s]=-1; push(0,s); const T=tj*nx+ti; let end=-1;
    while(hn){ const st=pop(); if(stamp[st]===-run) continue; stamp[st]=-run; const d=st&3,n=st>>2; if(n===T&&d===dT){end=st;break;}
      const i=n%nx,j=(n-i)/nx,g=G[st];
      for(let k=0;k<4;k++){ if(k===(d^2)) continue; const a=i+DX[k],b=j+DY[k]; if(a<0||b<0||a>=nx||b>=ny) continue; const m=b*nx+a,h=!(k&1),q=k===0||k===1?n:m;      // q: the step's own number
        const len=h?Math.abs(X[a]-X[i]):Math.abs(Y[b]-Y[j]),oc=h?oH[q]:oV[q]; let c=len+(h?fH[q]:fV[q])+(oc>0?oc*(R2.over*len+(k!==d?R2.over0:0)):0);
        if(k!==d){ c+=pen; if(nH[n]>0||nV[n]>0||tc[n]>0) c+=R2.touch; }      // a bend on or next to another pipe looks like a joint
        if(tc[m]>0) c+=R2.touch; else if((h?nV[m]:nH[m])>0) c+=R2.cross;
        const t=m*4+k,ng=g+c; if(stamp[t]===-run||(stamp[t]===run&&G[t]<=ng)) continue; G[t]=ng; stamp[t]=run; from[t]=st;
        const rx=tx-X[a],ry=ty-Y[b]; let hb=0; if(Math.abs(rx)>.01&&Math.abs(ry)>.01) hb=pen; else if(k!==dT) hb=pen; push(ng+Math.abs(rx)+Math.abs(ry)+hb,t); } }
    if(end<0) return null; const pts=[]; for(let t=end;t>=0;t=from[t]){ const n=t>>2,i=n%nx; pts.push({x:X[i],y:Y[(n-i)/nx]}); } pts.push(e.A); pts.reverse(); pts.push(e.B); return dedupe(pts); };
  /* the part of a pipe that stays clear of the stub it shares with another one on nozzle q */
  const cnt={}; E.forEach(e=>[e.ka,e.kb].forEach(k=>cnt[k]=(cnt[k]||0)+1));
  const trunk=k=>TRUNK+LANE*(cnt[k]-1);
  const clip=(pts,max)=>{ const a=pts[0],b=pts[1],L=Math.abs(b.x-a.x)+Math.abs(b.y-a.y),ux=Math.sign(b.x-a.x),uy=Math.sign(b.y-a.y); if(L>max) return [{x:a.x+ux*max,y:a.y+uy*max},...pts.slice(1)];
    if(pts.length<3) return []; const c=pts[2],l2=Math.abs(c.x-b.x)+Math.abs(c.y-b.y),v=Math.min(LANE-1,l2); return [{x:b.x+Math.sign(c.x-b.x)*v,y:b.y+Math.sign(c.y-b.y)*v},...pts.slice(2)]; };
  /* the strip on both sides of that stub: another pipe may join the stub, not run beside it */
  const beside=(pts,max,v)=>{ const a=pts[0],b=pts[1],L=Math.min(max,Math.abs(b.x-a.x)+Math.abs(b.y-a.y)),s=segs2([a,{x:a.x+Math.sign(b.x-a.x)*L,y:a.y+Math.sign(b.y-a.y)*L}])[0]; if(!s) return;
    const Lp=s.lv?Y:X,La=s.lv?X:Y,o=s.lv?oH:oV,a0=lb(La,s.lo-.01),a1=lb(La,s.hi+.01)-1; for(let p=lb(Lp,s.at-LANE+.01);p<Lp.length&&Lp[p]<s.at+LANE-.01;p++) if(Math.abs(Lp[p]-s.at)>.02)
      for(let q=Math.max(0,a0-1);q<=a1&&q<La.length-1;q++) if(Math.min(La[q+1],s.hi)-Math.max(La[q],s.lo)>.01) o[s.lv?p*nx+q:q*nx+p]+=v; };
  const mates=e=>E.filter(o=>o!==e&&o.pts&&[o.ka,o.kb].some(k=>k===e.ka||k===e.kb));
  const route=e=>{ const st=[],ms=mates(e).map(o=>{ let p=o.pts; if(o.ka===e.ka||o.ka===e.kb){ st.push([o.pts,trunk(o.ka)]); p=clip(p,trunk(o.ka)); } if(o.kb===e.ka||o.kb===e.kb){ st.push([o.pts.slice().reverse(),trunk(o.kb)]); if(p.length>1) p=clip(p.slice().reverse(),trunk(o.kb)); } return [o.pts,p]; });
    ms.forEach(([f,p])=>{ mark(f,-1); if(p.length>1) mark(p,1); }); st.forEach(([p,m])=>beside(p,m,1)); const r=search(e); st.forEach(([p,m])=>beside(p,m,-1)); ms.forEach(([f,p])=>{ if(p.length>1) mark(p,-1); mark(f,1); }); return r; };
  /* short pipes first; every pipe's nozzle stubs are known from the start, so nobody blocks them */
  const stub=q=>[{x:q.x,y:q.y},{x:q.x+q.dx*TRUNK,y:q.y+q.dy*TRUNK}],D=e=>Math.abs(e.A.x-e.B.x)+Math.abs(e.A.y-e.B.y),seq=E.slice().sort((a,b)=>D(a)-D(b)),seen={};
  E.forEach(e=>[['ka','A'],['kb','B']].forEach(([k,q])=>{ if(!seen[e[k]]) seen[e[k]]=stub(e[q]); })); Object.values(seen).forEach(s=>mark(s,1));
  seq.forEach(e=>{ mark(seen[e.ka],-1); if(e.kb!==e.ka) mark(seen[e.kb],-1); e.pts=late(3000)?routePipe(pipeById(e.id)):route(e)||[e.A,e.B]; mark(seen[e.ka],1); if(e.kb!==e.ka) mark(seen[e.kb],1); mark(e.pts,1); });
  Object.values(seen).forEach(s=>mark(s,-1));
  const key=p=>p.map(q=>q.x+','+q.y).join(' ');
  for(let pass=0;pass<3&&!late(1200);pass++){ let any=false; seq.forEach(e=>{ if(late(3000)) return; mark(e.pts,-1); const r=route(e); if(r&&key(r)!==key(e.pts)){ e.pts=r; any=true; } mark(e.pts,1); }); if(!any) break; }
  E.forEach(e=>{ out[e.id]=e.pts.map(q=>({x:q.x,y:q.y})); }); return out;
}
/* The routes of the drawing, kept until a part or a pipe changes. While a part is dragged only its own pipes are drawn again, each on a quick path;
   all of them are routed when it is let go. */
let _r2={sig:'',R:{}}, DRAG2=null;
function routes2(){
  const sig=JSON.stringify([CFG.route,CFG.showLabels,S.units.map(u=>[u.id,u.type,u.x,u.y,u.rot||0,u.mir||0,u.w,u.h,u.name]),S.pipes.map(p=>[p.id,p.a,p.b])]);
  if(sig===_r2.sig) return _r2.R;
  if(DRAG2){ const R={}; S.pipes.forEach(p=>R[p.id]=p.a.u===DRAG2||p.b.u===DRAG2||!_r2.R[p.id]?routePipe(p):_r2.R[p.id]); return R; }
  _r2={sig,R:routeAll2()}; return _r2.R;
}
/* the parts and every pipe between them */
function drawBounds(){ const b=worldBounds(); let x0=b.x,y0=b.y,x1=b.x+b.w,y1=b.y+b.h; Object.values(routes2()).forEach(r=>r.forEach(q=>{x0=Math.min(x0,q.x);y0=Math.min(y0,q.y);x1=Math.max(x1,q.x);y1=Math.max(y1,q.y);})); return {x:x0,y:y0,w:x1-x0,h:y1-y0}; }
/* where pipes on one nozzle part: a dot, so a joint does not look like a crossing */
function joints2(R){
  const at={}; S.pipes.forEach(p=>{ const r=R[p.id]; if(!r||r.length<2) return; [[p.a,r],[p.b,r.slice().reverse()]].forEach(([e,q])=>(at[e.u+'|'+e.p]=at[e.u+'|'+e.p]||[]).push({id:p.id,q})); });
  const out=[],len=q=>Math.abs(q[1].x-q[0].x)+Math.abs(q[1].y-q[0].y); Object.values(at).forEach(l=>{ if(l.length<2) return; const mx=Math.max(...l.map(o=>len(o.q))),turn=o=>o.q[2]?Math.sign(o.q[2].x-o.q[1].x)+2*Math.sign(o.q[2].y-o.q[1].y):0,last=l.filter(o=>len(o.q)>mx-.1),done=new Set();
    l.forEach(o=>{ const L=len(o.q),b=o.q[1],k=b.x+','+b.y; if(done.has(k)||(L>mx-.1&&!last.some(x=>turn(x)!==turn(o)))) return; done.add(k); out.push({id:o.id,x:b.x,y:b.y}); }); });
  return out;
}
