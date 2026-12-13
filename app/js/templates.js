/* Starter systems.  Units: [id, type, gx, gy, name?, opts?]   Pipes: [a, b, fluid?]   (a/b = "unit" or "unit.port")
   Scope: one system — the air-source heat pump hot-water loop that the Live demo simulates. */
const TPL = [
{name:'Heat-pump hot-water loop',desc:'Air-to-water heat pump charging a cylinder that feeds two taps. The Live demo simulates whatever is drawn; add a second heat pump to the same cylinder and it joins in',
 u:[['hp','Air-to-water heat pump',0,0,null,{s:{cap:3.5}}],['pump','Circulator pump',1,0,'Charge pump'],['tank','Hot-water cylinder',2,0,null,{s:{kwh:16.4,loss:1.6,chg:0,dis:0}}],['t1','Hot-water tap',3,-0.5,'Kitchen tap',{s:{kind:'basin'}}],['t2','Hot-water tap',3,0.6,'Shower',{s:{kind:'shower'}}]],
 p:[['hp','pump'],['pump','tank'],['tank','t1'],['tank','t2']]},
{name:'Solar PV with battery and grid',desc:'A separate electricity system built around a house: solar PV and a battery feed the house, the grid connection buys and takes power through the house up to its capacities, and the house decides when to sell. The Live demo shows the power on every wire. Wire a heat pump\'s or a pump\'s power inlet to a right-hand output of the house to make it a load',
 u:[['pv','Solar PV array',0,-1,null,{s:{kwp:4}}],['bat','Battery',0,0,null,{s:{bkwh:5,bkw:2.5}}],['grid','Grid connection',0,1,null,{s:{gimp:10,gexp:3}}],['home','Building load',2,0,'House',{s:{use:9,sell:'bat'}}]],
 p:[['pv.out','home.in1','p'],['bat.bus2','home.bus','p'],['grid.bus2','home.in3','p']]}
];
