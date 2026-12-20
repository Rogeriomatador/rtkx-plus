# Medições do RTKX Plus

## Experimento não publicado · skills-auto

A prévia baseada em aa65d44 inclui uma política opt-in. O ambiente atual não tinha Node 24+ nem dependências npm disponíveis. O diagnóstico direto executado em bytes UTF-8 mostrou 10.997 → 10.743 bytes no conjunto exploratório frio e 3.943 → 4.216 no conjunto de desafio frio; a frio, ambos os conjuntos somados dão 14.940 → 14.959. Não há resultado o200k_base novo nem avaliação com IA. A estratégia não foi promovida a padrão. Execute `npm run bench:skills` e `npm run bench:skills -- --challenge` com Node 24+ e dependências para medir os pedidos e respostas reais do MCP. Para diagnóstico offline, `node scripts/skill-adaptive-bench.cjs --local-bytes`. O relatório, resultados brutos, regressões e próximos passos estão em `research/RTKX-NEXT.md` no repositório.

## Skills sob demanda com quatro opções

Em Linux com Node 24.24.0, `node scripts/skill-mcp-bench.cjs --json` mediu pedidos e respostas de texto do MCP local em o200k_base. A busca considera as quatro skills. A comparação de leitura usa as duas especializadas nas tarefas abaixo, `rtkx-roblox` e `rtkx-bench`.

| Consulta | Ler as duas | Caminho conhecido | Buscar e ler a escolhida |
|---|---:|---:|---:|
| Blender | 830 | 459 | 562 |
| token audits | 830 | 371 | 486 |

Com limite de 100 tokens por resposta, a primeira sugestão custou 111 tokens incluindo o pedido. Recuperar as quatro páginas com os mesmos dados e na mesma ordem custou 448 tokens, contra 257 em uma única chamada sem limite. A primeira página economizou 146 tokens quando bastou, mas buscar todas acrescentou 191. A medição exclui catálogo de ferramentas, transporte e saída do modelo.

## Histórico · Skills sob demanda com duas opções

Na versão anterior, o teste usava um processo MCP local e as duas skills então disponíveis. Mede os argumentos com nome da ferramenta e o texto de resposta em o200k_base, incluindo a leitura das linhas da skill escolhida. Exemplo de uma execução em Windows, Node 24.

| Consulta | Ler ambas | Buscar e ler uma | Caminho conhecido |
| --- | ---: | ---: | ---: |
| Blender | 839 | 580 | 467 |
| token audits | 839 | 482 | 372 |

O catálogo MCP compacto aumentou de 321 para 323 tokens com a inclusão de skills. As consultas acima excluem a listagem inicial e o transporte. São dois casos de seleção correta, sem avaliação da resposta final de um modelo. Quando o caminho é conhecido, a busca adiciona custo. Os testes de definições abaixo refletem o commit ad8524e, anterior à inclusão de skills.

### Custo da paginação de skills

No mesmo script, a consulta sem palavras-chave encontrou as duas skills do checkout. Com limite de 100 tokens por resposta, o primeiro pedido e a resposta somaram 111 tokens e trouxeram uma sugestão. Ler ambas em duas chamadas custou 224 tokens. Sem o teto, uma única chamada custou 157 tokens e trouxe as duas. O script confere que a ordem e os dados recuperados são iguais.

**Como interpretar.** Se a primeira sugestão bastar, a consulta termina 46 tokens antes. Se precisar das duas, a paginação acrescenta 67 tokens. O limite controla o tamanho de cada resposta. O custo total depende de quantas páginas forem necessárias.

## Prévia · Definições MCP sob demanda

Rode `node scripts/pack-mcp-bench.cjs` no checkout após instalar as dependências. O teste exporta tools/list de um processo RTKX local e compara consultas no servidor compacto. Confere nomes, ordem e definições completas. Três execuções locais com Node 24 e orçamento de 2048 tokens por resposta produziram estes intervalos.

| Consulta | Referência | Adaptativo | Chamadas antes → depois |
| --- | ---: | ---: | ---: |
| capture | 272–276 | 237–241 | 1 → 1 |
| search | 294–298 | 259–263 | 1 → 1 |
| file | 728–748 | 416–420 | 3 → 1 |

A referência usa schema nos nomes exatos. Para file, busca nomes com tools e recupera cada schema por id. A versão adaptativa retorna capture e project_find juntas. O contador o200k_base soma nome e argumentos serializados e texto das respostas. Identificadores variam entre execuções. O teste exclui criação do catálogo, inicialização, transporte, raciocínio do modelo e faturamento. O identificador de captura substitui o hash completo na nova resposta. Esses resultados se aplicam às consultas testadas.

