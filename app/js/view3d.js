/* 3D view (three.js, Z up). Model units mm -> scene metres.
   Each part is a body with real width, depth and height (mm). Dimensioned placement uses the unit's X/Y/Z (corner, underside);
   concept placement derives them from the schematic. three.js loads from a CDN the first time the 3D view opens. */
let T3=null;
const M3=0.001;
const fmtMM=v=>Math.round(v).toLocaleString('en-US');
/* real size of each symbol, [width, depth, height] in mm */
const DIM3={box:[600,600,700],pump:[300,300,350],vpump:[300,300,400],subpump:[250,250,500],fan:[500,500,500],valve:[150,150,250],valve3:[200,200,250],
  check:[150,150,200],strainer:[200,150,250],tank:[900,900,1800],otank:[900,900,1400],tankc:[900,900,1800],coil:[800,300,800],hx:[500,200,800],phe:[400,200,800],
  hp:[800,600,900],ashp:[1000,500,800],chiller:[1800,800,1500],boiler:[800,700,1400],tower:[1500,1500,2200],abs:[2000,1000,1800],ahu:[3000,1000,1500],
  bhe:[300,300,6000],col:[1700,1000,200],comp:[400,300,400],ctrl:[300,100,200],damper:[300,500,500],diff:[600,600,200],duct:[1000,500,400],eev:[100,100,150],
  elz:[800,500,1000],emeter:[200,100,250],ev:[400,300,1400],exp:[350,350,500],fc:[800,500,900],filter:[200,500,500],gen:[1200,700,900],green:[6000,4000,3000],
  grid:[600,250,700],grille:[600,300,300],ground:[8000,1000,300],h2:[3000,1000,1000],header:[200,200,1500],heater:[500,300,400],humid:[600,500,500],
  ice:[1500,1500,1800],idu:[900,250,300],intake:[1000,1000,800],inv:[500,200,600],rect:[500,200,600],load:[400,300,400],meter:[150,150,200],panel:[600,200,900],
  pv:[1700,1000,40],pvt:[1600,926,1114],sensor:[100,100,150],server:[600,1000,2000],tee:[150,150,150],turb:[600,600,2600],well:[300,300,3000],
  wheel:[500,500,1000],wheelhx:[800,300,800],xfmr:[600,400,700],zone:[4000,3000,2700],bat:[600,300,500],rad:[1000,100,600],panelrad:[3000,50,2000],
  dhw:[200,200,300],pool:[8000,4000,1500],coolbeam:[2400,300,200],subsea:[3000,2500,2500],
  gasgrid:[500,250,600],acbus:[1000,200,200],dcbus:[1000,200,200],hbus:[1000,200,200]};
const dimsOf=d=>d.d||DIM3[d.glyph]||DIM3.box;
const FCOL3=f=>parseInt(((FLUIDS[f]||{}).color||'#888888').slice(1),16);

/* ---------- site: where each part really goes ----------
   Location of a part (u.loc, the history app's setting): plant room, a room of the living space, outdoors, on the roof or underground.
   Empty = by its kind: an outdoor heat pump stands outside on a plinth beside the plant room, PV lies on the south roof slope,
   the electricity and gas meter boxes sit on the front wall, the cylinder, pumps, boiler, battery and inverter go in the plant room
   (a utility room or garage, apart from the living space), taps and radiators in the rooms, ground loops underground. */
const LOC3={plant:'Plant room',room:'In a room (living space)',outdoor:'Outdoors',roof:'Rooftop',buried:'Underground / buried'};
const LOC_BY_GLYPH={outdoor:['ashp','tower','chiller','gen','xfmr','grid','gasgrid','ev','intake','green','turb'],roof:['pv','pvt','col'],
  buried:['bhe','ground','well','subsea','pool'],room:['dhw','rad','panelrad','coolbeam','idu','fc','diff','grille','load','zone','heater','humid']};
