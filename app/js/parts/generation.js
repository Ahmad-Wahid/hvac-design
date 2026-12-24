/* On-site generation, fuel cells and hydrogen: parts in the library. They can be placed, wired and rated; the live demo runs the parts listed in simParts at the end. */
addParts([
['Cogeneration engine (CHP)','G','gen','CHP',{p:'R25:w=heat>out,R75:p=power,L50:w=return>in,T50:g=gas>in',w:64,h:56,grp:'Sources'}],
['Diesel / gas genset','P','gen','G',{p:'R50:p=out,L50:g=fuel>in',w:48,h:48,grp:'Sources'}],
['Gas microturbine','P','turb','MT',{p:'R50:p=out,L50:g=gas>in',w:48,h:48,grp:'Sources'}],
['Fuel-cell stack','G','fc','FC',{p:'L50:p=ac_out,R25:w=heat_out>out,R75:w=heat_in>in,B50:w=fuel>in',w:64,h:64,grp:'Sources'}],
['Wind generator','P','turb','WT',{p:'R50:p=out',w:48,h:48,grp:'Sources'}],
['Water electrolyser','P','elz','',{p:'L50:d=dc,R50:w=h2>out',w:56,h:56,grp:'Converters'}],
['Hydrogen vessel','S','h2','',{p:'L50:w=in>in,R50:w=out>out',w:70,h:48,grp:'Storage'}]
]);


/* Starters: need this family and the electrical family */
addStarter({name:'Micro-CHP with thermal store',desc:'Gas-fired cogeneration engine (from a gas grid connection) serving a hot-water cylinder with a tap, and the building through a switchboard with a grid connection',
 u:[['gg','Gas grid connection',0,-1.2],['chp','Cogeneration engine (CHP)',0,0],['pm','Circulator pump',1,0],['st','Hot-water cylinder',2,0],['tp','Hot-water tap',3,0],['sb','Switchboard',1,1.6],['ld','Building load',2.4,1.6],['gr','Grid connection',1,2.8],
  ['ab1','AC bus',1.66667,1.46087,'AC bus']],
 p:[['gg','chp','g'],['chp','pm','w'],['pm','st'],['st','tp'],['st.bot_in','chp.return'],['chp','sb','p'],['ab1.b6','ld.in1','p'],['sb.o2','gr.bus','p'],['ab1.b7','pm.pwr2','p'],
  ['sb.o1','ab1.b1','p']]});
addStarter({name:'Solar-to-hydrogen island',bt:'commercial',desc:'PV and battery on a DC bus behind an inverter; surplus runs an electrolyser into a vessel; a fuel-cell stack returns power overnight',
 u:[['pv','Solar PV array',0,0],['dcb','DC bus',1,0.6],['inv','Inverter (DC to AC)',2,0],['sb','Switchboard',3,0],['bt','Battery',1,1.6],['el','Water electrolyser',2,1.6],['hv','Hydrogen vessel',3,1.6],['fc','Fuel-cell stack',4,1.6],['ld','Building load',4,0],['ld2','Building load',5,1.6,'Night load']],
 p:[['pv','dcb','d'],['bt','dcb','d'],['el','dcb','d'],['dcb','inv','d'],['inv','sb','p'],['sb','ld','p'],['el','hv','w'],['hv','fc','w'],['fc','ld2','p']]});

/* How the live demo runs these parts: role, kind and default ratings */
simParts({
  'Cogeneration engine (CHP)':{r:'src',k:'chp',d:{bcap:6,beff:65,el:25}},
  'Diesel / gas genset':{r:'acgen',k:'disp',d:{cap:10,eff:35}},
  'Gas microturbine':{r:'acgen',k:'disp',d:{cap:30,eff:28}},
  'Fuel-cell stack':{r:'acgen',k:'disp',d:{cap:5,eff:50}},
  'Wind generator':{r:'acgen',k:'wind',d:{cap:6}},
  'Water electrolyser':{r:'elz',d:{cap:5,eff:65}}});
