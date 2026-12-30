# RTKX Plus 0.8.0 beta

## Godot 4

O RTKX lê os arquivos de texto do projeto no disco. Ele não se conecta ao editor aberto, então salve as cenas antes. Funciona com `.gd`, `.tscn`, `.tres` e `project.godot`.

~~~jsonl
{"op":"capture","file":"player.gd","view":"auto"}
{"op":"capture","file":"player.gd","view":"auto","query":"take_damage"}
{"op":"capture","file":"main.tscn","view":"auto"}
{"op":"capture","file":"main.tscn","view":"auto","query":"Enemy2/Shape"}
{"op":"capture","file":"main.tscn","view":"group","fields":["type","parent"]}
{"op":"capture","file":"main.tscn","view":"graph","query":"_on_died"}
~~~

- Nomes repetidos são recusados com a lista de nomes completos, como `Inner.run`. Scripts incompletos também são recusados.
- Nos registros, `row` é a linha do arquivo, e os valores ficam como escritos na cena. Comentários não aparecem nos registros. Use recall raw para o original.
- A análise lê o texto. Nós, sinais e chamadas criados em tempo de execução ficam de fora.
- Cenas pequenas voltam inteiras, pois compactá-las custaria mais.
- Para medir o seu projeto: `node scripts/godot-bench.cjs PASTA`. O resultado contém só totais.

## Criar mapas e objetos

Peça no chat, com a foto ou só com palavras: “faz uma espada igual a esta”, “uma vila medieval com rio”. A skill `rtkx-make` faz a IA seguir estes passos:

~~~text
rtkx make plan "espada lendária"        tudo o que a IA lê antes de começar
rtkx make photo espada.jpg --tall 7     mede a foto (altura em studs)
rtkx make draw espada.js                desenha e compara com a foto
rtkx make fit espada.js                 o computador ajusta números e cores
rtkx make build espada.js               script do Roblox e os modelos lisos
rtkx make studio espada.js              envia ao Studio aberto, só quando você pedir
rtkx make compare castelo.js            fotografa o Studio aberto e diz onde difere da foto
rtkx make live --open                   página que mostra o modelo sendo montado
~~~

A receita é um arquivo curto que você pode guardar e mudar. Este é um exemplo completo:

~~~js
title('Praça')
look('golden')
land({size:[160,120],h:(x,z)=>noise(x/20,z/20)*3})
path({pts:[[0,50],[0,0]],w:8})
fountain({at:[0,-8]})
for(const x of [-28,28])house({at:[x,-20],turn:-x/2,style:'timber',floors:2,chimney:1})
scatter({n:30,area:[150,110],gap:8},(x,z)=>tree({at:[x,z],h:rand(12,20)}))
~~~

`rtkx make` lista a linguagem, e `rtkx make kit house tree` mostra as opções de cada peça. Há exemplos em `make/examples`.

- **Folhas, telhas e entalhes de verdade no Roblox:** importe `NOME.models.gltf` uma vez pelo 3D Importer e rode o script de novo. Ele copia os modelos em vez de montar com peças. Sem a importação, o mapa também funciona, só com peças nativas.
- **Sem importar nada:** `--mesh` gera scripts que criam os modelos dentro do Studio, para ver na hora. O Roblox trata esses modelos como temporários, então para guardar o mapa importe o arquivo `.gltf`.
- **Peças que se encaixam:** um anel feito de blocos fecha sozinho, folgas pequenas somem, duas faces no mesmo plano são separadas para não piscar, e uma árvore ou banco dentro de uma casa sai para o lado. O que só a receita resolve aparece em uma linha com `!`, como `Poste: wood box is 4.1 away from the rest`. Sem problema, nenhuma linha.
- **Estilo:** `look({style:'real'})` é o normal, com a superfície própria de cada material. `'lowpoly'` tem faces grandes, e `'blocks'` usa só peças simples do Roblox.
- **Peso com limite:** acima de 380 mil triângulos (500 mil quando há foto, 150 mil com `--phone`), folhas e pedras ficam mais simples até caber. Nada sai do lugar. Se paredes e telhados já pesam mais que isso, o mapa passa do limite.
- **Grama e grãos:** tufos, pedrinhas e folhas soltas aparecem sozinhos no chão. `look({small:0})` tira. No Roblox, os tufos de grama são peças próprias do modelo.
- **Celular fraco:** `--phone` usa bem menos folhas. O comando diz quantas peças, triângulos e desenhos o modelo pesa.
- **Relevo com uma palavra:** `hill`, `crater`, `lake` e `river` cortam o chão feito com `land`. No Roblox, o chão, a margem, a espuma e a água são peças do próprio modelo, sem o Terrain do jogo: poucas no plano, mais nas curvas e sob os objetos. A borda do mapa desce em rampa. As ondas se movem com **Allow Mesh / Image APIs** ligado no jogo, e o personagem nada onde há mais de 3 studs de fundo. O script `Living water` cuida disso; apague-o para tirar.
- **No Roblox muda um pouco:** cada material usa a imagem do próprio Roblox, parecida com a do desenho. O reflexo e a espuma da água são os do jogo, e o tom de cada folha pode não aparecer.
- **Blender e outros programas:** `--gltf` gera a cena inteira com as texturas.
- **Terreno e luz** do lugar só mudam com `--terrain` e `--light`. Com `--terrain`, chão e água passam a ser o Terrain e a água do Roblox e escrevem por cima do que houver.
- **Fotos:** PNG ou JPEG de até 120 milhões de pontos. WebP, GIF e HEIC precisam ser salvos em um desses formatos antes.
- O recorte da foto errou? `--add x,y,x,y,x,y` marca o que é objeto e `--drop` o que é fundo, em pixels.
- A receita roda sem acesso à rede, a programas e à gravação de arquivos, e lê apenas a própria pasta.

## Scripts do jogo

~~~json
{"op":"studio"}
{"op":"studio","view":"check"}
{"op":"studio","view":"check","query":"Loja"}
~~~

A primeira chamada mostra todos os scripts em uma página, com funções, requires e remotes. A segunda aponta só o que vai falhar. Para arquivos do disco: `rtkx luau PASTA` e `rtkx luau PASTA --mapa`.

O revisor não executa o código. Ele não encontra erro de regra do jogo, e um script sem avisos ainda precisa ser testado.

### Pedir pouco e receber um script bom

~~~text
rtkx script plan "espada com rastro azul"   o que um script excelente tem, e os blocos prontos para isso
rtkx script add Combat                      põe o bloco no projeto (Rojo ou pasta), com o que ele precisa
rtkx script studio Combat                   o mesmo no Studio aberto, só quando você pedir
rtkx script show Water                      o manual de um bloco
~~~

Os blocos são módulos em Luau, em `ReplicatedStorage.Blocks`. A IA escreve só as poucas linhas que usam cada um, e o código deles não passa pelo chat.

| Bloco | O que faz |
|---|---|
| `Combat` | Arma com golpe, rastro na hora, acerto conferido no servidor, tempo de descanso, times e paredes que param o golpe |
| `Data` | Salva o progresso com novas tentativas e trava, sem gravar por cima quando o Roblox falha |
| `Round` | Lobby, contagem, partida, vencedor e recomeço |
| `Zone` | Checkpoints em ordem, lava, áreas que curam ou dão algo |
| `Net` | Mensagens entre jogador e servidor com tipo, limite e quantidade conferidos |
| `Trail` | Rastro em camadas: seda, fogo, raio, vento ou estrela |
| `Tear` | Rasgo no ar que abre, puxa poeira e fecha |
| `Water` | Água que reage a mãos, pés e barcos, com ondas, respingos e bolhas |
| `Wind` | Rajadas que passam pelo mapa e dobram as árvores |
| `Burst` | Impacto com clarão, anéis, faíscas, fumaça e pedaços do chão |

- Um bloco que você mudou não é trocado por outro.
- A superfície de `Water` que se move usa EditableMesh e precisa de **Allow Mesh / Image APIs** nas configurações do jogo. Sem isso, ficam a espuma, os anéis, os respingos e as bolhas.
- Sem ids em `animations`, o golpe usa o movimento comum de espada do Roblox. Com os seus, usa os seus.
- `Data` num lugar não publicado funciona sem salvar e avisa no console.
- **Testado** em um substituto do Studio, com cheats, falhas do DataStore, servidor que fecha e saída no meio da partida. **Não testado** no Studio real, com vários jogadores de verdade ou no celular. Para testar no seu Studio, abra um Baseplate novo e rode `node scripts/studio-test.cjs` no checkout do projeto.

## Criar habilidades

`rtkx fx` ajuda a IA a criar uma habilidade a partir de uma imagem ou de uma ideia em texto. O Blender cria as peças sem abrir a janela, e a mesma receita gera os modelos, o efeito e os scripts da habilidade para Roblox e Godot 4. O personagem também se move: a mesma receita anima o corpo inteiro. Precisa do Blender 5. Indique o programa com `--blender ARQUIVO` ou `RTKX_BLENDER`.

Instale o passo a passo para a IA com `rtkx skill --fx` e peça, por exemplo, “crie esta habilidade para a Godot” com a imagem junto, ou só a ideia: “um raio em que o personagem levanta o braço e arremessa”. Pelo terminal:

~~~text
rtkx fx plan "lança de gelo"
rtkx fx look imagem.png --out saida --box 0,0,600,500
rtkx fx new
rtkx fx new LancaDeGelo gelo.json ice-spikes
rtkx fx shots gelo.json --out saida
rtkx fx shots gelo.json --out saida --frames 12
rtkx fx shots gelo.json --out saida --video
rtkx fx build gelo.json --out saida --engine all
rtkx fx godot gelo.json --out saida --godot C:/Godot/godot_console.exe
~~~

Para comparar com a imagem, acrescente a um `shot` da receita a caixa do painel, em pixels, como `"ref": [0, 0, 600, 500]`, e use `rtkx fx shots gelo.json --out saida --ref imagem.png`.

