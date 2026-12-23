/* More boilers: parts in the library. They can be placed, wired and rated; the live demo runs the parts listed in simParts at the end. */
addParts([
['Condensing gas boiler','G','boiler','CB',{p:'L25:w=ret>in,L75:w=sup_in>in,R25:w=sup>out,B100:p=fuel',w:60,h:70,grp:'Sources'}],
['Wood-pellet boiler','G','boiler','BM',{p:'L25:w=ret>in,L75:w=sup_in>in,R25:w=sup>out,B100:p=fuel',w:60,h:70,grp:'Sources'}],
['Electric immersion heater','G','boiler','',{p:'L50:w=in>in,R50:w=out>out,T50:p=pwr>in',w:60,h:70,grp:'Sources'}]
]);


/* Starter: needs the boiler, storage, pump and emitter families */
addStarter({name:'Wood-pellet boiler with buffer',desc:'Pellet boiler, buffer vessel, expansion vessel and two radiator circuits: one for the open office, one for the reception and the meeting room',
 u:[['bo','Wood-pellet boiler',0,0],['p1','Circulator pump',1,0,'Boiler pump'],['buf','Buffer vessel',2,0],['xv','Pressure expansion vessel',1,1.2],['p2','Circulator pump',3,0,'Circuit pump'],['r1','Wall radiator',4,-0.7,'Open office radiator',{s:{cap:1.5}}],['r2','Wall radiator',4,0.5,'Reception radiator',{s:{cap:0.9}}],['r3','Wall radiator',4,1.6,'Meeting room radiator',{s:{cap:0.6}}],['p3','Circulator pump',3,1.2,'Second circuit return pump',{mir:true}],['gr','Grid connection',1.1,-1.5]],
 p:[['bo','p1'],['p1','buf'],['buf','p2'],['p2','r1'],['buf','r2'],['buf','r3'],['r1.out','buf.bot_in2'],['r2.out','p3.in'],['r3.out','p3.in'],['p3.out','buf.bot_in2'],['buf.bot_in','bo.ret'],['xv','buf'],['gr.bus','p1.pwr','p'],['gr.bus2','p2.pwr','p'],['gr.bus2','p3.pwr','p']]});

/* How the live demo runs these parts: role, kind and default ratings */
simParts({
  'Condensing gas boiler':{r:'src',k:'boiler',d:{bcap:24,beff:98}},
  'Wood-pellet boiler':{r:'src',k:'boiler',flat:1,d:{bcap:15,beff:90}},
  'Electric immersion heater':{r:'src',k:'elec',d:{cap:3}}});
