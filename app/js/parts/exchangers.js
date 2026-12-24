/* Heat exchangers: parts in the library. They can be placed, wired and rated; the live demo runs the parts listed in simParts at the end. */
addParts([
['Heat exchanger (generic)','W','hx','',{p:'L25:y=pri_in>in,L75:y=pri_out>out,R25:w=sec_out>out,R75:w=sec_in>in',w:56,h:64,grp:'Converters'}],
['Shell-and-tube exchanger','W','hx','',{p:'L25:y=pri_in>in,L75:y=pri_out>out,R25:w=sec_out>out,R75:w=sec_in>in',w:56,h:64,grp:'Converters'}],
['Brazed plate exchanger','W','phe','PHE',{p:'L25:w=a_in>in,L75:w=a_out>out,R25:w=b_out>out,R75:w=b_in>in',w:52,h:60,grp:'Converters'}],
['Spiral-plate exchanger','W','phe','',{p:'L25:w=a_in>in,L75:w=a_out>out,R25:w=b_out>out,R75:w=b_in>in',w:52,h:60,grp:'Converters'}],
['Tube-in-tube exchanger','W','phe','',{p:'L25:w=a_in>in,L75:w=a_out>out,R25:w=b_out>out,R75:w=b_in>in',w:52,h:60,grp:'Converters'}],
['Immersed plate exchanger','G','phe','',{p:'L25:w=in>in,L75:w=out>out,R50:w=mod>out',w:52,h:60,grp:'Converters'}],
['Heat-network interface unit','G','phe','DHS',{p:'L25:w=prim_in>in,L75:w=prim_out>out,R25:w=sec_out>out,R75:w=sec_in>in',w:70,h:64,grp:'Converters'}],
['Natural cooling box','W','phe','NC',{p:'L25:y=src_in>in,L75:y=src_out>out,R25:w=out>out,R75:w=in>in',w:52,h:60,grp:'Converters'}],
['Greywater heat recovery','W','phe','',{p:'L25:w=a_in>in,L75:w=a_out>out,R25:w=b_out>out,R75:w=b_in>in',w:52,h:60,grp:'Converters'}]
]);


/* Starter: needs this family and the emitter family */
addStarter({name:'Heat-network substation',desc:'Interface unit on a district heat network feeding a buffer vessel and radiators in the living room, the bedroom and the bathroom',
 u:[['hn','Heat-network interface unit',0,0],['pm','Circulator pump',1,0],['st','Buffer vessel',2,0],['p2','Circulator pump',2.53333,0.39,'Radiator return pump',{mir:true}],['r1','Wall radiator',4,-0.7,'Living room radiator',{s:{cap:1.5}}],['r2','Wall radiator',4,0.4,'Bedroom radiator',{s:{cap:0.9}}],['r3','Wall radiator',4,1.5,'Bathroom radiator',{s:{cap:0.6}}],['gr','Grid connection',1.1,-1.3],
  ['cb1','Water combiner (3 to 1)',3.46667,0.39,'Heating combiner',{mir:true}]],
 p:[['hn','pm'],['pm','st'],['st','r1'],['st','r2'],['st','r3'],['r1.out','cb1.i1','w'],['r2.out','cb1.i2','w'],['r3.out','cb1.i3','w'],['p2.out','st.bot_in2'],['st.bot_in','hn.sec_in'],['gr.bus','pm.pwr','p'],['gr.bus2','p2.pwr','p'],
  ['cb1.out','p2.in','w']]});

/* How the live demo runs these parts: role, kind and default ratings */
simParts({
  'Heat exchanger (generic)':{r:'pass'},
  'Shell-and-tube exchanger':{r:'pass'},
  'Brazed plate exchanger':{r:'pass'},
  'Spiral-plate exchanger':{r:'pass'},
  'Tube-in-tube exchanger':{r:'pass'},
  'Immersed plate exchanger':{r:'pass'},
  'Greywater heat recovery':{r:'pass'},
  'Natural cooling box':{r:'ncool',d:{cap:5,room:25,hold:12}},
  'Heat-network interface unit':{r:'src',k:'dh',d:{bcap:10,beff:97}}});