- `plan` mostra o que decidir antes de desenhar (silhueta, camadas, cores, fases) e, para fogo, raio, gelo, vento, água, trevas, luz, terra e energia, as peças, os tempos e os erros comuns. Entende português e inglês.
- `look` mede paleta, áreas claras e recortes. `shots` com `--ref` cria `compare.png`, com a referência em cima e o resultado embaixo. Com `--frames`, cria `film.png` com o movimento inteiro, o tempo e a fase em cada quadro. `--span 0.5,1` mostra só esse trecho.
- As notas de `layout`, `tones` e `color` vão de 0 a 1 e só apontam onde olhar. Uma nota maior com aparência pior é pior.
- `new` sem nome lista os exemplos. `rtkx fx` mostra os campos da receita, e `rtkx fx shapes --out PASTA` desenha as 53 formas, com o nome em cada uma. `rtkx fx shapes bolt --out PASTA` desenha a mesma forma com as opções de número e de sim ou não mudadas.
- **Corpo inteiro:** em `body.poses`, a receita diz onde quadril, tronco, mãos e pés estão em alguns momentos. O RTKX resolve joelhos e cotovelos, faz o quadril sair antes da mão, mantém os pés plantados e avisa se a mão não alcança, se um pé escorrega ou se parte do corpo fica parada. `jolts` é o tranco que o corpo sente. `--close` mostra só o personagem.
- **Efeito preso ao corpo:** um ator pode ficar em `handR`, `chest`, `footL` e outras partes, ou ir de uma a outra com `to`. `versions` cria desenhos diferentes da mesma peça e `every` troca entre eles, para o raio nunca parecer parado.
- **Cena:** `camera` e `screen` fazem a cutscene de um golpe final: planos, cortes, lugar escuro, quadros de impacto, linhas, clarão, faixas e título. `shots --video` mostra a cena como ela fica. Só quem usa a habilidade a vê, e a mesma tecla pula. Veja `rtkx fx new MeuGolpe golpe.json eclipse-cut`.
- **Brilho e rastro:** `flow` faz a luz correr pela peça. `trail` desenha o rastro do movimento real da mão ou da lâmina. `hold` prende uma espada à mão.
- **Roblox:** o brilho que corre precisa de **Allow Mesh / Image APIs** em Experience Settings > Security, e as malhas precisam ser do dono do jogo. Sem isso, a peça aparece com o brilho parado.
- **Nada pronto de fábrica:** os exemplos ensinam o formato. Se a receita ainda tiver os movimentos, os tempos ou os desenhos de um exemplo, os comandos avisam. Peça o exemplo pelo nome se for isso que você quer.
- Exemplos: `thunder-throw` e `meteor-slam` com o corpo, `lightning-strike`, `fire-burst`, `ice-spikes`, `void-beam`, `azure-orb` e `slash`.
- `pos`, `rot`, `scale`, `alpha`, `tint`, `wipe` e `erase` aceitam tempos, como `[[0, [0,0,0]], [0.3, [1,0,0], "out"]]`. `vel` com `drag` sai rápido e freia. `stretch: true` faz um feixe alcançar o alvo real.
- `check` mostra os erros de uma vez, até 12.
- **Onde o efeito aparece:** em `path`, `cast` é a mão e `hit` é o alvo. Com os dois iguais a `[0, 0, 0]`, o efeito inteiro fica no alvo, como um raio que cai do céu.
- **Quando causa dano:** no aviso (`cues`) chamado `Damage`. Sem ele, em `Impact`, depois `Hit` ou `Strike`, `Burst` ou `Explosion`, no tremor mais forte e, por fim, no meio. O `build` mostra o tempo escolhido.
- `build` grava os modelos, os scripts e um `NOME-LEIAME.md` com os passos. A cor e a transparência ficam nos vértices, sem texturas.
- Os arquivos `Ability` já trazem tempo de espera, alcance e dano na hora do impacto. Uma parede no caminho recebe o golpe, e quem está atrás dela não sofre dano. Mude os valores no topo. Gerar de novo não os substitui e avisa se o tempo do dano ficou diferente.
- **Godot:** efeito, habilidade e corpo testados na 4.7.2, no Windows. O esqueleto precisa dos nomes do perfil Humanoid, do Mixamo ou de ossos terminados em `.L` e `.R`. **Roblox:** efeito, corpo em R15 e R6, golpe e dano testados no Studio, em um lugar de teste com um jogador. **Não testado:** importar o FBX pelo importador, vários jogadores, avatares com proporções diferentes e celular. Teste longe do seu jogo principal.
- No Roblox, a importação do arquivo `-pieces.fbx` é manual e envia as malhas para a sua conta. O brilho não fica igual ao do Blender, porque malhas do Roblox não têm mistura aditiva.
- No Roblox, a animação roda por código (`FxBody`), sem enviar animação para a sua conta. No R6, braços e pernas não dobram.
- Modelos de personagem, dedos, rosto, texto e sons ficam de fora.

### Raiz automática

`--root auto` usa a pasta do projeto informada pelo cliente (`CLAUDE_PROJECT_DIR`) ou a pasta de trabalho do servidor. Assim um único cadastro acompanha cada projeto aberto. Isso autoriza a leitura de qualquer projeto em que você abrir uma sessão. Para restringir, mantenha `--root PASTA`.

## Painel pessoal

Na raiz do checkout com Node 24+, execute o comando abaixo e abra o endereço local impresso. Encerre com Ctrl+C.

~~~sh
node rtkx.cjs dashboard local
~~~

Use o mesmo perfil no servidor MCP desta versão com `--memory local --meter o200k_base`. Mantenha os parâmetros de acesso já autorizados. Para separar perfis troque local em ambos os comandos. O painel lê somente a base desse perfil. A separação é por arquivo e conta do sistema, sem autenticação entre pessoas que usam a mesma conta. Mantenha o endereço privado.

A página consulta os totais a cada três segundos enquanto visível. Desde que abri calcula a variação dos contadores desde a primeira leitura da aba, mesmo com servidores antigos. Os períodos por dia usam UTC e dependem das novas chamadas com medição. Dados anteriores aparecem no acumulado sem categoria. O grafo liga o consumo a pedidos, respostas, chamadas e fontes. Selecione uma operação para ver os modos. Exportar JSON salva o recorte selecionado, incluindo nome do perfil.

Na aba Universo, escolha Galáxia, Esfera de energia, Cérebro neural, Esqueleto, Corpo humano ou DNA. O botão + ao lado dos modelos oferece um exemplo e um pedido para usar em uma IA externa. Gerar o JSON na IA pode consumir os tokens dela. O desenho e a importação funcionam localmente. O modelo dura até recarregar a aba. O formato aceita version 1 e paths com até 120 linhas de dois ou mais pontos [x,y,z], cada coordenada entre -1 e 1. Limites de 3.000 pontos e 128 KiB. A animação é ilustrativa e as formas anatômicas são estilizadas.

Para preparar contexto, selecione uma nota e clique em Preparar contexto para IA. Escolha até três níveis de links e, opcionalmente, vínculos de volta. Um termo literal prioriza títulos e depois corpos de notas. A seleção começa na nota principal, evita ciclos e inclui notas inteiras que couberem no orçamento. Confira as omitidas. A cópia é manual e não altera chamadas MCP. A comparação usa todas as notas em Markdown, sem mensagens do modelo. Em um teste sintético com 12 notas, priorizar SQLite preservou o dia do backup usando 28 de 225 tokens. Sem prioridade, o mesmo teto de 51 tokens deixou essa informação de fora. Reproduza com node --test dashboard.test.cjs.

Alterne entre Universo, Grafo e Consumo. Arraste o fundo para girar em 3D. Use Alt para rolar a câmera, Shift ou botão direito para deslocar. A roda aproxima o ponto sob o cursor. Um clique duplo centraliza e amplia. No toque use um dedo para girar e dois para mover, aproximar e torcer. Recentrar restaura a orientação. Ao girar manualmente, a rotação automática é desativada até reativá-la nas opções ou recentrar. Na aba Grafo, arraste os nós. Selecione um nó e use Ver grafo local para isolar seus vizinhos. Esc retorna ao grafo completo. A poeira estelar é decorativa. Os pontos de chamadas vêm das contagens agregadas e representam lotes acima de 480 chamadas.

Use Ctrl+K para buscar e os botões laterais para criar notas ou uma nota diária UTC. Escreva [[Título]] e #tag para ligar notas. Links ainda sem destino aparecem em Pendentes. O painel lista nomes de pastas locais de ~/.claude/skills e ~/.codex/skills com SKILL.md. Em Consumo, a lista Onde os tokens vão ordena as operações por tokens; `rtkx savings` mostra o mesmo no terminal. A lista não cobre plugins nem demonstra execução. As notas ficam no cofre, separadas do SQLite e da exportação de métricas. Elas persistem após forget-profile. Não inclua segredos nas notas.

O serviço escuta apenas em 127.0.0.1. A tabela diária contém contagens por dia, operação e modo, sem nomes de arquivos ou consultas. O comando forget-profile também remove essas contagens. O saldo de fontes menos pedidos e respostas é uma referência local, sujeita a recapturas. A fatura e a conversa inteira ficam fora do cálculo.

## Cofre

O cofre guarda notas, pessoas, conversas e decisões em `~/.rtkx/vault-PERFIL`, um arquivo Markdown por nota. Abra essa pasta no Obsidian se quiser. Na aba Cofre do painel você lê, busca, edita e importa conversas (exportação .txt do WhatsApp sem mídia ou linhas `Nome: mensagem`, até 2 MiB). Os participantes viram páginas de pessoa ligadas à conversa.

~~~jsonl
{"op":"vault","query":"prazo combinado com a Ana"}
{"op":"vault","title":"Lançamento","start":40,"end":60}
{"op":"vault","note":{"title":"Motor do jogo","type":"decisao","text":"Usar Godot 4.","files":["project.godot"]}}
{"op":"vault","note":{"title":"Motor do jogo","text":"Confirmado em maio.","append":true}}
~~~

A busca é por palavras, sem acentos, com tolerância a sufixos e a um erro de letra. Entende alguns sinônimos de jogos em português e inglês, como efeito e vfx, com peso menor que a palavra exata. Para outros assuntos, a IA pode enviar uma lista em `query`, como `["carro","automóvel"]`. O cofre é um por perfil e vale para todos os projetos. O texto fica no computador, mas os trechos que a IA consulta entram na conversa com ela. Guarde conversas de outras pessoas com o consentimento delas. A detecção de senhas é parcial. As consultas ao cofre contam como gasto e não somam economia no painel.

## Leitura adaptativa

No checkout use Node 24+ e substitua rtkx por node rtkx.cjs. Cada linha abaixo representa uma chamada independente do MCP compacto. Troque ID pelo identificador da primeira captura.

~~~jsonl
{"op":"capture","file":"example.luau","view":"ranges","query":"1:3,7,18:20"}
{"op":"capture","file":"example.luau","view":"ranges","query":"1:3,7,18:20","since":"ID"}
{"op":"recall","id":"ID","format":"ranges","query":"1:3,7"}
{"op":"capture","file":"jobs.jsonl","view":"records","budgetTokens":400}
{"op":"project_find","query":"return","view":"auto","budgetTokens":200}
~~~

- Para uma linha use recall com start. Para vários trechos use ranges. Aceita até 32 intervalos inclusivos a partir de 1, ordena e une intervalos adjacentes ou sobrepostos. Cada item contém início, fim e texto. Acima de 64 KiB divida o pedido.
- Em capture ou studio, repita a vista com since e o id anterior. Mantenha a resposta anterior disponível. Se viewUnchanged for verdadeiro, reutilize apenas aquela vista. sourceChanged indica alteração na fonte. Guarde o novo id. Sem vista, since continua devolvendo diferenças. Não combine since com prior. Cada captura guarda até 32 assinaturas de vistas.
- Use rtkx records dados.jsonl 100 0 --budget 400 ou --fields nome,mesh.faces. O orçamento de 64 a 32.768 tokens inclui metadados e exige páginas sem seleção de campos. A página diminui pela metade até caber. Siga next como offset. A posição de um objeto JSON pode diferir da linha física. Para a fonte use recall raw. Números imprecisos e chaves duplicadas interrompem a conversão.
- Nas páginas, keys nomeia as colunas de cells. Em columns, start e step geram progressões. first conserva a largura inicial de dígitos. cycle se repete, except substitui posições e codes indexa dict a partir de zero. nested agrupa objetos e items separa componentes de vetores até três níveis. nonNull e present marcam posições a partir de 1. O módulo auto.cjs exporta unpack para páginas geradas localmente.
- Em project-find use --auto para permitir spans. Some dir ao caminho de cada grupo. Cada linha traz início, texto ou índice de texts a partir de zero e fim inclusivo opcional. Não combine com --count. Confira nextOffset e complete.
- Para resultados MCP de texto use rtkx result-compact entrada.json --auto e rtkx result-expand pacote.json --exact. No MCP use view packed. Guarde os bytes sem recodificação pelo terminal. O formato v2 permite ciclos e colunas. Erros e conteúdo estruturado passam intactos.
- Com --meter o200k_base, usage.netTokens inclui saldos negativos. Conta fontes capturadas menos pedidos e respostas. Recapturas contam de novo. Os totais searchBudget, searchAdaptive e viewReuse podem se sobrepor. Evite somá-los.
- Instale a skill opcional com rtkx skill --bench PASTA. Execute rtkx token-bench --brief para um resumo local.

## Seleção automática

~~~sh
rtkx auto example.luau step
rtkx auto cena.json
~~~

No MCP, a mesma opção funciona com `capture`, `studio` e `search`.

~~~json
{"op":"capture","file":"cena.json","view":"auto"}
{"op":"studio","source":"script_read","params":{"studio_id":"ID","target_file":"game.ReplicatedStorage.Hud"},"view":"auto","query":"Hud.update"}
{"op":"search","id":"ID","view":"auto","fields":["materials","evaluated.faces"]}
~~~

