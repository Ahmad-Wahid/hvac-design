/* Heat emitters and building loads: parts in the library. They can be placed, wired and rated; the live demo runs the parts listed in simParts at the end. */
addParts([
['Wall radiator','T','rad','',{p:'L22:w=in>in,L78:w=out>out',w:56,h:44,grp:'Loads and draw-off'}],
['Radiator heating circuit','T','rad','',{p:'L22:w=in>in,L78:w=out>out',w:56,h:44,grp:'Loads and draw-off'}],
['Underfloor heating loop','T','panelrad','',{p:'L50:w=in>in,R50:w=out>out',w:70,h:36,grp:'Loads and draw-off'}],
['Hydronic radiant panel','T','panelrad','',{p:'L50:w=in>in,R50:w=out>out',w:70,h:36,grp:'Loads and draw-off'}],
['Active chilled beam','T','coolbeam','',{p:'L50:w=in>in,R50:w=out>out',w:76,h:26,grp:'Loads and draw-off'}],
['Fan-coil terminal','A','box','FCU',{p:'L50:a=in>in,R50:a=out>out,T30:w=w_in>in,T70:w=w_out>out',w:56,h:44,grp:'Loads and draw-off'}],
['Ceiling cassette','T','idu','CAS',{p:'L25:r=liq>in,L75:r=gas>out',w:70,h:34,grp:'Loads and draw-off'}],
['Multi-split indoor unit','T','idu','IDU',{p:'L25:r=liq>in,L75:r=gas>out,B50:a=air>out',w:70,h:34,grp:'Loads and draw-off'}],
['Occupied space','T','zone','Indoor',{p:'L50:a=supply>in,R50:a=return>out',w:120,h:80,grp:'Loads and draw-off'}],
['Zone (mixed ventilation)','T','zone','ZONE',{p:'L50:a=supply>in,R50:a=return>out',w:120,h:80,grp:'Loads and draw-off'}],
['Zone (displacement ventilation)','T','zone','ZONE',{p:'L50:a=supply>in,R50:a=return>out',w:120,h:80,grp:'Loads and draw-off'}],
['Swimming pool','T','pool','POOL',{p:'L50:w=in>in,R50:w=out>out',w:80,h:42,grp:'Loads and draw-off'}],
['Glasshouse','T','green','',{p:'L50:a>bi,R50:a>bi',w:90,h:70,grp:'Loads and draw-off'}],
['IT rack','T','server','',{p:'L50:a=cold>in,R50:a=hot>out,T50:p=pwr>in',w:40,h:60,grp:'Loads and draw-off'}],
['Computer-room air handler','T','ahu','CRAH',{p:'L50:a=in>in,R50:a=out>out,T25:c=w_in>in,B75:c=w_out>out,T75:p=pwr>in',w:110,h:56,grp:'Loads and draw-off'}],
['Underwater data pod','T','subsea','',{p:'L50:w=in>in,R50:w=out>out',w:70,h:50,grp:'Loads and draw-off'}]
]);


/* Starter: needs this family and the heat exchanger family */
addStarter({name:'Pool heating by heat pump',desc:'Air-to-water heat pump, plate exchanger and circulators keeping a pool at temperature',
 u:[['hp','Air-to-water heat pump',0,0],['p1','Circulator pump',1,0,'Primary pump'],['px','Brazed plate exchanger',2,0.25],['p2','Circulator pump',3,0,'Pool pump'],['pl','Swimming pool',4,0],['gr','Grid connection',0.6,-1.3]],
 p:[['hp','p1'],['p1','px'],['px','p2'],['p2','pl'],['pl.out','px.b_in'],['px.a_out','hp.cond_in'],['gr.bus','hp.pwr','p'],['gr.bus2','p1.pwr','p'],['gr.bus2','p2.pwr','p']]});

addStarter({name:'Heat pump with radiators and hot water',desc:'Air-to-water heat pump on a heat bus feeding a cylinder with a tap and a radiator circuit each for the open office, the reception and the meeting room, on a weather-compensated heat curve',
 u:[['hp','Air-to-water heat pump',0,0],['p1','Circulator pump',1,0,'Heat pump pump'],['hb','Heat bus',2,0],['tank','Hot-water cylinder',3,-0.9],['t1','Hot-water tap',4,-0.9,'Kitchen tap'],['rc1','Radiator heating circuit',3.2,0.3,'Open office radiators',{s:{ua:0.075}}],['rc2','Radiator heating circuit',3.2,1.2,'Reception radiators',{s:{ua:0.045}}],['rc3','Radiator heating circuit',3.2,2.1,'Meeting room radiators',{s:{ua:0.03}}],['gr','Grid connection',0.6,-1.4]],
 p:[['hp','p1'],['p1','hb'],['hb','tank'],['tank','t1'],['hb','rc1'],['hb','rc2'],['hb','rc3'],['tank.bot_in','hp.cond_in'],['rc1.out','hp.cond_in'],['rc2.out','hp.cond_in'],['rc3.out','hp.cond_in'],['gr.bus','hp.pwr','p'],['gr.bus2','p1.pwr','p']]});
