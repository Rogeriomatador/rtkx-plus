# RTKX Plus — etapa 3: contexto por cobertura e evidência

Base local: etapa 2, derivada de `aa65d4403696b4d895269be317d69d37959aa52c`. Não é release. Nenhuma alteração no remoto, na instalação global ou no Codex. Preserva package version 0.7.0-beta.3. Os novos recursos de MCP exigem `--experimental next-context`; CLI é opt-in. O manifesto é explícito e precisa ser revisado; não existe inferência semântica de dependências nesta etapa.

## Implementações

### 1. Contexto multi-arquivo com fechamento de dependências

`context-bundle.cjs`: manifesto JSON versionado com nós `{id,file,start,end,requires}`. Busca em profundidade, visita cada dependência uma vez, inclui ciclos explícitos e rejeita dependências desconhecidas. Só os nós alcançáveis a partir de 1..8 alvos são lidos. Limites: 64 nós no manifesto, 32 selecionados, 2000 linhas por nó, 100 mil linhas por arquivo, 4 MiB por arquivo, 8 MiB de fontes selecionadas (e 8 MiB de textos de nós), manifesto e resposta até 64 KiB. Arquivos de texto UTF-8, linhas físicas exatas inclusive CRLF, BOM e última linha sem LF; caminhos relativos canônicos, isolamento e bloqueios existentes do workspace, aliases simbólicos rejeitados. Não executa arquivos. Não resolve automaticamente imports, dependências de compilação ou contexto semântico. Um manifesto incorreto pode omitir evidência necessária; revise o grafo e o projeto antes de editar. A leitura não é uma transação de filesystem; não altere arquivos durante a consulta, e não use como sandbox contra processos hostis concorrentes.

Cada nó tem hash SHA-256 de todo o arquivo; a revisão de consulta também vincula o manifesto, escopo, alvos e conteúdo selecionado. Paginação não divide nós. `complete:false` e `nextOffset` exigem continuar; a última página isolada não equivale a uma consulta completa. `prior` precisa ser a revisão anterior; qualquer mudança relevante (inclusive alteração do manifesto) exige reiniciar. `mergeBundlePages` valida continuidade, total, revisão e IDs únicos. Arquivo não selecionado e não manifesto não é lido. Mudança fora do intervalo de um arquivo selecionado invalida conservadoramente todos os seus nós.

### 2. Reuso incremental verificável

Sem `since`, nenhuma retenção de recibo. `since:"new"` solicita recibo para um pacote completo; apenas envie o recibo depois se reteve o pacote completo na memória ativa. A sessão guarda no máximo 16 conjuntos de metadados com hashes, nunca corpo de arquivos; cada consulta reabre e revalida as fontes. A resposta delta inclui `base`, novo `receipt`, `order`, `unchanged`, `reuseHash`, e `nodes` novos/modificados. `order` substitui a ordem anterior e explicita remoções. `restoreBundle(page, previous)` reconstrói todos os nós, rejeita cobertura incompleta e confirma o hash agregado dos nós antigos (preservar dados JSON recebidos; não reordenar propriedades ao armazenar). Um erro de cache exige pedir a página completa novamente. Mudança de sessão, escopo, alvos ou evicção devolve resposta integral. Páginas parciais nunca emitem recibos. O seletor compara delta + custo marginal do pedido com a resposta integral **sem** recibo, mas não conhece a probabilidade de reuso futuro. Custo inicial e instruções são avaliados separadamente no benchmark. Nenhuma ação externa é deduplicada ou cacheada.

### 3. Validação independente de estratégias

`strategy-validate FILE [BASELINE]`: entrada `{encoding:"o200k_base",discovery:[...],holdout:[...]}` com observações no formato `strategy-audit`. Rejeita IDs de tarefa repetidos entre conjuntos; usa apenas candidatos preselecionados na descoberta e testa holdout separado por categoria e cold/warm. Exige no mínimo 30 pares por comparação, pares completos, ausência de falhas de qualidade, ganho agregado, teste de sinais com Bonferroni para toda a família preselecionada, e p95 de custo extra não positivo. Maior custo extra é informado. Resultado `eligible-for-manual-trial` não ativa política nem prova ganho global. IDs distintos não garantem tarefas semanticamente independentes; a qualidade é declarada pelo avaliador externo, não comprovada pelo auditor. Nada persistido automaticamente. Este é um gate de aprendizagem, ainda não um algoritmo que aprende políticas autonomamente.

