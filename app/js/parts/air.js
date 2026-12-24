/* Air handling: units, fans, ducts and coils: parts in the library. They can be placed, wired and rated; the live demo runs the parts listed in simParts at the end. */
addParts([
['Air handler (AHU)','A','ahu','AHU',{p:'L50:a=in>in,R50:a=out>out,T12:c=w_in>in,B88:c=w_out>out',w:110,h:56,grp:'Distribution'}],
['Commercial air-handling unit','A','ahuc','AHU',{p:'L25:a=oa_in>in,L75:a=ra_in>in,R25:a=sa_out>out,R75:a=ea_out>out,T15:w=hw_in>in,T35:w=hw_out>out,B65:c=chw_in>in,B85:c=chw_out>out,T65:p=pwr>in',w:150,h:84,grp:'Distribution',com:true}],
['Packaged rooftop unit','A','ahu','RTU',{p:'L50:a=in>in,R50:a=out>out,T12:c=w_in>in,B88:c=w_out>out,T60:p=pwr>in',w:110,h:56,grp:'Distribution'}],
['Air fan','A','fan','',{p:'L50:a=in>in,R50:a=out>out,T50:p=pwr>in',w:44,h:44,grp:'Distribution'}],
['Air damper','A','damper','',{p:'L50:a=in>in,R50:a=out>out',w:34,h:44,grp:'Distribution'}],
['Air filter','A','filter','',{p:'L50:a=in>in,R50:a=out>out',w:34,h:46,grp:'Distribution'}],
['Air main duct (trunk)','A','trunk','MAIN',{p:'R50:a=main>bi,L50:a=end>bi,B10:a=b1>bi,B26:a=b2>bi,B42:a=b3>bi,B58:a=b4>bi,B74:a=b5>bi,B90:a=b6>bi',w:160,h:34,grp:'Distribution',com:true}],
['Air mixing box','A','duct','MIX',{p:'L25:a=oa>in,L75:a=ra>in,R50:a=out>out',w:60,h:30,grp:'Distribution'}],
['Fresh-air intake','A','duct','OA',{p:'R50:a=out>out',w:44,h:30,d:[300,1000,600],grp:'Distribution'}],
['Exhaust-air outlet','A','duct','EA',{p:'L50:a=in>in',w:44,h:30,grp:'Distribution'}],
['Variable-air-volume box','A','duct','VAV',{p:'L50:a=in>in,R50:a=out>out',w:60,h:30,grp:'Distribution'}],
['Duct attenuator','A','duct','',{p:'L50:a=in>in,R50:a=out>out',w:50,h:28,grp:'Distribution'}],
['Ceiling air diffuser','T','diff','',{p:'T50:a=in>in',w:44,h:34,grp:'Loads and draw-off'}],
['Extract grille','T','grille','',{p:'T50:a=out>out',w:44,h:34,grp:'Loads and draw-off'}],
['Electric duct heater','A','heater','',{p:'L50:a=in>in,R50:a=out>out,T50:p=pwr>in',w:60,h:40,grp:'Converters'}],
['Chilled-water coil','A','coil','CC',{p:'L50:a=air_in>in,R50:a=air_out>out,T22:c=w_in>in,B78:c=w_out>out',w:62,h:68,grp:'Converters'}],
['Hot-water coil','A','coil','HC',{p:'L50:a=air_in>in,R50:a=air_out>out,T22:w=w_in>in,B78:w=w_out>out',w:62,h:68,grp:'Converters'}],
['Direct-expansion coil','A','coil','DX',{p:'L50:a=air_in>in,R50:a=air_out>out,T22:r=r_in>in,B78:r=r_out>out',w:62,h:68,grp:'Converters'}],
['Refrigerant condenser coil','A','coil','CD',{p:'L50:a=air_in>in,R50:a=air_out>out,T22:r=r_in>in,B78:r=r_out>out',w:62,h:68,grp:'Converters'}],
['Process-water coil','A','coil','CW',{p:'L50:a=air_in>in,R50:a=air_out>out,T22:c=w_in>in,B78:c=w_out>out',w:62,h:68,grp:'Converters'}],
['Glycol run-around coil','A','coil','GL',{p:'L50:a=air_in>in,R50:a=air_out>out,T22:y=w_in>in,B78:y=w_out>out',w:62,h:68,grp:'Converters'}],
['Generic air coil','A','coil','C',{p:'L50:a=air_in>in,R50:a=air_out>out,T22:w=w_in>in,B78:w=w_out>out',w:62,h:68,grp:'Converters'}]
]);


