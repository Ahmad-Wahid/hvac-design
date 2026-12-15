/* Parts catalog + schematic symbol drawing.
   Scope: the hot-water system (heat pump or boiler, pump, cylinder, tap). */
const FLUIDS = {
  w:{name:'Hot water',color:'#e8452c',dash:'',bw:''},
  p:{name:'AC electricity',color:'#2563eb',dash:'5 3',bw:''},
  d:{name:'DC electricity',color:'#d9480f',dash:'2 3',bw:''},
  g:{name:'Natural gas',color:'#0f9d58',dash:'7 3',bw:''}
};
const CATS = {G:'Heat source',W:'Circulation',S:'Storage',T:'Draw-off',P:'Electricity',F:'Fuel'};
const CAT_FLUID = {G:'w',W:'w',S:'w',T:'w',P:'p',F:'g'};
const K = '#1b2635';
const sw = 1.35;
const _P=(d,x='')=>`<path d="${d}" fill="none" stroke="${K}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
const _R=(x,y,w,h,e='',fill='#fff')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${K}" stroke-width="${sw}" stroke-linejoin="round" ${e} rx="1.6"/>`;
const _C=(cx,cy,r,e='',fill='#fff')=>`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${K}" stroke-width="${sw}" ${e}/>`;
const _T=(x,y,s,sz=8,e='')=>`<text x="${x}" y="${y}" font-size="${sz}" font-family="'IBM Plex Sans',Inter,'Segoe UI',system-ui,sans-serif" font-weight="500" text-anchor="middle" dominant-baseline="central" fill="${K}" ${e}>${s}</text>`;
const _L=(x1,y1,x2,y2,e='')=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${K}" stroke-width="${sw}" ${e}/>`;
function zig(x0,y0,x1,y1,n=4,a=4){ // zigzag from p0 to p1 with n teeth
  const dx=x1-x0, dy=y1-y0, L=Math.hypot(dx,dy)||1, nx=-dy/L, ny=dx/L; let d=`M${x0},${y0}`;
  for(let i=0;i<n;i++){ const t1=(i+.25)/n,t2=(i+.75)/n; d+=` L${x0+dx*t1+nx*a},${y0+dy*t1+ny*a} L${x0+dx*t2-nx*a},${y0+dy*t2-ny*a}`; }
  return d+` L${x1},${y1}`;
}
const mn=(...a)=>Math.min(...a);
const fs=(r,k=.3)=>Math.max(6,Math.min(11,mn(r.w,r.h)*k));

