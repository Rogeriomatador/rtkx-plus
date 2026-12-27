# Caso real: FATAL KICK, um jogo de Roblox feito com o RTKX Plus

FATAL KICK é um jogo de Roblox em que a bola é rebatida com os pés. Ele está sendo feito em conversa com o Claude, com o Roblox Studio conectado por MCP e o RTKX Plus nas leituras compatíveis.

![Os quatro personagens na barraca do lobby](caso-fatal-kick-barraca.jpg)

## Quanto economizou

Contadores do próprio RTKX Plus 0.8.0-beta.6, lidos em 27/12/2026 com `connect` e `usage: true`. Tokens contados com `o200k_base`.

| | Chamadas | Tokens na origem | Tokens economizados | Economia |
|---|---:|---:|---:|---:|
| Uma sessão do MCP, com parte do trabalho no jogo | 93 | 395.046 | **134.723** | **34,1%** |
| Total acumulado do perfil | 410 | 1.240.525 | **501.523** | **40,4%** |

A economia já desconta as respostas e os pedidos do RTKX: 395.046 − 257.856 − 2.467 = 134.723 na sessão e 1.240.525 − 723.231 − 15.771 = 501.523 no total.

### O que esses números não dizem

- A sessão medida não cobre o jogo desde o começo. Não temos o total só do FATAL KICK.
- Medem só as leituras que passaram pelo RTKX, não a conversa inteira nem a fatura.
- O total acumulado é do perfil e pode incluir outros projetos.
- Imagens, edições e testes no Studio foram feitos por outras ferramentas e não entram na conta.
- O RTK, outra ferramenta, usada em comandos do terminal, quase não ajudou neste computador: 1,5 mil de 186,9 mil tokens (0,8%).
- É um caso de uso, não um benchmark controlado. Para comparações reproduzíveis, veja [RESULTS.md](../RESULTS.md).

## O que foi feito no jogo

- Quatro personagens próprios em R6 de blocos, com roupa, rosto, cabelo e acessórios.
- Barraca de personagens no lobby e tela com prévia 3D animada, para PC e celular.
- Tradução do jogo para inglês, incluindo os letreiros 3D.
- Ícone ao lado do nome que mostra se a pessoa joga no PC, celular ou console.

![Tela de personagens](caso-fatal-kick-tela.jpg)

## O que aprendemos

- **Olhar de vários ângulos.** Os cabelos pareciam certos de frente, mas flutuavam. Só capturas de lado, de costas e de perto mostraram o vão.
- **Separar antes de encaixar.** As malhas de cabelo geradas vinham com uma cabeça dentro. Separar as duas partes resolveu o que mudar o tamanho só escondia.
- **Gerar poucas malhas por vez.** Quinze ao mesmo tempo falharam quase todas; grupos de três funcionaram.
- **Guardar o contexto em um arquivo.** Um resumo do projeto ajudou um chat novo a entender o jogo e a conferir no Studio boa parte do que estava escrito.

O código do jogo não faz parte deste repositório.
