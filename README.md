![RTKX Plus · Da pergunta à linha exata](docs/cover.svg)

[**Painel interativo ↗**](https://rogeriomatador.github.io/rtkx-plus/)　·　[Instalação](#instalação)　·　[Guia MCP](GUIDE.md)　·　[Resultados](RESULTS.md)　·　[Comunidade](COMMUNITY.md)　·　[Créditos](CREDITS.md)

# RTKX Plus

Pergunte quais funções chamam uma rotina, quais objetos usam um material ou o que mudou desde a última consulta. O RTKX Plus lê a fonte localmente, devolve os dados pedidos e mantém o original disponível por posição. Funciona no terminal e em clientes MCP. O [RTK original](https://github.com/rtk-ai/rtk) continua disponível separadamente para Git e outros comandos.

## Instalação

Com Node.js 24 ou superior, instale o pacote desta versão. No PowerShell, use npm.cmd e rtkx.cmd se necessário.

~~~sh
npm install -g --ignore-scripts https://github.com/Rogeriomatador/rtkx-plus/releases/download/v0.4.0/rtkx-plus-local-0.4.0.tgz
rtkx connect
~~~

Escolha **uma** opção de cadastro. Use os argumentos das fontes que deseja permitir já no cadastro inicial.

| Cliente | Comando |
|---|---|
| Claude Code com CLI | `rtkx setup claude` |
| Codex com CLI | `rtkx setup codex` |
| Outro cliente MCP stdio | `rtkx config --tools compact` e importe a entrada gerada |
| Roblox Studio em Windows | Abra o projeto com MCP oficial habilitado e acrescente `--studio auto` ao comando de cadastro |
| Luau e relatórios do Blender | Acrescente `--file ui.luau --file cena.json` com os arquivos autorizados |

Por exemplo, `rtkx setup claude --studio auto --memory local` registra o servidor de usuário no Claude Code e habilita preferências locais. A opção `--meter o200k_base` liga o contador de tokens por operação. Para conferir o Studio no terminal, use `rtkx connect --studio auto`. [Veja como exportar uma cena e configurar as fontes](GUIDE.md).

Abra uma nova sessão no cliente configurado e diga **“Conecte ao RTKX Plus”**. A IA deve consultar a ferramenta e devolver a versão, os arquivos permitidos e o estado do Studio. [Instruções para a IA](AGENTS.md) · [Vídeo de conexão](https://github.com/Rogeriomatador/rtkx-plus/releases/download/v0.4.0/rtkx-connected.mp4)

O primeiro cadastro depende de acesso local ao terminal ou suporte a MCP. O servidor anuncia suas instruções ao cliente e oferece o prompt `connect-rtkx`. A IA decide quando chamar a ferramenta. Outros servidores e chats remotos não passam automaticamente pelo RTKX Plus.

## O que você pode perguntar

| Pedido | Como o RTKX Plus responde |
|---|---|
| Quem chama `step`? | `rtkx trace example.luau step` segue as chamadas pelo nome e indica as linhas. |
| Quais módulos esse arquivo importa? | `rtkx imports ui.luau` retorna cada chamada direta de require com o número da linha. |
| Quantos objetos usam cada material e quantas faces avaliadas têm? | A consulta `group` agrupa por `materials` e `evaluated.faces` e preserva as posições de cada objeto. |
| Essa resposta mudou? | Repita a consulta na fonte com o recibo anterior. Se os resultados forem iguais, só volta a confirmação com o ID atual. |
| Dá para reutilizar o trecho que li? | A busca em lote verifica se o intervalo pertence à mesma captura e transmite só as linhas que faltam. |
| Como testar partículas, UI ou malha? | `rtkx guide "roblox vfx"` encontra orientações curtas com fonte e uma forma de conferir o resultado. |

O grafo usa nomes e sintaxe. Confirme as linhas originais antes de editar. Os servidores guardam até seis capturas em memória. O aprendizado por votos é local e opcional. Consulte [limites, remoção e privacidade](GUIDE.md).

## Onde economizou tokens

![Em quatro perguntas, 44.120 tokens integrais e 1.236 no RTKX Plus](docs/benchmark.svg)

Em quatro perguntas específicas, a leitura seletiva consumiu **97,2% menos** que enviar as quatro fontes inteiras. Ao comparar seis tarefas idênticas de leitura exata, incluindo o Studio, a versão compacta 0.4 usou **3.378 tokens** contra 3.571 na 0.3 e 4.670 na 0.2. A economia sobre a 0.3 foi **5,4%**. Os resultados medem o contexto dessas consultas. O [painel](https://rogeriomatador.github.io/rtkx-plus/) também mostra o custo quando a IA pede tudo depois.

![Saídas do RTK original e do RTKX Plus em um arquivo Luau](docs/terminal.svg)

[Como reproduzir](RESULTS.md) · [Medição MCP](docs/data/benchmark.json) · [Medição dos comandos](docs/data/native.json) · [Histórico](MEASUREMENTS.md)

## Comunidade

![Uso declarado, downloads, estrelas, forks e colaboradores](docs/community.svg)

[**Uso o RTKX Plus · registrar com 👍**](https://github.com/Rogeriomatador/rtkx-plus/issues/1)　·　[Propor um guia](COMMUNITY.md)　·　[Pessoas que contribuíram](docs/contributors.md)

A atualização diária usa dados públicos do GitHub. As instalações não enviam estatísticas. Gere uma prévia de proposta com `rtkx contribute ficha.json`. A opção `--submit` cria uma issue pública, sujeita a revisão antes de entrar na biblioteca.

Projeto de [Rogeriomatador](https://github.com/Rogeriomatador) e RTKX Contributors · [Apache 2.0](LICENSE) · [Créditos ao time do RTK, Graphify, Tree-sitter e demais projetos](CREDITS.md).
