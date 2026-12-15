/* On-site generation, fuel cells and hydrogen: parts in the library. They can be placed, wired and rated; the live demo does not simulate them yet. */
addParts([
['Cogeneration engine (CHP)','G','gen','CHP',{p:'R25:w=heat>out,R75:p=power,L50:w=return>in',w:64,h:56,grp:'Sources'}],
['Diesel / gas genset','P','gen','G',{p:'R50:p=out,L50:w=fuel>in',w:48,h:48,grp:'Sources'}],
['Gas microturbine','P','turb','MT',{p:'R50:p=out',w:48,h:48,grp:'Sources'}],
['Fuel-cell stack','G','fc','FC',{p:'L50:p=ac_out,R25:w=heat_out>out,R75:w=heat_in>out,B50:w=fuel>out',w:64,h:64,grp:'Sources'}],
['Wind generator','P','turb','WT',{p:'R50:p=out',w:48,h:48,grp:'Sources'}],
['Water electrolyser','P','elz','',{p:'L50:d=dc,R50:w=h2>out',w:56,h:56,grp:'Converters'}],
['Hydrogen vessel','S','h2','',{p:'L50:w=in>in,R50:w=out>out',w:70,h:48,grp:'Storage'}]
]);
