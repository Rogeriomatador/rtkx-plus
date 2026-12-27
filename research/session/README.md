# A sessão continua no RTKX depois de conectar?

Em dezembro de 2026, uma pessoa que usa o RTKX notou: ela conectava em uma mensagem, pedia o trabalho na seguinte, e o Claude voltava às leituras comuns. Aqui estão a causa e as duas formas de conferir.

## A causa

Com o Claude Code 2.1.358 real, comparando o que o cliente envia ao modelo:

| Momento | beta.10 | beta.12 |
|---|---|---|
| Primeira mensagem | ferramenta escondida, sem regra | carregada, com a regra |
| Mensagem depois de conectar | carregada pela busca, sem regra | carregada, com a regra |
| Depois de `/compact` | escondida de novo, sem regra | carregada, com a regra |
| Subagente | escondida, sem regra | carregada, com a regra |
| Pedidos ao modelo para conectar | 3 | 2 |
| Avisos em 8 leituras grandes por fora | 0 | 4 |

1. O Claude Code [deixa as ferramentas MCP fora do contexto](https://code.claude.com/docs/en/mcp#scale-with-mcp-tool-search) e mostra só o nome, no meio de uma lista. O modelo precisa buscar a definição antes de usar.
2. A resposta do `connect` trazia versão, arquivos e contadores. Nada dizia o que fazer na próxima mensagem.
3. As instruções do servidor falavam da conexão, mas não de continuar usando. Os subagentes nem as recebem.

## `wire.cjs`: o que chega ao modelo

~~~sh
node research/session/wire.cjs          # esta cópia
node research/session/wire.cjs PASTA    # outra versão, já com as dependências
~~~

Usa o programa `claude` instalado, uma pasta pessoal vazia e uma API de mentira no próprio computador, com respostas fixas. Não precisa de conta e não gasta nada. **Nenhum modelo responde:** o teste prova o que o modelo recebe, não o que ele decide. Os dados estão em [results.json](results.json).

## `trial.cjs`: o que um Claude de verdade faz

~~~sh
node research/session/trial.cjs --yes --rtkx PASTA_DA_BETA_10 --rtkx . --out resultado.json
~~~

Conecta em uma mensagem e pede uma tarefa na seguinte, sem citar o RTKX. Conta as chamadas e os tokens de cada lado e corrige a resposta. **Gasta tokens da sua conta:** duas mensagens por execução, com duas execuções por versão.

**Situação: não executado com um modelo.** Só o encaixe do programa foi conferido, com a API de mentira. Até alguém rodar, a melhora no comportamento é esperada, não medida.

## `replay.cjs`: a mesma lista de chamadas em duas versões

~~~sh
node research/session/replay.cjs PASTA_DA_BETA_6 .
~~~

Usa o servidor e o aviso de verdade de cada versão, com um lugar inventado do Studio ([neutral-place.cjs](neutral-place.cjs)), e conta em o200k_base o que cada uma põe na conversa. **Nenhum modelo responde:** o teste não mostra o que a IA faria depois.

| Chamada | beta.6 | beta.7 |
|---|---:|---:|
| 200 objects of a village | 5.803 | 179 |
| console, first look | 295 | 295 |
| Harbor whole, by script_read | 1.402 | 1.402 |
| opens nearly all of it | 10.336 | 10.336 |
| Market whole, by script_read | 1.093 | 1.093 |
| opens nearly all of it | 7.740 | 7.740 |
| Moves whole, by rows | 13.650 | 4.674 |
| Machines whole, by rows | 20.662 | 17.547 |
| console, nothing new | 295 | 24 |
| console, nothing new | 295 | 24 |
| Weather whole, by rows | 5.424 | 5.424 |
| three functions by name | 920 | 920 |
| console, nothing new | 295 | 24 |
| console, nothing new | 295 | 24 |
| total | 68.505 | 49.706 |

O lugar é inventado, então a porcentagem não vale para um jogo real. Para a sua conversa, use `rtkx cost`.

`fold-wire.cjs` confere com o programa `claude` real o que muda na conversa: a árvore de objetos, a nota depois de um resumo e o aviso de conversa pesada, que a pessoa vê e o modelo não recebe.
