/* Heat exchangers: parts in the library. They can be placed, wired and rated; the live demo does not simulate them yet. */
addParts([
['Heat exchanger (generic)','W','hx','',{p:'L25:y=pri_in>in,L75:y=pri_out>in,R25:w=sec_out>out,R75:w=sec_in>out',w:56,h:64,grp:'Converters'}],
['Shell-and-tube exchanger','W','hx','',{p:'L25:y=pri_in>in,L75:y=pri_out>in,R25:w=sec_out>out,R75:w=sec_in>out',w:56,h:64,grp:'Converters'}],
['Brazed plate exchanger','W','phe','PHE',{p:'L25:w=a_in>in,L75:w=a_out>in,R25:w=b_out>out,R75:w=b_in>out',w:52,h:60,grp:'Converters'}],
['Spiral-plate exchanger','W','phe','',{p:'L25:w=a_in>in,L75:w=a_out>in,R25:w=b_out>out,R75:w=b_in>out',w:52,h:60,grp:'Converters'}],
['Tube-in-tube exchanger','W','phe','',{p:'L25:w=a_in>in,L75:w=a_out>in,R25:w=b_out>out,R75:w=b_in>out',w:52,h:60,grp:'Converters'}],
['Immersed plate exchanger','G','phe','',{p:'L25:w=in>in,L75:w=out>in,R50:w=mod>out',w:52,h:60,grp:'Converters'}],
['Heat-network interface unit','G','phe','DHS',{p:'L25:w=prim_in>in,L75:w=prim_out>in,R25:w=sec_out>out,R75:w=sec_in>out',w:70,h:64,grp:'Converters'}],
['Greywater heat recovery','W','phe','',{p:'L25:w=a_in>in,L75:w=a_out>in,R25:w=b_out>out,R75:w=b_in>out',w:52,h:60,grp:'Converters'}]
]);


/* Starter: needs this family and the emitter family */
addStarter({name:'Heat-network substation',desc:'Interface unit on a district heat network feeding a cylinder and radiators',
 u:[['hn','Heat-network interface unit',0,0],['pm','Circulator pump',1,0],['st','Hot-water cylinder',2,0],['r1','Wall radiator',3,-0.4],['r2','Wall radiator',3,0.6]],
 p:[['hn','pm'],['pm','st'],['st','r1'],['st','r2']]});