function locOf(u){ if(u.loc&&LOC3[u.loc]) return u.loc; const g=defOf(u).glyph; for(const k in LOC_BY_GLYPH) if(LOC_BY_GLYPH[k].includes(g)) return k; return 'plant'; }
const SITE={wall:250,storey:2700,pitch:35*Math.PI/180};
/* height of a part's underside in its room: radiators 150 mm off the floor, taps at worktop height, wall boxes at eye level */
const Z_IN={rad:150,panelrad:150,dhw:900,idu:2050,coolbeam:2350,diff:2450,grille:2350,load:1400,inv:1100,rect:1100,ctrl:1300,emeter:1300,meter:1300,sensor:1500,dcbus:1500,acbus:1500,boiler:400};
function siteLayout(){
  const wl=SITE.wall,gap=400,out={},fp=u=>{const e=dimsOf(defOf(u)),W=u.W||e[0],D=u.D||e[1],H=u.H||e[2],sw=((u.rot||0)/90)%2;return {W,D,H,fw:sw?D:W,fd:sw?W:D};};
  const by={plant:[],room:[],outdoor:[],roof:[],buried:[]}; S.units.forEach(u=>by[locOf(u)].push(u));
  /* shelf packing against a wall: rows along X, the first row against the back wall, the next rows in front of it */
  const pack=(us,maxW)=>{const rows=[];let r=null;us.forEach(u=>{const f=fp(u);if(!r||r.w+f.fw>maxW&&r.items.length){r={w:0,d:0,items:[]};rows.push(r);}r.items.push({u,f,x:r.w});r.w+=f.fw+gap;r.d=Math.max(r.d,f.fd);});
    return {rows,w:Math.max(0,...rows.map(r=>r.w-gap)),d:rows.reduce((a,r)=>a+r.d+900,0)};};   // 900 mm aisle in front of each row
  const radsOf=us=>us.filter(u=>['rad','panelrad'].includes(defOf(u).glyph));
  const PL=pack(by.plant,3600),RM=pack(by.room.filter(u=>!radsOf([u]).length),6000),RD=pack(radsOf(by.room),6000);
  const Wp=Math.max(2400,PL.w+2*gap),Wl=Math.max(6000,RM.w+2*gap,RD.w+2*gap),Wh=Wp+Wl+3*wl,Dh=Math.max(6000,PL.d+600+2*wl,RM.d+RD.d+1200+2*wl);
  const place=(P,x0,yBack,front)=>P.rows.forEach((r,i)=>{const yb=yBack-P.rows.slice(0,i).reduce((a,q)=>a+q.d+900,0);
    r.items.forEach(it=>{const g=defOf(it.u).glyph,y=front?wl+40+P.rows.slice(0,i).reduce((a,q)=>a+q.d+900,0):yb-it.f.fd-40;out[it.u.id]={X:x0+it.x,Y:y,Z:Z_IN[g]||0,W:it.f.W,D:it.f.D,H:it.f.H,ex:it.f.fw};});});
  place(PL,wl+gap,Dh-wl,false); place(RM,wl*2+Wp+gap,Dh-wl,false); place(RD,wl*2+Wp+gap,0,true);
  /* outdoors: air units on the side wall next to the plant room (300 mm clear of the wall, on a 150 mm plinth); meter boxes on the front wall 500 mm up */
  let oy=Dh-300,ox=-300; const meters=['grid','gasgrid','ev'];
  by.outdoor.filter(u=>!meters.includes(defOf(u).glyph)).forEach(u=>{const f=fp(u);if(oy-f.W<300&&oy<Dh-300){oy=Dh-300;ox-=2500;}
    out[u.id]={X:ox-f.D,Y:oy-f.W,Z:150,W:f.W,D:f.D,H:f.H,swap:true,ex:f.D}; oy-=f.W+600;});   // turned so its long side runs along the wall
  let mx=wl+300; by.outdoor.filter(u=>meters.includes(defOf(u).glyph)).forEach(u=>{const f=fp(u);const ev=defOf(u).glyph==='ev';   // the EV post stands on the drive in front of the house
    out[u.id]={X:mx,Y:ev?-1500-f.fd:-f.fd,Z:ev?0:500,W:f.W,D:f.D,H:f.H,ex:f.fw};mx+=f.fw+300;});
  /* roof: panels lie on the front (south) slope; PV area from its peak power (about 5 m² per kWp) */
  const slope=Dh/2/Math.cos(SITE.pitch); let rx=600,rs=0;
  by.roof.forEach(u=>{const f=fp(u),g=defOf(u).glyph; let W=f.W,L=f.D;
    if(g==='pv'){const kwp=typeof lvRating==='function'?+lvRating(u,'kwp')||4:4,A=kwp*5e6;W=Math.min(Wh-1200,Math.round(Math.sqrt(A*1.8)/100)*100);L=Math.min(slope-600,Math.round(A/W/100)*100);}
    if(rx+W>Wh-600){rx=600;rs+=L+300;}
    const s0=300+rs,c=Math.cos(SITE.pitch),sn=Math.sin(SITE.pitch);
    if(['pv','pvt','col'].includes(g)) out[u.id]={X:rx,Y:s0*c,Z:SITE.storey+s0*sn+60,W,D:L,H:40,tilt:SITE.pitch,ex:W};
    else out[u.id]={X:rx,Y:300,Z:SITE.storey+(300+f.fd)*Math.tan(SITE.pitch),W:f.W,D:f.D,H:f.H,ex:f.fw};   // other equipment stands upright on a frame near the eaves
    rx+=W+300;});
  /* underground: in the garden beside the outdoor units, the top 500 mm below ground */
  let bx=ox-2500;
  by.buried.forEach(u=>{const f=fp(u);out[u.id]={X:bx-f.fw,Y:Dh/2-f.fd/2,Z:-f.H-500,W:f.W,D:f.D,H:f.H,ex:f.fw};bx-=f.fw+1000;});
  Object.values(out).forEach(o=>{o.X=Wh-o.X-o.ex;});   // laid out from the plant-room end, then turned so the plant room and the outdoor units face the default view
  out._house={W:Wh,D:Dh,Wp,H:SITE.storey,meters:by.outdoor.some(u=>meters.includes(defOf(u).glyph)),buried:by.buried.length>0};
  return out;
}
/* the box a unit takes in 3D. site = by location; concept = from the schematic; dimensioned = its own X/Y/Z, else the site position. */
const zMin3=u=>locOf(u)==='buried'?-50000:0;
let _wb3=null,_site3=null;   // held while one 3D build runs
const site3=()=>_site3||siteLayout();
function eff(u){
  const dm=dimsOf(defOf(u)),W=u.W||dm[0],D=u.D||dm[1],H=u.H||dm[2];
  if(CFG.mode3d==='concept'){ const b=_wb3||worldBounds(); return {X:Math.round((u.x-b.x)*10/50)*50,Y:Math.round((u.y-b.y)*5/50)*50,Z:u.Z||0,W,D,H}; }
  const st=site3()[u.id]||{X:0,Y:0,Z:0,W,D,H};
  const e={...st,W:u.W||st.W,D:u.D||st.D,H:u.H||st.H};   // the site sets where a part sits and which way it faces
  if(CFG.mode3d==='dimension'){ if(u.X!=null)e.X=u.X; if(u.Y!=null)e.Y=u.Y; if(u.Z!=null)e.Z=u.Z; }
  return e;
}
function box3(u){const e=eff(u);
  if(e.tilt){const c=Math.cos(e.tilt),s=Math.sin(e.tilt);return {x0:e.X,y0:e.Y,z0:e.Z,x1:e.X+e.W,y1:e.Y+e.D*c,z1:e.Z+e.D*s+e.H,W:e.W,D:e.D*c,H:e.D*s+e.H,tilt:e.tilt,L:e.D};}
  const sw=e.swap?1:((u.rot||0)/90)%2;const W=sw?e.D:e.W,D=sw?e.W:e.D;return {x0:e.X,y0:e.Y,z0:e.Z,x1:e.X+W,y1:e.Y+D,z1:e.Z+e.H,W,D,H:e.H};}