## 0.7.0-beta.3 · Leitura adaptativa

Execute npm ci --ignore-scripts e node rtkx.cjs token-bench --brief com Node 24+. Omita --brief para reproduzir os [23 registros](docs/data/adaptive07.json). O [teste](scripts/token-bench.cjs) usa dados sintéticos e confere os valores recuperados. Cada linha compara uma tarefa independente em o200k_base.

| Tarefa | Referência | Candidato | Tokens antes → depois |
|---|---|---|---:|
| Oito trechos novos | 8 chamadas | ranges | 300 → 166 |
| Oito trechos em memória | 8 leituras | ranges | 280 → 173 |
| Uma linha em memória | recall | ranges | 35 → 61 |
| Edição fora da seleção | releitura | since com vista | 309 → 70 |
| Edição dentro da seleção | releitura | since com vista | 307 → 318 |
| 100 linhas iguais | busca com orçamento | auto | 1.248 → 61 |
| 300 objetos JSONL | fonte | records | 5.400 → 77 |
| Um objeto curto | fonte | records | 6 → 30 |
| Árvore simulada | auto | records | 895 → 96 |
| Relatório Blender simulado | auto | records | 323 → 82 |
| Log com exceções | pacote v1 | adaptativo | 785 → 106 |

As cinco primeiras linhas contam os argumentos serializados com nome da ferramenta e as respostas textuais de um MCP local. O teste confere os totais reais e normaliza apenas IDs derivados de diretórios temporários. Nas revalidações a captura inicial é comum e fica de fora. As demais linhas comparam textos ou pacotes, sem transporte. Para uma linha prefira recall simples. Para dados curtos, auto pode manter o original.

