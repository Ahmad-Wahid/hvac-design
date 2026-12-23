/* Heat recovery and humidity control: parts in the library. They can be placed, wired and rated; the live demo runs the parts listed in simParts at the end. */
addParts([
['Heat recovery ventilator (HRV)','A','wheelhx','HRV',{p:'L25:a=oa_in>in,L75:a=ra_out>out,R25:a=sa_out>out,R75:a=ra_in>in',w:60,h:60,grp:'Converters'}],
['Rotary recovery wheel','A','wheelhx','RHW',{p:'L25:a=oa_in>in,L75:a=ra_out>out,R25:a=sa_out>out,R75:a=ra_in>in',w:60,h:60,grp:'Converters'}],
['Counter-flow plate recuperator','A','wheelhx','CF',{p:'L25:a=oa_in>in,L75:a=ra_out>out,R25:a=sa_out>out,R75:a=ra_in>in',w:60,h:60,grp:'Converters'}],
['Enthalpy recovery ventilator','A','wheelhx','ERV',{p:'L25:a=oa_in>in,L75:a=ra_out>out,R25:a=sa_out>out,R75:a=ra_in>in',w:60,h:60,grp:'Converters'}],
['Heat-pipe recovery unit','A','wheelhx','HP',{p:'L25:a=oa_in>in,L75:a=ra_out>out,R25:a=sa_out>out,R75:a=ra_in>in',w:60,h:60,grp:'Converters'}],
['Sensible recovery core','A','wheelhx','SHX',{p:'L25:a=oa_in>in,L75:a=ra_out>out,R25:a=sa_out>out,R75:a=ra_in>in',w:60,h:60,grp:'Converters'}],
['Single-core recovery HX','A','wheelhx','SHX',{p:'L25:a=oa_in>in,L75:a=ra_out>out,R25:a=sa_out>out,R75:a=ra_in>in',w:60,h:60,grp:'Converters'}],
['Coil-loop recovery pair','A','wheelhx','RAC',{p:'L25:a=oa_in>in,L75:a=ra_out>out,R25:a=sa_out>out,R75:a=ra_in>in',w:60,h:60,grp:'Converters'}],
['Indirect evaporative exchanger','A','wheelhx','IEC',{p:'L25:a=oa_in>in,L75:a=ra_out>out,R25:a=sa_out>out,R75:a=ra_in>in',w:60,h:60,grp:'Converters'}],
['Desiccant wheel','A','wheel','',{p:'L25:a=pa_in>in,L75:a=ra_in>in,R25:a=pa_out>out,R75:a=ra_out>out',w:34,h:64,grp:'Converters'}],
['Adiabatic humidifier','A','humid','',{p:'L50:a=in>in,R50:a=out>out,B100:w=water>out',w:52,h:48,grp:'Converters'}],
['Steam-injection humidifier','A','humid','STM',{p:'L50:a=in>in,R50:a=out>out,B100:w=water>out',w:52,h:48,grp:'Converters'}],
['Direct evaporative pad','A','humid','DEC',{p:'L50:a=in>in,R50:a=out>out,B100:w=water>out',w:52,h:48,grp:'Converters'}],
['Dehumidifier unit','A','humid','',{p:'L50:a=in>in,R50:a=out>out,B100:w=water>out',w:52,h:48,grp:'Converters'}],
['Liquid-desiccant absorber','A','humid','LDD',{p:'L50:a=in>in,R50:a=out>out,T25:w=sol_in>in,B75:w=sol_out>out',w:52,h:48,grp:'Converters'}],
['Desiccant solution regenerator','A','humid','REG',{p:'L50:a=in>in,R50:a=out>out,T25:w=sol_in>in,B75:w=sol_out>out',w:52,h:48,grp:'Converters'}]
]);


