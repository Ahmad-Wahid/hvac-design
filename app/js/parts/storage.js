/* More storage types: parts in the library. They can be placed, wired and rated; the live demo runs the parts listed in simParts at the end. */
addParts([
['Buffer vessel','S','tank','',{p:'L12:w=top_in>in,L50:w=mid_in>in,L90:w=bot_in>bi,R12:w=top_out>out,R36:w=mid_out>out,R60:w=hot_out>out,R90:w=bot_in2>bi',w:52,h:90,grp:'Storage'}],
['Cylinder with coil','S','tankc','',{p:'L20:w=coil_in>in,L80:w=coil_out>out,R20:w=out>out,R80:w=in>in',w:62,h:112,grp:'Storage'}],
['Heat-pump cylinder (integrated)','S','tankc','',{p:'L20:w=coil_in>in,L80:w=coil_out>out,R20:w=out>out,R80:w=in>in',w:62,h:112,grp:'Storage'}],
['Vented water tank','S','otank','',{p:'L50:w=in>in,R50:w=out>out,B100:w=drain>out',w:62,h:90,grp:'Storage'}],
['Chilled-water buffer tank','S','tank','CHW',{p:'L12:c=top_in>in,L50:c=mid_in>in,L90:c=bot_in>bi,R12:c=top_out>out,R36:c=mid_out>out,R60:c=out>out,R90:c=bot_in2>bi',w:52,h:90,grp:'Storage'}],
['Ice thermal store','S','ice','',{p:'L25:w=in>in,L75:w=out>out,R25:w=out2>out,R75:w=in2>in',w:62,h:90,grp:'Storage'}],
['Phase-change store','S','tank','PCM',{p:'L12:w=top_in>in,L50:w=mid_in>in,L90:w=bot_in>bi,R12:w=top_out>out,R36:w=mid_out>out,R60:w=hot_out>out,R90:w=bot_in2>bi',w:62,h:112,grp:'Storage'}],
['Rock-bed store','S','otank','',{p:'L50:w=in>in,R50:w=out>out',w:62,h:90,grp:'Storage'}],
['Seasonal pit store','S','otank','PTES',{p:'L25:w=chg>in,L75:w=dis>out',w:100,h:60,grp:'Storage'}],
['Buried ice tank','S','icetank','',{p:'L30:y=abs_in>in,L70:y=abs_out>out,R30:y=hp_out>out,R70:y=hp_in>in',w:96,h:84,grp:'Storage'}]
]);

