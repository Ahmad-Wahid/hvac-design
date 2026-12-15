/* More electrical equipment: parts in the library. They can be placed, wired and rated; the live demo does not simulate them yet. */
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