/* Commercial AHU: mixing box and economizer, filter bank, heating coil, cooling coil, supply and return fans, optional heat wheel.
   Pressure drops of its sections (Pa, at the rated airflow; the coils and the wheel scale with airflow to the power 1.8). */
const AHU_SEC={mix:40,heat:45,cool:90,wheel:110,ret:120};
function ahuDrops(u,V){
  const g=k=>+lvRating(u,k),k=Math.pow(Math.max(.1,V)/5000,1.8),wh=g('wheel')>0,sec=[['Mixing box and dampers',AHU_SEC.mix*k],['Filter bank',g('dpf')],['Heating coil',AHU_SEC.heat*k],['Cooling coil',AHU_SEC.cool*k]];
  if(wh) sec.push(['Heat wheel',AHU_SEC.wheel*k]);
  const sup=sec.reduce((a,x)=>a+x[1],0)+g('dpx'),ret=AHU_SEC.ret*k+(wh?AHU_SEC.wheel*k:0)+.5*g('dpx');
  const eta=Math.max(.3,g('sfe')/100),kw=P=>V/3600*P/1000/eta;
  return {sec,sup,ret,supKw:kw(sup),retKw:kw(ret)};
}

/* Starter: needs the air handling, chiller, storage and emitter families. It turns the Results calculation on. */
addStarter({name:'Dehumidifying air handler',bt:'commercial',climate:'summer',desc:'A mixing box blends 20 % fresh air with room air, then chilled coil, electric reheat, fan and three rooms (open office, reception, meeting room), and the return duct back to the box, with the coil load in Results',psy:true,
 u:[['fa','Fresh-air intake',0,0],['mx','Air mixing box',1,0],['cc','Chilled-water coil',2,0],['rh','Electric duct heater',3,0,'Reheater',{s:{cap:6}}],['fan','Air fan',3.86667,0],['z1','Occupied space',5.4,-0.1,'Open office'],['z2','Occupied space',5.4,1,'Reception'],['z3','Occupied space',5.4,2.1,'Meeting room'],['rd','Air damper',3.86667,-1,'Return-air damper',{mir:true}],['bf','Buffer vessel',3.3,1.5,'Chilled buffer'],['pr','Circulator pump',1,1.2,'Chilled return pump'],['gr','Grid connection',3.3,-1.3913,null,{s:{gimp:15}}],['ch','Water chiller',2,1.5,'Water chiller',{s:{cap:20}}],['pc','Circulator pump',3.1,2.5,'Condenser pump'],['dc','Dry air cooler',4.1,2.5],
  ['cb1','Air combiner (3 to 1)',6.13333,0.82609,'Return combiner'],['sp1','Air splitter (1 to 3)',4.6,0.26087,'Supply splitter'],['ab1','AC bus',2.46667,-0.6087,'AC bus']],
 p:[['fa','mx.oa','a'],['z1.return','cb1.i1','a'],['z2.return','cb1.i2','a'],['z3.return','cb1.i3','a'],['rd.out','mx.ra','a'],['mx.out','cc.air_in','a'],['cc','rh','a'],['rh','fan','a'],['sp1.o1','z1.supply','a'],['sp1.o2','z2.supply','a'],['sp1.o3','z3.supply','a'],['ch.chw_out','bf','c'],['bf.top_out','cc.w_in','c'],['cc.w_out','pr.in','c'],['pr.out','ch.chw_in','c'],['ch.cw_out','pc.in','w'],['pc.out','dc.in','w'],['dc.out','ch.cw_in','w'],['ab1.b3','pc.pwr','p'],['ab1.b8','dc.pwr','p'],['ab1.b6','rh.pwr','p'],['gr.bus2','fan.pwr','p'],['ab1.b5','ch.pwr','p'],['ab1.b4','pr.pwr','p'],
  ['cb1.out','rd.in','a'],['fan.out','sp1.in','a'],['gr.bus','ab1.b1','p']]});

