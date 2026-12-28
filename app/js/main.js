/* App bootstrap, view switching, keyboard */
function renderStatus(){
  const pn=$('#projName'); if(pn&&document.activeElement!==pn) pn.value=S.name||'';
  const st=$('#stProj'); if(st) st.textContent=S.name||'Untitled system';
  const c=$('#stCount'); if(c) c.textContent=`${S.units.length} unit${S.units.length===1?'':'s'} · ${S.pipes.length} pipe${S.pipes.length===1?'':'s'}`;
}
function renderAll(){ syncBuilding(); if(typeof liveSync==='function')liveSync(); renderStatus(); render2D(); renderSelection(); if(CFG.view==='3d') build3D(); }
/* the schematic and the 3D model are two views of the same drawing */
function setView(v){
  CFG.view=v; document.body.classList.toggle('v3',v==='3d'); $('#v2').style.display=v==='2d'?'block':'none'; $('#v3').style.display=v==='3d'?'block':'none';
  document.querySelectorAll('#viewSeg button').forEach(b=>b.classList.toggle('on',b.dataset.v===v));
  const bv=$('#btnView'); bv.classList.toggle('on',v==='3d'); bv.querySelector('span').textContent=v==='3d'?'2D':'3D';
  renderSelection();
  if(v==='2d'){render2D();setTimeout(fitView2D,30);} else show3D();
}
const fitView=()=>{ if(CFG.view==='3d'){fit3D();if(T3){updateCam();draw3D();}} else fitView2D(); };
function changed(){commit();renderAll();}
/* side panels can be hidden to see the whole schematic */
function setPanel(side,show){
  const el=$(side==='left'?'#left':'#right'),sp=$(side==='left'?'#splitL':'#splitR'),btn=$(side==='left'?'#btnParts':'#btnInspect');
  el.classList.toggle('off',!show); sp.style.display=show?'':'none'; btn.classList.toggle('on',show);
  if(show&&isCompact()){ const o=side==='left'?'right':'left'; if(panelShown(o)) setPanel(o,false); }   // phones/tablets: one drawer at a time
  if(!isCompact()) setTimeout(()=>{fitView2D();resize3D();},30);   // drawers float over the canvas, so nothing to refit
}
/* below 900 px the side panels are drawers over the canvas instead of columns beside it */
const MQ=matchMedia('(max-width:900px)'); const isCompact=()=>MQ.matches;
const panelShown=side=>!$(side==='left'?'#left':'#right').classList.contains('off');
function togglePanels(){ const any=panelShown('left')||panelShown('right'); setPanel('left',!any); setPanel('right',!any); }
/* small static drawing of the current system, for the welcome card */
function miniSVG(){
  const b=drawBounds(),pad=34; const keepSel={...SEL}; clearSel();
  const pp=pipesSVG({exp:true}); const units=S.units.map(u=>unitSVG(u,{exp:true,fs:8})).join('');
  Object.assign(SEL,keepSel);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x-pad} ${b.y-pad} ${b.w+pad*2} ${b.h+pad*2}" preserveAspectRatio="xMidYMid meet" width="100%" height="100%">${pp.svg}${units}</svg>`;
}
function buildWelcome(){
  const left=$('#wLeft');
  left.innerHTML=`<div class="wk"><img class="wlogo" src="img/gridtherm_logo_light.svg" alt="GridTherm"><span>HVAC Design</span></div>
   <h1>Draw the system.<br><em>Then watch it run.</em></h1>
   <p>Draw heat pumps, storage, solar panels, batteries, converters and the grid as a clean schematic and play whatever you drew through a whole day: compressor cycles, tank layers, draw-offs, solar output, battery charge and grid flow — every part is simulated.</p>
   <div class="wact">
     <button class="wb main" id="wBlank"><span class="ic">＋</span><span>Start on a blank canvas<small>Add parts from the library: sources, storage, converters, distribution and loads</small></span></button>
   </div>
   <div class="fine">Everything stays in your browser. Nothing is uploaded and no account is needed.</div>`;
  const close=()=>{sessionStorage.setItem('lw.seen','1');$('#welcome').style.display='none';setTimeout(()=>{fitView2D();},30);};
  $('#wBlank').onclick=()=>{close();fileNew(true);};
}
function initSplit(id,target,side,min,max){
  const h=$(id),t=$(target); let d=null;
  h.addEventListener('pointerdown',e=>{h.setPointerCapture(e.pointerId);d={x:e.clientX,w:t.offsetWidth};});
  h.addEventListener('pointermove',e=>{if(!d)return;const dx=e.clientX-d.x;t.style.width=Math.max(min,Math.min(max,d.w+(side==='l'?dx:-dx)))+'px';});
  h.addEventListener('pointerup',()=>{d=null;});h.addEventListener('dblclick',()=>{t.style.removeProperty('width');});h.title='Drag to resize the panel · double-click: default width';
}
function init(){
  try{Object.assign(CFG,JSON.parse((localStorage.getItem('hvacdesign.cfg')||localStorage.getItem('loopwright.cfg'))||'{}'));}catch(e){}
  CFG.view='2d'; applyCfg();
  // previous work
  let prev=null; try{prev=JSON.parse(localStorage.getItem('hvacdesign.prev')||localStorage.getItem('hvacdesign.autosave')||localStorage.getItem('loopwright.prev')||localStorage.getItem('loopwright.autosave')||'null');}catch(e){}
  if(prev&&prev.n>0){try{localStorage.setItem('hvacdesign.prev',JSON.stringify(prev));}catch(e){}}
  initPalette();renderPalette();initView2D();initSelection();
  initSplit('#splitL','#left','l',200,420);initSplit('#splitR','#right','r',240,520);
  if(isCompact()){ setPanel('left',false); setPanel('right',false); }
  MQ.addEventListener('change',()=>{ const on=!isCompact(); setPanel('left',on); setPanel('right',on); setTimeout(fitView2D,60); });
  let lastW=innerWidth; addEventListener('resize',()=>{ if(Math.abs(innerWidth-lastW)>40){ lastW=innerWidth; setTimeout(()=>{ fitView2D(); if(typeof LIVE!=='undefined'&&LIVE.on&&LIVE.tr){liveBuildCharts();liveChartFrame();} },120); } });
  loadTemplate(TPL[0]);
  buildWelcome(); $('#wPrev').innerHTML=miniSVG();
  renderAll(); requestAnimationFrame(()=>fitView2D());
  if(sessionStorage.getItem('lw.seen')) $('#welcome').style.display='none';
  if(prev&&prev.n>0){ const bar=$('#restoreBar'); bar.style.display='flex'; $('#restoreTxt').innerHTML=`Unsaved work from your last visit: <b>${esc(prev.name||'Untitled')}</b> · ${prev.n} units · ${new Date(prev.t).toLocaleString()}`;
    $('#btnRestore').onclick=()=>{S=Object.assign(blank(),migrate(prev.data));resetHistory();clearSel();bar.style.display='none';(localStorage.removeItem('hvacdesign.prev'),localStorage.removeItem('loopwright.prev'));renderAll();fitView2D();toast('Restored',true);};
    $('#btnRestoreClose').onclick=()=>{bar.style.display='none';(localStorage.removeItem('hvacdesign.prev'),localStorage.removeItem('loopwright.prev'));}; }
  // header
  $('#btnUndo').onclick=undo;$('#btnRedo').onclick=redo;$('#btnNew').onclick=fileNew;
  $('#btnOpen').onclick=fileOpen;$('#btnSave').onclick=fileSave;initFileIO();
  $('#btnTpl').onclick=e=>togglePop('tplPanel',e.currentTarget,fillTemplates);
  $('#btnSet').onclick=e=>togglePop('setPanel',e.currentTarget,fillOptions);
  $('#btnFit').onclick=fitView;
  document.querySelectorAll('#viewSeg button').forEach(b=>b.onclick=()=>setView(b.dataset.v));
  $('#btnView').onclick=()=>setView(CFG.view==='3d'?'2d':'3d');
  $('#btnAir').onclick=openAirChart;$('#btnPsy').onclick=openPsyChart;$('#btnCalc').onclick=openCalc;$('#btnHelp').onclick=openHelp;
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('.pop')&&!e.target.closest('#btnTpl,#btnSet'))closePops();});
  // parts drawer, project name
  $('#btnParts').onclick=()=>setPanel('left',!panelShown('left'));
  $('#btnInspect').onclick=()=>{setPanel('right',!panelShown('right'));revealSel();};
  $('#projName').addEventListener('change',e=>{S.name=e.target.value.trim();commit();renderStatus();});
  $('#projName').addEventListener('keydown',e=>{if(e.key==='Enter')e.target.blur();e.stopPropagation();});
  document.addEventListener('keydown',onKey);
}
/* turn a part by quarter turns (dq: 1 = +90°, 3 = -90°) and/or mirror it. In 3D on site the part is turned there by hand and then keeps
   that way (u.or3), instead of the automatic turn towards its pipes; on the schematic and in Concept it turns the drawing. */