Os textos em LF de AGENTS.md e da skill principal passaram de 1.337 e 1.111 tokens para 570 e 390. O prompt de conexão passou de 582 para 94 e a lista compacta com raiz de 333 para 321. A referência é a [beta.2](https://github.com/Rogeriomatador/rtkx-plus/tree/a330b30670b2c6a0bbf66bb5d8eda5ba60bda56f). Desde a inclusão do link do painel, a skill cresceu 22 tokens e o prompt diminuiu 4 em relação ao registro anterior. A URL dinâmica da resposta não faz parte dessas medições. O custo depende do que o cliente carrega. Os testes não medem qualidade de resposta do modelo ou faturamento.

### Contagem e pesquisa

Em Windows x64 com Node 24.19.0, a mediana de cinco rodadas após aquecimento caiu de 2,99 para 0,37 ms no código sintético e de 5,51 para 0,54 ms no JSON. São tempos de contagem isolados. Execute npm run bench:counter e confira as [amostras individuais](docs/data/counter07.json). A comparação adicional com Python tiktoken 0.14.0 encontrou zero divergências em 2.006 entradas e 162.495 tokens. Execute python scripts/check-tiktoken.py com tiktoken instalado. O primeiro uso pode baixar o vocabulário.

A [implementação do tiktoken](https://github.com/openai/tiktoken/blob/main/src/lib.rs) orientou a fila de prioridades. A [seleção de intervalos](https://www.anthropic.com/engineering/writing-tools-for-agents) e as [tabelas do TOON](https://github.com/toon-format/spec/blob/main/SPEC.md) inspiraram os experimentos. O formato local continua em JSON. As verificações de [nomes duplicados](https://www.rfc-editor.org/rfc/rfc8259#section-4) e [precisão numérica](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/parse) protegem a reconstrução.

## Busca na 0.7.0-beta.2

Para reproduzir, execute `npm ci --ignore-scripts` no checkout e depois `npm run bench:search`. O [script](scripts/search-bench.cjs) cria dados sintéticos em uma pasta temporária e confere os resultados localmente. Não envia dados. [Dados desta execução](docs/data/search07.json).

Medição local no Windows com Node 24.19.0, js-tiktoken 1.0.21 e o200k_base. Cada tempo é a mediana de sete rodadas após um aquecimento, com alternância da ordem dos métodos. Os tempos excluem inicialização do ambiente, carregamento do contador, preparação dos dados e verificações externas. Diferenças pequenas podem refletir ruído.

### Escolha da resposta

Esta parte mede somente `fitSearch` com resultados já em memória. A referência percorre os prefixos do maior ao menor e mede as duas representações de cada um, como na beta.1. A versão otimizada descarta conjuntos de prefixos quando uma parte comum a todos já excede o orçamento em ambos os formatos. Cada resposta final continua sendo tokenizada e reconstruída. O script exige igualdade de texto e metadados entre os métodos.

| Caso | Orçamento | Linhas entregues | Tokens da resposta | Exaustivo | Otimizado |
|---|---:|---:|---:|---:|---:|
| Prévias longas, orçamento curto | 220 | 1 de 100 | 157 | 1.812,14 ms | 5,07 ms |
| Dez arquivos, texto misto | 300 | 22 de 50 | 296 | 63,82 ms | 25,36 ms |
| Falta um token para caber tudo | 10.347 | 99 de 100 | 10.252 | 71,34 ms | 74,30 ms |
| Página completa | 32.768 | 100 de 100 | 10.348 | 36,05 ms | 35,99 ms |

O ganho apareceu quando era preciso testar muitos prefixos. Quando faltava um token, o método otimizado levou cerca de 3 ms a mais. Com a página inteira, os tempos ficaram próximos. A quantidade de tokens entregues foi idêntica nos dois métodos. Esses tempos não medem a latência de uma conversa ou a fatura de um modelo.

### Leitura do projeto

O cenário contém 96 arquivos de texto UTF-8 com 1.623.614 bytes ao todo. Somente os 24 arquivos Luau contêm os termos de busca. A medição inclui a leitura de disco após aquecimento e exclui a formatação por orçamento.

| Operação | Mediana | O que foi conferido |
|---|---:|---|
| Busca de um termo | 56,23 ms | 24 ocorrências |
| Mesma busca com cache preenchido | 55,89 ms | Resultado completo idêntico |
| Filtro `*.luau` | 14,33 ms | Mesmas 24 ocorrências após ler 24 arquivos |
| Duas buscas separadas | 109,94 ms | Duas listas de 24 linhas |
| Duas alternativas juntas | 55,32 ms | Mesmas 48 linhas em ordem de arquivo e linha |
| Primeira página de duas linhas | 5,61 ms | 9 arquivos lidos até localizar a terceira ocorrência |
| Primeira página com `stamp` | 56,13 ms | Mesmas duas linhas e 96 arquivos lidos para verificar o escopo |

O filtro ajudou porque as ocorrências estavam concentradas em uma extensão conhecida. O cache manteve a releitura e a validação por conteúdo, com pouco efeito nesta amostra. O selo aumenta o trabalho quando a busca poderia parar cedo. Os limites, a distribuição dos arquivos e o armazenamento local influenciam os resultados.

### Quando bastam os totais

Em 12 arquivos sintéticos com 25 linhas cada, a pergunta foi quantas linhas e quantos arquivos continham `onRound`. O script comparou o número de prévias e arquivos distintos com os totais calculados diretamente. Os dois métodos encontraram **300 linhas em 12 arquivos**.

| Método | Chamadas | Tokens de pedido | Tokens de resposta | Total |
|---|---:|---:|---:|---:|
| Páginas de 100 linhas com orçamento de 32.768 | 3 | 92 | 4.146 | 4.238 |
| `countOnly:true` | 1 | 23 | 33 | 56 |

A medição soma o JSON de cada pedido no formato MCP compacto e o texto das respostas em o200k_base. Exclui definições, descoberta, transporte e modelo. A segunda resposta traz apenas totais e metadados. Para ler as linhas, ainda é preciso pedir as prévias ou abrir a fonte.

## 0.5.0 e 0.6.0 em consultas MCP equivalentes

![Resultados nas duas versões](docs/compare06.svg)

| Tarefa | 0.5.0 | 0.6.0 |
|---|---:|---:|
| Relatório do Blender com cabeçalho e 123 objetos | 8.183 | 426 |
| Árvore de 200 ModuleScripts com aviso de truncamento | 7.401 | 1.382 |
| Recuperar uma função Luau pelo nome, 17 linhas | 936 | 695 |
| Ferramentas e instruções | 399 | 328 |
| Descoberta do Studio | 176 | 176 |
| **Total** | **17.095** | **3.007** |

Rodada em Windows com cliente stdio, ferramentas compactas e o200k_base. O Blender 5.3 gerou uma cena sintética com muitos objetos semelhantes. O Studio retornou uma página real em Edit. A versão 0.5 utilizou take de até 500 registros e recall header para a cena, além de graph e recall para a função. A 0.6 usou auto. O teste comparou os registros reconstruídos, o aviso da árvore, o cabeçalho e o trecho com a fonte. A redução foi de **82,4%**. O cálculo soma JSON de chamadas, textos devolvidos, instruções e catálogo de ferramentas. Exclui validações integrais, escolha prévia do símbolo, transporte, skill, raciocínio e faturamento. [Dados](docs/data/compare06.json)

Em outra rodada de seis buscas pontuais com compare.cjs, os custos das operações foram iguais. A 0.5 passou de 3.429 para 3.358 tokens na 0.6, redução de **2,1%** pelas definições menores. As versões usaram respectivamente 399 e 328 tokens de ferramentas e instruções, 176 de descoberta e 2.854 de consultas. Os dois ensaios são independentes. Nenhum mede a capacidade do modelo de interpretar tabelas.

No checkout, instale as dependências e gere a cena conforme a seção de reprodução abaixo. Aponte CLI5 para o arquivo rtkx.cjs da versão 0.5.0. Para incluir o Studio defina TREE_QUERY com o caminho de um módulo Luau sem game. e STUDIOPATH como auto no Windows. Com várias sessões Edit escolha STUDIO_ID. Para o ensaio de seis tarefas, defina também ANCHORS_JSON conforme as instruções abaixo.

~~~powershell
npm install --prefix "$env:TEMP/rtkx-base05" --ignore-scripts https://github.com/Rogeriomatador/rtkx-plus/releases/download/v0.5.0/rtkx-plus-local-0.5.0.tgz
$env:CLI5 = "$env:TEMP/rtkx-base05/node_modules/rtkx-plus-local/rtkx.cjs"
node scripts/compare06.cjs scene.local.json
node compare.cjs scene.local.json example.luau Demo.update
~~~

O script privado de 1.404 linhas e a experiência do Studio não são distribuídos. Os resultados variam de acordo com as fontes, os nomes e as instâncias abertas. Remova CLI5 para as comparações históricas abaixo.

## Histórico da 0.4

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

## Prévia experimental — etapa 2

Consulte `research/NEXT-CONTEXT-STAGE2.md` e `research/next-context-bytes.json`. O benchmark local mediu bytes de pedidos, respostas e instruções extras, não tokens. Catálogos mistos com teto amplo: 6602 → 3929 B; uniformes: 2087 → 2275 B. Metadados de cinco skills com página retida (frio + quente): 1868 → 1382 B; com alteração de cabeçalho: 1868 → 2212 B. Registra ganhos e regressões, mantém ambos os modos opt-in. Os benchmarks reais o200k_base e MCP permanecem bloqueados pelas dependências ausentes no ambiente desta etapa. Não são resultados de agentes reais.

## Prévia · Contexto por dependências (etapa 3)

`node scripts/context-bundle-bench.cjs` usa o200k_base; `--local-bytes` é diagnóstico separado. Em ambiente sem dependências, apenas bytes foram medidos: oito fontes estáveis, frio + quente, reuso direto 14.371 B / 16 chamadas contra bundle com reuso 14.228 B / 2 chamadas. Em páginas apertadas, bundle com reuso foi pior (33.085 B contra 14.371 B, ambas 16 chamadas). O corpus é sintético e assume manifesto preparado, sem medir agente/faturamento. Todos os 56 casos-fase-estratégia verificaram igualdade de texto. Veja `research/CONTEXT-BUNDLE-STAGE3.md` para escopo, demais resultados e limitações; não promover por padrão.

## Prévia · Etapa 4: leitura em lote e deltas de linhas

Experimento local reproduzível em `node scripts/range-batch-bench.cjs --local-bytes`: 10 cenários, 2 fases, 4 estratégias, 80 observações verificadas. O modo `node scripts/range-batch-bench.cjs` requer o contador real. Neste ambiente o vocabulário não estava disponível. A medição de bytes inclui pedidos, respostas, instruções novas e recuperação de cache corrompido; exclui transporte, definição de ferramentas, geração do agente e fatura. Não representa porcentagem de tokens. A referência direta agrupa intervalos por arquivo e usa o reuso já existente. Para seis fontes, 12 chamadas frias+quentes viram duas (três no caso de cache corrompido). Há regressões em arquivos pequenos, contexto perdido e alterações integrais. Ver `research/RANGE-BATCH-STAGE4.md` e `research/range-batch-bytes.json`.

## Prévia · Diagnóstico híbrido (etapa 10)

`npm run bench:diagnostics` comparou o handler real com sessões simuladas e observador desligado, métricas e janela detalhada. As 25.200 chamadas medidas preservaram pedidos e respostas idênticos entre modos. Não há economia direta de tráfego: medimos o custo local adicional de observar. Consulte [relatório](research/GATEWAY-STAGE10.md) e [dados brutos](research/gateway-diagnostics-bench.json). Sem medições reais de tokens neste ambiente.
