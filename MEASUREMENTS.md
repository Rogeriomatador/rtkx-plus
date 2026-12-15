# Quanto custou recuperar as mesmas informações?

No Windows com Node 24 e Blender 5.3, comparamos a versão publicada 0.2.0 e as duas interfaces da 0.3.0. Um cliente MCP local consultou o Studio aberto em Edit, um módulo Luau local e uma cena sintética de 123 objetos. O teste comparou as fontes originais entre execuções e exigiu trechos e registros idênticos. Não houve chamada de modelo. Usamos js-tiktoken 1.0.21 e o200k_base.

| Item | 0.2 | 0.3 normal | 0.3 compacta |
|---|---:|---:|---:|
| Definições de ferramentas, uma vez | 533 | 737 | 296 |
| Descoberta do Studio | 132 | 132 | 137 |
| Blender, objeto pelo material | 242 | 125 | 130 |
| Arquivo Luau, função conhecida e 40 linhas | 692 | 639 | 644 |
| Árvore do Studio, registro por caminho | 189 | 143 | 148 |
| Módulo no Studio, primeira função e 40 linhas | 1.309 | 1.266 | 1.271 |
| **Subtotal** | **3.097** | **3.042** | **2.626** |
| Releitura do relatório sem mudança | 137 | 40 | 45 |
| Três buscas no Luau em cache, 20 linhas cada, duas sobrepostas | 1.439 | 895 | 900 |
| **Total** | **4.673** | **3.977** | **3.571** |

A redução incremental foi de 23,6% no total com a interface compacta. Nas quatro consultas iniciais foi de 15,2%. A 0.2 já compactava. Os quatro textos integrais tinham 8.849, 21.673, 7.107 e 6.491 tokens (44.120 juntos). A diferença de 94,0% entre 44.120 e 2.626 mede a leitura seletiva frente aos textos integrais, sem as duas tarefas extras. Uma consulta nativa por intervalo já conhecido pode custar menos.

A 0.2 pediu prévia e recuperação. A 0.3 usou take. Na releitura, a 0.2 conferiu o ID sem recuperar novamente. No lote, a 0.2 consultou as três âncoras separadamente. A 0.3 devolveu os intervalos sobrepostos uma vez. Um agente que reconheça a sobreposição sozinho também pode otimizar a versão anterior. A descrição adicional da operação compacta custa alguns tokens por chamada. Sessões longas podem favorecer a interface normal.

Contamos os textos retornados, o JSON de nome e argumentos das chamadas medidas e a lista de ferramentas. Excluímos as conferências integrais exclusivas do teste, transporte, mensagens, raciocínio, cobrança e cache do provedor. O relatório inclui triângulos nesta versão. O Studio já restringia a árvore a 200 resultados. A cena de teste produziu 726 faces base, 816 avaliadas e 1.632 triângulos. O objeto de interesse passou de 6 para 96 faces. Essa amostra testa recuperação, não capacidade do modelo, velocidade ou generalização para outras tarefas.

## Reproduzir

No checkout da pasta rtkx-plus, com Node 24, npm e Blender no PATH, use PowerShell. Escolha um nome novo para o relatório. A instalação da referência abaixo é isolada.

~~~powershell
npm ci --ignore-scripts
npm test
py -m unittest discover -s blender
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python blender/fixture.py --python blender/scene_report.py -- --limit 200 --evaluated --output comparison.local.json
npm install --prefix "$env:TEMP/rtkx-reference" --ignore-scripts https://github.com/Rogeriomatador/rtkx/releases/download/v0.2.0-rtkx/rtkx-plus-local-0.2.0.tgz
$env:BASE_CLI = "$env:TEMP/rtkx-reference/node_modules/rtkx-plus-local/rtkx.cjs"
$env:ANCHORS_JSON = '["function Demo.update","local function step","function Demo.finish"]'
node compare.cjs comparison.local.json example.luau Demo.update
~~~

O exemplo público permite testar o fluxo local com dados diferentes da medição. Para incluir o Studio, antes de rodar compare.cjs defina STUDIOPATH com o executável StudioMCP e TREE_QUERY com o caminho completo sem game. de um ModuleScript nos 200 primeiros resultados, profundidade 6. Use apenas uma experiência em Edit e um módulo maior que 1 KiB com 40 linhas disponíveis desde a primeira função nomeada. Conserve os arquivos e a cena entre as execuções. Os projetos privados e os respectivos nomes não estão no pacote.

Os testes de memória, remoção de conteúdo, aviso de truncamento, Unicode, captura original e feedback ficam em next.test.cjs e context.test.cjs. O teste de 0.2 original foi preservado em [BENCHMARK.md](BENCHMARK.md).
