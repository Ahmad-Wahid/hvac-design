/* Chillers and heat rejection: parts in the library. They can be placed, wired and rated; the live demo runs the parts listed in simParts at the end. */
addParts([
['Water chiller','G','chiller','CHILLER',{p:'L22:c=chw_in>in,L65:c=chw_out>out,R22:w=cw_in>in,R65:w=cw_out>out,T50:p=pwr>in',w:92,h:76,grp:'Sources'}],
['Air-cooled water chiller','G','chiller','CH',{p:'L22:c=chw_in>in,L65:c=chw_out>out,T50:p=pwr>in',w:92,h:76,grp:'Sources'}],
['Absorption cooling machine','G','abs','ABS',{p:'L25:w=gen_in>in,L75:w=gen_out>out,R25:c=chw_out>out,R75:c=chw_in>in,T50:p=pwr>in',w:90,h:76,grp:'Sources'}],
['Adsorption cooling machine','G','abs','ADS',{p:'L25:w=gen_in>in,L75:w=gen_out>out,R25:c=chw_out>out,R75:c=chw_in>in,T50:p=pwr>in',w:90,h:76,grp:'Sources'}],
['Evaporative cooling tower','G','tower','',{p:'L72:w=in>in,R72:w=out>out,T50:p=pwr>in',w:76,h:84,grp:'Sources'}],
['Dry air cooler','G','tower','',{p:'L72:w=in>in,R72:w=out>out,T50:p=pwr>in',w:76,h:84,grp:'Sources'}],
['Closed-loop fluid cooler','G','tower','',{p:'L72:w=in>in,R72:w=out>out,T50:p=pwr>in',w:76,h:84,grp:'Sources'}]
]);


/* Starters: need the chiller, emitter and air handling families */
addStarter({name:'Chilled-water plant with dry cooler',climate:'summer',desc:'Water chiller rejecting heat to a dry air cooler and serving a cooling coil and a fan for the open office, the reception and the meeting room. A mixing box blends 20 % fresh air with the room air that comes back from the rooms',
 u:[['fa','Fresh-air intake',-1.6,0],['mx','Air mixing box',-0.6,0],['coil','Chilled-water coil',1,0],['fan','Air fan',2,0,null,{X:17650,Y:10800}],['z1','Zone (mixed ventilation)',5,-0.1,'Open office'],['z2','Zone (mixed ventilation)',5,1,'Reception'],['z3','Zone (mixed ventilation)',5,2.1,'Meeting room'],['rd','Air damper',2,-1,'Return-air damper',{mir:true,X:16350,Y:9650}],['pe','Circulator pump',0.2,1.3,'Chilled pump',{mir:true,X:15900,Y:8500}],['ch','Water chiller',1.3,1.3,'Water chiller',{s:{cap:20},X:15150,Y:5250}],['pc','Circulator pump',2.5,1.3,'Condenser pump'],['dc','Dry air cooler',3.4,1.3],['gr','Grid connection',1.35,2.5,null,{s:{gimp:15}}]],
 p:[['fa','mx.oa','a'],['z1.return','rd.in','a'],['z2.return','rd.in','a'],['z3.return','rd.in','a'],['rd.out','mx.ra','a'],['mx.out','coil.air_in','a'],['coil','fan','a'],['fan.out','z1.supply','a'],['fan.out','z2.supply','a'],['fan.out','z3.supply','a'],['ch.chw_out','pe.in','c'],['pe.out','coil.w_in','c'],['coil.w_out','ch.chw_in','c'],['ch.cw_out','pc','w'],['pc','dc.in','w'],['dc.out','ch.cw_in','w'],['gr.bus2','fan.pwr','p'],['gr.bus','pe.pwr2','p'],['gr.bus2','ch.pwr','p'],['gr.bus2','pc.pwr2','p'],['gr.bus2','dc.pwr','p']]});
addStarter({name:'Chilled-water loop with buffer tank',climate:'summer',desc:'Air-cooled water chiller feeding a buffer tank and chilled beams in the open office, the reception and the meeting room. The chiller holds the supply at 7 °C and modulates with the load. The charts show supply and return temperature and the chiller electricity and COP',
 u:[['ch','Air-cooled water chiller',0,0.4,null,{s:{cap:16,cop:3.5}}],['pe','Circulator pump',1.4,0.4,'Chilled pump'],['buf','Chilled-water buffer tank',2.6,0.4,null,{s:{kwh:20}}],['b1','Active chilled beam',4,-0.4,'Open office beam',{s:{cap:6}}],['b2','Active chilled beam',4,0.5,'Reception beam',{s:{cap:3.5}}],['b3','Active chilled beam',4,1.4,'Meeting room beam',{s:{cap:2.5}}],['gr','Grid connection',0.7,-0.9]],
 p:[['ch.chw_out','pe','c'],['pe','buf.top_in','c'],['buf.top_out','b1','c'],['buf.mid_out','b2','c'],['buf.mid_out','b3','c'],['b1','ch.chw_in','c'],['b2','ch.chw_in','c'],['b3','ch.chw_in','c'],['gr.bus','ch.pwr','p'],['gr.bus2','pe.pwr','p']]});
addStarter({name:'Server-hall cooling loop',desc:'IT racks cooled by a computer-room air handler on a chilled loop with chiller and dry cooler',
 u:[['rk','IT rack',0,0],['cr','Computer-room air handler',1,0],['pe','Circulator pump',1.2,1.2,'Chilled pump'],['ch','Water chiller',2.3,1.2],['pc','Circulator pump',3.4,1.2,'Reject pump'],['dc','Dry air cooler',3.4,0],['gr','Grid connection',2.2,-1.2,null,{s:{gimp:20}}]],
 p:[['rk','cr','a'],['cr.out','rk.cold','a'],['cr.w_out','pe','c'],['pe','ch.chw_in','c'],['ch.chw_out','cr.w_in','c'],['ch.cw_out','pc','w'],['pc','dc.in','w'],['dc.out','ch.cw_in','w'],['gr.bus','rk.pwr','p'],['gr.bus','cr.pwr','p'],['gr.bus','pe.pwr','p'],['gr.bus2','ch.pwr','p'],['gr.bus2','pc.pwr','p'],['gr.bus2','dc.pwr','p']]});

/* How the live demo runs these parts: role, kind and default ratings */
simParts({
  'Water chiller':{r:'chill',k:'water',d:{cap:20,cop:5}},
  'Air-cooled water chiller':{r:'chill',k:'air',d:{cap:15,cop:3.5}},
  'Absorption cooling machine':{r:'chill',k:'abs',d:{cap:20,cop:0.7}},
  'Adsorption cooling machine':{r:'chill',k:'abs',d:{cap:10,cop:0.55}},
  'Evaporative cooling tower':{r:'rej',dT:1},
  'Dry air cooler':{r:'rej',dT:8},
  'Closed-loop fluid cooler':{r:'rej',dT:5}});
