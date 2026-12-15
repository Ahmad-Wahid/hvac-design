/* Sensors, meters and controllers: parts in the library. They can be placed, wired and rated; the live demo does not simulate them yet. */
addParts([
['Digital controller','C','ctrl','DDC',{p:'L50:p=sig',w:56,h:40,grp:'Sensing and control'}],
['Temperature sensor','C','sensor','T',{p:'B100:w=probe>out',w:30,h:42,grp:'Sensing and control'}],
['Humidity probe','C','sensor','RH',{p:'B100:w=probe>out',w:30,h:42,grp:'Sensing and control'}],
['Pressure transmitter','C','sensor','P',{p:'B100:w=probe>out',w:30,h:42,grp:'Sensing and control'}],
['Probe point','C','sensor','M',{p:'B100:w=pt>out',w:30,h:42,grp:'Sensing and control'}],
['Solar irradiance sensor','C','sensor','☼',{p:'B100:w=probe>out',w:30,h:42,grp:'Sensing and control'}],
['Thermal energy meter','C','meter','Q',{p:'L50:w=in>in,R50:w=out>out',w:40,h:40,grp:'Sensing and control'}],
['Volumetric flow meter','C','meter','F',{p:'L50:w=in>in,R50:w=out>out',w:40,h:40,grp:'Sensing and control'}]
]);
