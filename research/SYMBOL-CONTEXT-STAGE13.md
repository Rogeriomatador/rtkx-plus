# RTKX Plus — Etapa 13: seleção experimental de contexto por símbolos

Base: ZIP da etapa 12 (derivado de aa65d44), em cópia local. Sem push, release, mudança da versão instalada, novas dependências npm ou ampliação das permissões. Decisões técnicas delegadas pelo operador. Não é um semantic slicer completo: referências lexicais não resolvem escopo, efeitos colaterais, despacho dinâmico, contratos externos ou requisitos da tarefa.

## Implementação

- `symbol-context.cjs`: AST TypeScript opcional e confiável (mesmo mecanismo da etapa 12). Somente arquivos JS/TS autorizados, no máximo 256 KiB, 512 instruções de nível superior e 150 mil nós visitados pela lógica de seleção. Não executa projeto. Seleção por 1–8 nomes exatos de nível superior: funções, classes completas, interfaces, tipos, enums, variáveis (inclusive destructuring) e imports nomeados. Comentários associados, Unicode, CRLF e ausência de newline final preservados. Linhas físicas LF, compatíveis com Range Batch. Mesma linha pode incluir declarações adicionais. Não há seleção de método isolado. Instruções não indexadas ficam no mapa `other`; referências lexicais a outros símbolos são candidatas, e nomes não encontrados no índice (inclusive locais e propriedades) são explicitamente marcados como `unmatchedIdentifiers`. Não são garantias de dependências necessárias. O mapa não é um índice completo de todos os símbolos não selecionados.
- `symbol-plan` entrega metadados e intervalos; `symbol-context` entrega apenas seleção explícita ou plano se nomes faltarem, forem ambíguos, houver erro de sintaxe ou orçamento insuficiente. Limite de resposta 64 KiB. Nunca corta silenciosamente a seleção. SHA-256 do arquivo e da seleção; `prior` rejeita arquivo alterado. Não há cache novo. Pode usar Range Batch para reutilização verificável e comparar o hash do arquivo com o do plano. Não é snapshot atômico entre chamadas. Herda as limitações de leitura local e de segurança do workspace; não identifica segredos embutidos em fonte.
- CLI e MCP opt-in com parser configurado. Duas views adicionais apenas no catálogo experimental; sem novas ferramentas no Core. CI preparada para os testes opcionais e benchmark de tokens em Node 24, Windows e Ubuntu. Não executada remotamente.

## Experimentos reproduzíveis

`RTKX_CONTEXT_PARSER=/caminho/absoluto/typescript node scripts/symbol-context-bench.cjs`; com dependências, acrescente `--tokens`. Os seis cenários têm intervalos necessários fixados antes da execução; quatro estratégias e quatro estados (frio, quente, editado, contexto perdido) = 96 avaliações. Verifica cada linha exigida contra a fonte. A estratégia de leitura direta conhece os intervalos por um oráculo; a seleção por símbolos também recebe ajuda do oráculo para recuperar dependências ausentes e nomes errados, portanto os custos de descoberta são otimistas. Não há avaliação da resposta de uma IA real. Inclui pedidos com nome de ferramenta, respostas, instruções fixas por estratégia na primeira consulta e após perda de contexto. Exclui catálogo de ferramentas comum/adicional, transporte, raciocínio e saída do modelo. Cache de Range Batch real (recibos, verificação e reconstrução); seleção direta de símbolos não possui cache próprio. O contador em bytes escolhe o delta; `--tokens` usa o contador real e falha se indisponível.

| Cenário frio | Arquivo integral | Range Batch conhecido | Plano + lote | Símbolos |
|---|---:|---:|---:|---:|
| Pequeno | 1148 | 1060 | 1843 | 1513 |
| Seleção pequena em arquivo grande | 19418 | 1426 | 2211 | 1880 |
| Seleção ampla | 7366 | 7398 | 8393 | 8061 |
| Efeito colateral fora da seleção | 4950 | 1753 | 2997 | 2665 |
| Nome ambíguo | 2133 | 1049 | 1878 | 1901 |
| Nome ausente | 3676 | 1530 | 2278 | 2301 |

Unidade: **bytes UTF-8, não tokens**. No cenário de seleção pequena, cache quente: integral 490 B, lote conhecido 488 B, plano + lote 1100 B, símbolos 1174 B. Seleção ampla, cache quente: integral 490 B, símbolos 7355 B. Efeito colateral exige uma chamada adicional com símbolos (2 no total) e duas adicionais com plano (3); o oráculo sabe que a inicialização é necessária. Não confundir entrega exata de linhas exigidas com qualidade de respostas reais. O JSON contém todas as medições, incluindo tempo exploratório, bytes lidos na origem e bytes extras transmitidos.

**Decisão:** manter seleção opcional, preferir nomes exatos quando linhas forem desconhecidas e a tarefa for restrita; se já souber os intervalos ou tiver cache, usar Range Batch. Tarefa ampla ou incerta: leitura integral ou plano revisado. Não promover seleção automática; a próxima prioridade é um roteador que use sinais verificáveis e referência simples, sem adicionar instruções desproporcionais.

## Testes e limitações

Node v22.16.0, npm 10.9.2, TypeScript 5.8.3. Suite com parser: etapa 12 182 aprovados / 58 falhas / 3 ignorados; etapa 13 192 / 58 / 5. Os nomes dos 58 testes falhos são idênticos (não prova ausência de regressões nos caminhos bloqueados). Dez testes novos aprovados; dois testes MCP ignorados por ausência do SDK. Python Blender 2/2. `npm ci --ignore-scripts --offline` falhou ENOTCACHED; DNS registry.npmjs.org indisponível; `--tokens` falhou MODULE_NOT_FOUND para js-tiktoken. Node 24 ainda não disponível. Não alegamos economia de tokens, validação de ChatGPT, MCP real, ou qualidade final da IA. O painel visual não foi modificado.
