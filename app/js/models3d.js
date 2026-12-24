/* Detailed 3D models of the parts, built from three.js primitives (no downloads).
   model3(u,W,D,H) gives a THREE.Group in the part's own frame, in metres: x runs along its width (its L/R nozzles),
   y its depth (the front faces -y), z up, the origin at the centre of its box. view3d.js turns and mirrors it like its nozzles. */
const MAT3={},TEX3={};
const shared3=m=>{m.userData.shared=true;return m;};
const glass3=(c,o,side=THREE.DoubleSide)=>{const k=`g${c}|${o}|${side}`; return MAT3[k]||(MAT3[k]=shared3(new THREE.MeshLambertMaterial({color:c,transparent:true,opacity:o,depthWrite:false,side})));};   // see-through: walls, windows, zones
const ray3=()=>{const r=new THREE.Raycaster(); r.firstHitOnly=true; return r;};   // only the nearest hit of each mesh is ever used
const MATDEF={white:[0xf2f3f4,.45,.05],cream:[0xebe6d6,.6,0],grey:[0xc9ced5,.5,.25],dkgrey:[0x5b636e,.5,.35],dark:[0x30353c,.6,.25],black:[0x17191c,.45,.15],
  steel:[0xbcc3cb,.3,.75],galv:[0xc6ccd2,.4,.6],alu:[0xd9dce0,.28,.7],copper:[0xb8733a,.3,.85],brass:[0xc9a446,.32,.8],blue:[0x2f62b3,.4,.25],red:[0xc0392b,.42,.2],
  green:[0x4d6b5a,.5,.2],yellow:[0xe2b332,.5,.1],concrete:[0xb4afa6,.95,0],pe:[0x1f2224,.6,0],porcelain:[0x8a4b2b,.3,0],
  glass:[0xa8d4ff,.08,.1,.3],water:[0x3d8fd6,.12,.1,.7],ledg:[0x22c55e,.4,0,1,0x22c55e],ledb:[0x38bdf8,.4,0,1,0x38bdf8],screen:[0x0f1c2e,.25,.2,1,0x1e40af]};
/* Geometry is shared: each shape is made once at unit size, with a BVH for fast picking when it has 50 triangles or more, and a mesh sets its size with mesh.scale.
   userData.shared keeps dispose3 (view3d.js) from freeing it. Axis: 'y' as three.js makes it, 'x' or 'z' turned. */
const GEO3={};
function geo3(key,make,bvh=true){ if(GEO3[key]) return GEO3[key]; const g=make(); g.userData.shared=true; g.computeBoundingBox(); if(bvh&&g.index.count>=150) g.computeBoundsTree(); return GEO3[key]=g; }
const boxG=()=>geo3('box',()=>new THREE.BoxGeometry(1,1,1));
const cylG=(seg,ax='y',k=1)=>geo3(`cyl|${seg}|${ax}|${k}`,()=>{const g=new THREE.CylinderGeometry(k,1,1,seg); if(ax==='z')g.rotateX(Math.PI/2); else if(ax==='x')g.rotateZ(-Math.PI/2); return g;});   // k: top radius over bottom radius
const sphG=(a,b)=>geo3(`sph|${a}|${b}`,()=>new THREE.SphereGeometry(1,a,b));
const domeG=dir=>geo3('dome|'+dir,()=>{const g=new THREE.SphereGeometry(1,28,10,0,Math.PI*2,0,Math.PI/2); g.rotateX(dir==='-z'?-Math.PI/2:dir==='+x'||dir==='-x'?0:Math.PI/2); if(dir==='+x')g.rotateZ(-Math.PI/2); if(dir==='-x')g.rotateZ(Math.PI/2); return g;});
const torG=(k,ax)=>{ const q=Math.max(.001,Math.round(k*1000)/1000); return geo3(`tor|${q}|${ax}`,()=>{const g=new THREE.TorusGeometry(1,q,8,36); if(ax==='x')g.rotateY(Math.PI/2); else if(ax==='y')g.rotateX(Math.PI/2); return g;}); };   // k: tube radius over ring radius
const planeG=face=>geo3('plane|'+face,()=>{const g=new THREE.PlaneGeometry(1,1); if(face==='-z')g.rotateX(Math.PI); else if(face!=='+z'){g.rotateX(Math.PI/2);g.rotateZ({'-y':0,'+x':Math.PI/2,'+y':Math.PI,'-x':-Math.PI/2}[face]);} return g;});
/* a mesh of a shared shape, sized */
function mesh3(ge,mat,sx,sy,sz){ const m=new THREE.Mesh(ge,mat); m.scale.set(sx,sy,sz); return m; }
function mt(k){ if(MAT3[k]) return MAT3[k]; const d=MATDEF[k]||MATDEF.grey,o={color:d[0],roughness:d[1],metalness:d[2]};
  if(d[3]!=null&&d[3]<1){o.transparent=true;o.opacity=d[3];o.depthWrite=false;} if(d[4]){o.emissive=d[4];o.emissiveIntensity=.55;}
  const m=new THREE.MeshStandardMaterial(o); m.userData.shared=true; return MAT3[k]=m; }
function tmat(k,rep){ const key='t_'+k+(rep?rep.join('x'):''); if(MAT3[key]) return MAT3[key]; let t=tex3(k); if(rep){t=t.clone();t.needsUpdate=true;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rep[0],rep[1]);t.shared3=true;}
  const cut=k==='fan'||k==='wheel'; const m=new THREE.MeshStandardMaterial({map:t,roughness:k==='pv'||k==='tubes'?.25:.55,metalness:k==='pv'?.3:.15,transparent:cut,alphaTest:cut?.5:0});
  m.userData.shared=true; return MAT3[key]=m; }
