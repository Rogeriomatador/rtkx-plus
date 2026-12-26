# Stage 19 — Universal Agent Bridge: diagnóstico de contrato

Base: ZIP experimental stage 18; versão 0.7.0-beta.3 mantida. Sem publicação, mudança remota, Codex, instalação no PC do usuário ou novas dependências. Decisão: reaproveitar o STDIO e o contrato do Gateway antes de criar um segundo protocolo ou registrar clientes. A implementação não é uma ponte remota nem uma conexão real com um assistente.

## Implementação

- `gateway/agent-bridge.cjs`: CLI local com verificação de recibo, catálogo completo, identidade declarada, menu e bloqueio inicial. Modo padrão in-process; modo `--live` usa o launcher revisado, o cliente STDIO existente e solicita somente menu/listagem após handshake. Não prepara, aprova ou executa ações. O relatório JSON não retorna os conteúdos do menu, caminhos ou credenciais. O teste de contrato não é uma atestação contra um host malicioso.
- `gateway/agent-bridge.test.cjs`: catálogo modificado, duplicado, parcial, identidade errada, menu alterado/desbloqueado/malformado, recibo antigo, falha explícita quando runtime ausente, CLI e prova de não inicialização de um upstream no modo local. Teste STDIO real condicionado a Node 24+ e SDK.
- `gateway/agent-bridge-bench.cjs`: 100 repetições medidas de cada uma das três operações (verificar política e contrato, só contrato com política já compilada, só menu) por configuração de 2 e 16 opções, após cinco aquecimentos por caso. Total 600 operações medidas, sem agente, rede ou SDK. Verifica equivalência das respostas. Não se trata de cache de contexto de um modelo. Resultados em `gateway-agent-bridge-bench.json`.

## Validação executada

Linux, Node 22.16.0, npm 10.9.2, parser TypeScript global apontado por `RTKX_CONTEXT_PARSER` nos dois checkouts.

| Suíte | Stage 18 | Stage 19 |
|---|---:|---:|
| Aprovados | 247 | 257 |
| Falhas | 58 | 58 |
| Ignorados | 10 | 11 |
| Total | 315 | 326 |

Os nomes das falhas foram comparados como multiconjuntos, sem diferenças. Novos testes: 10 aprovados, um ignorado (STDIO real). Python: 2 aprovados. Isso não demonstra ausência de regressões nos caminhos bloqueados. `npm ci --offline --ignore-scripts --no-audit --no-fund` falhou com ENOTCACHED em zod-to-json-schema 3.25.2; Node 24 não está instalado, tokenizer indisponível e DNS do registro não resolveu. Nenhum resultado de tokens reais ou conexão com assistente foi obtido. A CI existente executará o novo teste quando houver dependências e runtime compatível; não foi acionada nesta etapa.

## Resultados e limitações

Medianas locais em ms: com 2 opções, verificação completa 0,445, contrato compilado 0,034, menu 0,010; com 16 opções, 0,728, 0,055, 0,016. Catálogo lógico de 5 ferramentas: 2.135 B em ambos; pedido de menu 38 B, resposta 951 B e 3.419 B respectivamente. O diagnóstico não altera o catálogo nem o fluxo normal do agente; se for executado por um cliente, a listagem e menu têm custo. Não são tokens nem estimativas de faturamento. O teste offline não mede handshake, latência de rede, RAM sob carga ou compatibilidade de cliente externo.

Próxima prioridade: validação integral do ambiente e otimização de CPU/RAM/latência, com medição da sobrecarga de cada módulo e foco na redução de complexidade. Conexão real com ChatGPT/Claude/Codex continua pendente e não deve ser confundida com a verificação do contrato local.
