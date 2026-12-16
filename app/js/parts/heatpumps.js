/* More heat pump types and refrigerant parts: parts in the library. They can be placed, wired and rated; the live demo runs the parts listed in simParts at the end. */
addParts([
['Heat pump (water-to-water)','G','hp','',{p:'L20:w=cond_in>in,L52:w=cond_out>in,R20:w=evap_out>out,R52:w=evap_in>out',w:92,h:96,grp:'Sources'}],
['Water-loop heat pump','G','hp','',{p:'L20:w=cond_in>in,L52:w=cond_out>in,R20:w=evap_out>out,R52:w=evap_in>out',w:92,h:96,grp:'Sources'}],
['Transcritical CO₂ heat pump','G','hp','',{p:'L20:w=cond_in>in,L52:w=cond_out>in,R20:w=evap_out>out,R52:w=evap_in>out',w:92,h:96,grp:'Sources'}],
['Multi-split outdoor unit','G','box','ODU',{p:'L30:r=liq>in,L70:r=gas>in',w:64,h:60,grp:'Sources'}],
['Refrigerant compressor','G','comp','',{p:'L25:r=suc>in,R25:r=dis>out',w:44,h:44,grp:'Distribution'}],
['Electronic expansion valve (EEV)','W','eev','',{p:'L50:r=in>in,R50:r=out>out',w:34,h:30,grp:'Distribution'}],
['Refrigerant reversing valve','W','valve3','',{p:'L25:r=a>in,L75:r=b>in,R25:r=c>out,R75:r=d>out',w:34,h:34,grp:'Distribution'}],
['Refrigerant filter-drier','W','strainer','',{p:'L50:r=in>in,R50:r=out>out',w:30,h:24,grp:'Distribution'}]
]);

/* How the live demo runs these parts: role, kind and default ratings */
simParts({
  'Heat pump (water-to-water)':{r:'src',k:'hp',d:{cap:8}},
  'Water-loop heat pump':{r:'src',k:'hp',d:{cap:6}},
  'Transcritical CO₂ heat pump':{r:'src',k:'hp',d:{cap:5}}});
