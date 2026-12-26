# Conhecimento compartilhado

O arquivo guides.json é uma coleção de procedimentos públicos que podem ser revisados e distribuídos em uma atualização do pacote. Cada pessoa pode aproveitar a solução de outra e conferir a fonte atual. As preferências de busca do perfil e as capturas privadas ficam fora desse arquivo.

Para contribuir, abra uma proposta de mudança em [Rogeriomatador/rtkx-plus](https://github.com/Rogeriomatador/rtkx-plus) na branch main. Inclua um único objeto por procedimento. Escreva com suas palavras, cite a documentação original e remova nomes de clientes, scripts privados e detalhes de sessões. Use uma reprodução pequena e pública. Nunca envie bancos de preferências ou gravações de sessão.

Com uma ficha JSON separada, rode `rtkx contribute ficha.json`. O comando verifica os campos, o identificador e o domínio da fonte e exibe a prévia local. Confira manualmente se o texto e o endereço podem ser públicos. Com o GitHub CLI autenticado, `rtkx contribute ficha.json --submit` cria uma issue pública em sua conta como autor. A proposta passa por revisão. Ao integrar uma sugestão, mencione a issue e credite o autor na mudança. Pull requests passam pelos testes em Linux e Windows.

## Contribuição de benchmark reproduzível (experimental)

Execute `rtkx community-bench` para comparar o JSON convencional e o formato escolhido pelo governador, preservando exatamente os mesmos resultados em quatro amostras sintéticas fixas. O relatório registra versão, codificação, quantidade de hits e contagens de tokens da resposta; não lê projetos, histórico, banco de preferências, identificadores de instalação ou informações do computador. Não envia nada por padrão. Se desejar compartilhar, revise a prévia e execute `rtkx community-bench --submit` com GitHub CLI autenticado. A issue pública usa a conta do participante; não é anônima. Os resultados são comparáveis somente com a mesma revisão do código e não representam a fatura do modelo. Um mantenedor deve reproduzir o teste e creditar as contribuições aceitas. Issues abertas não equivalem a commits nem aumentam automaticamente o contador de colaboradores do GitHub. Nenhuma submissão é feita pelo MCP ou em segundo plano.

## Como medimos a comunidade

Uma reação 👍 na [issue de uso](https://github.com/Rogeriomatador/rtkx-plus/issues/1) registra participação pública e removível. Os [dados diários](docs/data/community.json) incluem o total atual de reações, estrelas e forks, downloads dos pacotes tgz nas versões do GitHub e contas de colaboradores reconhecidas pelo GitHub. A contagem de downloads inclui verificações de instalação e repetições. O GitHub pode demorar para atribuir commits. Os [créditos](docs/contributors.md) usam os nomes públicos de usuário. O robô atualiza esses arquivos diariamente e em lançamentos. Nenhum dado de execução local é enviado para esse painel.

| Campo | Conteúdo |
|---|---|
| id | Identificador novo, curto e estável |
| tags | Palavras de busca, domínio e nomes de APIs |
| question | Pergunta que decide se a solução se aplica |
| method | Ação verificável com pré-condições |
| check | Resultado observável e como conferir |
| source | Documento técnico com URL HTTPS |

Execute `npm test` e `node rtkx.cjs guide "termos"` em rtkx-plus. O teste verifica formato básico, identificadores e domínios de referência. A documentação oficial da Godot também é aceita. Se a proposta exigir outro domínio, justifique a fonte na revisão. O mantenedor deve verificar a reprodução, a versão da API, a compatibilidade da licença e possíveis efeitos indesejados antes da inclusão. As contribuições são dados de referência, sem comandos executados pelo mecanismo de busca. A publicação de uma ideia exige revisão humana. Uma instalação já existente só recebe novas orientações depois de atualizar o pacote.

## Referências de projeto

A arquitetura deste pacote combina recuperação local sob demanda e cache, como nos projetos [Context Mode](https://github.com/mksglu/context-mode) e [Headroom](https://github.com/headroomlabs-ai/headroom), com medição inspirada pelo [ccusage](https://github.com/ccusage/ccusage). O [Claude-Mem](https://github.com/thedotmack/claude-mem) motivou a investigação de continuidade entre sessões. [Ponytail](https://github.com/DietrichGebert/ponytail) e [Codebase Memory](https://github.com/DeusData/codebase-memory-mcp) inspiraram a busca de soluções existentes e as pistas sobre dependências. As implementações de busca, votos, orientações e comparação são próprias. A biblioteca diff calcula as edições de linhas. O SDK MCP implementa o transporte e js-tiktoken fornece o contador opcional.
