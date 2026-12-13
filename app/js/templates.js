/* Starter systems.  Units: [id, type, gx, gy, name?, opts?]   Pipes: [a, b, fluid?]   (a/b = "unit" or "unit.port")
   Scope: one system — the air-source heat pump hot-water loop that the Live demo simulates. */
const TPL = [
{name:'Heat-pump hot-water loop',desc:'Air-to-water heat pump charging a cylinder that feeds two taps. The Live demo simulates whatever is drawn; add a second heat pump to the same cylinder and it joins in',
 u:[['hp','Air-to-water heat pump',0,0,null,{s:{cap:3.5}}],['pump','Circulator pump',1,0,'Charge pump'],['tank','Hot-water cylinder',2,0,null,{s:{kwh:16.4,loss:1.6,chg:0,dis:0}}],['t1','Hot-water tap',3,-0.5,'Kitchen tap',{s:{kind:'basin'}}],['t2','Hot-water tap',3,0.6,'Shower',{s:{kind:'shower'}}]],
 p:[['hp','pump'],['pump','tank'],['tank','t1'],['tank','t2']]},
{name:'Solar PV with battery and grid',desc:'A separate electricity system with a DC bus. PV, the battery, an inverter (DC to AC) and a rectifier (AC to DC) all land on the DC bus. The inverter feeds the house, the rectifier charges the battery from the house. The grid connection buys and takes power through the house up to its capacities, and the house decides when to sell. The Live demo shows the power on every wire. Wire a heat pump\'s or a pump\'s power inlet to a right-hand output of the house to make it a load',
 u:[['pv','Solar PV array',0,0.5,null,{s:{kwp:4}}],['dc','DC bus',1.45,0.5,'DC bus'],['bat','Battery',1.45,1.8,null,{s:{bkwh:5,bkwc:2.5,bkwd:3.5,bmin:10,bmax:100,bini:50,gauge:true}}],['inv','Inverter (DC to AC)',3,0.5,null,{s:{cpw:5,ceff:97}}],['rect','Rectifier (AC to DC)',3,1.8,null,{s:{cpw:3,ceff:97}}],
  ['home','Building load',4.5,0.5,'House',{s:{use:9,sell:'bat'}}],['grid','Grid connection',6,0.5,null,{s:{gimp:10,gexp:3}}]],
 p:[['pv.out','dc.b1','d'],['dc.b2','inv.in','d'],['inv.out','home.in1','p'],['bat.bus3','dc.b5','d'],['rect.out','dc.b6','d'],['home.in3','rect.in','p'],['home.out2','grid.bus','p']]},
{name:'Solar PV, AC-coupled battery',desc:'PV has its own inverter straight to the house. The battery has its own inverter (to discharge) and rectifier (to charge from PV power the house does not use). Easier to read, but PV power for the battery is converted DC to AC and back to DC',
 u:[['pv','Solar PV array',0,0,null,{s:{kwp:4}}],['inv1','Inverter (DC to AC)',1.3,0,'PV inverter',{s:{cpw:5,ceff:97}}],['home','Building load',3,0.9,'House',{s:{use:9,sell:'bat'}}],['grid','Grid connection',4.6,0.9,null,{s:{gimp:10,gexp:3}}],
  ['bat','Battery',0,2,null,{s:{bkwh:5,bkwc:2.5,bkwd:3.5,bmin:10,bmax:100,bini:50,gauge:true}}],['inv2','Inverter (DC to AC)',1.3,2.6,'Battery inverter',{s:{cpw:4,ceff:97}}],['rect','Rectifier (AC to DC)',1.3,1.4,null,{s:{cpw:3,ceff:97}}]],
 p:[['pv.out','inv1.in','d'],['inv1.out','home.in1','p'],['bat.bus2','inv2.in','d'],['inv2.out','home.in3','p'],['home.out1','rect.in','p'],['rect.out','bat.bus3','d'],['home.out2','grid.bus','p']]}
];
