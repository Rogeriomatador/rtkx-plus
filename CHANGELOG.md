# Changelog

## 0.8.0 - 2026-12-30

Versão local com análise por operação, avisos opcionais, cache de contagem por turno, páginas com limites configuráveis, reuso de linhas por recibo e relatório de comparação entre sessões. O comando `codex-check` verifica o fluxo local sem abrir uma sessão de modelo. Consulte [CODEX-FINAL.md](CODEX-FINAL.md).

## 0.8.0-beta.8 · Economia para qualquer trabalho

Até aqui o RTKX economizava em leituras específicas. Esta versão corta partes que toda conversa paga: a releitura dela a cada passo, a abertura, as imagens e passos a mais.

### Novo
- **Três ajudantes no Claude Code.** O `rtkx install` deixa os três prontos, e a IA principal chama quando compensa. `rtkx helpers off` desliga.
  - **`rtkx-work`** faz um trabalho longo inteiro com o mesmo modelo da conversa, a partir de um resumo do que é para fazer. Ele começa quase vazio, então os passos dele não releem a conversa. Quem quiser gastar menos ainda pode escolher outro modelo com `rtkx helpers --work sonnet`.
  - **`rtkx-read`** só lê e procura, com um modelo que custa 1/40 do Opus 5.6 por token. Responde com o caminho, a linha e o texto copiado.
  - **`rtkx-test`** roda o jogo aberto no Roblox Studio com o modelo barato: inicia, clica, lê o console, olha a tela e para. A IA principal recebe só o que quebrou e onde.
- **Nenhum erro escondido.** O RTKX compara a resposta do testador com o console. Erro novo que ficou de fora, “passou” com erro, jogo que nem foi iniciado ou que ficou rodando voltam para ele corrigir. Se mesmo assim faltar algo, a linha exata do erro chega sozinha à conversa principal. O que já estava no console antes do teste não conta. Fora do jogo rodando, o testador só pode olhar: o RTKX barra o que mudaria o lugar.
- **Peças aprovadas.** Quando você disser que algo ficou bom, a IA guarda o código exato com um nome: `rtkx piece add NOME`. Em outra conversa ou outro jogo, `rtkx piece use NOME` coloca o script pronto no Studio ou numa pasta, sem a IA escrever de novo. Nada entra sozinho, e usar uma peça nunca substitui o que já existe.
- **Material pronto para o ajudante de trabalho.** Antes de ele começar, o RTKX procura sozinho, sem IA, os nomes que estão no resumo e entrega o código exato de cada um, com a linha e os lugares onde aparece. Funciona nos arquivos do projeto e no lugar aberto do Roblox Studio, e tem limite de 3.500 tokens. Se nada combinar, não manda nada.
- **Contador de leitura.** Quando um pedido já trouxe mais de 25 mil tokens de leitura para a conversa principal, a IA recebe uma linha, uma vez, para passar o resto ao leitor barato.
- **Conferência das respostas do leitor.** Antes de a resposta chegar à IA principal, o RTKX compara cada linha copiada com o arquivo ou com o que o leitor recebeu. Linha trocada, valor da linha vizinha, script de nome parecido que ficou de fora e número sem prova voltam para o leitor corrigir. O que ele não consegue corrigir chega marcado como `UNCHECKED`.
- **Lembrete na hora certa.** Quando chega um pedido numa conversa com mais de 150 mil tokens, a IA recebe uma linha com o tamanho dela e a partir de quantos passos vale a pena passar o trabalho ao ajudante.
- **Nota da última conversa.** Uma conversa nova na mesma pasta começa sabendo o que foi pedido, quais arquivos mudaram e o que ficou faltando, em cerca de 200 tokens. A nota sai do registro que o Claude Code já guarda no computador: a IA não gasta nada para escrever. `rtkx last` mostra a versão completa, e `RTKX_NO_LAST=1` desliga.
- **Busca nas conversas salvas.** Quando falta um detalhe numa conversa nova, ou depois de um resumo automático, a IA procura no registro que o Claude Code já guarda desta pasta e recebe só os trechos originais, com data e quem disse. São cerca de 300 tokens por resposta. O que foi decidido por último vem primeiro. Se não achar, ela é avisada para não adivinhar. Também por comando: `rtkx past "PALAVRAS"`.
  - Nenhuma IA resume ou reescreve o texto, nada sai do computador e conversas de outras pastas não entram. Senhas, chaves e códigos de acesso conhecidos vêm escondidos.
  - Um trecho de tabela traz os nomes das colunas, e um item de lista traz o título. Assim “ainda não testei” não vira “testei”.
- **`rtkx slim`.** Mostra os plugins, conectores e skills que abrem com cada conversa e esta pasta nunca usou, com o peso de cada um. `--apply` desliga só nesta pasta, pelos ajustes oficiais do Claude Code, e `--undo` volta ao que era. Também funciona pedindo “deixe as conversas mais leves”: a IA mostra a lista e espera o seu sim.
- **Imagens no tamanho certo.** Renders, capturas de cena e imagens recém-criadas chegam sem a borda lisa e no tamanho que o detalhe pede. Letras pequenas não encolhem, e arte em pixel encolhe sem perder nenhum quadradinho. Vale também para imagens geradas por outros conectores. A imagem inteira fica a uma leitura de distância.
- **Só o que mudou.** Se só um pedaço mudou desde a última imagem, vem só ele. Se nada mudou, vem uma linha.
- **O render já traz a imagem.** No Blender, a IA não precisa de outro passo para abrir o arquivo que acabou de criar.
- **Registros e listas longas de qualquer ferramenta** perdem só as linhas repetidas. Código e arquivos lidos ficam exatos.
- **Aviso de conversa longa,** uma vez por conversa, no fim de um trabalho, quando ela passa de 250 mil tokens. Desse tamanho em diante, uma conversa nova compensa depois de uns dez passos num assunto novo, ou logo de início na volta de uma pausa de mais de uma hora. O aviso é para a pessoa e não gasta tokens.

### Corrigido
- **Árvore de objetos do Studio** pedida em outro formato respondia com erro e custava um passo. Agora responde com a árvore.
- **`rtkx cost`** agora conta as imagens pela regra atual dos modelos. Antes, uma imagem grande aparecia com um terço do peso.

### O que nenhuma ferramenta local corta
As instruções do próprio Claude Code e do aplicativo na conversa principal, o raciocínio da IA e o código novo que ela escreve. Em trabalhos curtos, um ajudante gasta mais do que economiza, e por isso não é chamado.

## 0.8.0-beta.7 · Economia medida na conversa inteira e criação mais fiel à foto

A economia que o RTKX mostrava comparava só com ler tudo por inteiro. Esta versão mede a conversa toda, com o cache, e corta o que mais pesava nas leituras do Roblox Studio.

