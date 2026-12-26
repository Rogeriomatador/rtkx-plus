# RTKX Plus — pesquisa e entrega experimental (16/12/2026)

Base: `aa65d4403696b4d895269be317d69d37959aa52c`, branch `rtkx/next-tool-budget`. A consulta GitHub compare, feita antes das edições, retornou `identical`, ahead=0, behind=0, files=[] (https://github.com/Rogeriomatador/rtkx-plus/compare/aa65d4403696b4d895269be317d69d37959aa52c...rtkx/next-tool-budget). Trabalhamos no ZIP fornecido, sem publicar, sem instalar globalmente e sem alterar a branch. O `package.json` permanece 0.7.0-beta.3: esta é uma prévia de trabalho não liberada. Não se deve instalar sobre a versão publicada por engano.

## Diagnóstico de arquitetura

| Área | O que já existe na base | Próximo passo |
|---|---|---|
| Compressão | `response-codec`, `vectors`, `records`, `context-governor` e `search-spans`; seleção de representações reversíveis | Amostrar famílias de esquemas heterogêneos e dicionários por grupo; comparar o custo total e validar reconstrução |
| MCP | `tool-catalog`, `mcp-gateway`, `mcp-batch`, `mcp-router` e servidor compacto | Medir definições iniciais por cliente; agrupar somente esquemas iguais; não duplicar ferramentas nativas nem repetir chamadas com efeitos colaterais |
| Skills | `skill-index`, cabeçalhos limitados, busca e paginação | Seletor experimental entregue nesta etapa; depois avaliar relevância em tarefas independentes e catálogos hierárquicos |
| Memória | `memory` (votos, spans, agregados); `search-cache`; `view-reuse` | Reutilizar recibos existentes com validação de conteúdo, escopo e opções; não criar memória semântica permanente de fontes por padrão |
| Contexto relevante | `auto`, `project-search`, `context`, `note-context` | Dependências e cobertura de fatos necessários, não só ranking de semelhança; avisar omissões |
| Aprendizado | Preferências por votos e posições verificadas; não há aprendizado automático de política validado | Registrar resultados explícitos e custos por estratégia sem conteúdo; política inicialmente em shadow mode |
| Desperdício | Meter por operação e bytes/tokens; cache e revalidação | Separar repetição evitável de revalidação necessária; contabilizar custo de falhas, retries, contexto de instruções e definições |
| Integrações | `setup.cjs` para Claude/Codex; registro explícito | Protótipo de plugin local skill-only entregue; testes de carregamento no Codex real antes de habilitar |
| Painel 3D/grafo | Painel de uso, modelos, notas, links e contexto com orçamento | Classificação de `skills` e `skills-auto` no histórico diário entregue; visualização de custo de recuperação e evidência de origem planejada |

## Referências externas consultadas

Consulta às páginas/README, não auditoria integral nem execução de código de terceiros. As ideias a seguir são propostas RTKX, não resultados comprovados pelos repositórios. Nenhuma dependência externa foi incorporada.

- https://github.com/openai/plugins — coleção de exemplos Codex, marketplace `.agents/plugins/marketplace.json`, manifestos e componentes opcionais. Aplicação: pacote RTKX skill-only separado e sem segundo servidor automático. A documentação atual https://developers.openai.com/plugins/build/plugins apresenta `plugin.json` portátil e marketplace local, usados como referência para o protótipo. O Codex real não foi executado.
- https://github.com/danieldaeschle/rusty-teams — README descreve cache/busca SQLite, MCP local, sincronização por delta, cliente tipado e eventos que motivam nova leitura. Aplicação: separar índice e origem; invalidar por revisão e revalidar o arquivo. Não usar a camada Teams, sessões, autenticação ou transporte desse projeto.
- https://github.com/heygen-com/hyperframes — README diferencia conjunto principal e skills opcionais, permite instalar uma pelo nome e vincular atualizações à versão da CLI. Aplicação: oferecer skill principal mínima e referências por tarefa, manter compatibilidade de versões e medir o custo do carregamento inicial.
- https://github.com/shanraisshan/claude-code-best-practice — recomenda decomposição, especificações e gestão do contexto. Aplicação: checkpoints de evidência por tarefa e medição de retrabalho. Os limiares de contexto relatados ali são recomendações contextuais, não limites universais nem metas comprovadas do RTKX.
- https://github.com/mattpocock/skills — documenta instalação por plugin/skill, prevenção de duplicação e pin por SHA em catálogo. Aplicação: detectar instalação duplicada sem apagar nada, permitir fontes versionadas e suportar explicitamente catálogos com subgrupos. Não copiar conteúdo nem habilitar skills externas automaticamente.

## Experimento de seleção — fatos medidos

Ambiente desta execução: Linux, Node v22.16.0 (abaixo do Node >=24 requerido), Python 3.13.5. `npm ci --ignore-scripts` não concluiu; o DNS de registry.npmjs.org falhou, não havia cache npm utilizável. SDK MCP, tokenizer e outras dependências ficaram ausentes. Por isso **não existe medição real o200k_base nova nem avaliação com um modelo**. O modo offline conta bytes UTF-8 dos pedidos serializados e respostas textuais, usando funções reais do checkout (`findSkills`, `workspace`, `Context.ranges`, `checkView`). Para simular a resposta curta `since`, o adaptador offline escolhe pelo comprimento em bytes, enquanto o servidor real escolhe por tokens. Não é uma estimativa de tokens. Não inclui transporte JSON-RPC, tool list, mensagens do usuário, raciocínio, resposta final, cobrança ou custo de obter previamente os limites das linhas. O caminho conhecido é um oráculo de referência, não uma rota de descoberta. Cada fluxo tem sessão independente e duas passagens; a quente retém a vista exata e pede `since` após a primeira. A busca de cabeçalhos é repetida e não usa um cache persistente.

15 skills sintéticas; 10 casos exploratórios (9 com alvo, um sem resultado), 5 casos de desafio separados (4 com alvo, um sem resultado). O oráculo escolhe o alvo declarado se estiver na página. Se não estiver na primeira página, o teste lê uma skill errada e continua, contabilizando o retrabalho. Todos os alvos definidos foram recuperados e os textos comparados integralmente, incluindo as quebras de linha dos fixtures. Os corpos sintéticos são marcadores distintos; isso não prova que uma IA concluiria uma tarefa de engenharia. A seleção pelo oráculo é uma simulação controlada do fluxo de chamadas, não uma decisão de um modelo.

### Primeira tentativa rejeitada: v1

Política: vazio=5; páginas posteriores=3 (exceto vazio); sem competidor=1; nome exato único=1; duas ou mais palavras todas no título e margem de score >=3=1; demais=3. Usou 28 chamadas a frio contra 22 da base, 4 leituras erradas contra 1. Custo de 12.422 bytes contra 10.997. A quente, 9.941 contra 9.077. Não adotar. Para reproduzir, em uma cópia descartável, restaure essa função em `skill-index.cjs` e o campo interno `titleMatches: terms.filter(w=>title.has(w)).length` em cada match e execute o benchmark sem `--challenge`. O JSON histórico está em `skill-adaptive-v1-bytes.json`.

### Candidata atual: v2, opt-in

Nome exato único ou no máximo um candidato => 1 na primeira página. Nos demais casos e na continuação => 5. A ordenação, formato da página, limites, avisos e comportamento padrão não mudaram. `limit` explícito sempre prevalece. Não se afirma que o nome exato determina a intenção. A variante permanece experimental porque o conjunto de desafio contém regressão.

| Estratégia | Casos | Chamadas frio | Pedido frio (B) | Resposta frio (B) | Total frio (B) | Total quente (B) | Alvo na primeira página |
|---|---:|---:|---:|---:|---:|---:|---:|
| Base, 5 | 10 | 22 | 2096 | 8901 | 10997 | 9077 | 8/9 |
| 1 | 10 | 49 | 4874 | 12664 | 17538 | 14683 | 3/9 |
| 3 | 10 | 28 | 2812 | 9859 | 12671 | 10391 | 6/9 |
| 10 | 10 | 21 | 2135 | 8757 | 10892 | 8972 | 8/9 |
| v2 adaptativa | 10 | 22 | 2156 | 8587 | 10743 | 8823 | 8/9 |
| Caminho conhecido | 9 | 9 | 1007 | 2596 | 3603 | 1862 | n/a |

Na base, o alvo estava na primeira posição em 3/9 e nas três primeiras em 6/9; a candidata não muda a ordem. A variante v2 economizou 254 bytes em cada fase no conjunto exploratório, mas no desafio gastou 273 bytes adicionais a frio (4.216 vs. 3.943, 11 vs. 9 chamadas) e 78 a quente (3.253 vs. 3.175). O caso adverso é uma consulta por nome aparentemente exato cujo objetivo era uma skill de nome parecido. No conjunto total de 15 casos, a frio, base=14.940 bytes e adaptativa=14.959; não há evidência de ganho geral nem base para promover a configuração. Os arquivos JSON contêm o custo de pedido, resposta, chamadas, posição, leituras erradas e marcadores por caso e fase. Não são medições de faturamento.

## Testes executados

- `node --test skill-adaptive.test.cjs codex-plugin.test.cjs`: 6/6 passaram (seleção, ordem/paginação, atualização, isolamento, CLI, reutilização exata, formato local do plugin).
- `npm test` na base: 50 passaram / 52 falharam, 102 resultados do runner. Na candidata: 56 passaram / 52 falharam, 108 resultados. O conjunto de nomes das falhas foi idêntico; houve módulos ausentes (`js-tiktoken`, SDK MCP, `web-tree-sitter`), inclusive arquivos de teste inteiros não carregados. Não equivale aos 149 testes históricos do ambiente completo; não certifica ausência de regressão em caminhos bloqueados.
- `python -m unittest discover -s blender`: 2/2 passaram.
- `npm pack --ignore-scripts --dry-run --json`: sucesso, a lista inclui plugin e scripts; não publicado.
- `node scripts/skill-adaptive-bench.cjs`: bloqueado pelo SDK ausente. `--local-bytes` executado nos dois conjuntos. `--local-tokens` requer o tokenizer e ainda não foi executado.

## Reproduzir em Node 24+ com dependências

```sh
npm ci --ignore-scripts
npm test
python -m unittest discover -s blender
node scripts/skill-adaptive-bench.cjs
node scripts/skill-adaptive-bench.cjs --challenge
node scripts/skill-adaptive-bench.cjs --local-tokens
node scripts/skill-adaptive-bench.cjs --local-bytes
node scripts/skill-mcp-bench.cjs
node scripts/pack-mcp-bench.cjs
node scripts/pack-bench.cjs
```

O benchmark normal usa processos MCP stdio independentes, contador o200k_base, estratégia adicional com `budgetTokens:160`, lista de ferramentas real e custo contrafactual da enumeração antiga (remove apenas o novo valor `skills-auto` da lista observada). A lista é reportada à parte; some-a conforme quantas sessões iniciam. A estratégia `--local-tokens` usa funções diretas sem SDK e deve ser comparada separadamente. Em nenhum modo o programa chama um LLM ou envia dados à comunidade. Para testar qualidade final, use tarefas reais com critérios congelados, respostas esperadas e um modelo autorizado; registre tokens de todos os turnos e ferramentas, separando cache de entrada cobrado com desconto de cache local.

## Próximos experimentos (não implementados)

### P0 — Custo total sob restrições de qualidade

Definir `C = tokens de instruções + definições + pedidos + respostas + saída do agente + retrabalho`, contabilizados na origem. Separar tokens medidos em o200k_base de usage real dos provedores. Comparar base, 1/3/5/10, orçamento, adaptativa e caminho conhecido em tarefas cegas e múltiplos projetos; medir êxito, fatos exigidos, precisão da edição, chamadas, p50/p95 de latência, RAM e custo. Excluir casos de calibração da avaliação; testar prompts longos, catálogos grandes e duplicados, Unicode e arquivos alterados. Decisão de release: nenhuma perda de fatos críticos, sem regressão de segurança, ganho líquido validado incluindo a definição nova; senão mantenha opt-in ou remova a variante.

### P1 — Reuso verificável e detecção de desperdício

Aproveitar `since`, `view-reuse` e `search-cache` antes de criar outro mecanismo. Uma identidade de reuso deve vincular projeto autorizado, origem canônica, hash do conteúdo, parâmetros normalizados, versão do parser, escopo de sessão e contexto realmente disponível ao agente. Não usar mtime/size como evidência suficiente; não reutilizar resultados de chamadas externas com efeitos colaterais ou estado desconhecido. Se o agente não retiver a vista, retornar conteúdo integral. Calcular benefício líquido descontando o pedido com recibo; se a representação curta não compensa, devolver a inteira. Testar edição no mesmo tamanho, mudança de links, root diferente, expulsão LRU, corrida e cache obsoleto. Evitar persistir código, consultas ou caminhos sensíveis; armazenar métricas agregadas, com opt-in e retenção limitada.

### P2 — Política local com aprendizado controlado

Começar em shadow mode: classes de consulta (nome exato, termos genéricos, catálogo grande, duplicidade, caminho conhecido) e contadores por estratégia, não texto bruto. Ações: direto, uma, três, cinco, dez, teto por página. Estimar custo esperado incluindo probabilidade observada de falhar a primeira página e custo da recuperação; uma política conservadora só explora quando autorizada e nunca sacrifica a leitura integral. Usar média/variância ou limite de confiança por classe, amostra mínima, fallback fixo para dados escassos e validação em tarefas independentes. Não autoajustar com base apenas em bytes ou em um retorno mais curto. Feedback explícito e validação por tarefa devem preceder mudança de estratégia. Nenhum treinamento de modelo externo necessário para a primeira implementação.

### P3 — Catálogos e contexto por cobertura

Em `tool-catalog`, estudar grupos de esquemas idênticos dentro de catálogo misto, com formato reversível e validação `deepStrictEqual` das definições completas; escolher somente quando a contagem real melhora, incluindo instruções de reconstrução. Para skills, catálogos hierárquicos versionados por manifesto explícito e raiz autorizada, com deduplicação por proveniência e conteúdo; não varrer home inteira. Para contexto, cobertura ponderada de símbolos/fatos obrigatórios e vizinhança de dependências com orçamento, selecionando intervalos exatos e sinalizando omissões; não confundir busca lexical com entendimento semântico. Testar operações complexas e mudanças de dependência.

### P4 — Integrações e grafo

Plugin local skill-only primeiro; depois validar carga no Codex, Claude, Cursor e outros clientes disponíveis, medir custo do cabeçalho e detectar duplicação MCP. Hooks, se introduzidos, só com configuração explícita, sem interceptar ou enviar tudo automaticamente. Grafo: nós de origem, revisão, vista, operação e custo; arestas `derivedFrom`, `validatedBy` e `reusedFrom` (identidades locais, sem payload). Visualizar tokens pedidos/respostas separados, marcadores de reuso, erros, custo acumulado por tarefa e diferença entre medição e estimativa. Não expor conteúdo privado em telemetria ou no painel. O visual não é uma prova de economia. Medir custo do próprio painel se o agente consumir seus dados.
