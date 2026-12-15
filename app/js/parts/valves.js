/* Valves and tees: parts in the library. They can be placed, wired and rated; the live demo runs the parts listed in simParts at the end. */
addParts([
['Ball valve','W','valve','',{p:'L50:w=in>in,R50:w=out>out',w:30,h:24,grp:'Distribution'}],
['Butterfly valve','W','valve','',{p:'L50:w=in>in,R50:w=out>out',w:30,h:24,grp:'Distribution'}],
['Isolation valve','W','valve','',{p:'L50:w=in>in,R50:w=out>out',w:30,h:24,grp:'Distribution'}],
['Flow-balancing valve','W','valve','',{p:'L50:w=in>in,R50:w=out>out',w:30,h:24,grp:'Distribution'}],
['Modulating two-port valve','W','valve','',{p:'L50:w=in>in,R50:w=out>out',w:30,h:24,grp:'Distribution'}],
['Three-port valve','W','valve3','',{p:'L50:w=in>in,R50:w=out>out,B100:w=bypass>out',w:34,h:34,grp:'Distribution'}],
['Diverting tee','W','tee','',{p:'L50:w>bi,R50:w>bi,B100:w>bi',w:24,h:24,grp:'Distribution'}],
['Mixing tee','W','tee','',{p:'L50:w>bi,R50:w>bi,B100:w>bi',w:24,h:24,grp:'Distribution'}],
['Non-return valve','W','check','',{p:'L50:w=in>in,R50:w=out>out',w:28,h:22,grp:'Distribution'}],
['Check-valve bridge','W','box','',{p:'L50:r=in>in,R50:r=out>out,T50:r=a>in,B50:r=b>out',w:56,h:44,grp:'Distribution'}],
['Pressure relief valve','W','check','',{p:'L50:w=in>in,R50:w=out>out',w:28,h:22,grp:'Distribution'}],
['Pressure-reducing regulator','W','valve','',{p:'L50:w=in>in,R50:w=out>out',w:30,h:24,grp:'Distribution'}],
['Y-strainer','W','strainer','',{p:'L50:w=in>in,R50:w=out>out',w:30,h:24,grp:'Distribution'}]
]);

/* How the live demo runs these parts: role, kind and default ratings */
simParts({
  'Ball valve':{r:'pass'},
  'Butterfly valve':{r:'pass'},
  'Isolation valve':{r:'pass'},
  'Flow-balancing valve':{r:'pass'},
  'Modulating two-port valve':{r:'pass'},
  'Three-port valve':{r:'pass'},
  'Diverting tee':{r:'pass'},
  'Mixing tee':{r:'pass'},
  'Non-return valve':{r:'pass'},
  'Pressure relief valve':{r:'pass'},
  'Pressure-reducing regulator':{r:'pass'},
  'Y-strainer':{r:'pass'}});