/* Starter: needs the solar thermal, heat pump, boiler, storage, splitter and emitter families */
addStarter({name:'Ice-source heating loop',desc:'A buried ice tank is the heat pump\'s source: the heat pump cools the water until it freezes, and an unglazed absorber on the roof warms it from sun and mild air. It heats a hot-water cylinder and an underfloor loop each for the living room, the bedroom and the bathroom. An electric heater takes over when 95 % of the tank is ice. Run 30 days to see the ice grow, or a year to see it melt',
 u:[['ab','Unglazed absorber mat',0,1.05,'Roof absorber',{s:{cap:7}}],['pa','Circulator pump',1,1.25,'Absorber pump'],['ice','Buried ice tank',1.8,1.15],['pb','Circulator pump',2.9,0.6,'Brine pump'],['hp','Heat pump (water-to-water)',3.7,0.55,'Ice-source heat pump',{s:{cap:8,cop:5.4},mir:true}],['el','Electric immersion heater',3.8,1.9,'Backup heater',{s:{cap:6}}],
  ['cb1','Water combiner (3 to 1)',4.7,0.7,'Supply combiner'],['ph','Circulator pump',5.3,0.75,'Heating pump'],['hb','Heat bus',6.1,0.8],['tank','Hot-water cylinder',7.2,-0.7],['t1','Hot-water tap',8.3,-0.6,'Kitchen tap',{s:{kind:'basin'}}],['t2','Hot-water tap',8.3,0.1,'Shower',{s:{kind:'shower'}}],
  ['rc1','Underfloor heating loop',7.4,0.75,'Living room floor',{s:{ua:0.075}}],['rc2','Underfloor heating loop',7.4,1.6,'Bedroom floor',{s:{ua:0.045}}],['rc3','Underfloor heating loop',7.4,2.45,'Bathroom floor',{s:{ua:0.03}}],
  ['cb2','Water combiner (6 to 1)',6.4,1.9,'Return combiner',{mir:true}],['sp1','Water splitter (1 to 3)',5,1.95,'Return splitter',{mir:true}],['gr','Grid connection',3.7,-1],['ab1','AC bus',2.5,-0.35,'AC bus 1',{mir:true}],['ab2','AC bus',4.7,-0.35,'AC bus 2']],
 p:[['ab.out','pa.in','y'],['pa.out','ice.abs_in','y'],['ice.abs_out','ab.in','y'],['ice.hp_out','pb.in','y'],['pb.out','hp.evap_in','y'],['hp.evap_out','ice.hp_in','y'],
  ['hp.cond_out','cb1.i1','w'],['el.out','cb1.i3','w'],['cb1.out','ph.in','w'],['ph.out','hb.b1','w'],['hb.b3','tank.top_in','w'],['tank','t1'],['tank','t2'],['hb.b2','rc1.in','w'],['hb.b6','rc2.in','w'],['hb.b5','rc3.in','w'],
  ['tank.bot_in','cb2.i1','w'],['rc1.out','cb2.i3','w'],['rc2.out','cb2.i4','w'],['rc3.out','cb2.i6','w'],['cb2.out','sp1.in','w'],['sp1.o1','hp.cond_in','w'],['sp1.o3','el.in','w'],
  ['gr.bus','ab1.b1','p'],['gr.bus2','ab2.b1','p'],['ab1.b4','pb.pwr','p'],['ab1.b6','pa.pwr','p'],['ab1.b5','hp.pwr','p'],['ab2.b4','el.pwr','p'],['ab2.b6','ph.pwr','p']]});

