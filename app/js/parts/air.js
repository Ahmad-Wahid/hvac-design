/* Air handling: units, fans, ducts and coils: parts in the library. They can be placed, wired and rated; the live demo runs the parts listed in simParts at the end. */
addParts([
['Air handler (AHU)','A','ahu','AHU',{p:'L50:a=in>in,R50:a=out>out,T12:c=w_in>in,B88:c=w_out>out',w:110,h:56,grp:'Distribution'}],
['Packaged rooftop unit','A','ahu','RTU',{p:'L50:a=in>in,R50:a=out>out,T12:c=w_in>in,B88:c=w_out>out',w:110,h:56,grp:'Distribution'}],
['Air fan','A','fan','',{p:'L50:a=in>in,R50:a=out>out',w:44,h:44,grp:'Distribution'}],
['Air damper','A','damper','',{p:'L50:a=in>in,R50:a=out>out',w:34,h:44,grp:'Distribution'}],
['Air filter','A','filter','',{p:'L50:a=in>in,R50:a=out>out',w:34,h:46,grp:'Distribution'}],
['Air mixing box','A','duct','MIX',{p:'L25:a=oa>in,L75:a=ra>in,R50:a=out>out',w:60,h:30,grp:'Distribution'}],
['Fresh-air intake','A','duct','OA',{p:'R50:a=out>out',w:44,h:30,grp:'Distribution'}],
['Variable-air-volume box','A','duct','VAV',{p:'L50:a=in>in,R50:a=out>out',w:60,h:30,grp:'Distribution'}],
['Duct attenuator','A','duct','',{p:'L50:a=in>in,R50:a=out>out',w:50,h:28,grp:'Distribution'}],
['Ceiling air diffuser','T','diff','',{p:'T50:a=in>in',w:44,h:34,grp:'Loads and draw-off'}],
['Extract grille','T','grille','',{p:'T50:a=out>in',w:44,h:34,grp:'Loads and draw-off'}],
['Electric duct heater','A','heater','',{p:'L50:a=in>in,R50:a=out>out',w:60,h:40,grp:'Converters'}],
['Chilled-water coil','A','coil','CC',{p:'L50:a=air_in>in,R50:a=air_out>out,T22:c=w_in>in,B78:c=w_out>out',w:62,h:68,grp:'Converters'}],
['Hot-water coil','A','coil','HC',{p:'L50:a=air_in>in,R50:a=air_out>out,T22:w=w_in>in,B78:w=w_out>out',w:62,h:68,grp:'Converters'}],
['Direct-expansion coil','A','coil','DX',{p:'L50:a=air_in>in,R50:a=air_out>out,T22:r=r_in>in,B78:r=r_out>out',w:62,h:68,grp:'Converters'}],
['Refrigerant condenser coil','A','coil','CD',{p:'L50:a=air_in>in,R50:a=air_out>out,T22:r=r_in>in,B78:r=r_out>out',w:62,h:68,grp:'Converters'}],
['Process-water coil','A','coil','CW',{p:'L50:a=air_in>in,R50:a=air_out>out,T22:c=w_in>in,B78:c=w_out>out',w:62,h:68,grp:'Converters'}],
['Glycol run-around coil','A','coil','GL',{p:'L50:a=air_in>in,R50:a=air_out>out,T22:y=w_in>in,B78:y=w_out>out',w:62,h:68,grp:'Converters'}],
['Generic air coil','A','coil','C',{p:'L50:a=air_in>in,R50:a=air_out>out,T22:w=w_in>in,B78:w=w_out>out',w:62,h:68,grp:'Converters'}]
]);


/* Starter: needs the air handling, chiller, storage and emitter families. It turns the Results calculation on. */
addStarter({name:'Dehumidifying air handler',hidden:true,climate:'summer',desc:'Fresh air, chilled coil, electric reheat, fan and occupied space, with the coil load in Results',psy:true,
 u:[['fa','Fresh-air intake',0,0],['cc','Chilled-water coil',1,0],['rh','Electric duct heater',2,0,'Reheater',{s:{cap:6}}],['fan','Air fan',3,0],['sp','Occupied space',4,0],['ch','Water chiller',1,1.5,'Water chiller',{s:{cap:45}}],['bf','Buffer vessel',2.3,1.5,'Chilled buffer']],
 p:[['fa','cc','a'],['cc','rh','a'],['rh','fan','a'],['fan','sp','a'],['ch.chw_out','bf','c'],['bf','cc.w_in','c'],['cc.w_out','ch.chw_in','c']]});

/* How the live demo runs these parts: role, kind and default ratings */
simParts({
  'Hot-water coil':{r:'emit',k:'coil',d:{cap:5}},
  'Generic air coil':{r:'emit',k:'coil',cool:1,d:{cap:5}},
  'Air handler (AHU)':{r:'coil',k:'ahu',d:{cap:15}},
  'Packaged rooftop unit':{r:'coil',k:'ahu',d:{cap:15}},
  'Chilled-water coil':{r:'coil',k:'coil',d:{cap:10}},
  'Process-water coil':{r:'coil',k:'coil',d:{cap:10}},
  'Air fan':{r:'fan'},
  'Air damper':{r:'apass'},
  'Air filter':{r:'apass'},
  'Air mixing box':{r:'apass'},
  'Variable-air-volume box':{r:'apass'},
  'Duct attenuator':{r:'apass'},
  'Ceiling air diffuser':{r:'apass'},
  'Extract grille':{r:'apass'},
  'Fresh-air intake':{r:'apass'},
  'Electric duct heater':{r:'aheat',k:'elec',d:{cap:3}}});