const GL = {
  box:{w:56,h:44,draw:(r,c)=>_R(r.x,r.y,r.w,r.h)+_T(r.cx,r.cy,c||'',fs(r,.28),'font-weight="bold"')},
  pump:{w:40,h:40,ports:'L50=in,R50=out,T50:p=pwr>in,B50:p=pwr2>in',draw:(r)=>{const rad=mn(r.w,r.h)/2-1;return _C(r.cx,r.cy,rad)+`<polygon points="${r.cx-rad*.45},${r.cy-rad*.55} ${r.cx+rad*.62},${r.cy} ${r.cx-rad*.45},${r.cy+rad*.55}" fill="#fff" stroke="${K}" stroke-width="${sw}"/>`;}},
  tank:{w:62,h:112,ports:'L12=top_in,L50=mid_in,L90=bot_in,R12=top_out,R36=mid_out,R60=hot_out,R90=bot_in2',draw:(r,c)=>{let s=`<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="${mn(r.w/2.4,16)}" fill="#fff" stroke="${K}" stroke-width="${sw}"/>`;for(let i=0;i<3;i++){const y=r.y+r.h*(.28+.27*i);s+=_C(r.x+r.w*.34,y,3.2)+_L(r.x+r.w*.34-3,y,r.x+r.w*.34+3,y);s+=_T(r.x+r.w*.62,y,'T'+(i+1),5.5);}return s;}},
  hp:{w:92,h:96,ports:'L20=cond_in,L52=cond_out,R20=evap_out,R52=evap_in',draw:(r)=>_R(r.x,r.y,r.w,r.h)+_R(r.x+6,r.y+14,r.w*.3,r.h*.5)+_R(r.x+r.w-6-r.w*.3,r.y+14,r.w*.3,r.h*.5)+_P(zig(r.x+6+r.w*.15,r.y+18,r.x+6+r.w*.15,r.y+r.h*.5+10,4,4))+_P(zig(r.x+r.w-6-r.w*.15,r.y+18,r.x+r.w-6-r.w*.15,r.y+r.h*.5+10,4,4))+_C(r.cx,r.y+r.h*.72,6)+_P(`M${r.x+6+r.w*.3},${r.y+r.h*.35} H${r.x+r.w-6-r.w*.3}`)+`<polygon points="${r.cx-5},${r.y+r.h*.35-4} ${r.cx+5},${r.y+r.h*.35+4} ${r.cx+5},${r.y+r.h*.35-4} ${r.cx-5},${r.y+r.h*.35+4}" fill="#fff" stroke="${K}" stroke-width="${sw}"/>`+_P(`M${r.x+6+r.w*.15},${r.y+r.h*.5+10} V${r.y+r.h*.72} H${r.cx-6} M${r.cx+6},${r.y+r.h*.72} H${r.x+r.w-6-r.w*.15} V${r.y+r.h*.5+10}`)},
  boiler:{w:70,h:96,ports:'R20=flow>out,R52=return>in,T50:g=gas>in',draw:(r)=>_R(r.x,r.y,r.w,r.h)+_R(r.x+8,r.y+10,r.w-16,r.h*.28,'','#eef2f7')+_C(r.x+r.w*.3,r.y+10+r.h*.14,3.5)+_C(r.x+r.w*.7,r.y+10+r.h*.14,3.5)+
    `<path d="M${r.cx},${r.y+r.h*.46} C${r.cx+11},${r.y+r.h*.58} ${r.cx+9},${r.y+r.h*.7} ${r.cx},${r.y+r.h*.84} C${r.cx-9},${r.y+r.h*.7} ${r.cx-11},${r.y+r.h*.58} ${r.cx},${r.y+r.h*.46} Z" fill="#f59e0b" stroke="${K}" stroke-width="${sw}" stroke-linejoin="round"/>`+_P(`M${r.cx},${r.y+r.h*.62} C${r.cx+4},${r.y+r.h*.68} ${r.cx+3},${r.y+r.h*.75} ${r.cx},${r.y+r.h*.8}`)},
  gasgrid:{w:56,h:56,ports:'R50:g=gas>out',draw:(r)=>_R(r.x,r.y,r.w,r.h,'','#e3f4ea')+`<path d="M${r.cx},${r.y+r.h*.16} C${r.cx+9},${r.y+r.h*.3} ${r.cx+8},${r.y+r.h*.46} ${r.cx},${r.y+r.h*.6} C${r.cx-8},${r.y+r.h*.46} ${r.cx-9},${r.y+r.h*.3} ${r.cx},${r.y+r.h*.16} Z" fill="#0f9d58" stroke="${K}" stroke-width="${sw}" stroke-linejoin="round"/>`+_T(r.cx,r.y+r.h*.8,'GAS',fs(r,.2),'font-weight="bold"')},
  ashp:{w:92,h:96,ports:'R20=cond_out>out,R52=cond_in>in,T50:p=pwr>in',draw:(r)=>`<g transform="translate(${2*r.cx},0) scale(-1,1)">${GL.hp.draw(r)}</g>`+_C(r.x+r.w*.82,r.y+8,7)+_T(r.x+r.w*.82,r.y+8,'+',8)},   // mirrored: air comes in on the left, the water nozzles are on the right
  /* Electrical parts. Their nozzles carry electricity (fluid 'p'): a wire joins them to each other and to the power inlet of a heat pump or circulator pump.
     Every nozzle of one part is the same busbar, so use whichever is closest. */
  pv:{w:64,h:48,ports:'R50:d=out>out',draw:(r)=>_R(r.x,r.y,r.w,r.h,'','#e9f1fb')+_L(r.x+r.w/3,r.y,r.x+r.w/3,r.y+r.h)+_L(r.x+2*r.w/3,r.y,r.x+2*r.w/3,r.y+r.h)+_L(r.x,r.cy,r.x+r.w,r.cy)},
  bat:{w:60,h:40,ports:'L50:d=bus,R50:d=bus2,T50:d=bus3,B50:d=bus4',draw:(r)=>_R(r.x,r.y+3,r.w-4,r.h-3,'','#eaf6ec')+_R(r.x+r.w-4,r.y+r.h/2-4,3,8,'',K)+_T(r.cx-2,r.cy+2,'+ −',9,'font-weight="bold"')},
  /* DC bus: one busbar that PV, battery and the DC nozzles of converters all land on, so none of them has to sit in series with another. */
  dcbus:{w:96,h:28,ports:'L50:d=b1,R50:d=b2,T20:d=b7,T50:d=b3,T80:d=b8,B20:d=b4,B50:d=b5,B80:d=b6',draw:(r)=>_R(r.x,r.y+4,r.w,r.h-8,'','#fde6d3')+_T(r.cx,r.cy,'DC BUS',8,'font-weight="bold"')},
  /* AC bus: the same busbar for AC wires, to join several AC parts (house, grid, converters) without chaining them. */
  acbus:{w:96,h:28,ports:'L50:p=b1,R50:p=b2,T20:p=b7,T50:p=b3,T80:p=b8,B20:p=b4,B50:p=b5,B80:p=b6',draw:(r)=>_R(r.x,r.y+4,r.w,r.h-8,'','#e3edfb')+_T(r.cx,r.cy,'AC BUS',8,'font-weight="bold"')},
  /* Heat bus: a header for hot-water pipes, so several heat pumps, pumps, cylinders and taps can meet at one point. */
  hbus:{w:96,h:28,ports:'L50=b1>bi,R50=b2>bi,T20=b7>bi,T50=b3>bi,T80=b8>bi,B20=b4>bi,B50=b5>bi,B80=b6>bi',draw:(r)=>_R(r.x,r.y+4,r.w,r.h-8,'','#fde0d6')+_T(r.cx,r.cy,'HEAT BUS',8,'font-weight="bold"')},
  /* Converters. DC side (PV, battery) and AC side (house, grid, heat pump) are different wires; only a converter joins them.
     The inverter takes DC in on the left and gives AC on the right; the rectifier takes AC in on the right and gives DC on the left. */
  inv:{w:64,h:44,ports:'L50:d=in>in,R50:p=out>out',draw:(r)=>_R(r.x,r.y,r.w,r.h,'','#fdf0e3')+_L(r.x,r.y+r.h,r.x+r.w,r.y)+_T(r.x+r.w*.27,r.y+r.h*.3,'=',11,'font-weight="bold"')+_T(r.x+r.w*.73,r.y+r.h*.72,'~',12,'font-weight="bold"')},
  rect:{w:64,h:44,ports:'L50:d=out>out,R50:p=in>in',draw:(r)=>_R(r.x,r.y,r.w,r.h,'','#fdf0e3')+_L(r.x,r.y+r.h,r.x+r.w,r.y)+_T(r.x+r.w*.27,r.y+r.h*.3,'=',11,'font-weight="bold"')+_T(r.x+r.w*.73,r.y+r.h*.72,'~',12,'font-weight="bold"')},
  grid:{w:56,h:56,ports:'L50:p=bus,R50:p=bus2,B50:p=bus3',draw:(r)=>_R(r.x,r.y,r.w,r.h,'','#fff3d6')+`<polygon points="${r.cx+4},${r.y+4} ${r.cx-6},${r.cy+3} ${r.cx},${r.cy+3} ${r.cx-4},${r.y+r.h-4} ${r.cx+6},${r.cy-3} ${r.cx},${r.cy-3}" fill="#f59e0b" stroke="${K}" stroke-width="${sw}" stroke-linejoin="round"/>`},
  load:{w:76,h:76,ports:'L30:p=in1,L50:p=bus,L70:p=in3,R30:p=out1,R50:p=out2,R70:p=out3,T50:p=top,B50:p=bot',draw:(r)=>_P(`M${r.x},${r.y+r.h*.22} L${r.cx},${r.y} L${r.x+r.w},${r.y+r.h*.22}`)+_R(r.x,r.y+r.h*.22,r.w,r.h*.78,'','#fff')+_T(r.cx,r.y+r.h*.58,'HOUSE',8)+_T(r.cx,r.y+r.h*.78,'kWh',6.5)},
  dhw:{f:'w',w:40,h:36,ports:'L50=in',draw:(r,c)=>_C(r.cx,r.cy,mn(r.w,r.h)/2-2)+_T(r.cx,r.cy,c||'DHW',7)},
};