### Novo
- **`rtkx cost`.** Lê a última conversa do Claude Code neste computador e mostra os tokens de verdade: novos, relidos do cache e escritos pela IA, quanto a abertura já pesava, o peso de cada ferramenta e a parte que passou pelo RTKX. `--days 7` soma um período. Só mostra números, e nada sai do computador.
- **Aviso de conversa pesada.** Quando a conversa já abre com mais de 80 mil tokens, a pessoa recebe uma linha, no máximo uma vez por dia. A linha não entra na conversa da IA, então não gasta tokens.
- **Depois de um resumo da conversa,** a IA recebe uma nota de cerca de 80 tokens com os scripts que já tinha lido inteiros, para pedir só as funções de que precisa.

### Menos tokens nas leituras do Studio
- **Listas de objetos em árvore.** O Studio repete o caminho inteiro em cada objeto. Agora cada nome aparece uma vez, sob o pai, e nenhum objeto, classe ou campo se perde.
- **Tabelas de números** (poses, quadros de animação) mostram o nome e a primeira linha quando o script inteiro é pedido. As linhas exatas abrem pelo intervalo.
- **Respostas grandes** vêm em partes de até 47 mil caracteres. Acima de 50 mil o Claude Code guardava em arquivo e lia tudo de novo.
- **Encurta só quando compensa.** Se neste computador as partes fechadas quase sempre são abertas logo depois, o script passa a vir inteiro de uma vez, sem os números de linha.
- **Ao abrir partes de um script,** as linhas que a IA já tem não vão de novo.
- **Console sem novidade** vira uma linha.
- Vários nomes separados por vírgula funcionam numa consulta só.

### O que o RTKX não reduz
A abertura da conversa (instruções, skills e conectores), a releitura dela a cada passo, as imagens, o código que a IA escreve e os resumos do próprio Claude Code.

### Criar a partir de foto
- **`rtkx make grid`.** Numa foto, põe réguas em pixels e linhas de perspectiva. Numa receita, diz em palavras onde o desenho está mais claro, mais escuro ou fora do lugar.
- **`grid(W,H)` na receita.** Desenha paredes, arcos e molduras nos próprios pontos da foto: `g.panel`, `g.stroke`, `g.moulding`. `g.pin` mede se um ponto está no lugar.
- **`rtkx make zoom`.** Mostra um pedaço da foto e o mesmo pedaço do desenho, ampliados lado a lado.
- **`rtkx make refine`.** O computador testa medidas e luzes contra a foto, sem gastar tokens, e grava uma receita nova sem mexer na sua.
- **`rtkx make bake`.** Põe a própria foto sobre as formas, num arquivo `.glb` e numa página que abre sem internet. Fica quase igual do ângulo da foto. De lado borra, e não entra no script do Roblox.
- **Molduras, folhas pendentes** (`frond`), raios de luz inclinados, grama e calcário com mais detalhe, copas pequenas mais leves e `look({batch:true})`, que junta peças paradas.
- **Exemplos:** uma espada de marfim e ouro que desenha sem foto, três cenas para usar com a sua foto e scripts de materiais para o Blender.
- **Ajuda curta:** `rtkx make kit grid`, `detail` ou `bake` explica cada ferramenta em até 300 tokens.

### Corrigido na criação
- **Fotos tortas.** Com a câmera inclinada, o desenho saía deslocado em relação aos pontos marcados na foto. Agora bate.
- **Várias lâmpadas perto** somam a luz de cada uma.

## 0.8.0-beta.6 · O jogo igual ao desenho

Ajustes feitos recriando uma foto dentro do Roblox Studio e comparando as duas imagens no mesmo enquadramento.

### Novo
- **`rtkx make compare FILE.js`.** Tira uma foto do Studio com a câmera da foto original, põe as duas lado a lado e diz em palavras o que difere: luz, cor de cada área, bordas e deslocamento. `--play` faz isso com o jogo rodando e `--shot IMAGEM` usa uma captura sua. A câmera do Studio volta para onde estava.
- **Raio de luz mais fino no alto:** `beam({top: .3})`.

### Corrigido no Roblox
- **O sol fica onde a receita manda.** Antes só a hora era definida, e as sombras caíam para outro lado. Hora e latitude agora saem da órbita medida no Studio.
- **O raio de luz aparece.** O Roblox só lê a transparência nas emendas do feixe, e as duas pontas eram transparentes.
- **Cenas escuras ficam escuras.** A luz ambiente segue a cor da sombra da receita, e a névoa do Roblox não põe mais azul nas sombras.
- **Sem bolinha acesa** no pé do raio.
- **Copas altas não esticam mais as folhas.** Agora são várias copas empilhadas.

## 0.8.0-beta.5 · Acertos feitos no Roblox Studio real

Primeira rodada de testes dentro do Roblox Studio de verdade.

### Novo
- **Chão e água próprios.** O mapa não usa mais o Terrain nem a água do Roblox: chão, margens, espuma, água e tufos de grama são peças do modelo. A malha usa poucas peças no plano e mais nas curvas e sob os objetos, as margens são lisas e a borda desce em rampa. `--terrain` volta ao Terrain do Roblox.
- **Lagos e rios vivos.** A superfície ondula, clareia no raso e responde a quem entra. O personagem nada, mergulha, sai pela margem ou com um pulo, e a tela muda de cor debaixo d'água. As ondas pedem **Allow Mesh / Image APIs** ligado no jogo. Sem isso, a água fica parada, mas dá para nadar.
- **Celular:** `--phone` usa menos peças de chão e tira os tufos.

### Corrigido na criação
- **A água do rio** ficava 0,4 stud alta demais quando montada com peças, e sobrava para fora do mapa.
- **O chão com `--terrain` fica na altura certa.** O Studio desenha o terreno sólido 2 studs acima do que o script calculava, e caminhos, bases de casas e cercas ficavam enterrados. A conta agora segue a altura medida no Studio.
- **Lagos e piscinas redondos sem terreno** subiam até 3 studs, porque o Roblox arredonda a altura dos cilindros de água. Agora ficam na altura da receita.
- **A Baseplate não cobre mais os lagos.** Num lugar novo, o mapa com terreno sobe o necessário e a resposta diz quanto. Com `--at`, a posição pedida é respeitada.

### Corrigido no teste do Studio
- `node scripts/studio-test.cjs` acusava erros que eram dele mesmo no som, no rastro e nas fotos durante a partida.

## 0.8.0-beta.4 · Testes e correções

Primeira beta pública da 0.8. A 0.7.0 continua sendo a versão estável. Junta tudo das betas 1 a 3, descritas abaixo, com uma rodada longa de testes.

### Corrigido na criação
- **Nada em dobro no Roblox.** Com os modelos lisos importados, pedras lapidadas, veios de luz e partes de telhados eram montados duas vezes, e alguns detalhes faltavam. Agora o mapa no Studio tem exatamente as peças do desenho.
- **Veios contornam as pedras** em vez de sair soltos do outro lado.
- **Fotos em preto e branco** não perdem mais as partes cinza. Fotos de até 120 milhões de pontos abrem, e uma foto danificada, vazia ou em WebP recebe uma explicação clara.
- **Receitas com erro** recebem uma linha simples. Tamanhos e distâncias que o Roblox não aceita são avisados antes de montar.
- **Pedidos comuns que o plano não conhecia:** casa, igreja, prisão, obby, bolo, celular, trono, helicóptero, estátua e outros.

