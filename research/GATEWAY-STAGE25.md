# Stage 25 — auditoria do limite de autorização

Base: cópia experimental stage 24, versão 0.7.0-beta.3 mantida. Nenhuma publicação, alteração remota, dependência ou ferramenta MCP nova.

## Problema confirmado e correção

A sessão verificava a validade da aprovação antes de iniciar a ação, mas a abertura do servidor e a descoberta de definições MCP são assíncronas. Um pedido podia expirar durante a descoberta e ainda ser enviado. Uma parada de plano durante a descoberta também podia permitir o envio dessa etapa. A verificação de integridade da definição continua obrigatória; o `callVerified` passa a aceitar um callback síncrono de autorização final imediatamente antes de `client.callTool`. O Gateway também verifica o limite antes de abrir o processo e após conectar. A ação vencida tem estado `expired-before-dispatch`; o plano vencido retorna `expired-partial`; uma parada impede novos envios. Os diagnósticos agregados reconhecem o novo estado. Nenhuma aprovação é renovada automaticamente.

## Limites e decisões

O servidor local confiável pode executar código durante a inicialização, e nenhuma chamada já enviada é cancelada. A garantia é sobre a invocação do método da ferramenta pelo Gateway, não sobre efeitos do processo ou entrega do protocolo. O diário mantém a reserva anterior à abertura do processo: se a autorização vencer depois da reserva, ela permanece não resolvida até reconciliação local, ainda que a chamada de ferramenta não tenha sido enviada. Erros de transporte que ocultem a confirmação de recusa continuam desconhecidos. O relógio de sessão continua sujeito a alterações do relógio do sistema. O código não é uma sandbox. Nenhuma mudança de interface externa ou permissão é necessária; novo estado de resultado exige que consumidores não assumam uma enumeração fechada.

## Evidências

- Suíte Node com parser TypeScript global: stage 24 284 pass, 58 fail, 11 skip; stage 25 290 pass, 58 fail, 11 skip. Mesmos nomes de falha, nenhuma nova falha. Python 2/2.
- 50/50 testes direcionados (plano, sessão, diário e diagnósticos). Os seis testes novos foram copiados para a base stage 24 sem as correções: todos os seis falharam; com a correção, todos passaram. Incluem expiração na conexão, no catálogo, leitura fixa, plano parcialmente executado, parada durante descoberta, reserva de diário e métrica (dois momentos no primeiro teste). Descoberta e envio simulados; não prova conexão com SDK real.
- 36 cenários de benchmark em bytes, comparando Gateway direto, planos e recuperação com stage 24 (12 cenários cada). Os três relatórios JSON completos foram exatamente iguais entre as versões, inclusive totais e contagem de operações. Asserções de conteúdo dos benchmarks passaram. Sem medição de latência adicional, tokens ou consumo de IA real.

## Reprodução

```sh
node --test gateway/plan.test.cjs gateway/session.test.cjs gateway/task-journal.test.cjs gateway/diagnostics.test.cjs
node gateway/bench.cjs --local-bytes
node gateway/plan-bench.cjs --local-bytes
node gateway/task-bench.cjs --local-bytes
```

Para validação completa em máquina com rede e Node 24+, execute a partir da raiz desta cópia, não da instalação global:

```sh
npm ci --ignore-scripts
npm install --no-save --package-lock=false --ignore-scripts typescript@5.8.3
export RTKX_CONTEXT_PARSER="$(node -p 'require.resolve("typescript")')"
npm run validation:matrix -- --out evidence25 --consumer-install
```

No PowerShell, use `$env:RTKX_CONTEXT_PARSER = node -p 'require.resolve("typescript")'`. O diretório de saída deve ser novo. A CI existente também prevê Windows e Linux. A execução remota requer autorização para enviar a cópia experimental a uma branch; nenhuma foi enviada nesta etapa. DNS de npm indisponível aqui, Node 22 e módulos ausentes: SDK, diff, tokenizer e web-tree-sitter. Testes falhos não são considerados aprovados. Não publicar até validar dependências, suíte estrita, métricas de tokens, integração real e revisão humana.

A matriz local recusou a aprovação: 1 verificação passou (empacotamento npm real com verificação SHA-512), 22 bloqueadas. A validação da instalação de consumidor permaneceu bloqueada. Os resultados completos em bytes e o resumo da matriz estão no JSON externo da etapa.