/* [name, category, glyph, code?, options?]  — options: w,h (symbol size), p (ports), f (fluid)
   Port spec: side+position[:fluid][=id][>in|>out]; the arrow on a nozzle follows its direction (left/top default to in, right/bottom to out). */
const EQ_RAW = [
['Air-to-water heat pump','G','ashp'],
['Gas / oil boiler','G','boiler'],
['Gas grid connection','F','gasgrid'],
['Circulator pump','W','pump'],
['Hot-water cylinder','S','tank'],
['Hot-water tap','T','dhw','DHW'],
['Solar PV array','P','pv'],
['Battery','P','bat'],
['DC bus','P','dcbus'],
['AC bus','P','acbus'],
['Heat bus','W','hbus'],
['Inverter (DC to AC)','P','inv'],
['Rectifier (AC to DC)','P','rect'],
['Grid connection','P','grid'],
['Building load','P','load']
];

/* What each nozzle is for, by glyph and nozzle id: "short name: what to join to it". The text before the colon is the short name used in messages. */
const NOZ = {
  ashp:{cond_out:'Hot water out: the supply to a pump and cylinder',cond_in:'Return in: cooler water coming back to the heat pump',pwr:'Power inlet: wire it to a building load or grid output'},
  boiler:{flow:'Hot water out: the supply to a pump and cylinder',return:'Return in: cooler water coming back to the boiler',gas:'Gas inlet: join a gas grid connection'},
  gasgrid:{gas:'Gas out: join the gas inlet of a boiler'},
  pump:{in:'Water in',out:'Water out',pwr:'Power inlet: wire it to a building load or grid output',pwr2:'Second power inlet: another supply for the same pump'},
  tank:{top_in:'Hot water in, top: charge from a heat source',mid_in:'Hot water in, middle: charge from a heat source',bot_in:'Return in, bottom',top_out:'Hot water out, top: to a tap',mid_out:'Hot water out, middle: to a tap',hot_out:'Hot water out, upper middle: to a tap',bot_in2:'Water connection, bottom right'},
  dhw:{in:'Hot water in: join a cylinder outlet'},
  pv:{out:'DC power out: to a DC bus, battery or inverter'},
  bat:{_:'DC connection: charges and discharges through the DC side'},
  dcbus:{_:'DC connection: every nozzle of a bus is the same point'},
  acbus:{_:'AC connection: every nozzle of a bus is the same point'},
  hbus:{_:'Hot-water connection: every nozzle of a bus is the same point'},
  inv:{in:'DC in: from PV, a battery or a DC bus',out:'AC out: to a building load or AC bus'},
  rect:{in:'AC in: from a building load or AC bus',out:'DC out: to a battery or DC bus'},
  grid:{_:'AC connection to the site: power flows both ways'},
  load:{_:'AC connection: power flows both ways'}
};
const nozText=(def,p)=>((NOZ[def.glyph]||{})[p.id]||(NOZ[def.glyph]||{})._||`${FLUIDS[p.fluid].name} connection`);
const nozShort=(def,p)=>nozText(def,p).split(':')[0];

