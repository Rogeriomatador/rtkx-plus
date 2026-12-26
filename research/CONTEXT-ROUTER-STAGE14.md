# RTKX Plus — Etapa 14: Adaptive Token Router (base inicial)

Base: ZIP da etapa 13, derivado de aa65d44. Cópia local, sem push, release, instalação global ou alteração de versão. Objetivo: aproveitar os leitores existentes, não criar outro sistema de recuperação nem presumir a intenção do agente.

## Implementação e decisões

- `context-router.cjs`: rota determinística, de acordo com requisitos explícitos. Uma lista de caminhos com intervalos chama `range-batch`; arquivo e nomes exatos chamam `symbol-context`; lista de entradas sem intervalos chama `dependency-plan` (mapa somente). Misturas, opções incompatíveis e consultas inválidas são rejeitadas. Não amplia escopo para contornar falhas, não executa código e não faz previsão semântica.
- O mesmo Range Batch é compartilhado entre as views antiga e nova. Não há novo cache de linhas. As rotas de símbolo e mapa preservam todos os metadados, avisos, planos e conteúdo exato dos leitores da etapa 13. O parser continua opcional e escolhido pelo operador.
- Reutilização opcional de página integral: `since: new` pede um recibo; o HMAC com chave aleatória de sessão liga a raiz, consulta, parâmetros e SHA-256 da página serializada. O roteador não armazena o texto nem uma tabela de recibos. Regenera a página a partir da fonte a cada pedido. Se o recibo coincidir e o marcador mais o custo marginal do pedido forem menores que a resposta direta, retorna marcador `unchanged`. Também verifica teto de bytes e orçamento. Se o custo não compensar, devolve página normal; se o envelope do recibo não couber, devolve o conteúdo sem recibo. Alterações ou troca de sessão invalidam o recibo. O cliente precisa manter o texto completo; `restoreContextPage` valida hash e correspondência do recibo. O hash detecta corrupção acidental, não prova autenticidade contra remetente malicioso. O servidor não pode provar que o agente ainda tem a página.
- Roteamento e reuso não modificam permissões. Herda limitações dos leitores e do workspace (incluindo que segredos embutidos não são detectados e leituras transitivas não são snapshot atômico). Nenhuma política aprendida foi promovida. Sem envio de contexto especulativo; nunca converte mapa/ambiguidade em código por conta própria.
- CLI explícita `context-auto ROOT ranges|symbols|deps ...`. MCP opt-in adicional `RTKX_CONTEXT_ROUTER=1` com `--experimental next-context --root ROOT`. Em modo normal não há mudanças no catálogo. O opt-in acrescenta uma enum à view experimental; nenhum novo tool. Métricas agregadas em `connect`/usage (rotas, páginas completas, reusos, misses). Nenhuma nova dependência npm.

## Benchmark reproduzível

`RTKX_CONTEXT_PARSER=/caminho/absoluto/typescript node scripts/context-router-bench.cjs` (bytes); acrescente `--tokens` para o contador real o200k_base. Se faltar tokenizer, o modo de tokens falha explicitamente. Seis cenários, três estratégias, seis fases = 108 avaliações. O cliente sintético usa o mesmo handler e decodificador real, valida a página integral contra leitor direto independente e contabiliza os pedidos e respostas serializados com nome de ferramenta e instruções fixas no início/ao perder contexto. As instruções são exemplos específicos de cada estratégia, não medições do catálogo real. A referência de intervalos já usa Range Batch com cache. A referência de símbolos/mapas não possui recibo próprio. As fases são frio, quente, quente novamente, editado, perdido (não envia recibo anterior), corrompido (recibo sobrevivente e corpo danificado; se houver marcador, decodificador rejeita e reenvia pedido). A validação independente do teste não é uma chamada do agente. Exclui catálogos comuns/adicionais, transporte, custo de modelo, raciocínio e saída final. O JSON registra todos os resultados, chamadas, retries, bytes lidos e tempo exploratório. São casos sintéticos, não uma avaliação com IA real.

### Soma de seis fases, incluindo recuperação e instruções

| Cenário | Direto | Roteado sem recibo de página | Roteado com recibo |
|---|---:|---:|---:|
| Símbolo pequeno | 4554 | 5370 | 5226 |
| Símbolo grande | 54960 | 55776 | 38845 |
| Símbolo ambíguo | 4386 | 5202 | 5114 |
| Mapa pequeno | 2718 | 3576 | 3997 |
| Mapa amplo | 9912 | 10770 | 8793 |
| Intervalos conhecidos (cache existente nas três estratégias) | 20960 | 22085 | 22085 |

**Unidade: bytes UTF-8, não tokens.** Símbolo grande: uma consulta quente custa 9112 B direto vs 283 B com recibo; porém a primeira custa 9256 B vs 9805 B. Mapa amplo: quente 1612 vs 267 B; primeira 1732 vs 2304 B. Após perder contexto, a leitura integral é necessária. A corrupção exige uma chamada extra nos cenários com marcador. As páginas foram reconstruídas integralmente em todas as avaliações. O roteador sem recibo não melhora o custo agregado em nenhum cenário, principalmente pelas instruções extras. A rota direta é melhor para intervalos conhecidos. A escolha de entregar recibo considera custo marginal de uma futura revalidação, não garante amortização ao longo de uma tarefa nem prevê que a página será consultada novamente. Não há evidência suficiente para promover o roteador como padrão ou afirmar economia global de tokens.

## Testes e bloqueios

- Node v22.16.0, npm 10.9.2, TypeScript 5.8.3 já disponível. Teste completo com `RTKX_CONTEXT_PARSER` definido: etapa 13 = 192 aprovados, 58 falhos, 5 ignorados; etapa 14 = 203 aprovados, 58 falhos, 7 ignorados. Lista de nomes dos 58 testes falhos idêntica. Não demonstra ausência de regressão em caminhos bloqueados.
- 11 novos testes locais aprovados (incluindo 128 transições determinísticas de edição, troca de consulta e perda de cache). Dois testes novos de integração real MCP ignorados por falta do SDK. Python Blender 2/2 aprovados.
- `npm ci --ignore-scripts --offline` retorna ENOTCACHED; Node exige >=24. `--tokens` falha MODULE_NOT_FOUND para js-tiktoken/ranks/o200k_base. CI preparada para execução de testes e benchmark de tokens em Windows e Ubuntu com Node 24; não executada remotamente. Não há validação real ChatGPT/MCP ou painel visual nesta etapa. Nenhum percentual de economia de tokens afirmado.

## Próxima direção

Priorizar reduzir instruções e custo de catálogo, segurança de dados (Context Firewall) e evidências de tarefa completa. A lógica de roteamento deve permanecer local, explícita e pequena; não criar um classificador caro por padrão. Só incorporar políticas aprendidas após validação independente com tokens e tarefas reais, medindo falhas e recuperação. Manter caminhos diretos e possibilidade de retorno à referência.
