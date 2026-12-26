![RTKX Plus · Da pergunta à linha exata](docs/cover.svg)

[**Painel interativo ↗**](https://rogeriomatador.github.io/rtkx-plus/)　·　[Instalação](#instalação)　·　[Guia MCP](GUIDE.md)　·　[Resultados](RESULTS.md)　·　[Comunidade](COMMUNITY.md)　·　[Créditos](CREDITS.md)

# RTKX Plus

**Novo na 0.6.0** · Use `rtkx auto cena.json` para ler um relatório de cena ou `rtkx auto example.luau step` para recuperar uma função. No MCP, peça `view:"auto"` em capture, studio ou search. [Guia de uso](GUIDE.md) · [Como reproduzir](RESULTS.md)

![Comparação das sessões completas e pontuais](docs/compare06.svg)

Na sessão com 123 objetos do Blender, 200 registros retornados pelo Studio e uma função Luau, a economia foi de **82,4%** frente à 0.5.0. Em seis consultas pontuais a diferença foi de **2,1%**. Os dados compactados são verificados localmente. O teste mede tokens de ferramentas e dados, sem inferir qualidade do modelo ou gasto da conversa.

Conecte uma vez e a IA passa a ler menos sem perder precisão. Em vez de receber arquivos e logs inteiros, ela recebe o **mapa** (funções, classes e títulos com as linhas de cada um) ou o **resumo** de um log (repetições agrupadas, erros sempre mantidos) e depois busca só as linhas exatas de que precisa. O original fica no servidor e pode ser recuperado linha a linha a qualquer momento. Funciona com qualquer projeto e linguagem, no terminal e em qualquer cliente MCP, com módulos extras para Roblox Studio, Luau e Blender. O [RTK original](https://github.com/rtk-ai/rtk) continua disponível separadamente para Git e outros comandos.

> **English:** RTKX Plus is a local MCP server that cuts AI context tokens. Call `outline` to get symbols with exact row ranges for any language, or `digest` to collapse a log while keeping every error. Then `recall` only the rows you need. Point it at a project with `--root DIR`. Secrets and vendored folders are blocked. Measured savings: **79% across 7 real lookups** and **99% on a repetitive build log** (o200k_base). Clients that support MCP Apps play the connection clip inside the chat.

## Instalação

### Prévia 0.7, com habilidades e cofre

Precisa do [Node.js 24](https://nodejs.org) ou superior, no Windows, Linux ou macOS. No PowerShell, use `npm.cmd` e `rtkx.cmd`.

~~~sh
npm install -g --ignore-scripts https://github.com/Rogeriomatador/rtkx-plus/releases/download/v0.7.0-beta.12/rtkx-plus-local-0.7.0-beta.12.tgz
rtkx install
~~~

O segundo comando encontra o Claude Code, o Codex e o Cursor, cadastra esta versão e testa a conexão. Feche e abra o cliente e diga **“Conecte ao RTKX Plus”**. A partir daí, ele pode ler os arquivos de texto do projeto aberto em cada sessão, exceto segredos e pastas geradas. Para limitar a uma pasta, use `rtkx install --root PASTA`. `rtkx install --dry-run` só mostra o que faria, e `rtkx uninstall` desfaz o cadastro.

**Novo na beta.12:** conectou em uma mensagem, vale para as próximas, inclusive depois de `/compact` e nos subagentes. No Claude Code, a instalação também liga um aviso para leituras grandes feitas por fora. `rtkx hook off` desliga. [Como funciona](https://github.com/Rogeriomatador/rtkx-plus/blob/v0.7.0-beta.12/GUIDE.md#sessão-contínua)

Já usa uma beta? Rode `rtkx update` e depois `rtkx install`.

### Versão estável 0.6.0

Com Node.js 24 ou superior, instale o pacote desta versão. No PowerShell, use npm.cmd e rtkx.cmd se necessário.

~~~sh
npm install -g --ignore-scripts https://github.com/Rogeriomatador/rtkx-plus/releases/download/v0.6.0/rtkx-plus-local-0.6.0.tgz
rtkx setup claude --root . --memory local --meter o200k_base
rtkx skill
~~~

Escolha **uma** opção de cadastro. Use os argumentos das fontes que deseja permitir já no cadastro inicial.

| Cliente ou fonte | Comando |
|---|---|
| Claude Code com CLI | `rtkx setup claude --root PASTA` |
| Codex com CLI | `rtkx setup codex --root PASTA` |
| Outro cliente MCP stdio (Cursor, VS Code, Claude Desktop…) | `rtkx config --tools compact --root PASTA` e importe a entrada gerada |
| Projeto inteiro | `--root PASTA` libera todos os arquivos de texto da pasta, exceto segredos e pastas geradas |
| Roblox Studio em Windows | Abra o projeto com o MCP oficial habilitado e acrescente `--studio auto` |
| Arquivos avulsos e relatórios do Blender | `--file ui.luau --file cena.json` |
| Skill para Claude Code | `rtkx skill` instala o guia de uso econômico em `~/.claude/skills/rtkx` |
| Skill para Codex | `rtkx skill "$HOME/.codex/skills/rtkx"` |

`--memory local` guarda preferências e a economia acumulada, só com números. `--meter o200k_base` conta tokens por operação. `rtkx connect --root . --studio auto` testa tudo no terminal. [Veja como exportar uma cena e configurar as fontes](GUIDE.md).

Abra uma nova sessão no cliente configurado e diga **“Conecte ao RTKX Plus”**. A IA consulta a ferramenta e devolve a versão, o projeto, o estado do Studio e a economia. Em clientes com suporte a MCP Apps, como Claude.ai, Claude Desktop, VS Code Copilot e ChatGPT, o [vídeo de conexão](https://github.com/Rogeriomatador/rtkx-plus/releases/latest/download/rtkx-connected.mp4) toca dentro da própria conversa. Nos demais clientes, como o Claude Code, aparece o link. [Instruções para a IA](AGENTS.md) · [Novidades](CHANGELOG.md)

O primeiro cadastro depende de acesso local ao terminal ou suporte a MCP. O servidor anuncia suas instruções ao cliente e oferece o prompt `connect-rtkx`. A IA decide quando chamar a ferramenta. Outros servidores e chats remotos não passam automaticamente pelo RTKX Plus.

## Criar habilidades (prévia 0.7)

Mande a imagem de uma habilidade, ou só a ideia. A IA planeja as fases, cria as peças no Blender, compara com a imagem e repete. No fim, gera a **animação do corpo inteiro**, o efeito e os **scripts da habilidade** (espera, alcance, dano no impacto) para **Roblox** e **Godot 4**.

![Um raio arremessado e um salto com golpe de fogo: preparo, força, golpe e impacto](docs/personagem.jpg)

Basta dizer “um raio em que o personagem levanta o braço e arremessa”. O corpo todo participa: agacha, gira o quadril, pisa, solta o golpe e recupera. Cada pedido ganha movimentos próprios.

![Raio, explosão, gelo e feixe, cada um no aviso, no impacto e no fim](docs/habilidades.jpg)

![Corte do Eclipse: o lugar muda, o relógio se monta, o silêncio, o golpe e a volta](docs/cena.jpg)

**Golpes finais com cutscene:** câmera, quadros de impacto, título, brilho que corre e um lugar próprio. Só quem usa a habilidade vê a cena, e a mesma tecla pula.

Instale a prévia acima e o [Blender 5](https://www.blender.org/download/), rode `rtkx skill --fx` e peça: “crie esta habilidade para a Godot”. As imagens são exemplos incluídos, vistos no Blender. O resultado chega perto de um desenho, mas não fica idêntico. Testado no Windows com a Godot 4.7.2 e no Roblox Studio, em um lugar de teste com um jogador. **Ainda não testado:** o importador de FBX do Studio, a cena em um jogo publicado, vários jogadores e celular. [Como usar](https://github.com/Rogeriomatador/rtkx-plus/blob/v0.7.0-beta.12/GUIDE.md#criar-habilidades)

## O que você pode perguntar

| Pedido | Como o RTKX Plus responde |
|---|---|
| O que tem nesse arquivo? | `view:"outline"` (ou `rtkx outline app.ts`) lista funções, classes e títulos com `início-fim`. A IA pede só o trecho que interessa. |
| Por que o build falhou? | `view:"digest"` (ou `rtkx digest build.log`) agrupa as linhas repetidas e mantém todos os erros, avisos e falhas com a linha original. |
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

[Como reproduzir](RESULTS.md) · [Medição MCP](docs/data/benchmark.json) · [Medição dos comandos](docs/data/native.json) · [Histórico](MEASUREMENTS.md)

## Comunidade

![Uso declarado, downloads, estrelas, forks e colaboradores](docs/community.svg)

[**Uso o RTKX Plus · registrar com 👍**](https://github.com/Rogeriomatador/rtkx-plus/issues/1)　·　[Propor um guia](COMMUNITY.md)　·　[Pessoas que contribuíram](docs/contributors.md)

A atualização diária usa dados públicos do GitHub. As instalações não enviam estatísticas. Gere uma prévia de proposta com `rtkx contribute ficha.json`. A opção `--submit` cria uma issue pública, sujeita a revisão antes de entrar na biblioteca.

Projeto de [Rogeriomatador](https://github.com/Rogeriomatador) e RTKX Contributors · [Apache 2.0](LICENSE) · [Créditos ao time do RTK, Graphify, Tree-sitter e demais projetos](CREDITS.md).
