'use strict'
// Words people use for the same thing, in Portuguese and English, without accents. The first one stands for the group.
const GROUPS=[
  'vfx efeito efeitos effect effects fx','habilidade habilidades ability abilities skill skills poder poderes power golpe golpes',
  'particula particulas particle particles particleemitter','brilho glow bloom neon brilhar','malha malhas mesh meshes meshpart modelo',
  'cor cores color colors colour palette paleta','transparente transparencia transparency alpha transparent','celular mobile phone telefone smartphone',
  'desempenho performance fps lag lento otimizar otimizacao','imagem imagens image reference referencia foto picture','importar import importer importacao importando',
  'exportar export exportacao exportando','girar rotacao rotation spin rotate','rastro trail trails','servidor server remoteevent',
  'tempo sincronizar sync timing tween animar animacao animation','captura screenshot print render renderizar','tela telas ui hud interface','textura texturas texture uv',
].map(g=>g.split(' '))
const first=new Map(GROUPS.flatMap(g=>g.map(w=>[w,g[0]])))
const others=word=>GROUPS.find(g=>g.includes(word))?.filter(w=>w!==word)??[]
module.exports={first,others}
