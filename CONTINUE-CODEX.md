# Continuação no Codex — RTKX Plus

Aplique este patch somente em uma cópia limpa da branch `rtkx/next-tool-budget`, com base `aa65d4403696b4d895269be317d69d37959aa52c`. O ZIP completo também pode ser usado como checkout independente. A consulta remota nesta entrega retornou a base idêntica; confirme novamente antes de aplicar. Se já houver novos commits, revise e faça a integração sem sobrescrever trabalho. A versão instalada e a publicada não foram alteradas.

Leia `research/RTKX-NEXT.md`, `research/test-environment.json`, `GUIDE.md`, `RESULTS.md` e `AGENTS.md`. O objetivo é minimizar o custo total mantendo qualidade verificável. A primeira política agressiva falhou no diagnóstico, e a candidata conservadora permanece opt-in: houve regressão no conjunto de desafio. Não altere o padrão nem anuncie economia antes de validar com tokens reais.

```sh
git status --short
git rev-parse HEAD
# se estiver aplicando o patch, somente após confirmar o estado da branch:
git apply --check /caminho/RTKX-Plus-next-aa65d44.patch
git apply /caminho/RTKX-Plus-next-aa65d44.patch
npm ci --ignore-scripts
npm test
python -m unittest discover -s blender
node scripts/skill-adaptive-bench.cjs
node scripts/skill-adaptive-bench.cjs --challenge
node scripts/skill-mcp-bench.cjs
node scripts/pack-mcp-bench.cjs
node scripts/pack-bench.cjs
```

No Windows, use `npm.cmd` se necessário. Aplique o patch OU use o ZIP atualizado; não os dois. Não rode `setup`, `publish`, `contribute --submit`, instalação global ou registro de MCP sem autorização. Para o plugin, leia `plugins/rtkx-plus/README.md`, valide em cliente real e meça o custo de instruções. Não configure a raiz automaticamente.

Próxima prioridade: executar os testes bloqueados nesta sessão; medir custo o200k_base incluindo definição de ferramenta e a recuperação de erros. Criar um conjunto cego maior e uma avaliação com agentes reais. Depois implemente um experimento por vez de reuso e esquemas heterogêneos com reconstrução exata; preserve a compatibilidade. Relate fatos medidos, falhas e limitações. Não invente porcentagens nem confunda cache de prompt faturado com cache local.
