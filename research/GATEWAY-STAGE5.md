# RTKX Plus — etapa 5: Gateway opcional e menu de capacidades

Base: etapa 4 derivada de aa65d4403696b4d895269be317d69d37959aa52c. Trabalho local, sem Codex, publicação, push ou instalação global. Versão npm preservada (0.7.0-beta.3). A nova versão interna do host é experimental 0.1.0. O catálogo do Core, AGENTS.md, dependências, CLI e MCP normais não foram alterados.

## Implementação

- `gateway/session.cjs`: política local explícita; reaproveita `loadRoutes`, `validateLaunch`, `withServer`, `callVerified` existentes. Até 16 opções, cada uma com até 8 ações; rotas existentes limitadas a 4 servidores. Menu apresenta título, descrição, quantidade e tipo de aprovação. Só oferece itens revisados. Nenhum processo externo é iniciado na descoberta, inspeção ou preparação.
- Quatro ferramentas públicas: `gateway_menu`, `gateway_inspect`, `gateway_prepare`, `gateway_run`. Menu de uma única leitura fixa preautorizada inclui `fixedRead`, dispensando inspeção adicional. Cliente apresenta opções e aguarda escolha; não há push automático nem widget nativo do ChatGPT. O servidor não recebe prova verificável de uma seleção na conversa; a política e aprovação local são os controles reais.
- `ask` exige aprovação local de argumentos exatos. `auto-read` só para implementação confiável, anotação revisada readOnlyHint e argumentos fixos definidos pelo operador. Não há autorização genérica por descrição ou por texto do modelo. A execução revalida definição atual e consome o pedido antes de chamar a ferramenta; concorrência limitada a um processo upstream, sem repetição automática. Até 32 pedidos retidos, 5 min de validade, 8 KiB de argumentos, 64 KiB de resultado. Estado em memória; nenhum corpo persistido. Estado de resultado incerto não libera repetição; tamanho excessivo não é truncado silenciosamente. Não há cache de respostas executadas.
- `gateway/approval.cjs`: interface HTML local em porta aleatória loopback, URL secreta impressa no stderr local, aprovação/recusa por POST de mesma origem, resumo e argumentos escapados, SHA-256 vinculado à ação, consumo único. Não é exposta via ferramenta MCP. Limitações: agente com acesso irrestrito ao computador/política/segredo local pode contornar a fronteira; não é sandbox. Não atesta binário ou semântica; validação completa dos argumentos cabe ao servidor downstream.
- `gateway/host.cjs`: host STDIO separado, SDK carregado sob demanda. `gateway/http-host.cjs`: candidato Streamable HTTP stateless JSON, somente loopback e POST, token bearer de 64 hex, verificações de Host/Origin, limites de corpo; sem OAuth ou múltiplos usuários. Transporte HTTP real com SDK e integração ChatGPT/túnel não testados; wrapper HTTP e aprovação local exercitados com requisições reais loopback. Não expor porta de aprovação. Nenhum túnel criado.
- `gateway/demo.cjs`: gerador de configuração de demonstração sem sobrescrita. `demo-server.cjs`: status fictício e simulação que não grava nada. Não instala, não conecta a MCPs reais automaticamente.

## Medição

`node gateway/bench.cjs --local-bytes`: 12 cenários sintéticos, quatro tamanhos de catálogo × 1, 5, 20 leituras fixas. Compara a listagem completa com quatro ferramentas do gateway, incluindo instrução do host, menu, nome e argumentos de todas as chamadas, respostas serializadas. Verifica igualdade do resultado de cada chamada. Cliente direto conhece o alvo, lista uma vez e chama diretamente. Gateway usa menu uma vez e atalho de leitura fixa, depois prepare/run. Sem cache de resposta: leituras são realmente simuladas de novo; catálogo e menu reutilizados na sessão. Não mede mensagens LLM, custos de autorização, configuração, transporte, rede, latência ou revalidação upstream; esta última repete listagem do servidor local a cada execução e pode ser cara. Não representa fatura ou economia em tokens. Contador real disponível como modo padrão do script, bloqueado por js-tiktoken ausente neste ambiente.

