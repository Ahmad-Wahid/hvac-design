/* Starter systems.  Units: [id, type, gx, gy, name?, opts?]   Pipes: [a, b, fluid?]   (a/b = "unit" or "unit.port")
   Scope: one system — the air-source heat pump hot-water loop that the Live demo simulates. */
const TPL = [
{name:'Heat-pump hot-water loop',desc:'Air-to-water heat pump charging a cylinder that feeds two taps. The Live demo simulates whatever is drawn; add a second heat pump to the same cylinder and it joins in',
 u:[['hp','Air-to-water heat pump',0,0,null,{s:{cap:3.5}}],['pump','Circulator pump',1,0,'Charge pump'],['tank','Hot-water cylinder',2,0,null,{s:{kwh:16.4,loss:1.6,chg:0,dis:0}}],['t1','Hot-water tap',3,-0.5,'Kitchen tap',{s:{kind:'basin'}}],['t2','Hot-water tap',3,0.6,'Shower',{s:{kind:'shower'}}]],
 p:[['hp','pump'],['pump','tank'],['tank','t1'],['tank','t2']]},
{name:'Boiler hot-water loop',desc:'A gas or oil boiler charging the same cylinder and taps as the heat-pump loop, to compare fuel use against the heat pump. The boiler is rated at 12 kW and loses efficiency as the return water gets hotter',
 u:[['gas','Gas grid connection',-1.6,-1.1,null,{s:{gasp:0.10,gasco2:0.20}}],['boiler','Gas / oil boiler',0,0,null,{s:{bcap:12,beff:98}}],['pump','Circulator pump',1,0,'Charge pump'],['tank','Hot-water cylinder',2,0,null,{s:{kwh:16.4,loss:1.6,chg:0,dis:0}}],['t1','Hot-water tap',3,-0.5,'Kitchen tap',{s:{kind:'basin'}}],['t2','Hot-water tap',3,0.6,'Shower',{s:{kind:'shower'}}]],
 p:[['boiler','pump'],['pump','tank'],['tank','t1'],['tank','t2'],['gas','boiler','g']]},
{name:'Heat pump with boiler back-up',desc:'A heat pump leads and a boiler tops up the same cylinder when the heat pump cannot keep up. Run it, then delete either source to compare the electricity and the fuel they use',
 u:[['hp','Air-to-water heat pump',0,-0.6,null,{s:{cap:3.5}}],['pump','Circulator pump',1,-0.6,'Heat pump pump'],['gas','Gas grid connection',-1.6,0.1,null,{s:{gasp:0.10,gasco2:0.20}}],['boiler','Gas / oil boiler',0,0.8,null,{s:{bcap:12,beff:98}}],['pump2','Circulator pump',1,0.8,'Boiler pump'],['tank','Hot-water cylinder',2,0,null,{s:{kwh:16.4,loss:1.6,chg:0,dis:0}}],['t1','Hot-water tap',3,-0.5,'Kitchen tap',{s:{kind:'basin'}}],['t2','Hot-water tap',3,0.6,'Shower',{s:{kind:'shower'}}]],
 p:[['hp','pump'],['pump','tank'],['boiler','pump2'],['pump2','tank'],['tank','t1'],['tank','t2'],['gas','boiler','g']]},
{name:'PV, battery with load',desc:'Solar PV, a battery, a house and the grid, joined on a DC bus. PV, the battery, an inverter (DC to AC) and a rectifier (AC to DC) all land on the DC bus. The inverter feeds the house, the rectifier charges the battery from the house. The grid connection buys and sells at the prices you set, up to its capacities, and the house decides when to sell. Wire a heat pump\'s or a pump\'s power inlet to a right-hand output of the house to make it a load',
 u:[['pv','Solar PV array',0,0.5,null,{s:{kwp:4}}],['dc','DC bus',1.45,0.5,'DC bus'],['bat','Battery',1.45,1.8,null,{s:{bkwh:5,bkwc:2.5,bkwd:3.5,bmin:10,bmax:100,bini:50,gauge:true}}],['inv','Inverter (DC to AC)',3,0.5,null,{s:{cpw:5,ceff:97}}],['rect','Rectifier (AC to DC)',3,1.8,null,{s:{cpw:3,ceff:97}}],
  ['home','Building load',4.5,0.5,'House',{s:{use:9,sell:'bat'}}],['grid','Grid connection',6,0.5,null,{s:{gimp:10,gexp:3}}]],
 p:[['pv.out','dc.b1','d'],['dc.b2','inv.in','d'],['inv.out','home.in1','p'],['bat.bus3','dc.b5','d'],['rect.out','dc.b6','d'],['home.in3','rect.in','p'],['home.out2','grid.bus','p']]}
];
/* starters from the part families: only those whose parts are all in the library */
TPL.push(...MORE_TPL.filter(t=>!t.hidden&&t.u.every(r=>EQ_BY_NAME[r[1]])));   // a starter marked hidden stays out of the menu; its parts stay in the library
