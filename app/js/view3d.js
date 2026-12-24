/* 3D view (three.js, Z up). Model units mm -> scene metres.
   Each part is a body with real width, depth and height (mm). Dimensioned placement uses the unit's X/Y/Z (corner, underside);
   concept placement derives them from the schematic. three.js loads from a CDN the first time the 3D view opens. */
let T3=null;
const M3=0.001;
const fmtMM=v=>Math.round(v).toLocaleString('en-US');
/* real size of each symbol, [width, depth, height] in mm */
const DIM3={box:[600,600,700],pump:[300,300,350],vpump:[300,300,400],subpump:[250,250,500],fan:[500,500,500],valve:[150,150,250],valve3:[200,200,250],
  check:[150,150,200],strainer:[200,150,250],tank:[900,900,1800],otank:[900,900,1400],tankc:[900,900,1800],coil:[800,300,800],hx:[500,200,800],phe:[400,200,800],
  hp:[800,600,900],ashp:[1000,500,800],chiller:[1800,800,1500],boiler:[800,700,1400],tower:[1500,1500,2200],abs:[2000,1000,1800],ahu:[3000,1000,1500],ahuc:[5000,1400,1800],
  bhe:[300,300,6000],col:[1700,1000,200],comp:[400,300,400],ctrl:[300,100,200],damper:[300,500,500],diff:[600,600,200],duct:[1000,500,400],eev:[100,100,150],
  elz:[800,500,1000],emeter:[200,100,250],ev:[400,300,1400],exp:[350,350,500],fc:[800,500,900],filter:[200,500,500],gen:[1200,700,900],green:[6000,4000,3000],
  grid:[600,250,700],grille:[600,300,300],ground:[8000,1000,300],h2:[3000,1000,1000],header:[200,200,1500],heater:[500,300,400],humid:[600,500,500],
  ice:[1500,1500,1800],icetank:[2700,2700,2200],idu:[900,250,300],intake:[1000,1000,800],inv:[500,200,600],rect:[500,200,600],load:[400,300,400],meter:[150,150,200],panel:[600,200,900],
  pv:[1700,1000,40],pvt:[1600,926,1114],sensor:[100,100,150],server:[600,1000,2000],tee:[150,150,150],turb:[600,600,2600],well:[300,300,3000],
  wheel:[500,500,1000],wheelhx:[800,300,800],trunk:[9375,500,400],xfmr:[600,400,700],zone:[4000,3000,2700],bat:[600,300,500],rad:[1000,100,600],panelrad:[3000,50,2000],
  dhw:[200,200,300],pool:[8000,4000,1500],coolbeam:[2400,300,200],subsea:[3000,2500,2500],
  vav:[900,500,400],doas:[4500,1500,2200],fcu:[1100,600,300],beam2:[2400,600,220],vrfi:[1000,700,300],bbox:[900,500,300],decoup:[300,300,1400],hood:[3000,1200,600],mua:[2400,1100,1100],kfan:[800,800,800],exhr:[1900,1000,1200],
  gasgrid:[500,250,600],acbus:[1000,200,200],dcbus:[1000,200,200],hbus:[1000,200,200]};
const dimsOf=d=>d.d||DIM3[d.glyph]||DIM3.box;
const FCOL3=f=>parseInt(((FLUIDS[f]||{}).color||'#888888').slice(1),16);

/* ---------- site: where each part really goes ----------
   Location of a part (u.loc, the history app's setting): plant room, a room of the living space, outdoors, on the roof or underground.
   Empty = by its kind: an outdoor heat pump stands outside on a plinth beside the plant room, PV lies on the south roof slope,
   the electricity and gas meter boxes sit on the front wall, the cylinder, pumps, boiler, battery and inverter go in the plant room
   (a utility room or garage, apart from the living space), taps and radiators in the rooms, ground loops underground. */
/* parts that hang on a wall: inverters, batteries, buses, switchboards, controllers, meters, expansion vessels, manifolds, radiators, split units, grilles */
const WALL3=['inv','rect','bat','acbus','dcbus','hbus','panel','ctrl','emeter','exp','header','rad','panelrad','idu','grille'];
/* splitters and combiners (parts/splitters.js): water and refrigerant ones hang on a wall with their branches up, air ones under the ceiling of the plant room */
const isHdr3=u=>['split','comb'].includes(defOf(u).glyph);
const LOC3={plant:'Plant room',room:'In a room (living space)',outdoor:'Outdoors',roof:'Rooftop',buried:'Underground / buried'};
const LOC_BY_GLYPH={outdoor:['ashp','tower','chiller','gen','xfmr','grid','gasgrid','ev','intake','green','turb'],roof:['pv','pvt','col'],
  buried:['bhe','ground','well','subsea','pool','icetank'],room:['dhw','rad','panelrad','coolbeam','idu','diff','grille','load','zone','trunk','vav','fcu','beam2','vrfi','hood']};
/* The building comes with the drawing (S.bt): a house with a pitched roof and 2.7 m storeys, or a commercial building (offices, a data hall, a plant) with a flat roof and 4 m storeys. Both have a plant room. */
function locOf(u){ if(u.loc&&LOC3[u.loc]) return u.loc; const d=defOf(u),g=d.glyph;
  if(/^fresh-air intake$/i.test(d.name)) return 'outdoor';   // an intake and an exhaust outlet belong on the outside of the building: the intake beside the plant room, the exhaust on the roof
  if(/^(exhaust-air outlet|smoke-extract fan)$/i.test(d.name)) return 'roof';   // a smoke-extract fan stands on the roof by its outlet, out of the space that may burn
  if(g==='chiller'&&!/air-cooled/i.test(d.name)) return 'plant';   // a water-cooled chiller is an indoor machine
  if(isCom()&&['tower','chiller','ashp'].includes(g)) return 'roof';   // the heat-rejection plant stands on a flat roof; at a house it stands in the garden
  for(const k in LOC_BY_GLYPH) if(LOC_BY_GLYPH[k].includes(g)) return k; return 'plant'; }
/* Which room a part of the living space goes in: the room chosen in Inspect (u.room), else the room its name says ("Meeting room", "Office 2"), else
   terminals (radiators, indoor units, beams, zones, grilles) are shared out over the rooms, bigger rooms taking more, and the rest goes in the open office.
   A diffuser or grille goes with the zone it is piped to. */
const ROOM3={office:'Open office',reception:'Reception',meeting:'Meeting room',kitchen:'Kitchen'},ROOM_SHARE={office:3,reception:2,meeting:1};
/* a house has the same kinds of room under their own names, so a part keeps a fitting room when the building changes, and a bathroom; its kitchen is always there */
const ROOMH3={office:'Living room',meeting:'Bedroom',kitchen:'Kitchen',bath:'Bathroom',reception:'Hall'},ROOMH_SHARE={office:3,meeting:2,kitchen:1};
const roomNames3=()=>isCom()?ROOM3:ROOMH3;
const SPREAD3=['zone','rad','panelrad','idu','coolbeam','diff','grille','fcu','beam2','vrfi'];
/* The kitchen is a room of its own only when the drawing has one: a kitchen hood, a zone named Kitchen, or a part set to it in Inspect. */
const kitchen3=()=>isCom()&&S.units.some(u=>{ const g=defOf(u).glyph; return locOf(u)==='room'&&(ROOM3[u.room]?u.room==='kitchen':g==='hood'||g==='zone'&&/kitchen/i.test(u.name||'')); });
const roomNamedH3=u=>{const n=u.name||'',tap=defOf(u).glyph==='dhw'; return ROOMH3[u.room]?u.room:/kitchen/i.test(n)?'kitchen':/bath|shower|toilet/i.test(n)||tap&&u.s&&u.s.kind==='shower'?'bath':/bed|nursery|study|guest|meeting/i.test(n)?'meeting':/hall|entrance|reception/i.test(n)?'reception':/living|lounge|dining|office/i.test(n)?'office':tap||defOf(u).glyph==='hood'?'kitchen':null;};
const roomNamed3=(u,kit)=>{const n=u.name||''; if(!isCom()) return roomNamedH3(u); return ROOM3[u.room]?u.room:kit&&(defOf(u).glyph==='hood'||/kitchen/i.test(n))?'kitchen':/reception|lobby/i.test(n)?'reception':/meeting|conference/i.test(n)?'meeting':/office/i.test(n)?'office':null;};
function rooms3(){
  const none=()=>({office:0,reception:0,meeting:0,kitchen:0,bath:0}),SH=isCom()?ROOM_SHARE:ROOMH_SHARE,out={},cnt={},kit=kitchen3(),add=(u,r)=>{const g=defOf(u).glyph; out[u.id]=r; (cnt[g]=cnt[g]||none())[r]++;},us=S.units.filter(u=>locOf(u)==='room');
  us.forEach(u=>{const r=roomNamed3(u,kit); if(r) add(u,r);});
  us.filter(u=>!out[u.id]).sort((a,b)=>(defOf(b).glyph==='zone')-(defOf(a).glyph==='zone')).forEach(u=>{ const g=defOf(u).glyph; if(!SPREAD3.includes(g)){add(u,'office');return;}
    if(g==='diff'||g==='grille'){ const z=S.pipes.filter(p=>p.a.u===u.id||p.b.u===u.id).map(p=>unit(p.a.u===u.id?p.b.u:p.a.u)).find(x=>x&&defOf(x).glyph==='zone'&&out[x.id]); if(z){add(u,out[z.id]);return;} }
    const c=cnt[g]||none(); add(u,Object.keys(SH).reduce((a,r)=>c[r]/SH[r]<c[a]/SH[a]?r:a)); });
  return out;
}
const SITE={wall:250,get storey(){return isCom()?4000:2700;},get pitch(){return isCom()?0:35*Math.PI/180;}};
/* height of a part's underside in its room: radiators 150 mm off the floor, taps at worktop height, wall boxes at eye level */
const Z_IN={split:2700,comb:2700,vav:2900,fcu:2700,beam2:2700,vrfi:2700,bbox:2400,hood:2000,bat:300,hbus:1200,header:600,exp:1200,panel:600,rad:150,panelrad:150,dhw:900,idu:2050,coolbeam:2350,diff:2450,grille:2350,load:1400,inv:1100,rect:1100,ctrl:1300,emeter:1300,meter:1300,sensor:1500,dcbus:1500,acbus:2100,boiler:400};
const zIn3=(g,H,d=0)=>Math.min(Z_IN[g]!=null?Z_IN[g]:d,Math.max(0,SITE.storey-H-50));      // ...but always below the ceiling
const HOUSE_SIZE3={zone:[2600,2200,2400],panelrad:[2000,50,1800]};      // rooms and radiant panels are smaller in a house
/* Connected parts stand close together, so pipes, ducts and wires stay short. The floor parts of the plant room get the best order for their connections (floorOrder3);
   wall parts, air splitters, roof and outdoor plant each take the free place nearest to what they are piped to (near, in siteLayout0). A duct counts most, a wire least. */
const PULL3=f=>f==='a'?3:(f==='p'||f==='d')?.35:1;
let _sl3={},_fo3={};
function siteLayout(){ const k=JSON.stringify([isCom(),S.units.map(u=>[u.id,u.name,u.type,u.loc,u.room,u.nopack,u.W,u.D,u.H,u.X,u.Y,u.Z,u.or3,u.s&&u.s.kwp,u.s&&u.s.kind]),S.pipes.map(p=>[p.a,p.b,p.f])]);
  if(_sl3.k!==k) _sl3={k,v:siteLayout0(isCom(),floorOrder3())}; return _sl3.v; }
/* the order of the floor parts in the plant room: swap and shift them while that brings connected parts closer. It looks only at the connections and sizes, not at parts moved by hand, so dragging one part does not reshuffle the others. */
function floorOrder3(){ const k=JSON.stringify([isCom(),S.units.map(u=>[u.id,u.name,u.type,u.loc,u.room,u.nopack,u.W,u.D,u.H]),S.pipes.map(p=>[p.a.u,p.b.u,p.f])]); if(_fo3.k===k) return _fo3.v;
  const L=siteLayout0(isCom(),null),F=L._floor,ids=F.us.map(u=>u.id),n=ids.length; let v=null;
  if(n>1){ const soft={},fix={},on=new Set(ids),pull=[]; S.units.forEach(u=>{ const o=L[u.id]; if(o&&!on.has(u.id)&&locOf(u)==='room') fix[u.id]={x:L._house.W-o.X-o.ex/2,y:o.Y+(o.or&&o.or.r%2?o.W:o.D)/2}; });
    S.pipes.forEach(p=>{ const a=p.a.u,b=p.b.u,w=PULL3(p.f); if(a===b) return; const ha=on.has(a)||fix[a],hb=on.has(b)||fix[b]; if(ha&&hb) pull.push([a,b,w]); else if(ha||hb){ const s=ha?b:a; (soft[s]=soft[s]||[]).push([ha?a:b,w]); } });
    const air=[]; S.pipes.forEach(p=>[[p.a,p.b],[p.b,p.a]].forEach(([a,b])=>{ if(on.has(a.u)&&/^fresh-air intake$/i.test((defOf(unit(b.u))||{}).name||'')) air.push(a.u); }));      // a part with a fresh-air intake likes the outside wall
    const hubs=Object.values(soft).filter(q=>q.length>1),dist=(p,q)=>Math.abs(p.x-q.x)+Math.abs(p.y-q.y);      // a part that finds its own place (a wall part, a splitter) sits between the ones it joins
    const cost=o=>{ const at=F.at(o),P=i=>at[i]||fix[i]; let s=0; pull.forEach(([a,b,w])=>{s+=w*dist(P(a),P(b));}); hubs.forEach(q=>{ let W=0,x=0,y=0; q.forEach(([i,w])=>{const c=P(i);W+=w;x+=c.x*w;y+=c.y*w;}); const c={x:x/W,y:y/W}; q.forEach(([i,w])=>{s+=w*dist(P(i),c);}); }); air.forEach(i=>{const c=P(i);s+=PULL3('a')*Math.min(c.x-SITE.wall,L._house.D-c.y);}); return s+at._d*2; };
    v=ids.slice(); let bs=cost(v); for(let r=0,go=true;go&&r<12;r++){ go=false; for(let i=0;i<n;i++) for(let j=0;j<n;j++){ if(i===j) continue; for(const sh of [0,1]){ if(!sh&&j<i) continue; const o=v.slice(); if(sh) o.splice(j,0,o.splice(i,1)[0]); else [o[i],o[j]]=[o[j],o[i]]; const c=cost(o); if(c<bs-1){bs=c;v=o;go=true;} } } } }
  _fo3={k,v}; return v; }