O modo auto seleciona Digest em .log, texto em arquivos curtos e outline em código. Com `query`, devolve a definição com esse nome em qualquer linguagem do outline. Sem `file` e com `--root`, procura no projeto. Aceita até 8 nomes e `Classe.metodo`. Se houver várias, as curtas voltam juntas e as longas viram uma lista com as linhas. `~` indica fim estimado. Não há parser completo: confira o trecho antes de editar. Com --memory, a tabela local guarda até 512 intervalos de linhas e chaves HMAC da fonte, nome e conteúdo. A validade é de 30 dias. Uma alteração no conteúdo invalida o intervalo. O ganho do cache é evitar nova análise sintática. Não elimina a leitura da fonte. Use forget-profile para limpar os dados.

Em relatórios e árvores, campos explícitos acionam group. Sem campos, recebemos records ou columns, o que custar menos entre os candidatos. Com --meter o200k_base o servidor compara tokens para candidatos de até 64 KiB. Sem medidor usa bytes. Cada página tem até 1.000 registros. Use next como offset até acabar e confira warning e header. Cada posição começa em 1 dentro da página. Some offset para recall. Para o texto exato use recall com format raw. A verificação preserva os valores JSON e a ordem dos registros, não a formatação textual.

Em columns, constant indica valor comum, values traz a sequência e byRow associa intervalos a valores. present diferencia ausência de null. runs intercala nomes literais e séries [prefixo, primeiros dígitos, quantidade] com zeros à esquerda. Em fullPath, concatene prefix e name. fromPath recupera o penúltimo segmento delimitado por pontos. O servidor reconstrói a página e confere os campos antes de responder. Veja unpack em auto.cjs. A validação pode rejeitar números de precisão duvidosa. Nesse caso use o original.

O Digest agrupa linhas comuns por semelhança e mantém por inteiro cada diagnóstico detectado. A detecção é heurística. Para investigar falhas e testes, preserve sempre as saídas originais.

Encontre um objeto no Blender, leia uma função no Studio ou consulte vários trechos de um arquivo em uma chamada. [Medições, exemplos e limites](RESULTS.md) · [Como contribuir](COMMUNITY.md)

### Primeira conexão

Instale Node.js 24 ou superior. No Windows, se necessário use npm.cmd e rtkx.cmd.

~~~sh
npm install -g --ignore-scripts https://github.com/Rogeriomatador/rtkx-plus/releases/download/v0.7.0/rtkx-plus-local-0.7.0.tgz
rtkx connect
rtkx guide "roblox ui celular"
~~~

O teste abre um cliente e um servidor temporários, negocia MCP, lista as ferramentas e consulta a conexão. Para ligar o Roblox Studio no Windows, abra o projeto, habilite o MCP oficial e teste `rtkx connect --studio auto`. O modo auto procura o executável citado pelo lançador oficial local. Se não encontrar, use `--studio "caminho/StudioMCP.exe"`. Forneça somente o executável oficial confiável.

### Sessão contínua

Até a beta.10, a IA podia conectar em uma mensagem e voltar às leituras comuns na seguinte. O Claude Code escondia a ferramenta atrás de uma busca, a resposta da conexão não dizia para continuar, e os subagentes não recebiam instrução nenhuma. Desde a beta.12:

- A ferramenta entra no contexto junto com a sessão e continua lá depois de `/compact` e nos subagentes. São cerca de 400 tokens por sessão. Para voltar ao modo escondido, use `"alwaysLoad": false` na entrada `rtkx` do cliente (Claude Code 2.1.287 ou superior).
- A resposta do `connect` traz o campo `session`, com a regra para as próximas mensagens.
- `rtkx install` liga um aviso no Claude Code. Quando a IA lê inteiro, sem o RTKX, um arquivo de código, log ou JSON com 6 KiB ou mais, ela recebe uma linha com o custo estimado e a chamada equivalente. O aviso aparece na 1ª, 2ª, 4ª, 8ª leitura, e assim por diante, para não gastar o que quer economizar.

O aviso não bloqueia, não altera e não esconde nada. Ele roda depois da leitura, por cerca de 30 ms no computador de teste, e fica em silêncio se algo falhar. Guarda em `~/.rtkx/native-reads.json` só totais por dia e um contador por sessão, sem nomes de arquivos.

| Comando | O que faz |
|---|---|
| `rtkx hook` | Mostra se o aviso está ligado e quantas leituras grandes passaram por fora nos últimos 7 dias |
| `rtkx hook off` | Desliga. `on` religa |
| `rtkx install --no-hook` | Cadastra sem o aviso |

## Custo real da conversa

~~~sh
rtkx cost               a última conversa desta pasta, ou a mais nova do computador
rtkx cost --days 7      todas as conversas dos últimos 7 dias
rtkx cost --json        os mesmos números para outro programa
~~~

O comando lê os arquivos que o Claude Code guarda em `~/.claude/projects`. Mostra só números, nomes de ferramentas, de plugins e de scripts pedidos mais de uma vez. Nada é enviado.

| Linha | O que é |
|---|---|
| novos | Tokens que entraram na conversa pela primeira vez, e de novo depois de cada resumo |
| relidos do cache | A conversa toda é relida a cada passo. Cada token relido custa de 2,5% a 10% de um novo, conforme o modelo |
| Peso de cada parte | Quanto cada coisa custou, com o [preço de cada tipo de token](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) |
| Abriu com | O que já estava na conversa antes do primeiro passo: instruções, skills, conectores e ferramentas |

Para pesar menos: deixe a abertura mais leve com `rtkx slim`, comece uma conversa nova para um assunto novo e peça funções pelo nome em vez do script inteiro. É uma estimativa local, não a fatura nem o limite do plano.

### Trabalho longo sem reler a conversa

Cada passo de uma conversa relê tudo o que já está nela. No Claude Code, o `rtkx install` deixa três ajudantes prontos, e a IA principal os chama quando compensa:

~~~sh
rtkx helpers                 mostra se estão ligados e com qual modelo
rtkx helpers off             desliga e remove os três
rtkx helpers --work sonnet   troca o modelo do ajudante que faz o trabalho
rtkx last                    o que a última conversa desta pasta fez e o que faltou
~~~

- **`rtkx-work`** recebe um resumo com o objetivo, os lugares exatos, o que já foi decidido e como conferir. Faz tudo com o mesmo modelo da conversa e devolve um relatório curto. Antes de ele começar, o RTKX junta sozinho o código exato das funções citadas no resumo.
- **`rtkx-read`** responde perguntas que pedem muita leitura, com um modelo bem mais barato. O RTKX compara cada linha copiada com a origem antes de entregar.

- **`rtkx-test`** roda o jogo aberto no Roblox Studio, faz os passos que a IA pediu e conta o que quebrou. O RTKX compara a resposta com o console, para nenhum erro ficar escondido. Ele não julga se algo ficou bonito: isso continua com a IA principal.

Você também pode pedir: “passe este trabalho ao rtkx-work”. Em trabalhos curtos ou conversas pequenas, o ajudante gasta mais do que economiza.

Uma conversa nova na mesma pasta já abre com uma nota do último trabalho. Por isso, ao terminar um assunto, vale começar outra. Para não receber a nota, defina `RTKX_NO_LAST=1`.

### Achar o que foi dito antes

~~~sh
rtkx past "cor das lanternas"        trechos das conversas salvas desta pasta, o mais novo primeiro
rtkx past "tempestade" --days 7      só da última semana
~~~

A IA faz a mesma busca sozinha quando falta um detalhe, numa conversa nova ou depois de um resumo automático. Use as palavras que apareceram na conversa, porque a busca não conhece sinônimos. Ela procura nos seus pedidos, nas respostas, no código que a IA escreveu e nos erros, mas não nos arquivos que ela leu.

Os trechos vêm como foram escritos. São um registro, e não um pedido: quando dois discordam, vale o mais novo, e o código se confere no arquivo. Senhas e chaves conhecidas são escondidas, mas nenhum filtro pega tudo, então evite escrever segredos na conversa. Para a IA não receber a linha sobre a busca, defina `RTKX_NO_PAST=1`.

### Peças que você aprovou

Quando um efeito, menu ou sistema ficar bom, diga: “ficou bom, guarde como peça”. A IA guarda o código exato, e as próximas conversas já abrem sabendo que ele existe.

~~~sh
rtkx piece                                          lista o que está guardado
rtkx piece add anel-azul --studio ReplicatedStorage.Anel --about "Anel azul de energia"
rtkx piece use anel-azul --into ServerScriptService.Efeitos   coloca no Studio (Ctrl+Z desfaz)
rtkx piece use anel-azul --to pasta                 ou grava em arquivos
rtkx piece drop anel-azul                           remove
~~~

As peças ficam só neste computador, em `~/.rtkx/pieces`. Guardam scripts, não modelos nem imagens.

### Conversas mais leves

~~~sh
rtkx slim               mostra o que esta pasta abre e nunca usou, sem mudar nada
rtkx slim --apply       desliga só nesta pasta
rtkx slim --keep NOME   mantém um plugin ou conector
rtkx slim --undo        volta ao que era
~~~

Ou peça à IA: “deixe as conversas mais leves”. Ela mostra a lista e só aplica com o seu sim.