function portPoint3(u,p){
  const b=box3(u),q=portLocal(defOf(u),p,usize(u).w,usize(u).h),d=xfd(u,q.dx,q.dy);
  const cx=(b.x0+b.x1)/2,cy=(b.y0+b.y1)/2;
  if(p.side==='L'||p.side==='R'){ const z=b.z0+b.H*(1-p.pos);
    const pt={x:cx+d.x*b.W/2,y:cy+d.y*b.D/2,z}; return {p:pt,dir:{x:d.x,y:d.y,z:0}}; }
  const sgn=u.mir?-1:1; const z=p.side==='T'?b.z1:b.z0;
  return {p:{x:cx+(p.pos-.5)*b.W*sgn,y:cy,z},dir:{x:0,y:0,z:p.side==='T'?1:-1}};
}
const shrinkBox=(b,m)=>({x0:b.x0+m,y0:b.y0+m,z0:b.z0+m,x1:b.x1-m,y1:b.y1-m,z1:b.z1-m});
function segHitsBox(a,b,bx){ // axis-aligned segment vs 3D box
  const x0=Math.min(a.x,b.x),x1=Math.max(a.x,b.x),y0=Math.min(a.y,b.y),y1=Math.max(a.y,b.y),z0=Math.min(a.z,b.z),z1=Math.max(a.z,b.z);
  return x1>bx.x0&&x0<bx.x1&&y1>bx.y0&&y0<bx.y1&&z1>bx.z0&&z0<bx.z1;
}
/* orthogonal route between two nozzles: try the six axis orders, keep the shortest that does not cut through another part */
function pipePath3D(p){
  const ua=unit(p.a.u),ub=unit(p.b.u); if(!ua||!ub) return [];
  const pa=findPort(ua,p.a.p),pb=findPort(ub,p.b.p); if(!pa||!pb) return [];
  const A=portPoint3(ua,pa),B=portPoint3(ub,pb),L=200;
  const S0={x:A.p.x+A.dir.x*L,y:A.p.y+A.dir.y*L,z:A.p.z+A.dir.z*L},S1={x:B.p.x+B.dir.x*L,y:B.p.y+B.dir.y*L,z:B.p.z+B.dir.z*L};
  const others=S.units.filter(u=>u.id!==ua.id&&u.id!==ub.id).map(u=>shrinkBox(box3(u),120));
  const orders=[['x','y','z'],['x','z','y'],['y','x','z'],['y','z','x'],['z','x','y'],['z','y','x']];
  let best=null,bs=1e18;
  orders.forEach(o=>{ let cur={...S0};const pts=[{...A.p},{...S0}];
    o.forEach(ax=>{ if(Math.abs(cur[ax]-S1[ax])>0.5){cur={...cur,[ax]:S1[ax]};pts.push({...cur});} });
    pts.push({...B.p});
    let s=0,len=0;for(let i=0;i<pts.length-1;i++){len+=Math.abs(pts[i+1].x-pts[i].x)+Math.abs(pts[i+1].y-pts[i].y)+Math.abs(pts[i+1].z-pts[i].z);others.forEach(bx=>{if(segHitsBox(pts[i],pts[i+1],bx))s+=1000;});}
    s+=len+pts.length*5; if(s<bs){bs=s;best=pts;} });
  const out=[];best.forEach(q=>{const l=out[out.length-1];if(l&&Math.abs(l.x-q.x)<.5&&Math.abs(l.y-q.y)<.5&&Math.abs(l.z-q.z)<.5)return;out.push(q);});
  return out;
}
function pipeLen3D(p){const pts=pipePath3D(p);let l=0;for(let i=0;i<pts.length-1;i++)l+=Math.abs(pts[i+1].x-pts[i].x)+Math.abs(pts[i+1].y-pts[i].y)+Math.abs(pts[i+1].z-pts[i].z);return l;}
/* clashes: two parts that overlap, or a pipe that cuts through a part it is not connected to */
function findClashes(){
  const res={units:new Set(),n:0}; const soft=u=>['zone','green'].includes(defOf(u).glyph);
  for(let i=0;i<S.units.length;i++)for(let j=i+1;j<S.units.length;j++){const a=box3(S.units[i]),b=box3(S.units[j]);
    if(Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0)>1&&Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0)>1&&Math.min(a.z1,b.z1)-Math.max(a.z0,b.z0)>1&&!soft(S.units[i])&&!soft(S.units[j])){res.units.add(S.units[i].id);res.units.add(S.units[j].id);res.n++;}}
  S.pipes.forEach(p=>{const pts=pipePath3D(p);S.units.forEach(u=>{if(u.id===p.a.u||u.id===p.b.u||soft(u))return;const bx=shrinkBox(box3(u),120);for(let i=0;i<pts.length-1;i++){if(segHitsBox(pts[i],pts[i+1],bx)){res.units.add(u.id);res.n++;break;}}});});
  return res;
}
/* separate units that overlap in 3D (dimensioned placement) */
function tidy3D(){
  const us=S.units.map(u=>{const e=eff(u);u.X=e.X;u.Y=e.Y;u.Z=e.Z;return {u,e};});
  for(let it=0;it<30;it++){let moved=false;
    for(let i=0;i<us.length;i++)for(let j=i+1;j<us.length;j++){const a=box3(us[i].u),b=box3(us[j].u);
      const ox=Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0),oy=Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0),oz=Math.min(a.z1,b.z1)-Math.max(a.z0,b.z0);
      if(ox>0&&oy>0&&oz>0){us[j].u.Y+=oy+100;moved=true;}}
    if(!moved)break;}
  us.forEach(({u})=>{u.X=Math.round(u.X/50)*50;u.Y=Math.round(u.Y/50)*50;});
}

/* ---------- three.js loading ---------- */
const THREE_SRC=['https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js','https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/lines/LineSegmentsGeometry.js',
  'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/lines/LineMaterial.js','https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/lines/LineSegments2.js'];