### 4. Diagnóstico de chamadas redundantes

`trace-audit FILE` aceita `{encoding:"o200k_base",events:[...]}`. Cada evento tem `task`, `scope`, `epoch` (IDs opacos), `operation` (file-ranges, skills-header, project-search, tool-catalog, context-bundle), `request`, `revision`, `result` (SHA-256 hexadecimal, preferencialmente identificadores opacos produzidos por cliente autorizado), `retained`, `verified:true`, `status` (`ok`/`error`), `requestTokens`, `responseTokens`. Em erro, revision e result são null e retained false. A entrada deve ser construída por um avaliador que comprovou fonte e retenção; nenhuma captura automática de conversas. Detecta repetição apenas da mesma operação/pedido/tarefa/escopo/epoch, com mesma revisão e resultado. Se não retido, não é candidato. Erro interrompe cadeia daquele pedido. Exibe só contadores e até 100 pares de posições, nunca hashes, IDs ou texto. `potentialUpperBoundTokens` é o máximo teórico de payload removível, antes de revalidação e recuperação; não representa economia medida. Nunca omite ou executa chamadas. Operações MCP externas não são admitidas.

### 5. Painel e integração

Novos nós no painel temporário agregam consultas, deltas, páginas parciais e nós reutilizados. `connect usage:true` expõe contadores allowlisted, sem caminhos, conteúdo ou recibos. A métrica genérica de fonte contabiliza manifesto e arquivos selecionados completos, uma vez por consulta bem-sucedida (revalidações contam de novo); não é baseline de faturamento ou qualidade. Perfil persistente reconhece o modo como categoria agregada; os contadores específicos de bundle são de sessão. API e sintaxe JS testadas; renderização 3D não validada. O plugin Codex anterior não foi alterado nem usado.

## Como usar diretamente, sem Codex

Na raiz autorizada, crie um arquivo `plan.json` que referencia intervalos realmente existentes:

```json
{"version":1,"nodes":[{"id":"contrato","file":"src/api.js","start":1,"end":20,"requires":[]},{"id":"implementacao","file":"src/service.js","start":10,"end":40,"requires":["contrato"]}]}
```

CLI (sem recibos de sessão):

```sh
node rtkx.cjs context-bundle . plan.json implementacao
node rtkx.cjs context-bundle . plan.json implementacao 2048
# se houver próxima página, substitua OFFSET e REVISION pelos valores retornados
node rtkx.cjs context-bundle . plan.json implementacao 2048 OFFSET REVISION
```

MCP já autorizado e explicitamente experimental:

```json
{"op":"capture","view":"context-bundle","file":"plan.json","query":"implementacao"}
```

`query` pode ser array de 1..8 IDs. Paginação: repetir arquivo/alvos/orçamento com `offset:nextOffset`, `prior:revision`. Para experimentar reuso, na primeira consulta completa adicione `since:"new"`, e na próxima `since:receipt` **somente se reteve todo o conteúdo**. Não envie `since` durante paginação. Integração real do SDK ainda precisa dos testes abaixo.

## Benchmark reproduzível

`node scripts/context-bundle-bench.cjs --local-bytes` executa 7 cenários × 2 fases × 4 estratégias = 56 observações, todas verificadas por igualdade de texto de cada intervalo; para bundles, também IDs e dependências. Referência direta usa `Context.ranges` e a referência com reuso replica `checkView` e `viewUnchanged` do MCP atual, não um sistema ingênuo que sempre envia arquivos inteiros. A referência conhece os caminhos/intervalos corretos (oracle). O manifesto já existe e não teve seu custo de criação/revisão incluído (89 ou 587 B de JSON, conforme fixture); isso favorece o bundle. Soma nome/argumentos serializados da chamada, texto de resposta e instruções novas de interpretação na fase fria. Exclui listagem real de ferramentas, transporte, prompt do usuário, geração do agente, faturamento e cache do provedor. Tempos registrados são amostras locais individuais, não p95. O modo padrão do script usa o contador o200k_base, mas falhou neste ambiente por dependência ausente; bytes não são tokens.

