# RTKX Plus 0.8.0

Versão final local de 30/12/2026. Integra a beta.8 e o trabalho Efficiency V3.1. A versão global e o repositório remoto permanecem independentes.

## Uso no Windows

Extraia a pasta inteira do ZIP antes de abrir. É necessário ter Node.js 24 ou superior no PATH. A edição portátil inclui as dependências. Abra VERIFICAR.cmd para testar com dados fictícios. Para usar os comandos abaixo no PowerShell, abra o terminal na pasta extraída.

    .\RTKX.cmd --version
    .\RTKX.cmd codex-check
    .\RTKX.cmd codex-waste
    .\RTKX.cmd codex-cost

Os dois últimos comandos analisam a sessão local mais recente. Para escolher outra, acrescente --session ID. O relatório distingue leitura, busca, repetição exata, resposta alterada e possível sobreposição. Mensagens de erro e resultados incompletos pedem revisão. Uma sobreposição pode ser apenas um cabeçalho comum. As contagens de texto são estimativas e a exposição em bytes é apenas um indicador de prioridade.

## Ativação por projeto

Depois de extrair no destino definitivo, use um diretório novo para a revisão. Substitua o caminho pelo da raiz do projeto autorizado.

    .\RTKX.cmd codex-prepare --project "C:\MeuProjeto" --out ".\revisao"

Confira config.toml e hooks.json. Mescle apenas as entradas desejadas nas configurações do projeto. Preserve os demais servidores e hooks. Caso já exista um servidor rtkx, atualize sua entrada sem criar outra. O perfil sugerido inclui ajustes de compactação e simultaneidade que podem ser omitidos. Para Roblox, inclua --studio ao gerar a revisão. Confira a confiança dos hooks no Codex. Para reverter, restaure as entradas anteriores. Mover a instalação exige atualizar os caminhos.

Os limites sugeridos são de 1.200 tokens por página. Para desligar um deles, remova ou zere RTKX_CODEX_SEARCH_BUDGET, RTKX_CODEX_RECALL_BUDGET ou RTKX_CODEX_OVERVIEW_BUDGET na configuração do servidor correspondente. Resultados explícitos em rows e raw continuam disponíveis. Abrir todas as páginas pode custar mais do que uma leitura integral.

## Como ampliar uma leitura

Com o mesmo id de snapshot e as linhas 20 a 40 ainda disponíveis no contexto, peça as linhas 15 a 50.

    {"op":"recall","format":"page","id":"ID","start":15,"end":50,"prior":"20-40"}

A resposta pode conter text ou reused e ranges. Ordene as partes pelo número de linha e concatene sem separador. Confira complete, nextStart e requestedEnd. Se faltar o conteúdo anterior, omita prior. Use capture para conferir a revisão atual antes de editar. Cada snapshot de linhas guarda até 32 recibos de intervalos de recall em memória.

## Comparação

    .\RTKX.cmd codex-compare --before ID_A --after ID_B

Use duas sessões concluídas com a mesma tarefa, revisão, modelo, esforço e critérios de qualidade. O comparador verifica o último turno e informa os motivos de rejeição em reasons. A equivalência das tarefas precisa de verificação humana. O teste local executa MCP por stdio e chama o programa de aviso em um processo separado. Ele não inicia inferência nem confirma o disparo pelo cliente Codex. Nenhum percentual do teste é uma promessa de economia da cota da conta.
