/* More storage types: parts in the library. They can be placed, wired and rated; the live demo runs the parts listed in simParts at the end. */
addParts([
['Buffer vessel','S','tank','',{p:'L12:w=top_in>in,L50:w=mid_in>in,L90:w=bot_in>in,R12:w=top_out>out,R36:w=mid_out>out,R60:w=hot_out>out,R90:w=bot_in2>out',w:52,h:90,grp:'Storage'}],
['Cylinder with coil','S','tankc','',{p:'L20:w=coil_in>in,L80:w=coil_out>in,R20:w=out>out,R80:w=in>out',w:62,h:112,grp:'Storage'}],
['Heat-pump cylinder (integrated)','S','tankc','',{p:'L20:w=coil_in>in,L80:w=coil_out>in,R20:w=out>out,R80:w=in>out',w:62,h:112,grp:'Storage'}],
['Vented water tank','S','otank','',{p:'L50:w=in>in,R50:w=out>out,B100:w=drain>out',w:62,h:90,grp:'Storage'}],
['Chilled-water buffer tank','S','tank','CHW',{p:'L12:c=top_in>in,L50:c=mid_in>in,L90:c=bot_in>in,R12:c=top_out>out,R36:c=mid_out>out,R60:c=out>out,R90:c=bot_in2>out',w:52,h:90,grp:'Storage'}],
['Ice thermal store','S','ice','',{p:'L25:w=in>in,L75:w=out>in,R25:w=out2>out,R75:w=in2>out',w:62,h:90,grp:'Storage'}],
['Phase-change store','S','tank','PCM',{p:'L12:w=top_in>in,L50:w=mid_in>in,L90:w=bot_in>in,R12:w=top_out>out,R36:w=mid_out>out,R60:w=hot_out>out,R90:w=bot_in2>out',w:62,h:112,grp:'Storage'}],
['Rock-bed store','S','otank','',{p:'L50:w=in>in,R50:w=out>out',w:62,h:90,grp:'Storage'}],
['Seasonal pit store','S','otank','PTES',{p:'L25:w=chg>in,L75:w=dis>in',w:100,h:60,grp:'Storage'}]
]);

/* How the live demo runs these parts: role, kind and default ratings */
simParts({
  'Buffer vessel':{r:'store',d:{kwh:12,loss:1.4}},
  'Cylinder with coil':{r:'store',d:{kwh:10}},
  'Heat-pump cylinder (integrated)':{r:'store',d:{kwh:10}},
  'Vented water tank':{r:'store',d:{kwh:8}},
  'Phase-change store':{r:'store',d:{kwh:15,loss:0.8}},
  'Rock-bed store':{r:'store',d:{kwh:40,loss:4}},
  'Seasonal pit store':{r:'store',d:{kwh:5000,loss:60}},
  'Chilled-water buffer tank':{r:'cstore',d:{kwh:20}},
  'Ice thermal store':{r:'cstore',d:{kwh:80}}});