function siteLayout0(com,order){
  const wl=SITE.wall,gap=400,out={},fp=u=>{const e=(!com&&HOUSE_SIZE3[defOf(u).glyph])||dimsOf(defOf(u)),W=u.W||e[0],D=u.D||e[1],H=u.H||e[2];return {W,D,H,fw:W,fd:D};};   // the schematic's rotation does not turn a part on site: its nozzles are turned to their pipes below
  const by={plant:[],room:[],outdoor:[],roof:[],buried:[]}; const hang=[]; S.units.forEach(u=>{const l=locOf(u); if(l==='plant'&&isHdr3(u)&&defOf(u).fluid==='a') hang.push(u); else by[l].push(u);});
  /* shelf packing against a wall: rows along X, the first row against the back wall, the next rows in front of it */
  const pack=(us,maxW)=>{const rows=[];let r=null;us.forEach(u=>{const f=fp(u);if(!r||r.w+f.fw>maxW&&r.items.length){r={w:0,d:0,items:[]};rows.push(r);}r.items.push({u,f,x:r.w});r.w+=f.fw+gap;r.d=Math.max(r.d,f.fd);});
    return {rows,w:Math.max(0,...rows.map(r=>r.w-gap)),d:rows.reduce((a,r)=>a+r.d+900,0)};};   // 900 mm aisle in front of each row
  const onWall=u=>{const d=defOf(u),g=d.glyph;return (WALL3.includes(g)||isHdr3(u)&&d.fluid!=='a')&&!(g==='exp'&&/drain|separator/i.test(d.name));};
  const wP=by.plant.filter(onWall),wR=by.room.filter(onWall),wD=us=>Math.max(0,...us.map(u=>fp(u).D));
  const flr=by.plant.filter(u=>!onWall(u)); if(order) flr.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));
  const PL=pack(flr,3600),RO=rooms3(),RM=pack(by.room.filter(u=>!onWall(u)&&!u.nopack&&RO[u.id]!=='kitchen'),6000),RD={rows:[],w:0,d:wD(wR)+300};
  const Wp=Math.max(com?4500:2400,PL.w+2*gap),Wl=com?Math.max(14000,RM.w+2*gap,RD.w+2*gap):9000,Wh=Wp+Wl+3*wl,Dh=Math.max(com?12000:8000,PL.d+600+2*wl+wD(wP)+300,com?RM.d+RD.d+1200+2*wl:0);      // the rooms of a house keep their size; only its plant room grows
  const place=(P,x0,yBack,front)=>P.rows.forEach((r,i)=>{const yb=yBack-P.rows.slice(0,i).reduce((a,q)=>a+q.d+900,0);
    r.items.forEach(it=>{const g=defOf(it.u).glyph,y=front?wl+40+P.rows.slice(0,i).reduce((a,q)=>a+q.d+900,0):yb-it.f.fd-40;out[it.u.id]={X:x0+it.x,Y:y,Z:zIn3(g,it.f.H),W:it.f.W,D:it.f.D,H:it.f.H,ex:it.f.fw,or:{r:0,m:0}};});});
  place(PL,wl+gap,Dh-wl,false);
  /* put each part on the free place nearest to the parts it is piped to: the one with the strongest pull first, then each once more now that the others stand.
     cs(u): the places it may take, as {X,Y,Z,or,...}; m: the space kept free around it */
  const occ={},boxOf=(o,u)=>{const q=o.or&&o.or.r%2,w=o.ex!=null?o.ex:q?o.D:o.W;return {x0:o.X,x1:o.X+w,y0:o.Y,y1:o.Y+(q?o.W:o.D),z0:o.Z,z1:o.Z+o.H};},mid3=o=>{const b=boxOf(o);return {x:(b.x0+b.x1)/2,y:(b.y0+b.y1)/2};};
  const real=(i)=>{ const o=out[i],v=unit(i); return o&&v&&(v.X!=null||v.Y!=null)?{...o,X:v.X!=null?Wh-v.X-o.ex:o.X,Y:v.Y!=null?v.Y:o.Y,Z:v.Z!=null?v.Z:o.Z}:o; };      // where a part really stands: its own place when it was moved by hand
  const links={}; S.pipes.forEach(p=>{ if(p.a.u===p.b.u) return; const w=PULL3(p.f); (links[p.a.u]=links[p.a.u]||[]).push([p.b.u,w]); (links[p.b.u]=links[p.b.u]||[]).push([p.a.u,w]); });
  const hand=u=>!!u&&(u.X!=null||u.Y!=null);      // everything is placed as if nothing was moved by hand; then only a part that overlaps a hand-moved one looks for another place, so a drag does not make the others jump
  const handBox=u=>{ if(out[u.id]) return boxOf(real(u.id)); const f=fp(u),q=u.or3&&u.or3.r%2,w=q?f.D:f.W,x=u.X||0,y=u.Y||0,z=u.Z||0; return {x0:Wh-x-w,x1:Wh-x,y0:y,y1:y+(q?f.W:f.D),z0:z,z1:z+f.H}; };
  const near=(us,cs,m)=>{ const left=us.slice(),memo=new Map(),put=(u,H)=>{ let C=memo.get(u); if(!C) memo.set(u,C=cs(u)); const lk=(links[u.id]||[]).filter(([i])=>out[i]&&i!==u.id).map(([i,w])=>[mid3(out[i]),w]),ot=Object.keys(occ).filter(i=>i!==u.id&&!(H&&hand(unit(i)))).map(i=>[occ[i],m]).concat((H||[]).map(q=>[q,20]));
      let best=null,bs=1e18; C.forEach((o,i)=>{ const c=mid3(o); let s=i*.01+(o.extra||0); for(const [q,w] of lk) s+=w*(Math.abs(q.x-c.x)+Math.abs(q.y-c.y)); if(s>=bs) return; const b=boxOf(o); if(ot.some(([q,k])=>boxMeet3(b,q,k))) return; bs=s;best=o; });
      if(best){out[u.id]=best;occ[u.id]=boxOf(best);} return !!best; },lost=[];
    while(left.length){ let k=0,kw=-1; left.forEach((u,i)=>{ const w=(links[u.id]||[]).reduce((a,[j,q])=>a+(out[j]?q:0),0); if(w>kw){kw=w;k=i;} }); const u=left.splice(k,1)[0]; if(!put(u)) lost.push(u); }
    for(let r=0;r<2;r++) us.forEach(u=>{ if(!lost.includes(u)) put(u); });
    const H=S.units.filter(hand).map(handBox); if(H.length) us.forEach(u=>{ if(!hand(u)&&out[u.id]&&H.some(q=>boxMeet3(occ[u.id],q,-20))) put(u,H); }); return lost; };
  const steps=(a,b,d)=>{const o=[];for(let v=a;v<=b;v+=d)o.push(Math.round(v));return o;},take=us=>us.forEach(u=>{if(out[u.id])occ[u.id]=boxOf(out[u.id]);});
  /* the rooms, in the building's own coordinates (before the layout is turned round in x) */
  const kit=kitchen3(),hw={W:Wh,D:Dh,Wp,H:SITE.storey,com,kit},RW=roomWalls3(hw),KT=RW.kit,half=RW.t/2,hall=RW.pieces.find(q=>q.f==='y').v,div=(RW.pieces.find(q=>q.f==='x')||{}).v,ox1=Wh-Wp-3*wl;
  const mid=u=>['zone','coolbeam','diff','vav','fcu','beam2','vrfi','hood'].includes(defOf(u).glyph),inR=(k,t)=>by.room.filter(u=>RO[u.id]===k&&!u.nopack&&t(u));
  RW.rooms.forEach(R=>{ const c=R.clear,k=R.key||Object.keys(ROOM3).find(q=>ROOM3[q]===R.name),off=k==='office',kr=k==='kitchen',x0=c?c.x0:R.x0===div?div+half:kr?KT.x+half:R.x0,x1=c?c.x1:R.x1===div?div-half:off&&KT?KT.x-half:R.x1===ox1?Wh-Wp-2*wl:R.x1,y0=c?c.y0:off?hall+half:kr?KT.y+half:R.y0,y1=c?c.y1:off||kr?R.y1:hall-half;
    place(pack(inR(k,u=>!onWall(u)&&!mid(u)),off&&com?6000:x1-x0-2*gap),Wh-(x1-gap),y1,false);      // standing parts, taps and load boxes: along the room's back wall, from the plant-room side
    /* zones, chilled beams and ceiling diffusers: spread evenly about the middle of the room */
    const groups={}; inR(k,mid).forEach(u=>(groups[defOf(u).glyph]=groups[defOf(u).glyph]||[]).push(u));
    Object.values(groups).forEach(us=>{ const w=Math.max(...us.map(u=>fp(u).W)),d=Math.max(...us.map(u=>fp(u).D)),cols=Math.max(1,Math.floor((x1-x0-200)/(w+200))),rows=Math.ceil(us.length/cols);
      us.forEach((u,i)=>{ const f=fp(u),r=Math.floor(i/cols),n=r<rows-1?cols:us.length-cols*(rows-1),gx=(x1-x0-n*w)/(n+1),gy=(y1-y0-rows*d)/(rows+1),x=x0+gx+(i%cols)*(w+gx),y=Math.max(y0,y0+gy+r*(d+gy));
        out[u.id]={X:Wh-x-f.W,Y:y,Z:zIn3(defOf(u).glyph,f.H),W:f.W,D:f.D,H:f.H,ex:f.W,or:{r:0,m:0}}; }); });
    /* wall-mounted parts: a radiator under a window, everything else on the inner walls clear of the doors. Each stretch of wall takes its share, evenly spaced.
       A stretch: fixed coordinate c of the wall's face along axis ax, the room on side s, from a to b. */
    const inner=[],win=[],span=(lo,hi,q)=>({a:Math.max(q.a,lo)+200,b:Math.min(q.b,hi)-200});
    RW.pieces.forEach(q=>{ if(c){ const y=q.f==='y',lo=y?y0:x0,hi=y?y1:x1,s=Math.abs(q.v+half-lo)<1?1:Math.abs(q.v-half-hi)<1?-1:0,w=span(y?x0:y0,y?x1:y1,q); if(s&&w.b-w.a>300) inner.push({ax:y?'x':'y',c:s>0?lo:hi,s,...w}); return; }
      if(!!q.kit!==kr) return; if(kr){ const y=q.f==='y',a=Math.max(q.a,y?x0:y0)+200,b=Math.min(q.b,y?x1:y1)-200; if(b-a>300) inner.push({ax:y?'x':'y',c:y?y0:x0,s:1,a,b}); return; }
      if(q.f==='y'){ const a=Math.max(q.a,x0)+200,b=Math.min(q.b,x1)-200; if(b-a>300) inner.push({ax:'x',c:off?hall+half:hall-half,s:off?1:-1,a,b}); }
      else if(!off) inner.push({ax:'y',c:R.x1===div?div-half:div+half,s:R.x1===div?-1:1,a:y0+200,b:y1-200}); });
    if(R.x1===ox1||c&&x1===Wh-Wp-2*wl) inner.push({ax:'y',c:x1,s:-1,a:(off&&KT?KT.y+half:y0)+200,b:y1-(off&&!KT&&com?1400:200)});
    inner.sort((p,q)=>(q.b-q.a)-(p.b-p.a));
    openings3_(hw).filter(o=>o.z0>0).forEach(o=>{ if(o.f==='y'){ const back=o.v>Dh/2; if(back===(off||kr)&&o.lo>=x0&&o.hi<=x1) win.push({ax:'x',c:back?Dh-wl:wl,s:back?-1:1,a:o.lo,b:o.hi}); } else if(R.x0===wl&&o.lo>=y0&&o.hi<=y1) win.push({ax:'y',c:wl,s:1,a:o.lo,b:o.hi}); });
    win.sort((p,q)=>(q.ax==='x')-(p.ax==='x')||q.a-p.a);      // the windows nearest the plant room first
    [...inner,...win].forEach(w=>{w.it=[];w.sum=0;});
    const fit=(w,W)=>w.sum+W+250*(w.it.length?w.it.length+1:0)<=w.b-w.a;
    inR(k,onWall).forEach(u=>{ const f=fp(u),under=defOf(u).glyph==='rad',pick=l=>l.filter(w=>fit(w,f.W)).reduce((a,w)=>!a||w.it.length<a.it.length?w:a,null);
      let w=(under&&pick(win))||pick(inner); if(!w){ const top=inner.filter(q=>!q.tier||q.tier===Math.max(0,...inner.map(z=>z.tier||0))),t=Math.max(0,...inner.map(z=>z.tier||0))+1; inner.push(...top.filter(q=>(q.tier||0)===t-1).map(q=>({...q,it:[],sum:0,tier:t}))); w=pick(inner)||inner[inner.length-1]; }      // all full: a second row above the first
      w.it.push({u,f}); w.sum+=f.W; });
    [...inner,...win].forEach(w=>{ const g=Math.max(50,(w.b-w.a-w.sum)/(w.it.length+1)); let p=w.a+g; w.it.forEach(({u,f})=>{ const gl=defOf(u).glyph,Z=zIn3(gl,f.H,1000)+(w.tier||0)*(f.H+150),x=w.ax==='x'?p:w.s>0?w.c:w.c-f.D,y=w.ax==='y'?p:w.s>0?w.c:w.c-f.D,ex=w.ax==='x'?f.W:f.D;
      out[u.id]={X:Wh-x-ex,Y:y,Z,W:f.W,D:f.D,H:f.H,ex,or:{r:w.ax==='x'?(w.s>0?2:0):(w.s>0?1:3),m:0},wall:1}; p+=f.W+g; }); }); });
  /* wall-mounted parts hang flush on a wall of their room, back to the wall, at their mounting height; when a wall is full, the next ones go on the next wall, then a tier higher.
     A wall: fixed coordinate c of its inner face along axis ax, the room on side s, from a to b. Turn r so the part faces into the room (after the layout is mirrored in x). */
  const onWalls=(us,walls)=>{ let wi=0,pos=walls.length?walls[0].a:0,tier=0,tierH=0;
    us.forEach(u=>{const f=fp(u),g=defOf(u).glyph; let w=walls[wi];
      while(pos+f.W>w.b){ wi++; if(wi>=walls.length){wi=0;tier+=tierH+150;tierH=0;} w=walls[wi]; pos=w.a; }
      const Z=(isHdr3(u)?2000:zIn3(g,f.H,1000))+tier; tierH=Math.max(tierH,f.H);
      if(w.ax==='x') out[u.id]={X:pos,Y:w.s>0?w.c:w.c-f.D,Z,W:f.W,D:f.D,H:f.H,ex:f.W,or:{r:w.s>0?2:0,m:0},wall:1};
      else out[u.id]={X:w.s>0?w.c:w.c-f.D,Y:pos,Z,W:f.W,D:f.D,H:f.H,ex:f.D,or:{r:w.s>0?3:1,m:0},wall:1};
      pos+=f.W+250;}); };
  const PW=[{ax:'x',c:wl,s:1,a:wl+gap,b:wl+Wp-gap},{ax:'y',c:wl,s:1,a:wl+700,b:Dh-wl-gap},{ax:'y',c:wl+Wp,s:-1,a:wl+700,b:Dh-wl-gap}];
  take(flr); const lostW=near(wP,u=>{ const f=fp(u),g=defOf(u).glyph,Z=isHdr3(u)?2000:zIn3(g,f.H,1000); return PW.flatMap(w=>steps(w.a,w.b-f.W,150).map(t=>w.ax==='x'?{X:t,Y:w.c,Z,W:f.W,D:f.D,H:f.H,ex:f.W,or:{r:2,m:0},wall:1}:{X:w.s>0?w.c:w.c-f.D,Y:t,Z,W:f.W,D:f.D,H:f.H,ex:f.D,or:{r:w.s>0?3:1,m:0},wall:1})); },300);
  if(lostW.length) onWalls(lostW,PW.slice(0,2).concat({...PW[2],b:Dh-wl-PL.d}));   // plant room: front wall, end wall, the wall to the living space
  /* outdoors: air units on the side wall next to the plant room (300 mm clear of the wall, on a 150 mm plinth); meter boxes on the front wall 500 mm up */
  let oy=Dh-300,ox=-300; const meters=['grid','gasgrid','ev'];
  const isIn=u=>/^fresh-air intake$/i.test(defOf(u).name),used={e:[],f:[],b:[]};
  wP.forEach(u=>{ const o=out[u.id]; if(!o||o.Z>2100||o.Z+o.H<1100) return; const w=o.or.r===2?'f':o.or.r===3?'e':''; if(w) used[w].push(w==='f'?[o.X,o.X+o.W]:[o.Y,o.Y+o.W]); });
  const toWall=u=>Math.min(1e6,...(links[u.id]||[]).filter(([i])=>out[i]).map(([i])=>{const c=mid3(real(i));return Math.min(c.x,c.y,Dh-c.y);}));      // the intake whose part stands nearest to a wall picks its spot first
  by.outdoor.filter(isIn).sort((a,b)=>toWall(a)-toWall(b)).forEach(u=>{ const f=fp(u);      // a fresh-air intake is a louvre fixed flat on the outside of the plant room's wall nearest to the part it feeds (end wall, front or back wall), its duct passing through the wall
    const ps=S.pipes.filter(p=>p.a.u===u.id||p.b.u===u.id),oth=ps.map(p=>real(p.a.u===u.id?p.b.u:p.a.u)).find(Boolean),c=oth?{x:oth.X+(oth.or&&oth.or.r%2?oth.D:oth.W)/2,y:oth.Y+(oth.or&&oth.or.r%2?oth.W:oth.D)/2}:{x:wl+Wp/2,y:Dh-wl-1500};
    const ds={e:c.x,f:c.y,b:Dh-c.y},w=Object.keys(ds).sort((a,b)=>ds[a]-ds[b]||(a==='e'?-1:1))[0],lo=wl+gap,hi=w==='e'?Dh-wl-gap:wl+Wp-gap,len=f.D;
    const t0=Math.max(lo,Math.min(hi-len,(w==='e'?c.y:c.x)-len/2)),t=[t0,...used[w].flatMap(r=>[r[1]+400,r[0]-400-len])].filter(t=>t>=lo&&t+len<=hi&&!used[w].some(r=>t<r[1]+399&&t+len>r[0]-399)).sort((a,b)=>Math.abs(a-t0)-Math.abs(b-t0))[0]??t0; used[w].push([t,t+len]);   // along the wall, level with the part it feeds; a second intake goes beside the first
    out[u.id]=w==='e'?{X:-f.W,Y:t,Z:1200,W:f.W,D:f.D,H:f.H,ex:f.W,or:{r:0,m:0},wall:1}:w==='f'?{X:t,Y:-f.W,Z:1200,W:f.W,D:f.D,H:f.H,ex:f.D,or:{r:1,m:0},wall:1}:{X:t,Y:Dh,Z:1200,W:f.W,D:f.D,H:f.H,ex:f.D,or:{r:3,m:0},wall:1}; });
  by.outdoor.filter(u=>!meters.includes(defOf(u).glyph)&&!isIn(u)).forEach(u=>{const f=fp(u);if(oy-f.W<300&&oy<Dh-300){oy=Dh-300;ox-=2500;}
    out[u.id]={X:ox-f.D,Y:oy-f.W,Z:150,W:f.W,D:f.D,H:f.H,ex:f.D,or:{r:1,m:0}}; oy-=f.W+600;});   // turned so its long side runs along the wall
  let mx=wl+300; by.outdoor.filter(u=>meters.includes(defOf(u).glyph)).forEach(u=>{const f=fp(u);const ev=defOf(u).glyph==='ev';   // the EV post stands on the drive in front of the house
    out[u.id]={X:mx,Y:ev?-1500-f.fd:-f.fd,Z:ev?0:500,W:f.W,D:f.D,H:f.H,ex:f.fw,or:{r:0,m:0}};mx+=f.fw+300;});
  /* roof: panels lie on the front (south) slope; PV area from its peak power (about 5 m² per kWp) */
  const slope=Dh/2/Math.cos(SITE.pitch); let rx=600,rs=0;
  if(com){   // flat roof: PV and collectors in rows tilted 15° to the south at the front, plant on plinths at the back, all inside the 1 m parapet
    const tl=15*Math.PI/180; let ex=Wh-600,ey=Dh-600,erow=0; const plant=by.roof.filter(u=>!['pv','pvt','col'].includes(defOf(u).glyph));
    by.roof.filter(u=>['pv','pvt','col'].includes(defOf(u).glyph)).forEach(u=>{const f=fp(u),g=defOf(u).glyph; let W=f.W,L=f.D;
      if(g==='pv'){const kwp=typeof lvRating==='function'?+lvRating(u,'kwp')||4:4,A=kwp*5e6;W=Math.min(Wh-1200,Math.round(Math.sqrt(A*2.5)/100)*100);L=Math.min(Dh/2-900,Math.round(A/W/100)*100);}
      if(rx+W>Wh-600){rx=600;rs+=L+600;}
      out[u.id]={X:rx,Y:600+rs,Z:SITE.storey+200,W,D:L,H:40,tilt:tl,ex:W}; rx+=W+400;});
    by.roof.forEach(u=>{const o=out[u.id]; if(o) occ[u.id]={...boxOf(o),z1:o.Z+2500}; });
    const lost=near(plant,u=>{const f=fp(u);return steps(600,Wh-600-f.W,300).flatMap(X=>steps(600,Dh-600-f.D,300).reverse().map(Y=>({X,Y,Z:SITE.storey+150,W:f.W,D:f.D,H:f.H,ex:f.W,or:{r:0,m:0}})));},800);      // the roof plant stands above what it serves
    lost.forEach(u=>{const f=fp(u);if(ex-f.W<600){ex=Wh-600;ey-=erow+1200;erow=0;}out[u.id]={X:Wh-ex,Y:ey-f.D,Z:SITE.storey+150,W:f.W,D:f.D,H:f.H,ex:f.W,or:{r:0,m:0}};ex-=f.W+800;erow=Math.max(erow,f.D);});
  } else by.roof.forEach(u=>{const f=fp(u),g=defOf(u).glyph; let W=f.W,L=f.D;
    if(g==='pv'){const kwp=typeof lvRating==='function'?+lvRating(u,'kwp')||4:4,A=kwp*5e6;W=Math.min(Wh-1200,Math.round(Math.sqrt(A*1.8)/100)*100);L=Math.min(slope-600,Math.round(A/W/100)*100);}
    if(rx+W>Wh-600){rx=600;rs+=L+300;}
    const s0=300+rs,c=Math.cos(SITE.pitch),sn=Math.sin(SITE.pitch);
    if(['pv','pvt','col'].includes(g)) out[u.id]={X:rx,Y:s0*c,Z:SITE.storey+s0*sn+60,W,D:L,H:40,tilt:SITE.pitch,ex:W};
    else out[u.id]={X:rx,Y:300,Z:SITE.storey+(300+f.fd)*Math.tan(SITE.pitch),W:f.W,D:f.D,H:f.H,ex:f.fw,or:{r:0,m:0}};   // other equipment stands upright on a frame near the eaves
    rx+=W+300;});
  /* underground: in the garden beside the outdoor units, the top 500 mm below ground */
  let bx=ox-2500;
  by.buried.forEach(u=>{const f=fp(u);out[u.id]={X:bx-f.fw,Y:Dh/2-f.fd/2,Z:-f.H-500,W:f.W,D:f.D,H:f.H,ex:f.fw,or:{r:0,m:0}};bx-=f.fw+1000;});
  /* air splitters and combiners take no floor: under the ceiling beside the wall to the rooms, their long side along that wall, one after the other from the back */
  const lostH=near(hang,u=>{const f=fp(u);return [wl+Wp-900-f.D,wl+Wp-1500-f.D,wl+Wp-2100-f.D].filter(x=>x>=wl+700).flatMap(X=>steps(wl+500,Dh-wl-500-f.W,200).reverse().map(Y=>({X,Y,Z:zIn3('split',f.H),W:f.W,D:f.D,H:f.H,ex:f.D,or:{r:1,m:0}})));},600);
  let hy=Dh-wl-500,hx=wl+Wp-900; lostH.forEach(u=>{const f=fp(u); if(hy-f.W<wl+300&&hy<Dh-wl-500){hy=Dh-wl-500;hx-=f.D+900;} out[u.id]={X:hx-f.D,Y:hy-f.W,Z:zIn3('split',f.H),W:f.W,D:f.D,H:f.H,ex:f.D,or:{r:1,m:0}}; hy-=f.W+600;});
  out._floor={us:flr,at:o=>{ const Q=pack(o.map(unit),3600),r={_d:Q.d}; let d=0; Q.rows.forEach(w=>{ w.items.forEach(it=>{r[it.u.id]={x:wl+gap+it.x+it.f.fw/2,y:Dh-wl-40-d-it.f.fd/2};}); d+=w.d+900; }); return r; }};
  Object.values(out).forEach(o=>{if(o.X!=null)o.X=Wh-o.X-o.ex;});   // laid out from the plant-room end, then turned so the plant room and the outdoor units face the default view
  hang.forEach(u=>{const o=out[u.id]; if(u.X!=null)o.X=u.X; if(u.Y!=null)o.Y=u.Y; if(u.Z!=null)o.Z=u.Z;});      // moved by hand: turned towards its ducts from where it hangs now
  /* turn each part (half a turn and/or mirrored, so it keeps its footprint) so that its nozzles face the parts they are piped to */
  const ctr=o=>{const sw=o.or&&o.or.r%2;return {x:o.X+(sw?o.D:o.W)/2,y:o.Y+(sw?o.W:o.D)/2,z:o.Z+o.H/2};};
  S.units.forEach(u=>{const o=out[u.id]; if(o&&!o.tilt&&o.or&&u.or3){const c=ctr(o),or={r:o.wall?o.or.r:u.or3.r%4,m:u.or3.m?1:0},sw=or.r%2; Object.assign(o,{or,X:c.x-(sw?o.D:o.W)/2,Y:c.y-(sw?o.W:o.D)/2});}});   // turned by hand (R / F in 3D): kept
  [0,1].forEach(pass=>S.units.forEach(u=>{const o=out[u.id]; if(!o||o.tilt||!o.or||u.or3) return;   // second pass: aim at the other part's nozzle, now that it is turned
    const ps=S.pipes.filter(p=>p.a.u===u.id||p.b.u===u.id); if(!ps.length) return;
    let best=o.or,bs=1e18; const c0=ctr(o),sq=Math.max(o.W,o.D)<=Math.min(o.W,o.D)*1.25;   // a near-square part may take a quarter turn too, about its centre
    const at=or=>{const sw=or.r%2;return {...o,or,X:c0.x-(sw?o.D:o.W)/2,Y:c0.y-(sw?o.W:o.D)/2};};
    (o.wall?[o.or.r]:sq?[0,1,2,3]:[o.or.r,(o.or.r+2)%4]).forEach(r=>[0,1].forEach(m=>{const or={r,m};let sc=0;
      ps.forEach(p=>{const mine=p.a.u===u.id?p.a:p.b,oth=p.a.u===u.id?p.b:p.a,po=findPort(u,mine.p),ot=out[oth.u]; if(!po||!ot) return;
        const op=findPort(unit(oth.u),oth.p),q=portOr(u,po,at(or)),c=pass&&op&&ot.or&&!ot.tilt?portOr(unit(oth.u),op,ot).p:ctr(ot),v={x:c.x-q.p.x,y:c.y-q.p.y};
        sc+=Math.abs(v.x)+Math.abs(v.y); if(q.dir.x*v.x+q.dir.y*v.y<0) sc+=1500;});   // a nozzle that faces away from its pipe costs a long way round
      if(sc<bs-1){bs=sc;best=or;}}));
    Object.assign(o,at(best));}));
  out._house={W:Wh,D:Dh,Wp,H:SITE.storey,com,kit,meters:by.outdoor.some(u=>meters.includes(defOf(u).glyph)),buried:by.buried.length>0};
  return out;
}
/* the box a unit takes in 3D. site = by location, or where you moved it (its own X/Y/Z); concept = from the schematic. */
const zMin3=u=>locOf(u)==='buried'?-50000:0;
let _wb3=null,_site3=null;   // held while one 3D build runs
const site3=()=>_site3||siteLayout();
function eff(u){
  const dm=dimsOf(defOf(u)),W=u.W||dm[0],D=u.D||dm[1],H=u.H||dm[2];
  if(CFG.mode3d==='concept'){ const b=_wb3||worldBounds(); return {X:Math.round((u.x-b.x)*10/50)*50,Y:Math.round((u.y-b.y)*5/50)*50,Z:u.Z||0,W,D,H}; }
  const st=site3()[u.id]||{X:0,Y:0,Z:0,W,D,H};
  const e={...st,W:u.W||st.W,D:u.D||st.D,H:u.H||st.H};   // the site sets where a part sits and which way it faces
  if(u.X!=null)e.X=u.X; if(u.Y!=null)e.Y=u.Y; if(u.Z!=null)e.Z=u.Z;   // ...until you move it: then it keeps its own position
  return e;
}
function box3(u){const e=eff(u);
  if(e.tilt){const c=Math.cos(e.tilt),s=Math.sin(e.tilt);return {x0:e.X,y0:e.Y,z0:e.Z,x1:e.X+e.W,y1:e.Y+e.D*c,z1:e.Z+e.D*s+e.H,W:e.W,D:e.D*c,H:e.D*s+e.H,tilt:e.tilt,L:e.D};}
  const sw=e.or?e.or.r%2:((u.rot||0)/90)%2;const W=sw?e.D:e.W,D=sw?e.W:e.D;return {x0:e.X,y0:e.Y,z0:e.Z,x1:e.X+W,y1:e.Y+D,z1:e.Z+e.H,W,D,H:e.H};}