/* Starter: the same system with a cooling box beside the heat pump. In summer the brine carries the heat of the floors to the ice. */
addStarter({name:'Ice-source heating and summer cooling',climate:'summer',desc:'The ice-source heating loop with two additions. A natural cooling box cools the underfloor loops with the brine of the ice tank, with only the pumps running. A changeover valve connects the roof absorber straight to the heat pump whenever it is warmer than the brine from the tank, so hot water in summer does not have to come from the ice. This day starts with 80 % ice. Run a year to see the ice grow in winter, wait through spring and cool the house in summer',
 u:[['ab','Unglazed absorber mat',-0.9,-0.4,'Roof absorber',{s:{cap:7,lk:6.5}}],['pa','Circulator pump',0.2,-0.2,'Absorber pump'],['v1','Three-port valve',1.0,-0.15,'Changeover valve'],['ta','Mixing tee',0.3,1.0,'Absorber return tee'],['ice','Buried ice tank',1.4,1.15,null,{s:{ice0:80}}],
  ['t1a','Diverting tee',2.5,1.25,'Brine tee'],['tm','Mixing tee',2.9,0.2,'Source tee'],['pb','Circulator pump',3.5,0.15,'Brine pump'],['tr','Diverting tee',3.7,1.35,'Return tee'],['t2','Mixing tee',2.9,2.3,'Tank return tee'],['pn','Circulator pump',3.7,2.8,'Cooling pump'],
  ['hp','Heat pump (water-to-water)',4.7,0.15,'Ice-source heat pump',{s:{cap:8,cop:5.4},mir:true}],['el','Electric immersion heater',4.8,1.7,'Backup heater',{s:{cap:6}}],['nc','Natural cooling box',4.8,2.9],
  ['cb1','Water combiner (3 to 1)',5.8,0.5,'Supply combiner'],['ph','Circulator pump',6.4,0.55,'Heating pump'],['hb','Heat bus',7.2,0.6],['tank','Hot-water cylinder',8.3,-0.9],['w1','Hot-water tap',9.4,-0.8,'Kitchen tap',{s:{kind:'basin'}}],['w2','Hot-water tap',9.4,-0.1,'Shower',{s:{kind:'shower'}}],
  ['rc1','Underfloor heating loop',8.5,0.55,'Living room floor',{s:{ua:0.075}}],['rc2','Underfloor heating loop',8.5,1.4,'Bedroom floor',{s:{ua:0.045}}],['rc3','Underfloor heating loop',8.5,2.25,'Bathroom floor',{s:{ua:0.03}}],
  ['cb2','Water combiner (6 to 1)',7.5,1.7,'Return combiner',{mir:true}],['sp1','Water splitter (1 to 3)',6.1,1.75,'Return splitter',{mir:true}],['gr','Grid connection',4.7,-1.9],['ab1','AC bus',3.3,-1.2,'AC bus 1',{mir:true}],['ab2','AC bus',5.8,-1.2,'AC bus 2']],
 p:[['ab.out','pa.in','y'],['pa.out','v1.in','y'],['v1.out','ice.abs_in','y'],['v1.bypass','tm.B1','y'],['ice.abs_out','ta.R1','y'],['ta.L1','ab.in','y'],['ice.hp_out','t1a.L1','y'],['t1a.R1','tm.L1','y'],['tm.R1','pb.in','y'],['pb.out','hp.evap_in','y'],['hp.evap_out','tr.R1','y'],['tr.L1','t2.R1','y'],['tr.B1','ta.B1','y'],['t2.L1','ice.hp_in','y'],['t1a.B1','pn.in','y'],['pn.out','nc.src_in','y'],['nc.src_out','t2.B1','y'],
  ['hp.cond_out','cb1.i1','w'],['el.out','cb1.i2','w'],['nc.out','cb1.i3','w'],['cb1.out','ph.in','w'],['ph.out','hb.b1','w'],['hb.b3','tank.top_in','w'],['tank','w1'],['tank','w2'],['hb.b2','rc1.in','w'],['hb.b6','rc2.in','w'],['hb.b5','rc3.in','w'],
  ['tank.bot_in','cb2.i1','w'],['rc1.out','cb2.i3','w'],['rc2.out','cb2.i4','w'],['rc3.out','cb2.i6','w'],['cb2.out','sp1.in','w'],['sp1.o1','hp.cond_in','w'],['sp1.o2','el.in','w'],['sp1.o3','nc.in','w'],
  ['gr.bus','ab1.b1','p'],['gr.bus2','ab2.b1','p'],['ab1.b4','pb.pwr','p'],['ab1.b6','pa.pwr','p'],['ab1.b5','hp.pwr','p'],['ab1.b3','pn.pwr','p'],['ab2.b4','el.pwr','p'],['ab2.b6','ph.pwr','p']]});

/* How the live demo runs these parts: role, kind and default ratings */
simParts({
  'Buried ice tank':{r:'ice',d:{icem3:10,ice0:0}},
  'Buffer vessel':{r:'store',d:{kwh:12,loss:1.4}},
  'Cylinder with coil':{r:'store',d:{kwh:10}},
  'Heat-pump cylinder (integrated)':{r:'store',d:{kwh:10}},
  'Vented water tank':{r:'store',d:{kwh:8}},
  'Phase-change store':{r:'store',d:{kwh:15,loss:0.8}},
  'Rock-bed store':{r:'store',d:{kwh:40,loss:4}},
  'Seasonal pit store':{r:'store',d:{kwh:5000,loss:60}},
  'Chilled-water buffer tank':{r:'cstore',d:{kwh:20}},
  'Ice thermal store':{r:'cstore',d:{kwh:80}}});
