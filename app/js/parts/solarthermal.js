/* Solar thermal and hybrid collectors: parts in the library. They can be placed, wired and rated; the live demo does not simulate them yet. */
addParts([
['Flat-plate solar collector','G','col','FPC',{p:'L72:y=in>in,R72:y=out>out',w:100,h:62,grp:'Sources'}],
['Vacuum-tube solar collector','G','col','ETC',{p:'L72:y=in>in,R72:y=out>out',w:100,h:62,grp:'Sources'}],
['Trough concentrator','G','col','PTC',{p:'L72:y=in>in,R72:y=out>out',w:100,h:62,grp:'Sources'}],
['Unglazed absorber mat','G','col','UGC',{p:'L72:y=in>in,R72:y=out>out',w:100,h:62,grp:'Sources'}],
['Hybrid PV-thermal panel','G','pvt','',{p:'L72:y=in>in,R72:y=out>out',w:100,h:62,grp:'Sources'}],
['Solar air heater','A','col','',{p:'L72:a=in>in,R72:a=out>out',w:100,h:62,grp:'Sources'}]
]);


/* Starter: needs the heat pump, emitter and solar thermal families */
addStarter({name:'Solar-assisted heat pump',desc:'Hybrid PV-thermal panel charging a cylinder, with a water-loop heat pump lifting the stored heat to a radiant panel',
 u:[['pvt','Hybrid PV-thermal panel',0,0.4],['pc','Circulator pump',1,0.4,'Collector pump'],['tank','Hot-water cylinder',2,0.4],['hp','Water-loop heat pump',3,0.4],['ph','Circulator pump',4,0.4,'Emitter pump'],['rp','Hydronic radiant panel',5,0.4]],
 p:[['pvt','pc','y'],['pc','tank','y'],['tank','hp','w'],['hp','ph','w'],['ph','rp','w']]});