addStarter({name:'Commercial air-handling unit',climate:'summer',bt:'commercial',desc:'One commercial AHU on a summer day: mixing box with a dry-bulb economizer, filters, heating and cooling coils, supply and return fans, a supply main and a return main in the ceiling, a VAV box, ceiling diffuser and return grille for each of four zones (two in the open office, one in the reception, one in the meeting room), an exhaust outlet, a heat wheel, a chiller for the cooling coil, and a grid connection that powers the fans, the chiller and the pump. Charts: air temperatures, coil loads and the outdoor-air share. Switch the economizer to enthalpy, or the climate to mild or winter, to see free cooling and heating',
 u:[['oa','Fresh-air intake',0,0],['ex','Exhaust-air outlet',0,1.2,null,{X:19000,Y:11300}],['ahu','Commercial air-handling unit',1.3,0.6,null,{s:{wheel:60}}],['sm','Air main duct (trunk)',2.4,0,'Supply main',{loc:'room',X:450,Y:7550,Z:3500}],['rm','Air main duct (trunk)',2.4,1.1,'Return main',{loc:'room',X:4063,Y:8950,Z:3500}],
  ['v1','Variable-air-volume box',3.8,0,'Open office VAV box 1',{loc:'room',X:1000,Y:8300,Z:2800}],['v2','Variable-air-volume box',3.8,0.5,'Open office VAV box 2',{loc:'room',X:6900,Y:8300,Z:2800}],
  ['z1','Zone (displacement ventilation)',5,0,'Open office 1',{loc:'room',X:2000,Y:7000}],['z2','Zone (displacement ventilation)',5,1,'Open office 2',{loc:'room'}],['v3','Variable-air-volume box',3.8,-1,'Reception VAV box',{loc:'room',X:2000,Y:3500,Z:2800,nopack:1}],['v4','Variable-air-volume box',3.8,1.6,'Meeting room VAV box',{loc:'room',X:9900,Y:3500,Z:2800,nopack:1}],
  ['z3','Zone (displacement ventilation)',5,-1,'Reception',{loc:'room',X:3000,Y:1200,nopack:1}],['z4','Zone (displacement ventilation)',5,2,'Meeting room',{loc:'room',X:9900,Y:1200,nopack:1}],['ch','Water chiller',0.2,2.2,'Water chiller',{s:{cap:60}}],['bf','Buffer vessel',1.6,2.4,'Chilled buffer'],['pr','Circulator pump',-0.8,1.9,'Chilled return pump'],['pc','Circulator pump',1.6,3.9,'Condenser pump'],['dc','Dry air cooler',2.6,3.9],['gr','Grid connection',0.2,3.33913,null,{s:{gimp:60}}],
  ['ab1','AC bus',0.93333,3.16522,'AC bus']],
 p:[['oa','ahu.oa_in','a'],['ahu.sa_out','sm.main','a'],['ahu.ea_out','ex','a'],['sm.b1','v1.in','a'],['v1.out','z1.supply','a'],['sm.b5','v2.in','a'],['v2.out','z2.supply','a'],['z1.return','rm.b1','a'],['z2.return','rm.b5','a'],['sm.b3','v3.in','a'],['v3.out','z3.supply','a'],['sm.b6','v4.in','a'],['v4.out','z4.supply','a'],['z3.return','rm.b3','a'],['z4.return','rm.b6','a'],['rm.main','ahu.ra_in','a'],['ch.chw_out','bf','c'],['bf.top_out','ahu.chw_in','c'],['ahu.chw_out','pr.in','c'],['pr.out','ch.chw_in','c'],['ab1.b8','ahu.pwr','p'],['ab1.b3','ch.pwr','p'],['ab1.b7','pr.pwr2','p'],['ch.cw_out','pc.in','w'],['pc.out','dc.in','w'],['dc.out','ch.cw_in','w'],['ab1.b4','pc.pwr','p'],['ab1.b5','dc.pwr','p'],
  ['gr.bus2','ab1.b1','p']]});

/* How the live demo runs these parts: role, kind and default ratings */
simParts({
  'Hot-water coil':{r:'emit',k:'coil',d:{cap:5}},
  'Generic air coil':{r:'emit',k:'coil',cool:1,d:{cap:5}},
  'Air handler (AHU)':{r:'coil',k:'ahu',d:{cap:15}},
  'Commercial air-handling unit':{r:'ahuc',d:{flow:5000,oamin:20,econ:1,tlim:21,hlim:50,wheel:0,tsp:18,hcap:40,ccap:60,dpf:150,dpx:250,sfe:65}},
  'Packaged rooftop unit':{r:'coil',k:'rtu',d:{cap:15,cop:3.2}},
  'Chilled-water coil':{r:'coil',k:'coil',d:{cap:10}},
  'Process-water coil':{r:'coil',k:'coil',d:{cap:10}},
  'Air fan':{r:'fan'},
  'Air damper':{r:'apass'},
  'Air filter':{r:'apass'},
  'Air mixing box':{r:'apass',d:{oamin:20}},
  'Air main duct (trunk)':{r:'apass'},
  'Variable-air-volume box':{r:'apass'},
  'Duct attenuator':{r:'apass'},
  'Ceiling air diffuser':{r:'apass'},
  'Extract grille':{r:'apass'},
  'Fresh-air intake':{r:'apass'},
  'Exhaust-air outlet':{r:'apass'},
  'Electric duct heater':{r:'aheat',k:'elec',d:{cap:3}}});
