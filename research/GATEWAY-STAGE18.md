# Stage 18 — configuração local assistida

Base: arquivo `RTKX-Plus-next-stage17.zip`; versão 0.7.0-beta.3 mantida. Nenhuma publicação, alteração do GitHub ou instalação no computador do usuário. Nenhuma dependência nova. Decisão: começar pelo caminho STDIO local documentado, não criar túnel ou controle remoto nem tentar contornar permissões de plataforma.

Implementação: `gateway/install.cjs` (`draft`, `plan`, `export`); `gateway/launch-reviewed.cjs` (validação antes de iniciar o host); pequena refatoração de `gateway/host.cjs` para receber a política já validada. Rascunhos exigem pares exatos, catálogos completos, perfil bloqueado e ações `ask`. Exportação exclusiva sem edição automática de configurações existentes. Recibo de revisão detecta mudanças na política compilada, mas não autentica o operador nem atesta executáveis. Veja limites completos em `gateway/README.md`.

## Verificações reais

Ambiente Linux: Node v22.16.0, npm 10.9.2, TypeScript 5.8.3 global. Comparação com `RTKX_CONTEXT_PARSER` apontando para o mesmo parser nos dois checkouts:

| Suíte | Etapa 17 | Etapa 18 |
|---|---:|---:|
| Aprovados | 234 | 247 |
| Falhas | 58 | 58 |
| Ignorados | 9 | 10 |
| Total | 301 | 315 |

Os nomes dos 58 testes com falha são iguais (comparação das linhas `not ok` sem índices). A nova suíte direcionada tem 13 aprovações, zero falhas e um teste STDIO ignorado (Node 24+ e SDK). Testes Python: 2 aprovados. Instalação `npm ci --offline --ignore-scripts --no-audit --no-fund` falhou com ENOTCACHED (zod-to-json-schema 3.25.2); Node também abaixo do requisito. O tokenizer continua indisponível. A comparação não comprova ausência de regressões em caminhos bloqueados.

## Benchmark reproduzível

`node gateway/install-bench.cjs` executa 100 prévias e 100 verificações por configuração sintética (2 e 32 ações), compara os resultados, sem abrir servidores ou invocar modelo. Os resultados brutos estão em `gateway-install-bench.json`. Mede apenas tempo local e tamanho da configuração; o fragmento não inclui as definições completas das ferramentas. Nenhuma conclusão sobre tokens/faturamento. O tamanho depende de caminhos locais. Não há alteração no catálogo MCP nem chamadas adicionais ao modelo por executar a configuração local.

## Pesquisa e próximos passos

- Documentação oficial ChatGPT/Codex: configuração STDIO no desktop e compartilhamento de configuração local (https://developers.openai.com/codex/mcp). Disponibilidade depende do ambiente/host; não equivale a acesso do chat móvel.
- Claude Code: registro STDIO com separador `--` e escopo local (https://code.claude.com/docs/en/mcp).
- Publicação de plugins desktop com MCP local sujeita a elegibilidade (https://developers.openai.com/plugins/deploy/desktop-only).

Próximo bloqueio de maior valor: executar Node 24 + `npm ci` em ambiente conectado, validar handshake do inicializador, catálogo e seleção local. Depois, testar ChatGPT Desktop e demais clientes reais. Não promover integração remota, nem ampliar permissões, antes disso. A etapa 19 deve reutilizar o mesmo Gateway, não criar outro protocolo concorrente.
