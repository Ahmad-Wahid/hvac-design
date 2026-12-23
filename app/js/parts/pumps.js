/* Pumps and pipework accessories: parts in the library. They can be placed, wired and rated; the live demo runs the parts listed in simParts at the end. */
addParts([
['Inverter-driven pump','W','vpump','',{p:'L50:w=in>in,R50:w=out>out,T50:p=pwr>in',w:40,h:40,grp:'Distribution'}],
['Submersible pump','W','subpump','',{p:'T20:w=out>out,B80:w=in>in,L50:p=pwr>in',w:36,h:44,grp:'Distribution'}],
['Pressure expansion vessel','W','exp','',{p:'T0:w=conn>in',w:34,h:46,grp:'Distribution'}],
['Air / dirt separator','W','exp','',{p:'L50:w=in>in,R50:w=out>out',w:34,h:46,grp:'Distribution'}],
['Floor drain with trap','W','exp','',{p:'T0:w=in>in',w:34,h:46,grp:'Distribution'}],
['Distribution header','W','header','',{p:'L15:w>bi,L50:w>bi,L85:w>bi,R15:w>bi,R50:w>bi,R85:w>bi',w:26,h:110,grp:'Distribution'}],
['Circuit manifold','W','header','',{p:'T10:w>bi,T30:w>bi,T50:w>bi,T70:w>bi,T90:w>bi,B30:w=S>out,B70:w=R>out',w:80,h:36,grp:'Distribution'}]
]);

/* How the live demo runs these parts: role, kind and default ratings */
simParts({
  'Air / dirt separator':{r:'pass'},
  'Distribution header':{r:'pass'},
  'Circuit manifold':{r:'pass'},
  'Inverter-driven pump':{r:'mover'},
  'Submersible pump':{r:'mover'}});
