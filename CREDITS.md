# Pessoas e projetos

**RTKX Plus** é um projeto de [Rogeriomatador](https://github.com/Rogeriomatador) e da equipe RTKX Contributors. [Créditos de commits](docs/contributors.md) e [histórico do GitHub](https://github.com/Rogeriomatador/rtkx-plus/graphs/contributors). A comunidade pode contribuir com testes, procedimentos e código. O projeto nasceu na pasta rtkx-plus deste [fork histórico](https://github.com/Rogeriomatador/rtkx/tree/rtkx-plus/rtkx-plus).

**RTK original** pertence a [rtk-ai e seus colaboradores](https://github.com/rtk-ai/rtk/graphs/contributors). O RTKX Plus é independente, tem implementação própria em Node.js e Python e usa o comando rtkx. O RTK nativo é opcional. Seus binários, estatísticas de uso e resultados permanecem separados. Não há afiliação oficial.

**Grafo de relações** inspirado no [Graphify](https://github.com/graphify-labs/graphify). A implementação local usa relações sintáticas com números de linha e relações dos relatórios, sem dependência de um serviço de grafo ou treinamento de modelos. Veja as [demais referências de arquitetura](COMMUNITY.md).

## Componentes

- O binário `vendor/tree-sitter-luau.wasm` veio de [tree-sitter-luau 1.2.0](https://www.npmjs.com/package/tree-sitter-luau/v/1.2.0). Gramática de Amaan Qureshi e [colaboradores](https://github.com/tree-sitter-grammars/tree-sitter-luau), [licença MIT preservada](vendor/LICENSE). SHA-256 `f1647052518f2bdfae8e8c0b033ffdeca1193d69d11c78ba20f84c8374fd0fe3`.
- [Tree-sitter](https://github.com/tree-sitter/tree-sitter) executa o parser via web-tree-sitter. O [SDK TypeScript do MCP](https://github.com/modelcontextprotocol/typescript-sdk) implementa o transporte. [js-tiktoken](https://github.com/dqbd/tiktoken) fornece o vocabulário e a expressão de segmentação para a contagem local. A implementação de [tiktoken](https://github.com/openai/tiktoken/blob/main/src/lib.rs) serviu de referência para a fila de prioridades do contador. [jsdiff](https://github.com/kpdecker/jsdiff) calcula diferenças.
- A equipe do Roblox mantém o servidor oficial do Studio. O relatório de cena roda com a API Python do Blender. Cada dependência mantém sua licença. Código próprio sob [Apache 2.0](LICENSE).
- [jpeg-js](https://github.com/jpeg-js/jpeg-js) lê fotos JPEG em `rtkx make`. A foto da torre nos exemplos do site é de danielbuechele, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/), distribuída com o [scikit-learn](https://github.com/scikit-learn/scikit-learn), aqui reduzida e com marcas de comparação.