### Corrigido nos scripts
- `Data` espera todos os salvamentos quando o servidor fecha. Antes, quem saía naquele instante podia perder o progresso. Num lugar não publicado, o jogo funciona sem salvar e avisa.
- `Combat`: paredes param o golpe, e o script do jogador não fica parado à espera do primeiro acerto.
- `Net`: limites menores que uma mensagem por segundo funcionam, e texto quebrado não passa.
- `Zone` e `Wind` atendem avatares de alturas diferentes e árvores que chegam depois.

### Corrigido na instalação
- **Voltar para a 0.7.0** com `rtkx update --to 0.7.0` tira o que só a 0.8 conhece.

### Testes desta versão

| O quê | Quantos | Resultado |
|---|---:|---|
| Objetos montados ao acaso, com folgas de propósito | 2.310 | 1.354 com folgas fechadas, 333 com aviso, nenhum solto sem aviso |
| Pedidos de uma linha, em português e inglês | 160 | todos com um plano |
| Receitas quebradas, contraditórias ou hostis | 70 | nenhuma saiu do processo fechado |
| Fotos ruins, enormes ou em outro formato | 33 | todas lidas ou explicadas |
| Atualizar da 0.6.0 e da 0.7.0, voltar e desinstalar | Windows, Linux e Mac | configurações de outros programas intactas |
| Tokens das leituras do dia a dia contra a 0.7.0 | 11 pedidos | iguais, com 3 a mais ao conectar |

- Os nomes de classes, propriedades e eventos dos scripts foram conferidos na lista pública da API do Roblox 0.751.
- `node scripts/studio-test.cjs` testa tudo no Studio real, num lugar vazio, e recusa um lugar que já tem algo de alguém.

### Limites
- **Ainda não testado:** o Roblox Studio real, o 3D Importer, partidas com vários jogadores de verdade, celular e um modelo de IA usando tudo sozinho.
- `--mesh` cria modelos temporários, que somem quando o lugar fecha. Para guardar o mapa, importe o arquivo `.gltf`.
- A skill de criação acrescenta 37 tokens a cada conversa.

## 0.8.0-beta.3 · Superfícies, encaixes, efeitos e scripts

Beta para teste. A 0.7.0 continua sendo a versão estável.

### Criação
- **Construção que se encaixa.** Um conferidor no seu computador fecha anéis, junta folgas, separa faces que piscariam, tira objetos de dentro das casas e dá o nome do que ficou solto. Não gasta tokens quando está tudo certo.
- **Meteoro refeito:** pele de rocha queimada, veios que se dividem e afinam, e cristais que nascem da pedra. `cracks` leva as rachaduras com luz pelo chão.
- **Joias:** `band` faz anéis e pulseiras em uma peça só (liso, trançado, com sulco ou com ramos) e `gem` faz pedras lapidadas com garras.
- **Galhos, raízes e veios** com `branch`.
- **Um estilo para cada pedido:** superfícies reais, `lowpoly` ou `blocks`.
- Grama, pedrinhas e grãos no chão, nuvens melhores, facho de luz com poeira, água com margem mais suave, metal com luz de estúdio e telhados, barracas, pontes e bancos com peças corrigidas.

### Efeitos e scripts
- **`rtkx script plan`**: de um pedido curto, a IA recebe o que um script excelente precisa ter e os blocos prontos que fazem a parte difícil.
- **Dez blocos em Luau:** `Combat`, `Data`, `Round`, `Zone`, `Net`, `Trail`, `Tear`, `Water`, `Wind` e `Burst`. Vão para o projeto ou para o Studio sem passar pelo chat.
- O revisor de scripts entende funções que repetem uma chamada com `pcall`.

### Otimização
- **Peso com limite.** Folhas e pedras ficam mais simples até o mapa caber em 380 mil triângulos, 500 mil com foto ou 150 mil com `--phone`.

### Medições

| O quê | Beta 2 | Beta 3 |
|---|---:|---:|
| Peças prontas com parte solta (80 casos) | 12 | 0 |
| Faces no mesmo plano, que piscam, na vila | 78 | 7 |
| Texto lido antes de criar uma espada (tokens) | 690 | 705 |
| Texto lido antes de criar uma vila (tokens) | 1.269 | 1.185 |
| Texto lido antes de criar uma cratera (tokens) | 1.152 | 1.174 |
| Contorno igual ao da imagem da espada | 92% | 92% |

| Peso no Roblox | Peças | Triângulos | Desenhos | Com `--phone` |
|---|---:|---:|---:|---:|
| Vila | 1.832 | 371 mil (era 298) | 114 | 165 mil triângulos (era 213) |
| Cratera com rio | 744 | 377 mil (era 199) | 75 | 139 mil triângulos (era 116) |
| Torre da foto, com o morro em volta | 838 | 515 mil (era 839) | 95 | 371 mil triângulos (era 499) |

- A vila e a cratera ganharam detalhe e ficaram mais pesadas que na beta 2. A torre ficou mais leve.
- Sem importar os modelos, só com peças do Roblox: vila 2.865 peças (era 2.540) e cratera 1.835.

| Script de uma espada com rastro azul, pedido em uma frase | Escrito do zero | Com os blocos |
|---|---:|---:|
| Linhas que a IA escreve | 84 | 9 |
| Tokens que a IA escreve | 558 | 124 |
| Tokens lidos antes | 0 | 547 |
| Rastro | uma cor reta, criado no servidor | camadas, aparece no clique |
| Colega de time | toma dano | não toma |

- Uma amostra de cada, escrita aqui e testada no substituto do Studio. Outra IA pode escrever melhor ou pior.
### Limites
- **Ainda não testado:** o Roblox Studio real, o 3D Importer, Windows, vários jogadores, celular e um modelo real usando tudo isso. Os scripts rodaram em um substituto do Studio.
- **Passa para o Roblox:** modelos, cores, materiais, luzes, rastros, rasgo, partículas, facho de luz e vento nas árvores. **Muda:** a imagem de cada material, o reflexo da água, as nuvens e a grama fina são as do próprio Roblox. **Precisa de ajuste no jogo:** a superfície da água que se move pede Allow Mesh / Image APIs.
- Os vídeos são desenhados aqui a partir do código dos blocos. No jogo, a fumaça e o brilho podem sair diferentes.
- Grama e grãos somam peças pequenas. `look({small:0})` tira.
- Contagens locais em o200k_base. Não estimam a fatura.

## 0.8.0-beta.2 · Folhas, água, texturas e luz

Beta para teste. A 0.7.0 continua sendo a versão estável.

