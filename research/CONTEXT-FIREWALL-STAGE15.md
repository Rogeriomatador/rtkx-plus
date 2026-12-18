# RTKX Plus — Etapa 15: Context Firewall

Base: ZIP da etapa 14 (derivado de aa65d44). Desenvolvimento local separado, sem Codex, push, publicação, mudança de versão ou instalação global. Decisão: uma barreira de saída experimental, não um novo compressor nem um filtro semântico autônomo. Nenhuma dependência nova; desativado por padrão.

## Implementação

- `context-firewall.cjs`: assinatura heurística para famílias de credenciais (GitHub, chaves API com prefixo sk-, AWS access-key IDs, Slack, Bearer, JWT, PEM e atribuições/campos comuns). Inspeciona strings, chaves, JSON textual aninhado e metadados. Limites: 2 MiB cumulativos de strings (contando representações decodificadas também), 20 mil nós, profundidade 32 e quatro decodificações JSON. Conteúdo de imagem/áudio e blob tipados é opaco e bloqueado. Falha de inspeção bloqueia a resposta. Não registra conteúdo, impressões ou caminhos. Contadores agregados em sessão.
- Integração opt-in nas respostas `tools/call` do MCP Core e Gateway (STDIO e handler HTTP). A saída aprovada é o mesmo objeto. A bloqueada recebe erro fixo sem conteúdo bruto. Nada de alterar linhas, hashes, deltas, esquemas ou recibos. A IA recebe orientação de sessão curta; nenhum novo schema/ferramenta. A configuração é do operador, não do agente. O Gateway mantém as permissões e consumo de autorização originais. Se houve efeito antes do bloqueio, ele permanece; não repita automaticamente.
- A interface local de aprovação mostra contadores. A instrumentação de diagnóstico do Gateway observa a resposta entregue, não a bloqueada. No Core, o medidor descarta contagens pré-calculadas da resposta rejeitada e exclui seus custos de fonte dos indicadores gerais de economia da sessão e do ledger persistente. Indicadores de algoritmos internos continuam sendo diagnósticos, não custo entregue ou qualidade.
- Expressões de instruções suspeitas em português e inglês são somente indicadores, não decisões de autoridade nem bloqueios. A classificação sintática não prova que há ataque. A política de aprovação permanece a barreira de ações, não o conteúdo recebido.

## Limites de segurança

Este mecanismo não é DLP, sandbox, detector universal de segredos nem solução de prompt injection. Pode bloquear documentação legítima ou código de exemplo (falso positivo) e não reconhecer segredos personalizados, divididos em diferentes chamadas ou strings, codificados, ofuscados, em formatos comprimidos ou em texto que não seja JSON válido. Não inspeciona o arquivo integral antes de compressão/seleção, nem controla o que uma ferramenta recebe ou executa. Não protege recursos/prompts do MCP, CLI, painel, logs, rede ou conectores externos. O processamento normal e a retenção anterior dos leitores não são eliminados pelo guard; snapshots podem existir localmente. Não há purga de memória física nem revisão/recuperação de resultados sensíveis pelo agente. Rejeitar uma resposta não cancela seus efeitos. A proteção deve ser complementar a escopos mínimos, segregação de segredos e aprovação local. Nunca use o guard como autorização para conceder acesso amplo. Falsos positivos devem ser investigados localmente, sem reenviar o conteúdo bloqueado por outro caminho.

## Reprodução e medições

`node --test context-firewall.test.cjs context-firewall-mcp.test.cjs`; `npm run bench:firewall` (bytes); `npm run bench:firewall -- --tokens` (o200k_base, falha explicitamente sem tokenizer). O microbenchmark usa objetos de respostas sintéticos, mede serialização e guard em sete rodadas alternadas de 200 operações para cada um dos sete cenários e cada modo, total 19.600 operações. Não usa o MCP real, rede, modelo ou tarefas de usuário. O cenário grande é teste direto do guard, não afirma que cabe no limite de resposta do Gateway. Inclui um falso positivo deliberado e uma credencial não reconhecida; não são taxas de precisão. O custo da instrução adicional é contado separadamente e uma vez por sessão na comparação de consulta única. Não considerar bloqueios como economia de tokens.

| Cenário | Resposta sem guard (B) | Com guard (B) | Mediana sem/com guard (ms/200) |
|---|---:|---:|---:|
| small-clean | 64 | 64 | 0.061 / 0.981 |
| large-clean | 67254 | 67254 | 33.294 / 592.252 |
| nested-credential | 123 | 201 | 0.055 / 0.937 |
| instruction-example | 83 | 83 | 0.050 / 0.864 |
| opaque | 77 | 201 | 0.050 / 1.063 |
| false-positive-example | 112 | 201 | 0.053 / 0.466 |
| known-miss | 72 | 72 | 0.048 / 0.547 |

Todos os resultados aceitos permaneceram byte a byte iguais. Instrução adicional: 134 B por sessão. A proteção adiciona processamento; não demonstra economia. O exemplo de documentação com assinatura sintética foi bloqueado, e a credencial não reconhecida passou. A estratégia permanece opcional.

## Testes e bloqueios

Node 22.16.0, npm 10.9.2, TypeScript 5.8.3 disponível. Etapa 14: 203 aprovados, 58 falhos, 7 ignorados. Etapa 15: 213 aprovados, 58 falhos, 9 ignorados. Os nomes das 58 falhas são idênticos. 10 novos testes locais aprovados; 2 testes de integração MCP foram ignorados por SDK ausente. Python 2/2. `npm ci --ignore-scripts --offline` falhou ENOTCACHED; tokenizer ausente; `--tokens` falhou MODULE_NOT_FOUND. CI preparada para rodar o benchmark real de tokens em Windows/Ubuntu com Node 24; não executada remotamente. Sem avaliação real de IA, prompt injection ou painel visual. Próxima prioridade: integração e testes de segurança de ponta a ponta, antes de ampliar o escopo de memória entre agentes.
