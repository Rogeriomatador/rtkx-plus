# RTKX Plus · plugin Codex experimental

Este pacote local contém uma skill de integração; não instala nem inicializa o RTKX, não registra MCP automaticamente e não inclui hooks, credenciais ou serviços remotos. O manifesto `plugin.json` segue o formato portátil documentado pela OpenAI. A versão 0.1.0 identifica apenas este pacote experimental, não a CLI RTKX Plus.

## Validação manual em uma cópia de desenvolvimento

1. Confirme que a CLI da cópia de desenvolvimento usa Node 24+ e passou em `npm test`.
2. Abra o checkout como projeto confiável no Codex. A lista de marketplace da raiz fica em `.agents/plugins/marketplace.json`. Confirme que o cliente encontra `rtkx-plus@rtkx-plus-local`. Habilite-o pelo seletor do cliente; não altere uma configuração global automaticamente.
3. Se quiser MCP, configure explicitamente a raiz e a versão corretas usando `rtkx config --tools compact --root DIR` (prévia), ou `rtkx setup codex --root DIR` após revisar os argumentos. O plugin não fornece um segundo MCP nem substitui um servidor registrado. Para testar a prévia sem alterar a CLI instalada, execute `node /caminho/da/copia/rtkx.cjs config --tools compact --root DIR` e revise a configuração resultante.
4. Verifique que uma sessão nova encontra a skill `rtkx-context`, lê caminhos conhecidos diretamente, preserva falhas e não tenta acessar uma raiz não autorizada. Compare os tokens da sessão com o plugin desativado, inclusive o custo do cabeçalho e das instruções da skill.

Não validado em um Codex real nesta etapa. Não há publicação. Referência: https://developers.openai.com/plugins/build/plugins.