### Criação
- **Folhas de verdade.** Árvores, arbustos, pinheiros, palmeiras, salgueiros e flores agora têm folhas e galhos. A árvore é feita uma vez e copiada, então uma floresta pesa pouco.
- **40 texturas feitas no seu computador**, com relevo e brilho próprios. Basta o nome do material: tijolo, telha, madeira, pedra, couro, mármore, areia, gelo.
- **Metal com reflexo de estúdio** e **água** com espelho, fundo e espuma na margem.
- **Ambiente:** `hill`, `crater`, `lake`, `river` e `beam` com uma palavra cada. O chão mistura grama, terra, areia e pedra, e o céu tem nuvens, tempestade, espaço e estrelas.
- **Detalhes que saem sozinhos:** suportes e telhas nos telhados trabalhados, frisos, janelas em treliça, flores nas floreiras.
- **Um lugar de foto vale de todos os lados.** O RTKX avisa quando falta chão no que a foto esconde, e `height` diz a altura do terreno em cada ponto.
- **Linhas suaves e pontas afiadas** com poucos pontos na receita. O ajuste automático não corta mais a ponta da lâmina nem escurece a cor da peça por causa de uma sombra da foto.

### Otimização
- **Modelos lisos e repetidos:** `NOME.models.gltf` entra uma vez pelo 3D Importer e o script copia cada modelo. Sem ele, o script monta tudo com peças nativas nos mesmos lugares.
- Peças escondidas dentro de outras são deixadas de fora.
- **`--phone`** usa menos folhas. `draw` e `build` dizem quantas peças, triângulos e desenhos o modelo pesa.
- Terreno com margens lisas e água do próprio Roblox, quando o Studio aceita.

### Economia
- **Começar uma criação em uma leitura.** `make plan` já traz medidas, linguagem e só as opções das peças que o pedido usa.
- **Respostas longas do Studio encurtadas no Claude Code:** console, listas de objetos e tabelas. Linhas que se repetem ou contam de um em um viram uma linha. Número que diz algo novo sempre fica, e o texto inteiro pode ser aberto por linhas.
- Skills de criação e de Roblox reescritas.

### Medições

| O quê | Beta 1 | Beta 2 |
|---|---:|---:|
| Vila com a mesma receita de 708 tokens (peças no Roblox) | 4.460 | 1.476, ou 2.540 sem importar os modelos |
| Texto lido antes de criar uma espada (tokens) | 1.441 em 4 leituras | 690 em 1 |
| Texto lido antes de criar uma vila (tokens) | 1.441 em 4 leituras | 1.269 em 1 |
| Cinco respostas longas do Studio, inventadas para o teste (tokens) | 20.324 | 7.150 |
| Cor da espada, diferença média da imagem depois do ajuste | não medida | 2,7 (era 11,4 antes do ajuste) |
| Contorno da espada depois do ajuste | 94,2%, com a ponta cortada | 92%, com a ponta afiada |

| Peso no Roblox | Peças | Triângulos | Desenhos | Com `--phone` |
|---|---:|---:|---:|---:|
| Vila | 1.476 | 298 mil | 87 | 213 mil triângulos |
| Cratera com rio | 531 | 199 mil | 58 | 116 mil triângulos |
| Torre da foto, com o morro em volta | 578 | 839 mil | 94 | 499 mil triângulos |

- Os modelos lisos trocam peças por triângulos. A torre pesa muito por causa das árvores em primeiro plano.
- Desenhos são uma estimativa: modelos iguais com o mesmo material contam como um.

### Limites
- **Ainda não testado:** o Roblox Studio real, o 3D Importer, Windows e um modelo real usando tudo isso. Os scripts rodaram em um substituto do Studio, e o glTF foi aberto no Blender.
- Não sabemos se os modelos criados com `--mesh` continuam no lugar depois de salvar.
- No Roblox, cada material usa a imagem do próprio Roblox. O reflexo e a espuma da água são os do jogo, e o tom de cada folha pode não aparecer.
- A economia no console vale para linhas repetidas. Uma tabela de posições diferentes quase não encolhe, de propósito.
- Contagens locais em o200k_base. Não estimam a fatura.

## 0.8.0-beta.1 · Uma foto vira modelo

### Criar mapas e objetos
- **`rtkx make`**: a IA escreve uma receita curta e o RTKX faz o resto. Não precisa de Blender nem do Studio aberto para desenhar.
- **`make photo`** mede a foto. Um objeto é recortado, endireitado e posto em papel com régua, nas medidas da receita. Um lugar recebe régua, horizonte e câmera.
- **`make draw`** desenha em 1 a 4 segundos e diz em palavras o que difere da foto, com uma imagem pequena lado a lado.
- **`make fit`** ajusta números e cores da receita até chegar perto da foto. Quem tenta é o computador, centenas de vezes, sem gastar tokens.
- **`make build`** gera o script do Roblox, só com peças nativas, e um glTF para malha lisa. **`make studio`** envia ao Studio aberto, troca apenas o modelo de mesmo nome e aceita Ctrl+Z.
- **41 peças prontas** (casa, torre, ponte, muralha, árvore, rio e outras). Árvores desviam sozinhas do que já existe, caminhos seguem o morro e casas nivelam o chão.
- **`make live`** abre uma página só sua que mostra o modelo sendo montado e segue cada mudança da receita. A IA não participa, então não há custo.
- A receita roda em um processo fechado, sem gravar arquivos, abrir programas ou usar a rede.
- Nova skill `rtkx-make`, instalada por `rtkx install`.

### Scripts
- **`op studio` sozinho** mostra todos os scripts do lugar em uma página: funções, requires e remotes enviados e ouvidos.
- **`op studio` com `view:"check"`** aponta o que vai falhar, com a linha: nome que não existe, função usada antes de criada, laço que trava, servidor e cliente trocados, remote sem par, valor do jogador usado sem conferir e dado salvo sem `pcall`.
- `rtkx luau PASTA` faz o mesmo com arquivos do disco. `--mapa` mostra o mapa.
- **Leitura direta encurtada no Claude Code.** Quando a IA lê um script inteiro do Studio por fora do RTKX, recebe as assinaturas e abre só o corpo que precisa. `rtkx hook off` desliga.

### Medições

| O quê | Antes | Agora |
|---|---:|---:|
| Conhecer 166 scripts de 5 projetos públicos (tokens) | 66.786, lendo um a um na 0.7.0 | 2.819, com o mapa |
| Dois scripts longos lidos direto do Studio (tokens) | 19.982 | 739 |
| Contorno da espada igual ao da imagem | 84,1% no primeiro desenho | 94,2% depois do ajuste |
| Definição fixa com Studio (tokens) | 405 | 408 |

- O mapa não substitui a leitura: traz nomes e ligações, e a função que interessa ainda precisa ser aberta (626 tokens no caso medido).
- Receitas dos exemplos: vila com 4.460 peças em 708 tokens, espada de imagem em 575, torre de foto com 4.600 peças em 1.208. Some as imagens que a IA olha, de 363 a 1.440 tokens cada.
- A skill nova acrescenta 37 tokens de descrição a cada sessão.
- O revisor leu 370 arquivos públicos sem travar. Fora de arquivos de teste, apontou 4 riscos e nenhum erro, e 17 trechos de sintaxe mais nova do que ele entende.

