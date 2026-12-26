# RTKX Plus — etapa 2 (experimental)

Base: ZIP experimental anterior derivado de `aa65d4403696b4d895269be317d69d37959aa52c` da branch `rtkx/next-tool-budget`. Sem alteração no GitHub, na versão publicada, na instalação global ou na configuração de MCP. A versão de package.json permanece 0.7.0-beta.3; esta entrega não é uma release. O patch incremental é para o ZIP anterior; o cumulativo é para o ZIP original.

## Implementações

1. **Catálogo heterogêneo (tools-auto-v2 / tools-v2).** Dicionário local à página de `inputSchema` serializados identicamente, com `schemaRows` no mesmo ordenamento. Cada linha `[index, rest]` referencia um esquema, `[null, tool]` preserva uma definição inteira. Nenhuma interpretação de `$ref`, dedução de equivalência, descarte de required/annotations ou execução. Reconstituição verificada com igualdade estrutural de todas as definições completas. Limites: 20 definições por página, 64 KiB por definição, 1 MiB na expansão do formato de grupos. O seletor usa o contador real em produção e compara formatos legados. V2 verifica todos os prefixos elegíveis (até 20), inclusive quando um prefixo anterior não coube. Aumenta CPU potencialmente; medir latência antes de promover. O novo formato não substitui tools-auto. `tools-unpack` decodifica páginas locais, não chama ferramentas.
2. **Reuso verificado (skills-verified).** Recibo HMAC de sessão (128 bits), vinculado à raiz, consulta, limite, offset, budget e página de metadados entregue. Reescaneia os cabeçalhos em toda chamada. Não guarda texto de skills ou recibos em disco. Cliente só envia `since` se reteve a página integral em contexto ativo; resposta `unchanged:true` exige recibo correspondente. Mudanças na página, escopo, sessão ou parâmetros dão página integral. Corpo é lido à parte: mudança exclusiva do corpo não invalida metadados. Não é selo de revisão de todas as páginas do catálogo. Paginação continua sujeita a alterações da fonte. A escolha do marcador compara custo de resposta + diferença de custo do pedido; não contabiliza custo inicial, instruções, faturamento ou o tamanho de página que caberia sem recibo num orçamento apertado. Com orçamento insuficiente, retorna erro e não remove o único item. Uma consulta nova custa mais; use quando há expectativa real de repetição e o cliente retém a página.
3. **Aprendizado local em shadow mode (strategy-audit).** Dados pareados com resultados declarados verificados, separados por categoria e cold/warm. Soma seis parcelas: instructions, definitions, input (outros tokens de entrada), requests, responses, output. Inclua todas as tentativas e recuperação em suas respectivas parcelas; não conte duas vezes. O esquema exige encoding o200k_base declarado e rejeita campos livres, duplicatas, contagens inválidas e observações não verificadas. IDs opacos e categorias enumeradas pelo avaliador, nunca prompts, caminhos ou payloads. Não verifica independentemente a veracidade da entrada. Registra regressões de qualidade, pares incompletos e custo inclusive em falhas. Apenas sinaliza candidato para validação independente: no mínimo 30 pares, nenhuma falha, todos pareados, ganho total e teste de sinais unilateral p<=0,05; múltiplas comparações são exploratórias, não prova estatística de ganho geral. Não altera política, não persiste nada, não treina modelo, não executa ferramentas.
4. **Painel/grafo.** Novos nós da sessão MCP temporária mostram páginas com grupos, verificações/reuso/misses de skills e ganho marginal de pedido+resposta nos acertos. `usage` expõe só métricas agregadas permitidas. Não expõe consultas, recibos ou payloads, nem pretende representar faturamento. Perfil persistente conserva o histórico dos novos modos, sem os contadores de sessão. A aparência não foi avaliada no navegador; API local e filtragem foram testadas.

Os dois modos MCP novos só existem na listagem ao iniciar com `--experimental next-context`. Sem a flag, o conjunto antigo de enumerações e comportamento permanece por construção do código; a verificação de tools/list real está pendente. O CLI v2 e auditor são escolhas explícitas. Nenhuma alteração automática de plugin, registro ou root. O plugin anterior continua skill-only.

## Pesquisa complementar

- https://developers.openai.com/plugins/build/plugins — estrutura portátil, manifestos, skills e configuração MCP opcional. Manter plugin inicial skill-only e evitar carregar instruções extras fora de tarefas relevantes; validar no Codex real antes de adicionar hooks/registro.
- https://developers.openai.com/plugins/build/skills — separar instruções de fluxo e acesso autorizado aos dados. Mantida a leitura do corpo somente após seleção.
- https://blog.modelcontextprotocol.io/posts/2026-03-16-tool-annotations/ — anotações são sinais, não autorização. A compressão conserva anotações e não converte uma ação externa em cacheável, nem realiza chamadas externas automaticamente.