/* a nozzle on a part placed on site: local x runs along its width (L to R nozzles), mirrored by or.m, then turned or.r quarter turns */
const hdrOne=p=>p.id==='in'||p.id==='out';      // the single nozzle of a splitter or combiner
function portOr(u,p,e){
  const r=e.or.r*Math.PI/2,c=Math.round(Math.cos(r)),s=Math.round(Math.sin(r)),rot=(x,y)=>({x:x*c-y*s,y:x*s+y*c}),sg=e.or.m?-1:1;
  const sw=e.or.r%2,cx=e.X+(sw?e.D:e.W)/2,cy=e.Y+(sw?e.W:e.D)/2;
  if(isHdr3(u)&&!hdrOne(p)){ const o=rot(sg*(p.pos-.5)*e.W,0); if(p.fluid!=='a') return {p:{x:cx+o.x,y:cy+o.y,z:e.Z+e.H},dir:{x:0,y:0,z:1}};      // the branches sit side by side along the box: on top for pipes, on its long side for ducts
    const d=rot(0,-1),q=rot(sg*(p.pos-.5)*e.W,-e.D/2); return {p:{x:cx+q.x,y:cy+q.y,z:e.Z+e.H/2},dir:{x:d.x,y:d.y,z:0}}; }
  if(p.side==='L'||p.side==='R'){ const d=rot((p.side==='R'?1:-1)*sg,0),o=rot((p.side==='R'?1:-1)*sg*e.W/2,0);
    return {p:{x:cx+o.x,y:cy+o.y,z:e.Z+e.H*(1-p.pos)},dir:{x:d.x,y:d.y,z:0}}; }
  if(defOf(u).glyph==='acbus'&&(p.side==='T'||p.side==='B')){ const o=rot(sg*(p.pos-.5)*e.W,p.side==='T'?50:-50); return {p:{x:cx+o.x,y:cy+o.y,z:e.Z+e.H},dir:{x:0,y:0,z:1}}; }      // the wires leave an AC bus at the top, in two rows, so none has to go down and across the floor
  const o=rot(sg*(p.pos-.5)*e.W,0);
  return {p:{x:cx+o.x,y:cy+o.y,z:p.side==='T'?e.Z+e.H:e.Z},dir:{x:0,y:0,z:p.side==='T'?1:-1}};
}
function portPoint3(u,p){
  if(defOf(u).glyph==='zone'&&p.fluid==='a'){ const b=box3(u),q=portLocal(defOf(u),p,usize(u).w,usize(u).h),d=xfd(u,q.dx,q.dy);      // the air of a room comes and goes at its ceiling (a diffuser and a return grille), so a duct never drops down the room's wall
    return {p:{x:(b.x0+b.x1)/2+d.x*b.W/4,y:(b.y0+b.y1)/2+d.y*b.D/4,z:b.z1},dir:{x:0,y:0,z:1}}; }
  { const e=eff(u); if(e.or&&!e.tilt) return portOr(u,p,e); }
  const b=box3(u),q=portLocal(defOf(u),p,usize(u).w,usize(u).h),d=xfd(u,q.dx,q.dy);
  const cx=(b.x0+b.x1)/2,cy=(b.y0+b.y1)/2;
  if(isHdr3(u)&&!hdrOne(p)){ const a=p.fluid==='a',x=cx+(p.pos-.5)*b.W*(u.mir?-1:1); return a?{p:{x,y:b.y0,z:(b.z0+b.z1)/2},dir:{x:0,y:-1,z:0}}:{p:{x,y:cy,z:b.z1},dir:{x:0,y:0,z:1}}; }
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
/* ---------- pipe routing ----------
   Every pipe and wire runs with right-angle bends. The pipes are routed one after another; each takes the route with the best score:
   short, few bends, not through a part it is not connected to, never along another pipe, and never across a pipe or wire of its own kind
   (runs pass over or under each other at a different height instead). */
/* One size for each kind, whatever the flow: air ducts 250 mm (160 mm in a house), water and refrigerant pipes 40 mm, wires 16 mm across. */
const pipeRad3=f=>f==='a'?(isCom()?125:80):(f==='p'||f==='d')?8:20;   // mm
const AX=['x','y','z'];
const segAxis=(a,b)=>Math.abs(a.x-b.x)>.5?'x':Math.abs(a.y-b.y)>.5?'y':'z';
/* how two straight runs meet: 'overlap' (one along the other), 'cross' (they touch where they cross), or '' */
function segMeet(a1,a2,b1,b2,tol){
  const A=segAxis(a1,a2),B=segAxis(b1,b2),lo=(p,q,k)=>Math.min(p[k],q[k]),hi=(p,q,k)=>Math.max(p[k],q[k]);
  if(A===B){ const o=AX.filter(k=>k!==A); if(o.some(k=>Math.abs(a1[k]-b1[k])>=tol)) return '';
    return Math.min(hi(a1,a2,A),hi(b1,b2,A))-Math.max(lo(a1,a2,A),lo(b1,b2,A))>tol?'overlap':''; }
  const C=AX.find(k=>k!==A&&k!==B); if(Math.abs(a1[C]-b1[C])>=tol) return '';
  const inA=b1[A]>lo(a1,a2,A)+1&&b1[A]<hi(a1,a2,A)-1, inB=a1[B]>lo(b1,b2,B)+1&&a1[B]<hi(b1,b2,B)-1;
  return inA&&inB?'cross':'';
}
/* The score of a route has two parts. shapeCost3 is what its own shape costs (length, bends, legs out in a room, low or underground legs): quick to work out.
   routePenalty3 is what it runs into (parts, walls, other runs): slow, and never negative. So routeOne tries the routes from the cheapest shape up and
   stops as soon as the shape alone costs more than the best score so far; the route it picks is the same as when every one is scored in full. */
const len1=(a,b)=>Math.abs(b.x-a.x)+Math.abs(b.y-a.y), len3=(a,b)=>len1(a,b)+Math.abs(b.z-a.z);
const RISE3=1000;      // a pipe may come up out of the floor to a low part, up to this height
const LOW3=1900, LOWFREE3=700;   // a level run in the open below head height is in the way: 0.7 m of it is free (two parts side by side), the rest costs six times its length
function shapeCost3(pts,f,zc,W,site){
  const n=pts.length-1,extra=[]; let len=0,inner=0,open=0,high=0,bends=0,sum=0;
  for(let i=0;i<n;i++) len+=len3(pts[i],pts[i+1]);
  if(f==='a'&&zc!=null) for(let i=0;i<n;i++){ const a=pts[i],b=pts[i+1]; if(Math.abs(a.z-b.z)<.5&&a.z<zc-1) extra.push(len1(a,b)*4); }   // a duct runs along the ceiling; a leg lower down costs a lot
  if(site){ let low=0; for(let i=0;i<n;i++){ const a=pts[i],b=pts[i+1]; if(Math.abs(a.z-b.z)<.5&&a.z>=0&&a.z<LOW3&&!(W&&onAny3(W.all,a,b))) low+=len1(a,b); } if(low>LOWFREE3) extra.push((low-LOWFREE3)*6); }
  if(site) for(let i=0;i<n;i++){ const a=pts[i],b=pts[i+1],up=Math.max(a.z,b.z); if(Math.min(a.z,b.z)<0&&up>RISE3&&!(W&&onAny3(W.all,a,b))) extra.push((up-RISE3)*12); }      // out of the floor and up through the open to a high part (a VAV box, a ceiling unit): such a part is reached from the ceiling
  if(W){
    for(let i=1;i<=n;i++) if(pts[i].z<0&&pts[i-1].z<0){ const l=len1(pts[i],pts[i-1]); extra.push(l*(l>2500?1.5:.2)); }   // below the floor costs extra: a short dip under a door is fine, a long run under the floor only when the walls have no way
    for(let i=1;i<n-1;i++){ const a=pts[i],b=pts[i+1];
      if(onAny3(W.inner,a,b)) inner+=len1(a,b);   // runs inside the walls between rooms score as shorter, so pipes and wires use them too
      else if(!onAny3(W.all,a,b)) open+=len3(a,b);   // a run out in a room (not in a wall) costs three times its length: pipes come out of the wall only beside their part
      if(a.z>2000&&b.z>2000) high+=len1(a,b); } }   // runs low in the wall first, as heating pipes are laid; up over the doors only when that is shorter
  for(let i=1;i<n;i++) if(segAxis(pts[i-1],pts[i])!==segAxis(pts[i],pts[i+1])) bends++;   // only real bends count, not a point on a straight run
  const total=s=>{ extra.forEach(v=>{s+=v;}); return s+len-inner*.75+open*2+high*.2+bends*120; };
  return {total,min:total(0)};
}
const segBox3=(a,b)=>({a,b,x0:Math.min(a.x,b.x),x1:Math.max(a.x,b.x),y0:Math.min(a.y,b.y),y1:Math.max(a.y,b.y),z0:Math.min(a.z,b.z),z1:Math.max(a.z,b.z)});
const segBoxes3=pts=>{ const o=[]; for(let i=0;i<pts.length-1;i++) o.push(segBox3(pts[i],pts[i+1])); return o; };
const boxMeet3=(p,q,m)=>p.x1+m>q.x0&&q.x1>p.x0-m&&p.y1+m>q.y0&&q.y1>p.y0-m&&p.z1+m>q.z0&&q.z1>p.z0-m;
/* what a route runs into, or null as soon as that is more than `room` */
/* pipes or ducts on one nozzle are branches of one line: near that nozzle they may run together (one riser, one connection) and part further on */
const JOIN3={duct:3500,pipe:600};
function joined3(g,q,r,at,J){ return at.some(n=>['x','y'].every(k=>Math.max(g[k+'0'],q[k+'0']-r)>=n[k]-J&&Math.min(g[k+'1'],q[k+'1']+r)<=n[k]+J)); }
function routePenalty3(pts,f,obst,done,own,rad,W,room,ends){
  const sg=segBoxes3(pts),n=sg.length; let s=0,cr=0;
  for(let i=0;i<n;i++){ const g=sg[i];
    for(const bx of obst) if(boxMeet3(g,bx,0)) s+=200000;
    if(own&&i<n-1) for(const bx of own) if(boxMeet3(g,bx,0)) s+=200000;   // a run may not cut back through the body of its own part either (only the stubs at the nozzles are inside)
    if(W){ if(i) for(const bx of W.op) if(boxMeet3(g,bx,0)) s+=20000;      // a run in a wall must not go through a door or a window: it passes over or under it
      if(!onAny3(W.inner,g.a,g.b)) for(const bx of W.sol) if(boxMeet3(g,bx,0)) s+=20000; }   // a leg across a room may not go through a wall between rooms: only through a door gap
    if(s>room) return null; }
  const r0=rad||pipeRad3(f);
  for(const d of done){ const ds=d.segs||(d.segs=segBoxes3(d.pts)),m=ds.length;
    const at=ends&&d.ends?ends.filter(e=>d.ends.some(o=>o.k===e.k)):[];
    if(f==='a'&&d.f==='a'&&rad&&d.r){ const r=rad+d.r+30; for(const g of sg) for(const q of ds) if(boxMeet3(g,q,r)&&!(at.length&&joined3(g,q,r,at,JOIN3.duct))){ s+=150000; cr++; } }   // two ducts may not touch, even in the plant room: each keeps clear of the others by their own size
    else { const tol=r0+(d.r||pipeRad3(d.f))+40;
      for(let i=1;i<n-1;i++) for(let j=1;j<m-1;j++){ const g=sg[i],q=ds[j]; if(!boxMeet3(g,q,tol+1)||at.length&&joined3(g,q,tol,at,JOIN3.pipe)) continue;      // the short stubs at the nozzles may touch
        const k=segMeet(g.a,g.b,q.a,q.b,tol); if(k==='overlap'){s+=4000;cr++;} else if(k==='cross'){s+=f===d.f?3000:1500;cr++;} } }   // two runs that touch where they cross: worst between runs of the same kind
    if(s>room) return null; }
  return {s,cr};
}
/* the walls a run of this kind can hide in, with the openings and solid pieces it must keep clear of; null for ducts, which run exposed and pass through a wall where they cross it */
const _wr3={};
function wallsFor3(f){ const h=CFG.pipes3!=='exposed'&&f!=='a'&&house3(); if(!h) return null; const k=hkey3(h); if(_wr3[k]) return _wr3[k];
  const L=WDEP3.map(dp=>wallLines3(h,dp)); return _wr3[k]={...blockBoxes3(h),all:L.flat(),inner:L.flatMap(l=>l.slice(5))}; }
function onAny3(Ls,a,b){ for(const L of Ls) if(onLine3(L,a)&&onLine3(L,b)) return true; return false; }
const _bb3={};
function blockBoxes3(h){ const k=hkey3(h); if(_bb3[k]) return _bb3[k]; const R=roomWalls3(h);   // the doors and windows a run must not pass through, and the solid walls between rooms
  return _bb3[k]={op:openings3(h).map(o=>o.f==='y'?{x0:o.lo,x1:o.hi,y0:o.v-150,y1:o.v+150,z0:o.z0,z1:o.z1}:{x0:o.v-150,x1:o.v+150,y0:o.lo,y1:o.hi,z0:o.z0,z1:o.z1}),
    sol:R.pieces.map(q=>q.f==='y'?{x0:q.a,x1:q.b,y0:q.v-R.t/2+20,y1:q.v+R.t/2-20,z0:0,z1:h.H}:{x0:q.v-R.t/2+20,x1:q.v+R.t/2-20,y0:q.a,y1:q.b,z0:0,z1:h.H}).concat(R.doors.map(o=>({x0:o.lo,x1:o.hi,y0:o.v-R.t/2+20,y1:o.v+R.t/2-20,z0:o.z1,z1:h.H})).map((b,i)=>{const o=R.doors[i]; return o.f==='y'?b:{...b,x0:o.v-R.t/2+20,x1:o.v+R.t/2-20,y0:o.lo,y1:o.hi};}))}; }      // the wall above a door is solid too
/* the end of a duct in a room: a square ceiling diffuser with its cones (supply) or a louvred return grille */
function ceilingTerminal3(g,pt,ret){ const w=.6,x=pt.x*M3,y=pt.y*M3,z=pt.z*M3;
  const plate=mesh3(boxG(),mt('white'),w,w,.03); plate.position.set(x,y,z-.015); g.add(plate);
  if(ret){ for(let i=0;i<6;i++){ const s=mesh3(boxG(),mt('dkgrey'),w*.86,.012,.02); s.position.set(x,y-w*.36+i*w*.144,z-.035); g.add(s); } }
  else [.8,.55,.3].forEach((k,i)=>{ const c=mesh3(boxG(),mt(i%2?'white':'grey'),w*k,w*k,.02); c.position.set(x,y,z-.04-i*.012); g.add(c); }); }
/* the routes a pipe can choose from, cheapest shape first. They depend only on its two ends, its size and the building, so they are kept from one build
   to the next (_rc3): after an edit only the pipes whose ends moved work theirs out again. `memo` holds the whole answer while one build runs. */
const _rc3=new Map();
function routeCands3(p){
  const ua=unit(p.a.u),ub=unit(p.b.u); if(!ua||!ub) return null;
  const pa=findPort(ua,p.a.p),pb=findPort(ub,p.b.p); if(!pa||!pb) return null;
  const A=portPoint3(ua,pa),B=portPoint3(ub,pb),L=200;
  const S0={x:A.p.x+A.dir.x*L,y:A.p.y+A.dir.y*L,z:A.p.z+A.dir.z*L},S1={x:B.p.x+B.dir.x*L,y:B.p.y+B.dir.y*L,z:B.p.z+B.dir.z*L};
  const obst=S.units.filter(u=>u.id!==ua.id&&u.id!==ub.id&&!['zone','green'].includes(defOf(u).glyph)).map(u=>shrinkBox(box3(u),20));
  const walk=(steps)=>{let cur={...S0};const pts=[{...A.p},{...S0}];steps.forEach(([ax,v])=>{if(Math.abs(cur[ax]-v)>.5){cur={...cur,[ax]:v};pts.push({...cur});}});
    ['x','y','z'].forEach(ax=>{if(Math.abs(cur[ax]-S1[ax])>.5){cur={...cur,[ax]:S1[ax]};pts.push({...cur});}}); pts.push({...B.p}); return pts;};
  const rad=pipeRad3(p.f),own=[ua,ub].map(u=>shrinkBox(box3(u),20)),cands=[],W=wallsFor3(p.f); const air=p.f==='a',duct=air&&(locOf(ua)==='room'||locOf(ub)==='room')&&!(([ua,ub].some(u=>defOf(u).glyph==='trunk'))&&[ua,ub].every(u=>locOf(u)==='room')),hh0=house3(),zCeil=duct?Math.max(S0.z,S1.z,(hh0?hh0.H:Math.max(S0.z,S1.z)+800)-rad-100):null;
  const ends=[{k:p.a.u+'|'+pa.id,x:A.p.x,y:A.p.y},{k:p.b.u+'|'+pb.id,x:B.p.x,y:B.p.y}];
  const key=JSON.stringify([A,B,p.f,rad,zCeil,hh0&&hkey3(hh0),!!W]),kept=_rc3.get(p.id); if(!_quick3&&kept&&kept.key===key) return {list:kept.list,obst,own,rad,W,ends};
  let hs=!air&&CFG.pipes3!=='exposed'&&hh0,hc=hs?hiddenCands(hs,A,B,S0,S1):[]; if(!hc.length) hs=false;
  if(hs) hc.forEach(c=>cands.push(c));   // in the walls: across to the nearest wall, along inside the walls, out beside the other part
  else [['x','y','z'],['x','z','y'],['y','x','z'],['y','z','x'],['z','x','y'],['z','y','x']].forEach(o=>cands.push(walk(o.map(ax=>[ax,S1[ax]]))));
  /* underground: drop below the floor beside the nozzle, run under everything in the way and come up beside the other part. It is the way out when a part
     or another system stands between a part and the wall; a wall run, when one is clear, still scores better. */
  if(air){ const slot=2*rad+80,hz=v=>Math.abs(v)>.5,so=(A_,k)=>({x:A_.p.x+A_.dir.x*(200+k*slot),y:A_.p.y+A_.dir.y*(200+k*slot),z:A_.p.z+A_.dir.z*200}),
      zs=duct?[0,1,2].map(k=>Math.max(S0.z,S1.z,zCeil-k*slot)):[S0.z,S1.z,Math.max(S0.z,S1.z)+slot,Math.max(S0.z,S1.z)+2*slot,Math.min(S0.z,S1.z)+slot];
    if(!duct&&hh0&&Math.max(S0.z,S1.z)<hh0.H) [0,1,2].forEach(k=>{ const z=hh0.H-rad-100-k*slot; if(z>Math.max(S0.z,S1.z)) zs.push(z); });      // between two parts in the plant room: under the ceiling, not across the floor
    const side=(q,m)=>hz(q.dir.x)?['y',q.p.y+m*slot]:['x',q.p.x+m*slot];
    if(!_quick3) [0,1,-1].forEach(m0=>[0,1,-1].forEach(m1=>{ if(!m0&&!m1||m0&&Math.abs(A.dir.z)>.5||m1&&Math.abs(B.dir.z)>.5) return;      // or step aside before it goes up, when another duct is right above it
      const s1=m1?side(B,m1):null,T1={x:S1.x,y:S1.y}; if(s1) T1[s1[0]]=s1[1];
      zs.forEach(z=>[0,1,-1,2,-2].forEach(l=>[['x','y'],['y','x']].forEach(([a,b])=>{ const st=[]; if(m0) st.push(side(A,m0)); st.push(['z',z],[a,T1[a]+l*slot],[b,T1[b]],[a,T1[a]],['z',S1.z]); cands.push(walk(st)); }))); }));
    const ks=_quick3?[0]:[0,1,2]; ks.forEach(k0=>ks.forEach(k1=>{ if((k0&&!(hz(A.dir.x)||hz(A.dir.y)))||(k1&&!(hz(B.dir.x)||hz(B.dir.y)))) return;      // a duct may stand off further from its nozzle before it turns, so two ducts at one part leave in different lanes
      const E0=so(A,k0),E1=so(B,k1),ax0=hz(A.dir.x)?'x':'y',ax1=hz(B.dir.x)?'x':'y';
      zs.forEach(z=>(_quick3?[0]:[0,1,-1,2,-2,3,-3]).forEach(l=>{ const st=[]; if(k0) st.push([ax0,E0[ax0]]); st.push(['z',z]);
        [['x','y'],['y','x']].forEach(([a,b])=>{ const t=st.slice(); t.push([a,E1[a]+l*slot],[b,E1[b]],[a,E1[a]],['z',S1.z]); cands.push(walk(t)); }); })); })); }
  if(duct){ const slot=2*rad+80,lanes=[0]; for(let k=1;k<=(_quick3?1:4);k++) lanes.push(slot*k,-slot*k);   // a duct goes up to the ceiling beside its part, runs there (each duct in its own lane and height) and comes down beside the other part
    (_quick3?[0]:[0,1,2]).forEach(k=>{ const z=Math.max(S0.z,S1.z,zCeil-k*slot); [['x','y'],['y','x']].forEach(([a,b])=>lanes.forEach(l=>cands.push(walk([['z',z],[a,S1[a]+l],[b,S1[b]],[a,S1[a]],['z',S1.z]]))));
      cands.push(walk([['z',z],['x',S1.x],['y',S1.y],['z',S1.z]]),walk([['z',z],['y',S1.y],['x',S1.x],['z',S1.z]])); }); }
  if(!air){ const ug=-400,lanes=[0,150,-150,300,-300]; [['x','y'],['y','x']].forEach(([a,b])=>lanes.forEach(l=>{ cands.push(walk([['z',ug],[a,S1[a]+l],[b,S1[b]],[a,S1[a]],['z',S1.z]])); }));
    cands.push(walk([['z',ug],['x',S1.x],['y',S1.y],['z',S1.z]]),walk([['z',ug],['y',S1.y],['x',S1.x],['z',S1.z]])); }
  /* pipes and wires in the open: up beside the part, along under the ceiling, down beside the other part */
  if(!air&&hh0&&Math.max(S0.z,S1.z)<hh0.H) [0,1,2].forEach(k=>{ const z=hh0.H-250-150*k; [['x','y'],['y','x']].forEach(([a,b])=>(_quick3?[0]:[0,150,-150,300,-300]).forEach(l=>cands.push(walk([['z',z],[a,S1[a]+l],[b,S1[b]],[a,S1[a]],['z',S1.z]])))); });
  /* or step aside first, clear of the parts beside and above it, then go up */
  if(!air&&!hs&&hh0&&!_quick3) [hh0.H-250,hh0.H-400,S1.z].forEach(z=>{ if(z<=S0.z+500) return; [['x','y'],['y','x']].forEach(([a,b])=>[300,-300,600,-600,900,-900,1200,-1200].forEach(k=>{ cands.push(walk([[a,S0[a]+k],['z',z],[b,S1[b]],[a,S1[a]],['z',S1.z]]),walk([[a,S0[a]+k],['z',z],[a,S1[a]],[b,S1[b]],['z',S1.z]])); })); });
  /* other routes: run at another height, and/or in another lane beside the direct line */
  if(!hs){ const zMin=Math.min(S0.z,S1.z)<0?Math.min(S0.z,S1.z):60,zTop=Math.max(S0.z,S1.z),zs=[S0.z,S1.z];
  for(let k=1;k<=6;k++){zs.push(zTop+150*k); const z=Math.min(S0.z,S1.z)-150*k; if(z>=zMin&&k<=3)zs.push(z);}
  [['x','y'],['y','x']].forEach(([a,b])=>{ const lanes=[S0[a],S1[a]]; for(let k=1;k<=3;k++)[S0[a],S1[a]].forEach(v=>lanes.push(v+150*k,v-150*k));
    zs.forEach(z=>lanes.forEach(l=>cands.push(walk([['z',z],[a,l],[b,S1[b]],[a,S1[a]],['z',S1.z]]))));}); }
  const list=cands.map((c,i)=>{ const q=[]; c.forEach(pt=>{const l=q[q.length-1];if(l&&Math.abs(l.x-pt.x)<.5&&Math.abs(l.y-pt.y)<.5&&Math.abs(l.z-pt.z)<.5)return;q.push(pt);}); return {q,i,c:shapeCost3(q,p.f,zCeil,W,!!hh0)}; }).sort((a,b)=>a.c.min-b.c.min);
  if(!_quick3) _rc3.set(p.id,{key,list});
  return {list,obst,own,rad,W,ends};
}
function routeOne(p,done,memo){
  const C=memo&&memo.has(p.id)?memo.get(p.id):routeCands3(p); if(memo) memo.set(p.id,C); if(!C) return null;
  let best=null,bs=1e18,bc=0; const eps=.01;      // eps: far above rounding, far below any real difference
  for(const {q,i,c} of C.list){ if(c.min>bs+eps) break;
    const r=routePenalty3(q,p.f,C.obst,done,C.own,C.rad,C.W,bs-c.min+eps,C.ends); if(!r) continue;
    const s=c.total(r.s); if(s<bs||(s===bs&&i<best.i)){bs=s;best={q,i};bc=r.cr;} }      // equal scores: the first one listed
  return best?{f:p.f,pts:best.q,cr:bc,r:C.rad,ends:C.ends}:null;
}
/* runs in the walls (site placement): a pipe or cable leaves its part, goes across to the nearest wall, runs inside the walls
   (outer walls and the plant-room wall) at one height, and comes out again beside the other part; the part inside a wall shows see-through */
const WDEP3=[0,85,-85];   // depths inside a wall (it is 250 mm thick), so a riser and a run in the same wall pass each other
/* the walls between rooms, fixed by the building's size: a hall wall across the front strip (35 % of the depth) with a door in each room, and a divider that keeps clear of the entrance door
   (reception beside the door, the meeting room next to it). A piece is a straight run: f = 'y' runs along x at y = v, f = 'x' runs along y at x = v, from a to b. */
/* the rooms of a house: bedroom, hall (with the front door) and bathroom at the front, living room and kitchen at the back; bathroom and kitchen lie against the plant room, so their pipes are short.
   clear: the free floor of a room between its walls. The doors: hall to living room, bedroom and bathroom, living room to kitchen. */
function houseWalls3(h){ const wl=SITE.wall,t=200,k=t/2,x0=wl,xe=h.W-h.Wp-2*wl,ox1=xe-wl,y0=wl,y1=h.D-wl,hy=Math.round(y0+(y1-y0)*.44),xb=xe-2300,xa=xb-2000,xk=xe-3100;
  const pieces=[],doors=[],wall=(f,v,a,b,lo,hi)=>{ pieces.push({f,v,a,b:lo},{f,v,a:hi,b}); doors.push({f,v,lo,hi,z0:0,z1:2050}); };
  wall('y',hy,x0,ox1,xa+150,xa+1050); wall('x',xa,y0,hy+k,hy-1300,hy-400); wall('x',xb,y0,hy+k,hy-1300,hy-400); wall('x',xk,hy-k,y1,hy+1400,hy+2300);
  const room=(key,a,b,c,d)=>({key,name:ROOMH3[key],x0:a,x1:b,y0:c,y1:d,clear:{x0:a===x0?a:a+k,x1:b===xe?b:b-k,y0:c===y0?c:c+k,y1:d===y1?d:d-k}});
  return {t,pieces,doors,kit:null,rooms:[room('meeting',x0,xa,y0,hy),room('reception',xa,xb,y0,hy),room('bath',xb,xe,y0,hy),room('office',x0,xk,hy,y1),room('kitchen',xk,xe,hy,y1)]}; }
function houseOpenings3(h){ const wl=SITE.wall,R=houseWalls3(h),out=[...R.doors],of=k=>R.rooms.find(r=>r.key===k).clear,L=of('office'),K=of('kitchen'),B=of('meeting'),H=of('reception'),W=of('bath');
  const hole=(f,v,m,w,z0,z1,o)=>out.push({f,v,lo:m-w/2,hi:m+w/2,z0,z1,...o}),mid=(a,b)=>(a+b)/2,front=wl/2,back=h.D-wl/2;
  hole('y',front,mid(H.x0,H.x1),1000,0,2100,{entry:1}); hole('y',front,mid(B.x0,B.x1),1800,900,2200); hole('y',front,mid(W.x0,W.x1),700,1500,2200);
  [1,3].forEach(i=>hole('y',back,L.x0+(L.x1-L.x0)*i/4,1600,900,2200)); hole('y',back,mid(K.x0,K.x1),1300,1100,2200);
  hole('x',wl/2,mid(L.y0,L.y1),1600,900,2200); hole('x',wl/2,mid(B.y0,B.y1),1200,900,2200);
  return out; }
function roomWalls3(h){ if(!h.com) return houseWalls3(h); const wl=SITE.wall,t=200,ox0=wl,ox1=h.W-h.Wp-3*wl,oy0=wl,oy1=h.D-wl,xc=(ox0+ox1)/2,hy=Math.round(oy0+(oy1-oy0)*.35);
  const xd=xc+1500<=ox1-3000?xc+2600:xc-1500>=ox0+3000?xc-2600:null,pieces=[],rooms=[];
  const doors=[],hall=(a,b)=>{const m=(a+b)/2,g=Math.min(500,(b-a)/2-200); pieces.push({f:'y',v:hy,a,b:m-g},{f:'y',v:hy,a:m+g,b}); doors.push({f:'y',v:hy,lo:m-g,hi:m+g,z0:0,z1:2100});};   // a hall-wall run with a 1 m door in the middle
  if(xd!=null){ hall(ox0,xd); hall(xd,ox1); pieces.push({f:'x',v:xd,a:oy0,b:hy+t/2});
    const west=xc<xd; rooms.push({name:west?'Reception':'Meeting room',x0:ox0,x1:xd,y0:oy0,y1:hy},{name:west?'Meeting room':'Reception',x0:xd,x1:ox1,y0:oy0,y1:hy}); }
  else { hall(ox0,ox1); rooms.push({name:'Reception',x0:ox0,x1:ox1,y0:oy0,y1:hy}); }
  rooms.push({name:'Open office',x0:ox0,x1:ox1,y0:hy,y1:oy1});
  /* the kitchen: the back corner of the open office beside the plant room, so its ducts are short; its side wall falls between two windows */
  let kit=null; if(h.kit){ const n=Math.max(1,Math.floor((ox1-3600-550)/2400)),x=550+n*2400,y=Math.max(hy+2000,oy1-5000),m=(x+ox1)/2; kit={x,y};
    pieces.push({f:'y',v:y,a:x-t/2,b:m-500,kit:1},{f:'y',v:y,a:m+500,b:ox1,kit:1},{f:'x',v:x,a:y+t/2,b:oy1,kit:1}); doors.push({f:'y',v:y,lo:m-500,hi:m+500,z0:0,z1:2100});
    rooms[rooms.length-1].lx=(ox0+x)/2; rooms.push({name:'Kitchen',x0:x,x1:ox1,y0:y,y1:oy1}); }
  return {t,pieces,rooms,doors,kit}; }
/* every opening a run cannot pass through: the doors between rooms, the entrance door and the windows (the same sizes as drawn in drawHouse) */
const _op3={}; const openings3=h=>_op3[hkey3(h)]||(_op3[hkey3(h)]=openings3_(h));
function openings3_(h){ if(!h.com) return houseOpenings3(h); const wl=SITE.wall,lw=h.W-h.Wp-3*wl,xc=(wl+lw)/2,out=[...roomWalls3(h).doors],zw0=h.H/2+200-800,zw1=h.H/2+200+800;
  out.push({f:'y',v:wl/2,lo:xc-900,hi:xc+900,z0:0,z1:2400});
  [wl/2,h.D-wl/2].forEach((v,k)=>{for(let x=wl+600;x+1800<lw;x+=2400){ if(k===0&&Math.abs(x+900-xc)<1900) continue; out.push({f:'y',v,lo:x,hi:x+1800,z0:zw0,z1:zw1}); }});
  for(let y=wl+1200;y+1800<h.D-wl;y+=2400) out.push({f:'x',v:wl/2,lo:y,hi:y+1800,z0:zw0,z1:zw1});
  return out; }
const _wl3={}; const hkey3=h=>h.W+'|'+h.D+'|'+h.Wp+'|'+h.H+(h.kit?'|k':'')+(h.com?'':'|house');   // the walls depend only on the building's size and whether it has a kitchen: worked out once for each
function wallLines3(h,d=0){ const k=hkey3(h)+'|'+d; return _wl3[k]||(_wl3[k]=wallLines3_(h,d)); }
function wallLines3_(h,d=0){ const wl=SITE.wall,x0=wl/2+d,x1=h.W-wl/2-d,y0=wl/2+d,y1=h.D-wl/2-d,xp=h.W-wl*1.5-h.Wp+d;
  const ox1=h.W-h.Wp-3*wl,G={}; roomWalls3(h).pieces.forEach(q=>{const k=q.f+q.v,g=G[k]||(G[k]={f:q.f,v:q.v+d,lo:1e9,hi:-1e9,inner:true}); g.lo=Math.min(g.lo,q.a<=wl+1?wl/2+d:q.kit&&q.f==='x'?q.a-200:q.a); g.hi=Math.max(g.hi,q.f==='y'&&q.b>=ox1-1?xp:q.f==='x'&&q.b>=h.D-wl-1?y1:q.b);});   // one line per wall (door gaps stay on it: a run passes over or under them); ends reach the outer walls
  const inner=Object.values(G);   // the fixed walls between rooms: runs may follow them too, ending in the outer walls
  return [{f:'y',v:y0,lo:x0,hi:x1},{f:'y',v:y1,lo:x0,hi:x1},{f:'x',v:x0,lo:y0,hi:y1},{f:'x',v:x1,lo:y0,hi:y1},{f:'x',v:xp,lo:y0,hi:y1},...inner]; }
const onLine3=(L,q)=>{const o=L.f==='x'?'y':'x';return Math.abs(q[L.f]-L.v)<1&&q[o]>=L.lo-1&&q[o]<=L.hi+1;};
function wallSnap3(h,q,slide,nth,dp){   // the nth-nearest wall to q (0 = nearest), the point slid along it
  return wallLines3(h,dp).map(L=>{const o=L.f==='x'?'y':'x',t=Math.max(L.lo,Math.min(L.hi,q[o]+(slide||0))),c={[L.f]:L.v,[o]:t};return {c,d:Math.hypot(c.x-q.x,c.y-q.y)};}).sort((a,b)=>a.d-b.d)[nth||0].c; }
const _wp3=new Map();   // paths already found: most pipes stay where they are from one build to the next
function wallPath3(h,p,q,dp){ const k=[hkey3(h),dp,p.x,p.y,q.x,q.y].join('|'); let r=_wp3.get(k); if(r===undefined){ if(_wp3.size>20000)_wp3.clear(); _wp3.set(k,r=wallPath3_(h,p,q,dp)); } return r; }
function wallPath3_(h,p,q,dp){   // shortest way from p to q along the wall lines (both lie on them)
  const Ls=wallLines3(h,dp),nodes=[p,q]; Ls.forEach(L=>{const o=L.f==='x'?'y':'x';[L.lo,L.hi].forEach(t=>nodes.push({[L.f]:L.v,[o]:t}));});
  Ls.forEach((L,i)=>Ls.forEach((M,j)=>{if(j<=i||L.f===M.f)return;const c={[L.f]:L.v,[M.f]:M.v};if(onLine3(L,c)&&onLine3(M,c))nodes.push(c);}));
  const adj=nodes.map(()=>[]); Ls.forEach(L=>{const o=L.f==='x'?'y':'x',on=nodes.map((n,i)=>i).filter(i=>onLine3(L,nodes[i])).sort((a,b)=>nodes[a][o]-nodes[b][o]);
    for(let k=0;k<on.length-1;k++){const a=on[k],b=on[k+1],w=Math.abs(nodes[a][o]-nodes[b][o]);const wt=w*(L.inner?.3:1);adj[a].push([b,wt]);adj[b].push([a,wt]);}});
  const dist=nodes.map(()=>1e18),prev=nodes.map(()=>-1),done=new Set(); dist[0]=0;
  for(;;){let u=-1;dist.forEach((d,i)=>{if(!done.has(i)&&d<1e18&&(u<0||d<dist[u]))u=i;}); if(u<0||u===1)break; done.add(u); adj[u].forEach(([v,w])=>{if(dist[u]+w<dist[v]){dist[v]=dist[u]+w;prev[v]=u;}});}
  if(dist[1]>=1e18) return null; const out=[]; for(let i=1;i>=0;i=prev[i]){out.unshift(nodes[i]); if(i===0)break;} return out; }
/* a run along a wall at a low height that meets a door: only that part dips below the floor, and the run comes back up in the wall after it */
function dipUnder3(h,a,b){ if(a.z!==b.z||a.z<0) return []; const ax=Math.abs(a.x-b.x)>.5?'x':Math.abs(a.y-b.y)>.5?'y':null; if(!ax) return [];
  const f=ax==='x'?'y':'x',lo=Math.min(a[ax],b[ax]),hi=Math.max(a[ax],b[ax]),dir=b[ax]>a[ax]?1:-1,out=[];
  openings3(h).filter(o=>o.f===f&&Math.abs(o.v-a[f])<200&&o.z0<=0&&a.z<o.z1&&o.hi>lo&&o.lo<hi).sort((p,q)=>dir*(p.lo-q.lo)).forEach(o=>{
    const e0=dir>0?o.lo-150:o.hi+150,e1=dir>0?o.hi+150:o.lo-150; if((e0-lo)*(e0-hi)>0||(e1-lo)*(e1-hi)>0) return;   // the opening must lie inside the run
    out.push({...a,[ax]:e0},{...a,[ax]:e0,z:-400},{...a,[ax]:e1,z:-400},{...a,[ax]:e1}); });
  return out; }
let _quick3=false;   // while a part is dragged its pipes choose from a short list of routes; the full search runs when it is let go
function hiddenCands(h,A,B,S0,S1){
  const out=[],zs=[]; for(let k=0;k<3;k++){zs.push(h.H-250-200*k,250+200*k);} zs.push(-400);   // run heights: under the ceiling or just above the skirting
  const offs=[[0,0]]; if(!_quick3) [150,-150,300,-300].forEach(o=>offs.push([o,0],[0,o]));   // slide where it enters the wall, so two never share a chase
  (_quick3?[0]:WDEP3).forEach(dp=>[[0,0],[1,0],[0,1],[1,1],[2,0],[0,2],[2,1],[1,2],[2,2],[3,3]].slice(0,_quick3?4:10).forEach(([n0,n1])=>offs.forEach(([o0,o1])=>{ const r0=wallSnap3(h,S0,o0,n0,dp),r1=wallSnap3(h,S1,o1,n1,dp),path=wallPath3(h,r0,r1,dp); if(!path) return;
    const far=(s,r)=>len1(s,r)>LOWFREE3,mid=(s,r)=>Math.abs(r.x-s.x)<Math.abs(r.y-s.y)?{x:r.x,y:s.y}:{x:s.x,y:r.y},f0=far(S0,r0),f1=far(S1,r1);
    zs.forEach((z,i)=>{ const over=z>LOW3||z<0?z:h.H-250-100*i,under=(q,s)=>q.dir.z<-.5&&s.z>LOW3,z0=f0&&!under(A,S0)?over:S0.z,z1=f1&&!under(B,S1)?over:S1.z,pts=[{...A.p},{...S0},{x:S0.x,y:S0.y,z:z0},{...(f0?mid(S0,r0):{x:r0.x,y:S0.y}),z:z0},{x:r0.x,y:r0.y,z:z0},{x:r0.x,y:r0.y,z}];   // across to the wall in two straight legs; when the wall is far, first up (to the run's own height, or under the ceiling for a run low in the wall), so nothing crosses the floor, then aside to its own lane. A nozzle under a part that hangs high (a VAV box) is reached at its own height: from above the part itself is in the way
      path.slice(1).forEach(n=>{ dipUnder3(h,pts[pts.length-1],{x:n.x,y:n.y,z}).forEach(q=>pts.push(q)); pts.push({x:n.x,y:n.y,z}); });
      pts.push({x:r1.x,y:r1.y,z:z1},{...(f1?mid(S1,r1):{x:r1.x,y:S1.y}),z:z1},{x:S1.x,y:S1.y,z:z1},{...S1},{...B.p}); out.push(pts); }); })));
  return out;
}
/* is this piece of a route inside a wall */
function segHidden3(a,b){ const W=wallsFor3(); return !!W&&onAny3(W.all,a,b); }
let _routes3=null;
function routeAll3D(){ const k=[_wb3,_site3]; _wb3=_wb3||worldBounds(); _site3=_site3||siteLayout(); try{ return routeAll3D_(); } finally{ [_wb3,_site3]=k; } }   // the layout is worked out once, not for every box
function routeAll3D_(){ const res=[],out={},memo=new Map(); let cr=0; const ids=new Set(S.pipes.map(p=>p.id)); [..._rc3.keys()].forEach(id=>{if(!ids.has(id))_rc3.delete(id);}); S.pipes.forEach(p=>res.push(routeOne(p,res.filter(Boolean),memo)));
  for(let pass=0;pass<2&&res.some(r=>r&&r.cr);pass++) S.pipes.forEach((p,i)=>{ const r0=res[i]; if(!r0||!(r0.cr||p.f==='a')) return;      // a pipe routed early could not know about the ones after it: when something touches, route again with all the others in place (ducts all of them, as a duct may be the one in the way)
    const r=routeOne(p,res.filter((x,j)=>x&&j!==i),memo); if(r&&r.cr<=r0.cr) res[i]=r; });
  res.forEach((r,i)=>{ if(r){out[S.pipes[i].id]=r.pts; cr+=routePenalty3(r.pts,r.f,[],res.slice(0,i).filter(Boolean),null,r.r,null,Infinity,r.ends).cr;} }); out._cross=cr; out._res=new Map(S.pipes.map((p,i)=>[p.id,res[i]]).filter(q=>q[1])); return out; }      // each touching pair is counted once
const routes3=()=>_routes3||routeAll3D();
function pipePath3D(p){ return routes3()[p.id]||[]; }
function pipeLen3D(p){const pts=pipePath3D(p);let l=0;for(let i=0;i<pts.length-1;i++)l+=Math.abs(pts[i+1].x-pts[i].x)+Math.abs(pts[i+1].y-pts[i].y)+Math.abs(pts[i+1].z-pts[i].z);return l;}
/* clashes: two parts that overlap, or a pipe that cuts through a part it is not connected to */
function findClashes(){
  const res={units:new Set(),n:0}; const soft=u=>['zone','green'].includes(defOf(u).glyph);
  for(let i=0;i<S.units.length;i++)for(let j=i+1;j<S.units.length;j++){const a=box3(S.units[i]),b=box3(S.units[j]);
    if(Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0)>1&&Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0)>1&&Math.min(a.z1,b.z1)-Math.max(a.z0,b.z0)>1&&!soft(S.units[i])&&!soft(S.units[j])){res.units.add(S.units[i].id);res.units.add(S.units[j].id);res.n++;}}
  S.pipes.forEach(p=>{const pts=pipePath3D(p);S.units.forEach(u=>{if(u.id===p.a.u||u.id===p.b.u||soft(u))return;const bx=shrinkBox(box3(u),20);for(let i=0;i<pts.length-1;i++){if(segHitsBox(pts[i],pts[i+1],bx)){res.units.add(u.id);res.n++;break;}}});});
  return res;
}
/* ---------- areas: each part should stay in its location (plant room, living space, outdoors, roof, underground) ---------- */
function areaMsg(u){
  const h=house3(); if(!h) return ''; const b=box3(u),L=locOf(u),wl=SITE.wall,t=5;
  const inside=(x0,x1,y0,y1,z0,z1)=>b.x0>=x0-t&&b.x1<=x1+t&&b.y0>=y0-t&&b.y1<=y1+t&&b.z0>=z0-t&&b.z1<=z1+t;
  const inHouse=Math.min(b.x1,h.W)-Math.max(b.x0,0)>t&&Math.min(b.y1,h.D)-Math.max(b.y0,0)>t&&b.z0<h.ridge;
  if(L==='plant') return inside(h.W-wl-h.Wp,h.W-wl,wl,h.D-wl,0,h.H)?'':'is outside the plant room';
  if(L==='room') return inside(wl,h.W-2*wl-h.Wp,wl,h.D-wl,0,h.H)?'':'is outside the living space';
  if(L==='outdoor') return b.z0<-t?'is below ground':inHouse?'is inside the building':'';
  if(L==='roof') return b.x0>=-t&&b.x1<=h.W+t&&b.y0>=-t&&b.y1<=h.D+t&&b.z0>=h.H-50?'':'is not on the roof';
  if(L==='buried') return b.z1<=t?'':'is above ground';
  return '';
}
function warnArea(u){ const m=areaMsg(u); if(m) toast(`${u.name} ${m} (its location is ${LOC3[locOf(u)]}). Move it back, or change its Location in Inspect.`); }

