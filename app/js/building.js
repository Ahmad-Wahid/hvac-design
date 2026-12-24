/* The building a system goes in (S.bt): a house or a commercial building.
   fitIssues() says why a drawing does not suit a building. The limits are rules of thumb for the two buildings of the 3D model, not a load calculation. */
const BUILDINGS={house:{name:'House',a:'a house'},commercial:{name:'Commercial building',a:'a commercial building'}};
/* the most one house can take: heat pumps and boilers (kW), cooling (kW), fan airflow (m³/h), PV on the south slope (kWp), grid connection (kW), floor taken by plant (m²), buried ice tank (m³) */
const HOUSE_MAX={hp:20,boiler:35,cool:12,flow:1000,kwp:15,grid:30,floor:6,ice:20};
/* the least that serves the rooms of the commercial building (about 170 m² at 60 W/m² heating and 70 W/m² cooling, and fresh air for some 30 people) */
const COM_MIN={area:170,heat:10,cool:12,flow:1000};
const BIG_GLYPHS=['tower','chiller','abs','ahu','ahuc','server','subsea','ice','elz','h2','green','xfmr'],BIG_NAMES=/VRF|microturbine|seasonal pit/i;

function fitIssues(bt){
  const out=[],us=S.units,g=u=>defOf(u).glyph,R=(u,k)=>Math.max(0,+lvRating(u,k)||0),sum=(l,f)=>l.reduce((a,u)=>a+f(u),0),of=(...k)=>us.filter(u=>k.includes(g(u)));
  const n1=v=>lvf(v,v%1?1:0),list=l=>{const n=[...new Set(l.map(u=>defOf(u).name))]; return n.slice(0,4).join(', ')+(n.length>4?` and ${n.length-4} more`:'');};
  const role=u=>simOf(defOf(u)).r,heatKw=u=>R(u,role(u)==='src'&&(simOf(defOf(u)).d||{}).cap!==undefined?'cap':'bcap');
  const hp=sum(of('ashp','hp'),u=>R(u,'cap')),boil=sum(us.filter(u=>g(u)==='boiler'||['dh','chp'].includes(simOf(defOf(u)).k)),heatKw),odu=sum(us.filter(u=>role(u)==='odu'),u=>R(u,'cap')),chill=sum(us.filter(u=>role(u)==='chill'),u=>R(u,'cap'));
  const flow=Math.max(0,...of('fan').map(u=>+specVal(u,'flow',psyOf().flow)||0));
  if(bt==='house'){
    const big=us.filter(u=>defOf(u).com||BIG_GLYPHS.includes(g(u))||BIG_NAMES.test(defOf(u).name)); if(big.length) out.push(`Made for larger buildings: ${list(big)}.`);
    const over=(v,max,what,unit)=>{ if(v>max) out.push(`${what}: ${n1(v)} ${unit}. A house takes up to about ${max} ${unit}.`); };
    over(hp,HOUSE_MAX.hp,'Heat pumps','kW'); over(boil,HOUSE_MAX.boiler,'Boilers','kW'); over(odu+chill,HOUSE_MAX.cool,'Cooling','kW'); over(flow,HOUSE_MAX.flow,'Airflow of a fan','m³/h');
    over(sum(us.filter(u=>g(u)==='pv'),u=>R(u,'kwp')),HOUSE_MAX.kwp,'Solar PV','kWp'); over(sum(of('grid'),u=>R(u,'gimp')),HOUSE_MAX.grid,'Grid connection','kW');
    over(sum(of('icetank'),u=>R(u,'icem3')),HOUSE_MAX.ice,'Buried ice tank','m³');
    over(Math.round(sum(us.filter(u=>locOf(u)==='plant'&&!WALL3.includes(g(u))&&!isHdr3(u)),u=>{const d=dimsOf(defOf(u)); return (u.W||d[0])*(u.D||d[1])/1e6;})*10)/10,HOUSE_MAX.floor,'Floor space for the plant','m²');
  } else {
    const under=(v,min,what,unit)=>{ if(v>0&&v<min) out.push(`${what}: ${n1(v)} ${unit}. The rooms (about ${COM_MIN.area} m²) need about ${n1(min)} ${unit}.`); };
    if(us.some(u=>['emit','hcirc'].includes(role(u)))){ const em=sum(us.filter(u=>role(u)==='emit'),u=>R(u,'cap')); under(em&&hp+boil?Math.min(em,hp+boil):hp+boil,COM_MIN.heat,'Room heating','kW'); }
    under(odu+chill,COM_MIN.cool,'Cooling','kW'); if(of('zone').length) under(flow,COM_MIN.flow,'Fresh air','m³/h');
  }
  return out;
}
const fitTitle=bt=>bt==='house'?'This system is not feasible in a house':'This system is too small for a commercial building';

