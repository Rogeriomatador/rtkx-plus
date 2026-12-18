# Etapa 17 — Virtual Context (experimental)

## Hipótese e decisão

Um catálogo temporário de fontes explícitas pode reduzir a repetição de caminhos
longos e hashes quando um cliente precisa de muitos intervalos diferentes, sem
transmitir os arquivos inteiros. Isso não amplia a janela de contexto de nenhum
modelo. O catálogo não identifica por si só quais linhas resolvem uma tarefa.
O Range Batch existente continua preferível para leituras simples ou repetição
com recibos válidos. Não ativar automaticamente nem criar outra memória de texto.

## Contrato

- `open` recebe 1..32 caminhos canônicos explícitos dentro da raiz autorizada.
  Lê até 8 MiB de fontes ao todo, até 4 MiB por arquivo, com no máximo 100.000
  linhas físicas por fonte. Entrega `[id,path,lineCount,sha256]`, sem corpos.
- Um catálogo ativo por sessão. Só metadados são retidos; não há daemon, banco,
  rede, execução de código ou expansão automática de fontes. O identificador
  aleatório não é uma credencial. `close` invalida o catálogo. Um `open` bem
  sucedido substitui o anterior. Um `open` recusado não modifica a sessão.
- `read` solicita 1..8 intervalos `[id,start,end]` inclusivos. O Range Batch
  mescla sobreposições e limita a seleção a 8192 linhas e 64 intervalos. Cada
  arquivo solicitado é relido e verificado pelo hash integral. Se houver
  alteração, mesmo fora do intervalo, a leitura inteira é recusada. Reabra e
  revise os intervalos antes de continuar. Arquivos não solicitados não são
  revalidados: não é um snapshot transacional do projeto.
- Cada resposta tem até 64 KiB de JSON; teto opcional de 64..32768 tokens usa o
  contador existente e falha se ele não estiver instalado. Sem corte silencioso.
  A CLI acrescenta um envelope JSON-lines fora desse teto. Pedidos CLI têm teto
  de 64 KiB. Envie cada pedido terminado por newline. Limite não inclui transporte.
- O firewall de assinaturas é aplicado ao catálogo e às páginas de saída.
  Não é um sistema DLP completo. Caminhos e hashes são metadados potencialmente
  sensíveis; compartilhe apenas com destinatários autorizados. As proteções de
  caminhos e as limitações de corrida do filesystem são herdadas dos leitores.
- `restore(catalog,page)` vincula a revisão SHA-256 ao catálogo inteiro e ao
  conteúdo da página, validando IDs e intervalos. É verificação de integridade,
  não assinatura, autenticidade de servidor nem prova de atualidade. Um emissor
  malicioso pode forjar ambos. Um cliente sem catálogo deve reabrir; não adivinhar
  IDs. O cliente recebe texto integral de cada intervalo, nunca uma referência
  a texto que ele não possui. Se o modelo não conhecer o catálogo, reconstruir
  os caminhos antes de entregar os trechos a ele.
- Interface local para clientes de máquina. Não foi adicionada ao catálogo MCP
  nem conectada ao ChatGPT. O Core e a versão publicada permanecem inalterados.

## Reproduzir

Node 24+, `npm ci --ignore-scripts`, depois:

```sh
node --test virtual-context.test.cjs
node scripts/virtual-context-bench.cjs
node scripts/virtual-context-bench.cjs --tokens
node virtual-context-cli.cjs /path/project
```

Na sessão JSON-lines, enviar `{"op":"open","paths":["src/api.js"]}`. Copiar
literalmente o identificador `catalog` da resposta e enviar
`{"op":"read","catalog":"ID_DA_RESPOSTA","selection":[[0,1,20]]}` (se a
fonte tiver pelo menos 20 linhas). `{"op":"close"}` encerra o catálogo, não o
processo. EOF encerra o processo. Erros da CLI são genéricos para evitar vazar
caminhos ou conteúdo; a API local apresenta mais detalhes para depuração.

## Experimentos

`virtual-context-bench.json`: 24 avaliações (8 cenários × 3 estratégias), 186
seleções verificadas, sem modelo real. Inclui instruções específicas, pedidos e
respostas JSON, custo do catálogo inicial, reabertura após perda/alteração, erro
simulado e repetição. Não inclui rede, CPU/RAM, faturamento, instruções gerais,
envelope da CLI ou descoberta dos intervalos. A referência sem recibos tem uma
instrução curta, distinta da instrução completa de deltas. As três estratégias
recebem os mesmos intervalos esperados, e a reconstrução é comparada ao leitor
original. Os testes adicionais verificam 100 seleções determinísticas.

| Cenário | Direto | Direto com recibos | Virtual | Unidade |
|---|---:|---:|---:|---|
| Uma leitura pequena | 654 | 1077 | 885 | bytes |
| Uma leitura grande | 5052 | 5475 | 5283 | bytes |
| Intervalos distintos | 10176 | 11919 | 8052 | bytes |
| Vários arquivos | 13564 | 14955 | 11221 | bytes |
| Intervalo repetido | 26330 | 8625 | 24834 | bytes |
| Catálogo perdido | 4042 | 5052 | 3468 | bytes |
| Fonte editada | 4042 | 5081 | 3618 | bytes |
| Catálogo amplo pouco usado | 2106 | 2793 | 3287 | bytes |

A virtualização acrescenta chamadas de abertura/reabertura; seu ganho observado
é de metadados repetidos, não de chamadas ou de capacidade de raciocínio. Os
resultados não comprovam economia de tokens. Não promover ao padrão.

## Validação e bloqueios

Node 22.16.0, TypeScript global configurado igualmente nas duas suítes. Base
etapa 16: 223 aprovados, 58 falhas, 9 ignorados. Etapa 17: 234 aprovados, 58 falhas,
9 ignorados; nomes das falhas idênticos. 11 testes novos aprovados e 2 testes Python
aprovados. Não foi possível resolver DNS de registry.npmjs.org; SDK MCP, Node 24
e js-tiktoken seguem indisponíveis. A CI foi preparada para a variante --tokens,
mas não executada remotamente. Sem publicação, instalação global ou conexão real
com assistentes. Próximo foco: validação de integração e medição real antes de
ampliar a superfície de recursos.