/* separate units that overlap in 3D */
function tidy3D(){
  const us=S.units.map(u=>{const e=eff(u);u.X=e.X;u.Y=e.Y;u.Z=e.Z;return {u,e};});
  for(let it=0;it<30;it++){let moved=false;
    for(let i=0;i<us.length;i++)for(let j=i+1;j<us.length;j++){const a=box3(us[i].u),b=box3(us[j].u);
      const ox=Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0),oy=Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0),oz=Math.min(a.z1,b.z1)-Math.max(a.z0,b.z0);
      if(ox>0&&oy>0&&oz>0){us[j].u.Y+=oy+100;moved=true;}}
    if(!moved)break;}
  us.forEach(({u})=>{u.X=Math.round(u.X/50)*50;u.Y=Math.round(u.Y/50)*50;});
  if(CFG.mode3d==='concept') CFG.mode3d='site';
}

/* ---------- three.js loading ---------- */
/* three.js, its thick-line addon and three-mesh-bvh are ES modules (the import map in index.html names the versions), fetched together and
   gathered into one THREE object for these plain scripts. */
let _threeP=null;
function loadThree(){
  if(typeof THREE!=='undefined') return Promise.resolve(true);
  return _threeP||(_threeP=Promise.all(['three','three/addons/lines/LineSegments2.js','three/addons/lines/LineSegmentsGeometry.js','three/addons/lines/LineMaterial.js','three-mesh-bvh'].map(m=>import(m))).then(([T,a,b,c,bvh])=>{
    T.ColorManagement.enabled=false;   // colours go to the screen as written, as the app's materials and textures were chosen
    T.BufferGeometry.prototype.computeBoundsTree=bvh.computeBoundsTree; T.BufferGeometry.prototype.disposeBoundsTree=bvh.disposeBoundsTree;
    T.ShaderChunk.lights_fragment_end=T.ShaderChunk.lights_fragment_end.replace('defined( RE_IndirectSpecular )','0');   // newer releases let metals mirror the ambient light, which washes out pipes and ducts; without it they look as they did
    const sp=new T.Sphere();
    T.Mesh.prototype.raycast=function(rc,hits){ const g=this.geometry; if(!g.boundingSphere) g.computeBoundingSphere();      // most meshes are missed by a mile: test the sphere round them first, then the BVH (or the triangles of a simple shape)
      if(rc.ray.intersectsSphere(sp.copy(g.boundingSphere).applyMatrix4(this.matrixWorld))) bvh.acceleratedRaycast.call(this,rc,hits); };
    window.THREE={...T,LineSegments2:a.LineSegments2,LineSegmentsGeometry:b.LineSegmentsGeometry,LineMaterial:c.LineMaterial}; return true; }).catch(()=>{_threeP=null;return false;}));
}