### Limites
- **Ainda não testado:** o Roblox Studio real, o 3D Importer, Windows e um modelo real decidindo quando usar tudo isso. Os scripts do Roblox rodaram em um substituto do Studio.
- As receitas dos exemplos foram escritas por uma IA durante o desenvolvimento, em mais de uma rodada.
- Uma foto mostra um lado só. As costas e o que está escondido são escolha da IA.
- Lâmina cinza em fundo cinza pode precisar de `--add` com os cantos da parte perdida.
- Contagens locais em o200k_base. Não estimam a fatura.

## 0.7.0 · Versão estável

- **`op studio` com `query`** acha o código no lugar aberto: nome da função, `Script.nome`, `Script`, `Script:10-40` ou qualquer texto. Aceita até 8 de uma vez. Cópias de backup ficam por último.
- Com um só Studio aberto, `studio_id` e `datamodel_type` são preenchidos. Com vários, continue informando a sessão.
- Scripts chegam sem o número antes de cada linha. Intervalos usam a numeração real do script.
- Script grande volta como índice, busca agrupa as linhas por script, árvore volta recuada e console longo volta resumido. O original completo segue em `recall` raw.
- Em registros locais, sem o prefixo os scripts usaram 21% menos tokens, a busca agrupada 27%, a árvore 78% e o console 32%. Cada número vale só para aquele formato, não para a sessão inteira.
- `capture` com um nome que não é definição mostra as linhas em que ele aparece, em vez de dar erro.

## 0.7.0-beta.12 · A sessão continua conectada

O número beta.11 não foi publicado.

### O que mudou
- **Conectou em uma mensagem, vale para as próximas.** Até a beta.10, o Claude Code escondia a ferramenta atrás de uma busca, a resposta da conexão só trazia o estado e os subagentes não recebiam nenhuma instrução. Agora a ferramenta entra com a sessão, e a regra de continuar usando está na definição, nas instruções do servidor e na resposta do `connect`.
- **Aviso de leituras grandes no Claude Code.** `rtkx install` acrescenta um gancho que roda depois da leitura. Se a IA ler inteiro, sem o RTKX, um arquivo de 6 KiB ou mais, ela recebe uma linha com o custo estimado e a chamada equivalente. Não bloqueia nem altera nada. `rtkx hook off` desliga, `rtkx install --no-hook` instala sem ele.
- `rtkx hook` e `rtkx savings` mostram quantas leituras grandes passaram por fora. São totais por dia, sem nomes de arquivos.
- **Mapa de arquivo menor.** Cada linha traz o nome e os parâmetros, em vez da linha inteira do código. Classes e tipos mantêm a palavra que os identifica.
- **Menos chamadas perdidas.** Um `limit` acima do máximo usa o máximo. `select` e `group` sem `fields` escolhem os campos mais comuns. `guide` sem pergunta lista os assuntos. Um caminho fora da raiz explica o que fazer.
- **Conexão mais enxuta.** Contadores zerados saíram da resposta. O espaço foi para a regra da sessão.
- **Skill `rtkx` reescrita.** O código devolvido pelo nome é exato, então a IA edita a partir dele sem ler de novo.
- `rtkx update` atualiza também a skill já instalada. Quem vem de uma versão anterior recebe o aviso `skill` ao conectar e roda `rtkx install` uma vez.
- `rtkx uninstall` remove o aviso e a skill, se ela não foi modificada.

### Medições
- **O que chega à IA**, com o Claude Code 2.1.358 real e uma API de teste local, sem modelo (`node research/session/wire.cjs`):

| Momento | beta.10 | beta.12 |
|---|---|---|
| Primeira mensagem | ferramenta escondida, sem regra | carregada, com a regra |
| Mensagem depois de conectar | carregada pela busca, sem regra | carregada, com a regra |
| Depois de `/compact` | escondida de novo, sem regra | carregada, com a regra |
| Subagente | escondida, sem regra | carregada, com a regra |
| Pedidos ao modelo para conectar | 3 | 2 |

- **Mapa de arquivo:** 41.719 → 22.408 tokens (−46,3%) nos 232 arquivos de código deste repositório com até 400 símbolos. Nenhum ficou maior (`node scripts/outline-labels-bench.cjs`).
- **Custo fixo, para comparar:** a definição foi de 393 para 402 tokens e as instruções de 83 para 89. Como a definição agora entra em toda sessão do Claude Code, uma sessão que não usa o RTKX paga cerca de 400 tokens a mais. A resposta do `connect` foi de 220 para 223.

### Não testado
- **Quanto um Claude de verdade passa a usar o RTKX.** O teste acima mostra o que chega ao modelo, não o que ele decide. `node research/session/trial.cjs --yes` mede isso e gasta tokens da sua conta.
- O aviso no Windows e no macOS dentro do Claude Code. O script do aviso e a instalação passam nos testes automáticos desses sistemas.
- Codex e Cursor com estas mudanças.

## 0.7.0-beta.10 · Cenas, modelos e brilho que corre

### Criar habilidades
- **Cutscene na receita.** `camera` faz planos com movimento, corte, zoom, inclinação e tremor. `screen` escurece o lugar, muda as cores, faz quadros de impacto em dois tons, linhas de velocidade, clarão, faixas e título. Roda no Blender, na Godot e no Roblox.
- Só quem usa a habilidade vê a cena. A mesma tecla pula. Quem pede menos movimento fica com a câmera do jogo. Câmera, luz e interface voltam no fim.
- **22 formas novas:** céu e chão de um lugar próprio, engrenagem, relógio, lótus, asa, galáxia, buraco negro, aurora, cúpula, espada, ampulheta, portal, planeta, eclipse, brilho, raízes, ruína, rastro do golpe e três livres (`lathe`, `plate`, `sweep`) para montar outros objetos. Agora são 53.
- **Brilho que corre pelas peças** com `flow`, em seis desenhos de luz.
- **Rastro feito do movimento real** da mão ou da lâmina, e peças que giram com a mão (`hold`).
- `rtkx fx plan` traz o ritmo de um golpe final: preparo, silêncio, impacto e volta. `check` avisa sobre câmera dentro do corpo ou do chão, cortes curtos demais e clarões seguidos.
- Exemplo novo `eclipse-cut`: 8,6 s, 7 planos de câmera, 55.793 triângulos.
- **Cores certas no Roblox:** o material Neon mudava os tons. Agora saem próximas das do Blender.
- O script do Roblox guarda os movimentos compactados. O exemplo novo caiu de 190 mil para 105 mil letras. O limite do Studio é 199.999, e o RTKX avisa antes de passar.

