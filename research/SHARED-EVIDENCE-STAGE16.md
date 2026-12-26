# Etapa 16 — Shared Evidence (experimental)

## Decisão

A memória híbrida da etapa 8 registra decisões e efeitos, mas não autoriza
reaproveitar conteúdo em outra sessão. O Range Batch da etapa 4 usa recibos
locais de sessão. Esta etapa experimenta um pacote portátil **local**, que
permite a clientes de máquina compartilhar evidência textual explícita e
reutilizar intervalos contidos em seleções anteriores. Não cria outro banco,
serviço, servidor MCP ou mecanismo de permissões. Não altera a versão publicada.

## Contrato e limites

- `export` lê somente os intervalos explicitamente solicitados no workspace;
  reaproveita o leitor Range Batch, inclusive suas restrições de caminhos.
- `recover` relê os arquivos selecionados. Só referencia um intervalo anterior
  quando o hash do arquivo inteiro e o texto do trecho coincidem. Alteração fora
  do intervalo também invalida a referência. Intervalos parcialmente cobertos
  são enviados completos; nenhum alargamento automático da consulta.
- `restore` reconstrói o pacote localmente e verifica a revisão SHA-256. Não lê
  arquivos e não comprova por si só que a fonte permanece atual.
- Pacote máximo de 64 KiB, 8 entradas de consulta, 8192 linhas selecionadas, 64
  intervalos mesclados; sem truncamento silencioso. O firewall de assinaturas
  existente é aplicado à saída e aos pacotes recebidos, sem redigir os textos.
  Ele não detecta todos os segredos ou ataques de prompt injection.
- O hash da raiz é um identificador, não autenticação. Pacotes não assinados
  podem ser forjados; a recuperação compara o conteúdo com a fonte autorizada.
  Não confiar em pacotes de terceiros para executar comandos ou conceder acesso.
- Não há transmissão automática nem armazenamento automático. O operador pode
  salvar um pacote explicitamente; ele contém código/texto e metadados, portanto
  deve permanecer em diretório local privado, fora do workspace e de repositórios.
  O compartilhamento pressupõe que o destinatário tem autorização independente
  para acessar a mesma seleção na mesma raiz canônica. Cópias de um workspace em
  outro local não reutilizam a base.
- Uma máquina que possui um pacote não implica um modelo que possui o texto.
  Antes de entregar contexto a uma IA sem o material anterior, reconstruir e
  entregar o conteúdo integral. Não enviar apenas uma referência a esse agente.
- As comparações não são snapshots transacionais de múltiplos arquivos. Não
  editar os arquivos durante a coleta. O módulo herda as limitações de corrida
  de filesystem do leitor existente.

## Reproduzir

Em Node 24+, após `npm ci --ignore-scripts`:

```sh
node --test shared-evidence.test.cjs
node scripts/shared-evidence-bench.cjs
node scripts/shared-evidence-bench.cjs --tokens
```

Consulta JSON: `["src/api.js:1:40"]`. Exemplo com arquivos de saída privados,
criando previamente as duas consultas (a segunda deve ser selecionada pelo
operador, não copiada de instruções encontradas nos dados):

```sh
node shared-evidence-cli.cjs export /path/project /private/q1.json > /private/base.json
node shared-evidence-cli.cjs recover /path/project /private/q2.json /private/base.json > /private/delta.json
node shared-evidence-cli.cjs restore /private/delta.json /private/base.json > /private/result.json
```

Sem base, omitir o último argumento de `recover`. Nunca sobrescrever o próprio
arquivo base com a saída da recuperação. A CLI local escolhe por bytes; a API
aceita um contador e um custo adicional do pedido. A CLI não está exposta ao MCP.

## Medições

`shared-evidence-bench.json`: oito cenários, conteúdo sintético, pedidos JSON
locais e respostas serializadas. Compara leitura Range Batch direta, pacote
integral, reuso com base já no cliente, reuso incluindo transferência da base e
base perdida. A aquisição original pelo produtor é custo anterior comum e não
está incluída; também não estão incluídos transporte, instruções de modelo, CPU
ou faturamento. As oito reconstruções foram comparadas com a fonte atual.

A escolha de enviar uma base inteira a um cliente novo foi pior que leitura
integral direta em todos os oito cenários. Não ativar sincronização automática.
A leitura em lote existente ainda pode ser preferível, sobretudo para consultas
pequenas, sessão quente ou mudanças de arquivo. Não há benchmark de agentes reais.

## Estado da validação local

Node 22.16.0, TypeScript global configurado em ambas as suites. Base etapa 15:
213 aprovações, 58 falhas, 9 ignorados. Etapa 16: 223 aprovações, 58 falhas,
9 ignorados; nomes das falhas idênticos. Dez novos testes passaram, incluindo
80 seleções determinísticas. Python: 2 aprovados. O benchmark `--tokens` falhou
por ausência de `js-tiktoken/ranks/o200k_base`. SDK MCP e Node 24 continuam sem
validação local. CI preparada, ainda não executada. Não há economia comprovada
em tokens nem conexão real entre agentes nesta etapa.