| Ferramentas diretas | Leituras | Direto (bytes) | Gateway (bytes) | Chamadas direto/gateway |
|---:|---:|---:|---:|---:|
| 2 | 1 | 503 | 2984 | 1/3 |
| 2 | 5 | 959 | 5612 | 5/11 |
| 2 | 20 | 2669 | 15467 | 20/41 |
| 15 | 1 | 4149 | 2984 | 1/3 |
| 15 | 5 | 4605 | 5612 | 5/11 |
| 15 | 20 | 6315 | 15467 | 20/41 |
| 100 | 1 | 28119 | 2984 | 1/3 |
| 100 | 5 | 28575 | 5612 | 5/11 |
| 100 | 20 | 30285 | 15467 | 20/41 |
| 450 | 1 | 127515 | 2984 | 1/3 |
| 450 | 5 | 127971 | 5612 | 5/11 |
| 450 | 20 | 129681 | 15467 | 20/41 |

Conclusão: o Gateway é candidato para muitos MCPs com catálogos grandes, mas pode elevar custo em tarefas simples ou frequentes com poucos MCPs. Não deve substituir automaticamente conexões diretas. O processo opcional não é iniciado pelo Core; ainda não há medição real de RAM, CPU ou latência de SDK. O benchmark mede bytes serializados do lado do agente, e não o tráfego entre gateway e servidores locais. O modo direto e gateway têm o mesmo resultado sintético, não se mediu qualidade do modelo. Dados em `research/gateway-bench.json`.

## Testes e limitações

- Node v22.16.0, requisito >=24. `npm ci --ignore-scripts --offline` falhou por pacote não disponível no cache (`ENOTCACHED`); SDK e tokenizer continuam ausentes. Não substituímos contagem real por estimativa.
- `node --test gateway/session.test.cjs gateway/live.test.cjs`: 9 aprovados, 1 ignorado explicitamente por SDK ausente. Testes incluem requisições HTTP reais ao painel e wrapper, aprovação vinculada, rejeição de origem/segredo, alteração do catálogo, recusa, expiração, concorrência, tamanho, chamada repetida, atalhos e não inicialização em descoberta. Upstream simulado. Teste STDIO real preparado para execução com SDK.
- `npm test`: base etapa 4 96 aprovados / 58 falhas; etapa 5 105 aprovados / 58 falhas / 1 ignorado. Comparação de nomes das falhas: idênticas. Não implica ausência de regressão nos caminhos bloqueados.
- `python -m unittest discover -s blender`: 2 aprovados. `npm pack --dry-run --json`: incluiu os novos arquivos do gateway; não houve publicação.
- Interface HTML servida/testada por HTTP, não renderizada visualmente. Sem instalação de plugin ChatGPT, sem acesso ao computador do usuário, sem criação de túnel. A documentação pública de OpenAI foi consultada para confirmar as opções de conexão, não a disponibilidade na conta.

## Próxima evolução (não implementada)

1. Validar STDIO/HTTP real com SDK e Node 24, depois conexão ChatGPT em conta elegível; medir tokens reais, latência de inicialização e revalidação. Testar autorização e recusas com cliente real.
2. UI nativa opcional via MCP Apps para seleção de capacidades, preservando alternativa de texto. Botões devem enviar intenção, nunca substituir autorização local.
3. Melhorar desempenho de sessões upstream sem perder isolamento, invalidar catálogo e separar regras de confiança de hints externos. Reaproveitamento de sessão somente se evidência de economia e segurança.
4. Planos de tarefas com múltiplos passos revisáveis, permissões granulares por projeto, prazo e ação, revogação local. Não dar shell ou acesso amplo por padrão.
5. Comparar modo direto, catálogo compacto e gateway, incluindo tokens de instrução/definição e falhas, com tarefas reais inéditas e qualidade verificada.

Referências e comandos em `gateway/README.md`.
