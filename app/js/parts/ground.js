/* Ground, water and sea heat sources: parts in the library. They can be placed, wired and rated; the live demo runs the parts listed in simParts at the end. */
addParts([
['Borehole ground loop','G','bhe','',{p:'T20:w=in>in,T80:w=out>out',w:44,h:100,grp:'Sources'}],
['Foundation heat pile','G','bhe','',{p:'T20:w=in>in,T80:w=out>out',w:44,h:100,grp:'Sources'}],
['Shallow ground collector','G','ground','',{p:'L50:w=in>in,R50:w=out>out',w:100,h:40,grp:'Sources'}],
['Water well','G','well','',{p:'T0:w=out>out',w:40,h:90,grp:'Sources'}],
['Screened sea intake','G','intake','',{p:'R50:w=out>out',w:50,h:36,grp:'Sources'}],
['Sea outfall diffuser','G','intake','',{p:'L50:w=in>in',w:50,h:36,grp:'Sources'}],
['Earth-to-air duct','A','ground','',{p:'L50:a=in>in,R50:a=out>out',w:100,h:40,grp:'Sources'}]
]);


/* Starter: needs the ground, heat pump, storage and emitter families */
addStarter({name:'Borehole heating loop',desc:'Ground loop, brine circulator, heat pump, buffer vessel and wall radiators in the living room, the bedroom and the bathroom, with a pump on their return',
 u:[['bh','Borehole ground loop',0,0.65],['p1','Circulator pump',1,0,'Brine pump'],['hp','Water-loop heat pump',2,0,null,{mir:true}],['p2','Circulator pump',3,0,'Heating pump'],['buf','Buffer vessel',4,0],['p3','Circulator pump',4.53333,0.39,'Radiator return pump',{mir:true}],['r1','Wall radiator',6,-0.7,'Living room radiator',{s:{cap:1.5}}],['r2','Wall radiator',6,0.4,'Bedroom radiator',{s:{cap:0.9}}],['r3','Wall radiator',6,1.5,'Bathroom radiator',{s:{cap:0.6}}],['gr','Grid connection',2.2,-0.87826],
  ['cb1','Water combiner (3 to 1)',5.46667,0.39,'Heating combiner',{mir:true}],['ab1','AC bus',1.192,-0.87826,'AC bus 1',{mir:true}],['ab2','AC bus',3.192,-0.87826,'AC bus 2']],
 p:[['bh.out','p1','y'],['p1','hp.evap_in','y'],['hp.cond_out','p2'],['p2','buf'],['buf','r1'],['buf','r2'],['buf','r3'],['hp.evap_out','bh.in','y'],['r1.out','cb1.i1','w'],['r2.out','cb1.i2','w'],['r3.out','cb1.i3','w'],['p3.out','buf.bot_in2'],['buf.bot_in','hp.cond_in'],['ab1.b6','p1.pwr','p'],['ab1.b4','hp.pwr','p'],['ab2.b4','p2.pwr','p'],['ab2.b6','p3.pwr','p'],
  ['cb1.out','p3.in','w'],['gr.bus','ab1.b1','p'],['gr.bus2','ab2.b1','p']]});

/* Starter: the same cylinder and taps as the air-source hot-water loop, fed from the ground instead. Load both in the same climate to compare the COP and the electricity. */
addStarter({name:'Ground-source hot-water loop',desc:'Borehole, brine pump and water-loop heat pump charging the cylinder and taps of the air-source starter. The ground holds about 10 °C all day and there is no defrost. Run it in the winter climate, then load the air-source loop and compare the COP and the electricity',
 u:[['bh','Borehole ground loop',-1,0.85],['p1','Circulator pump',0,0.2,'Brine pump'],['hp','Water-loop heat pump',1,0.2,null,{s:{cap:3.5},mir:true}],['pump','Circulator pump',2,0.2,'Charge pump'],['tank','Hot-water cylinder',3,0.2,null,{s:{kwh:16.4,loss:1.6,chg:0,dis:0}}],['t1','Hot-water tap',4,-0.3,'Kitchen tap',{s:{kind:'basin'}}],['t2','Hot-water tap',4,0.8,'Shower',{s:{kind:'shower'}}],['gr','Grid connection',1.1,-0.5913],
  ['ab1','AC bus',0.46667,-0.5913,'AC bus',{mir:true}]],
 p:[['bh.out','p1','y'],['p1','hp.evap_in','y'],['hp.cond_out','pump'],['pump','tank'],['tank','t1'],['tank','t2'],['hp.evap_out','bh.in','y'],['tank.bot_in','hp.cond_in'],['ab1.b6','p1.pwr','p'],['ab1.b4','hp.pwr','p'],['gr.bus2','pump.pwr','p'],
  ['gr.bus','ab1.b1','p']]});

/* How the live demo runs these parts: role, kind and default ratings */
simParts({
  'Borehole ground loop':{r:'amb',T:10,d:{cap:10,hcap:10}},
  'Foundation heat pile':{r:'amb',T:11,d:{cap:10,hcap:10}},
  'Shallow ground collector':{r:'amb',T:6,d:{cap:10,hcap:10}},
  'Water well':{r:'amb',T:11,d:{cap:10,hcap:10}},
  'Screened sea intake':{r:'amb',T:9,d:{cap:10,hcap:10}},
  'Earth-to-air duct':{r:'aduct'}});