| Cenário frio + quente | Direto (B) | Direto com reuso (B) | Bundle (B) | Bundle com reuso (B) |
|---|---:|---:|---:|---:|
| Pequeno | 320 | 470 | 1145 | 1500 |
| 8 fontes sem mudança | 25424 | 14371 | 26499 | 14228 |
| 1 fonte muda | 25438 | 15809 | 26513 | 15843 |
| Todas mudam | 25536 | 25875 | 26611 | 26966 |
| Cache esquecido | 25424 | 25547 | 26499 | 26825 |
| Mudança fora da faixa | 25424 | 14370 | 26499 | 15829 |
| Páginas apertadas | 25424 | 14371 | 32849 | 33085 |

Para 8 fontes sem mudança, 16 chamadas diretas viram 2 consultas agrupadas, com payload semelhante frente ao reuso existente; a diferença de 143 B não é evidência robusta e pode desaparecer se o manifesto precisar ser criado/lido. Com 1 mudança, 16 → 2 chamadas, mas o custo é ligeiramente maior que o reuso direto. Em páginas apertadas, ambos fazem 16 chamadas e o bundle regride. Em mudanças fora da faixa, a invalidação de arquivo completo é deliberadamente conservadora. Manter opcional; usar leitura direta quando o caminho já for conhecido ou pequeno, bundle quando o grafo revisado e o agrupamento forem relevantes. Nenhum resultado de LLM, redução percentual de tokens ou faturamento foi verificado.

## Testes efetivamente executados

- Node 22.16.0; projeto exige >=24; SDK MCP, js-tiktoken e outros módulos não instalados. DNS do registro npm indisponível e tentativa de obter vocabulário diretamente falhou. Nenhum tokenizer substituto usado.
- 36/36 testes direcionados (21 anteriores + 15 novos), incluindo 48 grafos determinísticos com ciclos e validação de cobertura, deltas após mudanças, corrupção de cache, isolamento, limites, paginação, diagnóstico e gate de estratégias. 2/2 Python Blender. Sintaxe dos arquivos modificados e API de dashboard testadas.
- `npm test` da etapa 2 executado novamente: 71 pass / 54 fail. Etapa 3: 86 pass / 56 fail. As 54 falhas anteriores têm os mesmos nomes; as 2 novas são os novos testes de integração MCP compact e standard, ambos bloqueados pelo SDK ausente. Não é uma aprovação integral da suíte; não exclui regressões não exercitadas.
- `node scripts/context-bundle-bench.cjs` falhou por `js-tiktoken/ranks/o200k_base` ausente. `--local-bytes` passou. JSON de observações e logs resumidos anexos.

## Próximas oportunidades, sem depender do Codex

1. Validar Node 24 e lockfile, executar MCP e o contador real, medir custo do manifesto, tools/list real, instruções, mensagens do usuário/assistente e latência p50/p95 em várias execuções.
2. Adaptador local de CLI/MCP para manifestos produzidos por analisadores sintáticos por linguagem, com indicação explícita de imports dinâmicos e cobertura desconhecida; nunca presumir completude de regex. Usar ferramentas autorizadas somente.
3. Compressão por intervalos sobrepostos e grupos de arquivos; comparar contra `ranges` existente com janelas mescladas e incluir custo do decodificador.
4. Coletor local opt-in que emite IDs opacos e medições do avaliador, sem prompts/payloads. Gate independente antes de qualquer regra adaptativa. Avaliar taxas de erro e perdas de contexto.
5. Futuras notificações de recursos MCP podem ser sinais de invalidação, não prova de retenção. A documentação atual do SDK descreve mudança de subscrições por versão de protocolo (https://ts.sdk.modelcontextprotocol.io/v2/servers/resources); não migrar dependência/protocolo sem teste de compatibilidade. Não usar cache de provedor como equivalente ao reuso local (https://platform.openai.com/pricing/ separa modalidades de preço).

Reprodução completa: `npm ci --ignore-scripts`, `npm test`, `python -m unittest discover -s blender`, `npm run bench:bundle`, `node scripts/context-bundle-bench.cjs --local-bytes`. Sem instalação global nem Codex. Use uma cópia isolada.