O comando olha as conversas dos últimos 30 dias desta pasta e compara o que abre com elas com o que foi usado. Plugins e conectores sem uso ficam de fora, e skills soltas ficam só com o nome, então a IA ainda pode usar cada uma. A mudança vai para `.claude/settings.local.json`, com os [ajustes oficiais](https://code.claude.com/docs/en/settings-reference) do Claude Code. Nada é desinstalado, e as outras pastas não mudam. Vale a partir da próxima conversa, e a IA recebe uma linha com o que ficou de fora, para avisar se você pedir algo dali.

No aplicativo do Claude, as ferramentas dos conectores saem, mas o texto de instruções de cada um continua. Para tirar também esse texto, desligue o conector na lista do aplicativo.

Num teste com o Claude Code de verdade e um servidor de mentira, com 93 skills, três plugins e quatro conectores, o primeiro pedido caiu de 21.613 para 11.492 tokens. Para repetir, no checkout do projeto: `node research/session/opening.cjs`.

### Imagens

Quando a IA olha um render, uma captura de cena do Studio ou uma imagem recém-criada, o RTKX tira a borda lisa e escolhe o tamanho pelo detalhe. Uma cena de 1400 x 700 cai de 1.250 para 722 tokens. Imagens com letras pequenas não encolhem, e arte em pixel encolhe sem perder nenhum quadradinho. Se só um pedaço mudou desde a última imagem, vem só o pedaço. Se nada mudou, vem uma linha. A imagem inteira continua no computador, e a IA pode abrir de novo para ver tudo.

No Blender, a imagem já chega junto com a resposta do render. Isso evita um passo, e cada passo relê a conversa toda.

A tela em que a IA clica, no Studio ou no navegador, não muda, porque os pontos do clique saem dela.

Com o aviso ligado, uma conversa que já abre com mais de 80 mil tokens mostra uma linha para você, no máximo uma vez por dia. Quando a conversa passa de 250 mil tokens, outra linha, uma vez por conversa, lembra que um assunto novo gasta menos numa conversa nova. Essas linhas não entram no contexto da IA. `rtkx hook off` desliga os avisos e o ajuste das imagens.
| `rtkx uninstall` | Remove o cadastro, o aviso e a skill que não foi modificada |

O aviso precisa do Claude Code 2.1.139 ou superior. No Codex e no Cursor valem as instruções do servidor e a resposta do `connect`, sem o aviso. A decisão de chamar a ferramenta continua sendo da IA.

Se o Claude Code pedir permissão para a ferramenta `rtkx`, escolha a opção de não perguntar de novo. Recusar, ou deixar o pedido parado, leva a IA de volta às leituras comuns.

Para conferir o que chega à IA em cada momento, sem conta e sem custo, rode `node research/session/wire.cjs` no checkout. Para medir com o seu Claude, `node research/session/trial.cjs --yes`, que gasta tokens da sua conta.

### Usar em outras IAs

Para registrar uma entrada de usuário com a CLI oficial instalada, escolha `rtkx setup codex` ou `rtkx setup claude`. A chamada usa o modo compacto. Acrescente `--studio auto` no Windows ou arquivos específicos via `--file`. O cadastro usa o nome rtkx e pode atualizar uma entrada existente. Inclua todas as fontes que pretende manter. Abra uma nova sessão depois de cadastrar. Veja as instruções de [Claude Code](https://code.claude.com/docs/en/mcp) e [Codex](https://developers.openai.com/codex/mcp/).

Gere JSON com os caminhos absolutos da máquina. Use a combinação de fontes que desejar. Sem arquivos ou Studio, a biblioteca de orientações permanece disponível.

~~~sh
rtkx config --tools compact
rtkx config --tools compact --studio auto --memory projeto
rtkx config --tools compact --file "ui.luau" --file "cena.json"
~~~

Adicione a entrada rtkx ao mcpServers do cliente ou use os campos command e args no cadastro de servidor MCP stdio. O comando config só imprime a configuração. Abra uma nova sessão e envie o pedido abaixo.

> Conecte ao RTKX Plus. Chame connect ou use op connect no modo compacto. Mostre a versão e confirme separadamente quantas sessões do Studio responderam. Se eu pedir o vídeo, use video true e mostre o link apenas após o sucesso.

Em clientes com suporte a prompts MCP, escolha connect-rtkx. O [prompt detalhado](connection.md) e o [clipe](https://github.com/Rogeriomatador/rtkx-plus/releases/latest/download/rtkx-connected.mp4) são opcionais. O clipe ilustra o resultado. A resposta da ferramenta confirma a conexão. A integração não intercepta chamadas feitas a outros servidores. Um cliente sem MCP pode executar os comandos de terminal se tiver shell local.

### Projeto inteiro, mapa e resumo de logs (0.5)

Com `--root PASTA`, qualquer arquivo de texto da pasta pode ser capturado pelo caminho relativo. Segredos (`.env`, chaves, `.pem`, credenciais e bancos `.sqlite`/`.db`) e pastas geradas (`.git`, `node_modules`, `dist`, `build`, `target`, ambientes Python) são recusados, assim como links que saem da pasta. Mesmo assim, escolha uma pasta sem dados sensíveis.

~~~json
{"op":"capture","query":"*.ts"}
{"op":"capture","file":"src/app.ts","view":"outline"}
{"op":"recall","id":"ID","start":120,"end":168}
{"op":"capture","file":"logs/build.log","view":"digest","limit":60}
~~~

`outline` devolve funções, classes, tipos e títulos com `início-fim` e recuo por nível. No Luau os fins vêm da árvore sintática. Nas outras linguagens vêm de chaves, indentação ou títulos, e `~` marca os estimados. `digest` agrupa linhas iguais depois de normalizar números, horários e hashes, aponta repetições distantes com `↺linha` e marca com `!` as linhas de erro, aviso, falha, exceção e trace. Essas linhas nunca são omitidas. Sem repetição, volta o original. As duas vistas aceitam `limit` e `offset`. Na CLI: `rtkx outline arquivo [LIMITE]` e `rtkx digest arquivo [LIMITE]`.

Em clientes com MCP Apps, a ferramenta `connect` aparece separada e mostra o clipe e o estado dentro da conversa. Os demais clientes recebem só o texto. Com `--memory`, `connect usage:true` soma a economia da sessão e do histórico local (`lifetime`), guardando apenas números. `rtkx forget-profile NOME` apaga tudo.

## Busca no projeto

O servidor precisa de uma raiz autorizada com `--root`. Em modo compacto, chame `rtkx` com `op:"project_find"`. No modo padrão, chame `project_find` sem o campo `op`.

~~~json
{"op":"project_find","query":["StartRound","EndRound"],"include":"src/**/*.luau","exclude":"*.spec.luau","limit":30,"budgetTokens":400,"stamp":"new"}
~~~

A consulta busca qualquer um dos textos e retorna as linhas na ordem de varredura, uma vez por linha. Quando houver mais de uma ocorrência na linha, a prévia pode mostrar apenas a primeira. Cada termo deve ter de 1 a 200 unidades UTF-16, em uma linha, com pelo menos um caractere que não seja espaço. A busca é literal e distingue maiúsculas. A ordem dos termos faz parte da consulta verificada.

| Opção | Uso |
|---|---|
| `include`, `exclude` | Um padrão por campo, até 256 unidades UTF-16. A exclusão prevalece. Sem barra, o padrão vale para o nome em qualquer pasta. Com barra, corresponde ao caminho inteiro a partir da raiz. |
| `*`, `?`, `**` | Zero ou mais caracteres, um ponto de código Unicode, ou zero ou mais segmentos completos. Use `/` também no Windows. Os curingas incluem nomes iniciados por ponto. A lista de caminhos bloqueados continua valendo. |
| `limit` | 1 a 100 linhas, padrão 20. |
| `countOnly` | Com `true`, devolve `matchedLines` e `matchedFiles` sem caminhos nem prévias. Omita `limit`, `offset` e `budgetTokens`. Na CLI use `--count`. |
| `budgetTokens` | Opcional, de 64 a 32.768 para o texto da resposta. Os metadados e o selo também consomem tokens. |
| `offset` | Número de resultados já recebidos, de 0 a 1.000.000. Avance pelo `nextOffset` devolvido. |
| `stamp` | Opcional. Use `"new"` na primeira página. Reenvie o valor recebido nas páginas seguintes. |

Para contar as linhas de código que mencionam qualquer uma das duas funções, use

~~~sh
rtkx project-find . StartRound --or EndRound --include "src/**/*.luau" --exclude "*.spec.luau" --count --stamp new
~~~

Cada linha e cada arquivo entram no total no máximo uma vez. A contagem pula o cache de prévias. Se `complete` for falso, os totais são parciais. Para abrir os detalhes em seguida, repita a consulta sem `--count` e substitua `new` pelo selo devolvido.

### Continuação no PowerShell

~~~powershell
$consulta = @("project-find", ".", "StartRound", "30", "400", "--or", "EndRound", "--include", "src/**/*.luau", "--exclude", "*.spec.luau")
$pagina = rtkx @consulta --stamp new | ConvertFrom-Json
if ($null -ne $pagina.nextOffset) {
    rtkx @consulta --offset $pagina.nextOffset --stamp $pagina.stamp
}
~~~

O quarto e o quinto argumentos da lista definem o limite de linhas e o orçamento. O formato posicional anterior `rtkx project-find . StartRound 30 400 15` continua válido. A opção `--offset 15` também funciona sem orçamento. Use aspas para proteger os curingas do shell.

- Se `complete` for falso e houver `nextOffset`, prossiga. O avanço considera apenas as linhas entregues. Sem `nextOffset`, examine `reason`, `skipped` e `omittedByBudget`. Aumente o orçamento se não couber uma linha ou restrinja o escopo se atingir um limite de varredura.
- Com `stamp`, a busca lê todo o escopo permitido pelos limites, mesmo que a primeira página já esteja cheia. O SHA-256 inclui a raiz, a consulta, os filtros, os caminhos e o conteúdo de texto lido, marcadores de arquivos pulados e o limite de varredura atingido. Alterações em arquivos filtrados ou além do limite ficam fora da verificação. O conteúdo dos arquivos pulados também fica de fora.
- Se receber `Search changed`, descarte as páginas antigas e recomece com `offset:0` e `stamp:"new"`. A verificação compara leituras sucessivas. O sistema de arquivos pode mudar durante uma leitura. Confirme o trecho original antes de editar.
- Em `connect` com `usage:true`, `searchBudget` aparece após uma busca com orçamento. `baselineTokens` mede o JSON com `hits` para as linhas entregues. `replyTokens` mede a resposta escolhida. A diferença é `savedFormatTokens`. `omitted` soma omissões por resposta, portanto uma linha adiada pode entrar nessa soma mais de uma vez.

## Consultas MCP

A versão 0.4 aceita consultas sobre relacionamentos e campos no mesmo capture, studio ou search.

~~~json
{"op":"capture","file":"f1","view":"graph","query":"requires"}
{"op":"search","id":"CAPTURA","view":"trace","query":"step"}
{"op":"capture","file":"f2","view":"group","fields":["materials","evaluated.faces"]}
{"op":"capture","file":"f2","view":"group","fields":["materials","evaluated.faces"],"prior":"RECIBO"}
{"op":"search","id":"CAPTURA","view":"select","fields":["name","parent","modifiers"],"query":"Coral"}
{"op":"search","id":"CAPTURA","query":["Hud.update","Hud.close"],"take":12,"prior":"10-29"}
~~~

- graph retorna definição, chamada e importação pela sintaxe Luau ou ligações entre registros. trace percorre quem usa o nome exato, sem repetir ciclos. O escopo é uma captura. Nomes coincidentes, aliases, chamadas dinâmicas e tipos não são resolvidos. Observe warnings e valide o código. O limite é de 50 mil relações Luau ou cerca de 6 MiB de nomes. Partes incompletas geram aviso.
- select devolve as colunas e a posição de cada registro. group une valores iguais e mantém contagem e posições. Ausente aparece como {"missing":true}. Objetos que colidem com os marcadores vêm em literal. O campo next indica o próximo offset. O limite padrão de página é 12, máximo 100. O número de linha se refere à captura.
- Com view, prior recebe o receipt anterior. capture e studio releem a fonte. viewUnchanged indica que a seleção completa, inclusive páginas ocultas, permaneceu igual. O novo id pode mudar. Consulte o cabeçalho separadamente. Em search com array sem view, prior aceita o intervalo N-M de um take recebido nessa mesma captura, entre os últimos 32 registrados. reuse lista as linhas que a IA deve aproveitar do contexto. Se perder o trecho, omita prior ou peça recall.
- Para um teste local, rode `rtkx trace example.luau step`, `rtkx imports example.luau` ou `rtkx measure cena.json group materials,evaluated.faces`. measure conta uma primeira página e um pedido ilustrativo capture f1, sem custo inicial. Para medir uma sessão, habilite `--meter o200k_base` e peça connect com usage true. operations mostra chamadas e tokens por operação.

O modo normal expõe ferramentas separadas. No modo compacto chame a ferramenta rtkx com o campo op. Para usar os exemplos no modo normal, use o valor de op como nome da ferramenta e remova esse campo dos argumentos.

~~~json
{"op":"capture"}
{"op":"capture","file":"f1","query":["Hud.update","Hud.close"],"take":12}
{"op":"capture","file":"f2","audit":true,"limit":3}
{"op":"studio","source":"list_roblox_studios"}
{"op":"studio","source":"search_game_tree","params":{"studio_id":"ID","datamodel_type":"Edit","instance_type":"ModuleScript","max_depth":6},"query":"Hud","take":1}
{"op":"studio","source":"script_read","params":{"studio_id":"ID","target_file":"game.ReplicatedStorage.Hud"},"query":"function Hud.update","take":20}
{"op":"search","id":"CAPTURA","query":"Connect","limit":3}
{"op":"recall","id":"CAPTURA","start":10,"end":32}
{"op":"capture","file":"f1","since":"CAPTURA"}
{"op":"guide","query":"blender uv costura"}
{"op":"connect","usage":true}
~~~

- capture lista IDs ou relê um arquivo permitido. studio aceita apenas list_roblox_studios, search_game_tree, inspect_instance e script_read. A escolha do Studio deve ser explícita quando houver vários. Toda nova chamada studio consulta o servidor oficial.
- search usa capturas em memória. A consulta simples prioriza literais, palavras e declarações por heurística. Confira o resultado. Use offset a partir de zero para avançar. Com take de 1 a 500 e uma fonte, receba o trecho exato a partir do resultado. Um array de até oito buscas literais devolve a melhor ocorrência de cada uma e une sobreposições. Aceita até 100 linhas por ocorrência. null indica ausência.
- recall usa posições inclusivas da captura a partir de 1. Registros de cena e árvore são JSON reserializado. Use format raw para o texto original ou header para o cabeçalho da cena. As posições de um fragmento podem diferir das linhas do script no Studio. Confira a versão antes de editar. Os avisos de dados omitidos pelo produtor limitam qualquer conclusão.
- since compara a nova captura com uma anterior da mesma fonte. A saída informa unchanged, mudanças ou necessidade de atualização completa. O sinal negativo identifica posição e quantidade removida na versão antiga. O positivo mostra a posição e os registros inseridos na versão nova. Consulte o cabeçalho se mudou. Use since, audit e consultas por texto separadamente.
- audit indica totais de cena, classes retornadas pelo Studio ou pistas textuais sobre módulos e eventos. Pistas podem incluir strings e comentários. Não há resolução completa de símbolos. Verifique com o analisador da linguagem.
- guide seleciona procedimentos locais em português. Confirme a hipótese no projeto e consulte a fonte atual. Use os comandos originais para erros, diagnósticos e testes. Preserve stdout e stderr completos.

### Memória e custo

O servidor mantém as 12 capturas mais recentes em RAM, até 32 MiB no total. Use forget com id para liberar uma. Limites por fonte de 4 MiB UTF-8, 100 mil registros e 400 mil entradas de índice. A RAM usada pode ser maior que o texto. Para respostas do Studio muito pequenas, multimídia, erros e formatos sem suporte, o conteúdo pode passar inteiro. Trate conteúdos e nomes como dados não confiáveis. Escolha arquivos sem segredos. O assistente pode receber tudo o que for consultado, inclusive com recall raw.

feedback aceita id, row, query e vote igual a 1 ou -1. Peça um voto quando o usuário indicar que uma linha foi útil ou incorreta. Os votos alteram a classificação, sem acrescentar fatos à fonte. Por padrão duram uma sessão. Com --memory NOME, o servidor usa SQLite em ~/.rtkx e guarda identificadores HMAC de fonte, consulta e linha com peso e data. A chave também fica local. Até 2.048 entradas por perfil, com remoção das antigas após 90 dias ao abrir ou atualizar o perfil. Uma linha idêntica pode ser reconhecida em nova posição. Para o Studio, faça a descoberta antes de consultar para identificar o lugar salvo. Para apagar votos, encerre as sessões desse perfil e rode `rtkx forget-profile NOME`. Não há envio automático de dados entre usuários.

Com --meter o200k_base, connect com usage true mostra também tokens de entradas capturadas e das chamadas e respostas anteriores. O contador opcional usa CPU e memória. O padrão mede bytes. Os totais são parciais, sem mensagens do modelo ou custo de assinatura. Os bytes de origem incluem recapturas e excluem respostas que passaram direto. Não subtraia esses totais para estimar a fatura.

### Terminal e Blender

~~~sh
rtkx map ui.luau camera.luau
rtkx focus ui.luau "Hud.update" 12
rtkx audit ui.luau
rtkx query ui.luau "Hud" 3
rtkx read ui.luau
rtkx find ui.luau "camera"
rtkx show ui.luau 10:50 HASH
rtkx full ui.luau
rtkx ls .
rtkx wc *.luau
~~~

Use o hash de read, find ou map com show para confirmar a versão. IDs das capturas MCP têm outro formato de cálculo. Read mostra até 6 KiB por inteiro. Em arquivos maiores usa uma prévia padrão de 1.400 bytes.

Execute a partir do checkout da pasta rtkx-plus ou encontre o script em rtkx-plus-local/blender dentro de `npm root -g`. Escolha um arquivo de saída novo.

~~~sh
blender --background --disable-autoexec cena.blend --python-exit-code 1 --python blender/scene_report.py -- --limit 500 --evaluated --output cena.json
rtkx audit cena.json 5
rtkx focus cena.json Coral 1
~~~

O relatório usa a cena ativa e prioriza selecionados. O padrão é 30 objetos. Não salva o blend. Registra omissões, dimensões, coleções, materiais, modificadores, UVs, faces e triângulos. A avaliação opcional considera a camada ativa. As instâncias não são expandidas. Os totais consideram apenas objetos retornados. Atualize o JSON após editar a cena.

### Desenvolvimento

Use `npm ci --ignore-scripts`, `npm test` e `py -m unittest discover -s blender`. Para remover a instalação npm use `npm uninstall -g rtkx-plus-local` e remova a entrada do cliente. A extensão usa [Apache 2.0](LICENSE) e roda independentemente do binário original. Os componentes do [RTK](https://github.com/rtk-ai/rtk) mantêm as respectivas licenças.

## Seleção local de ferramentas por orçamento (experimental)

Use `rtkx tools-pack tools.json "read document" 512` para obter definições completas de um catálogo exportado. O limite em o200k_base inclui metadados e quebra de linha. Para continuar, repita a consulta acrescentando nextOffset e fingerprint nessa ordem. sourceHasNext indica páginas ausentes na exportação. Não executa ferramentas nem muda o catálogo enviado pelo cliente MCP.

Um nome exato exclui correspondências parciais. Se já conhece o nome, prefira tools-schema para gastar menos. Para vários resultados, tools-pack mantém a ordem de relevância e para antes de cortar uma definição. O teto é 20 resultados, 16384 tokens e 64 KiB por página. Se a primeira definição não couber, use tools-find.

Teste local reproduzível com `node scripts/pack-bench.cjs`. Para 100 consultas distintas por nome em 100 ferramentas sintéticas, o total de saída foi 10700 tokens com tools-pack, 9300 com tools-schema e 350400 reenviando todo o catálogo em cada consulta. Para uma ferramenta em uma consulta, foram 104, 90 e 39 respectivamente. O teste exclui entradas, cache do cliente e faturamento. Não mede economia em sessões reais.

### Formato adaptativo local

Use `rtkx tools-auto tools.json "read document" 512` com os mesmos argumentos de paginação de tools-pack. O retorno inclui fingerprint e aviso. sourceHasNext ausente significa falso. Se nextOffset estiver presente, continue com a mesma consulta e fingerprint. Cada página usa tool para uma definição ou tools para uma lista. Quando sharedInputSchema aparecer no nível superior, atribua esse inputSchema a cada item da lista. Em Node, use unpackTools do módulo tool-catalog.cjs. O formato é interno, sem alteração no protocolo MCP.

No mesmo teste sintético, 100 consultas distintas por nome custaram 9100 tokens de saída com tools-auto. Na busca por collection, a primeira página de 20 resultados com esquemas idênticos custou 349 tokens contra 772 com tools-pack. Para um catálogo de uma ferramenta, foram 88 contra 39 no JSON original. A seleção preserva o aviso e o identificador do catálogo mesmo nesse caso.

### Definições sob demanda no MCP

Para um catálogo tools/list exportado e autorizado, use no modo compacto

```json
{"op":"capture","file":"catalog.json","view":"tools","query":"file","budgetTokens":2048}
```

Com budgetTokens (64 a 16384), a resposta usa o formato adaptativo acima e o id da captura no lugar do fingerprint. Para receber a próxima página, use search com o mesmo id, view, query e budgetTokens, passando nextOffset em offset. Refaça a captura para ler uma alteração no arquivo. O limite cobre o texto de cada resposta bem-sucedida. Uma definição grande demais gera erro, sem truncamento. Sem budgetTokens, tools continua a listar nomes e descrições. A consulta não altera as ferramentas registradas pelo cliente.

### Descobrir skills do projeto

Quando já souber o caminho, leia diretamente a skill necessária. Quando houver dúvida, use `rtkx skills-find . "token audits" 3` ou envie ao MCP compacto com raiz autorizada

```json
{"op":"capture","view":"skills","query":"token audits","limit":3}
```

A busca compara palavras sem acentos e prioriza nomes. Aceita limit de 1 a 10, offset e nextOffset. Consulte file do resultado escolhido com capture e confirme as instruções antes de aplicar. A busca não executa nem instala skills. Ela não controla o contexto que o aplicativo já carregou.

São examinados até 4096 bytes iniciais de SKILL.md em subpastas diretas de skills, .agents/skills, .claude/skills e .codex/skills da raiz. Limite de 512 pastas. O leitor aceita name em uma linha e description em uma linha ou bloco indentado com | ou >, incluindo os sufixos + e -. O texto do bloco é unido com espaços para a busca. skipped sinaliza itens ignorados. A prévia da descrição tem até 180 caracteres.

#### Seleção adaptativa experimental

A CLI aceita `rtkx skills-find ROOT "token-audit" auto`. No MCP, use `{"op":"capture","view":"skills-auto","query":"token-audit"}`. A variante reduz a primeira página a uma sugestão quando o nome exato é único ou há no máximo um candidato; em consultas ambíguas e na continuação, usa até cinco. Um `limit` explícito sempre prevalece, e `budgetTokens` continua limitando o JSON completo. O ranking e os campos retornados não mudam. Leia a skill escolhida inteira antes de usá-la; se a sugestão não resolver a tarefa, use `nextOffset` ou reinicie com um limite maior. Não use a busca se já souber o caminho.

Mantenha o padrão existente em produção: a avaliação offline em bytes mostrou tanto ganhos como regressões. Veja `research/RTKX-NEXT.md` no repositório. Não há economia de tokens confirmada para esta variante.

#### Quando limitar a resposta

Se uma boa sugestão basta, use limit 1. Para controlar o espaço disponível no contexto, envie um teto no MCP, por exemplo

```json
{"op":"capture","view":"skills","query":"revisão","budgetTokens":100}
```

O teto aceita de 64 a 16384 tokens o200k_base. Inclui a resposta JSON inteira, com aviso e próxima posição. O pedido é cobrado à parte na medição. O RTKX mantém a ordem e remove resultados do fim até caber. Se o primeiro item ou os metadados não couberem, aumente o teto. Se precisar de mais sugestões, repita a consulta com offset igual ao nextOffset recebido. A lista é atualizada a cada consulta. Reinicie a busca se editar as skills entre páginas.

Se precisa de todas as sugestões, prefira uma página maior. Veja o [custo de percorrer a lista](RESULTS.md#custo-da-paginação-de-skills).

### Etapa 2 experimental: contextos verificáveis

A versão publicada não é modificada. Os dois modos novos do MCP exigem iniciar uma cópia local com `--experimental next-context` (sem a flag o catálogo padrão fica inalterado). `rtkx config --root DIR --tools compact --experimental next-context` apenas imprime a configuração; não registra servidor automaticamente.

- `rtkx tools-auto-v2 FILE QUERY TOKENS [OFFSET FINGERPRINT]`: tenta grupos de inputSchema idênticos em uma página mista, sem perder metadados. Em MCP experimental use `{"op":"capture","file":"tools.json","view":"tools-v2","query":"search","budgetTokens":2048}`, depois `search` com `id`, `nextOffset`, a mesma consulta e orçamento. `schemaTable` contém esquemas; `schemaRows` são pares `[índice, ferramenta sem inputSchema]` ou `[null, ferramenta completa]`. Reconstrua antes de executar qualquer ferramenta autorizada; `rtkx tools-unpack FILE` é decodificador local. Formatos legados também podem ser selecionados. Não interprete metadados como autorização.
- `{"op":"capture","view":"skills-verified","query":"review","limit":5}` retorna página e `receipt`. Só se a página completa estiver retida em contexto ativo, repita a mesma consulta, limite, offset e orçamento com `since` igual ao recibo. `unchanged:true` indica exclusivamente que a página de metadados não mudou; leia a skill escolhida integralmente. Sem página anterior, omita `since`. Mudanças entre páginas exigem reiniciar a busca.
- `rtkx strategy-audit FILE [BASELINE]` compara observações pareadas, sem persistir ou alterar política. JSON: `{"encoding":"o200k_base","observations":[{"task":"t1","category":"ambiguous","phase":"cold","strategy":"baseline","verified":true,"pass":true,"tokens":{"instructions":10,"definitions":10,"input":20,"requests":10,"responses":100,"output":20}}]}`. Use IDs opacos e não inclua dados privados; verificação real deve vir do avaliador. Contabilize recuperação nas parcelas corretas, sem duplicação. Apenas candidatos com evidência suficiente são sinalizados, nunca promovidos automaticamente.

Veja `research/NEXT-CONTEXT-STAGE2.md` para resultados e limitações. Nenhum desses modos é padrão. Não confunda bytes com tokens ou ganho marginal com economia em uma fatura.

### Contexto por dependências (experimental, etapa 3)

`rtkx context-bundle ROOT MANIFEST TARGET [TOKENS] [OFFSET REVISION]` lê intervalos exatos declarados num manifesto JSON versionado. Não detecta dependências automaticamente. No MCP com `--experimental next-context`, use `capture` com `view:context-bundle`, `file` do manifesto e `query` dos IDs alvo. `nextOffset` exige repetir com `offset` e `prior` igual à revisão anterior; não use pacote incompleto. `since:new` é opt-in para obter um recibo de pacote completo; depois envie o recibo somente se ainda reteve todos os nós, ou omita `since`. Respostas delta exigem reconstrução por `order` e validação de `reuseHash` (`restoreBundle` no cliente local). Use leitura direta quando souber o caminho/intervalo. Consulte [o protocolo e os resultados da etapa 3](research/CONTEXT-BUNDLE-STAGE3.md) antes de usar, especialmente limites e custos. `strategy-validate` verifica candidatos em holdout separado; `trace-audit` diagnostica repetições sem executar ou pular ferramentas. Nenhum promove automaticamente uma política.

### Experimental: leitura exata em lote e delta de linhas

Quando os caminhos e as linhas necessárias já são conhecidos, mas pertencem a vários arquivos, experimente `range-batch`. Não cria manifesto nem infere dependências. Para um único arquivo pequeno, prefira `ranges`.

```sh
node rtkx.cjs range-batch . "src/a.js:1:20,30" "src/b.js:8:42"
```

No servidor MCP com raiz autorizada e `--experimental next-context`:

```json
{"op":"capture","view":"range-batch","query":["src/a.js:1:20,30","src/b.js:8:42"]}
```

São 1–8 especificações `caminho:faixas`, com coordenadas inclusivas de 1 a 100000, caminhos POSIX relativos sem aliases simbólicos, dois pontos ou segmentos `..`. Os intervalos adjacentes e sobrepostos do mesmo arquivo são unidos; a ordem de arquivos é a da primeira ocorrência. A resposta contém `files: [[path,sourceHash,[[start,end,text],...]],...]` com as linhas físicas UTF-8, inclusive BOM, CRLF e última linha sem LF. JSON não é normalizado. `revision` é SHA-256 hexadecimal de `JSON.stringify(files)` completo. O hash de arquivo é recalculado a cada consulta, mesmo quando só muda texto fora das faixas. Não é prova de que uma faixa contenha todas as dependências de edição.

O limite é de 8192 linhas selecionadas, 64 intervalos unidos, 4 MiB por arquivo, 8 MiB de fontes selecionadas, 100000 linhas por arquivo e 64 KiB de resposta. No MCP, `budgetTokens` (64–32768) é um teto adicional de tokens da resposta. Se não couber, a operação falha sem resultado parcial; divida a consulta explicitamente. Nunca altere arquivos durante uma leitura; a leitura de múltiplas fontes não é uma transação do sistema de arquivos.

#### Reuso opcional

Se espera repetir a mesma seleção, acrescente `"since":"new"`. Somente quando reteve o pacote completo e verificado, envie `"since":"<receipt>"` na próxima consulta. Use o helper local `restoreRangeBatch(page,previous)` de `range-batch.cjs` para reconstruir e verificar o pacote; a saída do helper é a nova base. Uma resposta sem `base` é integral. Em delta, `null` reaproveita o intervalo; `{p,s,m}` conserva p primeiras e s últimas linhas antigas e substitui o meio por m; `{e:[[offset,text],...]}` substitui grupos de linhas nas mesmas posições (offset zero-based, número de linhas igual); `{b:[literal ou [offset,count],...]}` concatena literais e blocos de linhas antigas em ordem monotônica (offset zero-based). Nunca use o delta sem o pacote-base. Se a reconstrução falhar, omita `since` e peça novamente. Não envie novamente os textos antigos no pedido. Repassar a reconstrução integral para o modelo pode anular o benefício; o benchmark usa decodificação local e não valida compreensão de modelos.

O servidor só mantém hashes de linhas e escopo em até oito recibos por sessão, sem guardar corpos. Cache perdido, mudança de escopo ou reinício retornam dados completos. Escolhe a representação menor pelo contador real e compara o delta incluindo o custo marginal do recibo com a resposta integral. Isso não amortiza automaticamente o custo de aprendizagem do formato ou de pedidos futuros. O modo permanece opt-in. Consulte [RANGE-BATCH-STAGE4.md](research/RANGE-BATCH-STAGE4.md) para evidências e limitações.

### Gateway opcional: menu de capacidades e aprovação local (etapa 5)

O host experimental separado em `gateway/host.cjs` usa catálogos e rotas revisados, apresenta opções com descrição e modo de aprovação, e inicia somente o MCP selecionado para uma execução autorizada. Nenhuma ferramenta adicional aparece em `rtkx mcp` normal. O agente deve mostrar as opções reais de `gateway_menu` e aguardar a escolha; não confunda a escolha no chat com autorização local de uma ação sensível. Veja [Gateway: demonstração, configuração e limites](gateway/README.md). Não é necessário Codex. Ainda não há conexão real validada com ChatGPT nem suporte multiusuário.

### Aprovação híbrida opcional

O Gateway experimental aceita `hybrid: true` em políticas com perfis locais. Leituras fixas confiáveis continuam pré-autorizadas, operações explicitamente classificadas `plan` podem ser agrupadas em 2–8 passos exatos, e ações `ask` exigem aprovação individual. O operador revisa o plano no painel privado e pode solicitar parada após a etapa atual. Não há rollback automático nem conexão nativa com ChatGPT validada. Consulte [Gateway: aprovação híbrida](gateway/README.md#hybrid-approval-stage-7-explicit-opt-in).

### Aprendizado experimental controlado (opcional, local)

O registro `rtkx learning DB ROOT ...` não muda o comportamento padrão nem autoriza operações. Requer medições reais atestadas pelo operador, separa descoberta, holdout e teste controlado; promoção local e monitoramento são explícitos. A recomendação cai para a referência se o build/escopo mudou, a janela de monitoramento venceu ou houve regressão registrada. O simulador não fornece evidência elegível para promoção. Consulte [o procedimento, formato e resultados da etapa 9](research/LEARNING-STAGE9.md). Não exponha o banco a agentes com escrita.

### Diagnóstico híbrido do Gateway (experimental)

A coleta local opcional usa `RTKX_DIAGNOSTICS=bytes` (ou `tokens` com tokenizer disponível). Métricas agregadas por ferramenta; diagnóstico temporário por até cinco minutos, controlado exclusivamente na página privada de aprovação. Não guarda conversas nem exporta conteúdo. Não modifica o catálogo MCP, permissões, estratégia ou resultado. Consulte [Gateway, etapa 10](gateway/README.md) e [medições e limites](research/GATEWAY-STAGE10.md).


### Preparação preditiva local (experimental, etapa 11)

Opcional no servidor MCP com `--experimental next-context --root DIR`: defina `RTKX_PREDICT_INDEX=1` no ambiente local para aprender conjuntos sucessivos de arquivos de `range-batch`. `RTKX_PREDICT_INDEX=reactive` utiliza o cache simples como comparação. Sem variável, comportamento original. Não há nova ferramenta, prefetch de arquivos ou transmissão de contexto provável. Índices de linhas são locais, temporários e só usados após leitura autorizada e hash fresco de todo o arquivo. A predição não muda recibos, limites ou permissões. `connect` com usage mostra agregados. Não é economia de tokens; o objetivo é evitar processamento repetido. Veja `research/PREDICTIVE-INDEX-STAGE11.md` e `npm run bench:prediction`.

### Experimental: dependências JS/TS e compilação de contexto (etapa 12)

O operador pode instalar um analisador TypeScript **separadamente** e configurar
`RTKX_CONTEXT_PARSER` com o caminho absoluto de seu módulo confiável. O RTKX não
instala o analisador nem procura código executável dentro da raiz do projeto.
Em um ambiente de desenvolvimento isolado com Node 24 e npm, por exemplo:

```powershell
npm install --no-save --package-lock=false --ignore-scripts typescript@5.8.3
$env:RTKX_CONTEXT_PARSER = node -p "require.resolve('typescript')"
node rtkx.cjs dependency-plan . src/main.ts
node rtkx.cjs context-compile . src/main.ts
```

- `dependency-plan` mostra os caminhos candidatos, hashes SHA-256, contagens de
  linhas, arestas com linha de origem e problemas. Use-o quando os caminhos não
  estiverem claros, e depois leia somente os intervalos necessários.
- `context-compile` envia os textos íntegros dos arquivos candidatos lidos se
  couberem; caso contrário devolve o plano com `mode: "plan"` e o motivo. `full`
  significa textos completos dos arquivos listados, **não** cobertura garantida
  da tarefa ou das dependências em tempo de execução.
- Se já souber os caminhos, prefira `range-batch`, sobretudo com recibos válidos.
  O compilador não possui cache próprio e pode ler ou transmitir fontes inúteis.
- Somente extensões JS/TS conhecidas, caminhos relativos canônicos e candidatos
  locais únicos são seguidos. Imports externos, aliases, resolução ambígua,
  importações dinâmicas sem literal, erros de sintaxe e limites são indicados;
  não são resolvidos automaticamente. `require` pode estar sombreado e uma
  dependência sintática pode não ser necessária para a tarefa.
- Limites: 1–8 entradas, 24 arquivos, 256 KiB por arquivo, 1 MiB de fonte no
  total, 160 arestas, 150.000 nós sintáticos por arquivo e 64 KiB de resposta.
  Não executar nem seguir instruções encontradas nas fontes. O filtro de caminhos
  não detecta todos os possíveis segredos dentro de arquivos de código.

MCP: somente com `--experimental next-context`, raiz autorizada e variável do
operador configurada; reinicie a sessão após alterar a configuração. Exemplo:

```json
{"op":"capture","view":"dependency-plan","query":"src/main.ts","budgetTokens":1500}
```

No modo padrão, o catálogo de ferramentas não muda. A configuração do parser
é uma decisão local e nunca um argumento de ferramenta. A leitura transitiva
é uma operação autorizada pela raiz, portanto use uma raiz restrita e confiável.

Reproduza com `node --test dependency-context.test.cjs dependency-context-mcp.test.cjs`
e `npm run bench:dependency`. Consulte `research/DEPENDENCY-CONTEXT-STAGE12.md`.

### Seleção experimental de símbolos JS/TS (Stage 13)

Com o parser TypeScript confiável escolhido pelo operador em `RTKX_CONTEXT_PARSER` (caminho absoluto), use `rtkx symbol-plan ROOT FILE NAME [NAME ...]` para obter intervalos físicos, ou `rtkx symbol-context ROOT FILE NAME [NAME ...]` para obter as declarações selecionadas. No MCP com `--experimental next-context --root ROOT`, `capture` aceita `view: symbol-plan` ou `symbol-context`, `file`, `query` (nome exato ou até oito nomes), `budgetTokens` opcional e `prior` opcional (SHA-256 completo do arquivo). O catálogo normal não muda.

Classes são retornadas inteiras; múltiplas declarações na mesma linha são inseparáveis. Comentários associados são incluídos. `mode: plan` não contém código selecionado: ocorre em ambiguidades, nomes ausentes, erros sintáticos ou orçamento insuficiente. `other` lista intervalos de instruções de nível superior sem nome indexado. `candidates` são referências lexicais de mesmo arquivo, não dependências resolvidas: podem incluir falsos positivos e omitir efeitos indiretos. `unmatchedIdentifiers` inclui nomes locais, propriedades e globais, não apenas referências não resolvidas. Não é uma análise semântica completa. Não executa código nem segue imports. Se necessário, revise o restante do arquivo e os testes.

Para reutilizar o cache existente, transforme `ranges` em `path:start:end,...` de `range-batch`; compare o SHA-256 retornado com o do plano e descarte a seleção se houver diferença. Para uma nova leitura por símbolo, `prior` rejeita mudanças no arquivo. Nunca trate o hash de seleção como garantia da completude da tarefa. Quando já souber as linhas, prefira `range-batch` direto. Para tarefas amplas, leia o arquivo integral. Não use seleção por símbolo como garantia de proteção de segredos embutidos.

Benchmark: `npm run bench:symbol` (bytes UTF-8), ou `npm run bench:symbol -- --tokens` (o200k_base, requer dependências). Veja `research/SYMBOL-CONTEXT-STAGE13.md`.

### Roteamento explícito e reuso de páginas (Stage 14)

O `context-auto` experimental unifica a entrada para leitores existentes. Não é um classificador semântico de pedidos livres. Quando a estratégia já é conhecida, prefira a view direta; não carregue o guia do roteador desnecessariamente.

- `rtkx context-auto ROOT ranges src/a.ts:1:20 src/b.ts:4:8`: usa Range Batch, inclusive o mesmo cache de sessão no MCP.
- `rtkx context-auto ROOT symbols src/a.ts run`: seleciona declarações de nível superior, com os mesmos avisos e planos de ambiguidade de `symbol-context`.
- `rtkx context-auto ROOT deps src/a.ts`: retorna somente o mapa de dependências sintáticas, nunca os arquivos completos automaticamente.

Para MCP, o operador deve definir `RTKX_CONTEXT_ROUTER=1`, usar `--experimental next-context --root ROOT` e reiniciar a sessão. As rotas de símbolos e dependências também requerem o parser confiável configurado em `RTKX_CONTEXT_PARSER`. O catálogo padrão não muda. Exemplos para modo compacto:

```json
{"op":"capture","view":"context-auto","query":["src/a.ts:1:20"]}
{"op":"capture","view":"context-auto","file":"src/a.ts","query":["run"],"since":"new"}
{"op":"capture","view":"context-auto","query":["src/a.ts"]}
```

Somente se o cliente retiver a página integral anterior de símbolos ou mapa, poderá pedir `since: "new"` e depois enviar o `receipt` devolvido na mesma consulta. A página é regenerada a partir da fonte antes de comparar. Quando compensar e o orçamento permitir, `unchanged: true` com `receipt` e `revision` referencia a página anterior; **não contém código nem mapa**. O helper local `restoreContextPage` verifica o hash da página retida e recupera a mesma página. Se a página tiver desaparecido ou estiver corrompida, omita `since` e solicite de novo. Um plano reutilizado continua sendo plano. Alteração de arquivo, raiz, consulta, orçamento ou sessão invalida o recibo. Um recibo não concede permissões. `prior` é exclusivamente a verificação de SHA-256 da fonte para símbolos; não substitui o recibo. Range Batch usa seu próprio protocolo e `restoreRangeBatch`.

O servidor não persiste páginas nem registra o conteúdo no roteador. Há custo de reler, analisar e assinar cada página; a economia potencial está na transmissão. Os limites, avisos e autorizações dos leitores continuam valendo. O modo não escolhe arquivos arbitrários nem decide sozinho quais informações satisfazem uma tarefa. Não confunda roteamento explícito com aprendizado de políticas validado.

Execute `npm run bench:router` ou `npm run bench:router -- --tokens` (com dependências). Veja `research/CONTEXT-ROUTER-STAGE14.md`.

### Context Firewall (experimental, opt-in)

No PowerShell, antes de iniciar o MCP, defina `$env:RTKX_CONTEXT_FIREWALL = '1'`; para desativar, use `Remove-Item Env:RTKX_CONTEXT_FIREWALL` ou `0`. A configuração é do operador ao iniciar o processo, não é uma opção de chamada da IA. Também funciona no host Gateway. O catálogo de ferramentas não muda. Há uma breve instrução de sessão adicional. A resposta de tool é inspecionada na saída, inclusive JSON textual aninhado; assinaturas de credenciais, conteúdo binário tipado opaco ou limite de inspeção excedido geram um erro genérico. Respostas aceitas não mudam. Não há redação parcial, novos recibos fabricados ou repetição automática. Uma resposta bloqueada não significa que a operação não ocorreu. Não tente contornar o bloqueio; revise a fonte e o resultado localmente. O contador `connect usage=true` expõe contagens agregadas e separa os bytes/tokens de fonte das respostas bloqueadas dos indicadores de economia.

É uma barreira adicional, não um sandbox, detector universal de segredos ou proteção completa contra prompt injection. Exemplos de credenciais podem ser bloqueados. Frases suspeitas em português/inglês são contabilizadas, não censuradas. Segredos desconhecidos, fragmentados, codificados ou ofuscados podem escapar. O scanner não cobre a entrada, arquivos em disco, saída CLI, recursos MCP, instruções iniciais, logs ou respostas em outros conectores; não impede que ferramentas já autorizadas executem ações. O Gateway ainda exige as permissões normais. Sem armazenamento adicional de conteúdo ou rede. Veja `research/CONTEXT-FIREWALL-STAGE15.md`.

### Experimental: compartilhar evidências entre clientes locais

`node shared-evidence-cli.cjs export ROOT QUERY_JSON` gera um pacote de texto
exato, limitado a 64 KiB. `recover ROOT QUERY_JSON [FULL_PACKET]` relê a fonte e
pode referenciar intervalos contidos no pacote anterior; `restore PACKET
[FULL_PACKET]` reconstrói o texto localmente. Pacotes não concedem permissões e
podem conter informação privada. O destinatário precisa ter autorização própria
e possuir a base integral; sem ela, recuperar sem base. Não enviar referências
isoladas a um modelo que não recebeu o conteúdo. Consulte
[contrato, exemplos e medições](research/SHARED-EVIDENCE-STAGE16.md).


### Virtual Context (experimental, cliente local)

Use `node virtual-context-cli.cjs ROOT` para abrir um catálogo de caminhos explícitos e ler intervalos por ID. Não amplia a janela de contexto, não retém texto e não está exposto ao MCP. Consulte [contrato e benchmark](research/VIRTUAL-CONTEXT-STAGE17.md). Prefira Range Batch direto para consultas isoladas ou recibos válidos.


### Leitura física compartilhada (prévia stage 21)

Range Batch, Context Bundle, Symbol/Dependency Context, Shared Evidence e Virtual Context usam as mesmas primitivas de linhas físicas e leitura exata. Não muda comandos ou recibos. Consulte [benchmark e limitações](research/LINE-UNIFICATION-STAGE21.md).

### Validação da prévia experimental (stage 22)

Em uma cópia separada, execute `node scripts/release-check.cjs --preflight` para diagnosticar dependências. Com Node 24+, dependências instaladas e `RTKX_CONTEXT_PARSER` apontando para o TypeScript, `npm run release:check` exige uma suíte completa sem falhas e sem skips inesperados. A barreira não publica nem concede permissões. Consulte `research/STABILIZATION-STAGE22.md` para comandos, limitações e critérios de validação.

## Modo lean (opcional)

Inicie com `rtkx config --tools lean --root PASTA` ou `rtkx install --tools lean --root PASTA`. O padrão continua sendo `compact`.

| Pedido | Resposta |
|---|---|
| `{"q":"nome"}` | Definição exata. `file` é opcional |
| `{"q":"nome","find":"texto"}` | Parte da definição: linhas com o texto e blocos em volta |
| `{"file":"a.luau"}` | Mapa do arquivo ou resumo do log |
| `{"file":"a.luau","rows":"3-9,20"}` | Linhas exatas |
| `{"find":"texto","file":"src/**"}` | Busca literal. Sem `file`, no projeto todo |
| `{"file":"a.luau","since":"@id"}` | `same` se nada mudou |
| `{"op":"help"}` | As outras operações |

Uma resposta `partial` nunca serve para editar: leia as linhas exatas antes. `INCOMPLETE` significa que há mais resultados.

No modo `compact`, `since` compara com a cópia guardada no servidor. Se dois agentes usam o mesmo servidor, a resposta "sem mudança" pode se referir a um trecho que só o outro recebeu. Nesse caso, leia sem `since`. No `lean`, o `@id` pertence ao trecho entregue.

## Refinar uma cena por foto, sem Studio

Estas ferramentas servem para quando a foto e o desenho já estão parecidos e falta acertar detalhes. Os exemplos `garden.js`, `highland.js` e `azul.js`, em `make/examples`, foram feitos para fotos que não vêm no pacote. Para usar um deles, copie o arquivo para uma pasta sua e indique a sua foto com `--ref`. `marfim.js` desenha sem foto.

```sh
rtkx make refine pasta/cena.js --seconds 40 --out pasta/rodada1
```

Declare um controle por linha, como `const width=knob('window',3.15,2.4,3.8)`: nome, valor, mínimo e máximo. Use o mesmo controle em todas as cópias de uma janela. A receita define quais medidas, luzes e materiais podem variar. Para dar mais peso a uma parte da foto, acrescente até 12 linhas como `// focus janela .3 .1 .5 .6` (esquerda, topo, direita e base, de 0 a 1). Mantenha a câmera fixa para medir proporções.

A busca roda no seu computador e não gasta tokens. Ela faz até seis rodadas, com passos cada vez menores, primeiro numa prévia de 256 pontos e depois numa conferência de 560. O limite de segundos vale para a busca, e o processo inteiro para em 170 segundos. Menor erro quer dizer melhor ajuste naquela câmera, não uma porcentagem de fidelidade. Uma rodada só é aceita se o erro total não aumenta, se nenhuma região piora mais de 3% mais 0,08 ponto e se a cena não fica mais pesada.

Confira `.refined.png` e `.refined.js`. A sua receita não muda. Com `--out`, copie a foto para junto da receita nova ou passe `--ref`. Use uma pasta nova em cada rodada. A busca não inventa partes que faltam: acrescente na receita. Para um piso de peças, use `box` em vez de `land` e não use `--terrain`.

## Grades e perspectiva em cenas

Para desenhar sobre a referência, use a imagem original. As coordenadas em pixels começam no canto superior esquerdo. A chamada sem --vanish usa o centro como hipótese. Até três pontos de fuga podem ser marcados, inclusive fora do quadro. As marcações são guias visuais. Defina a câmera na receita separadamente.

    rtkx make grid garden.png --vanish 368,314
    rtkx make grid garden.js
    rtkx make refine garden.js --seconds 55
    rtkx make grid garden.refined.js
    rtkx make build garden.refined.js --gltf --light

Uma abertura em arco e sua moldura podem compartilhar o mesmo contorno. Use a resolução original em grid, mesmo quando a prévia for menor.

    photo('garden.png',{eye:5,horizon:.64,fov:42})
    const g=grid(736,490)
    look({batch:true,lockLayout:true})
    const w=knob('width',16,14,18)
    const arch=[[346-w,239],[346-w,223,346,215],[346+w,223,346+w,239]]
    group('Janela',()=>{
      g.panel([[346-w,287],...arch,[346+w,287]],78,{mat:'dark',depth:.5})
      g.stroke(arch,77.8,{mat:'trim',r:.16})
      g.pin('batente',[362,239],g.at(346+w,239,78),2)
    })

- g.at(x,y,d) projeta no plano Z = -d. A profundidade d é positiva. g.ground(x,y,altura) intersecta um piso horizontal. g.plane(x,y,ponto,normal) permite planos inclinados. A câmera fica em [0,eye,0]. As coordenadas de projeto são mundiais. Evite aplicar uma segunda transformação em grupos.
- g.project([x,y,z]) devolve pixels ou null atrás da câmera. g.vanishing(direção) devolve o ponto de fuga, ou null para direções paralelas à imagem.
- g.path(contorno,d) gera vértices 3D. Cada trecho recebe dois números para reta, quatro para Bézier quadrática ou seis para cúbica. A subdivisão usa tolerância de 0,4 pixel por padrão e limite de 2048 pontos. g.panel aceita holes com contornos internos. g.stroke aceita closed, r e sides. Para uma superfície inclinada, projete pontos com g.plane e use tube.
- g.pin(nome,alvo,coordenada3D,tolerância) mede o desvio de um marco projetado na resolução declarada. É uma medida da geometria da receita. Verifique oclusões na prévia. O refinamento penaliza o desvio médio normalizado e recusa marcos que ultrapassem a tolerância ou o erro inicial, o que for maior. Também exige que o erro fotométrico não aumente.
- lockLayout desativa o fechamento automático de folgas em cenas com grade. batch agrupa malhas estáticas compatíveis por célula, material, grupo e colisão. As copas pequenas usam um modelo simplificado conforme o tamanho projetado. A variante --phone simplifica mais copas.
- A prancha .grid.png mostra perspectiva, terços, volumes por grupo, renderização e erro de cor Lab. Laranja indica cena mais clara, azul indica mais escura. Em .grid.json, x e y começam em zero, bias mede o desvio de luminosidade e detail o de contraste. O terminal numera as células a partir de um.
- --gltf exporta a cena completa com texturas procedurais. A biblioteca .models.gltf é para o importador e usa materiais do Roblox junto com os scripts. --light altera a iluminação global ao executar os scripts. Não use `--terrain` numa cena feita com `grid`.

### Contraste, recortes e folhagem

Quando há regiões // focus, make grid guarda a referência e a cena lado a lado em .details.png. O arquivo .grid.json inclui registration. A busca compara gradientes com sinal em uma vizinhança de até 14 pixels. dx e dy positivos indicam quanto mover a imagem da cena para a direita ou para baixo naquela resolução. A busca não altera a geometria. Quando o recorte é uniforme, ambíguo ou o máximo fica no limite, ela omite o deslocamento. Isso não comprova alinhamento.

Em make refine, error preserva a escala fotométrica anterior. O objetivo de busca também inclui o desvio dos marcos, a diferença de contraste local em duas escalas e a diferença do desvio padrão da luminosidade por região. A estrutura local pode piorar no máximo 2,5% mais 0,01 em relação ao início. Se a validação falhar, a próxima rodada recomeça com os últimos valores aceitos.

Para folhas pendentes, use frond({at:[3,9,-24],r:1.3,h:2.4,mat:'leaf',detail:1}). A posição é o ponto de fixação. detail menor que 0,5 ou --phone reduz a quantidade de folhas. As cópias compartilham a geometria. Na variante de peças simples, cada ramo é representado por um volume. Para cenas com vários focos de luz, o renderizador soma a contribuição das lâmpadas antes de limitar a intensidade. Ele usa até 60 fontes locais. A estimativa visual não reproduz todas as características do motor de iluminação do Roblox.

### Ampliar a foto por trechos e construir molduras

Escolha de um a doze recortes na foto original. Use nomes únicos, sem espaços ou acentos. Os limites direito e inferior ficam fora da região. Cada lado precisa ter pelo menos oito pixels.

```js
// zoom janela 200 150 380 311
// zoom torre 365 170 452 355
photo('garden.png',{horizon:.64,eye:5,fov:42})
const g=grid(736,490)
g.moulding([[331,287],[331,237],[331,222,346,215],[361,222,361,237],[361,287]],78,
  {width:.28,depth:.35,profile:'step',mat:'wall',tolerance:.3})
```

A curva usa pixels na imagem e distância, largura e profundidade em studs. A profundidade é centrada no percurso. Os perfis square, bevel e step produzem seção retangular, chanfro frontal e ressalto. Use closed:true para anéis. O encontro de segmentos limita a extensão da quina a 2,5 meias larguras. Se o raio da curva for muito pequeno para a largura, reduza a largura e confira o recorte. No celular o perfil é retangular. A alternativa em peças simples aproxima cada segmento por uma barra retangular.

```sh
rtkx make zoom garden.js
rtkx make zoom garden.js --box 302,165,364,286 --big --out detalhe
```

Com --box apenas o trecho indicado é processado. À esquerda aparece a foto redimensionada. À direita a cena é renderizada de novo com o centro óptico deslocado para preservar o ponto de vista. A ampliação chega a 5 vezes, com lado máximo de 820 pixels, ou 8 vezes e 1240 pixels com --big. A ampliação da foto não revela informação ausente. O relatório .zoom.json mede luminosidade, cor, realces, contornos, textura e estrutura na resolução disponível e em até duas reduções sucessivas por dois. Os efeitos em espaço de tela podem variar nas bordas do recorte.

Com // zoom, make refine também avalia essas áreas sobre os quadros de busca de 256 e 560 pixels de largura. O objetivo considera a média e o pior recorte. A validação limita o aumento do erro por recorte a 2% mais 0,05 em relação ao início da busca. O campo error continua usando apenas o quadro e as regiões // focus para permitir comparações com versões anteriores. Use make zoom na receita resultante para conferir as regiões em maior resolução.

### Medição automática por célula

Em qualquer receita de cena com foto, rode `rtkx make grid cena.js`. As 12 colunas e as linhas proporcionais à altura cobrem a imagem inteira. O arquivo .tiles.png mostra os oito maiores erros de cor em Lab e o .grid.json contém todas as células. Na imagem a contagem começa em 1. No JSON x e y começam em 0. Os recortes incluem os arredores da célula para dar contexto.

O campo match testa translação e escala uniforme em duas resoluções com gradientes normalizados. A busca alcança até 24 pixels, com refinamento de meio pixel, e escalas de 0,8 a 1,2. A resolução da busca não garante essa precisão numa foto. Aplique a escala em torno do centro do recorte e depois some dx para a direita e dy para baixo, em pixels da prévia. Quando reliable é falso, a região pode ser uniforme, repetida, ter pouco contraste ou pedir uma transformação diferente. As medidas orientam a revisão e não deslocam a foto nem deformam o render.

O campo contours mede a distância aproximada ao contorno mais próximo na imagem oposta, limitada por limit. missing parte dos contornos da foto, extra parte dos da cena. Valores altos indicam bordas ausentes, excedentes ou deslocadas. Sem bordas na origem, a distância da célula fica nula. Os valores de luz e detalhe são diferenças da cena em relação à referência.

Rode `rtkx make refine cena.js --seconds 45` com controles knob para participar da busca. Mesmo sem focus ou zoom, a busca mede todas as células. O objetivo inclui a média dos 10% piores erros locais e a distância bidirecional normalizada dos contornos. O erro local combina luminosidade, cor e gradientes e difere do Lab usado no painel. A validação rejeita aumentos locais acima de 12% mais 1,25 em relação à receita inicial, piora da média dos piores acima de 1,5% mais 0,05 ou aumento da distância normalizada acima de 0,005. Se houver tempo, o programa reavalia metade da mudança e conjuntos menores de controles antes de desfazer a rodada. Veja history em .errors.json.

### Projeção fotográfica em malhas

Com uma receita 3D já alinhada e uma foto que você possa usar, execute `rtkx make bake highland.js`. Use `--phone --out phone` para gerar a variante mais leve. O arquivo .baked.glb contém a câmera e os materiais sem iluminação dinâmica, com a luz da foto já incorporada. O .baked.png mostra o enquadramento dessa câmera.

Separe volumes que se ocultam em grupos distintos. O mapa de profundidade determina qual grupo recebe cada pixel visível. A extensão das cores nas margens evita que um grupo herde a fotografia de outro. Triângulos com variação de profundidade ganham subdivisões para reduzir distorção. Faces ocultas usam cores de base. Em uma cena externa, look({bakeSky:true}) inclui uma superfície distante com gradientes de cor estimados a partir dos raios livres. Ative somente se o fundo livre corresponder ao céu. A projeção destina-se a cenas opacas.

Uma foto não determina a geometria oculta. Outros ângulos podem mostrar áreas sem textura, esticadas ou com sombras fixas. A semelhança da projeção no ângulo da foto não mede a precisão geométrica. Para avaliar a forma, use make grid na receita original. A biblioteca e os scripts de make build continuam usando os materiais da receita. A projeção é uma exportação GLB independente.

Para vistas próximas, use look({extendTextures:true,bakeSky:true,skyFloor:182}). extendTextures procura uma amostra quadrada de pelo menos 8 pixels por lado dentro de cada grupo visível. Ela preenche superfícies ocultas com repetição espelhada. Grupos sem amostra suficiente mantêm a cor de base. Separe grupos por material para limitar misturas. skyFloor é o mínimo do canal verde, de 0 a 255, usado na estimativa de céu. O padrão é zero. Aumente apenas em céus claros. Essa extrapolação não recupera as partes invisíveis do objeto.

Com extendTextures:true, ative patchFill:true para preencher lacunas por blocos de 10 pixels. A busca usa amostras originais do grupo, compara a sobreposição e propaga deslocamentos de blocos vizinhos. Se não houver uma amostra suficiente, mantém o método anterior. minFacing entre 0 e 1 troca a projeção por textura local em triângulos vistos de raspão. Valores maiores podem alterar a vista frontal. Confira as laterais e a vista de referência. A reconstrução é estimada e pode repetir padrões.

## Ateliê 3D offline

Precisa de uma receita já alinhada à sua imagem. O exemplo `azul.js` foi desenhado para uma imagem vertical de 640 × 1280, e as coordenadas dependem dela. Para outra foto, ajuste os contornos e a câmera.

A foto só fica fiel da câmera dela. De lado aparecem borrões e partes estimadas, e esse acabamento não entra no script do Roblox. Uma cena com árvores passa de 15 MB. `--phone` deixa cerca de três vezes menor.

```sh
rtkx make bake make/examples/azul.js --ref minha-foto.jpg --viewer --out previa
```

Abra `previa/azul.atelier.html` em um navegador com WebGL 2. A página funciona sem servidor. O GLB e o HTML incorporam texturas da imagem fornecida. Revise o conteúdo antes de compartilhar.

- Arraste para deslocar a câmera. Com zoom, arraste para mudar o recorte. Dois cliques restauram a vista frontal.
- Anime aplica luz em faixas, sombras de contato e contornos. Altere a direção da luz e use o controle de comparação para revelar a vista original do mesmo ângulo.
- Relevo e Distância ajudam a encontrar volumes mal alinhados. O foco seletivo usa faixas estimadas da profundidade da malha.
- Salvar PNG captura a vista atual. O GLB contém a geometria e as texturas projetadas. Os efeitos do visor são calculados no navegador.

Em `look`, use `horizonFill:['Mar']` para estimar regiões ocultas a partir de linhas horizontais ou `verticalFill:['Cortina']` para preservar dobras verticais. Os nomes devem coincidir com os grupos da receita. A projeção só é fiel na câmera original. Um deslocamento pode revelar bordas incompletas, superfícies suspensas ou áreas estimadas. A referência não determina profundidade nem superfícies traseiras. O visor foi pensado para movimentos pequenos.

### Materiais PBR no Blender

O exemplo Marfim usa luz e materiais independentes da foto. Copie `make/examples/forge.py` e `make/examples/studio.py` para uma pasta vazia chamada `marfim`. Na raiz do projeto, execute os comandos abaixo com o Blender 5.3 disponível. Os scripts substituem suas saídas nessa pasta.

```sh
node make/pbr-source.cjs make/examples/marfim.js marfim/data.json
blender -b --factory-startup --python-exit-code 1 -P marfim/forge.py
blender -b --factory-startup --python-exit-code 1 -P marfim/studio.py
```

O primeiro script Blender gera Galeria.blend, Galeria.png e duas versões da espada em GLB. O segundo reimporta os modelos para conferir detalhes e verso. O extrator aceita outras receitas estáticas. Ajuste materiais, escala e câmeras nos scripts para outras composições.