const EQ = []; const EQ_BY_ID = {}; const EQ_BY_NAME = {};
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
function parsePorts(spec,defFluid){
  const cnt={L:0,R:0,T:0,B:0};
  return spec.split(',').filter(Boolean).map((tok,i)=>{
    const m=tok.trim().match(/^([LRTB])(\d+)(?::([a-z]))?(?:=(\w+))?(?:>(in|out|bi))?$/); if(!m) return null;
    const side=m[1]; cnt[side]++; const fl=m[3]||defFluid; return {id:m[4]||(side+cnt[side]),side,pos:+m[2]/100,fluid:fl,dir:m[5]||(fl==='p'||fl==='d'?'bi':(side==='L'||side==='T')?'in':'out')};   // an electric nozzle with no stated direction can carry power either way
  }).filter(Boolean);
}
EQ_RAW.forEach(r=>{
  const [name,cat,gl,code,o]=[r[0],r[1],r[2],r[3]||'',r[4]||{}]; const g=GL[gl]||GL.box;
  const f=o.f||g.f||CAT_FLUID[cat];
  const ports=parsePorts(o.p||g.ports||'L50,R50',f);
  const def={id:slug(name),name,cat,glyph:gl,code,w:o.w||g.w,h:o.h||g.h,d:o.d||g.d,ports,fluid:f};
  EQ.push(def); EQ_BY_ID[def.id]=def; EQ_BY_NAME[name]=def;
});

