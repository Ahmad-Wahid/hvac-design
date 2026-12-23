/* Solar thermal and hybrid collectors: parts in the library. They can be placed, wired and rated; the live demo runs the parts listed in simParts at the end. */
addParts([
['Flat-plate solar collector','G','col','FPC',{p:'L72:y=in>in,R72:y=out>out',w:100,h:62,grp:'Sources'}],
['Vacuum-tube solar collector','G','col','ETC',{p:'L72:y=in>in,R72:y=out>out',w:100,h:62,grp:'Sources'}],
['Trough concentrator','G','col','PTC',{p:'L72:y=in>in,R72:y=out>out',w:100,h:62,grp:'Sources'}],
['Unglazed absorber mat','G','col','UGC',{p:'L72:y=in>in,R72:y=out>out',w:100,h:62,grp:'Sources'}],
['Hybrid PV-thermal panel','G','pvt','',{p:'L72:y=in>in,R72:y=out>out',w:100,h:62,grp:'Sources'}],
['Solar air heater','A','col','',{p:'L72:a=in>in,R72:a=out>out',w:100,h:62,grp:'Sources'}]
]);


/* Starter: needs the heat pump, emitter and solar thermal families */
addStarter({name:'Solar-assisted heat pump',desc:'Hybrid PV-thermal panel warming the source of a water-loop heat pump, which charges a buffer vessel that feeds radiant panels in the open office, the reception and the meeting room',
 u:[['pvt','Hybrid PV-thermal panel',0,0.4],['pc','Circulator pump',1,0.4,'Collector pump'],['hp','Water-loop heat pump',2,0.4,null,{mir:true}],['tank','Buffer vessel',3.2,0.83478],['p1','Circulator pump',2.5,1.3,'Heating return pump',{mir:true}],['ph','Circulator pump',3.73333,0.4,'Emitter pump'],['rp1','Hydronic radiant panel',5.2,-0.4,'Open office panel',{s:{cap:0.6}}],['rp2','Hydronic radiant panel',5.2,0.4,'Reception panel',{s:{cap:0.36}}],['rp3','Hydronic radiant panel',5.2,1.2,'Meeting room panel',{s:{cap:0.24}}],['gr','Grid connection',2.1,-1],
  ['sp1','Water splitter (1 to 3)',4.6,0.4,'Heating splitter'],['cb1','Water combiner (3 to 1)',5.86667,0.99339,'Heating combiner'],['ab1','AC bus',1.46667,-1,'AC bus 1',{mir:true}],['ab2','AC bus',2.93333,-0.13044,'AC bus 2']],
 p:[['pvt.out','pc','y'],['pc','hp.evap_in','y'],['hp.cond_out','tank','w'],['tank','ph','w'],['sp1.o1','rp1.in','w'],['sp1.o2','rp2.in','w'],['sp1.o3','rp3.in','w'],['hp.evap_out','pvt.in','y'],['rp1.out','cb1.i1','w'],['rp2.out','cb1.i2','w'],['rp3.out','cb1.i3','w'],['tank.bot_in','p1.in','w'],['p1.out','hp.cond_in','w'],['ab1.b6','pc.pwr','p'],['ab1.b4','hp.pwr','p'],['ab2.b4','p1.pwr','p'],['ab2.b6','ph.pwr','p'],
  ['ph.out','sp1.in','w'],['cb1.out','tank.bot_in2','w'],['gr.bus','ab1.b1','p'],['gr.bus2','ab2.b1','p']]});

/* Starter: the heat-pump hot-water loop with a flat-plate collector on its cylinder. The collector pump runs when the collector is hotter than the cylinder's bottom, and the heat enters the lower layer. */
addStarter({name:'Solar hot water with heat pump',climate:'summer',desc:'Flat-plate collector and its pump charge the lower part of the cylinder; an air-to-water heat pump tops it up. The summary shows the solar heat and about how many heat-pump running hours it saved. Delete the collector and run again to compare',
 u:[['hp','Air-to-water heat pump',0,-0.7,null,{s:{cap:3.5}}],['pump','Circulator pump',1,-0.7,'Charge pump'],['col','Flat-plate solar collector',0,0.9,null,{s:{cap:3}}],['sp','Circulator pump',1,0.9,'Collector pump'],['tank','Hot-water cylinder',1.7,0.01304,null,{s:{kwh:16.4,loss:1.6,chg:0,dis:0}}],['t1','Hot-water tap',3.4,-0.4,'Kitchen tap',{s:{kind:'basin'}}],['t2','Hot-water tap',3.4,0.7,'Shower',{s:{kind:'shower'}}],['gr','Grid connection',0.6,-1.56522],
  ['sp1','Water splitter (1 to 3)',0.66667,0.2287,'Heating splitter',{mir:true}],['ab1','AC bus',1.26667,-1.56522,'AC bus']],
 p:[['hp','pump'],['pump','tank.top_in'],['col','sp','y'],['sp','tank.mid_in','y'],['tank','t1'],['tank','t2'],['sp1.o1','hp.cond_in','w'],['sp1.o3','col.in','y'],['gr.bus','hp.pwr','p'],['ab1.b4','pump.pwr','p'],['ab1.b6','sp.pwr','p'],
  ['tank.bot_in','sp1.in','w'],['gr.bus2','ab1.b1','p']]});

/* How the live demo runs these parts: role, kind and default ratings */
simParts({
  'Flat-plate solar collector':{r:'sol',L:0.8,d:{cap:2.5}},
  'Vacuum-tube solar collector':{r:'sol',L:0.3,d:{cap:2.8}},
  'Trough concentrator':{r:'sol',L:0.2,d:{cap:4}},
  'Unglazed absorber mat':{r:'sol',L:2.5,d:{cap:2}},
  'Hybrid PV-thermal panel':{r:'sol',L:1,d:{cap:1.5}},
  'Solar air heater':{r:'aheat',k:'sun',d:{cap:1.5}}});