/* background of the 3D view (Show menu): colour, grid lines, dimension lines; dark ones switch the labels to light text */
const BG3={light:{c:0xfbfaf6,g1:0xcccccc,g2:0xe3e3e3,d:0x111111},white:{c:0xffffff,g1:0xd4d4d4,g2:0xececec,d:0x111111},grey:{c:0xb7bcc3,g1:0x989ea6,g2:0xa8adb4,d:0x111111},
  sky:{c:0xcfe2f1,g1:0xa9c2d6,g2:0xbcd2e4,d:0x111111},dark:{c:0x1d2229,g1:0x3d4550,g2:0x2c333c,d:0xe5e7eb},black:{c:0x07080a,g1:0x2a2f36,g2:0x171a1f,d:0xe5e7eb}};
const bg3=()=>BG3[CFG.bg3]||BG3.light;
function applyBg3(){ if(!T3) return; const b=bg3(); T3.renderer.setClearColor(b.c,1); const v=$('#v3'); v.style.background='#'+b.c.toString(16).padStart(6,'0'); v.classList.toggle('dark3',b.d!==0x111111); }
function init3D(){
  if(T3) return; if(typeof THREE==='undefined'){ $('#st3').textContent='three.js could not be loaded (no network?).'; return; }
  const host=$('#gl'); const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2)); renderer.setClearColor(0xfbfaf6,1); host.appendChild(renderer.domElement);
  renderer.outputColorSpace=THREE.LinearSRGBColorSpace;
  const scene=new THREE.Scene(); const PI=Math.PI;   // light intensities are in physical units: a factor π on the old ones
  scene.add(new THREE.HemisphereLight(0xffffff,0xb8b2a6,.75*PI)); scene.add(new THREE.AmbientLight(0xffffff,.18*PI));
  const dl=new THREE.DirectionalLight(0xffffff,.85*PI); dl.position.set(-.35,-.55,.76); scene.add(dl);   // the sun: only its direction counts
  const fill=new THREE.DirectionalLight(0xffffff,.25*PI); fill.position.set(6,8,4); scene.add(fill);
  const persp=new THREE.PerspectiveCamera(35,1,.05,500),ortho=new THREE.OrthographicCamera(-1,1,1,-1,-500,500);
  persp.up.set(0,0,1);ortho.up.set(0,0,1);
  T3={renderer,scene,persp,ortho,cam:persp,tgt:new THREE.Vector3(3,1,1),az:-Math.PI/4,el:Math.PI/6.2,dist:14,g:null,labels:[],pick:[],clash:null,off:new Map(),outW:2,ortho_on:false,drag:null,
    unitR:new Map(),pipeR:new Map(),inst:new Map(),instG:new THREE.Group(),L:{},show:{},flows:[],ms:0,mv:null,ft:null};   // unitR, pipeR: the 3D objects of each part and pipe by id; inst: the instanced pipe pieces; L: the groups the Show menu switches
  const el=renderer.domElement; const ray=ray3(); const ndc=new THREE.Vector2();
  const setNDC=e=>{const r=el.getBoundingClientRect();ndc.set(((e.clientX-r.left)/r.width)*2-1,-((e.clientY-r.top)/r.height)*2+1);ray.setFromCamera(ndc,T3.cam);};
  el.addEventListener('contextmenu',e=>e.preventDefault());
  const PT=new Map(),gap=()=>{const [a,b]=[...PT.values()];return Math.hypot(a.x-b.x,a.y-b.y)||1;};   // touch: two fingers pinch to zoom
  el.addEventListener('pointerdown',e=>{el.setPointerCapture(e.pointerId);PT.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(PT.size===2){T3.drag={kind:'pinch',g0:gap(),d0:T3.dist};return;} setNDC(e);
    const hits=ray.intersectObjects(T3.pick,false);
    if(hits.length&&e.button===0&&!e.shiftKey){const uid=hits[0].object.userData.uid;selectUnit(uid);renderSelection();
      if(CFG.mode3d!=='concept'){const u=unit(uid),ef=held3(()=>eff(u));
        const plane=new THREE.Plane(new THREE.Vector3(0,0,1),-ef.Z*M3);const pt=new THREE.Vector3();ray.ray.intersectPlane(plane,pt);
        T3.drag={kind:'unit',u,start:pt.clone(),o:{X:ef.X,Y:ef.Y,Z:ef.Z},plane,x:e.clientX,y:e.clientY,moved:false};}
      else T3.drag={kind:'none'}; select3(); return; }
    T3.drag={kind:(e.button===2||e.shiftKey)?'pan':'orbit',x:e.clientX,y:e.clientY,az:T3.az,el:T3.el,tgt:T3.tgt.clone(),moved:false};
  });
  el.addEventListener('pointermove',e=>{if(PT.has(e.pointerId))PT.set(e.pointerId,{x:e.clientX,y:e.clientY});const d=T3.drag;
    if(!d){ if(e.pointerType==='touch') return; setNDC(e); const h=ray.intersectObjects(T3.pick,false),id=h.length?h[0].object.userData.uid:null;   // hover: show that part's name
      el.style.cursor=id||pipeAt3(ray)?'pointer':''; if(id!==T3.hover){T3.hover=id;T3.needs=true;} return; }
    if(d.kind==='pinch'){if(PT.size===2){zoom3(d.d0*d.g0/gap());}return;}
    if(d.kind==='orbit'){const dx=e.clientX-d.x,dy=e.clientY-d.y;T3.az=d.az-dx*.008;T3.el=Math.max(-1.5,Math.min(1.5,d.el+dy*.008));d.moved=true;}
    else if(d.kind==='pan'){const dx=e.clientX-d.x,dy=e.clientY-d.y;const sc=T3.dist*.0016;const cam=T3.cam;const right=new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld,0),up=new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld,1);T3.tgt.copy(d.tgt).addScaledVector(right,-dx*sc).addScaledVector(up,dy*sc);d.moved=true;}
    else if(d.kind==='unit'){const u=d.u,n={...d.o}; if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<3) return;   // a click that shakes a little is not a drag
      if(e.altKey) n.Z=Math.max(zMin3(u),snapMM(d.o.Z+(d.y-e.clientY)*T3.dist*.0016/M3));
      else{setNDC(e);const pt=new THREE.Vector3();if(!ray.ray.intersectPlane(d.plane,pt)) return; n.X=snapMM(d.o.X+(pt.x-d.start.x)/M3);n.Y=snapMM(d.o.Y+(pt.y-d.start.y)/M3);}
      if(d.moved&&u.X===n.X&&u.Y===n.Y&&u.Z===n.Z) return;
      Object.assign(u,n);d.moved=true;moveUnit3(u);}   // a dragged unit keeps its own position from now on
    T3.needs=true;});
  el.addEventListener('pointerleave',()=>{if(T3.hover){T3.hover=null;el.style.cursor='';T3.needs=true;}});
  el.addEventListener('pointercancel',e=>{PT.delete(e.pointerId);const d=T3.drag;T3.drag=null;if(d&&d.kind==='unit'&&d.moved)changed();});
  el.addEventListener('pointerup',e=>{PT.delete(e.pointerId);const d=T3.drag;T3.drag=null;if(!d||d.kind==='pinch')return;if(d.kind==='unit'){if(d.moved){changed();warnArea(d.u);}}
    else if(d.kind==='orbit'&&!d.moved){setNDC(e);const pid=pipeAt3(ray);if(pid)selectPipe(pid);else clearSel();renderSelection();select3();}});   // a click on a pipe selects it, a click beside everything clears the selection
  el.addEventListener('wheel',e=>{e.preventDefault();zoom3(T3.dist*(e.deltaY>0?1.1:1/1.1));},{passive:false});
  $('#zIn3').onclick=()=>zoom3(T3.dist/1.2); $('#zOut3').onclick=()=>zoom3(T3.dist*1.2); $('#zFit3').onclick=()=>fitView();
  // toolbar
  $('#bar3').addEventListener('click',e=>{const b=e.target.closest('[data-cam]');if(!b)return;const c=b.dataset.cam;
    if(c==='iso'){T3.az=-Math.PI/4;T3.el=Math.PI/6.2;} else if(c==='front'){T3.az=-Math.PI/2;T3.el=0;} else if(c==='side'){T3.az=0;T3.el=0;} else if(c==='plan'){T3.az=-Math.PI/2;T3.el=Math.PI/2-.001;}
    else if(c==='proj'){T3.ortho_on=!T3.ortho_on;T3.cam=T3.ortho_on?T3.ortho:T3.persp;b.classList.toggle('on',T3.ortho_on);}
    if(c!=='proj') fit3D();
    updateCam();draw3D();});
  $('#outW').addEventListener('input',()=>{T3.outW=+$('#outW').value;$('#outV').textContent=T3.outW.toFixed(1)+' px';held3(()=>S.units.forEach(frame3));T3.needs=true;});
  LAYER3.forEach(id=>$('#'+id).addEventListener('input',show3));
  if(CFG.mode3d==='dimension') CFG.mode3d='site';   // Dimensioned placement is now part of Site: a moved part keeps its X/Y/Z
  $('#bg3').value=BG3[CFG.bg3]?CFG.bg3:'light'; $('#bg3').onchange=e=>{CFG.bg3=e.target.value;saveCfg();applyBg3();if(T3.g)held3(()=>{ground3();dims3();show3();});}; applyBg3();
  $('#bld3').onchange=e=>setBuilding(e.target.value);
  $('#pipe3').value=CFG.pipes3||'hidden'; $('#pipe3').onchange=e=>{CFG.pipes3=e.target.value;saveCfg();renderAll();};
  $('#sel3d').value=CFG.mode3d; $('#sel3d').onchange=e=>{CFG.mode3d=e.target.value;saveCfg();renderAll();};
  new ResizeObserver(()=>resize3D()).observe($('#v3'));
  document.addEventListener('pointerdown',e=>{const m=$('#show3');if(m.open&&!e.target.closest('#show3'))m.open=false;});
  (function loop(now){requestAnimationFrame(loop);if(CFG.view!=='3d')return;if(animFlow(now)||T3.needs){T3.needs=false;draw3D();}})(0);
}
const snapMM=v=>Math.round(v/50)*50;
function resize3D(){ if(!T3) return; const r=$('#v3').getBoundingClientRect(); if(!r.width) return; T3.renderer.setSize(r.width,r.height); T3.persp.aspect=r.width/r.height; T3.persp.updateProjectionMatrix(); T3.size=r; updateCam(); draw3D(); }
function zoom3(dist){ T3.dist=Math.max(1,Math.min(200,dist)); updateCam(); draw3D(); }      // the wheel, a pinch, the zoom buttons and the + / − keys
function updateCam(){
  const t=T3; const r=t.size||{width:800,height:600}; const asp=r.width/r.height;
  const cp=new THREE.Vector3(Math.cos(t.el)*Math.cos(t.az),Math.cos(t.el)*Math.sin(t.az),Math.sin(t.el));
  [t.persp,t.ortho].forEach(c=>{c.position.copy(t.tgt).addScaledVector(cp,t.dist);c.up.set(0,0,1);c.lookAt(t.tgt);});
  const hh=t.dist*Math.tan(17.5*Math.PI/180); t.ortho.left=-hh*asp;t.ortho.right=hh*asp;t.ortho.top=hh;t.ortho.bottom=-hh;t.ortho.updateProjectionMatrix();
  t.cam.updateMatrixWorld();
  $('#zFit3').textContent=Math.round((t.fit||t.dist)/t.dist*100)+'%';      // 100 % = the whole model fits the view
}
function bounds3(){
  if(!S.units.length) return {x0:0,y0:0,z0:0,x1:3000,y1:2000,z1:2000};
  let b={x0:1e9,y0:1e9,z0:1e9,x1:-1e9,y1:-1e9,z1:-1e9};const add=q=>{b.x0=Math.min(b.x0,q.x0);b.y0=Math.min(b.y0,q.y0);b.z0=Math.min(b.z0,q.z0);b.x1=Math.max(b.x1,q.x1);b.y1=Math.max(b.y1,q.y1);b.z1=Math.max(b.z1,q.z1);};
  S.units.forEach(u=>add(box3(u)));
  const h=house3(); if(h) add({x0:0,y0:0,z0:0,x1:h.W,y1:h.D,z1:h.ridge});
  return b;
}
/* the house the site layout puts the parts in and around (site placement) */
function house3(){ if(CFG.mode3d==='concept'||!S.units.length) return null; const h=site3()._house; return {...h,ridge:h.com?h.H:h.H+h.D/2*Math.tan(SITE.pitch)}; }
function drawHouse(g){
  const h=house3(); if(!h) return false; const wl=SITE.wall,V=(x,y,z)=>new THREE.Vector3(x*M3,y*M3,z*M3);
  const put=(b,mat,pos)=>{const m=mesh3(boxG(),mat,...b);m.position.copy(pos);g.add(m);};   // b: a box [width, depth, height] in metres
  const shell=(b,c,o,pos,ec,w=1)=>{put(b,glass3(c,o),pos);const e=outline(...b,ec||0x9aa3ae,w);e.position.copy(pos);g.add(e);};
  // floor, walls and the wall between the plant room and the living space
  shell([h.W*M3,h.D*M3,.05],0xd9d4c7,.5,V(h.W/2,h.D/2,-25));
  shell([h.W*M3,h.D*M3,h.H*M3],0xe9eef5,.10,V(h.W/2,h.D/2,h.H/2));
  shell([wl*M3,(h.D-2*wl)*M3,h.H*M3],0xdfe5ee,.22,V(h.W-wl*1.5-h.Wp,h.D/2,h.H/2));
  const fr=0x3a4a5e,box=(w,d,ht)=>[w*M3,d*M3,ht*M3];
  /* rooms: fixed walls (they depend only on the building, never on where parts stand), and the doors between them: the wall closes above a door, with a frame around it and a closed leaf with a handle */
  const rooms=lz=>{ const R=roomWalls3(h),t=R.t,ox1=h.W-h.Wp-3*wl,xe=h.W-h.Wp-2*wl;      // a wall across the building meets the plant-room wall
    const along=(f,w,d,ht)=>f==='y'?box(w,d,ht):box(d,w,ht),at=(f,p,v,z)=>f==='y'?V(p,v,z):V(v,p,z);
    R.pieces.forEach(q=>{ const b=q.f==='y'&&q.b>=ox1-1?xe:q.b; shell(along(q.f,b-q.a,t,h.H),0xdfe5ee,.22,at(q.f,(q.a+b)/2,q.v,h.H/2)); });
    R.doors.forEach(o=>{ const w=o.hi-o.lo,m=(o.lo+o.hi)/2,fw=60,solid=(l,d,ht,p,v,z,c,op)=>put(along(o.f,l,d,ht),glass3(c,op),at(o.f,p,v,z));
      shell(along(o.f,w,t,h.H-o.z1),0xdfe5ee,.22,at(o.f,m,o.v,(h.H+o.z1)/2));
      [o.lo+fw/2,o.hi-fw/2].forEach(p=>solid(fw,t+30,o.z1,p,o.v,o.z1/2,fr,.75)); solid(w-2*fw,t+30,fw,m,o.v,o.z1-fw/2,fr,.75);
      shell(along(o.f,w-2*fw,45,o.z1-fw-10),0xb98a5a,.6,at(o.f,m,o.v,(o.z1-fw)/2+5),0x7a5a38);
      [-1,1].forEach(k=>solid(130,30,25,o.hi-fw-130,o.v+k*45,1050,0x3a3f47,.95)); });
    R.rooms.forEach(r=>addLabel(r.name,V(r.lx||(r.x0+r.x1)/2,(r.y0+r.y1)/2,lz),'zlbl')); };
  const outdoors=()=>S.units.some(u=>locOf(u)==='outdoor'&&!['grid','gasgrid','ev'].includes(defOf(u).glyph));
  const ground=c=>{ const ob=S.units.filter(u=>locOf(u)==='outdoor').map(box3),px0=-1500,py0=-3500,px1=Math.max(h.W+1500,...ob.map(q=>q.x1+800)),py1=Math.max(h.D+1500,...ob.map(q=>q.y1+800));
    shell(box(px1-px0,py1-py0,60),c,.4,V((px0+px1)/2,(py0+py1)/2,-60),0xb9bfae); };
  const buried=()=>{ if(!h.buried) return; const bs=S.units.filter(u=>locOf(u)==='buried').map(box3),x0=Math.min(...bs.map(q=>q.x0))-600,x1=Math.max(...bs.map(q=>q.x1))+600,y0=Math.min(...bs.map(q=>q.y0))-600,y1=Math.max(...bs.map(q=>q.y1))+600,z0=Math.min(...bs.map(q=>q.z0))-300;
    shell([(x1-x0)*M3,(y1-y0)*M3,-z0*M3],0x9b7b55,.12,V((x0+x1)/2,(y0+y1)/2,z0/2),0xa08a6a); addLabel('Underground',V((x0+x1)/2,y0,-200),'zlbl'); };
  if(h.com){   // commercial: flat roof slab with a parapet, window bands on the long sides
    shell([h.W*M3,h.D*M3,.25],0x9aa3ae,.28,V(h.W/2,h.D/2,h.H+125));
    [[h.W/2,wl/2,h.W,wl],[h.W/2,h.D-wl/2,h.W,wl]].forEach(([x,y,w,d])=>shell([w*M3,d*M3,1],0xc9ced5,.3,V(x,y,h.H+250+500)));
    [[wl/2,h.D/2],[h.W-wl/2,h.D/2]].forEach(([x,y])=>shell([wl*M3,(h.D-2*wl)*M3,1],0xc9ced5,.3,V(x,y,h.H+250+500)));
    /* facade: framed windows on three sides, a glazed entrance door under a canopy, louvres on the plant room, a plinth and a paved apron */
    const lw=h.W-h.Wp-3*wl,xc=(wl+lw)/2;
    const win=(x,y,z,w,d,ht,c)=>shell(box(w,d,ht),c||0x5b8fc7,.38,V(x,y,z),fr,1.4);
    [-2,h.D+2].forEach(y=>{for(let x=wl+600;x+1800<lw;x+=2400){ if(y<0&&Math.abs(x+900-xc)<1900) continue; win(x+900,y,h.H/2+200,1800,40,1600); }});
    for(let y=wl+1200;y+1800<h.D-wl;y+=2400) win(-2,y+900,h.H/2+200,40,1800,1600);   // the west end wall
    win(xc,-2,1200,1800,50,2400,0x2f6f9f);   // entrance door
    shell(box(3200,1600,150),0x9aa3ae,.5,V(xc,-800,2800));   // canopy on two posts
    [-1500,1500].forEach(dx=>shell(box(100,100,2800),0x9aa3ae,.5,V(xc+dx,-1450,1400)));
    shell(box(2600,1800,150),0xcfc9bb,.6,V(xc,-900,-75));   // landing at the door
    const lwid=Math.min(2400,Math.max(600,h.Wp-1200)),px=h.W-wl-h.Wp/2;   // plant-room louvres: a grille with slats
    shell(box(lwid,60,1500),0xb8c0cc,.3,V(px,-3,2100),fr);
    for(let i=0;i<7;i++)put(box(lwid-100,90,40),glass3(0x6b7686,.7),V(px,-30,1450+i*200));
    rooms(h.H+1400);
    shell(box(h.W+120,h.D+120,300),0x8d96a3,.25,V(h.W/2,h.D/2,150));   // plinth
    ground(0xdfe3d6);   // paved apron
    addLabel('Plant room',V(h.W-wl-h.Wp/2,wl+400,h.H+1400),'zlbl'); addLabel('South ↓',V(h.W/2,-900,0),'zlbl');
    if(S.units.some(u=>locOf(u)==='roof')) addLabel('Roof plant',V(h.W-1500,h.D-400,h.H+1400),'zlbl');
    if(outdoors()) addLabel('Outdoors',V(h.W+1400,h.D+500,0),'zlbl');
    buried();
    return true; }
  /* a house: windows and a front door with a canopy, a pitched roof with the ridge along the house (the front slope faces south) and wide eaves, a garden */
  openings3(h).filter(o=>o.v<wl||o.v>h.D-wl).forEach(o=>{ const y=o.f==='y',out=o.v<wl?-2:h.D+2,m=(o.lo+o.hi)/2,w=o.hi-o.lo,ht=o.z1-o.z0,z=(o.z0+o.z1)/2;
    if(o.entry){ shell(box(w,60,ht),0x8a4f32,.75,V(m,out,z),fr,1.4); put(box(40,60,160),glass3(0x3a3f47,.95),V(o.hi-120,out-40,1050)); shell(box(w+700,900,90),0xb5584a,.45,V(m,-450,2350)); shell(box(w+500,1000,140),0xcfc9bb,.6,V(m,-500,-70)); return; }
    shell(y?box(w,40,ht):box(40,w,ht),0x5b8fc7,.38,y?V(m,out,z):V(out,m,z),fr,1.4); put(y?box(w+160,130,50):box(130,w+160,50),glass3(0xcfc9bb,.9),y?V(m,out,o.z0-25):V(out,m,o.z0-25)); });
  rooms(h.H+150);
  shell(box(h.W+100,h.D+100,250),0x8d96a3,.25,V(h.W/2,h.D/2,125));   // plinth
  { const e=350,drop=e*Math.tan(SITE.pitch),pts=[[-e,-e,h.H-drop],[h.W+e,-e,h.H-drop],[h.W+e,h.D/2,h.ridge],[-e,h.D/2,h.ridge],[-e,h.D+e,h.H-drop],[h.W+e,h.D+e,h.H-drop]].map(p=>V(...p)),tri=(i,mat)=>{ const q=new THREE.BufferGeometry().setFromPoints(i.map(n=>pts[n])); q.computeVertexNormals(); g.add(new THREE.Mesh(q,mat)); };
    tri([0,1,2,0,2,3,3,2,5,3,5,4],glass3(0xb5584a,.26)); tri([0,3,4,1,5,2],glass3(0xe9eef5,.18));
    [[0,1,2,3,0],[3,4,5,2]].forEach(l=>g.add(lineObj(l.map(n=>pts[n]),0x8a4a40))); }
  ground(0xcfdcbc);   // garden
  addLabel('Plant room',V(h.W-wl-h.Wp/2,h.D/2,h.H+150),'zlbl'); addLabel('South ↓',V(h.W/2,-1600,0),'zlbl');
  if(outdoors()) addLabel('Garden',V(h.W+1400,h.D+500,0),'zlbl');
  buried();
  return true;
}
function fit3D(){
  if(!T3) return; const b=bounds3(); const c=new THREE.Vector3((b.x0+b.x1)/2,(b.y0+b.y1)/2,(b.z0+b.z1)/2).multiplyScalar(M3);
  const rad=Math.hypot(b.x1-b.x0,b.y1-b.y0,b.z1-b.z0)*M3/2; const r=T3.size||{width:800,height:600},asp=r.width/Math.max(1,r.height); T3.tgt.copy(c); T3.dist=T3.fit=Math.max(3,rad*3.1*Math.max(1,1/asp));   // a tall, narrow view needs to stand further back
}
/* uid: a part's name, shown while the pointer is on it or it is selected. own: what the label belongs to, so it can be replaced alone. layer: the Show-menu boxes it needs */
let _lay3=null;
function addLabel(text,pos,cls,uid,own,layer){const d=document.createElement('div');d.className=cls||'utag';d.textContent=text;d.style.display='none';$('#lbl3').appendChild(d);T3.labels.push({el:d,pos:pos.clone(),uid,own,layer:layer||_lay3});}
function dropLabels3(own){ T3.labels=T3.labels.filter(l=>{if(l.own!==own)return true;l.el.remove();return false;}); }
function lineObj(pts,color){const g=new THREE.BufferGeometry().setFromPoints(pts);return new THREE.Line(g,new THREE.LineBasicMaterial({color}));}
const LINE3={}; const lineMat3=(c,w)=>LINE3[c+'|'+w]||(LINE3[c+'|'+w]=shared3(new THREE.LineMaterial({color:c,linewidth:w})));
const edgeG=()=>geo3('edges',()=>new THREE.LineSegmentsGeometry().fromEdgesGeometry(new THREE.EdgesGeometry(new THREE.BoxGeometry(1,1,1))),false);
function outline(w,d,h,color,lw){ const o=new THREE.LineSegments2(edgeG(),lineMat3(color,lw)); o.scale.set(w,d,h); return o; }   // the edges of a box, in metres
/* free what a group holds on the graphics card, except shared geometry, materials and textures */
function dispose3(root){ root.traverse(o=>{ if(o.geometry&&!o.geometry.userData.shared) o.geometry.dispose(); if(o.isInstancedMesh) o.dispose(); (o.material?[].concat(o.material):[]).forEach(m=>{ if(m.userData&&m.userData.shared) return; if(m.map&&!m.map.shared3) m.map.dispose(); m.dispose(); }); }); }
/* run fn with the site layout and the routes of the last build, so a single part can be updated without working them all out again (they do not depend on where a part was moved to) */
function held3(fn){ const t=T3,k=[_wb3,_site3,_routes3]; _wb3=t.wb||null; _site3=t.site||null; _routes3=t.routes||null; try{ return fn(); } finally{ [_wb3,_site3,_routes3]=k; } }
function unitMesh(u){
  const b=box3(u),e=eff(u),d=defOf(u),g=d.glyph,W=(b.x1-b.x0)*M3,D=(b.y1-b.y0)*M3,H=(b.z1-b.z0)*M3; const grp=new THREE.Group(),ms=[]; let inner,main=null;
  if(b.tilt){ inner=panel3(u,W,b.L*M3); inner.rotation.x=b.tilt; }   // lying on the roof slope
  else { const r=model3(u,e.W*M3,e.D*M3,e.H*M3); inner=r.grp; main=r.main;   // built in the part's own frame, then turned and mirrored like its nozzles
    const or=e.or||{r:(((u.rot||0)/90)%4+4)%4,m:0}; if(or.m) inner.scale.x=-1; inner.rotation.z=or.r*Math.PI/2; }
  grp.add(inner); inner.traverse(o=>{if(o.isMesh){o.userData.uid=u.id;T3.pick.push(o);ms.push(o);} if(o.userData.spin){const v=o.userData.spin; T3.spins.push({m:o,uid:u.id,ax:new THREE.Vector3(v[0],v[1],v[2]),q0:o.quaternion.clone(),a:0});}});   // fans, wheels and rotors
  if(['tank','tankc','otank','ice','icetank'].includes(g)&&!b.tilt){   // a state-of-charge gauge on the front of the store; the simulation fills it
    const c=document.createElement('canvas'); c.width=128; c.height=512; const tex=new THREE.CanvasTexture(c); drawGauge3(c,null); tex.anisotropy=4;
    const r=['tank','tankc'].includes(g)||(g==='otank'&&main)?Math.min(e.W,e.D)/2*.97*M3:e.D/2*M3, gh=Math.min(e.H*M3*.5,.9), gw=gh/4;
    const pl=new THREE.Mesh(planeG('+z'),new THREE.MeshBasicMaterial({map:tex})); pl.scale.set(gw,gh,1); pl.rotation.x=Math.PI/2; pl.position.set(0,-r-.012,e.H*M3*.05);
    if(e.or&&e.or.m) pl.scale.x=-gw; inner.add(pl);
    if(g==='icetank') for(let k=1;k<4;k++){ const q=new THREE.Group(),c2=pl.clone(); q.rotation.z=k*Math.PI/2; q.add(c2); inner.add(q); }      // a round tank turns towards its pipes: the gauge is on all four sides, so one always faces you
    T3.liveTex[u.id]={tex,c}; }
  T3.unitR.set(u.id,{grp,ms,frame:null}); place3(u); frame3(u);
  return grp;
}
/* put a part's group and its labels where the part is now */
function place3(u){ const b=box3(u),R=T3.unitR.get(u.id),own='u'+u.id,x=(b.x0+b.x1)/2*M3,y=(b.y0+b.y1)/2*M3;
  R.grp.position.set(x,y,(b.z0+b.z1)/2*M3); dropLabels3(own);
  addLabel(u.name,new THREE.Vector3(x,y,b.z1*M3+.12),'utag',u.id,own);
  addLabel(`${fmtMM(b.x1-b.x0)}×${fmtMM(b.y1-b.y0)}×${fmtMM(b.z1-b.z0)}`,new THREE.Vector3(x,y,b.z0*M3-.1),'dimlbl',null,own,['c3udims']); }
