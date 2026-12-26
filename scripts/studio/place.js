// The small map of scripts/studio-test.cjs: one of each thing that has to survive the trip to Studio.
title('RTKX teste')
look('golden')
land({size:[110,90],mat:'ground',h:(x,z)=>noise(x/22,z/22)*1.2})
lake({at:[22,14],r:12,depth:4})
house({at:[-20,-10],turn:20,floors:1,style:'timber',roof:'gable',chimney:1})
tree({at:[2,-18],h:17});tree({at:[36,-18],h:20,style:'pine'});tree({at:[-38,20],h:12,style:'bare'})
crystal({at:[-6,14],h:7});cracks({at:[-6,14],r:9,mat:'crystal'})
lamp({at:[6,2]});grass({at:[-12,12]});flowers({at:[10,-6]})