/* Starter: needs the recovery, ground, air handling and emitter families */
addStarter({name:'Recovery ventilation with earth duct',desc:'Earth-to-air pre-conditioning, rotary recovery wheel, supply and extract fans for the open office, the reception and the meeting room',
 u:[['ed','Earth-to-air duct',0,0],['rw','Rotary recovery wheel',1,0],['sf','Air fan',1.86667,-0.17391,'Supply fan',{X:15500,Y:12100}],['z1','Zone (displacement ventilation)',3.6,-0.4,'Open office'],['z2','Zone (displacement ventilation)',3.6,0.7,'Reception'],['z3','Zone (displacement ventilation)',3.6,1.8,'Meeting room'],['ef','Air fan',1.86667,0.41739,'Extract fan',{mir:true,X:14500,Y:8350}],['gr','Grid connection',2.1,-1.3],
  ['sp1','Air splitter (1 to 3)',2.8,-0.08695,'Supply splitter',{X:15150,Y:10450,Z:3100}],['cb1','Air combiner (3 to 1)',4.26667,1.2,'Return combiner',{mir:true,X:16250,Y:6600,Z:3300}]],
 p:[['ed','rw','a'],['rw','sf','a'],['sp1.o1','z1.supply','a'],['sp1.o2','z2.supply','a'],['sp1.o3','z3.supply','a'],['z1.return','cb1.i1','a'],['z2.return','cb1.i2','a'],['z3.return','cb1.i3','a'],['ef.out','rw.ra_in','a'],['gr.bus','sf.pwr','p'],['gr.bus2','ef.pwr','p'],
  ['sf.out','sp1.in','a'],['cb1.out','ef.in','a']]});

addStarter({name:'Heat recovery ventilator',desc:'A heat recovery ventilator between the outdoor air and the open office, the reception and the meeting room, with supply and extract fans of 300 m³/h and 80 % effectiveness. The charts show outdoor, supply, extract and exhaust air; the Psychrometric chart plots the same states. Swap in an enthalpy ventilator to see humidity recovered too',
 u:[['oa','Fresh-air intake',0,0.6],['hrv','Heat recovery ventilator (HRV)',1,0.6,null,{s:{eff:80}}],['sf','Air fan',2.06667,0.3,'Supply fan',{s:{flow:300},X:16900,Y:10250}],['z1','Zone (displacement ventilation)',3.8,-0.2,'Open office'],['z2','Zone (displacement ventilation)',3.8,0.9,'Reception'],['z3','Zone (displacement ventilation)',3.8,2,'Meeting room'],['ef','Air fan',2.06667,1.32609,'Extract fan',{s:{flow:300},mir:true,X:16400,Y:7650}],['gr','Grid connection',2.3,-1],
  ['sp1','Air splitter (1 to 3)',2.6,0.72609,'Supply splitter',{X:14700,Y:11400,Z:2950}],['cb1','Air combiner (3 to 1)',3.06667,1.15218,'Return combiner',{mir:true,X:16250,Y:8050,Z:2450}]],
 p:[['oa','hrv.oa_in','a'],['hrv.sa_out','sf','a'],['sp1.o1','z1.supply','a'],['sp1.o2','z2.supply','a'],['sp1.o3','z3.supply','a'],['z1.return','cb1.i1','a'],['z2.return','cb1.i2','a'],['z3.return','cb1.i3','a'],['ef.out','hrv.ra_in','a'],['gr.bus','sf.pwr','p'],['gr.bus2','ef.pwr','p'],
  ['sf.out','sp1.in','a'],['cb1.out','ef.in','a']]});

/* How the live demo runs these parts: role, kind and default ratings */
simParts({
  'Adiabatic humidifier':{r:'apass'},
  'Steam-injection humidifier':{r:'apass'},
  'Direct evaporative pad':{r:'apass'},
  'Dehumidifier unit':{r:'apass'},
  'Heat recovery ventilator (HRV)':{r:'arec',d:{eff:80}},
  'Rotary recovery wheel':{r:'arec',d:{eff:75}},
  'Counter-flow plate recuperator':{r:'arec',d:{eff:85}},
  'Enthalpy recovery ventilator':{r:'arec',d:{eff:70}},
  'Heat-pipe recovery unit':{r:'arec',d:{eff:55}},
  'Sensible recovery core':{r:'arec',d:{eff:70}},
  'Single-core recovery HX':{r:'arec',d:{eff:65}},
  'Coil-loop recovery pair':{r:'arec',d:{eff:50}},
  'Indirect evaporative exchanger':{r:'arec',d:{eff:60}},
  'Desiccant wheel':{r:'arec',d:{eff:60}}});
