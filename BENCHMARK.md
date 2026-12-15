# Medições da versão 0.2

Cliente e servidor MCP locais, Windows, Node 24 e js-tiktoken 1.0.21 com o200k_base. Em cada tarefa, o cliente pediu um resultado e recuperou o registro ou as linhas necessárias. Conferimos o conteúdo recuperado contra a fonte integral.

| Tarefa | Texto integral | Consulta e recuperação | Redução |
|---|---:|---:|---:|
| Blender 5.3, localizar por material e ler o objeto em cena sintética de 123 objetos | 7.639 | 234 | 96,9% |
| Luau local, achar função pelo nome e ler 40 linhas | 21.673 | 692 | 96,8% |
| Studio em Edit, localizar caminho conhecido entre 200 módulos retornados | 7.107 | 189 | 97,3% |
| Studio em Edit, achar a primeira declaração de função e recuperar 40 linhas | 6.491 | 1.309 | 79,8% |

Os textos integrais corresponderam a 42.910 tokens. As quatro consultas com recuperação somaram 2.424. Acrescentando uma cópia dos esquemas de ferramentas (533) e uma descoberta do Studio (132), chegamos a 3.089 tokens, redução de 92,8% nesta amostra.

O contador usa o texto de resposta mais o JSON de nome e argumentos de cada chamada compacta. A base inclui só o texto integral. A releitura integral para validar o teste fica fora do fluxo medido. Transporte JSON-RPC, mensagens do assistente, custo do modelo, tempo e processamento local ficam fora. Um cliente pode reapresentar os esquemas várias vezes. A resposta original do Studio já limitava a árvore a 200 módulos. O RTKX preserva o aviso e só consegue recuperar dados recebidos. Consultas diretas por intervalo, filtros nativos ou respostas curtas podem custar menos. A medição não compara o RTKX com outros produtos ou com uma estratégia ótima de leitura.

## Reproduzir em um checkout

Em rtkx-plus, instale com `npm ci --ignore-scripts`. Use uma cena de fábrica separada, sem abrir o projeto de trabalho. O arquivo de saída precisa ser novo.

~~~powershell
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python blender/fixture.py --python blender/scene_report.py -- --limit 200 --evaluated --output scene.local.json
node bench.cjs scene.local.json caminho/modulo.luau Modulo.funcao
~~~

Escolha uma função declarada como `function Modulo.funcao(` com pelo menos 40 linhas disponíveis. Para incluir Studio, abra somente uma experiência em Edit e defina as variáveis STUDIOPATH (executável oficial StudioMCP) e TREE_QUERY (caminho completo sem game. de um ModuleScript nos 200 primeiros resultados, profundidade 6). Use um módulo acima de 1 KiB com 40 linhas a partir da primeira função nomeada. Uma amostra curta de 403 caracteres passou inteira e outra não tinha 40 linhas restantes. Ambas ficaram fora desta tabela. Os arquivos e nomes privados usados na medição não fazem parte do repositório. Os resultados vão variar com os dados.