/* Places set by hand belong to one building: they are kept aside for it, and the parts take their automatic places in the other one. */
const PLACE_KEYS=['X','Y','Z','or3'];
function useBuilding(bt){
  const keep=S.places||(S.places={}),old=keep[S.bt]={},back=keep[bt]||{};
  S.units.forEach(u=>{ PLACE_KEYS.forEach(k=>{ if(u[k]!=null){(old[u.id]=old[u.id]||{})[k]=u[k]; delete u[k];} }); Object.assign(u,back[u.id]||{}); });
  delete keep[bt]; S.bt=bt; changed(); if(CFG.view==='3d') fitView();
}
function setBuilding(bt){
  if(!BUILDINGS[bt]||bt===S.bt) return; const why=fitIssues(bt);
  if(why.length) openFit(bt,why); else { useBuilding(bt); toast(`The system is now in ${BUILDINGS[bt].a}`,true); }
  syncBuilding();      // the menus go back to the current building until the change is confirmed
}
function openFit(bt,why){
  const m=$('#fitPanel'),box=m.querySelector('.modal'),ask=bt!==S.bt,other=bt==='house'?'commercial':'house',close=()=>{m.style.display='none';}; closePops(); m.style.display='flex';
  box.innerHTML=`<button class="x" id="fitX" aria-label="Close">×</button><h3>${fitTitle(bt)}</h3><ul class="fitWhy">${why.map(w=>`<li>${esc(w)}</li>`).join('')}</ul>
    <p class="small muted">Typical values for this building size, not a load calculation.</p>
    <div class="fitAct"><button class="btn pri" id="fitKeep">${ask?'Keep':'Use'} ${BUILDINGS[other].a.replace(/^a /,'the ')}</button><button class="btn" id="fitGo">${ask?'Switch anyway':'Close'}</button></div>`;
  box.querySelector('#fitX').onclick=close; m.onclick=e=>{if(e.target===m)close();};
  box.querySelector('#fitKeep').onclick=()=>{close(); if(!ask) setBuilding(other);};
  box.querySelector('#fitGo').onclick=()=>{close(); if(ask) useBuilding(bt);};
  box.querySelector('#fitKeep').focus();
}
/* the menus, the parts library and the warning follow the drawing, also after undo, a starter or an opened file */
let _palBt=null;
function syncBuilding(){
  S.bt=BUILDINGS[S.bt]?S.bt:'house'; ['#bld3','#optBt'].forEach(q=>{const e=$(q); if(e) e.value=S.bt;});
  if(_palBt!==S.bt){ _palBt=S.bt; renderPalette(); }
  const why=S.units.length?fitIssues(S.bt):[],b=$('#fitBar'); b.style.display=why.length?'flex':'none'; if(!why.length) return;
  b.innerHTML=`<span><b>${fitTitle(S.bt)}.</b></span><button class="btn" id="fitWhy">Why?</button>`; b.querySelector('#fitWhy').onclick=()=>openFit(S.bt,fitIssues(S.bt));
}
