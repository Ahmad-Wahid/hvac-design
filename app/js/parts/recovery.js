/* Heat recovery and humidity control: parts in the library. They can be placed, wired and rated; the live demo does not simulate them yet. */
addParts([
['Rotary recovery wheel','A','wheelhx','RHW',{p:'L25:a=oa_in>in,L75:a=ra_out>in,R25:a=sa_out>out,R75:a=ra_in>out',w:60,h:60,grp:'Converters'}],
['Counter-flow plate recuperator','A','wheelhx','CF',{p:'L25:a=oa_in>in,L75:a=ra_out>in,R25:a=sa_out>out,R75:a=ra_in>out',w:60,h:60,grp:'Converters'}],
['Enthalpy recovery ventilator','A','wheelhx','ERV',{p:'L25:a=oa_in>in,L75:a=ra_out>in,R25:a=sa_out>out,R75:a=ra_in>out',w:60,h:60,grp:'Converters'}],
['Heat-pipe recovery unit','A','wheelhx','HP',{p:'L25:a=oa_in>in,L75:a=ra_out>in,R25:a=sa_out>out,R75:a=ra_in>out',w:60,h:60,grp:'Converters'}],
['Sensible recovery core','A','wheelhx','SHX',{p:'L25:a=oa_in>in,L75:a=ra_out>in,R25:a=sa_out>out,R75:a=ra_in>out',w:60,h:60,grp:'Converters'}],
['Single-core recovery HX','A','wheelhx','SHX',{p:'L25:a=oa_in>in,L75:a=ra_out>in,R25:a=sa_out>out,R75:a=ra_in>out',w:60,h:60,grp:'Converters'}],
['Coil-loop recovery pair','A','wheelhx','RAC',{p:'L25:a=oa_in>in,L75:a=ra_out>in,R25:a=sa_out>out,R75:a=ra_in>out',w:60,h:60,grp:'Converters'}],
['Indirect evaporative exchanger','A','wheelhx','IEC',{p:'L25:a=oa_in>in,L75:a=ra_out>in,R25:a=sa_out>out,R75:a=ra_in>out',w:60,h:60,grp:'Converters'}],
['Desiccant wheel','A','wheel','',{p:'L25:a=pa_in>in,L75:a=ra_in>in,R25:a=pa_out>out,R75:a=ra_out>out',w:34,h:64,grp:'Converters'}],
['Adiabatic humidifier','A','humid','',{p:'L50:a=in>in,R50:a=out>out,B100:w=water>out',w:52,h:48,grp:'Converters'}],
['Steam-injection humidifier','A','humid','STM',{p:'L50:a=in>in,R50:a=out>out,B100:w=water>out',w:52,h:48,grp:'Converters'}],
['Direct evaporative pad','A','humid','DEC',{p:'L50:a=in>in,R50:a=out>out,B100:w=water>out',w:52,h:48,grp:'Converters'}],
['Dehumidifier unit','A','humid','',{p:'L50:a=in>in,R50:a=out>out,B100:w=water>out',w:52,h:48,grp:'Converters'}],
['Liquid-desiccant absorber','A','humid','LDD',{p:'L50:a=in>in,R50:a=out>out,T25:w=sol_in>in,B75:w=sol_out>out',w:52,h:48,grp:'Converters'}],
['Desiccant solution regenerator','A','humid','REG',{p:'L50:a=in>in,R50:a=out>out,T25:w=sol_in>in,B75:w=sol_out>out',w:52,h:48,grp:'Converters'}]
]);
