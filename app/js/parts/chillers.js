/* Chillers and heat rejection: parts in the library. They can be placed, wired and rated; the live demo does not simulate them yet. */
addParts([
['Water chiller','G','chiller','CHILLER',{p:'L22:c=chw_in>in,L65:c=chw_out>in,R22:w=cw_in>out,R65:w=cw_out>out',w:92,h:76,grp:'Sources'}],
['Air-cooled water chiller','G','chiller','CH',{p:'L22:c=chw_in>in,L65:c=chw_out>in',w:92,h:76,grp:'Sources'}],
['Absorption cooling machine','G','abs','ABS',{p:'L25:w=gen_in>in,L75:w=gen_out>in,R25:c=chw_out>out,R75:c=chw_in>out',w:90,h:76,grp:'Sources'}],
['Adsorption cooling machine','G','abs','ADS',{p:'L25:w=gen_in>in,L75:w=gen_out>in,R25:c=chw_out>out,R75:c=chw_in>out',w:90,h:76,grp:'Sources'}],
['Evaporative cooling tower','G','tower','',{p:'L72:w=in>in,R72:w=out>out',w:76,h:84,grp:'Sources'}],
['Dry air cooler','G','tower','',{p:'L72:w=in>in,R72:w=out>out',w:76,h:84,grp:'Sources'}],
['Closed-loop fluid cooler','G','tower','',{p:'L72:w=in>in,R72:w=out>out',w:76,h:84,grp:'Sources'}]
]);
