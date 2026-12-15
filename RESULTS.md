# O que economizou tokens

Rodada local de 15 de dezembro de 2026 em Windows, Node 24.19, Blender 5.3 e Studio aberto em Edit. Contador js-tiktoken 1.0.21 com o200k_base, sem tratar texto de entrada como tokens especiais. [Painel interativo](https://rogeriomatador.github.io/rtkx-plus/) · [Dados MCP](docs/data/benchmark.json) · [Dados de terminal](docs/data/native.json)

## Quatro perguntas, um cliente MCP

| Pergunta | Fonte integral | Pedido + texto retornado | Conferência independente |
|---|---:|---:|---|
| Quais materiais e quantas faces avaliadas há por grupo no Blender? | 8.849 | 145 | 123 objetos, cada posição, valor e contagem |
| Quais são as importações diretas de um script local? | 21.673 | 126 | 1.404 linhas, dois alvos e suas linhas |
| Quais classes vieram da busca de ModuleScript? | 7.107 | 162 | Os 200 registros da página limitada pelo Studio |
| O que o módulo do Studio importa? | 6.491 | 205 | 242 linhas, cinco alvos e suas linhas |
| Ferramentas, instruções, conexão, arquivos e descoberta | — | 598 | 332 + 55 + 41 + 33 + 137 |
| **Total** | **44.120** | **1.236** | **97,2% menos nessa comparação** |

A referência soma o texto integral bruto uma vez por fonte. No RTKX Plus contamos o JSON de nome e argumentos, o texto de resposta, a lista de ferramentas e as instruções uma vez. A diferença é de 42.884 tokens. Incluindo uma segunda consulta com recibo em cada fonte, o total foi 1.698. Se o assistente fizer as consultas seletivas e depois pedir os quatro textos completos, o custo passa para 45.475, ou 3,1% acima da leitura integral direta. A interface permite alternar esses três cenários.

A validação local leu os originais com recall raw e comparou cada resposta. Essas leituras de controle entram apenas no último cenário. O verificador de importações simples usa uma expressão independente para as formas de uma linha da amostra. A cena é sintética. A árvore já vem filtrada por classe, uma pergunta simples que também pode ser respondida sem baixar toda a árvore. As duas fontes Luau são reais e privadas. Caminhos e identificadores afetam a tokenização. O contador exclui transporte, outras ferramentas, cache, mensagens, raciocínio, tempo e fatura. A tarefa de recuperar campos permite omitir o restante. Não há medição de qualidade de respostas de um modelo nem garantia de redução global.

## Teste contra versões anteriores

Com o Studio em Edit, compare.cjs repetiu as mesmas seis tarefas contra as versões instaladas. A validação exigiu as mesmas fontes e o mesmo conteúdo original em cada linha solicitada. A sessão compacta custou **5,4% menos que a 0.3** e **27,7% menos que a 0.2**. A referência já fazia leitura seletiva. [Resultados por tarefa](docs/data/versions.json)

| Tarefa | 0.2 | 0.3 compacta | 0.4 normal | 0.4 compacta |
|---|---:|---:|---:|---:|
| Ferramentas, instruções e descoberta | 665 | 433 | 1.035 | 524 |
| Objeto no Blender | 240 | 130 | 125 | 130 |
| Trecho de Luau | 692 | 644 | 639 | 644 |
| Registro da árvore | 189 | 148 | 143 | 148 |
| Trecho de módulo no Studio | 1.309 | 1.271 | 1.266 | 1.271 |
| Releitura da cena | 136 | 45 | 40 | 45 |
| Lote de três buscas | 1.439 | 900 | 611 | 616 |
| **Total** | **4.670** | **3.571** | **3.859** | **3.378** |

Para reproduzir a rodada completa, inclua STUDIOPATH e TREE_QUERY conforme a seção abaixo. Este ensaio compara o custo de tarefas já conhecidas, sem chamada opcional de conexão ou listagem dos arquivos.

### Apenas arquivos

No teste local de quatro tarefas com leitura exata, a versão compacta 0.4 usou **1.787 tokens** contra 1.980 na 0.3 e 2.885 na 0.2. São 9,7% menos que na 0.3 e 38,1% menos que na 0.2. O script comparou cada linha reconstruída com a fonte. Inclui ferramentas e instruções nesta rodada.

| Tarefa | 0.2 | 0.3 compacta | 0.4 compacta |
|---|---:|---:|---:|
| Ferramentas e instruções | 378 | 261 | 352 |
| Objeto por material no Blender | 240 | 130 | 130 |
| Trecho de 40 linhas no Luau | 692 | 644 | 644 |
| Conferência da cena sem mudanças | 136 | 45 | 45 |
| Três buscas de 20 linhas com sobreposição | 1.439 | 900 | 616 |

O lote reutilizou 21 linhas já recebidas e devolveu as 20 novas. Só o lote custou 31,6% menos que na versão 0.3. A interface custa 91 tokens adicionais nesta configuração. Em consultas sem repetição a versão anterior pode custar menos. A [medição histórica](MEASUREMENTS.md) de seis tarefas incluiu Studio e serve como referência separada.

## Terminal

O teste de saída padrão usou RTK 1.3.0 e RTKX Plus 0.4.0 no mesmo arquivo de 21.673 tokens. O RTK retornou 346 tokens de prévia e 25 na busca literal. O RTKX Plus usou 98 na consulta do grafo e 16 com `imports`. Os quatro comandos preservaram os dois alvos. A saída curta de imports tem linha e alvo, sem a declaração completa. A busca literal pode incluir comentários e o grafo acrescenta origem, relação e metadados. As contagens não se somam ao custo MCP.

## Reproduzir

Em um checkout com Node 24 e Blender no PATH, escolha um nome novo para a saída.

~~~sh
npm ci --ignore-scripts
npm test
python -m unittest discover -s blender
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python blender/fixture.py --python blender/scene_report.py -- --limit 200 --evaluated --output scene.local.json
node proof.cjs scene.local.json example.luau
node rtkx.cjs measure scene.local.json group materials,evaluated.faces
node compare.cjs scene.local.json example.luau Demo.update
~~~

O exemplo público usa um script pequeno sem importações. Para o teste de terminal, instale RTK, ripgrep e use `node scripts/native.cjs ARQUIVO.luau` com importações simples. Para repetir a parte ao vivo de proof, defina TREE_QUERY com o caminho de um módulo sem o prefixo game. e mantenha um único Studio em Edit. No Windows o lançador é detectado. STUDIOPATH permite informar o executável oficial.

Para comparar versões, siga o [procedimento de instalação isolada](MEASUREMENTS.md). Defina PREV_CLI com o caminho de rtkx.cjs da [0.3.0](https://github.com/Rogeriomatador/rtkx/releases/tag/v0.3.0-rtkx) e BASE_CLI com o da 0.2.0. Use ANCHORS_JSON com três âncoras válidas, cada uma com 20 linhas disponíveis. Omitir STUDIOPATH em compare limita a rodada a arquivos. NO_REUSE=1 desativa a reutilização. Os números variam com o arquivo usado. Para regenerar os gráficos a partir dos dados publicados use `node scripts/charts.cjs`.