function tex3(k){
  if(TEX3[k]) return TEX3[k]; const N=256,c=document.createElement('canvas'); c.width=c.height=N; const x=c.getContext('2d');
  const L=(a,b,p,q,w,col)=>{x.strokeStyle=col;x.lineWidth=w;x.beginPath();x.moveTo(a,b);x.lineTo(p,q);x.stroke();};
  const F=(col,a=0,b=0,w=N,h=N)=>{x.fillStyle=col;x.fillRect(a,b,w,h);};
  switch(k){
    case 'fan':   // a round fan guard over the blades; the corners stay see-through
      x.fillStyle='#1b1e22';x.beginPath();x.arc(128,128,126,0,7);x.fill(); x.fillStyle='#3d444d';
      for(let i=0;i<3;i++){x.save();x.translate(128,128);x.rotate(i*2.094);x.beginPath();x.ellipse(18,-60,30,60,.55,0,7);x.fill();x.restore();}
      x.fillStyle='#5b636e';x.beginPath();x.arc(128,128,22,0,7);x.fill();
      x.strokeStyle='#cfd4da';x.lineWidth=2.5;for(let r=26;r<124;r+=12){x.beginPath();x.arc(128,128,r,0,7);x.stroke();}
      for(let i=0;i<8;i++){const a=i*Math.PI/4;L(128+24*Math.cos(a),128+24*Math.sin(a),128+124*Math.cos(a),128+124*Math.sin(a),3,'#cfd4da');}
      x.lineWidth=7;x.beginPath();x.arc(128,128,122,0,7);x.stroke(); break;
    case 'wheel':   // a recovery wheel seen face on
      x.fillStyle='#8f969e';x.beginPath();x.arc(128,128,126,0,7);x.fill(); x.strokeStyle='#a9b0b8';x.lineWidth=1;
      for(let r=10;r<124;r+=5){x.beginPath();x.arc(128,128,r,0,7);x.stroke();} for(let i=0;i<12;i++){const a=i*Math.PI/6;L(128,128,128+124*Math.cos(a),128+124*Math.sin(a),3,'#6b737c');}
      x.fillStyle='#4a5058';x.beginPath();x.arc(128,128,14,0,7);x.fill(); x.strokeStyle='#5b636e';x.lineWidth=6;x.beginPath();x.arc(128,128,123,0,7);x.stroke(); break;
    case 'louvre': F('#c3c9d0'); for(let i=0;i<N;i+=16){F('#737b85',0,i,N,7);F('#e6e9ec',0,i+7,N,2);} break;
    case 'fins': F('#9aa3ad'); for(let i=0;i<N;i+=4) L(i,0,i,N,1.4,'#c8cfd7'); for(let j=16;j<N;j+=32) L(0,j,N,j,3,'#a86b35'); break;
    case 'perf': F('#202327'); x.fillStyle='#3f454d'; for(let i=4;i<N;i+=8)for(let j=4;j<N;j+=8){x.beginPath();x.arc(i,j,2.3,0,7);x.fill();} break;
    case 'pv':   // one module: 6 x 10 cells in an aluminium frame
      F('#d4d8dc'); F('#14233f',6,6,N-12,N-12); for(let i=0;i<6;i++)for(let j=0;j<10;j++){const w=(N-16)/6,h=(N-16)/10;F('#1d3a78',8+i*w+1,8+j*h+1,w-2,h-2);
        L(8+i*w+w*.33,8+j*h,8+i*w+w*.33,8+j*h+h,.8,'#5d7fc4');L(8+i*w+w*.66,8+j*h,8+i*w+w*.66,8+j*h+h,.8,'#5d7fc4');} break;
    case 'collector': F('#c9ced5'); F('#1a1d22',8,8,N-16,N-16); for(let i=16;i<N-8;i+=12) L(i,10,i,N-10,2,'#40464f'); L(10,16,N-10,16,5,'#8a5a30');L(10,N-16,N-10,N-16,5,'#8a5a30'); break;
    case 'tubes': F('#d6dade'); for(let i=6;i<N-6;i+=20){const g=x.createLinearGradient(i,0,i+16,0);g.addColorStop(0,'#2b3440');g.addColorStop(.35,'#7f93a8');g.addColorStop(.6,'#1e252e');g.addColorStop(1,'#3a4552');x.fillStyle=g;x.fillRect(i,14,16,N-24);} F('#9aa1a9',0,0,N,14); break;
    case 'xflow': F('#c6ccd2'); for(let i=-N;i<N;i+=10){L(i,0,i+N,N,1.2,'#8f979f');L(i+N,0,i,N,1.2,'#8f979f');} break;
    case 'plates': F('#c3cad1'); for(let i=0;i<N;i+=6){F('#8d959e',i,0,2,N);} break;
    case 'radiator': F('#f3f4f5'); for(let i=0;i<N;i+=16){const g=x.createLinearGradient(i,0,i+16,0);g.addColorStop(0,'#d5d9dd');g.addColorStop(.5,'#fbfbfc');g.addColorStop(1,'#d5d9dd');x.fillStyle=g;x.fillRect(i,0,16,N);} break;
    case 'loop': F('#c9c3b5'); x.strokeStyle='#d2462f';x.lineWidth=5;x.beginPath();for(let i=0;i<9;i++){const y=14+i*28;x.lineTo(14,y);x.lineTo(N-14,y);} x.stroke(); break;
    case 'diff': F('#f1f2f3'); for(let i=0;i<5;i++){const m=18+i*22;x.strokeStyle='#9aa1a9';x.lineWidth=5;x.strokeRect(m,m,N-2*m,N-2*m);} break;
    case 'slots': F('#f1f2f3'); for(let j=40;j<N-30;j+=22) F('#30353c',16,j,N-32,7); break;
    case 'pleat': F('#ece7dc'); for(let i=0;i<N;i+=12){const g=x.createLinearGradient(i,0,i+12,0);g.addColorStop(0,'#bdb6a6');g.addColorStop(.5,'#f7f4ec');g.addColorStop(1,'#bdb6a6');x.fillStyle=g;x.fillRect(i,0,12,N);} break;
    case 'tiles': F('#bfe3f2'); for(let i=0;i<N;i+=16){L(i,0,i,N,1.5,'#e8f6fb');L(0,i,N,i,1.5,'#e8f6fb');} break;
    case 'meterface': F('#f4f4f2'); F('#0f1c2e',40,60,176,60); x.fillStyle='#7dd3fc';x.font='bold 40px monospace';x.fillText('0482.7',52,106); F('#c0392b',110,170,36,12); break;
    default: F('#999');
  }
  const t=new THREE.CanvasTexture(c); t.anisotropy=4; t.shared3=true; return TEX3[k]=t;
}

