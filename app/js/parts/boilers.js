/* More boilers: parts in the library. They can be placed, wired and rated; the live demo does not simulate them yet. */
addParts([
['Condensing gas boiler','G','boiler','CB',{p:'L25:w=ret>in,L75:w=sup_in>in,R25:w=sup>out,B100:p=fuel',w:60,h:70,grp:'Sources'}],
['Wood-pellet boiler','G','boiler','BM',{p:'L25:w=ret>in,L75:w=sup_in>in,R25:w=sup>out,B100:p=fuel',w:60,h:70,grp:'Sources'}],
['Electric immersion heater','G','boiler','',{p:'L50:w=in>in,R50:w=out>out',w:60,h:70,grp:'Sources'}]
]);