let _threeP=null;
function loadThree(){
  if(typeof THREE!=='undefined'&&THREE.LineSegments2) return Promise.resolve(true);
  if(_threeP) return _threeP;
  const one=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=no;document.head.appendChild(s);});
  _threeP=THREE_SRC.reduce((p,src)=>p.then(()=>one(src)),Promise.resolve()).then(()=>true,()=>{_threeP=null;return false;});
  return _threeP;
}

function init3D(){
  if(T3) return; if(typeof THREE==='undefined'){ $('#st3').textContent='three.js could not be loaded (no network?).'; return; }
  const host=$('#gl'); const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2)); renderer.setClearColor(0xfbfaf6,1); host.appendChild(renderer.domElement);
  const scene=new THREE.Scene(); scene.add(new THREE.AmbientLight(0xffffff,.75)); const dl=new THREE.DirectionalLight(0xffffff,.55); dl.position.set(-4,-6,10); scene.add(dl);
  const persp=new THREE.PerspectiveCamera(35,1,.05,500),ortho=new THREE.OrthographicCamera(-1,1,1,-1,-500,500);
  persp.up.set(0,0,1);ortho.up.set(0,0,1);
  T3={renderer,scene,persp,ortho,cam:persp,tgt:new THREE.Vector3(3,1,1),az:-Math.PI/4,el:Math.PI/6.2,dist:14,g:null,labels:[],pick:[],clash:null,outW:2,ortho_on:false,drag:null};
  const el=renderer.domElement; const ray=new THREE.Raycaster(); const ndc=new THREE.Vector2();
  const setNDC=e=>{const r=el.getBoundingClientRect();ndc.set(((e.clientX-r.left)/r.width)*2-1,-((e.clientY-r.top)/r.height)*2+1);ray.setFromCamera(ndc,T3.cam);};
  el.addEventListener('contextmenu',e=>e.preventDefault());
  const PT=new Map(),gap=()=>{const [a,b]=[...PT.values()];return Math.hypot(a.x-b.x,a.y-b.y)||1;};   // touch: two fingers pinch to zoom
  el.addEventListener('pointerdown',e=>{el.setPointerCapture(e.pointerId);PT.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(PT.size===2){T3.drag={kind:'pinch',g0:gap(),d0:T3.dist};return;} setNDC(e);
    const hits=ray.intersectObjects(T3.pick,false);
    if(hits.length&&e.button===0&&!e.shiftKey){const uid=hits[0].object.userData.uid;selectUnit(uid);renderSelection();
      if(CFG.mode3d==='dimension'){const u=unit(uid),ef=eff(u);u.X=ef.X;u.Y=ef.Y;u.Z=ef.Z;   // a dragged unit keeps its own position from now on
        const plane=new THREE.Plane(new THREE.Vector3(0,0,1),-u.Z*M3);const pt=new THREE.Vector3();ray.ray.intersectPlane(plane,pt);
        T3.drag={kind:'unit',u,start:pt.clone(),o:{X:u.X,Y:u.Y,Z:u.Z},plane,sy:e.clientY,moved:false};}
      else T3.drag={kind:'none'}; build3D(); return; }
    T3.drag={kind:(e.button===2||e.shiftKey)?'pan':'orbit',x:e.clientX,y:e.clientY,az:T3.az,el:T3.el,tgt:T3.tgt.clone(),moved:false};
  });
  el.addEventListener('pointermove',e=>{if(PT.has(e.pointerId))PT.set(e.pointerId,{x:e.clientX,y:e.clientY});const d=T3.drag;if(!d)return;
    if(d.kind==='pinch'){if(PT.size===2){T3.dist=Math.max(1,Math.min(200,d.d0*d.g0/gap()));updateCam();draw3D();}return;}
    if(d.kind==='orbit'){const dx=e.clientX-d.x,dy=e.clientY-d.y;T3.az=d.az-dx*.008;T3.el=Math.max(-1.5,Math.min(1.5,d.el+dy*.008));d.moved=true;}
    else if(d.kind==='pan'){const dx=e.clientX-d.x,dy=e.clientY-d.y;const sc=T3.dist*.0016;const cam=T3.cam;const right=new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld,0),up=new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld,1);T3.tgt.copy(d.tgt).addScaledVector(right,-dx*sc).addScaledVector(up,dy*sc);d.moved=true;}
    else if(d.kind==='unit'){const u=d.u;
      if(e.altKey){const sc=T3.dist*.0016;u.Z=Math.max(zMin3(u),snapMM(d.o.Z+(d.sy-e.clientY)*sc/M3));d.moved=true;}
      else{setNDC(e);const pt=new THREE.Vector3();if(ray.ray.intersectPlane(d.plane,pt)){u.X=snapMM(d.o.X+(pt.x-d.start.x)/M3);u.Y=snapMM(d.o.Y+(pt.y-d.start.y)/M3);d.moved=true;}}
      build3D();}
    updateCam();draw3D();});
  el.addEventListener('pointercancel',e=>{PT.delete(e.pointerId);T3.drag=null;});
  el.addEventListener('pointerup',e=>{PT.delete(e.pointerId);const d=T3.drag;T3.drag=null;if(!d||d.kind==='pinch')return;if(d.kind==='unit'){changed();}else if(d.kind==='orbit'&&!d.moved){clearSel();renderSelection();build3D();}});
  el.addEventListener('wheel',e=>{e.preventDefault();T3.dist=Math.max(1,Math.min(200,T3.dist*(e.deltaY>0?1.1:1/1.1)));updateCam();draw3D();},{passive:false});
  // toolbar
  $('#bar3').addEventListener('click',e=>{const b=e.target.closest('[data-cam]');if(!b)return;const c=b.dataset.cam;
    if(c==='iso'){T3.az=-Math.PI/4;T3.el=Math.PI/6.2;} else if(c==='front'){T3.az=-Math.PI/2;T3.el=0;} else if(c==='side'){T3.az=0;T3.el=0;} else if(c==='plan'){T3.az=-Math.PI/2;T3.el=Math.PI/2-.001;}
    else if(c==='proj'){T3.ortho_on=!T3.ortho_on;T3.cam=T3.ortho_on?T3.ortho:T3.persp;b.classList.toggle('on',T3.ortho_on);}
    if(c!=='proj') fit3D();
    updateCam();draw3D();});
  ['outW','c3arrows','c3axes','c3dims','c3udims','c3runs','c3clash','c3bld'].forEach(id=>$('#'+id).addEventListener('input',()=>{if(id==='outW'){T3.outW=+$('#outW').value;$('#outV').textContent=T3.outW.toFixed(1)+' px';}build3D();}));
  $('#sel3d').value=CFG.mode3d; $('#sel3d').onchange=e=>{CFG.mode3d=e.target.value;saveCfg();renderAll();};
  new ResizeObserver(()=>resize3D()).observe($('#v3'));
  document.addEventListener('pointerdown',e=>{const m=$('#show3');if(m.open&&!e.target.closest('#show3'))m.open=false;});
  (function loop(){requestAnimationFrame(loop);if(CFG.view==='3d'&&T3.needs){T3.needs=false;draw3D();}})();
}
const snapMM=v=>Math.round(v/50)*50;
function resize3D(){ if(!T3) return; const r=$('#v3').getBoundingClientRect(); if(!r.width) return; T3.renderer.setSize(r.width,r.height); T3.persp.aspect=r.width/r.height; T3.persp.updateProjectionMatrix(); T3.size=r; updateCam(); draw3D(); }
function updateCam(){
  const t=T3; const r=t.size||{width:800,height:600}; const asp=r.width/r.height;
  const cp=new THREE.Vector3(Math.cos(t.el)*Math.cos(t.az),Math.cos(t.el)*Math.sin(t.az),Math.sin(t.el));
  [t.persp,t.ortho].forEach(c=>{c.position.copy(t.tgt).addScaledVector(cp,t.dist);c.up.set(0,0,1);c.lookAt(t.tgt);});
  const hh=t.dist*Math.tan(17.5*Math.PI/180); t.ortho.left=-hh*asp;t.ortho.right=hh*asp;t.ortho.top=hh;t.ortho.bottom=-hh;t.ortho.updateProjectionMatrix();
  t.cam.updateMatrixWorld();
}
function bounds3(){
  if(!S.units.length) return {x0:0,y0:0,z0:0,x1:3000,y1:2000,z1:2000};
  let b={x0:1e9,y0:1e9,z0:1e9,x1:-1e9,y1:-1e9,z1:-1e9};const add=q=>{b.x0=Math.min(b.x0,q.x0);b.y0=Math.min(b.y0,q.y0);b.z0=Math.min(b.z0,q.z0);b.x1=Math.max(b.x1,q.x1);b.y1=Math.max(b.y1,q.y1);b.z1=Math.max(b.z1,q.z1);};
  S.units.forEach(u=>add(box3(u)));
  const h=house3(); if(h) add({x0:0,y0:0,z0:0,x1:h.W,y1:h.D,z1:h.ridge});
  return b;
}
/* the house the site layout puts the parts in and around (site and dimensioned placement) */
function house3(){ if(CFG.mode3d==='concept'||!S.units.length) return null; const h=site3()._house; return {...h,ridge:h.H+h.D/2*Math.tan(SITE.pitch)}; }
function drawHouse(g){
  const h=house3(); if(!h) return false; const wl=SITE.wall,V=(x,y,z)=>new THREE.Vector3(x*M3,y*M3,z*M3);
  const glass=(c,o)=>new THREE.MeshLambertMaterial({color:c,transparent:true,opacity:o,depthWrite:false,side:THREE.DoubleSide});
  const shell=(geo,c,o,pos,ec)=>{const m=new THREE.Mesh(geo,glass(c,o));m.position.copy(pos);g.add(m);const e=outline(geo,ec||0x9aa3ae,1);e.position.copy(pos);g.add(e);};
  // floor, walls and the wall between the plant room and the living space
  shell(new THREE.BoxGeometry(h.W*M3,h.D*M3,.05),0xd9d4c7,.5,V(h.W/2,h.D/2,-25));
  shell(new THREE.BoxGeometry(h.W*M3,h.D*M3,h.H*M3),0xe9eef5,.10,V(h.W/2,h.D/2,h.H/2));
  shell(new THREE.BoxGeometry(wl*M3,(h.D-2*wl)*M3,h.H*M3),0xdfe5ee,.22,V(h.W-wl*1.5-h.Wp,h.D/2,h.H/2));
  // pitched roof, ridge along the house, the front slope faces south
  const R=h.ridge,pts=[[0,0,h.H],[h.W,0,h.H],[h.W,h.D/2,R],[0,h.D/2,R],[0,h.D,h.H],[h.W,h.D,h.H]];
  const idx=[0,1,2,0,2,3, 3,2,5,3,5,4, 0,3,4, 1,5,2];
  const rg=new THREE.BufferGeometry(); rg.setAttribute('position',new THREE.Float32BufferAttribute(pts.flatMap(p=>p.map(v=>v*M3)),3)); rg.setIndex(idx); rg.computeVertexNormals();
  g.add(new THREE.Mesh(rg,glass(0xb5584a,.26))); g.add(outline(rg,0x8a4a40,1));
  addLabel('Plant room',V(h.W-wl-h.Wp/2,wl+400,h.H+150),'zlbl'); addLabel('Living space',V((h.W-h.Wp)/2,wl+400,h.H+150),'zlbl');
  addLabel('South ↓',V(h.W/2,-900,0),'zlbl');
  if(S.units.some(u=>locOf(u)==='outdoor'&&!['grid','gasgrid','ev'].includes(defOf(u).glyph))) addLabel('Outdoors',V(h.W+1400,h.D+500,0),'zlbl');
  if(h.buried){ const bs=S.units.filter(u=>locOf(u)==='buried').map(box3),x0=Math.min(...bs.map(q=>q.x0))-600,x1=Math.max(...bs.map(q=>q.x1))+600,y0=Math.min(...bs.map(q=>q.y0))-600,y1=Math.max(...bs.map(q=>q.y1))+600,z0=Math.min(...bs.map(q=>q.z0))-300;
    shell(new THREE.BoxGeometry((x1-x0)*M3,(y1-y0)*M3,-z0*M3),0x9b7b55,.12,V((x0+x1)/2,(y0+y1)/2,z0/2),0xa08a6a); addLabel('Underground',V((x0+x1)/2,y0,-200),'zlbl'); }
  return true;
}
function fit3D(){
  if(!T3) return; const b=bounds3(); const c=new THREE.Vector3((b.x0+b.x1)/2,(b.y0+b.y1)/2,(b.z0+b.z1)/2).multiplyScalar(M3);
  const rad=Math.hypot(b.x1-b.x0,b.y1-b.y0,b.z1-b.z0)*M3/2; const r=T3.size||{width:800,height:600},asp=r.width/Math.max(1,r.height); T3.tgt.copy(c); T3.dist=Math.max(3,rad*3.1*Math.max(1,1/asp));   // a tall, narrow view needs to stand further back
}
function mkTex(c1,c2,w=16,h=64){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,c1);g.addColorStop(1,c2);x.fillStyle=g;x.fillRect(0,0,w,h);return new THREE.CanvasTexture(c);}
function mkPanelTex(){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');x.fillStyle='#1f3f9c';x.fillRect(0,0,128,128);x.strokeStyle='#9db4ff';x.lineWidth=1.5;for(let i=0;i<=8;i++){x.beginPath();x.moveTo(i*16,0);x.lineTo(i*16,128);x.stroke();x.beginPath();x.moveTo(0,i*16);x.lineTo(128,i*16);x.stroke();}return new THREE.CanvasTexture(c);}
function addLabel(text,pos,cls){const d=document.createElement('div');d.className=cls||'utag';d.textContent=text;$('#lbl3').appendChild(d);T3.labels.push({el:d,pos:pos.clone()});}
function lineObj(pts,color){const g=new THREE.BufferGeometry().setFromPoints(pts);return new THREE.Line(g,new THREE.LineBasicMaterial({color}));}
function outline(geo,color,w){ const eg=new THREE.EdgesGeometry(geo); const lg=new THREE.LineSegmentsGeometry().fromEdgesGeometry(eg); const lm=new THREE.LineMaterial({color,linewidth:w,resolution:new THREE.Vector2((T3.size&&T3.size.width)||800,(T3.size&&T3.size.height)||600)}); return new THREE.LineSegments2(lg,lm); }
function unitMesh(u,clash){
  const b=box3(u),d=defOf(u),g=d.glyph,W=(b.x1-b.x0)*M3,D=(b.y1-b.y0)*M3,H=(b.z1-b.z0)*M3; const grp=new THREE.Group(); const sel=SEL.kind==='unit'&&SEL.id===u.id;
  const lw=u.outline||T3.outW; const col=clash?0xd62828:(sel?0x0d9488:0x111111); let geo,mat,mesh;
  const lam=c=>new THREE.MeshLambertMaterial({color:c}); const panel=['pv','pvt','col'].includes(g);
  const panelMat=()=>[lam(0x99aaaa),lam(0x99aaaa),lam(0x99aaaa),lam(0x99aaaa),new THREE.MeshLambertMaterial({map:mkPanelTex()}),lam(0x777788)];
  if(b.tilt){ geo=new THREE.BoxGeometry(W,b.L*M3,.04); mat=panel?panelMat():lam(0xc9ced6); mesh=new THREE.Mesh(geo,mat); mesh.rotation.x=b.tilt; }   // lying on the roof slope
  else if(['tank','tankc','ice','otank','h2','boiler','bhe'].includes(g)){ const rad=Math.min(W,D)/2; geo=new THREE.CylinderGeometry(rad,rad,H,32); geo.rotateX(Math.PI/2); const tex=(g==='tank'||g==='tankc'||g==='ice')?mkTex('#e8493a','#3a5fd9'):null; if(tex&&(g==='tank'||g==='tankc')){(T3.liveTex=T3.liveTex||{})[u.id]=tex;} mat=tex?new THREE.MeshLambertMaterial({map:tex}):lam(0xdfe3e8); mesh=new THREE.Mesh(geo,mat); }
  else if(['pump','vpump','subpump','comp','turb','gen'].includes(g)){ const rad=Math.min(W,D)/2; geo=new THREE.CylinderGeometry(rad,rad,Math.max(D,.05)*(g==='gen'?1:.8),28); mat=lam(g==='gen'?0xc9ced6:0xc7ccd4); mesh=new THREE.Mesh(geo,mat); }
  else if(g==='fan'){ const rad=Math.min(W,D,H)/2; geo=new THREE.CylinderGeometry(rad,rad,Math.min(W,D)*.8,28); mat=lam(0xe5e8ec); mesh=new THREE.Mesh(geo,mat); const blade=new THREE.Mesh(new THREE.CylinderGeometry(rad*.8,rad*.8,Math.min(W,D)*.82,3),lam(0xd93a3a));grp.add(blade); }
  else if(panel){ geo=new THREE.BoxGeometry(W,D,Math.max(.06,H*.06)); mat=[lam(0x99aaaa),lam(0x99aaaa),lam(0x99aaaa),lam(0x99aaaa),new THREE.MeshLambertMaterial({map:mkPanelTex()}),lam(0x777788)]; mesh=new THREE.Mesh(geo,mat); mesh.rotation.y=-0.45; mesh.position.z=(H/2)-0.02; }
  else if(g==='wheel'){ const rad=Math.min(D,H)/2; geo=new THREE.CylinderGeometry(rad,rad,W,36); geo.rotateZ(Math.PI/2); mat=lam(0xbfc6d2); mesh=new THREE.Mesh(geo,mat); }
  else if(g==='green'){ geo=new THREE.BoxGeometry(W,D,H); mat=new THREE.MeshLambertMaterial({color:0x9ad6a0,transparent:true,opacity:.25}); mesh=new THREE.Mesh(geo,mat); }
  else if(g==='zone'){ geo=new THREE.BoxGeometry(W,D,H); mat=new THREE.MeshLambertMaterial({color:0x9ec5f0,transparent:true,opacity:.12,depthWrite:false}); mesh=new THREE.Mesh(geo,mat); }
  else { geo=new THREE.BoxGeometry(W,D,H); mat=lam(d.cat==='P'?0xe9e4c8:0xe6e9ee); mesh=new THREE.Mesh(geo,mat); }
  grp.add(mesh); mesh.userData.uid=u.id; T3.pick.push(mesh);
  const box=new THREE.BoxGeometry(W,D,H); let ol;
  if(b.tilt){ ol=outline(new THREE.BoxGeometry(W,b.L*M3,.04),col,lw+(sel?1:0)); ol.rotation.x=b.tilt; }
  else { ol=outline(panel?new THREE.BoxGeometry(W,D,Math.max(.06,H*.06)):box,col,lw+(sel?1:0)); if(panel){ol.rotation.y=-0.45;ol.position.z=(H/2)-0.02;} }
  if(g!=='zone') grp.add(ol);
  if(clash&&$('#c3clash').checked) grp.add(outline(box,0xd62828,lw+1.5));
  grp.position.set((b.x0+b.x1)/2*M3,(b.y0+b.y1)/2*M3,(b.z0+b.z1)/2*M3);
  addLabel(u.name,new THREE.Vector3((b.x0+b.x1)/2*M3,(b.y0+b.y1)/2*M3,b.z1*M3+.12));
  if($('#c3udims').checked) addLabel(`${fmtMM(b.x1-b.x0)}×${fmtMM(b.y1-b.y0)}×${fmtMM(b.z1-b.z0)}`,new THREE.Vector3((b.x0+b.x1)/2*M3,(b.y0+b.y1)/2*M3,b.z0*M3-.1),'dimlbl');
  return grp;
}
function cylSeg(a,b,r,color){const A=new THREE.Vector3(a.x*M3,a.y*M3,a.z*M3),B=new THREE.Vector3(b.x*M3,b.y*M3,b.z*M3);const len=A.distanceTo(B);if(len<1e-4)return null;
  const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,len,10),new THREE.MeshLambertMaterial({color}));m.position.copy(A).add(B).multiplyScalar(.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),B.clone().sub(A).normalize());return m;}
