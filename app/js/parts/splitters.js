/* Splitters and combiners: one nozzle of a part takes one pipe or duct, so a line that serves several parts runs to a splitter first (one in, many out),
   and the lines back from them meet in a combiner (many in, one out). One pair for each medium: air (a box in the duct), water (a manifold on the wall; hot water,
   chilled water and glycol alike) and refrigerant (a branch header). For electricity the AC bus does the same. */
[['Air','a','A',4,{d3:[1950,500,500],few:[1500,500,500]}],['Water','w','W',6,{d3:[1100,150,150],few:[620,150,150]}],['Refrigerant','r','A',4,{d3:[780,150,150],few:[620,150,150]}]].forEach(([nm,f,cat,max,o])=>[3,max].forEach(n=>{
  const at=i=>Math.round(((i+.5)*24/(n*24))*100),D={w:36,h:n*24,grp:'Distribution',f,d:n===3?o.few:o.d3},k=[...Array(n).keys()];
  addParts([[`${nm} splitter (1 to ${n})`,cat,'split','',{...D,p:`L50:${f}=in>in,`+k.map(i=>`R${at(i)}:${f}=o${i+1}>out`).join(',')}],
    [`${nm} combiner (${n} to 1)`,cat,'comb','',{...D,p:k.map(i=>`L${at(i)}:${f}=i${i+1}>in`).join(',')+`,R50:${f}=out>out`}]]);
  /* In the simulation a splitter or a combiner is a piece of the pipe (hdr): the traces in live.js look straight through it. */
  simParts({[`${nm} splitter (1 to ${n})`]:{r:f==='a'?'apass':f==='r'?'rpass':'pass',hdr:f!=='a'},[`${nm} combiner (${n} to 1)`]:{r:f==='a'?'apass':f==='r'?'rpass':'pass',hdr:f!=='a'}});
}));
