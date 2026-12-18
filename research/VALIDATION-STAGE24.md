# Stage 24 — contratos de evidência e auditoria de validação

## Problema encontrado
A matriz anterior aceitava uma lista não vazia contendo `{}` como evidência de tokens, desde que a unidade tivesse uma menção ao tokenizer. A nova matriz exige um contrato por benchmark: campos inteiros, quantidades esperadas, identidades distintas, cobertura das fases, somas de custo e marcadores de verificação quando presentes. Para skills verifica a cobertura exata da fixture e recalcula os totais. Para os demais contratos, a cobertura de casos é parcial (contagens e unicidade; nem todos os nomes são conferidos). Os benchmarks continuam executando suas próprias asserções de conteúdo. SHA-256 vincula o stdout salvo de cada execução bem-sucedida ao resumo.

A validação é estrutural, não uma autenticação independente das medições. Um relatório forjado com campos coerentes ainda poderia passar no contrato; por isso a matriz executa os scripts da cópia atual e exige sucesso do processo. Bytes deliberadamente rotulados como tokens não podem ser distinguidos apenas pelos valores. Nenhuma evidência de execução em IA real, faturamento ou economia global é inferida. Não altera o Core, o catálogo MCP, as permissões ou a versão publicada.

## Reprodução
Com o parser opcional TypeScript disponível:

```sh
export RTKX_CONTEXT_PARSER="$(node -p 'require.resolve("typescript")')"
npm run validation:contracts
npm test
npm run validation:matrix -- --out evidence24 --consumer-install
```

No PowerShell, use `$env:RTKX_CONTEXT_PARSER = node -p 'require.resolve("typescript")'`. O primeiro comando de validação executa os 16 benchmarks que têm modo bytes e tenta corromper seus relatórios de três formas. Os outros quatro são explicitamente bloqueados por dependerem do tokenizer ou do MCP. O comando diagnóstico não é a barreira de publicação. O último comando exige Node >=24 e dependências instaladas; o diretório de saída deve ser novo. Instalação do consumidor somente por opção explícita.
