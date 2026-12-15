/* More electrical equipment: parts in the library. They can be placed, wired and rated; the live demo runs the parts listed in simParts at the end. */
addParts([
['Step-down transformer','P','xfmr','',{p:'L50:p=pri,R50:p=sec',w:52,h:40,grp:'Converters'}],
['Switchboard','P','panel','',{p:'L50:p=in,R25:p=o1,R50:p=o2,R75:p=o3',w:56,h:64,grp:'Distribution'}],
['Uninterruptible supply','P','box','UPS',{p:'L50:p,R50:p',w:56,h:44,grp:'Storage'}],
['Panel-level micro-inverter','P','inv','',{p:'L50:d=in,R50:p=out',w:56,h:44,grp:'Converters'}],
['Solar charge regulator','P','inv','MPPT',{p:'L50:d=in,R50:d=out',w:56,h:44,grp:'Converters'}],
['EV charging post','P','ev','',{p:'L50:p=in',w:48,h:60,grp:'Loads and draw-off'}],
['Electricity meter','P','emeter','',{p:'L50:p=in,R50:p=out',w:44,h:44,grp:'Distribution'}],
['Sun-tracking PV frame','P','pv','',{p:'L72:d=dc_neg,R72:d=dc_pos',w:86,h:56,grp:'Sources'}]
]);


/* Starter: uses this family only */
addStarter({name:'Rooftop PV, battery and EV post',desc:'Solar array and battery behind one inverter, feeding a switchboard with loads, an EV post and the grid',
 u:[['pv','Solar PV array',0,0],['reg','Solar charge regulator',1,0],['bat','Battery',2,0],['inv','Inverter (DC to AC)',3,0],['sb','Switchboard',4,0],['ld','Building load',5,-0.6],['ev','EV charging post',5,0.3],['gr','Grid connection',5,1.2]],
 p:[['pv','reg','d'],['reg','bat','d'],['bat','inv','d'],['inv','sb','p'],['sb','ld','p'],['sb','ev','p'],['sb','gr','p']]});

/* How the live demo runs these parts: role, kind and default ratings */
simParts({
  'Panel-level micro-inverter':{r:'inv'},
  'EV charging post':{r:'load',prof:'ev',d:{use:14}},
  'Sun-tracking PV frame':{r:'gen',d:{kwp:4}}});