addStarter({name:'Heat pump with separate hot-water and heating tanks',desc:'One air-to-water heat pump charges two tanks through their own pumps, hot water first: a cylinder for the taps and a buffer vessel for the radiators in the open office, the reception and the meeting room. A radiator piped to a tap cylinder gets no heat, because tap water and heating water are not stored together',
 u:[['hp','Air-to-water heat pump',0,0.1],['p1','Circulator pump',1,-0.5,'Hot-water pump'],['p2','Circulator pump',1,0.8,'Heating pump'],['tank','Hot-water cylinder',2,-0.5],['buf','Buffer vessel',2,0.8],['t1','Hot-water tap',3,-0.5,'Kitchen tap'],['p3','Circulator pump',3,1.19,'Radiator return pump',{mir:true}],['r1','Wall radiator',4,0.3,'Open office radiator',{s:{cap:1.5}}],['r2','Wall radiator',4,1.3,'Reception radiator',{s:{cap:0.9}}],['r3','Wall radiator',4,2.3,'Meeting room radiator',{s:{cap:0.6}}],['gr','Grid connection',0.6,-1.8]],
 p:[['hp','p1'],['p1','tank'],['hp.cond_out','p2'],['p2','buf'],['tank','t1'],['buf','r1'],['buf','r2'],['buf','r3'],['tank.bot_in','hp.cond_in'],['buf.bot_in','hp.cond_in'],['r1.out','p3.in'],['r2.out','p3.in'],['r3.out','p3.in'],['p3.out','buf.bot_in2'],['gr.bus','hp.pwr','p'],['gr.bus2','p1.pwr','p'],['gr.bus2','p2.pwr','p'],['gr.bus2','p3.pwr','p']]});

/* Starters: split and VRF cooling. The indoor units ask for their rated output in occupied hours on warm days; the outdoor unit's output and EER fall as the outdoor air warms. */
addStarter({name:'Split cooling, three rooms',climate:'summer',desc:'Multi-split outdoor unit with an indoor unit in the open office, the reception and the meeting room on refrigerant pipes. Rated 7 kW and EER 3.2 at 35 °C outdoor; the room load follows occupancy and the outdoor temperature. The charts show cooling, electricity and the EER through the day',
 u:[['i1','Multi-split indoor unit',0,-0.7,'Open office',{s:{cap:3},mir:true}],['i2','Multi-split indoor unit',0,0.2,'Reception',{s:{cap:1.5},mir:true}],['i3','Multi-split indoor unit',0,1.1,'Meeting room',{s:{cap:1.5},mir:true}],['odu','Multi-split outdoor unit',1.6,0.1,null,{s:{cap:7,cop:3.2}}],['gr','Grid connection',1.6,-1.1]],
 p:[['odu.liq','i1.liq','r'],['odu.liq','i2.liq','r'],['odu.liq','i3.liq','r'],['i1.gas','odu.gas','r'],['i2.gas','odu.gas','r'],['i3.gas','odu.gas','r'],['gr.bus2','odu.pwr','p']]});
addStarter({name:'VRF cooling, four zones',climate:'summer',desc:'Variable-refrigerant-flow outdoor unit with four indoor units. The inverter compressor runs at part load most of the day, so its EER stays higher than a fixed split unit of the same size',
 u:[['i1','Multi-split indoor unit',0,-0.8,'Office 1',{s:{cap:4},mir:true}],['i2','Multi-split indoor unit',0,0,'Office 2',{s:{cap:4},mir:true}],['i3','Multi-split indoor unit',0,0.8,'Meeting room',{s:{cap:5},mir:true}],['i4','Multi-split indoor unit',0,1.6,'Reception',{s:{cap:3},mir:true}],['odu','Variable-refrigerant-flow (VRF) outdoor unit',1.8,0.4,null,{s:{cap:22,cop:3.6}}],['gr','Grid connection',1.8,-0.9]],
 p:[['odu.liq','i1.liq','r'],['odu.liq','i2.liq','r'],['odu.liq','i3.liq','r'],['odu.liq','i4.liq','r'],['i1.gas','odu.gas','r'],['i2.gas','odu.gas','r'],['i3.gas','odu.gas','r'],['i4.gas','odu.gas','r'],['gr.bus2','odu.pwr','p']]});

/* How the live demo runs these parts: role, kind and default ratings */
simParts({
  'Radiator heating circuit':{r:'hcirc',k:'rad',d:{ua:0.15,room:21,fmax:55,fmin:25}},
  'Underfloor heating loop':{r:'hcirc',k:'ufh',d:{ua:0.15,room:21,fmax:35,fmin:25}},
  'Wall radiator':{r:'emit',k:'rad',d:{cap:1.5}},
  'Hydronic radiant panel':{r:'emit',k:'panel',d:{cap:1.2}},
  'Fan-coil terminal':{r:'emit',k:'fcu',cool:1,d:{cap:3}},
  'Active chilled beam':{r:'cload',k:'beam',d:{cap:2}},
  'IT rack':{r:'cload',k:'it',d:{cap:8}},
  'Swimming pool':{r:'store',k:'pool',d:{kwh:2700,loss:130,sp:28,hys:1}},
  'Multi-split indoor unit':{r:'idu',d:{cap:2.5}},
  'Occupied space':{r:'zone'},
  'Zone (mixed ventilation)':{r:'zone'},
  'Zone (displacement ventilation)':{r:'zone'},
  'Glasshouse':{r:'zone'},
  'Computer-room air handler':{r:'coil',k:'crah',d:{cap:10}}});
