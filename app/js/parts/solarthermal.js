/* Solar thermal and hybrid collectors: parts in the library. They can be placed, wired and rated; the live demo does not simulate them yet. */
addParts([
['Flat-plate solar collector','G','col','FPC',{p:'L72:y=in>in,R72:y=out>out',w:100,h:62,grp:'Sources'}],
['Vacuum-tube solar collector','G','col','ETC',{p:'L72:y=in>in,R72:y=out>out',w:100,h:62,grp:'Sources'}],
['Trough concentrator','G','col','PTC',{p:'L72:y=in>in,R72:y=out>out',w:100,h:62,grp:'Sources'}],
['Unglazed absorber mat','G','col','UGC',{p:'L72:y=in>in,R72:y=out>out',w:100,h:62,grp:'Sources'}],
['Hybrid PV-thermal panel','G','pvt','',{p:'L72:y=in>in,R72:y=out>out',w:100,h:62,grp:'Sources'}],
['Solar air heater','A','col','',{p:'L72:a=in>in,R72:a=out>out',w:100,h:62,grp:'Sources'}]
]);
