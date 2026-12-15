# Conhecimento compartilhado

O arquivo guides.json é uma coleção de procedimentos públicos que podem ser revisados e distribuídos em uma atualização do pacote. Cada pessoa pode aproveitar a solução de outra e conferir a fonte atual. As preferências de busca do perfil e as capturas privadas ficam fora desse arquivo.

Para contribuir, abra uma proposta de mudança na branch rtkx-plus de Rogeriomatador/rtkx. Inclua um único objeto por procedimento. Escreva com suas palavras, cite a documentação original e remova nomes de clientes, scripts privados e detalhes de sessões. Use uma reprodução pequena e pública. Nunca envie bancos de preferências ou gravações de sessão.

| Campo | Conteúdo |
|---|---|
| id | Identificador novo, curto e estável |
| tags | Palavras de busca, domínio e nomes de APIs |
| question | Pergunta que decide se a solução se aplica |
| method | Ação verificável com pré-condições |
| check | Resultado observável e como conferir |
| source | Documento técnico com URL HTTPS |

Execute `npm test` e `node rtkx.cjs guide "termos"` em rtkx-plus. O teste verifica formato básico, identificadores e domínios de referência. Se a proposta exigir outro domínio, justifique a fonte na revisão. O mantenedor deve verificar a reprodução, a versão da API, a compatibilidade da licença e possíveis efeitos indesejados antes da inclusão. As contribuições são dados de referência, sem comandos executados pelo mecanismo de busca. A publicação de uma ideia exige revisão humana. Uma instalação já existente só recebe novas orientações depois de atualizar o pacote.

## Referências de projeto

A arquitetura deste pacote combina recuperação local sob demanda e cache, como nos projetos [Context Mode](https://github.com/mksglu/context-mode) e [Headroom](https://github.com/headroomlabs-ai/headroom), com medição inspirada pelo [ccusage](https://github.com/ccusage/ccusage). O [Claude-Mem](https://github.com/thedotmack/claude-mem) motivou a investigação de continuidade entre sessões. [Ponytail](https://github.com/DietrichGebert/ponytail) e [Codebase Memory](https://github.com/DeusData/codebase-memory-mcp) inspiraram a busca de soluções existentes e as pistas sobre dependências. As implementações de busca, votos, orientações e comparação são próprias. A biblioteca diff calcula as edições de linhas. O SDK MCP implementa o transporte e js-tiktoken fornece o contador opcional.