/* the frame round a part: red for a clash, orange out of its area, teal when selected, or the outline asked for in Inspect */
function frame3(u){ const R=T3.unitR.get(u.id); if(!R) return; if(R.frame){R.grp.remove(R.frame);R.frame=null;}
  const b=box3(u),W=(b.x1-b.x0)*M3,D=(b.y1-b.y0)*M3,H=(b.z1-b.z0)*M3,lw=u.outline||T3.outW;
  const frame=(c,w)=>{ R.frame=b.tilt?outline(W,b.L*M3,.06,c,w):outline(W+.02,D+.02,H+.02,c,w); if(b.tilt) R.frame.rotation.x=b.tilt; };
  if(T3.clash.units.has(u.id)&&$('#c3clash').checked) frame(0xd62828,lw+1.5);
  else if(T3.off.has(u.id)) R.frame=outline(W+.12,D+.12,H+.12,0xe8590c,lw+1);
  else if(SEL.kind==='unit'&&SEL.id===u.id) frame(0x0d9488,lw+1);
  else if(u.outline) frame(0x111111,u.outline);
  if(R.frame) R.grp.add(R.frame); }
/* the selection changed: new frames and the glow of the selected pipe, nothing else */
function select3(){ if(!T3||!T3.g) return; held3(()=>{ S.units.forEach(frame3); pipeSel3(); }); T3.needs=true; }
const PMAT={}; function pipeMat(c){ if(!PMAT[c]){PMAT[c]=new THREE.MeshStandardMaterial({color:c,roughness:.38,metalness:.35});shared3(PMAT[c]);} return PMAT[c]; }
function pipeMatHid(c){ const k='h'+c; if(!PMAT[k]){PMAT[k]=new THREE.MeshStandardMaterial({color:c,roughness:.5,metalness:.1,transparent:true,opacity:.38,depthWrite:false});shared3(PMAT[k]);} return PMAT[k]; }
/* where a pipe end, carried on inward past its nozzle point, first meets the visible body of its part (the model is smaller than its box); null when it already touches */
const _ray3=()=>T3._ray||(T3._ray=ray3());
function tightEnd3(uid,a,dv){ const R=T3.unitR.get(uid),ms=R?R.ms:[]; if(!ms.length) return null; const r=_ray3();
  r.set(a.clone().addScaledVector(dv,.004),dv.clone().negate()); r.near=0; r.far=1.2; const h=r.intersectObjects(ms,false)[0];
  if(h) return h.distance>.01?[h.point]:null;
  /* the nozzle line misses the body (it sits off to one side): aim at the middle of the body, then come in square to the nozzle */
  const bb=new THREE.Box3(); ms.forEach(m=>bb.expandByObject(m,true)); const c=bb.getCenter(new THREE.Vector3()),to=c.clone().sub(a); if(to.length()<1e-4) return null;
  r.set(a,to.clone().normalize()); r.far=to.length()+.5; const k=r.intersectObjects(ms,false)[0]; if(!k||k.distance<.01) return null;
  const along=Math.max(0,k.point.clone().sub(a).dot(dv.clone().negate())),bend=a.clone().addScaledVector(dv,-along);
  return [k.point,bend]; }
