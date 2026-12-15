/* Ground, water and sea heat sources: parts in the library. They can be placed, wired and rated; the live demo runs the parts listed in simParts at the end. */
addParts([
['Borehole ground loop','G','bhe','',{p:'T20:w=in>in,T80:w=out>in',w:44,h:100,grp:'Sources'}],
['Foundation heat pile','G','bhe','',{p:'T20:w=in>in,T80:w=out>in',w:44,h:100,grp:'Sources'}],
['Shallow ground collector','G','ground','',{p:'L50:w=in>in,R50:w=out>out',w:100,h:40,grp:'Sources'}],
['Water well','G','well','',{p:'T0:w=out>in',w:40,h:90,grp:'Sources'}],
['Screened sea intake','G','intake','',{p:'R50:w=out>out',w:50,h:36,grp:'Sources'}],
['Sea outfall diffuser','G','intake','',{p:'L50:w=in>in',w:50,h:36,grp:'Sources'}],
['Earth-to-air duct','A','ground','',{p:'L50:a=in>in,R50:a=out>out',w:100,h:40,grp:'Sources'}]
]);


/* Starter: needs the ground, heat pump, storage and emitter families */
addStarter({name:'Borehole heating loop',desc:'Ground loop, brine circulator, heat pump, buffer vessel and two wall radiators',
 u:[['bh','Borehole ground loop',0,0],['p1','Circulator pump',1,0,'Brine pump'],['hp','Water-loop heat pump',2,0],['p2','Circulator pump',3,0,'Heating pump'],['buf','Buffer vessel',4,0],['r1','Wall radiator',5,-0.4],['r2','Wall radiator',5,0.6]],
 p:[['bh','p1','y'],['p1','hp','y'],['hp','p2'],['p2','buf'],['buf','r1'],['buf','r2']]});

/* How the live demo runs these parts: role, kind and default ratings */
simParts({
  'Borehole ground loop':{r:'amb',T:10},
  'Foundation heat pile':{r:'amb',T:11},
  'Shallow ground collector':{r:'amb',T:6},
  'Water well':{r:'amb',T:11},
  'Screened sea intake':{r:'amb',T:9},
  'Earth-to-air duct':{r:'aduct'}});
