look({time:'night',small:0}); land({size:[90,90],mat:'ground',h:(x,z)=>noise(x/14,z/14)*1.6})
floor({at:[0,0],r:9,mat:'stone'}); for(const [x,z] of [[-13,-9],[13,-10],[-17,3],[17,2]])pillar({at:[x,z],h:11,broken:x>0?1:0})
scatter({n:14,area:[84,60],at:[0,-14],gap:7,avoid:[[0,0,15]]},(x,z)=>tree({at:[x,z],h:rand(12,19),style:pick(['pine','round'])}))
