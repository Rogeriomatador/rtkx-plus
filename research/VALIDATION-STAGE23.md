# Stage 23 — Matriz independente de validação

Base stage 22; versão experimental 0.7.0-beta.3 inalterada. Nenhuma dependência obrigatória nova; nenhuma alteração no catálogo MCP ou nas políticas de autorização. A matriz é uma ferramenta de desenvolvimento, não uma alegação de release aprovado.

## Mudanças

- `npm run validation:matrix -- --out NEW_DIRECTORY` executa as verificações independentes possíveis, preserva stdout/stderr por processo e emite `summary.json`, com status `passed`, `failed` ou `blocked`. O diretório deve ser novo. Qualquer bloqueio/falha retorna código 1. Não instala nada por padrão.
- O tokenizer tem verificação de paridade independente de Node 24 e do SDK. Vinte benchmarks passam a integrar o plano; os que não dependem de transporte podem ser medidos mesmo se o SDK estiver indisponível. A matriz exige identidade de tokenizer e observações JSON e recusa evidências explicitamente medidas em bytes. Isso verifica a estrutura do relatório, não constitui uma auditoria de seu conteúdo ou da qualidade de uma IA real.
- Os dois benchmarks MCP legados aceitam `--json`, mantendo a saída antiga sem a opção. O benchmark de dependências aceita `--tokens`; em modo bytes conserva a recuperação exata, porém as chaves de custo agora são neutras (`request`, `response`, `instructions`, `overfetch`, `total`); `sourceBytes` continua sendo bytes de IO. Os resultados históricos da etapa 12 não são alterados.
- Verificação do pacote npm gera um arquivo `.tgz` real em diretório temporário, confere a identidade e a lista de arquivos necessários, recusa caminhos suspeitos e verifica tamanho e SHA-512 contra os metadados de `npm pack`. É uma verificação de integridade local, não uma assinatura de distribuição ou auditoria de segredos.
- `--consumer-install` permite explicitamente instalar o pacote em diretório temporário, sem scripts de lifecycle, sem instalação global e sem publicação. Pode usar rede; verifica versão, leitura e conexão MCP STDIO. Não instala o RTKX no computador do usuário nem registra integração no ChatGPT.
- GitHub Actions usa a matriz, coleta evidências mesmo quando outras verificações falham e não cancela o outro sistema operacional se um falhar. O workflow de publicação legado não foi alterado; não foi executada CI remota.

## Reprodução

Em um checkout isolado com Node 24+:

```sh
npm ci --ignore-scripts
npm install --no-save --package-lock=false --ignore-scripts typescript@5.8.3
export RTKX_CONTEXT_PARSER="$(node -p 'require.resolve("typescript")')"
npm run validation:matrix -- --out evidence23 --consumer-install
python -m unittest discover -s blender
```

No PowerShell, use `$env:RTKX_CONTEXT_PARSER = node -p 'require.resolve("typescript")'` no lugar do `export`. Remova `--consumer-install` para não instalar nada (a verificação de consumidor ficará explicitamente bloqueada). Não reutilize o diretório de saída. Os logs podem conter caminhos locais de diagnóstico; revise antes de compartilhar. Nenhuma métrica representa a fatura do provedor. Não publicar com bloqueios, nem promover estratégias apenas porque um benchmark foi executado.
