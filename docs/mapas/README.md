# RTKX Make — reconstrução a partir de uma imagem

## Demonstração pública: Fortaleza do Vale

Referência sintética original, criada para teste. Receita 3D alinhada manualmente com a câmera e as coordenadas em pixels. O RTKX mede, renderiza e projeta a referência localmente. Não é uma conversão automática de qualquer foto para uma geometria completa.

| Etapa | Arquivo |
|---|---|
| Referência 2D | [PNG](referencia.png) |
| Receita | [vale-fortificado.js](../../make/examples/vale-fortificado.js) |
| Geometria original em três vistas | [PNG](vale-fortificado.png) |
| Análise da câmera e contornos | [Grade](vale-fortificado.grid.png), [regiões](vale-fortificado.tiles.png), [dados](vale-fortificado.grid.json) |
| Projeção da referência | [PNG](vale-fortificado.baked.png) |
| Modelo projetado | [GLB](vale-fortificado.baked.glb) |
| Ateliê WebGL offline | [Abrir](https://rogeriomatador.github.io/rtkx-plus/mapas/vale-fortificado.atelier.html) |
| Registros verificáveis | [Grid](vale-fortificado.grid.record.json), [Bake](vale-fortificado.bake.record.json) |

![Referência](referencia.png)
![Geometria em três vistas](vale-fortificado.png)
![Projeção na câmera de referência](vale-fortificado.baked.png)

### Resultados da execução

- A grade analisa 96 células e 11 grupos. Nove células tiveram correspondência local distinta. Erro médio de célula 12,149322; distância média de contornos 7,182162 pixels na resolução analisada.
- A projeção móvel exportou 20.678 triângulos, 22 texturas e GLB de 816.612 bytes. Erro absoluto médio por canal RGB 2,735079 na câmera de referência.
- O ateliê foi aberto em Edge headless com WebGL 2 (24 malhas); o controle de comparação alterou a imagem renderizada.
- A exportação para Roblox e Blender foi gerada separadamente e não executada em um lugar real. O cenário é um estudo de fachada, não um mapa jogável final.

### Reproduzir

Na raiz do repositório, com Node.js 24 e as dependências:

```sh
npm ci --ignore-scripts
node rtkx.cjs make grid make/examples/vale-fortificado.js --out minha-previa
node rtkx.cjs make draw make/examples/vale-fortificado.js --view hero,side,top --out minha-previa
node rtkx.cjs make bake make/examples/vale-fortificado.js --phone --viewer --out minha-previa
node rtkx.cjs make build make/examples/vale-fortificado.js --phone --gltf --out minha-exportacao
```

A geração do PNG sintético original também está em [scripts/vale-reference-generator.py](../../scripts/vale-reference-generator.py) (Pillow opcional). O PNG já está incluído e não precisa ser regenerado.

Os registros JSON de grid e bake associam o hash da receita, dos pixels RGB da referência efetivamente decodificada e de cada saída. Contêm apenas métricas e metadados de artefatos, sem imagens ou caminhos absolutos. A projeção incorpora a imagem dentro do GLB e HTML. Verifique direitos de uso antes de compartilhar. A semelhança da vista projetada não prova fidelidade de profundidade nem das faces escondidas.

## Histórico recuperado

O trabalho anterior está registrado na [PR 17 — reconstrução por referência e Ateliê](https://github.com/Rogeriomatador/rtkx-plus/pull/17), incorporada ao código. As imagens originais dos estudos históricos não são redistribuídas aqui. Os números abaixo foram recuperados dos relatórios locais anteriores, não repetidos nesta execução.

| Estudo | Resultado registrado | Limite |
|---|---|---|
| [Highland](../../make/examples/highland.js) | Relatório da vista local 964×1280: MAE RGB 0 na câmera projetada, 259.878 triângulos; perfil leve 139.113 | Projeção da foto; laterais com contornos residuais, sem teste no Studio |
| [Jardim em perspectiva](../../make/examples/garden.js) | Erro composto da comparação anterior 21,382 → 15,898 (menor é melhor) | Métrica da imagem de 560 px de largura, sem avaliação geométrica oculta |
| [Vigília Azul](../../make/examples/azul.js) | Ateliê offline, GLB, ajuste de câmera, zoom e foco | Pequenos deslocamentos de câmera; não é personagem articulada |
| [Sol de Marfim](../../make/examples/marfim.js) | Exportação PBR em duas resoluções, apresentação e reimportação no Blender | Superfícies ocultas e dimensões estimadas |

Para reproduzir esses exemplos históricos, forneça uma referência própria com o nome indicado na receita ou use `--ref`. As receitas foram criadas para seus enquadramentos originais e exigem realinhamento com outra imagem.