/* Pipe pieces are instances: one InstancedMesh per shape and material holds every straight run, bend, flange and cover plate of all pipes.
   A pipe keeps its own list of pieces (items: k = instance group, m = matrix); fillPipes3 writes them all into the groups. */
const Y3=()=>T3._y||(T3._y=new THREE.Vector3(0,1,0));
const mm3=q=>new THREE.Vector3(q.x*M3,q.y*M3,q.z*M3);
function piece3(shape,geo,mat,pos,dir,sx,sy,sz){ const q=new THREE.Quaternion(); if(dir) q.setFromUnitVectors(Y3(),dir);
  return {k:shape+'|'+mat.uuid,geo,mat,m:new THREE.Matrix4().compose(pos,q,new THREE.Vector3(sx,sy,sz))}; }
function runPiece3(a,b,rad,mat){ const A=mm3(a),B=mm3(b),len=A.distanceTo(B); if(len<1e-4) return null; return piece3('run',cylG(14),mat,A.clone().add(B).multiplyScalar(.5),B.sub(A).normalize(),rad,len,rad); }
function fillPipes3(){ const t=T3,by=new Map();
  t.pipeR.forEach((R,id)=>R.items.forEach(it=>{ let L=by.get(it.k); if(!L) by.set(it.k,L=[]); L.push([it,id]); }));
  t.inst.forEach((m,k)=>{ if(!by.has(k)){m.count=0;m.visible=false;} });
  by.forEach((L,k)=>{ let m=t.inst.get(k);
    if(!m||m.instanceMatrix.count<L.length){ if(m){t.instG.remove(m);m.dispose();} const it=L[0][0]; m=new THREE.InstancedMesh(it.geo,it.mat,Math.ceil(L.length*1.25)+8); t.inst.set(k,m); t.instG.add(m); }
    m.visible=true; m.count=L.length; m.userData.pids=L.map(x=>x[1]); L.forEach((x,i)=>m.setMatrixAt(i,x[0].m)); m.instanceMatrix.needsUpdate=true; m.boundingSphere=m.boundingBox=null; }); }
/* the pipe a ray meets first: the instance number gives its id */
function pipeAt3(ray){ const h=ray.intersectObjects(T3.instG.children.filter(m=>m.visible),false)[0]; return h?h.object.userData.pids[h.instanceId]:null; }
function build3D(){
  if(!T3) return; const t=T3,t0=performance.now(); if(t.g){ t.scene.remove(t.g); t.g.remove(t.instG); dispose3(t.g); }
  t.labels.forEach(l=>l.el.remove());t.labels=[];t.pick=[];t.spins=[];t.liveTex={};t.unitR=new Map();t.pipeR=new Map();t.L={};
  const g=new THREE.Group(); t.g=g; t.scene.add(g); g.add(t.instG);
  _wb3=t.wb=worldBounds(); _site3=t.site=siteLayout(); _routes3=t.routes=routeAll3D(); try{ build3Dbody(t,g); } finally{ _wb3=null; _site3=null; _routes3=null; }
  if(typeof LIVE!=='undefined'&&LIVE.on&&typeof liveRender==='function') liveRender();   // repaint the tank layers on the new meshes
  t.ms=performance.now()-t0; t.mv=null; draw3D();
}
/* a part that is being moved: carry its group along and route only the pipes joined to it. The full build follows when it is let go. */
function moveUnit3(u){
  const t=T3,R=t&&t.unitR.get(u.id); if(!R||!t.routes){build3D();return;} const t0=performance.now();
  held3(()=>{ place3(u); R.grp.updateMatrixWorld(true);
    const js=S.pipes.filter(p=>p.a.u===u.id||p.b.u===u.id),res=t.routes._res; js.forEach(p=>res.delete(p.id));
    _quick3=true; try{ js.forEach(p=>{ const q=routeOne(p,[...res.values()]); if(q){res.set(p.id,q);t.routes[p.id]=q.pts;} else delete t.routes[p.id]; }); } finally{ _quick3=false; }
    js.forEach(pipe3); fillPipes3(); pipeSel3(); if(t.show.c3arrows) flows3();
    const was=new Set([...t.clash.units,...t.off.keys()]); checks3(); new Set([...was,...t.clash.units,...t.off.keys()]).forEach(id=>{const x=unit(id);if(x)frame3(x);}); status3(); });
  t.mv=performance.now()-t0; t.needs=true;
}
/* clashes, and parts moved out of their area */
function checks3(){ T3.clash=findClashes(); T3.off=new Map(); S.units.forEach(u=>{const m=areaMsg(u); if(m) T3.off.set(u.id,m);}); }
/* ---------- the Show menu: each box switches a group and its labels on or off ---------- */
const LAYER3=['c3arrows','c3axes','c3dims','c3udims','c3runs','c3clash','c3bld','c3perf'];
function show3(){ const t=T3,was=t.show; t.show={}; LAYER3.forEach(id=>t.show[id]=$('#'+id).checked); if(!t.g) return;
  const L=t.L; if(L.bld)L.bld.visible=t.show.c3bld; if(L.axes)L.axes.visible=t.show.c3axes; if(L.dims)L.dims.visible=t.show.c3dims;
  if(was.c3arrows!==t.show.c3arrows) flows3(); if(was.c3clash!==t.show.c3clash) held3(()=>S.units.forEach(frame3)); $('#perf3').style.display=t.show.c3perf?'block':'none'; t.ft=null; t.needs=true; }
