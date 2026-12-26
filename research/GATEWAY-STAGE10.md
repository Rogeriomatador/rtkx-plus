# RTKX Plus — Etapa 10: coleta híbrida inteligente

Base: ZIP local da etapa 9, derivado de aa65d44. Decisão C do usuário. Sem Codex, publicação ou alteração de versão instalada. Módulo opcional do Gateway, sem novas dependências e sem modificar catálogo ou instruções do Core.

## D10-01 — Coletar menos, diagnosticar sob demanda

`gateway/diagnostics.cjs` implementa agregados locais por nome fixo de ferramenta: chamadas, envelopes de erro, estados conhecidos do Gateway, bytes de pedido/resposta, tokens o200k_base (modo opcional) e duração parcial. Registra cobertura das medidas, sem estimar contagens ausentes. Limite por pedido/resposta de 128 KiB para contabilização; a serialização temporária ainda pode exceder esse tamanho antes da verificação. Não é uma defesa de transporte. A observação de falhas não autoriza reexecução. A medição não altera o resultado nem a decisão de autorização, e erros do observador não propagam à operação.

Ativação local explícita com `RTKX_DIAGNOSTICS=bytes` ou `tokens`. Sem variável, coleta desligada; com variável, apenas métricas agregadas inicialmente. `tokens` exige tokenizer no startup. As métricas existem em RAM até finalizar o host; exportação JSON manual na página privada de aprovação. Não persistem automaticamente e não são enviadas ao agente. As definições MCP e instruções são idênticas com ou sem observador. Os transportes STDIO e HTTP usam o mesmo handler. SDK indisponível impediu testar transportes reais.

Diagnóstico temporário: até 5 minutos, ativado/parado por POST local com revisão de estado, validação de origem e URL privada existente. Compara igualdade exata de pedidos/respostas de menu, inspect e recover por HMAC-SHA256 com chave efêmera, sem armazenar textos, argumentos, nomes livres ou respostas. Máximo de 128 pares, com descarte dos mais antigos; chamadas em curso de uma janela não entram em outra. Chave e mapa descartados ao parar/expirar (sem promessa de limpeza forense de RAM). Agregados por ferramenta durante a janela; exportação exclui toda a janela. Não há análise semântica nem armazenamento de conversa. As métricas de estados contam observações, não efeitos externos distintos; duas respostas `done` podem corresponder à mesma execução. Repetição de resposta não é prova de desperdício: o agente pode ter perdido contexto, o projeto pode ter mudado ou a consulta pode ser intencional. Não cancela nenhuma chamada. A página de aprovação preexistente ainda mostra argumentos de operações pendentes para revisão, independentemente do coletor. URL de aprovação não deve ser publicada ou repassada a agentes. Não é proteção contra outro processo com acesso à conta do operador.

A coleta não inclui tokens internos de raciocínio, prompts, saída final do modelo, overhead do protocolo, upstream, retries fora do Gateway ou qualidade final. Esses dados são necessários para avaliar custo total. O JSON exportado tem `source: partial-local-gateway-metrics`, não é evidência de promoção do registro `learning`. Nenhuma hipótese é promovida automaticamente.

## H10-02 — Quanto custa observar?

Reproduza com `node gateway/diagnostics-bench.cjs` e, com dependências, `node gateway/diagnostics-bench.cjs --tokens`. Quatro cenários sintéticos, 3 modos, 7 rodadas de 300 chamadas por modo/cenário, 25.200 chamadas medidas (3.600 de aquecimento excluídas). Respostas e pedidos serializados com hashes idênticos entre modos em todos os cenários. Mesmos catálogos e instruções; 0 bytes extras de tráfego lógico nas chamadas testadas. O coletor não foi projetado para reduzir bytes diretamente: mede oportunidades. O benchmark usa sessão simulada, handler real `gatewayReply`, inclui hashing/contagem de bytes comum aos modos, não inclui SDK, rede, IA, UI, ferramentas upstream ou custos de faturamento. Medianas de tempo em milissegundos por 300 chamadas, uma máquina Linux/Node 22.16.0, sem garantia de desempenho externo.

| Cenário | Bytes em cada modo | Desligado ms | Métricas ms | Detalhado ms | CPU desligado / métricas / detalhado ms |
|---|---:|---:|---:|---:|---:|
| pequeno | 63120 | 1.289 | 1.685 | 4.153 | 1.292 / 1.709 / 7.578 |
| grande | 2468820 | 18.994 | 29.696 | 36.910 | 19.092 / 29.753 / 37.045 |
| respostas alteradas | 63365 | 0.734 | 1.473 | 2.788 | 0.845 / 1.714 / 2.791 |
| pedidos variados | 63365 | 1.029 | 1.198 | 2.870 | 1.032 / 1.200 / 2.873 |

No cenário pequeno/grande, 267 respostas idênticas observadas entre 270 chamadas elegíveis para comparação. No cenário alterado, 119 respostas idênticas (menu), e respostas de inspect mudam; no cenário variado, os menus repetem mas os pedidos de inspect diferem. Não são chamadas removíveis. A instrumentação detalhada custa mais que as métricas, especialmente em cargas maiores. Não medimos RAM incremental, armazenamento prolongado, concorrência de produção ou sobrecarga do tokenizer. Não interpretar as medianas submilissegundo como resultados estáveis ou extrapolar para uso real.

## Testes e limitações

- 11 novos testes aprovados: igualdade de resultados, cobertura de medidas, payloads privados, expiração, chave e histórico reiniciados, isolamento de janela em andamento, limite de pares, erro e tamanho excessivo, falha do observador, página privada, e autorização real em sessão simulada. 39 testes direcionados de Gateway anteriores também passaram antes do último teste novo.
- Suíte completa reexecutada na base: 147 aprovados, 58 falhas, 1 ignorado; nova: 158 aprovados, 58 falhas, 1 ignorado. Os nomes de todos os 58 testes com falha são iguais. Não é validação integral de caminhos bloqueados. Node 22.16.0, projeto requer Node 24+. SDK MCP e js-tiktoken indisponíveis. Benchmark `--tokens` tentou iniciar e falhou com `Cannot find module 'js-tiktoken/ranks/o200k_base'`. Dois testes Python passaram. Nenhum token real, integração ChatGPT ou renderização visual foram verificados. O painel de aprovação foi exercitado por HTTP local, sem navegador visual.

## Próximo experimento recomendado

Separar observações verificadas de meros indícios: instrumentação nos leitores locais e no cliente (quando houver acesso e autorização) deve fornecer evidências de revisão de fonte, retenção de contexto e custo de recuperação. Comparar custo total de estratégias pareadas, incluindo o custo de observar e de recuperar informações. Não exportar conteúdo, fingerprints ou informações de outros projetos. Antes de adicionar armazenamento persistente automático ou integração no painel 3D, medir memória/CPU e necessidade real.