### Limites
- No Roblox, o brilho que corre precisa de **Allow Mesh / Image APIs** ligado no jogo. Sem isso, a peça aparece com o brilho parado.
- Sem som, reflexo real no chão ou sistema de partículas em massa. No Roblox, `dim` não escurece o céu do jogo: use a peça `sky`.
- **Não testado:** o importador de FBX do Studio, a edição de malhas em um jogo publicado, vários jogadores, celular, Linux e macOS.

## 0.7.0-beta.9 · Correção do vídeo das habilidades

- `rtkx fx shots --video` falhava na beta.8 com `bpy is not defined`. Agora grava o `film.mp4`, e um teste cobre o comando.
- `rtkx update` explica quando o GitHub limita as consultas, em vez de mostrar só `403`.

## 0.7.0-beta.8 · Habilidades, definição em uma chamada e modo leve

### Novo
- **Definição pelo nome em uma chamada, em qualquer linguagem do outline.** `capture` com `view:"auto"` e `query:"nome"` devolve o código exato. `file` é opcional com `--root`: o servidor procura no projeto. `query` aceita até 8 nomes e `Classe.metodo`. No terminal: `rtkx symbol PASTA nome`. Antes isso só existia para Luau e Godot, com o arquivo informado.
- Várias definições curtas voltam juntas. As longas viram uma lista com arquivo e linhas. Funções vêm antes de variáveis locais, e o código antes dos testes. As demais ocorrências aparecem em `Also`.
- Definições acima de 16 KiB devolvem o mapa interno em vez do texto.
- **Aviso de versão nova** no `connect`, no máximo uma consulta por dia ao GitHub. Quem usa a estável só é avisado de estáveis. `rtkx update --off`, `RTKX_NO_UPDATE_CHECK=1` ou `CI` desligam.
- **`rtkx update`** confere o SHA-256 e instala. `--check` só mostra. `--to VERSÃO` volta a uma versão anterior.

### Criar habilidades a partir de uma imagem ou de uma ideia
- **`rtkx fx`** mede uma imagem, cria as peças no Blender em segundo plano, compara o resultado com a imagem e gera modelos e scripts para Roblox e Godot 4. São 31 formas, incluindo raio, chama, explosão, fumaça, feixe, círculo mágico, cristais, fios e poeira.
- **`rtkx fx plan "raio azul"`** mostra o que decidir antes de desenhar e dá peças, cores, tempos e erros comuns de nove elementos.
- **Scripts da habilidade prontos:** tempo de espera, alcance e dano na hora do impacto. Uma parede protege quem está atrás dela. No Roblox, o servidor confere cada pedido. Gerar de novo não substitui os seus ajustes.
- **`rtkx fx shots --frames 12`** mostra o movimento inteiro em uma imagem, com o tempo e a fase em cada quadro. A câmera se ajusta ao efeito.
- **O corpo inteiro do personagem se move.** A IA escreve poses próprias para cada pedido, e o RTKX resolve joelhos, cotovelos, pés plantados, quadril antes da mão e o tranco dos golpes. Roda em R15, R6 e esqueletos humanos na Godot. No Roblox, não é preciso enviar animação.
- **O efeito acompanha o corpo:** sai da mão real, percorre braços e pernas e chega ao alvo. Raios trocam de desenho enquanto queimam.
- **Exemplos não são modelos prontos:** se a receita ainda tiver os movimentos, os tempos ou os desenhos de um exemplo, a ferramenta avisa.
- `rtkx fx shots --video` grava `film.mp4`. `--close` mostra só o personagem.
- O brilho dos raios usa menos triângulos: o exemplo do raio arremessado caiu de 76.098 para 21.378, com imagem quase igual.
- Efeitos de um lugar só, como raio e explosão, aparecem no alvo. Os que têm caminho, como o feixe, saem da mão.
- Posição e rotação aceitam tempos, `drag` freia o que foi atirado e `stretch` leva o feixe até o alvo real.
- Oito exemplos (raio, explosão, gelo, feixe, orbe, corte e dois com o corpo: raio arremessado e salto com golpe de fogo): `rtkx fx new` lista. Skill opcional: `rtkx skill --fx`.
- Testado com Blender 5.3, Godot 4.7.2 e Roblox Studio no Windows. No Studio: efeito, corpo em R15 e R6, golpe e dano, com um jogador e malhas refeitas a partir do FBX. **Não testado:** o importador do Studio, vários jogadores, celular, Linux e macOS.
- `rtkx guide` ganhou 17 fichas de Roblox, Godot, Blender e pesquisa. A busca aceita palavras sem acento e sinônimos, e não mistura fichas de outro motor.

### Cofre
- A busca encontra sinônimos comuns de criação de jogos, como `vfx` e `efeito` ou `lag` e `desempenho`. A palavra exata continua valendo mais.

### Modo `lean` (opcional)
- `--tools lean` troca a ferramenta por uma de cinco campos: `q`, `file`, `rows`, `find` e `since`. As outras operações continuam em `op`. O padrão continua sendo `compact`.
- `q` com `find` mostra só as linhas com o texto e os blocos em volta. A resposta diz que é parcial e lista as saídas escondidas. Antes de editar, leia as linhas exatas.
- Respostas trazem um `@id` curto. Em `since`, o servidor responde `same` se nada mudou.
- Teste pequeno: seis tarefas, duas rodadas por modo, um modelo. As 36 respostas estavam certas. Totais com o custo fixo: `lean` 2.645 e 2.750 tokens, `compact` 2.920 e 3.672, shell 4.086 e 6.314. O shell gastou menos em listar usos e em uma leitura direta de função. Não conta o reenvio do histórico a cada chamada.

### Segurança
- No Windows, nomes alternativos como `.env::$DATA`, `credentials.json.` ou o nome curto 8.3 não abrem mais arquivos bloqueados. Vale para todos os modos.
- Erros de leitura não mostram mais o caminho completo do computador.

### Luau
- Código dentro de comentários e textos não é mais devolvido como definição. Tipos com várias linhas voltam inteiros, e atributos como `@native` não atrapalham mais a leitura.
- A busca pelo nome também encontra constantes, tabelas, `require` e funções dentro de tabelas (`Config`, `M.Rates`, `Config.Hero`, `onJoin`). Antes, só funções e tipos. Em 234 arquivos de um jogo real, as 2.590 constantes, tabelas e `require` de nome único no topo dos arquivos passaram de nenhuma para 2.589 no lugar certo. Na restante, um tipo tem o mesmo nome e aparece primeiro.
- Uma linha que o parser não entende não descarta mais o arquivo: as outras funções voltam com o fim marcado com `~`.
- Tabelas acima de 16 KiB devolvem a lista das entradas, em vez de um mapa vazio.

### Corrigido
- Em JavaScript e TypeScript, `const a=1,b=2` também encontra `b`. Em Python, os atributos de classe são encontrados.
- O Digest não marca mais linhas como `0 errors` ou `failures: 0`. Se a mesma linha tiver outro sinal de problema, ela continua marcada.
- Com diagnósticos no log, o Digest acrescenta só 6 linhas comuns. No log do teste, a resposta caiu de 2.338 para 880 tokens. As linhas omitidas continuam disponíveis por `offset` e `recall`.

