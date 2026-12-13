/* Starter systems.  Units: [id, type, gx, gy, name?, opts?]   Pipes: [a, b, fluid?]   (a/b = "unit" or "unit.port")
   Scope: one system — the air-source heat pump hot-water loop that the Live demo simulates.
   The other twelve starters live in git history: tag `full-v1`. */
const TPL = [
{name:'Heat-pump hot-water loop',desc:'Air-to-water heat pump charging a cylinder that feeds two taps. The Live demo simulates whatever is drawn; add a second heat pump to the same cylinder and it joins in',
 u:[['hp','Air-to-water heat pump',0,0,null,{s:{cap:3.5}}],['pump','Circulator pump',1,0,'Charge pump'],['tank','Hot-water cylinder',2,0,null,{s:{kwh:16.4,loss:1.6,chg:0,dis:0}}],['t1','Hot-water tap',3,-0.5,'Kitchen tap',{s:{kind:'basin'}}],['t2','Hot-water tap',3,0.6,'Shower',{s:{kind:'shower'}}]],
 p:[['hp','pump'],['pump','tank'],['tank','t1'],['tank','t2']]}
];
