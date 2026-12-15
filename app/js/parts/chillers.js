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


/* Starters: need the chiller, emitter and air handling families */
addStarter({name:'Chilled-water plant with dry cooler',desc:'Water chiller rejecting heat to a dry air cooler and serving an air handler coil, fan and zone',
 u:[['dc','Dry air cooler',0,0],['pc','Circulator pump',0,1.2,'Condenser pump'],['ch','Water chiller',1,1.2],['pe','Circulator pump',2,1.2,'Chilled pump'],['coil','Chilled-water coil',3,1.2],['fan','Air fan',4,0.3],['z','Zone (mixed ventilation)',5,0.3]],
 p:[['dc','pc','c'],['pc','ch','c'],['ch','pe','c'],['pe','coil','c'],['coil','fan','a'],['fan','z','a']]});
addStarter({name:'Server-hall cooling loop',desc:'IT racks cooled by a computer-room air handler on a chilled loop with chiller and dry cooler',
 u:[['rk','IT rack',0,0],['cr','Computer-room air handler',1,0],['pe','Circulator pump',2,0,'Chilled pump'],['ch','Water chiller',3,0],['pc','Circulator pump',3,1.3,'Reject pump'],['dc','Dry air cooler',2,1.3]],
 p:[['cr','rk','a'],['cr','pe','c'],['pe','ch','c'],['ch','pc','c'],['pc','dc','c']]});