### Medições
- [Tarefas completas com e sem o RTKX](research/task-trial/README.md), com um modelo real. Ganha ao ler código pelo nome, perdia em log, onde agora empata com `grep`, e não ajuda a listar usos.

### Mudou
- O outline ignora chaves dentro de textos, comentários, templates e regex. Em 8.056 definições únicas de JavaScript e TypeScript, 6 terminaram na linha errada em relação ao parser oficial e 11 não foram encontradas. Em 4.031 de Python, nenhuma. Tipos genéricos longos em TypeScript são o ponto fraco conhecido.
- O texto **RTKX Plus ativado** aparece uma vez, ao conectar, e não em toda resposta. `--indicator always` restaura o anterior.
- O link do painel só é mostrado a pedido.
- As instruções para a IA cresceram 86 tokens no total (AGENTS, skill e prompt de conexão), por causa da busca pelo nome e do aviso de versão. A definição da ferramenta caiu de 333 para 331.
- Nomes curtos em Luau também encontram `Modulo.nome`.

## 0.7.0-beta.7 · Funciona em outros computadores

- **`rtkx install`** encontra Claude Code, Codex e Cursor, troca o cadastro antigo pelo desta versão, instala a skill e testa a conexão. Não precisa dos programas `claude` ou `codex` no terminal. Guarda uma cópia do cadastro anterior e não altera arquivos que não consegue interpretar. `--dry-run` só mostra. `rtkx uninstall` remove o cadastro e mantém as notas.
- **`rtkx setup`** usa o mesmo caminho quando não encontra o programa do cliente. Antes, falhava.
- Aviso claro quando o Node.js é anterior ao 24. O cadastro usa o caminho do Node que sobrevive a atualizações.
- **Busca do cofre:** palavras próximas na mesma conversa valem mais, erros de uma letra são tolerados e `query` aceita uma lista de sinônimos. No teste sintético `scripts/vault-quality.cjs`, foi de 22 para 26 acertos em 30, com cerca de 30% menos tokens por resposta.
- Testes de instalação em computador limpo no Windows, Linux e macOS.

## 0.7.0-beta.6 · Cofre

- **Cofre** de notas, pessoas, conversas e decisões em arquivos `.md` em `~/.rtkx/vault-PERFIL`, que também abrem no Obsidian. As notas antigas são copiadas na primeira abertura e o JSON original fica intacto.
- **A IA consulta o cofre:** `op:"vault"` com `query` devolve só os trechos ligados ao assunto dentro de `budgetTokens` (padrão 400), com número de linha. `title` lê a nota.
- **A IA grava só a pedido:** cria ou acrescenta. Não substitui nem apaga. Recusa textos que pareçam ter senha ou chave e oculta esses trechos nas respostas.
- Notas ligadas a arquivos do projeto avisam quando o arquivo mudou.
- **Painel:** aba Cofre com leitura em balões, busca, importação de conversas do WhatsApp ou `Nome: mensagem` e página por pessoa. Excluir move para `.lixeira`.
- Exige `--memory PERFIL`. Sem perfil, a lista de ferramentas não muda. Com perfil, custa 66 tokens a mais no início da sessão. Notas de uma linha não economizam. Meça com `node scripts/vault-bench.cjs`.

## 0.7.0-beta.5 · Godot e menos desperdício

- **Godot 4:** `view:"auto"` mapeia scripts `.gd` e devolve uma função, classe, sinal ou variável pelo nome. Cenas `.tscn`, recursos `.tres` e `project.godot` viram registros, com busca por caminho do nó. `graph` mostra scripts, instâncias, sinais, autoloads, `extends`, `preload` e chamadas.
- **Correção:** o mapa genérico omitia sem aviso nós com `groups=[...]` e deixava as propriedades fora do intervalo do nó.
- **Studio:** `script_grep` e `get_console_output` também passam pelo RTKX, com digest e recall. As instruções pedem que as leituras do Studio usem o RTKX em vez da chamada direta.
- **`--root auto`:** o servidor usa a pasta do projeto aberto no cliente. Recusa a pasta pessoal e a raiz do disco, e `connect` informa o motivo em `rootError`.
- Indicador **RTKX Plus ativado** em negrito no rodapé das respostas (`chatIndicator.markdown`).
- Pastas geradas `.godot` e `.import` ficam fora de listagens, buscas e capturas.
- Skill opcional `rtkx skill --godot` e `scripts/godot-bench.cjs`, que mede um projeto local e imprime só totais.
- Inclui as duas entregas abaixo, antes não publicadas.

## Não publicado · economia visível e skills

- Opção `--budget N` para acompanhar o consumo medido por perfil e período, com saldo ou excesso em texto e JSON. O relatório distingue chamadas sem medição, períodos sem dados e ausência de fontes para comparação.
- `rtkx connect` mostra o uso e evita exibir o endereço expirado do painel temporário.
- `rtkx savings [PERFIL] [DIAS] [--json]`: tokens economizados, porcentagem, consumo e operações que mais gastam, com tokens por chamada. Só números agregados.
- Painel: a economia vira o destaque (“N tokens economizados · X% abaixo das fontes”), com a nova lista **Onde os tokens vão** e economia por dia no gráfico. A lista de skills também lê `~/.claude/skills`.
- Skill `rtkx` 8% menor (390 → 358 tokens), com regras medidas: ler direto arquivos pequenos e intervalos únicos; repetir recall depois da compactação.
- Novas skills opcionais: `rtkx-roblox` (Studio, Luau e Blender) e `rtkx-economia`. `rtkx skill --roblox`, `--economia` ou `--all`. Só `rtkx` é instalada por padrão.
- README: tabela da economia nas 23 tarefas sintéticas, incluindo os 3 casos em que o RTKX custa mais.

## Não publicado · menos chamadas desperdiçadas

Medido em 151 chamadas reais do RTKX em sessões do Claude Code (22 com erro):

- `rtkx map DIR` e `rtkx read DIR` listam a pasta (600 e 1400 bytes, como antes) em vez de falhar com `Expected regular file`.
- `-v`, `-V` e `version` mostram a versão. Antes imprimiam a ajuda inteira (~4 KB).
- Erro de uso mostra só as linhas do comando (~60–100 bytes) em vez da ajuda inteira (~4 KB, ~1.000 tokens).
- MCP `capture` aceita caminho absoluto dentro de `--root`, com os mesmos bloqueios de segredos, pastas vendorizadas e links que saem da raiz. Fora da raiz continua recusado, e o erro diz qual é a raiz.
- Avaliado e recusado: não reenviar um `recall` repetido. Todas as 9 repetições encontradas vieram depois de compactação de contexto, quando o modelo realmente tinha perdido o conteúdo.

## 0.7.0-beta.4

