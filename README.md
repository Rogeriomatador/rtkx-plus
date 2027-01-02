![RTKX Plus · Da pergunta à linha exata](docs/cover.svg)

[**Painel interativo ↗**](https://rogeriomatador.github.io/rtkx-plus/)　·　[Instalação](#instalação)　·　[Guia MCP](GUIDE.md)　·　[Resultados](RESULTS.md)　·　[Comunidade](COMMUNITY.md)　·　[Créditos](CREDITS.md)

# RTKX Plus

[Reconstrução de mapas por referência — demonstração e registros](docs/mapas/README.md) · [Ateliê WebGL offline](https://rogeriomatador.github.io/rtkx-plus/mapas/vale-fortificado.atelier.html)

## Conecte ao RTKX Plus

**Windows x64** · [Guia de instalação para IAs](CONECTAR.md) · [Baixar a 0.9.3 com Node incluído](https://github.com/Rogeriomatador/rtkx-plus/releases/download/v0.9.3/RTKX-Plus-0.9.3-Windows-x64.zip)

Cole este pedido em uma IA com terminal autorizado no seu computador.

> Conecte ao RTKX Plus de https://github.com/Rogeriomatador/rtkx-plus. Se faltar, instale a 0.9.3 neste aplicativo seguindo o CONECTAR.md. Confira o SHA-256 e teste a conexão.

Sem terminal na IA, extraia o ZIP e abra **CONECTAR.cmd**. Escolha Claude Desktop, Claude Code, Codex, Cursor ou Gemini CLI. Reabra o aplicativo e autorize a conexão se solicitado. A instalação estável continua disponível abaixo.

### [Ver o vídeo de conexão](https://github.com/Rogeriomatador/rtkx-plus/releases/latest/download/rtkx-connected.mp4) · [Testes no Windows e Linux](https://github.com/Rogeriomatador/rtkx-plus/actions/workflows/check.yml?query=branch%3Artkx%2Ftoken-adaptation-v07)

Com esta versão instalada, peça **Conecte ao RTKX Plus** no chat do seu computador. Com `video: true`, o MCP devolve o vídeo e o endereço do painel 3D. A IA mostra o endereço quando você pedir. O player depende do cliente. Se o chat bloquear o botão, abra o endereço retornado em `dashboard` no mesmo computador. Mantenha o MCP ligado e evite compartilhar o endereço. Para abrir pelo terminal, use `rtkx dashboard local` com o nome do seu perfil.

Com `--memory PERFIL`, o painel usa as notas e medições desse perfil. Sem memória, notas e totais duram apenas durante a sessão, sem histórico diário. Use `--meter o200k_base` para medir tokens.

Os testes de [conexão compacta](dashboard.test.cjs) e [cartão MCP Apps](v05.test.cjs) verificam a entrega do endereço. Rode `npm test` para reproduzir. [Verificação da animação e câmera em Windows e Linux](https://github.com/Rogeriomatador/rtkx-plus/actions/runs/49856607946) com testes matemáticos. Os testes interativos no Edge foram locais.

**[Meu consumo](GUIDE.md#painel-pessoal)** · Rode `node rtkx.cjs dashboard local` no checkout para visualizar o grafo do perfil no navegador.

[**Baixar a 0.9.3**](https://github.com/Rogeriomatador/rtkx-plus/releases/tag/v0.9.3) · Consulte vários trechos por chamada, compacte JSONL e revalide leituras após edições. [23 comparações reproduzíveis](RESULTS.md). [Medições e limites](RESULTS.md) · [Beta anterior](https://github.com/Rogeriomatador/rtkx-plus/releases/tag/v0.7.0-beta.1)

A 0.9.3 consolida o núcleo e a distribuição Windows; consulte as evidências e limitações da release. As seções marcadas como experimentais ainda podem mudar. Use somente servidores confiáveis e ações explicitamente autorizadas.

**Novo na 0.7.0** · Depois de conectar, a IA segue usando o RTKX sozinha. No Roblox Studio, `op studio` com `query` acha uma função pelo nome no lugar aberto. Use `rtkx auto cena.json` para ler um relatório de cena ou `rtkx auto example.luau step` para recuperar uma função. No MCP, peça `view:"auto"` em capture, studio ou search. [Guia de uso](GUIDE.md) · [Como reproduzir](RESULTS.md)

![Comparação das sessões completas e pontuais](docs/compare06.svg)

Na sessão com 123 objetos do Blender, 200 registros retornados pelo Studio e uma função Luau, a economia foi de **82,4%** frente à 0.5.0. Em seis consultas pontuais a diferença foi de **2,1%**. Os dados compactados são verificados localmente. O teste mede tokens de ferramentas e dados, sem inferir qualidade do modelo ou gasto da conversa.

## Criar mapas e objetos (beta 0.8)

[Versões anteriores](https://github.com/Rogeriomatador/rtkx-plus/releases) · Para voltar à 0.7.0, `rtkx update --to 0.7.0`.

Mande uma foto ou uma frase. A IA escreve uma receita curta, e o seu computador desenha, compara com a foto e ajusta as medidas sem gastar tokens.

![Vila medieval com rio, feita só com palavras](docs/criar-vila.jpg)

![Cratera de meteoro com um facho de luz e um rio](docs/criar-cratera.jpg)

![Uma espada pedida por imagem e o modelo criado](docs/criar-espada.jpg)

![Foto de uma torre à beira de um lago e o modelo criado a partir dela](docs/criar-torre.jpg)

Folhas, texturas, água com reflexo e entalhes vêm prontos: a IA só escreve o nome da peça e do material. Um conferidor fecha anéis, junta folgas e avisa o que ficou solto.

![Três anéis com pedras lapidadas](docs/criar-anel.jpg)

**Efeitos e scripts:** `rtkx script plan "espada com rastro azul"` dá à IA o que um bom script precisa ter e dez blocos prontos: arma, progresso salvo, partidas, checkpoints, rastro, rasgo no ar, água que reage, vento e impacto. [Ver os blocos](GUIDE.md#pedir-pouco-e-receber-um-script-bom)

![Quadros do rasgo no ar, da mão na água e do rastro de uma espada](docs/efeitos.jpg)

No fim, sai um script do Roblox e um arquivo de modelos lisos, importado uma vez. `rtkx make live --open` mostra o modelo crescendo em uma página do seu computador. **Ainda não testado no Roblox Studio real.** [Como usar](GUIDE.md#criar-mapas-e-objetos) · [Medições e limites](CHANGELOG.md)

Foto da torre: danielbuechele, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/), com marcas de comparação.

## Godot 4

Peça uma função pelo nome, leia cenas como registros e siga sinais, scripts e autoloads. Em um projeto real com 28 scripts, o mapa usou **6.592 tokens** contra **34.971** dos arquivos inteiros (**81% a menos**), e buscar uma função custou em média 196 tokens contra 1.854 para reler o arquivo. As 5 cenas desse projeto são pequenas e **não tiveram economia** (1.619 contra 1.560). Em uma cena sintética com 81 nós, foram 1.619 contra 2.797 (42% a menos). [Como usar](GUIDE.md#godot-4)

## Criar habilidades

Mande a imagem de uma habilidade, ou só a ideia, e a IA planeja as fases, cria as peças no Blender, compara com a imagem e repete. No fim, gera o efeito e os **scripts da habilidade** (espera, alcance, dano no impacto) para **Roblox** e **Godot 4**.

![Raio, explosão, gelo e feixe, cada um no aviso, no impacto e no fim](docs/habilidades.jpg)

Os quatro efeitos acima são exemplos incluídos, vistos no Blender. Comece por um deles: `rtkx fx new MeuRaio raio.json lightning-strike`. São 53 formas prontas, com tempos, cores e movimento editáveis em um arquivo de texto.

![Corte do Eclipse: o lugar muda, o relógio se monta, o silêncio, o golpe e a volta](docs/cena.jpg)

Golpes finais podem ter **cutscene**: câmera, quadros de impacto, título e um lugar próprio. Só quem usa a habilidade vê, e a mesma tecla pula. Exemplo: `rtkx fx new MeuGolpe golpe.json eclipse-cut`.

O resultado chega perto, mas não fica idêntico a um desenho. Testado no Windows com a Godot 4.7.2 e no Roblox Studio, em um lugar de teste com um jogador e malhas refeitas a partir do FBX. **Ainda não testado:** o importador de FBX do Studio, vários jogadores e celular. [Como usar](GUIDE.md#criar-habilidades)

## Ler uma função pelo nome

~~~json
{"op":"capture","view":"auto","query":"NomeDaFuncao"}
~~~

Uma chamada procura no projeto e devolve o código exato, sem precisar do arquivo. Em 9 definições deste repositório, pedidos e respostas somaram **3.433 tokens**, contra 4.319 de grep seguido da leitura do trecho exato (**21% a menos**) e 5.135 de outline seguido de recall. O teste informa o arquivo nos três casos e não mede respostas do modelo nem a fatura. [Dados](docs/data/symbol.json) · `node scripts/symbol-bench.cjs`

## Em tarefas completas

Com um modelo real resolvendo 4 tarefas curtas, o RTKX gastou **42% menos** ao ler funções pelo nome e **37% menos** ao corrigir um erro, mas **mais que o dobro** ao achar a causa em um log e ao listar usos de um módulo. Na soma, gastou 12% a mais. Depois da correção que essa medição motivou, o log empatou com o `grep`. São só 2 execuções por lado, todas com resposta correta. [Números, limites e o que foi corrigido](research/task-trial/README.md)

**Na prática:** use o RTKX para ler código pelo nome. Para achar uma palavra ou listar usos, `grep` costuma bastar.

## Quanto economiza

Nas **23 tarefas sintéticas** do `rtkx token-bench` (o200k_base, nesta versão), a leitura direta custaria **21.805 tokens** e o RTKX Plus usou **4.675**: **78,6% a menos** (17.130 tokens).

| Resultado | Casos | Exemplo |
|---|---|---|
| Economiza | 16 | log de jobs em JSONL: 5.400 → 77 · lista numerada: 2.351 → 44 · instruções para a IA: 1.337 → 681 · skill rtkx: 1.111 → 394 |
| Empata | 4 | arquivo curto, texto irregular, busca vazia |
| **Custa mais** | 3 | um único registro: 6 → 30 · um único intervalo: 35 → 61 · revalidar trecho já lido: 307 → 318 |

Por isso a skill manda ler direto arquivos com menos de 6 KiB ou um único intervalo curto. Para reproduzir: `rtkx token-bench`. Dados: [adaptive07.json](docs/data/adaptive07.json) · [Método e limites](RESULTS.md).

**Na conversa inteira, a economia é menor.** Os números acima comparam só o que passa pelo RTKX. Uma conversa também paga a própria abertura, a releitura dela a cada passo, as imagens e o que a IA escreve, e nisso o RTKX não mexe. Rode `rtkx cost` para ver os tokens reais da sua última conversa do Claude Code e a parte de cada coisa. [Como ler](GUIDE.md#custo-real-da-conversa)

**A sua economia** · Com `--memory local --meter o200k_base`, rode `rtkx savings` (todo o histórico) ou `rtkx savings local 7` (últimos 7 dias). O resultado mostra tokens economizados, porcentagem, consumo e a operação que mais gasta, com tokens por chamada. O painel 3D mostra o mesmo em **Consumo**, na lista **Onde os tokens vão**. É uma estimativa local: cada captura conta como fonte, inclusive releituras, e não é a fatura. Nada disso sai do seu computador.

**Orçamento opcional por perfil** · `rtkx savings equipe 7 --budget 50000` compara o total de tokens de pedidos e respostas medidos com 50 mil tokens, incluindo hoje e os seis dias anteriores em UTC. Use o mesmo perfil de medição em vários clientes para somar o consumo ou perfis distintos para separar tarefas. O perfil também compartilha preferências. A consulta é local, sem bloqueio de chamadas. Omitir os dias usa todo o histórico. Com `--json`, `budget.remaining` e `budget.over` ficam nulos se faltarem medições. O saldo só considera o tráfego medido pelo RTKX. Ative `--memory equipe --meter o200k_base` em cada servidor participante.

O teste temporário `rtkx connect` mostra os contadores anteriores à própria consulta. Com memória local, ele indica o comando para abrir o painel do perfil após o teste.

Conecte uma vez e a IA passa a ler menos sem perder precisão. Em vez de receber arquivos e logs inteiros, ela recebe o **mapa** (funções, classes e títulos com as linhas de cada um) ou o **resumo** de um log (repetições agrupadas, erros sempre mantidos) e depois busca só as linhas exatas de que precisa. O original fica no servidor e pode ser recuperado linha a linha a qualquer momento. Funciona com qualquer projeto e linguagem, no terminal e em qualquer cliente MCP, com módulos extras para Roblox Studio, Luau e Blender. O [RTK original](https://github.com/rtk-ai/rtk) continua disponível separadamente para Git e outros comandos.

> **English:** RTKX Plus is a local MCP server that cuts AI context tokens. Call `outline` to get symbols with exact row ranges for any language, or `digest` to collapse a log while keeping every error. Then `recall` only the rows you need. Point it at a project with `--root DIR`. Secrets and vendored folders are blocked. Measured savings: **79% across 7 real lookups** and **99% on a repetitive build log** (o200k_base). Clients that support MCP Apps play the connection clip inside the chat.

## Instalação

Precisa do [Node.js 24](https://nodejs.org) ou superior, no Windows, Linux ou macOS. No PowerShell, use `npm.cmd` e `rtkx.cmd`.

~~~sh
npm install -g --ignore-scripts https://github.com/Rogeriomatador/rtkx-plus/releases/download/v0.9.3/rtkx-plus-local-0.9.3.tgz
rtkx install
~~~

O segundo comando encontra o Claude Code, o Codex e o Cursor, cadastra esta versão e testa a conexão. Feche e abra o cliente e diga **“Conecte ao RTKX Plus”**. A partir daí, ele pode ler os arquivos de texto do projeto aberto em cada sessão, exceto segredos e pastas geradas. Para limitar a uma pasta, use `rtkx install --root PASTA`. `rtkx install --dry-run` só mostra o que faria, e `rtkx uninstall` desfaz o cadastro.

Depois de conectar, não é preciso pedir de novo: a IA segue usando o RTKX nas mensagens seguintes. No Claude Code, a instalação também liga um aviso para leituras grandes feitas por fora. `rtkx hook off` desliga. [Como funciona](GUIDE.md#sessão-contínua)

### Atualizar

Ao conectar, o RTKX consulta a lista de versões no GitHub no máximo uma vez por dia. Se houver uma mais nova, a IA avisa. Nada é instalado sozinho e nenhum dado do projeto é enviado, mas o GitHub recebe o IP, como em qualquer acesso.

| Comando | O que faz |
|---|---|
| `rtkx update --check` | Mostra se há versão nova |
| `rtkx update` | Baixa, confere o SHA-256 e instala |
| `rtkx update --to 0.7.0-beta.12` | Instala uma versão específica, útil para voltar |
| `rtkx update --off` | Desliga a consulta diária. `--on` religa |

A beta.7 e as anteriores não têm esse aviso. Quem as usa precisa reinstalar uma vez pelo comando acima. O SHA-256 vem da mesma release: detecta download corrompido, mas não substitui uma assinatura.

Quem usa a 0.6.0 ou anterior não recebe o aviso de atualização. Instale uma vez pelo comando acima.

### Cadastro manual

Escolha **uma** opção de cadastro. Use os argumentos das fontes que deseja permitir já no cadastro inicial.

| Cliente ou fonte | Comando |
|---|---|
| Claude Code com CLI | `rtkx setup claude --root PASTA` |
| Codex com CLI | `rtkx setup codex --root PASTA` |
| Outro cliente MCP stdio (Cursor, VS Code, Claude Desktop…) | `rtkx config --tools compact --root PASTA` e importe a entrada gerada |
| Menos tokens por chamada (opcional) | Troque `compact` por `lean`. [Como usar](GUIDE.md#modo-lean-opcional) |
| Projeto aberto no cliente (0.7.0) | `--root auto` acompanha a pasta de cada sessão, exceto a pasta pessoal e a raiz do disco |
| Projeto inteiro | `--root PASTA` libera todos os arquivos de texto da pasta, exceto segredos e pastas geradas |
| Roblox Studio em Windows | Abra o projeto com o MCP oficial habilitado e acrescente `--studio auto` |
| Arquivos avulsos e relatórios do Blender | `--file ui.luau --file cena.json` |
| Skill para Claude Code | `rtkx skill` instala o guia de uso econômico em `~/.claude/skills/rtkx` |
| Skill para Codex | `rtkx skill "$HOME/.codex/skills/rtkx"` |
| Skills extras (opcionais) | `rtkx skill --roblox` (Studio, Luau e Blender) · `rtkx skill --godot` (Godot 4) · `rtkx skill --economia` (relatório de economia) · `rtkx skill --fx` (criar habilidades) · `rtkx skill --light` (feixes de luz que giram e contornam, no Roblox) · `rtkx skill --all` instala todas. Cada skill extra acrescenta ~45 tokens de descrição a toda sessão. |

`--memory local` guarda preferências e a economia acumulada, só com números. `--meter o200k_base` conta tokens por operação. `rtkx connect --root . --studio auto` testa tudo no terminal. [Veja como exportar uma cena e configurar as fontes](GUIDE.md).

Abra uma nova sessão no cliente configurado e diga **“Conecte ao RTKX Plus”**. A IA consulta a ferramenta e devolve a versão, o projeto, o estado do Studio e a economia. Em clientes com suporte a MCP Apps, como Claude.ai, Claude Desktop, VS Code Copilot e ChatGPT, o [vídeo de conexão](https://github.com/Rogeriomatador/rtkx-plus/releases/latest/download/rtkx-connected.mp4) toca dentro da própria conversa. Nos demais clientes, como o Claude Code, aparece o link. [Instruções para a IA](AGENTS.md) · [Novidades](CHANGELOG.md)

O primeiro cadastro depende de acesso local ao terminal ou suporte a MCP. O servidor anuncia suas instruções ao cliente e oferece o prompt `connect-rtkx`. A IA decide quando chamar a ferramenta. Outros servidores e chats remotos não passam automaticamente pelo RTKX Plus.

## Busca literal no projeto (experimental)

Com Node 24+, rode na raiz deste checkout depois de `npm ci --ignore-scripts`. Troque `node rtkx.cjs` por `rtkx` se ele já estiver instalada.

~~~sh
node rtkx.cjs project-find . projectFind --or fitSearch --include "*.cjs" --exclude "*.test.cjs"
node rtkx.cjs project-find . projectFind --include "*.cjs" --count
node rtkx.cjs project-find . projectFind 5 350 --include "*.cjs" --stamp new
~~~

Para o MCP com `--root`, o equivalente à primeira consulta no modo compacto é

~~~json
{"op":"project_find","query":["projectFind","fitSearch"],"include":"*.cjs","exclude":"*.test.cjs"}
~~~

Cada linha aparece uma vez, com caminho relativo, número e prévia ao redor da primeira ocorrência. A consulta aceita um texto literal ou de 2 a 8 alternativas. Texto e filtros diferenciam maiúsculas de minúsculas. Use `capture` para conferir a fonte atual antes de editar.

- `include` e `exclude` filtram antes da leitura. Um padrão sem barra vale para o nome em qualquer pasta. Com `/`, vale para o caminho relativo inteiro. Exemplo de filtro para código Luau em subpastas do projeto: `src/**/*.luau`.
- Para saber quantas linhas e arquivos contêm algum termo, use `--count` ou `countOnly:true`. Confira `matchedLines`, `matchedFiles` e `complete`. A contagem dispensa as prévias e a paginação.
- Para verificar as páginas, comece com `stamp:"new"` e repita a consulta com o `stamp` recebido e `offset` igual a `nextOffset`. Se o conteúdo pesquisado mudar, recomece do zero. Essa opção lê também os arquivos após a página até os limites da busca. Sem ela, a busca pode parar na próxima ocorrência.
- Os limites são 1.000 arquivos, 20.000 entradas percorridas, 32 MiB lidos, 4 MiB por arquivo e 100 prévias por chamada. Verifique `complete`, `reason` e `skipped`. Caminhos bloqueados e links simbólicos encontrados na caminhada ficam fora do escopo. Arquivos binários, grandes, ilegíveis ou com UTF-8 inválido tornam a busca incompleta.

Veja no [guia](GUIDE.md#busca-no-projeto) como continuar a busca e interpretar os avisos.

### Cache local de buscas (experimental)

O MCP com `--root` relê os arquivos e usa SHA-256 do conteúdo e da consulta para reutilizar resultados completos por arquivo, inclusive entre arquivos idênticos. O cache dura uma sessão e comporta 128 entradas, até 512 ocorrências por entrada e 2 MiB de dados serializados. `connect` com `usage:true` mostra os contadores em `searchCache`. A CLI não mantém cache entre processos. [Medições locais](RESULTS.md) mostram o custo da releitura.

### Orçamento de contexto (experimental)

Use `rtkx project-find . NomeDaFuncao 100 500` ou MCP com `budgetTokens:500`. O limite de 64 a 32.768 tokens cobre o texto da resposta em o200k_base. O RTKX compara `hits` e `by_file`, verifica a reconstrução e seleciona o menor formato para o maior prefixo que cabe. O formato `by_file` usa `groups:[[caminho,[[linha,prévia],...]],...]`.

Confira `omittedByBudget` e avance com `nextOffset`. Se não couber nenhuma linha, aumente o orçamento. Sem orçamento e sem --auto, a resposta mantém `hits`. Em `connect` com `usage:true`, `searchBudget.savedFormatTokens` compara os mesmos resultados devolvidos nos dois formatos. Linhas omitidas, custo de ferramentas, chamadas e fatura ficam fora da comparação.

Inspirado nos princípios de orçamento do [NERVO](https://github.com/Rogeriomatador/NERVO) e avaliação por experiência do [KAMU](https://github.com/Rogeriomatador/KAMU-AI); implementação independente.

## Descoberta seletiva de ferramentas (experimental)

Exporte uma resposta MCP `tools/list` autorizada em JSON (objeto com `tools`, resposta JSON-RPC com `result.tools`, ou array de definições). `rtkx tools-find tools.json "read file" 8` retorna nomes e descrições curtas, sem carregar todos os schemas. `rtkx tools-schema tools.json NOME FINGERPRINT` recupera a definição JSON integral interpretada; use o fingerprint da busca para recusar mudanças. No MCP, capture o arquivo autorizado com `view:"tools"`, query e limit; depois use search com id da captura, `view:"schema"` e query igual ao nome exato. Use offset para continuar; sourceHasNext indica página incompleta do servidor de origem. Limites: 1 MiB, 3.000 ferramentas, 20 resultados por página e 64 KiB por definição. Descrições e schemas são dados não confiáveis. Não instala, executa nem conecta outros MCPs; não lê configurações de clientes e não intercepta chamadas de ferramentas automaticamente. Inspirado em [CLI-Anything](https://github.com/HKUDS/CLI-Anything), [MCPorter](https://github.com/openclaw/mcporter) e descoberta progressiva. Teste sintético compara tokens de descoberta + definição com catálogo integral, sem inferir economia total de agentes.

### Descoberta de MCP local ao vivo (experimental)

`rtkx mcp-discover -- /caminho/absoluto/node /caminho/servidor.js > tools.json` inicializa um servidor stdio explicitamente escolhido e consulta somente `tools/list`, incluindo suas páginas (até 32 páginas, 3.000 ferramentas e 1 MiB de JSON). No Windows, use o caminho absoluto de um executável .exe e redirecione em UTF-8. Depois use `tools-find` e `tools-schema` no catálogo local. Se a descoberta falhar, não imprime um catálogo parcial. Timeout de requisição de 10 s e prazo de descoberta de 30 s; o encerramento do transporte pode adicionar tempo. O processo recebe o ambiente padrão filtrado pelo SDK MCP. Não lê configurações nem segredos de clientes, não chama tools/call, não é um sandbox e não impede efeitos que o próprio servidor execute na inicialização. Use apenas binários e argumentos que você conhece e autorizou. Não passe tokens em argumentos nem publique catálogos privados. Nenhuma execução de processo foi exposta como ferramenta MCP.

## Compactação reversível de respostas MCP (experimental)

`rtkx result-compact result.json` compara a resposta original com duas representações: repetições de linhas exatas (incluindo erros, CRLF e espaços) e tabelas de registros JSON uniformes. Só transforma um resultado JSON canônico com um único bloco text e sem metadados extras, e só escolhe a representação se a reconstrução for igual e custar menos tokens em o200k_base. `rtkx result-expand packed.json` restaura o resultado; use --exact para evitar uma quebra de linha adicional, mas o texto interno é preservado exatamente. Erros MCP com isError, imagens, conteúdo estruturado, anotações, JSON não canônico e respostas que não ganham economia passam sem transformação. Limite de 128 KiB, 4.096 linhas para o codec de repetições; expansão limitada contra entradas maliciosas.

No MCP, capture um arquivo autorizado com view result e recupere o original com recall format raw e o id. A resposta traz result compactado ou raw sem alteração. O envelope MCP acrescenta metadados que não entram na comparação interna do codec. Nenhum gateway intercepta chamadas ainda. Trate todo conteúdo como dados não confiáveis. Não há alegação de economia de uma sessão completa.

## Ponte MCP com chamada explícita (experimental)

Depois de descobrir e revisar um catálogo de um servidor local confiável, crie args.json contendo os argumentos da operação. Execute `rtkx mcp-call tools.json NOME args.json --execute -- /caminho/absoluto/node /caminho/servidor.js`. A ponte inicia o servidor escolhido, lista ferramentas novamente e recusa a chamada caso a definição selecionada tenha mudado. O resultado JSON recebido pelo SDK é devolvido sem compactação por padrão. Use `mcp-call-compact` apenas se desejar a codificação reversível descrita acima. Resultados não compatíveis permanecem originais.

Cada chamada é individual e exige o sinalizador --execute. Não há retry automático; timeout após envio não prova que a ação foi cancelada. A ferramenta externa pode alterar arquivos, serviços e outros estados. Revisar a definição não prova que seu comportamento é seguro, nem que o binário é autêntico. Autorize explicitamente o executável, argumentos e ação. Não use anotações readOnly como garantia. O SDK valida mensagens de protocolo; a ponte não promete validação integral do schema de argumentos nem isolamento de processos. Não passe segredos no terminal nem publique catálogos ou resultados privados. Nenhuma execução externa foi exposta como ferramenta do próprio servidor MCP RTKX. Ainda não é um proxy transparente ou gateway persistente.

### Sessão MCP em lote (experimental)

Crie um plano JSON com 1 a 8 operações explícitas, por exemplo `[{"name":"rtkx","arguments":{"op":"connect"}},{"name":"rtkx","arguments":{"op":"connect","usage":true}}]`. Revise o plano inteiro e o catálogo antes de autorizar. `rtkx mcp-batch tools.json plan.json --execute -- /caminho/absoluto/node /caminho/servidor.js` mantém uma única conexão stdio durante o lote. Antes de cada chamada, relê o catálogo e confere a definição integral. Não aceita substituição de argumentos por respostas anteriores, execução paralela, retry ou ações descobertas durante o lote. `mcp-batch-compact` opta pelo codec reversível.

Cada resposta é emitida imediatamente como uma linha JSON com index, name, representation e result. A última linha summary informa se o lote terminou ou parou por erro da ferramenta (código de saída não zero). Se houver falha de protocolo, alteração de schema ou timeout, as linhas já emitidas continuam válidas e o diagnóstico sai em stderr; a ausência de summary completo significa que o lote não concluiu normalmente. Uma operação enviada pode ter efeitos mesmo após timeout. O prazo global continua 30 s, sem contar o encerramento; o sinal de abort impede novas chamadas após o prazo. O tamanho das respostas depende do servidor; o codec só transforma respostas compatíveis até 128 KiB. Não é sandbox, não mantém conexão entre processos CLI e ainda não intermedeia múltiplos servidores simultaneamente.

### Roteamento entre servidores MCP (experimental)

Crie um manifesto local explícito com até quatro servidores, por exemplo `{"servers":[{"id":"blender","catalog":"blender-tools.json","launch":["/caminho/absoluto/node","/caminho/servidor.js"]}]}`. Os catálogos são exportados e revisados previamente; caminhos relativos são resolvidos a partir do manifesto. Use `rtkx routes-find manifest.json inspect` para descobrir ferramentas em todos os catálogos, sem iniciar processos. Cada resultado identifica servidor e nome, e a fonte informa fingerprint e se há páginas ausentes. `rtkx routes-schema manifest.json blender NOME FINGERPRINT` recupera a definição integral. Nomes iguais em servidores diferentes não são misturados.

Para executar, prepare um plano explícito de até oito ações como `[{"server":"blender","name":"NOME","arguments":{}}]`. Revise todo o manifesto (incluindo binários e argumentos), catálogos e plano. `rtkx mcp-route manifest.json plan.json --execute` executa na ordem indicada, reaproveitando a sessão apenas enquanto as ações consecutivas pertencem ao mesmo servidor. `mcp-route-compact` opta pelo codec. Valida toda a configuração usada antes de iniciar, confere a definição atual de cada ferramenta e emite NDJSON com alias e índice. Erro interrompe todo o restante; não há fallback, retry, execução paralela ou descoberta automática de ações. O prazo é de 30 s por bloco consecutivo, não para o plano inteiro; encerramento pode adicionar tempo. Não é sandbox nem um proxy transparente. Não publique manifestos privados ou inclua credenciais em argumentos.

## O que você pode perguntar

| Pedido | Como o RTKX Plus responde |
|---|---|
| O que tem nesse arquivo? | `view:"outline"` (ou `rtkx outline app.ts`) lista funções, classes e títulos com `início-fim`. A IA pede só o trecho que interessa. |
| Por que o build falhou? | `view:"digest"` (ou `rtkx digest build.log`) agrupa as linhas repetidas e mantém todos os erros, avisos e falhas com a linha original. |
| Quais scripts usam StartRound ou EndRound? | Use `project_find` com `query:["StartRound","EndRound"]` e `include:"*.luau"`. |
| Quais arquivos existem? | `capture` sem arquivo, com `query:"*.ts"`, lista o projeto com uma linha por pasta. |
| Quem chama `step`? | `rtkx trace example.luau step` segue as chamadas pelo nome e indica as linhas. |
| Quais módulos esse arquivo importa? | `rtkx imports ui.luau` retorna cada chamada direta de require com o número da linha. |
| Quantos objetos usam cada material e quantas faces avaliadas têm? | A consulta `group` agrupa por `materials` e `evaluated.faces` e preserva as posições de cada objeto. |
| Essa resposta mudou? | Repita a consulta na fonte com o recibo anterior. Se os resultados forem iguais, só volta a confirmação com o ID atual. |
| Dá para reutilizar o trecho que li? | A busca em lote verifica se o intervalo pertence à mesma captura e transmite só as linhas que faltam. |
| Como testar partículas, UI ou malha? | `rtkx guide "roblox vfx"` encontra orientações curtas com fonte e uma forma de conferir o resultado. |

O grafo usa nomes e sintaxe. No outline, `~` indica um fim estimado. Confirme as linhas originais antes de editar. Os servidores guardam até 12 capturas (32 MiB) em memória. O aprendizado por votos é local e opcional. Consulte [limites, remoção e privacidade](GUIDE.md).

## Histórico das medições anteriores

**0.5 · Mapa + linhas exatas.** Em 7 tarefas reais (achar uma função ou seção e lê-la por inteiro, em JS, Python, Markdown e no SDK do MCP), o fluxo `outline` → `recall` usou **4.664 tokens** contra **22.237** da leitura dos arquivos inteiros: **79,0% menos**, contando pedidos e respostas ([dados](docs/data/outline.json)). Em um log de build sintético e repetitivo (701 linhas), o `digest` usou **104 tokens** contra 9.974: **99,0% menos**, com a linha de erro preservada. Num log curto e sem repetição, o `digest` devolve o original e custa só a chamada. Reproduza com `node scripts/outline-bench.cjs ARQUIVO SÍMBOLO …`.

![Em quatro perguntas, 44.120 tokens integrais e 1.236 no RTKX Plus](docs/benchmark.svg)

Em quatro perguntas específicas, a leitura seletiva consumiu **97,2% menos** que enviar as quatro fontes inteiras. Ao comparar seis tarefas idênticas de leitura exata, incluindo o Studio, a versão compacta 0.4 usou **3.378 tokens** contra 3.571 na 0.3 e 4.670 na 0.2. A economia sobre a 0.3 foi **5,4%**. Os resultados medem o contexto dessas consultas. O [painel](https://rogeriomatador.github.io/rtkx-plus/) também mostra o custo quando a IA pede tudo depois.

![Saídas do RTK original e do RTKX Plus em um arquivo Luau](docs/terminal.svg)

[Caso real: FATAL KICK](docs/caso-fatal-kick.md) · [Como reproduzir](RESULTS.md) · [Medição MCP](docs/data/benchmark.json) · [Medição dos comandos](docs/data/native.json) · [Histórico](MEASUREMENTS.md)

## Comunidade

![Uso declarado, downloads, estrelas, forks e colaboradores](docs/community.svg)

[**Uso o RTKX Plus · registrar com 👍**](https://github.com/Rogeriomatador/rtkx-plus/issues/1)　·　[Propor um guia](COMMUNITY.md)　·　[Pessoas que contribuíram](docs/contributors.md)

A atualização diária usa dados públicos do GitHub. `rtkx community-bench` executa quatro amostras sintéticas públicas e mostra uma prévia local; `rtkx community-bench --submit` publica somente esse relatório em uma issue com a conta GitHub do participante, mediante escolha explícita. Não representa uso real nem usuários únicos. Veja COMMUNITY.md. As instalações não enviam estatísticas. Gere uma prévia de proposta com `rtkx contribute ficha.json`. A opção `--submit` cria uma issue pública, sujeita a revisão antes de entrar na biblioteca.

Projeto de [Rogeriomatador](https://github.com/Rogeriomatador) e RTKX Contributors · [Apache 2.0](LICENSE) · [Créditos ao time do RTK, Graphify, Tree-sitter e demais projetos](CREDITS.md).

### Experimental task recovery

Optional hybrid task checkpoints and durable effect tracking: see [gateway documentation](gateway/README.md#hybrid-task-memory-stage-8-optional). Not enabled by default.

### Aura Forge e Blender

[Galeria de auras originais com renders reais, receitas e instruções](docs/auras/README.md). Use `rtkx fx aura NAME FILE.json void mobile` para iniciar um efeito cosmético; skills especializadas carregam sob demanda.
