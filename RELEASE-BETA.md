# RTKX Plus 0.7.0-beta.1

Prévia pública para testes, não substitui a versão estável 0.6.0.

- Busca de projeto com limites explícitos, recuperação progressiva e cache por conteúdo.
- Governador de tokens e seleção de representações verificáveis.
- Benchmarks sintéticos compartilhados apenas por escolha do participante.
- Descoberta seletiva e ao vivo de catálogos MCP locais.
- Codec reversível para respostas textuais compatíveis.
- Chamadas, lotes e roteamento sequencial com configuração e autorização explícitas.

Node.js 24+. Instalação:
```sh
npm install -g --ignore-scripts https://github.com/Rogeriomatador/rtkx-plus/releases/download/v0.7.0-beta.1/rtkx-plus-local-0.7.0-beta.1.tgz
rtkx --version
```

O pacote não é um proxy transparente ou sandbox. Servidores externos podem produzir efeitos reais; não há retry automático. A paginação exige projeto inalterado. Nenhuma coleta automática de uso e nenhuma alegação de economia global ou ganho de latência. Benchmarks anteriores referem-se às versões e amostras identificadas.