const PAD=9;
function innerRect(def,w,h){
  const sides={L:0,R:0,T:0,B:0}; def.ports.forEach(p=>sides[p.side]=1);
  const x=sides.L?PAD:2,y=sides.T?PAD:2,x2=w-(sides.R?PAD:2),y2=h-(sides.B?PAD:2);
  return {x,y,w:x2-x,h:y2-y,cx:(x+x2)/2,cy:(y+y2)/2};
}
function portLocal(def,p,w,h){
  if(p.side==='L') return {x:0,y:h*p.pos,dx:-1,dy:0};
  if(p.side==='R') return {x:w,y:h*p.pos,dx:1,dy:0};
  if(p.side==='T') return {x:w*p.pos,y:0,dx:0,dy:-1};
  return {x:w*p.pos,y:h,dx:0,dy:1};
}
/* body svg of a unit in local coordinates (0..w, 0..h); includes nozzle stubs */
function symbolSVG(def,w,h,opt={}){
  const g=GL[def.glyph]||GL.box; const r=innerRect(def,w,h);
  let s=g.draw(r,def.code,def)||'';
  def.ports.forEach(p=>{
    const q=portLocal(def,p,w,h);
    // stub from edge to body
    const bx=q.x-q.dx*(-PAD)*(q.dx!==0?1:0), by=q.y;
    let x1=q.x,y1=q.y,x2=q.x,y2=q.y;
    if(p.side==='L'){x2=PAD;} else if(p.side==='R'){x2=w-PAD;} else if(p.side==='T'){y2=PAD;} else {y2=h-PAD;}
    if(opt.noStub!==true){
      s+=_L(x1,y1,x2,y2,'stroke-width=".8"');
      /* Port arrow. Its mode shows which way power or water goes through the nozzle: 'in' (into the part), 'out', 'bi' (both ways) or 'none'.
         opt.pm gives the mode of each wired port (from the flow, see portModes() in view2d.js); otherwise the nozzle's own direction. */
      const mx=(x1+x2)/2,my=(y1+y2)/2,pm=(opt.pm&&opt.pm[p.id])||(p.dir==='bi'?'none':p.dir);
      const tri=(cx,cy,ax,ay,cls,on)=>{const tx=cx-ax*2.2,ty=cy-ay*2.2,nx=-ay,ny=ax;return `<polygon class="${cls}" style="${on?'':'display:none'}" points="${tx+ax*4.4},${ty+ay*4.4} ${tx+nx*2.4},${ty+ny*2.4} ${tx-nx*2.4},${ty-ny*2.4}" fill="#111"/>`;};
      s+=`<g class="parr" data-pa="${opt.uid||''}|${p.id}" data-m="${pm}">`+tri(mx,my,-q.dx,-q.dy,'pi',pm==='in')+tri(mx,my,q.dx,q.dy,'po',pm==='out')+
         tri(mx+q.dx*2.3,my+q.dy*2.3,q.dx,q.dy,'pb',pm==='bi')+tri(mx-q.dx*2.3,my-q.dy*2.3,-q.dx,-q.dy,'pb',pm==='bi')+`</g>`;
      // flange at body
      const fx=(p.side==='L')?PAD:(p.side==='R')?w-PAD:q.x, fy=(p.side==='T')?PAD:(p.side==='B')?h-PAD:q.y;
      if(p.side==='L'||p.side==='R') s+=_L(fx,fy-4,fx,fy+4,'stroke-width="1.6"'); else s+=_L(fx-4,fy,fx+4,fy,'stroke-width="1.6"');
    }
  });
  return s;
}
/* set the mode of a port arrow group ('in','out','bi','none') or a pipe's mid arrow ('f' along the pipe from its a end, 'b' against it, 'bi', 'none') */
const ARR_SHOW={in:['pi'],out:['po'],bi:['pb','mx'],f:['mf'],b:['mb'],none:[]};
function arrowSet(g,m){ if(!g||g.getAttribute('data-m')===m) return; g.setAttribute('data-m',m); const on=ARR_SHOW[m]||[];
  g.querySelectorAll('polygon').forEach(e=>{e.style.display=on.some(c=>e.classList.contains(c))?'':'none';}); }
function iconSVG(def){
  const w=def.w,h=def.h; const sc=Math.min(44/w,32/h,1.1);
  return `<svg viewBox="${-2} ${-2} ${w+4} ${h+4}" preserveAspectRatio="xMidYMid meet">${symbolSVG(def,w,h,{noStub:false})}</svg>`;
}