function build3D(){
  if(!T3) return; const t=T3; if(t.g) t.scene.remove(t.g); t.labels.forEach(l=>l.el.remove());t.labels=[];t.pick=[];t.liveTex={};
  const g=new THREE.Group(); t.g=g; t.scene.add(g);
  _wb3=worldBounds(); _site3=siteLayout(); try{ build3Dbody(t,g); } finally{ _wb3=null; _site3=null; }
  if(typeof LIVE!=='undefined'&&LIVE.on&&typeof liveRender==='function') liveRender();   // repaint the tank layers on the new meshes
  t.needs=true; draw3D();
}
function build3Dbody(t,g){
  const bd=bounds3(); const cl=findClashes(); t.clash=cl;
  // ground grid
  const span=Math.max(bd.x1,bd.y1,6000)*M3+3; const gh=new THREE.GridHelper(Math.ceil(span)*2,Math.ceil(span)*2,0xcccccc,0xe3e3e3);gh.rotation.x=Math.PI/2;gh.position.set(Math.ceil(span/2),Math.ceil(span/2),0);g.add(gh);
  // building: the house the parts sit in (site placement), else a translucent envelope round the plant
  if($('#c3bld').checked&&S.units.length&&!drawHouse(g)){ const pad=500;const W=(bd.x1-bd.x0+pad*2)*M3,D=(bd.y1-bd.y0+pad*2)*M3,H=(bd.z1+400)*M3;
    const eb=new THREE.BoxGeometry(W,D,H);const m=new THREE.Mesh(eb,new THREE.MeshLambertMaterial({color:0xe9eef5,transparent:true,opacity:.12,depthWrite:false}));m.position.set((bd.x0-pad)*M3+W/2,(bd.y0-pad)*M3+D/2,H/2);g.add(m);const ol=outline(eb,0xb9bfc8,1);ol.position.copy(m.position);g.add(ol);}
  // units
  S.units.forEach(u=>g.add(unitMesh(u,cl.units.has(u.id))));
  // pipes
  const usedF=[]; S.pipes.forEach(p=>{const pts=pipePath3D(p);if(pts.length<2)return;if(!usedF.includes(p.f))usedF.push(p.f);
    const rad=p.f==='a'?.07:(p.f==='p'||p.f==='d')?.012:.03; const col=FCOL3(p.f);
    for(let i=0;i<pts.length-1;i++){const m=cylSeg(pts[i],pts[i+1],rad,col);if(m)g.add(m);}
    let bi=1,bl=0;for(let i=1;i<pts.length;i++){const l=Math.abs(pts[i].x-pts[i-1].x)+Math.abs(pts[i].y-pts[i-1].y)+Math.abs(pts[i].z-pts[i-1].z);if(l>bl){bl=l;bi=i;}}
    const a=pts[bi-1],b=pts[bi];const mid=new THREE.Vector3((a.x+b.x)/2*M3,(a.y+b.y)/2*M3,(a.z+b.z)/2*M3);
    if($('#c3arrows').checked&&bl>500){const cone=new THREE.Mesh(new THREE.ConeGeometry(rad*2.2+.03,.22,12),new THREE.MeshLambertMaterial({color:0x111111}));cone.position.copy(mid);cone.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(b.x-a.x,b.y-a.y,b.z-a.z).normalize());g.add(cone);}
    if($('#c3runs').checked) addLabel(fmtMM(pipeLen3D(p)),mid.clone().add(new THREE.Vector3(0,0,.12)),'dimlbl');
    if(SEL.kind==='pipe'&&SEL.id===p.id){for(let i=0;i<pts.length-1;i++){const m=cylSeg(pts[i],pts[i+1],rad*1.7,0x0d9488);if(m){m.material.transparent=true;m.material.opacity=.35;g.add(m);}}}
  });
  // overall dimensions
  if($('#c3dims').checked&&S.units.length){ const x0=bd.x0*M3,x1=bd.x1*M3,y0=bd.y0*M3,y1=bd.y1*M3,z1=bd.z1*M3+.3; const off=.7; const dc=0x111111;
    const dim=(a,b,ext1,ext2,txt)=>{g.add(lineObj([a,b],dc));g.add(lineObj(ext1,dc));g.add(lineObj(ext2,dc));addLabel(txt,a.clone().add(b).multiplyScalar(.5),'dimlbl');};
    const V3=(x,y,z)=>new THREE.Vector3(x,y,z);
    dim(V3(x0,y0-off,0),V3(x1,y0-off,0),[V3(x0,y0,0),V3(x0,y0-off-.15,0)],[V3(x1,y0,0),V3(x1,y0-off-.15,0)],fmtMM(bd.x1-bd.x0));
    dim(V3(x1+off,y0,0),V3(x1+off,y1,0),[V3(x1,y0,0),V3(x1+off+.15,y0,0)],[V3(x1,y1,0),V3(x1+off+.15,y1,0)],fmtMM(bd.y1-bd.y0));
    dim(V3(x0-off,y0-off,0),V3(x0-off,y0-off,z1),[V3(x0,y0,0),V3(x0-off-.15,y0-off-.15,0)],[V3(x0,y0,z1),V3(x0-off-.15,y0-off-.15,z1)],fmtMM(bd.z1+300));
    if($('#c3bld').checked&&!house3()) addLabel('Roof',V3(x0-off,y0-off,z1+.1),'utag'); }
  // axes
  if($('#c3axes').checked){const o=new THREE.Vector3(-.3,-.3,0);[[1,0,0,0xdd2222],[0,1,0,0x22aa22],[0,0,1,0x2255dd]].forEach(a=>{g.add(lineObj([o,o.clone().add(new THREE.Vector3(a[0],a[1],a[2]).multiplyScalar(.8))],a[3]));});}
  // legend + status
  $('#legend3').innerHTML=usedF.map(f=>`<div><i style="background:${(FLUIDS[f]||{}).color||'#888'}"></i>${esc((FLUIDS[f]||{}).name||f)}</div>`).join('');
  $('#legend3').style.display=usedF.length?'':'none';
  const cn=cl.n?`${cl.n} clash${cl.n>1?'es':''}`:'no clashes';
  $('#st3').textContent=CFG.mode3d==='site'?`Site · each part where it goes: plant room, rooms, outdoors, roof or underground (Location in Inspect) · ${cn}`:CFG.mode3d==='dimension'?`Dimensioned (mm) · drag to move, Alt+drag for height, E/Q step the height · ${cn}`:`Concept · units placed from the schematic · E/Q step the height · ${cn}`;
}
function draw3D(){
  if(!T3||CFG.view!=='3d') return; const t=T3; updateCam(); t.renderer.render(t.scene,t.cam);
  const r=t.size||$('#v3').getBoundingClientRect(); const v=new THREE.Vector3();
  t.labels.forEach(l=>{v.copy(l.pos).project(t.cam);const vis=v.z<1&&v.z>-1;l.el.style.display=vis?'block':'none';l.el.style.left=((v.x+1)/2*r.width)+'px';l.el.style.top=((1-v.y)/2*r.height)+'px';});
  // axis gizmo
  const c=$('#gizmo3'),x=c.getContext('2d');x.clearRect(0,0,208,208);x.font='bold 22px Inter,Arial,sans-serif';
  const inv=t.cam.matrixWorldInverse.clone();[[1,0,0,'#e02020','X'],[0,1,0,'#1ca21c','Y'],[0,0,1,'#2255dd','Z']].forEach(a=>{
    const d=new THREE.Vector3(a[0],a[1],a[2]).transformDirection(inv);const px=104+d.x*64,py=104-d.y*64;x.strokeStyle=a[3];x.fillStyle=a[3];x.lineWidth=4;x.beginPath();x.moveTo(104,104);x.lineTo(px,py);x.stroke();
    const an=Math.atan2(py-104,px-104);x.beginPath();x.moveTo(px+Math.cos(an)*12,py+Math.sin(an)*12);x.lineTo(px+Math.cos(an+2.6)*12,py+Math.sin(an+2.6)*12);x.lineTo(px+Math.cos(an-2.6)*12,py+Math.sin(an-2.6)*12);x.fill();x.fillText(a[4],px+Math.cos(an)*18-7,py+Math.sin(an)*18+8);});
}
async function show3D(){
  if(!T3){ $('#st3').textContent='Loading the 3D engine…'; const ok=await loadThree(); if(!ok){$('#st3').textContent='three.js could not be loaded (no network?). The schematic still works.';return;} }
  if(CFG.view!=='3d') return;
  init3D();if(!T3)return;resize3D();build3D();fit3D();updateCam();draw3D();
}
/* simulation: paint each cylinder's layers (top hot, bottom cold) on its 3D body */
function live3D(M,st){
  if(!T3||CFG.view!=='3d'||!T3.liveTex) return; let any=false;
  (M.tanks||[]).forEach((tk,ti)=>{const tx=T3.liveTex[tk.id],L=st.tk&&st.tk[ti]; if(!tx||!L) return;
    const c=tx.image,x=c.getContext('2d'),h=c.height,N=L.length,gr=x.createLinearGradient(0,0,0,h);
    for(let k=0;k<N;k++)gr.addColorStop((k+.5)/N,lvTcol(L[N-1-k])); x.fillStyle=gr;x.fillRect(0,0,c.width,h); tx.needsUpdate=true; any=true;});
  if(any) T3.needs=true;
}
function capture3D(){if(!T3)return null;draw3D();const c=document.createElement('canvas');c.width=T3.renderer.domElement.width;c.height=T3.renderer.domElement.height;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(T3.renderer.domElement,0,0);return c;}