- Painel 3D com carro esportivo, transições entre modelos, passeio automático e controles responsivos.
- Modo econômico opcional em Configurações. Limita a resolução do canvas e reduz a frequência de desenho entre interações.

## Não publicado · seleção de skills experimental

- `skills-find ... auto` e `capture view skills-auto`, opt-in, com limite manual preservado.
- Benchmark de seleção, custo de erros, cache frio/quente e casos de desafio, sem alegação de economia global.
- Histórico de uso diferencia os modos `skills` e `skills-auto`.
- Protótipo local skill-only de plugin Codex; não registra MCP automaticamente.
- Versão do pacote mantida até validação de release.
- Gateway separado experimental com menu de capacidades, aprovação local e transporte STDIO; candidato HTTP loopback. Nenhuma alteração no catálogo do Core.

## 0.7.0-beta.3 · Leitura adaptativa

- Intervalos exatos em uma chamada e revalidação de vistas com since.
- Registros JSON e JSONL paginados, campos aninhados, coordenadas e orçamento por resposta.
- Busca com intervalos compactos, pacotes MCP reversíveis e contador o200k_base otimizado.
- Skill opcional rtkx-bench e [23 comparações locais](RESULTS.md).

## 0.7.0-beta.2 · Busca por escopo e paginação verificada

- Busca de até oito termos em uma passagem, filtros por caminho e continuação com `--offset` sem orçamento obrigatório.
- Contagem de linhas e arquivos sem prévias com `--count` ou `countOnly:true`.
- Verificação opcional com `stamp` para detectar mudanças entre páginas. Funciona no terminal e nos dois modos do MCP.
- Seleção do maior prefixo que cabe no orçamento com menos tokenizações. O MCP compartilha o contador e mostra `usage.searchBudget` com os totais da sessão.
- A busca preserva os emojis nas bordas das prévias, percorre as linhas sem criar uma lista do arquivo inteiro e aceita arquivos que completam exatamente o teto de 32 MiB.
- O bloqueio de pastas ignora diferenças de caixa. O arquivo de controle `.git` das cópias de trabalho também fica bloqueado.
- [Estudo sintético reproduzível](RESULTS.md) com `npm run bench:search`.

## 0.7.0-beta.1 · Busca, orçamento e ferramentas externas

- Busca literal no projeto, paginação por offset e cache em memória por SHA-256.
- Orçamento de tokens com reconstrução dos hits e métricas comparáveis.
- Benchmark comunitário sintético com submissão voluntária.
- Catálogos MCP seletivos, descoberta stdio, codec reversível e chamadas explícitas, incluindo lotes e roteamento sequencial entre servidores.
- Prévia pública experimental: mantém a 0.6.0 como estável. Não é proxy transparente nem sandbox. Sem telemetria automática e sem alegação de economia global de agentes.

## 0.6.0 · Consultas automáticas e registros reversíveis

- O modo auto escolhe entre leitura direta, símbolos, Digest, função Luau e registros compactados. Valores comuns, sequências de nomes, propriedades, malhas, materiais e caminhos são verificados por reconstrução local.
- Funções Luau com nome único têm leitura direta pelo intervalo sintático. Perfis locais podem reutilizar posições após verificar a fonte completa.
- O Digest preserva cada linha de diagnóstico identificada, inclusive duplicatas, números, pilhas e mensagens longas, em todas as páginas. Testes e falhas continuam exigindo a saída original.
- Definições MCP compactas menores. A contagem persistente separa chamadas simultâneas.
- [Medições lado a lado](RESULTS.md) com o cliente MCP e testes de reconstrução.

## 0.5.0 · Para qualquer projeto

### Novo
- **Projeto inteiro com `--root DIR`.** A IA lê qualquer arquivo de texto da pasta pelo caminho relativo, sem cadastrar arquivo por arquivo. Segredos (`.env`, chaves, `.pem`, credenciais, bancos) e pastas geradas ou de terceiros (`.git`, `node_modules`, `dist`, `build`, ambientes Python) ficam bloqueados. Links que saem da pasta são recusados. Sem arquivo, `capture` lista o projeto com uma linha por pasta e aceita glob (`*.ts`) ou um trecho do nome.
- **`view:"outline"` para qualquer linguagem.** Funções, classes, tipos e títulos com o intervalo `início-fim` de cada um, em JS/TS, Python, Go, Rust, Java/C#/Kotlin, C/C++, Luau, Markdown e INI. No Luau os fins vêm da árvore sintática. Nas outras linguagens vêm de chaves, indentação ou títulos, e `~` marca os fins estimados. Na CLI: `rtkx outline arquivo`.
- **`view:"digest"` para logs e saídas de teste.** Agrupa linhas repetidas ou quase iguais (números, horários e hashes variando) e marca com ↺ os padrões já vistos. Linhas com erro, aviso, falha, exceção ou trace nunca são descartadas. Quando não há repetição, o original volta intacto. Na CLI: `rtkx digest arquivo`.
- **Vídeo dentro da conversa (MCP Apps).** Clientes compatíveis (Claude.ai, Claude Desktop, VS Code Copilot, ChatGPT e outros) recebem uma ferramenta `connect` com um player embutido, que toca o clipe e mostra versão, Studio e economia. Clientes sem suporte continuam com o texto e o link, sem custo extra.
- **Economia acumulada.** Com `--memory`, `connect usage:true` soma `savedBytes` e, com `--meter`, `savedTokens` da sessão e de todo o histórico local. São gravados apenas números.
- **Skill para Claude Code e Codex.** `rtkx skill` instala `skills/rtkx/SKILL.md`, que ensina o fluxo econômico: outline ou digest, depois recall exato.
- `scripts/outline-bench.cjs` mede tarefas reais (achar uma função e lê-la exatamente) contra a leitura do arquivo inteiro.

### Melhorado
- O servidor guarda 12 capturas em vez de 6, com limite total de 32 MiB.
- A detecção de símbolos que prioriza buscas agora cobre muitas linguagens, não apenas Luau e Python.
- As instruções do servidor ensinam a IA a pedir outline ou digest antes de ler arquivos inteiros. As descrições das ferramentas ficaram mais curtas.
- O link do clipe aponta para `releases/latest` e não expira a cada versão.

### Compatibilidade
- `connect usage:true` agora devolve o campo `usage` (antes `priorUsage`), com `savedBytes`, `savedTokens` e `lifetime`.
- Os comandos, vistas e parâmetros da 0.4 continuam iguais.

### Próxima prévia — etapa 2 experimental (não publicada)

- Catálogos heterogêneos `tools-auto-v2` / `tools-v2`, expansão local e seleção de formato por custo medido.
- Reuso de metadados `skills-verified` por recibo de sessão, com revalidação e fallback integral.
- `strategy-audit`: auditoria pareada de custo total e qualidade, somente shadow mode.
- Métricas agregadas no painel temporário; flag MCP `--experimental next-context` mantém a listagem padrão.
- Testes e benchmark reproduzível, resultados de bytes e regressões documentados; integração MCP real pendente.
