/* Ground, water and sea heat sources: parts in the library. They can be placed, wired and rated; the live demo does not simulate them yet. */
addParts([
['Borehole ground loop','G','bhe','',{p:'T20:w=in>in,T80:w=out>in',w:44,h:100,grp:'Sources'}],
['Foundation heat pile','G','bhe','',{p:'T20:w=in>in,T80:w=out>in',w:44,h:100,grp:'Sources'}],
['Shallow ground collector','G','ground','',{p:'L50:w=in>in,R50:w=out>out',w:100,h:40,grp:'Sources'}],
['Water well','G','well','',{p:'T0:w=out>in',w:40,h:90,grp:'Sources'}],
['Screened sea intake','G','intake','',{p:'R50:w=out>out',w:50,h:36,grp:'Sources'}],
['Sea outfall diffuser','G','intake','',{p:'L50:w=in>in',w:50,h:36,grp:'Sources'}],
['Earth-to-air duct','A','ground','',{p:'L50:a=in>in,R50:a=out>out',w:100,h:40,grp:'Sources'}]
]);