function model3(u,W,D,H){
  const d=defOf(u),g=d.glyph,nm=(d.name+' '+(u.name||'')).toLowerCase(),has=re=>re.test(nm),mn=Math.min,mx=Math.max,PI=Math.PI;
  const G=new THREE.Group(),z0=-H/2,zt=H/2,x0=-W/2,x1=W/2,y0=-D/2,y1=D/2; let main=null;
  const M=k=>typeof k==='string'?(MATDEF[k]?mt(k):tmat(k)):k;
  const add=(m,x,y,z)=>{m.position.set(x,y,z);G.add(m);return m;};
  const B=(w,dd,h,k,x=0,y=0,z=0)=>add(mesh3(boxG(),M(k),mx(w,.001),mx(dd,.001),mx(h,.001)),x,y,z);
  const Bz=(w,dd,h,k,x,y,zb)=>B(w,dd,h,k,x,y,zb+h/2);
  const C=(r,h,k,ax,x=0,y=0,z=0,seg=24,rt)=>{const l=mx(h,.001);return add(mesh3(cylG(seg,ax,rt==null?1:Math.round(rt/r*1000)/1000),M(k),ax==='x'?l:r,ax==='y'?l:r,ax==='z'?l:r),x,y,z);};
  const Sph=(r,k,x,y,z)=>add(mesh3(sphG(20,14),M(k),r,r,r),x,y,z);
  const Dome=(r,k,x,y,z,s,dir='+z')=>{const ax=dir.endsWith('x');return add(mesh3(domeG(dir),M(k),ax?r*s:r,r,ax?r:r*s),x,y,z);};   // dir: +z -z +x -x
  const Tor=(R,r,k,ax,x,y,z)=>add(mesh3(torG(r/R,ax),M(k),R,R,R),x,y,z);
  const P=(w,h,k,face,x,y,z)=>{const a=mx(w,.001),b=mx(h,.001),f=face[1],m=add(mesh3(planeG(face),M(k),f==='x'?1:a,f==='x'?a:f==='y'?1:b,f==='z'?1:b),x,y,z);
    if(k==='fan'||k==='wheel') m.userData.spin={'-z':[0,0,-1],'+z':[0,0,1],'-y':[0,-1,0],'+y':[0,1,0],'+x':[1,0,0],'-x':[-1,0,0]}[face]||[0,0,1];   // turns about its face while the part runs
    return m;};
  const fy=y0-.003;   // just proud of the front

  /* ---- building blocks ---- */
  const cab=(k,o={})=>{ const pl=o.plinth!=null?o.plinth:mn(.07,H*.06); if(pl>0) Bz(W-.02,D-.02,pl,'dark',0,0,z0);
    const hz=H-pl,zc=z0+pl+hz/2; Bz(W,D,hz,k,0,0,z0+pl); const n=o.doors!=null?o.doors:mx(1,Math.round(W/.8));
    for(let i=1;i<n;i++) B(.008,.004,hz-.04,'dark',x0+W*i/n,fy,zc);
    for(let i=0;i<n;i++) B(.016,.02,mn(.16,hz*.18),'dkgrey',x0+W*(i+1)/n-mn(.06,W/n*.15),fy-.008,zc);
    if(o.screen) P(mn(.16,W*.3),mn(.09,hz*.12),'screen','-y',x0+W*.28,fy-.002,z0+pl+hz*.78);
    if(o.louvre) P(W*.6,hz*.22,'louvre','-y',0,fy-.002,z0+pl+hz*.18);
    if(o.side) { P(D*.7,hz*.3,'louvre','+x',x1+.003,0,zc); P(D*.7,hz*.3,'louvre','-x',x0-.003,0,zc); }
    return {pl,hz,zc}; };
  const vessel=(k,o={})=>{ const r=mn(W,D)/2*.97,leg=o.legs?mn(.14,H*.08):0,dh=mn(r*.32,H*.12),hb=mx(.02,H-leg-2*dh),zb=z0+leg+dh;
    if(leg) for(let i=0;i<3;i++){const a=i*2.094+.5;C(mn(.025,r*.12),leg+dh*.6,'dkgrey','z',r*.62*Math.cos(a),r*.62*Math.sin(a),z0+(leg+dh*.6)/2,10);}
    const m=C(r,hb,k,'z',0,0,zb+hb/2,40); Dome(r,o.cap||k,0,0,zb+hb,dh/r,'+z'); Dome(r,o.cap||k,0,0,zb,dh/r,'-z');
    if(o.bands) [zb+.01,zb+hb-.01].forEach(z=>Tor(r*1.004,mn(.008,r*.04),'grey','z',0,0,z));
    return m; };
  const hvessel=(k)=>{ const r=mn(D,H)/2*.92,dl=r*.5,L=mx(.05,W-2*dl); C(r,L,k,'x',0,0,0,40); Dome(r,k,L/2,0,0,dl/r,'+x'); Dome(r,k,-L/2,0,0,dl/r,'-x');
    [-L*.32,L*.32].forEach(x=>Bz(mn(.12,W*.06),r*1.5,mx(.01,H/2-r*.55),'dark',x,0,z0)); };
  const pipeX=(r,k)=>{ C(r,W,k,'x',0,0,0,18); [x0+.008,x1-.008].forEach(x=>C(r*1.4,.016,k,'x',x,0,0,18)); };
  const ductSec=(k='galv')=>{ B(W-.03,D,H,k,0,0,0); [x0+.012,x1-.012].forEach(x=>B(.024,D+.03,H+.03,'galv',x,0,0)); };
  const odu=()=>{ const ft=.05; [x0+W*.18,x1-W*.18].forEach(x=>Bz(.06,D*.92,ft,'dark',x,0,z0));
    const bh=H-ft; Bz(W,D*.9,bh-.02,'white',0,0,z0+ft); Bz(W+.01,D*.93,.025,'white',0,0,zt-.025); const f=-D*.45-.004;
    const nf=bh>1.05?2:1; for(let i=0;i<nf;i++){const r=mn(W*.28,bh/nf*.42),cx=x0+W*.35,cz=z0+ft+bh*(i+.5)/nf;C(r*1.05,.012,'dark','y',cx,f,cz,36);P(2*r,2*r,'fan','-y',cx,f-.008,cz);}
    P(D*.82,bh*.8,'fins','-x',x0-.003,0,z0+ft+bh/2); P(W*.94,bh*.8,'fins','+y',0,D*.45+.003,z0+ft+bh/2);
    B(W*.2,.006,bh*.32,'grey',x1-W*.15,f,z0+ft+bh*.5); B(.03,.01,.06,'dkgrey',x1-W*.07,f-.004,z0+ft+bh*.62); };
  const topFans=()=>{ Bz(W,D,.08,'dark',0,0,z0); const bh=H-.08-.14; Bz(W,D*.96,bh,'white',0,0,z0+.08);
    const n=mx(1,Math.round(W/mn(D,1.2))),r=mn(W/n,D)*.42; for(let i=0;i<n;i++){const cx=x0+W*(i+.5)/n;C(r*1.06,.14,'grey','z',cx,0,zt-.07,36);P(2*r,2*r,'fan','+z',cx,0,zt+.002);}
    P(W*.94,bh*.7,'fins','-y',0,y0+D*.02-.003,z0+.08+bh*.55); P(W*.94,bh*.7,'fins','+y',0,y1-D*.02+.003,z0+.08+bh*.55); };
  /* evaporator and condenser shells lying along the machine, at the heights of its side nozzles, so the nozzles sit on the shell heads */
  const shells=(k='blue')=>{ Bz(W,D,.08,'dark',0,0,z0);
    const hz=[...new Set((d.ports||[]).filter(p=>p.side==='L'||p.side==='R').map(p=>Math.round((H/2-H*p.pos)*1000)/1000))].sort((a,b)=>a-b);
    let zs=hz.length>=2?[hz[0],hz[hz.length-1]]:[z0+.1+H*.2,z0+.1+H*.55]; const gap=zs[1]-zs[0];
    let r=mn(D*.36,gap/2*.9,zs[0]-(z0+.1),zt-zs[1]-.02); if(r<.06){ r=mn(D*.3,(H-.1)*.2); zs=[z0+.1+r,z0+.1+2*r+.08+r]; }
    zs.forEach((z,i)=>{ C(r*(i?.92:1),W*.9,k,'x',0,0,z,32); [x0+W*.05,x1-W*.05].forEach(x=>{C(r*1.1,.05,'dkgrey','x',x,0,z,32);Dome(r*.95,'dkgrey',x+(x<0?-.025:.025),0,z,.25,x<0?'-x':'+x');}); });
    [x0+W*.2,x1-W*.2].forEach(x=>Bz(.08,r*1.4,mx(.01,zs[0]-r-(z0+.08)),'dark',x,0,z0+.08));   // saddles
    Bz(W*.26,mn(D*.2,mx(.05,D/2-r-.02)),mn(H*.6,H-.12),'grey',x0+W*.5,y0+mn(D*.1,(D/2-r)/2),z0+.08); P(.12,.07,'screen','-y',x0+W*.5,y0-.002,z0+.08+H*.45);   // control panel in front
    Sph(mn(r*.8,.22),'dkgrey',x1-W*.32,-r*.6,zs[1]+r*.75); };   // compressor on top
  const panelMod=(w,l,t,k,pv)=>{ B(w,l,t,'alu',0,0,0); const rep=pv?[mx(1,Math.round(w/1.05)),mx(1,Math.round(l/1.75))]:null;
    P(w-.03,l-.03,rep?tmat(k,rep):k,'+z',0,0,t/2+.002); P(w-.03,l-.03,'dark','-z',0,0,-t/2-.002); };
  const rack=(k,pv)=>{ const a=mn(.6,Math.atan2(mx(H-.15,.05),D*.9)),l=mn((D*.95)/Math.cos(a),(H-.05)/Math.sin(a)),t=.04;
    const sub=new THREE.Group(); const keep=G.children.length; panelMod(W,l,t,k,pv); const made=G.children.splice(keep); made.forEach(m=>sub.add(m));
    sub.rotation.x=a; sub.position.set(0,0,z0+l*Math.sin(a)/2+.04); G.add(sub);
    [x0+W*.1,x1-W*.1].forEach(x=>{Bz(.04,.04,l*Math.sin(a)*.95+.04,'alu',x,l*Math.cos(a)*.45,z0);Bz(.04,.04,.1,'alu',x,-l*Math.cos(a)*.45,z0);}); };
  const valveBody=(r,act)=>{ pipeX(r,'brass'); Sph(r*1.75,'brass',0,0,0); C(r*.45,mx(.01,H*.12),'steel','z',0,0,r*1.6+H*.05);
    if(act) Bz(mn(W*.7,mx(D,.08)),mn(mx(D,.08)*.8,.14),mx(.02,zt-r*1.6-H*.12),'dkgrey',0,0,r*1.6+H*.1);
    else B(mx(W*.6,.06),.014,.012,'red',W*.18,0,r*1.6+H*.12+.01); };

  /* ---- the parts ---- */
  if(g==='zone') { B(W,D,H,glass3(0x9ec5f0,.12,THREE.FrontSide)); }
  else if(g==='green') { B(W,D,H,'glass'); [[x0,y0],[x1,y0],[x0,y1],[x1,y1]].forEach(([x,y])=>B(.05,.05,H,'alu',x,y,0)); [y0,y1].forEach(y=>B(W,.04,.04,'alu',0,y,zt)); B(W,.05,.05,'alu',0,0,zt); }
  else if(g==='ashp'||(g==='box'&&has(/outdoor unit/))) odu();
  else if(g==='chiller'&&has(/air-cooled/)||g==='tower'&&has(/dry|closed/)) topFans();
  else if(g==='tower'&&!has(/fan cells/)) { Bz(W,D,H*.08,'dkgrey',0,0,z0); const lh=H*.4; Bz(W*.98,D*.98,H*.6,'grey',0,0,z0+H*.08);
    [['-y',0,y0-.004,W],['+y',0,y1+.004,W],['-x',x0-.004,0,D],['+x',x1+.004,0,D]].forEach(([f,x,y,w])=>P(w*.92,lh,'louvre',f,x,y,z0+H*.08+lh/2+.03));
    const r=mn(W,D)*.42; C(r,H*.32,'grey','z',0,0,z0+H*.68+H*.16,40,r*.9); Tor(r*.92,.015,'dkgrey','z',0,0,zt-.01); P(r*1.8,r*1.8,'fan','+z',0,0,zt+.002); }
  else if(g==='chiller'||g==='abs') shells(g==='abs'?'green':'blue');
  else if(g==='hp') { cab('white',{doors:1,screen:1}); P(W*.7,H*.12,'louvre','-y',0,fy-.002,z0+H*.14); }
  else if(g==='boiler') {
    if(has(/immersion/)) { const r=mn(W,D)*.3; C(r,H*.3,'white','z',0,0,zt-H*.15,24); C(r*.6,H*.68,'copper','z',0,0,z0+H*.34,16); Bz(r*1.2,r*.8,H*.1,'red',0,y0+r*.4,zt-H*.12); }
    else { const pel=has(/pellet|wood/); const bw=pel?W*.65:W; const o=x0+bw/2;
      Bz(bw-.02,D-.02,.06,'dark',o,0,z0); Bz(bw,D,H-.06,pel?'red':'white',o,0,z0+.06);
      P(bw*.8,.012,'dark','-y',o,fy-.001,z0+H*.3); P(mn(.18,bw*.4),.06,'screen','-y',o,fy-.002,z0+H*.78); B(.02,.02,.12,'dkgrey',o+bw*.38,fy-.01,z0+H*.55);
      if(pel){ Bz(W-bw-.02,D*.9,H*.95,'grey',x1-(W-bw)/2,0,z0); Bz(W-bw+.01,D*.92,.04,'dkgrey',x1-(W-bw)/2,0,z0+H*.95-.01); }
      const fr=mn(.07,bw*.08); C(fr,.35,'steel','z',o-bw*.2,D*.15,zt+.175,20); C(fr*1.25,.06,'dkgrey','z',o-bw*.2,D*.15,zt+.37,20); } }
  else if(g==='tank'||g==='tankc') { main=vessel('white',{legs:1,bands:1,cap:'white'}); B(mn(.12,W*.2),.01,.08,'grey',0,-mn(W,D)/2*.97-.004,z0+H*.6); }
  else if(g==='otank') { if(has(/pit|rock/)) { Bz(W,D,H*.92,'concrete',0,0,z0); Bz(W*.96,D*.96,.03,'dark',0,0,zt-H*.08); B(W*.9,D*.9,.02,'water',0,0,zt-H*.11); }
    else main=vessel('steel',{legs:1,bands:1}); }
  else if(g==='ice') { Bz(W,D,H*.9,'blue',0,0,z0); for(let i=1;i<6;i++){B(.03,D+.02,H*.88,'dkgrey',x0+W*i/6,0,z0+H*.45);} Bz(W*1.01,D*1.01,H*.1,'grey',0,0,z0+H*.9); }
  else if(g==='icetank') { const r=mn(W,D)*.48; main=C(r,H*.9,'concrete','z',0,0,z0+H*.45,36); C(r*1.03,H*.06,'grey','z',0,0,z0+H*.93,36); C(r*.28,H*.1,'dkgrey','z',0,0,zt-H*.02,24);      // a concrete cistern with its lid and manhole; the coils inside do not show
    for(let i=1;i<5;i++) C(r*1.006,.025,'grey','z',0,0,z0+H*.18*i,36); }
  else if(g==='exp') { if(has(/drain/)) { Bz(W,D,H*.3,'dkgrey',0,0,z0); P(W*.8,D*.8,'perf','+z',0,0,z0+H*.3+.002); }
    else if(has(/separator/)) { const r=mn(W,D)*.3; C(r,H*.6,'steel','z',0,0,0,24); Dome(r,'steel',0,0,H*.3,.5,'+z'); Dome(r,'steel',0,0,-H*.3,.5,'-z'); C(r*.25,H*.12,'brass','z',0,0,zt-H*.06); }
    else vessel('red',{legs:0}); }
  else if(g==='h2') { if(W>=H) hvessel('white'); else vessel('white',{legs:1}); [0,1].forEach(i=>B(.12,.01,.04,i?'red':'green',x0+W*.4+i*.14,y0-.004,z0+H*.75)); }
  else if(g==='bhe') { if(has(/pile/)) { C(mn(W,D)*.45,H,'concrete','z',0,0,0,24); } else { const r=mn(W,D)*.42; const m=C(r,H,'glass','z',0,0,0,16);
    [-r*.4,r*.4].forEach(x=>C(.016,H*.98,'pe','z',x,0,0,10)); C(r*.45,.05,'pe','z',0,0,z0+.03,12); Bz(r*2.4,r*2.4,.08,'concrete',0,0,zt-.08); } }
  else if(g==='well') { C(mn(W,D)*.3,H*.95,'steel','z',0,0,z0+H*.475,18); Bz(mn(W,D)*.9,mn(W,D)*.9,H*.05,'concrete',0,0,zt-H*.05); C(mn(W,D)*.22,.12,'dkgrey','z',0,0,zt+.06,18); }
  else if(g==='pump'||g==='vpump') { const pr=mn(D,H)*.11; pipeX(pr,'steel'); const hr=mn(W*.36,D*.42),k=g==='pump'?'red':'blue';
    C(hr,H*.26,k,'z',0,0,0,28); const mz=H*.13,mh=zt-.025-mz; C(hr*.82,mh,k,'z',0,0,mz+mh/2,28);
    for(let i=1;i<4;i++) Tor(hr*.83,mn(.006,hr*.05),k,'z',0,0,mz+mh*i/4); C(hr*.78,.025,'dark','z',0,0,zt-.0125,28);
    Bz(hr*.75,hr*.5,mh*.45,'dkgrey',0,-hr*.85,mz+mh*.25); Bz(hr*1.1,hr*1.1,mx(.01,z0+H/2-H*.13-z0),'dark',0,0,z0); }
  else if(g==='subpump') { const r=mn(W,D)*.42; C(r,H*.9,'steel','z',0,0,z0+H*.45,24); P(r*2*PI*.9,H*.12,'perf','-y',0,-r-.002,z0+H*.35); C(r*.3,H*.12,'pe','z',0,0,zt-H*.06,10); }
  else if(g==='comp') { Bz(W,D,.03,'dark',0,0,z0); const r=mn(W,D)*.4,h=H*.62; C(r,h,'black','z',0,0,z0+.03+h/2,28); Dome(r,'black',0,0,z0+.03+h,.6,'+z');
    C(.02,W*.4,'copper','x',x0+W*.2,0,z0+H*.4,10); C(.015,W*.4,'copper','x',x1-W*.2,0,z0+H*.7,10); Bz(r*.8,r*.5,r*.5,'dkgrey',0,-r*.8,z0+H*.4); }
  else if(g==='turb') { if(has(/wind/)) { const r=mn(W,D)*.08; C(r,H*.82,'white','z',0,0,z0+H*.41,16,r*.7); Bz(W*.3,D*.6,H*.06,'white',0,.05,zt-H*.14);
      const hy=y0+D*.15,hz=zt-H*.11,bl=mx(mn(W,D)*.48,H*.22); Sph(mn(W,D)*.07,'white',0,hy,hz); const rot=new THREE.Group(); rot.position.set(0,hy,hz); rot.userData.spin=[0,1,0]; G.add(rot);   // the rotor turns about the nacelle axis
      for(let i=0;i<3;i++){const a=i*2.094,b=B(.06,.01,bl,'white');rot.add(b);b.position.set(Math.sin(a)*bl/2,0,Math.cos(a)*bl/2);b.rotation.y=a;} }
    else { cab('grey',{doors:1,screen:1,louvre:1}); C(mn(W,D)*.15,.3,'steel','z',x1-W*.25,D*.15,zt+.15,18); } }
  else if(g==='gen') { Bz(W,D,.07,'dark',0,0,z0); Bz(W,D*.96,H-.07,'grey',0,0,z0+.07); const n=mx(2,Math.round(W/.6));
    for(let i=1;i<n;i++) B(.008,.004,H*.8,'dark',x0+W*i/n,fy,z0+H*.5); for(let i=0;i<n;i++) B(.016,.02,.12,'dkgrey',x0+W*(i+1)/n-.05,fy-.008,z0+H*.5);
    P(D*.8,H*.6,'louvre','-x',x0-.003,0,z0+H*.5); P(D*.8,H*.6,'louvre','+x',x1+.003,0,z0+H*.5);
    C(mn(.06,D*.08),.3,'steel','z',x1-W*.2,D*.2,zt+.15,18); C(mn(.08,D*.1),.04,'dkgrey','z',x1-W*.2,D*.2,zt+.31,18); }
  else if(g==='fan') { const r=mn(D,H)*.42; C(r,W*.84,'galv','x',0,0,0,32); [x0+.015,x1-.015].forEach(x=>C(r*1.12,.03,'galv','x',x,0,0,32));
    [-W*.2,W*.2].forEach(x=>Tor(r*1.005,.008,'galv','x',x,0,0)); P(r*1.9,r*1.9,'fan','-x',x0-.004,0,0); P(r*1.9,r*1.9,'fan','+x',x1+.004,0,0); Bz(r*.7,r*.6,r*.5,'dkgrey',0,0,r*.9); Bz(W*.6,D*.7,mx(.01,zt-r-z0-(zt-r*1.1)),'dark',0,0,z0); }
  else if(g==='wheel') { Bz(W,D,H,'galv',0,0,z0); P(mn(D,H)*.8+0*W,mn(D,H)*.8,'wheel','-y',0,fy-.002,0); Bz(W*.3,.1,.1,'dkgrey',x1-W*.25,y0-.05,z0+H*.08); }
  else if(g==='coil') { ductSec(); P(W*.72,H*.8,'fins','-y',0,fy-.002,0); [x1-W*.1,x1-W*.2].forEach((x,i)=>C(.022,H*.9,'copper','z',x,y0-.03,0,12)); }
  else if(g==='heater') { ductSec(); Bz(W*.4,.08,H*.4,'grey',0,y0-.04,-H*.1); B(W*.3,.004,.03,'yellow',0,y0-.082,H*.05); }
  else if(g==='humid') { ductSec(); B(W*.6,.01,H*.75,'grey',0,fy,0); C(mn(W,H)*.15,.012,'glass','y',0,fy-.008,H*.08,28); B(.03,.02,.12,'dkgrey',W*.25,fy-.015,0);
    if(has(/steam/)) Bz(W*.3,D*.6,H*.3,'white',0,y0-D*.3,zt); }
  else if(g==='wheelhx') { if(has(/rotary/)) { Bz(W,D,H,'galv',0,0,z0); P(mn(W,H)*.85,mn(W,H)*.85,'wheel','-y',0,fy-.002,0); }
    else { Bz(W,D,H,'white',0,0,z0); P(W*.8,H*.8,'xflow','-y',0,fy-.002,0); [x0+W*.1,x1-W*.1].forEach(x=>B(.02,.02,.1,'dkgrey',x,fy-.01,0)); } }
  else if(g==='split'||g==='comb') { const br=d.ports.filter(p=>p.id!=='in'&&p.id!=='out');
    if(d.fluid==='a'){ Bz(W,D,H,'galv',0,0,z0); for(let x=1;x<br.length;x++) Bz(.03,D*1.04,H*1.04,'dkgrey',x0+W*x/br.length,0,z0-H*.02); }
    else { const r=mn(D,H)*.38; C(r,W*.98,d.fluid==='r'?'copper':'steel','x',0,0,0,20); br.forEach(p=>C(r*.55,H*.5,'brass','z',(p.pos-.5)*W,0,H*.25,14)); } }
  else if(g==='trunk') { Bz(W,D,H,'galv',0,0,z0); for(let x=1;x<8;x++) Bz(.04,D*1.05,H*1.05,'dkgrey',x0+W*x/8,0,z0-H*.025); }
  /* commercial systems */
  else if(g==='vav') { B(W*.72,D,H,'galv',W*.06,0,0); C(mn(D,H)*.36,W*.24,'galv','x',x0+W*.12,0,0,28); B(.024,D+.03,H+.03,'galv',x1-W*.08,0,0); B(W*.16,D*.9,H*.9,'galv',x1-W*.08,0,0); Bz(W*.26,.1,H*.5,'grey',-W*.08,y0-.05,-H*.2);
    if(has(/hot-water/)) [-.04,.04].forEach(x=>C(.014,.18,'copper','y',x1-W*.2+x,y0-.06,-H*.1,10)); else if(has(/electric/)) Bz(W*.16,.12,H*.7,'dkgrey',x1-W*.22,y0-.06,-H*.35); }
  else if(g==='doas'||g==='mua'||g==='exhr') { [y0+D*.1,y1-D*.1].forEach(y=>Bz(W,.08,.1,'dark',0,y,z0)); const bh=H-.1,n=mx(2,Math.round(W/.9)); Bz(W,D,bh,'white',0,0,z0+.1); for(let i=1;i<n;i++) B(.012,.006,bh*.96,'dkgrey',x0+W*i/n,fy,.05);
    for(let i=0;i<n;i++) B(.02,.03,.14,'dkgrey',x0+W*(i+1)/n-.08,fy-.012,.05); if(g!=='mua'){ B(W,.006,.012,'dkgrey',0,fy,.05); P(mn(W/n*.8,bh*.42),mn(W/n*.8,bh*.42),'wheel','-y',x0+W*(1.5)/n,fy-.005,.05); }
    P(D*.8,bh*.34,'louvre','-x',x0-.003,0,H*.24); P(mn(W/n*.6,bh*.36),mn(W/n*.6,bh*.36),'fan','-y',x1-W*.5/n,fy-.005,H*.22); }
  else if(g==='fcu'||g==='vrfi') { Bz(W,D,H*.92,'galv',0,0,z0+H*.08); B(W*.96,.012,H*.6,'dark',0,fy,0); P(W*.9,H*.5,'louvre','-y',0,fy-.01,0); Bz(W*.2,D*.3,H*.5,'grey',x1-W*.02,y1-D*.3,z0+H*.2); Bz(W*.96,D*.8,.02,'steel',0,0,z0); [[-1,-1],[-1,1],[1,-1],[1,1]].forEach(([i,j])=>C(.008,.25,'steel','z',i*W*.44,j*D*.44,zt+.12,8)); }
  else if(g==='beam2') { Bz(W,D,.03,'white',0,0,z0); P(W*.94,D*.42,'perf','-z',0,0,z0-.002); [-1,1].forEach(j=>B(W*.94,.03,.004,'dark',0,j*D*.4,z0-.003)); if(has(/active/)) { Bz(W*.96,D*.5,H*.8,'galv',0,0,z0+.03); C(H*.3,D*.3,'galv','y',x0+W*.15,D*.35,0,20); } else for(let i=0;i<12;i++) B(.004,D*.7,H*.55,'alu',x0+W*(i+.5)/12,0,0); [-.05,.05].forEach(y=>C(.011,W*.98,'copper','x',0,y,H*.1,10)); }
  else if(g==='bbox') { B(W,D,H,'galv',0,0,0); P(W*.3,H*.5,'grey','-y',x0+W*.22,fy-.002,0); [[-1,-1],[-1,1],[1,-1],[1,1]].forEach(([i,j])=>C(.008,.25,'steel','z',i*W*.44,j*D*.4,zt+.12,8)); for(let i=0;i<8;i++) C(i%2?.014:.009,.12,'copper','x',x1+.05,y0+D*(i+.5)/8,-H*.1,8); }
  else if(g==='decoup') { const r=mn(W,D)*.42; C(r,H*.86,'blue','z',0,0,z0+H*.08+H*.43,28); Dome(r,'blue',0,0,z0+H*.94,.35,'+z'); Dome(r,'blue',0,0,z0+H*.08,.3,'-z'); Bz(W*.9,D*.9,H*.04,'dark',0,0,z0); }
  else if(g==='hood') { const lip=H*.35; Bz(W,D,lip,'steel',0,0,z0); Bz(W*.72,D*.72,H*.3,'steel',0,D*.08,z0+lip); Bz(W*.3,D*.42,H*.35,'galv',0,D*.12,z0+H*.65); P(W*.92,D*.8,'louvre','-z',0,0,z0-.002); for(let i=0;i<3;i++) C(.05,.02,'glass','z',x0+W*(i+.5)/3,y0+D*.2,z0-.01,14);
    P(W*.96,lip*.35,'perf','-y',0,fy-.002,z0+lip*.7); }
  else if(g==='kfan') { const r=mn(W,H)*.4; Bz(W,D*.9,.06,'dark',0,0,z0); C(r,D*.5,has(/smoke/)?'red':'galv','y',0,0,0,36); C(r*.55,.03,'dark','y',0,-D*.26,0,28); P(r,r,'fan','-y',0,-D*.28,0); B(r*.9,D*.5,r*.7,has(/smoke/)?'red':'galv',x1-r*.45,0,r*.62); C(r*.4,x1*.9,'galv','x',x0/2,0,0,20); Bz(r*.7,D*.26,r*.6,'dkgrey',0,D*.36,z0+.06); }
  else if(g==='tower'&&has(/fan cells/)) { const n=mx(1,Math.min(8,Math.round(comNum(u,'cells')))),cw=W/n; Bz(W,D,H*.08,'dkgrey',0,0,z0); Bz(W*.99,D*.98,H*.7,'grey',0,0,z0+H*.08); [['-y',0,y0-.004,W],['+y',0,y1+.004,W]].forEach(([f,x,y,w])=>P(w*.94,H*.4,'louvre',f,x,y,z0+H*.32));
    for(let i=0;i<n;i++){ const cx=x0+cw*(i+.5),r=mn(cw,D)*.42; C(r,H*.22,'grey','z',cx,0,zt-H*.11,36,r*.92); P(r*1.8,r*1.8,'fan','+z',cx,0,zt+.002); if(i) B(.02,D,H*.68,'dkgrey',x0+cw*i,0,z0+H*.42); } }
  else if(g==='duct') { ductSec(); if(has(/attenuator/)) P(W*.85,H*.85,'perf','-y',0,fy-.002,0);
    else if(has(/fresh-air|intake|exhaust/)) P(D*.9,H*.9,'louvre','-x',x0-.03,0,0);
    else if(has(/variable|vav/)) { C(mn(D,H)*.3,W*.2,'galv','x',x0-W*.05,0,0,24); Bz(W*.25,.08,H*.35,'dkgrey',x0+W*.25,y0-.04,-H*.15); }
    else if(has(/mixing/)) P(W*.6,D*.7,'louvre','+z',0,0,zt+.002); }
  else if(g==='damper') { [y1-.015].forEach(y=>B(W,.03,H,'galv',0,y,0)); [z0+.015,zt-.015].forEach(z=>B(W,D,.03,'galv',0,0,z));
    const n=mx(2,Math.round(H/.12)); for(let i=0;i<n;i++){const b=B(W*.12,D-.06,.006,'galv',0,0,z0+H*(i+.5)/n);b.rotation.y=.6;} Bz(.08,.06,.12,'dkgrey',0,y1+.03,-.06); }
  else if(g==='filter') { ductSec(); P(W*.8,H*.8,'pleat','-y',0,fy-.002,0); B(.12,.02,.02,'dkgrey',0,fy-.012,H*.35); }
  else if(g==='ahu'||g==='ahuc') { [y0+D*.1,y1-D*.1].forEach(y=>Bz(W,.08,.1,'dark',0,y,z0)); const bh=H-.1; Bz(W,D,bh,'white',0,0,z0+.1);
    const n=mx(2,Math.round(W/.9)); for(let i=0;i<n;i++){const cx=x0+W*(i+.5)/n,dw=W/n; B(dw-.04,.006,bh-.08,'grey',cx,fy,z0+.1+bh/2); B(.03,.02,.12,'dkgrey',cx+dw*.35,fy-.012,z0+.1+bh*.55);}
    C(mn(bh,W/n)*.18,.01,'glass','y',x0+W*(n-.5)/n,fy-.008,z0+.1+bh*.72,24); }
  else if(g==='grille') { Bz(W*.9,D*.8,H*.9,'galv',0,D*.1,z0+H*.05); B(W,.02,H,'white',0,y0+.01,0); P(W*.9,H*.85,'louvre','-y',0,y0-.002,0); }
  else if(g==='diff') { Bz(W*.7,D*.7,H*.7,'galv',0,0,z0+H*.3); C(mn(W,D)*.2,H*.3,'galv','z',0,0,zt,24); Bz(W,D,H*.12,'white',0,0,z0); P(W*.96,D*.96,'diff','-z',0,0,z0-.002); }
  else if(g==='coolbeam') { B(W,D,H,'white'); P(W*.95,D*.9,'slots','-z',0,0,z0-.002); }
  else if(g==='idu') { const bd=D*.85; Bz(W,bd,H*.8,'white',0,y1-bd/2,z0+H*.2); C(H*.22,W,'white','x',0,y0+H*.22,z0+H*.22,24); P(W*.9,H*.1,'dark','-z',0,y0+bd*.4,z0+H*.1);
    B(W*.88,.01,H*.06,'grey',0,y0+.02,z0+H*.1); P(.05,.012,'ledb','-y',x1-W*.12,y0+H*.22-H*.22-.002+.002,z0+H*.5); }
  else if(g==='box'&&has(/fan-coil/)) { cab('white',{doors:1,plinth:0}); P(W*.85,D*.6,'louvre','+z',0,0,zt+.002); }
  else if(g==='phe'||g==='hx'&&W<H*1.2) { const fp=mn(.06,W*.13); Bz(W,D*.9,H*.04,'dark',0,0,z0);
    B(fp,D,H*.9,'blue',x0+fp/2,0,z0+H*.04+H*.45); B(fp,D*.94,H*.84,'blue',x1-fp*1.5,0,z0+H*.04+H*.42);
    const pl=x1-fp*2-(x0+fp); B(pl,D*.82,H*.8,'plates',x0+fp+pl/2,0,z0+H*.04+H*.4); Bz(W,.05,.05,'steel',0,0,zt-.05);
    [[1,1],[1,-1],[-1,1],[-1,-1]].forEach(([a,b])=>{const y=a*D*.5,z=z0+H*.04+H*.45+b*H*.4;C(.012,W,'steel','x',0,y,z,10);[x0+fp+.01,x1-fp-.01].forEach(x=>C(.022,.02,'dkgrey','x',x,y,z,6));}); }
  else if(g==='hx') { hvessel('steel'); const r=mn(D,H)/2*.92; [x0+W*.12,x1-W*.12].forEach(x=>{C(r*1.08,.06,'blue','x',x,0,0,32);}); [-W*.2,W*.2].forEach(x=>C(r*.18,r*.4,'steel','z',x,0,r*1.05,16)); }
  else if(g==='header'||g==='hbus') { const vert=H>W; const r=mn(vert?W:H,D)*.28,L=vert?H*.92:W*.92;
    C(r,L,'red',vert?'z':'x',0,0,0,20); const n=mx(2,Math.round(L/.25));
    for(let i=0;i<n;i++){const s=-L/2+L*(i+.5)/n; const x=vert?0:s,z=vert?s:0; C(r*.45,D*.4,'brass','y',x,y0+D*.25,z,12); Sph(r*.55,'brass',x,y0+D*.08,z); C(r*.35,r*1.2,'dkgrey','z',x,y0+D*.08,z+r*.6,10);}
    [-L*.4,L*.4].forEach(s=>Bz(r*1.5,D*.4,r*.6,'dkgrey',vert?0:s,y1-D*.2,vert?s-r*.3:-r*.3)); }
  else if(g==='tee') { const r=mn(D,H)*.25; pipeX(r,'steel'); C(r,H/2,'steel','z',0,0,-H/4,18); Sph(r*1.15,'steel',0,0,0); }
  else if(g==='valve'||g==='valve3') { const r=mn(D,H)*.14; valveBody(r,g==='valve3'||has(/motor|control|actuat|three|mixing|zone|balanc/)); if(g==='valve3') C(r,H*.42,'brass','z',0,0,-H*.21,18); }
  else if(g==='check') { const r=mn(D,H)*.14; pipeX(r,'brass'); C(r*1.6,W*.5,'brass','x',0,0,0,20); Dome(r*1.2,'brass',0,0,r*1.5,.6,'+z'); }
  else if(g==='strainer') { const r=mn(D,H)*.13; pipeX(r,'brass'); Sph(r*1.5,'brass',0,0,0); const m=C(r*1.15,H*.42,'brass','z',W*.1,0,-H*.18,18); m.rotation.y=.6; C(r*1.3,.03,'dkgrey','z',W*.2,0,-H*.36,6); }
  else if(g==='eev') { const r=mn(D,H)*.15; pipeX(r,'copper'); Sph(r*1.6,'brass',0,0,0); C(mn(W,D)*.3,H*.4,'black','z',0,0,H*.22,20); }
  else if(g==='meter') { const r=mn(D,H)*.13; pipeX(r,'brass'); C(r*1.6,W*.45,'brass','x',0,0,0,20); Bz(W*.5,D*.6,H*.32,'white',0,0,r*1.5); P(W*.35,H*.12,'screen','-y',0,-D*.3-.002,r*1.5+H*.18); }
  else if(g==='rad') { Bz(W,D*.7,H*.85,'radiator',0,0,z0+H*.12); Bz(W,D*.7,.02,'white',0,0,z0+H*.97-.02);
    [x0+W*.15,x1-W*.15].forEach(x=>Bz(.04,D*.3,.06,'dkgrey',x,y1-D*.15,z0+H*.7)); [x0+.03,x1-.03].forEach(x=>{C(.012,H*.12,'steel','z',x,0,z0+H*.06,10);C(.02,.06,'white','z',x,0,z0+H*.1,12);}); }
  else if(g==='panelrad') { B(W,D,H,'white'); P(W*.96,H*.94,has(/underfloor/)?'loop':'slots','-y',0,fy-.001,0); }
  else if(g==='pv'||g==='pvt'||g==='col') { const k=g==='col'?(has(/vacuum|tube/)?'tubes':'collector'):'pv';
    if(has(/trough/)) { const r=mn(D,H)*.45; MAT3.trough=MAT3.trough||shared3(new THREE.MeshStandardMaterial({color:0xe8edf2,metalness:.9,roughness:.08,side:THREE.DoubleSide}));
      add(mesh3(geo3('trough',()=>{const g=new THREE.CylinderGeometry(1,1,1,24,1,true,PI/2,PI);g.rotateZ(-PI/2);return g;}),MAT3.trough,W,r,r),0,0,z0+mn(D,H)*.5);
      C(.02,W,'black','x',0,0,z0+mn(D,H)*.5,10); [x0+.05,x1-.05].forEach(x=>Bz(.05,.05,mn(D,H)*.5,'alu',x,0,z0)); }
    else if(H<.3) panelMod(W,D,H,has(/unglazed|mat/)?'black':k,k==='pv');
    else rack(k,k==='pv');
    if(g==='pvt') Bz(W*.9,D*.3,mn(.08,H*.1),'dkgrey',0,D*.3,z0); }
  else if(g==='grid'||g==='gasgrid') { cab('cream',{doors:1,plinth:0}); B(W*.5,.004,H*.32,'glass',0,fy-.004,z0+H*.6); P(W*.42,H*.26,'meterface','-y',0,fy+.002,z0+H*.6);
    C(.022,.5,g==='grid'?'dkgrey':'yellow','z',W*.25,D*.2,z0-.25,12); }
  else if(g==='emeter'||g==='ctrl'||g==='sensor'&&!has(/irradiance/)) { if(g==='sensor') { C(mn(W,D)*.12,H*.55,'steel','z',0,0,z0+H*.275,10); Bz(W*.7,D*.7,H*.4,'white',0,0,z0+H*.55); }
    else { B(W,D,H,'white'); P(W*.6,H*.25,'screen','-y',0,fy-.001,H*.15); [-.3,0,.3].forEach(s=>B(.018,.008,.018,'dkgrey',W*s*.6,fy-.004,-H*.2)); } }
  else if(g==='sensor') { Bz(W*.8,D*.8,H*.4,'white',0,0,z0); Dome(mn(W,D)*.3,'glass',0,0,z0+H*.4,1,'+z'); Sph(mn(W,D)*.12,'black',0,0,z0+H*.42); }
  else if(g==='inv'||g==='rect') { B(W,D*.75,H,'white',0,-D*.125,0); for(let i=0;i<8;i++) B(W*.9,D*.25,.006,'alu',0,y1-D*.125,z0+H*(i+.5)/8);
    P(W*.3,H*.1,'screen','-y',0,y0-.002,H*.2); P(W*.15,.01,'ledg','-y',0,y0-.002,H*.05); }
  else if(g==='bat') { B(W,D,H,'white'); [x0,x1].forEach(x=>C(D/2,H,'white','z',x*.98,0,0,16)); P(.012,H*.5,'ledg','-y',x0+W*.12,fy-.001,0); P(W*.3,.02,'grey','-y',0,fy-.001,zt-H*.12); }
  else if(g==='acbus'||g==='dcbus') { B(W,D,H,'grey'); const n=mx(2,Math.round(W/.5)); for(let i=0;i<=n;i++) B(.04,D+.02,H+.02,'dkgrey',x0+W*i/n*.98+W*.01,0,0); }
  else if(g==='panel') { cab('grey',{doors:1,plinth:0}); P(W*.5,H*.2,'glass','-y',0,fy-.004,zt-H*.25); }
  else if(g==='xfmr') { Bz(W,D*.55,H*.75,'green',0,0,z0); for(let i=0;i<7;i++){const x=x0+W*(i+.5)/7;[y0+D*.11,y1-D*.11].forEach(y=>Bz(.01,D*.22,H*.6,'green',x,y,z0+H*.08));}
    [-.3,0,.3].forEach(s=>{C(.03,H*.2,'porcelain','z',W*s,0,z0+H*.85,12);[.78,.86,.94].forEach(f=>Tor(.04,.01,'porcelain','z',W*s,0,z0+H*f));}); }
  else if(g==='ev') { Bz(W*.8,D*.8,.03,'dkgrey',0,0,z0); Bz(W*.5,D*.55,H*.97,'white',0,0,z0+.03); P(W*.3,H*.1,'screen','-y',0,-D*.275-.002,z0+H*.8); Bz(W*.2,D*.15,H*.1,'dark',0,-D*.35,z0+H*.55);
    Tor(mn(W,D)*.18,.012,'black','y',W*.3,0,z0+H*.45); P(W*.3,.01,'ledg','-y',0,-D*.275-.002,z0+H*.92); }
  else if(g==='server') { B(W,D,H,'black'); P(W*.92,H*.95,'perf','-y',0,fy-.001,0); [.85,.88].forEach((f,i)=>P(.02,.01,i?'ledb':'ledg','-y',x1-W*.12,fy-.002,z0+H*f)); }
  else if(g==='fc'||g==='elz'||g==='load'||g==='box') { cab(g==='load'?'white':'grey',{screen:1,louvre:g!=='load',side:g==='fc'||g==='elz'}); if(g==='elz') [x0+W*.25,x1-W*.25].forEach(x=>C(mn(W,D)*.08,.2,'steel','z',x,0,zt+.1,12)); }
  else if(g==='ground') { if(has(/earth-to-air|duct/)) { C(mn(D,H)*.4,W,'pe','x',0,0,0,24); C(mn(D,H)*.3,H*.8,'pe','z',x0+.2,0,zt-H*.4,16); }
    else { const n=mx(2,Math.round(W/.4)); for(let i=0;i<n;i++){const x=x0+W*(i+.5)/n;C(.016,D*.9,'pe','y',x,0,0,8);if(i<n-1){const y=(i%2?-1:1)*D*.45;C(.016,W/n,'pe','x',x+W/n/2,y,0,8);}} } }
  else if(g==='pool') { const t=.15; Bz(W,D,.08,'concrete',0,0,z0); [[0,y0+t/2,W,t],[0,y1-t/2,W,t]].forEach(([x,y,w,dd])=>Bz(w,dd,H,'concrete',x,y,z0)); [[x0+t/2,0],[x1-t/2,0]].forEach(([x,y])=>Bz(t,D,H,'concrete',x,y,z0));
    P(W-2*t,D-2*t,'tiles','+z',0,0,z0+.081); B(W-2*t,D-2*t,H*.85,'water',0,0,z0+.08+H*.425); Bz(W+.1,D+.1,.04,'white',0,0,zt-.02);
    [-.25,.25].forEach(s=>C(.02,H*.9,'steel','z',x1-t-.1,s,z0+H*.5,8)); }
  else if(g==='subsea') { hvessel('yellow'); }
  else if(g==='intake') { Bz(W,D,H*.85,'concrete',0,0,z0); P(W*.8,D*.8,'perf','+z',0,0,z0+H*.85+.002); C(mn(D,H)*.2,W*.3,'pe','x',x1,0,z0+H*.3,16); }
  else if(g==='dhw') { if(has(/shower/)) { B(W*.55,D*.35,H*.16,'steel',0,y1-D*.25,0); C(mn(W,D)*.08,D*.2,'dark','y',0,y0+D*.35,0,16); C(.012,H*.9,'steel','z',x1-W*.2,y1-D*.1,0,10); const h=C(mn(W,D)*.3,.02,'steel','z',0,0,zt-.02,24); h.rotation.x=.4; C(.008,H*.4,'steel','y',0,y1-D*.3,zt-.04,8); }
    else { Bz(W,D,H*.35,'white',0,0,z0); P(W*.75,D*.7,'steel','+z',0,0,z0+H*.35+.001); C(.012,H*.4,'steel','z',0,y1-D*.15,z0+H*.55,12); C(.01,D*.4,'steel','y',0,y1-D*.35,z0+H*.74,12); B(.05,.01,.008,'steel',.03,y1-D*.15,z0+H*.78); } }
  else cab('grey',{screen:1});
  /* a nozzle whose line misses the body gets a short pipe tail into the body, so the pipe meets the part square on */
  if(g!=='zone'&&g!=='green'){ G.updateMatrixWorld(true); const ms=[]; G.traverse(o=>{if(o.isMesh)ms.push(o);}); const rc=ray3(),seen=new Set();
    (d.ports||[]).forEach(p=>{ const lr=p.side==='L'||p.side==='R'; const o=lr?new THREE.Vector3(p.side==='R'?x1:x0,0,H/2-H*p.pos):new THREE.Vector3((p.pos-.5)*W,0,p.side==='T'?zt:z0);
      const dir=lr?new THREE.Vector3(p.side==='R'?-1:1,0,0):new THREE.Vector3(0,0,p.side==='T'?-1:1),key=[o.x,o.z,p.side].map(v=>typeof v==='number'?v.toFixed(3):v).join(); if(seen.has(key)) return; seen.add(key);
      rc.set(o.clone().addScaledVector(dir,-.004),dir); rc.far=lr?W:H; if(rc.intersectObjects(ms,false).length) return;
      const L=lr?W/2:H/2,c=o.clone().addScaledVector(dir,L/2); C(mn(.02,mn(W,D,H)*.08),L,'steel',lr?'x':'z',c.x,c.y,c.z,12); }); }
  return {grp:G,main};
}

/* a PV / collector module lying on the roof slope: frame, glass with its cells, backsheet */
function panel3(u,W,L){ const d=defOf(u),g=d.glyph,nm=d.name.toLowerCase(); const G=new THREE.Group(),t=.04;
  const k=g==='col'?(/vacuum|tube/.test(nm)?'tubes':'collector'):'pv';
  const fr=mesh3(boxG(),mt('alu'),W,L,t); G.add(fr);
  const rep=k==='pv'?[Math.max(1,Math.round(W/1.05)),Math.max(1,Math.round(L/1.75))]:null;
  const top=mesh3(planeG('+z'),rep?tmat(k,rep):tmat(k),W-.03,L-.03,1); top.position.z=t/2+.002; G.add(top);
  return G; }