function turnUnit(u,dq,mir){
  if(CFG.view==='3d'&&CFG.mode3d!=='concept'&&typeof eff==='function'){ const ef=eff(u);
    if(!ef.or||ef.tilt){toast('This part lies on its mounting and cannot be turned.');return;}
    if(dq&&ef.wall){toast('Wall-mounted parts stay against their wall: mirror them instead.');return;}
    u.or3={r:(ef.or.r+(dq||0))%4,m:mir?(ef.or.m?0:1):ef.or.m}; changed(); return; }
  if(dq) u.rot=((u.rot||0)+90*dq)%360; if(mir) u.mir=u.mir?0:1; changed();
}
function onKey(e){
  const tag=(e.target.tagName||'').toLowerCase(); const typing=['input','textarea','select'].includes(tag)&&e.target.type!=='checkbox'&&e.target.type!=='radio'&&e.target.type!=='range';
  const mod=e.ctrlKey||e.metaKey;
  if(e.key==='F1'){e.preventDefault();openHelp();return;}
  if(e.key==='Escape'){PEND=null;closePops();hideCtx();['airPanel','aboutPanel','helpOverlay'].forEach(i=>$('#'+i).style.display='none');renderOverlayOnly();return;}
  if(mod&&!e.shiftKey&&!e.altKey&&e.key.toLowerCase()==='s'){e.preventDefault();fileSave();return;}
  if(mod&&!e.shiftKey&&!e.altKey&&e.key.toLowerCase()==='o'){e.preventDefault();fileOpen();return;}
  if(typing) return;
  if(e.key==='\\'){e.preventDefault();togglePanels();return;}
  if(e.key===' '&&typeof LIVE!=='undefined'&&LIVE.on){e.preventDefault();liveToggle();return;}
  if(mod&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo();return;}
  if(mod&&e.key.toLowerCase()==='y'){e.preventDefault();redo();return;}
  const u=SEL.kind==='unit'?unit(SEL.id):null;
  if(e.key==='Delete'||e.key==='Backspace'){ if(u){removeUnit(u.id);clearSel();changed();e.preventDefault();} else if(SEL.kind==='pipe'){S.pipes=S.pipes.filter(p=>p.id!==SEL.id);clearSel();changed();e.preventDefault();} return; }
  if(e.key==='+'||e.key==='='){$(CFG.view==='3d'?'#zIn3':'#zIn').click();return;} if(e.key==='-'){$(CFG.view==='3d'?'#zOut3':'#zOut').click();return;} if(e.key==='0'){fitView();return;}
  if(!u) return;
  if(e.key==='r'||e.key==='R'){turnUnit(u,1);return;}
  if(e.key==='f'||e.key==='F'){turnUnit(u,0,1);return;}
  const st=(e.shiftKey?50:10)*(e.altKey?.2:1)*(e.repeat?3:1); const mv={ArrowLeft:[-st,0],ArrowRight:[st,0],ArrowUp:[0,-st],ArrowDown:[0,st]}[e.key];
  if(CFG.view==='3d'){   // 3D: arrows move the unit on the floor (site placement), E/Q or PageUp/PageDown step its height
    const ef=eff(u),dz=(e.key==='e'||e.key==='E'||e.key==='PageUp')?100:(e.key==='q'||e.key==='Q'||e.key==='PageDown')?-100:0;
    if(dz){e.preventDefault();if(CFG.mode3d!=='concept'){u.X=ef.X;u.Y=ef.Y;}u.Z=Math.max(zMin3(u),ef.Z+dz);changed();warnArea(u);return;}
    if(mv&&CFG.mode3d!=='concept'){e.preventDefault();u.X=ef.X+mv[0]*10;u.Y=ef.Y+mv[1]*10;u.Z=ef.Z;moveUnit3(u);clearTimeout(onKey._t);onKey._t=setTimeout(()=>{changed();warnArea(u);},250);}
    return;
  }
  if(mv){e.preventDefault();u.x+=mv[0];u.y+=mv[1];render2D();clearTimeout(onKey._t);onKey._t=setTimeout(()=>changed(),250);}
}
window.addEventListener('DOMContentLoaded',init);
