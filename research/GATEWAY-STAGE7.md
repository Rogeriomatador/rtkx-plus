# RTKX Plus — Etapa 7: aprovação híbrida

Base: ZIP local da etapa 6 (derivado de aa65d44), decisão explícita do usuário C. Sem Codex, sem publicação, sem alterar o Core ou a versão npm. Nenhuma dependência nova. A decisão de limitar planos a 8 etapas e exigir classificação local explícita é uma escolha de segurança desta implementação, não uma preferência expressa pelo usuário.

## Registro de hipóteses e decisões

- D7-01: leituras fixas confiáveis continuam pré-autorizadas; `ask` é aprovação individual e `plan` é aprovação agrupável. Política híbrida exige perfis locais. Testes de escopo, configuração e injeção passaram. A classificação é responsabilidade do operador, não uma inferência do agente.
- D7-02: vincular aprovação a argumentos exatos, ordem e definições/launch revisados. O plano não aceita referências a resultados anteriores nem expressões. Testes de mutação de argumentos e catálogo passaram.
- D7-03: parar no primeiro erro, resultado ambíguo, expiração entre passos, limite agregado ou parada local. Testes passaram. Não existe transação, rollback ou cancelamento da ferramenta já iniciada. IDs terminais não executam novamente na sessão enquanto retidos; novo ID/restart não é deduplicado. Sem retomada automática.
- H7-04: agrupamento pode economizar tráfego e cliques. Refutada como regra universal: dois passos na primeira conexão custam mais que o Gateway anterior. A política continua opcional.
- Q7-05: próximo experimento — diário persistente de efeitos com retenção e reconciliação explicitamente aprovada, sem retentar automaticamente. Não implementado.
- Q7-06: próxima integração — teste real STDIO/HTTP com SDK e revisão de autenticação do cliente. Não implementado nesta etapa.

## Implementação

`gateway_plan` aparece somente na política híbrida; o restante mantém as quatro ferramentas antigas. O plano compartilha a fila e o bloqueio de execução com chamadas individuais. O operador pode aprovar/recusar pelo painel loopback, alterar escopo antes da execução ou pedir parada na fronteira de uma etapa durante a execução. O painel lista os passos, argumentos e processo revisado; não é uma interface nativa do ChatGPT. O agente não tem ferramenta para conceder aprovação ou parar em nome do operador. O status final contém cada etapa; a resposta agregada tem limite, com indicação explícita se uma resposta executada foi omitida. A aprovação expira após cinco minutos; a operação já em curso pode terminar depois desse prazo. Limites: 2–8 passos, 8 KiB argumentos por passo, 32 KiB de plano vinculado, 64 KiB de resposta com margem de metadados. Nenhum MCP real externo foi iniciado.

## Benchmark reproduzível

`node gateway/plan-bench.cjs --local-bytes` (sem a flag usa o contador o200k_base se instalado). Dados em `gateway-plan-bench.json`. 12 cenários × 3 estratégias; cada sequência verifica os argumentos enviados na ordem e os resultados sintéticos iguais. Frio inclui definições, instruções, menu antes/depois de escopo e inspect; quente pressupõe esses dados já disponíveis, sem cache de resultados. A consulta pending opcional é cobrada. Formulário de aprovação medido separadamente em bytes. Exclui HTML, formulário de escolha do perfil, transporte upstream, raciocínio, resposta final e cobrança. Nenhuma porcentagem de economia de tokens é inferida.

| Passos | Contexto | Individual anterior (B) | Individual híbrido (B) | Plano (B) | Chamadas anterior/plano | Aprovações anterior/plano |
|---:|---|---:|---:|---:|---:|---:|
| 2 | frio | 4489 | 5320 | 5139 | 7/5 | 2/1 |
| 4 | frio | 5927 | 6758 | 5813 | 11/5 | 4/1 |
| 8 | frio | 8803 | 9634 | 7161 | 19/5 | 8/1 |
| 2 | quente | 1438 | 1438 | 1257 | 4/2 | 2/1 |
| 4 | quente | 2876 | 2876 | 1931 | 8/2 | 4/1 |
| 8 | quente | 5752 | 5752 | 3279 | 16/2 | 8/1 |

Tabela sem consulta pending; demais cenários no JSON. O número de chamadas upstream permanece N. Não há prova de menor CPU, RAM, latência, custo de fatura ou qualidade final de IA. A maior vantagem imediata é a redução de interrupções para aprovar passos já revisados.

## Validação local

Node v22.16.0 (projeto exige >=24); SDK MCP e js-tiktoken indisponíveis. `node --test gateway/plan.test.cjs gateway/session.test.cjs gateway/scope.test.cjs gateway/live.test.cjs`: 27 aprovados, 1 ignorado (STDIO real). 11 testes novos, incluindo campanha determinística de 200 planos e POSTs reais para a página local (aprovação e parada). `npm test`: etapa 6 reexecutada 112 pass / 58 fail / 1 skip; etapa 7: 123 pass / 58 fail / 1 skip, nomes das 58 falhas idênticos. Isso não valida as rotas bloqueadas. `python -m unittest discover -s blender`: 2 aprovados. Interface visual não renderizada, conexão com ChatGPT e desempenho de hardware não medidos. Sem alteração remota ou instalação no PC do usuário.
