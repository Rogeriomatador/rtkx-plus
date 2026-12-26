look({time:'morning',small:0}); land({size:[150,110],mat:'ground',h:(x,z)=>noise(x/24,z/24)*5-1})
house({at:[-6,-10],turn:18,style:'timber',chimney:1}); fence({pts:[[-40,12],[-14,14],[14,12],[40,14]]})
scatter({n:30,area:[140,60],at:[0,-22],gap:9,avoid:[[-6,-10,15]]},(x,z)=>tree({at:[x,z],h:rand(12,20),style:pick(['round','round','pine','willow'])}))
tree({at:[21,16],h:17}); tree({at:[-25,20],h:15,style:'willow'}); scatter({n:10,area:[90,30],at:[0,18],gap:6},(x,z)=>pick([bush,flowers,rock])({at:[x,z]}))
