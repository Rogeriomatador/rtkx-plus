# RTKX Plus 0.7.0-beta.12

Prévia experimental para testes locais. A versão estável continua na 0.6.0.

### Sessão contínua

- Depois de “Conecte ao RTKX Plus”, a IA segue usando o RTKX nas mensagens seguintes, depois de `/compact` e nos subagentes. Veja o [guia](GUIDE.md#sessão-contínua).
- `rtkx install` liga um aviso opcional no Claude Code para leituras grandes feitas sem o RTKX. `rtkx hook off` desliga.
- Teste com o seu Claude: `node research/session/trial.cjs --yes` no checkout. Ele gasta tokens da sua conta.

### Criar habilidades

- De uma imagem ou de uma ideia para o efeito e os scripts, em Roblox e Godot 4, com peças feitas no Blender. Comece pelos nove exemplos. Veja o [guia](GUIDE.md#criar-habilidades).
- Golpes finais com câmera, efeitos de tela e um lugar próprio. Exemplo: `eclipse-cut`.
- Testado no Windows com Blender 5.3, Godot 4.7.2 e Roblox Studio (um jogador, malhas refeitas a partir do FBX). **Importador de FBX do Studio, vários jogadores, Linux, macOS e celular: não testados.**

### Cofre

- Notas, pessoas, conversas e decisões que você vê no painel e a IA consulta por trechos. Veja o [guia](GUIDE.md#cofre).

### Godot e Studio

- Scripts, cenas e recursos do Godot 4 com busca por nome. Veja o [guia](GUIDE.md#godot-4).
- Leituras de busca e console do Studio pelo RTKX, com `--root auto` para acompanhar o projeto aberto.

### Painel 3D

- Painel 3D com carro esportivo, transições entre modelos, passeio automático e controles responsivos.
- Modo econômico opcional em Configurações. Limita a resolução do canvas e reduz a frequência de desenho entre interações.

### O que testar

- Localize até oito termos em uma busca. Use `--include` e `--exclude` para ler só os arquivos relevantes.
- Comece com `--stamp new` e reutilize o selo com `--offset` para detectar mudanças entre páginas. A verificação lê todo o escopo até os limites de varredura.
- Conte linhas e arquivos com `--count` ou `countOnly:true`, sem receber o texto das linhas.
- Compare respostas com e sem orçamento e confira os totais em `connect` com `usage:true`. As [medições](RESULTS.md) separam o tempo de leitura do tempo de escolha da resposta.

### Teste no checkout com Node 24 ou superior

~~~sh
npm ci --ignore-scripts
node rtkx.cjs --version
node rtkx.cjs project-find . projectFind 10 350 --or fitSearch --include "*.cjs" --exclude "*.test.cjs" --stamp new
node rtkx.cjs connect --tools compact --root .
npm test
node rtkx.cjs token-bench --brief
npm run bench:search
npm pack --ignore-scripts
~~~

Para testar o arquivo de distribuição em uma pasta vazia, copie o pacote para ela e execute

~~~sh
npm install --ignore-scripts --no-save ./rtkx-plus-local-0.7.0-beta.12.tgz
node node_modules/rtkx-plus-local/rtkx.cjs --version
~~~

O terminal e o MCP aceitam as consultas anteriores. Consulte o [guia de busca](GUIDE.md#busca-no-projeto) para a paginação. Servidores MCP externos podem produzir efeitos reais e exigem autorização explícita para cada ação. A prévia mantém a execução local e a participação voluntária nos benchmarks.