## Medições executadas nesta etapa

`node scripts/next-context-bench.cjs --local-bytes` usa funções locais, não um servidor MCP, com formato sintético de pedido compact e ID de snapshot fixo. O contador é Buffer.byteLength em UTF-8, **não** tokens. Soma pedidos, respostas e instrução nova de interpretação (uma vez por tarefa no experimento). Exclui tools/list real, transporte, raciocínio, respostas finais de agentes e faturamento. A busca de skills mede apenas metadados, não o corpo. Quatro catálogos inéditos de 12 ferramentas com reconstrução integral e cinco cenários de metadados. Dados exatos em `research/next-context-bytes.json`.

| Catálogo (teto 16384 bytes) | V1 total B | V2 total B |
|---|---:|---:|
| Misto | 6602 | 3929 |
| Uniforme | 2087 | 2275 |
| Único | 6604 | 6792 |
| Repetição esparsa | 6603 | 6465 |

No teto de 1500 B, misto 7873 → 7684, seis chamadas em ambos. Em catálogos uniformes/únicos o custo de instrução extra torna v2 pior mesmo quando escolhe o formato legado. Em repetição esparsa com teto apertado, a regressão é 7874 → 8077. Isso impede recomendar v2 indiscriminadamente.

| Busca metadata | Ordinary frio+quente (B) | Verified frio+quente (B) |
|---|---:|---:|
| 1 resultado | 716 | 806 |
| 5 resultados iguais | 1868 | 1382 |
| Cabeçalho alterado | 1868 | 2212 |
| Página anterior esquecida | 1868 | 2169 |
| Zero correspondências | 434 | 667 |

No cenário 5 resultados, resposta/pedido quente 934 → 201 B, mas custo frio sobe 934 → 1181 B. Alteração de cabeçalho de mesmo tamanho retorna integralmente. O marcador não é benefício garantido para uma única repetição, especialmente respostas pequenas. Não promover automaticamente; o objetivo é custo total, não tamanho de um retorno.

## Testes e limitações

- Ambiente: Node 22.16.0, npm 10.9.2, registro npm não resolvido pelo DNS, dependências js-tiktoken, SDK MCP e web-tree-sitter ausentes. Node 24+ necessário para a validação final. O benchmark default de tokens falhou ao carregar js-tiktoken. Não substituir por estimativa.
- `node --test schema-groups.test.cjs skill-reuse.test.cjs strategy-audit.test.cjs next-dashboard.test.cjs skill-adaptive.test.cjs codex-plugin.test.cjs`: 21/21 passaram; 15 testes novos passaram, incluindo 80 catálogos determinísticos mistos em um teste, paginação, proteção de expansão, reuso/invalidação, custo e auditoria de qualidade. Os 6 anteriores também passam.
- Suite `npm test`: ZIP anterior 56 pass / 52 fail; etapa 2 71 pass / 54 fail. Os 52 nomes de falhas anteriores permanecem; as 2 novas falhas são os novos testes de integração MCP standard/compact, bloqueados pelo SDK ausente. Os números são resultados do runner no ambiente incompleto, não os 149 testes históricos em ambiente completo.
- Python Blender: 2/2. Syntax checks de MCP e UI passaram. Teste HTTP do painel local passou. Não houve renderização visual do painel nem instalação em Codex real.
- Não há medição de economia real de tokens nesta etapa, avaliação final por LLM, acesso ao PC do usuário, publicação, alteração remota ou validação final em Node 24.

## Reproduzir

```sh
npm ci --ignore-scripts
npm test
python -m unittest discover -s blender
node scripts/next-context-bench.cjs
node scripts/next-context-bench.cjs --local-bytes
node scripts/skill-adaptive-bench.cjs
node scripts/skill-adaptive-bench.cjs --challenge
node scripts/pack-mcp-bench.cjs
node scripts/pack-bench.cjs
```

O próximo gate é executar os dois novos testes MCP, medir tools/list padrão e experimental com o200k_base, testar cold/warm incluindo leitura do corpo, medir CPU/p95, construir corpus cego e executar tarefas com agente real autorizado. Adicionar estratégia de seleção por cobertura de dependências e nós de proveniência por revisão após validação. Ainda não há seleção semântica, treinamento automático, interceptação universal de agentes ou deduplicação de ações MCP externas.
