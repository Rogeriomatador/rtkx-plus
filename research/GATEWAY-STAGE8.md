# RTKX Plus — Etapa 8: memória híbrida de tarefas

Base: ZIP local etapa 7, derivado de aa65d44. Decisão explícita C: persistir checkpoints e revalidar evidências, sem recuperar permissões. Sem Codex, sem publicação, sem novas dependências npm, sem mudança do Core ou versão npm.

## Decisões e implementação

- D8-01: usar SQLite nativo, já utilizado em `memory.cjs`, mas em banco separado e opcional. Limites: 64 tarefas, 32 arquivos por checkpoint, 4096 efeitos por diário, 32 efeitos por página. Um checkpoint atual por tarefa, revisão otimista; não armazenar corpos ou conversas. Notas explícitas do operador, não resumo automático. Arquivos de evidência são revalidados por SHA-256 dentro da raiz autorizada; caminhos fora da raiz e possíveis segredos recusados conforme `workspace.cjs`. Não é classificação universal de segredos. Banco fora da raiz, sem criptografia em repouso; metadados e notas podem ser privados.
- D8-02: escrever `started` em transação antes de iniciar cada etapa não classificada como leitura fixa auto-read. Resultado válido de sucesso vira `done`; erro, resposta grande ou ambiguidade ficam `uncertain`; falha de persistência após chamada mantém `started` quando não conseguiu finalizar. `done` é relato de sucesso MCP, não prova externa. Todos os efeitos ambíguos no mesmo banco bloqueiam novas operações não auto-read. Reabertura não restaura aprovações nem dispara operações. Não persistimos argumentos ou respostas, só identificadores, ordem, estado e recibo HMAC. As etapas não iniciadas e leituras fixas não são armazenadas; não é reconstrução integral do plano.
- D8-03: reconciliação exclusivamente local, requer flag de declaração de hosts parados e inspeção humana. A flag não verifica processos. Não há garantia exatamente-uma-vez em novos IDs, outros bancos, programas externos, nem após reconciliação. Não há replay/rollback automático. A durabilidade de SQLite depende do ambiente de armazenamento.
- D8-04: `gateway_recover` somente se operador configurar explicitamente compartilhamento de uma tarefa por uma opção já revisada e selecionar seu escopo local. Sem isso, CLI apenas. O agente não pode escolher outra tarefa, alterar memória ou autorizar operações. A extensão não muda o catálogo padrão do RTKX e não altera a política híbrida anterior quando desabilitada. Os limites e reconciliação manual são decisões conservadoras deste trabalho, não exigências explicitadas pelo usuário.
- H8-05: recuperação por checkpoint pode reduzir custo com contexto retido. Hipótese condicional: em contexto perdido deve reler o texto; hash não substitui conteúdo. Comparação com cache direto por arquivo evita uma referência artificialmente fraca. Não há prova de economia universal; deixar opcional.

## Benchmark reproduzível

`node gateway/task-bench.cjs --local-bytes` (sem flag tenta contador real). Seis cenários, dois estados de cache, quatro referências por linha. O script cria arquivos e diário reais, fecha/reabre SQLite, modifica arquivos e verifica igualdade exata de cada fonte necessária. Mede bytes UTF-8 de pedidos/respostas lógicos sintéticos, incluindo criação do checkpoint em `hybridIncludingSetup`; referências full e targeted incluem handoff revisado. `directVerified` supõe digest e conteúdo anterior disponíveis quando cache retido, e verifica cada arquivo requerido. Não inclui custo comum de leituras iniciais, instruções de ferramentas, transporte, raciocínio, resposta final, revisão humana ou faturamento. Não há avaliação de tarefa por LLM. O conjunto de arquivos requeridos é fixado pelo teste; não prova seleção automática. Banco vazio com um checkpoint nos cenários: 28.672 bytes neste ambiente. Sem medição de RAM/CPU/latência, retenção máxima em disco ou teste de queda elétrica. JSON contém resultados completos.

| Cenário | Cache | Leitura direcionada | Cache direto verificado | Híbrido com checkpoint |
|---|---|---:|---:|---:|
| 1 pequeno | retido | 431 | 336 | 695 |
| 8 grandes | perdido | 48699 | 48699 | 49492 |
| 8 grandes | retido | 48699 | 1449 | 1066 |
| 2 de 8 grandes | retido | 12207 | 567 | 1066 |
| 1 editado, 4 requeridos | retido | 24400 | 6743 | 6945 |
| Todos 8 editados | retido | 48931 | 50115 | 49708 |
| 4 de 16 pequenos | retido | 1626 | 1612 | 2145 |

Não confundir bytes com tokens. Principal benefício: recuperação verificável de decisões e bloqueio de efeitos incertos, não compressão universal.

## Validação

Node 22.16.0, npm 10.9.2, Python 3.13.5; projeto exige Node >=24. SQLite nativo experimental disponível. 12 novos testes aprovados: reabertura, alteração/remoção de arquivos, revisão obsoleta, raízes e segredos, processo filho encerrado abruptamente após efeito sintético, concorrência entre conexões, paginação, ausência de payload, escopo, perda de autorização, falha antes/depois de operação, resposta ambígua e CLI. Testes direcionados do Gateway: 39 pass, 1 skip (SDK MCP real indisponível). Suite completa: base 123 pass/58 fail/1 skip, etapa 8 135 pass/58 fail/1 skip; nomes das 58 falhas idênticos. Python Blender 2/2. O teste de integração usa MCP simulado, não ChatGPT conectado. SDK MCP e js-tiktoken indisponíveis; não foi possível medir tokens ou validar transporte real. Sem alterações no GitHub ou instalação do usuário.

## Próximo experimento

Comparar política adaptativa para recuperação por arquivo versus pacote, com tarefas de programação realmente inéditas; integrar checkpoints estruturados a evidências de testes com procedência, não afirmar validade por hash de fonte isolada. Investigar confirmação de efeito por consultas específicas e idempotência upstream antes de qualquer retomada assistida; não usar retry genérico. Medir sobrecarga de SQLite em Windows/Node 24 e custo de ferramentas com contador real. Validar conexão MCP real antes de disponibilizar a integração como estável.
