// Three rings: a sapphire with vines, a twist of two metals, an emerald
title('Anéis')
look('studio')
mat('ouro','#d9a441 Metal'); mat('prata','#cfd6dd Metal'); mat('safira','#1f4fe0 Glass'); mat('verde','#12a86b Glass')
band({at:[-8.4,0],turn:24,r:3,gem:'safira',cut:'oval',style:'vine',size:1.5,side:2,mat:'ouro',trim:'prata'})
band({at:[0,0],turn:16,r:3,w:1.3,style:'twist',mat:'prata',trim:'ouro'})
band({at:[8.4,0],turn:-20,r:3,gem:'verde',cut:'square',style:'groove',size:1.3,mat:'prata',trim:'ouro'})