/* replace one of the groups */
function layer3(k){ const t=T3; if(t.L[k]){t.g.remove(t.L[k]);dispose3(t.L[k]);} const g=t.L[k]=new THREE.Group(); t.g.add(g); return g; }
function ground3(){ const g=layer3('grid'),bd=bounds3(),span=Math.ceil(Math.max(bd.x1,bd.y1,6000)*M3+3),gh=new THREE.GridHelper(span*2,span*2,bg3().g1,bg3().g2); gh.rotation.x=Math.PI/2; gh.position.set(Math.ceil(span/2),Math.ceil(span/2),0); g.add(gh); }
function build3Dbody(t,g){
  const bd=bounds3(); checks3();
  ground3();
  // building: the house the parts sit in (site placement), else a translucent envelope round the plant
  const bg=layer3('bld'); _lay3=['c3bld'];
  if(S.units.length&&!drawHouse(bg)){ const pad=500;const W=(bd.x1-bd.x0+pad*2)*M3,D=(bd.y1-bd.y0+pad*2)*M3,H=(bd.z1+400)*M3;
    const m=mesh3(boxG(),glass3(0xe9eef5,.12,THREE.FrontSide),W,D,H);m.position.set((bd.x0-pad)*M3+W/2,(bd.y0-pad)*M3+D/2,H/2);bg.add(m);const ol=outline(W,D,H,0xb9bfc8,1);ol.position.copy(m.position);bg.add(ol);}
  _lay3=null;
  // units
  S.units.forEach(u=>g.add(unitMesh(u)));
  // pipes
  g.updateMatrixWorld(true); S.pipes.forEach(pipe3); fillPipes3(); pipeSel3();
  dims3();
  // axes
  { const ag=layer3('axes'),o=new THREE.Vector3(-.3,-.3,0);[[1,0,0,0xdd2222],[0,1,0,0x22aa22],[0,0,1,0x2255dd]].forEach(a=>{ag.add(lineObj([o,o.clone().add(new THREE.Vector3(a[0],a[1],a[2]).multiplyScalar(.8))],a[3]));}); }
  t.show={}; show3();
  // legend
  const usedF=[...new Set(S.pipes.filter(p=>t.pipeR.has(p.id)).map(p=>p.f))];
  $('#legend3').innerHTML=usedF.map(f=>`<div><i style="background:${(FLUIDS[f]||{}).color||'#888'}"></i>${esc((FLUIDS[f]||{}).name||f)}</div>`).join('');
  $('#legend3').style.display=usedF.length?'':'none';
  status3();
}
/* work out the pieces of one pipe (replacing those it had): straight runs, bends, cover plates, flanges, and the grille or diffuser at a room */
function pipe3(p){
  const t=T3,own='p'+p.id,old=t.pipeR.get(p.id); if(old){t.g.remove(old.extra);dispose3(old.extra);dropLabels3(own);t.pipeR.delete(p.id);}
  const pts=pipePath3D(p); if(pts.length<2) return; const items=[],extra=new THREE.Group(),add=x=>{if(x)items.push(x);};
  const hid3=(a,b)=>p.f!=='a'&&segHidden3(a,b),rad=pipeRad3(p.f)/1000,col=FCOL3(p.f),wire=p.f==='p'||p.f==='d',V=mm3;
  const vis=pipeMat(col),conc=pipeMatHid(col),bend=(q,h)=>add(piece3('bend',sphG(14,10),h?conc:vis,q,null,rad,rad,rad));
  for(let i=0;i<pts.length-1;i++){const h=hid3(pts[i],pts[i+1]); add(runPiece3(pts[i],pts[i+1],rad,h?conc:vis));}   // concealed pieces show through the wall or ground
  for(let i=1;i<pts.length-1;i++) bend(V(pts[i]),hid3(pts[i-1],pts[i])&&hid3(pts[i],pts[i+1]));
  for(let i=1;i<pts.length-1;i++){ const h0=hid3(pts[i-1],pts[i]),h1=hid3(pts[i],pts[i+1]); if(h0===h1) continue;   // a cover plate where the run goes into the wall
    const vis=h0?pts[i+1]:pts[i-1],dv=V(vis).sub(V(pts[i])); if(dv.length()<1e-4) continue; dv.normalize();
    let t=-1; const hh=house3(); if(hh) wallLines3(hh).forEach(L=>{const ax=L.f; if(Math.abs(pts[i][ax]-L.v)<SITE.wall/2+90&&Math.abs(vis[ax]-pts[i][ax])>Math.abs(vis[ax==='x'?'y':'x']-pts[i][ax==='x'?'y':'x'])+1&&Math.abs(vis.z-pts[i].z)<1){const face=L.v+Math.sign(vis[ax]-L.v)*SITE.wall/2;t=Math.abs(face-pts[i][ax])*M3;}});
    if(t<0||p.f==='a'||wire||Math.abs(vis.x-pts[i].x)+Math.abs(vis.y-pts[i].y)<SITE.wall/2+60) continue;   // only a water pipe coming straight out through a wall face gets a small cover plate there (ducts and wires go through bare)
    add(piece3('disc24',cylG(24),mt('white'),V(pts[i]).addScaledVector(dv,t+.004),dv,rad*1.6+.006,.008,rad*1.6+.006)); }
  [[0,1,p.a.u],[pts.length-1,pts.length-2,p.b.u]].forEach(([i,j,uid])=>{ const zu=unit(uid); if(zu&&defOf(zu).glyph==='zone'&&p.f==='a') ceilingTerminal3(extra,pts[i],(p.a.u===uid?findPort(zu,p.a.p):findPort(zu,p.b.p)).dir==='out');   // diffuser or return grille in the ceiling at the duct's end
    let a=V(pts[i]);const dv=V(pts[j]).sub(a);if(dv.length()<1e-4)return;dv.normalize();
    const at=tightEnd3(uid,a,dv); if(at){ const mm=q=>({x:q.x/M3,y:q.y/M3,z:q.z/M3}),ch=[...at.map(mm),pts[i]];
      for(let k=0;k<ch.length-1;k++) add(runPiece3(ch[k],ch[k+1],rad,vis)); if(ch.length>2) bend(at[1],false); a=at[0]; }   // run on into the drawn part, so the pipe meets its body with no gap
    if(!wire) add(piece3('disc18',cylG(18),mt('steel'),a.clone().addScaledVector(dv,.011),dv,rad*1.55,.022,rad*1.55)); });   // a flange where the pipe meets the part
  let bi=1,bl=0;for(let i=1;i<pts.length;i++){const l=Math.abs(pts[i].x-pts[i-1].x)+Math.abs(pts[i].y-pts[i-1].y)+Math.abs(pts[i].z-pts[i-1].z);if(l>bl){bl=l;bi=i;}}
  addLabel(fmtMM(pipeLen3D(p)),V(pts[bi-1]).add(V(pts[bi])).multiplyScalar(.5).add(new THREE.Vector3(0,0,.12)),'dimlbl',null,own,['c3runs']);
  t.g.add(extra); t.pipeR.set(p.id,{pts,rad,items,extra});
}
/* the selected pipe glows: a wider see-through sleeve over its runs */
function pipeSel3(){ const g=layer3('sel'),R=SEL.kind==='pipe'?T3.pipeR.get(SEL.id):null; if(!R) return; const mat=PMAT.sel||(PMAT.sel=shared3(new THREE.MeshBasicMaterial({color:0x0d9488,transparent:true,opacity:.35})));
  for(let i=0;i<R.pts.length-1;i++){ const x=runPiece3(R.pts[i],R.pts[i+1],R.rad*1.7,mat,false); if(!x) continue; const m=new THREE.Mesh(x.geo,mat); x.m.decompose(m.position,m.quaternion,m.scale); g.add(m); } }
/* overall dimensions */
function dims3(){ dropLabels3('dims'); const g=layer3('dims'); if(!S.units.length) return; const bd=bounds3();
  const x0=bd.x0*M3,x1=bd.x1*M3,y0=bd.y0*M3,y1=bd.y1*M3,z1=bd.z1*M3+.3; const off=.7; const dc=bg3().d;
  const dim=(a,b,ext1,ext2,txt)=>{g.add(lineObj([a,b],dc));g.add(lineObj(ext1,dc));g.add(lineObj(ext2,dc));addLabel(txt,a.clone().add(b).multiplyScalar(.5),'dimlbl',null,'dims',['c3dims']);};
  const V3=(x,y,z)=>new THREE.Vector3(x,y,z);
  dim(V3(x0,y0-off,0),V3(x1,y0-off,0),[V3(x0,y0,0),V3(x0,y0-off-.15,0)],[V3(x1,y0,0),V3(x1,y0-off-.15,0)],fmtMM(bd.x1-bd.x0));
  dim(V3(x1+off,y0,0),V3(x1+off,y1,0),[V3(x1,y0,0),V3(x1+off+.15,y0,0)],[V3(x1,y1,0),V3(x1+off+.15,y1,0)],fmtMM(bd.y1-bd.y0));
  dim(V3(x0-off,y0-off,0),V3(x0-off,y0-off,z1),[V3(x0,y0,0),V3(x0-off-.15,y0-off-.15,0)],[V3(x0,y0,z1),V3(x0-off-.15,y0-off-.15,z1)],fmtMM(bd.z1+300));
  if(!house3()) addLabel('Roof',V3(x0-off,y0-off,z1+.1),'zlbl',null,'dims',['c3dims','c3bld']); }
function status3(){ const cl=T3.clash,off=T3.off,cross=T3.routes&&T3.routes._cross,pl=(n,w)=>`${n} ${w}${n===1?'':(w.endsWith('h')?'es':'s')}`;
  const cn=[cl.n?pl(cl.n,'clash'):'no clashes',cross?pl(cross,'pipe crossing'):'',off.size?`⚠ ${off.size} part${off.size>1?'s':''} out of ${off.size>1?'their':'its'} area`:''].filter(Boolean).join(' · ');
  $('#st3').textContent=CFG.mode3d==='concept'?`Concept · units placed from the schematic · E/Q step the height · ${cn}`:`Site · drag a part to move it, Alt+drag or E/Q for height · ${cn}`;
  $('#st3').classList.toggle('warn',off.size>0); }
/* flow: dots that run along a pipe the way it carries its flow (only with Flow arrows on). In the simulation a pipe shows flow only
   while it carries some, the way the schematic's arrows do; otherwise from its start nozzle to its end nozzle. */
function flows3(){ const t=T3,g=layer3('flow'); t.flows=[]; t.flowM=null; if(!t.show.c3arrows) return; let tot=0;
  t.pipeR.forEach((R,id)=>{ const V=R.pts.map(mm3),cum=[0]; for(let i=1;i<V.length;i++)cum.push(cum[i-1]+V[i].distanceTo(V[i-1]));
    const len=cum[cum.length-1]; if(len<.2) return; const gap=.35,n=Math.max(1,Math.floor(len/gap)); tot+=n; t.flows.push({id,V,cum,len,gap,n,r:Math.max(.018,R.rad*1.25)}); });
  if(!tot) return; const m=t.flowM=new THREE.InstancedMesh(sphG(10,8),PMAT.dot||(PMAT.dot=shared3(new THREE.MeshBasicMaterial({color:0xffffff}))),tot); m.frustumCulled=false; g.add(m); placeDots(0);
}
function placeDots(ofs){
  const am=typeof LIVE!=='undefined'&&LIVE.on&&LIVE.am,M=T3.flowM; if(!M) return; const mx=new THREE.Matrix4(),v=new THREE.Vector3(); let c=0;
  T3.flows.forEach(F=>{ const dir=am?am[F.id]:null; if(!dir) return;   // only where the simulation has something flowing right now, as on the schematic
    for(let k=0;k<F.n;k++){ let s=((k*F.gap+ofs)%F.len+F.len)%F.len; if(dir==='b') s=F.len-s;
      let i=1; while(i<F.cum.length-1&&F.cum[i]<s) i++; const t=(s-F.cum[i-1])/Math.max(1e-6,F.cum[i]-F.cum[i-1]);
      v.copy(F.V[i-1]).lerp(F.V[i],Math.min(1,Math.max(0,t))); M.setMatrixAt(c++,mx.makeScale(F.r,F.r,F.r).setPosition(v)); } });
  M.count=c; M.visible=c>0; M.instanceMatrix.needsUpdate=true;
}
/* which parts run right now: a heat source while it is on (not defrosting); any other part while a pipe, duct or wire on it carries flow */
function running3(){
  const on=new Set(); if(typeof LIVE==='undefined'||!LIVE.on||!LIVE.am) return on; const M=LIVE.model,st=T3.lst;
  const hpIds=new Set(((M&&M.hps)||[]).map(h=>h.id));
  S.pipes.forEach(p=>{ if(!LIVE.am[p.id]) return; [p.a.u,p.b.u].forEach(id=>{ if(!hpIds.has(id)) on.add(id); }); });
  ((M&&M.hps)||[]).forEach((h,k)=>{ const x=st&&st.hp&&st.hp[k]; if(x&&x.on&&!x.def) on.add(h.id); });
  return on;
}
/* fans and wheels turn while their part runs: speeding up and slowing down over about a second */
function spin3(now){
  if(!T3||!T3.spins||!T3.spins.length) return false; const dt=Math.min(.1,(now-(T3._sp||now))/1000); T3._sp=now;
  const on=running3(),play=typeof LIVE!=='undefined'&&LIVE.on&&LIVE.playing&&!CFG.calmMotion; let moving=false;
  T3.spins.forEach(S0=>{ const tgt=play&&on.has(S0.uid)?1:0; S0.v=(S0.v||0)+(tgt-(S0.v||0))*Math.min(1,dt*2.5); if(S0.v<.005){S0.v=0; return;}
    S0.a=(S0.a+S0.v*dt*2*Math.PI*1.6)%(2*Math.PI);
    S0.m.quaternion.copy(S0.q0).multiply(new THREE.Quaternion().setFromAxisAngle(S0.ax,S0.a)); moving=true; });
  return moving;
}
function animFlow(now){
  const sp=spin3(now);
  if(!T3||!T3.flows||!T3.flows.length||CFG.view!=='3d') return sp;
  const ofs=CFG.calmMotion?0:now/1000*.3; placeDots(ofs); return true;   // 0.3 m/s on screen
}
/* the Performance readout (Show menu). Reading one pixel back waits for the graphics card, so the frame time covers its work too, not only the script's. */
function perf3(t0){ const t=T3,gl=t.renderer.getContext(); gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,t._px||(t._px=new Uint8Array(4))); const ms=performance.now()-t0; t.ft=t.ft==null?ms:t.ft*.9+ms*.1;
  const i=t.renderer.info; let n=0; t.g.traverseVisible(o=>{if(o.isMesh)n++;}); const f=v=>v.toLocaleString('en-US');
  $('#perf3').textContent=`Build ${f(Math.round(t.ms))} ms${t.mv!=null?` · move ${t.mv.toFixed(1)} ms`:''} · frame ${t.ft.toFixed(1)} ms\n${f(i.render.calls)} draw calls · ${f(i.render.triangles)} triangles\n${f(n)} meshes · ${f(i.memory.geometries)} geometries`; }
function draw3D(){
  if(!T3||CFG.view!=='3d') return; const t=T3; updateCam(); const t0=performance.now(); t.renderer.render(t.scene,t.cam); if(t.show.c3perf) perf3(t0);
  const r=t.size||$('#v3').getBoundingClientRect(); const v=new THREE.Vector3();
  const shown=id=>id===t.hover||(SEL.kind==='unit'&&SEL.id===id);
  t.labels.forEach(l=>{v.copy(l.pos).project(t.cam);const vis=v.z<1&&v.z>-1&&(!l.uid||shown(l.uid))&&(!l.layer||l.layer.every(k=>t.show[k]));l.el.style.display=vis?'block':'none';if(!vis)return;l.el.style.left=((v.x+1)/2*r.width)+'px';l.el.style.top=((1-v.y)/2*r.height)+'px';});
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
  if(T3) T3.lst=st;
  if(!T3||CFG.view!=='3d'||!T3.liveTex) return; let any=false;
  (M.tanks||[]).forEach((tk,ti)=>{const G=T3.liveTex[tk.id]; if(!G||!st.tk||!st.tk[ti]) return;
    const pct=lvStore(M,st,ti).pct; if(G.last!=null&&Math.abs(G.last-pct)<.2) return; G.last=pct; drawGauge3(G.c,pct); G.tex.needsUpdate=true; any=true;});
  /* a cold store on a chilled-water loop: full at 6 °C, empty at 12 °C (where the loop can no longer hold its coils), from the loop temperature */
  const cx=typeof LIVE!=='undefined'&&LIVE.cx; ((M.cool&&M.cool.loops)||[]).forEach((L,li)=>{ const o=cx&&cx.loops&&cx.loops[li]; if(!o||!o.Tl) return; const Tl=o.Tl[st.i]; if(!(Tl>-50)) return;
    L.stores.forEach(id=>{ const G=T3.liveTex[id]; if(!G) return; const pct=Math.max(0,Math.min(100,(12-Tl)/6*100)); if(G.last!=null&&Math.abs(G.last-pct)<.2) return;
      G.last=pct; drawGauge3(G.c,pct,'Cold SoC',Tl); G.tex.needsUpdate=true; any=true; }); });
  ((st.ice&&M.ices)||[]).forEach((I,n)=>{ const G=T3.liveTex[I.id],x=st.ice[n]; if(!G||!x) return; const key=x.f*100+x.T; if(G.last!=null&&Math.abs(G.last-key)<.2) return;
    G.last=key; drawGauge3(G.c,x.f*100,'Ice',x.T,lvIceCol(x.f)); G.tex.needsUpdate=true; any=true; });      // a buried ice tank: its share of ice and its water temperature
  if(any) T3.needs=true;
}
/* the gauge face: SoC heading, the percentage, a bar filled from the bottom (red under 20 %, amber under 45 %, else green); null = no simulation yet */
function drawGauge3(c,pct,head,Tl,col){ const x=c.getContext('2d'),W=c.width,H=c.height; x.clearRect(0,0,W,H);
  x.fillStyle='#0f172a'; x.beginPath(); x.roundRect?x.roundRect(0,0,W,H,18):x.rect(0,0,W,H); x.fill();
  x.fillStyle='#94a3b8'; x.font='bold 26px Inter,Arial,sans-serif'; x.textAlign='center'; x.font=head?'bold 20px Inter,Arial,sans-serif':x.font; x.fillText(head||'SoC',W/2,36);
  x.fillStyle='#fff'; x.font='bold 34px Inter,Arial,sans-serif'; x.fillText(pct==null?'—':Math.round(pct)+'%',W/2,80);
  const t=104,b=Tl!=null?H-56:H-18,bw=56,bx=(W-bw)/2; x.fillStyle='#334155'; x.fillRect(bx,t,bw,b-t);
  if(pct!=null){ const f=Math.max(0,Math.min(1,pct/100)); x.fillStyle=col?col:typeof lvSocCol==='function'?lvSocCol(pct):'#1a9a4a'; x.fillRect(bx,b-(b-t)*f,bw,(b-t)*f); }
  x.strokeStyle='#64748b'; x.lineWidth=2; [.25,.5,.75].forEach(q=>{const y=b-(b-t)*q; x.beginPath(); x.moveTo(bx-10,y); x.lineTo(bx,y); x.moveTo(bx+bw,y); x.lineTo(bx+bw+10,y); x.stroke();}); x.strokeRect(bx,t,bw,b-t);
  if(Tl!=null){ x.fillStyle='#7dd3fc'; x.font='bold 24px Inter,Arial,sans-serif'; x.fillText(Tl.toFixed(1)+' °C',W/2,H-20); } }
function capture3D(){if(!T3)return null;draw3D();const c=document.createElement('canvas');c.width=T3.renderer.domElement.width;c.height=T3.renderer.domElement.height;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(T3.renderer.domElement,0,0);return c;}
