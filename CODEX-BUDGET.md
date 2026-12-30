# RTKX Plus — Codex Budget (experimental)

This additive change introduces two local, dependency-free commands. The Claude Code
`cost` command, MCP tools, and existing install/update configuration are unchanged.

## Quick start (Node 24+)

```powershell
node rtkx.cjs codex-cost
node rtkx.cjs codex-cost --session <session-id> --json
node rtkx.cjs codex-cost --file <rollout.jsonl> --all
node rtkx.cjs codex-budget --warn-points 15 --max-input 500000 --max-context 45000
node rtkx.cjs codex-budget --profile-preview balanced
node rtkx.cjs codex-budget --hook-config
```

If the change is integrated into the installed RTKX package, use `rtkx.cmd` on Windows
or `rtkx` in place of `node rtkx.cjs`.

### Interpretation

- Reads local Codex rollouts from `CODEX_HOME/sessions` (defaults to `~/.codex/sessions`).
  A specific ID can also be looked up in archived sessions. The CLI never outputs prompts,
  code, reasoning, command arguments or images. Do not upload raw transcripts to anyone.
- Per-turn deltas are calculated from cumulative token records; duplicate snapshots don't
  double count. Missing/reset counters and changed quota windows are marked separately.
  The model and effort are from the observed turn context. A token record is not necessarily
  a model call. Agent calls are counts in the inspected root transcript only.
- Input includes cached input; reasoning is part of output. Usage percentages are measured
  observations for a shared account window, not a guarantee of exclusive task attribution.
  The displayed last quota sample is not a live account API. A past reset is not current.
- The hook emits one short warning per threshold per turn, including a request to finish a
  safe checkpoint, group reads and avoid redundant agents. It is advisory and does not
  interrupt the process, replace outputs, bypass approvals, or enforce OpenAI's quota.
  It reads at most 2 MiB of the transcript tail per event; if a giant tool response hides
  the recent token event, it fails open rather than guessing or blocking. The state
  contains numeric counters only and lives in a local temp directory. Concurrent hook
  invocations use exclusive warning markers.
- Replay reports the first observed crossing of each selected threshold. It does not
  predict how much could have been saved or automatically halt an old session.

## Optional integration with Codex

Preview the hooks with `codex-budget --hook-config`. In a trusted test project, review
the emitted command/path, merge only these handlers into the project's existing
`.codex/hooks.json` (do not replace unrelated hooks), and review/trust the hook via
Codex's normal UI. Use Node 24 and the full absolute path to the tested RTKX CLI.
It uses documented `UserPromptSubmit` and `PostToolUse` events. Only successful
client integration establishes that your desktop version dispatches those events;
some clients/surfaces do not.

Preview an isolated configuration with `--profile-preview balanced` (60k compaction,
one concurrent subagent) or `strict` (45k compaction, single-agent). These are candidate
settings for supported Codex clients, not applied automatically. The recommended path
is begin with balanced and compare the actual result before choosing strict.
Use a project-scoped config or a named profile after reviewing existing settings;
do not overwrite your global config. Compaction too early can add overhead and lose
important context. Keep quality checks and a local checkpoint. Neither profile changes
the model or account limits.

Official references:
- https://developers.openai.com/docs/hooks
- https://developers.openai.com/ja-JP/docs/config-file/config-reference
- https://help.openai.com/pt-br/articles/20001625-understanding-chatgpt-and-codex-shared-usage-limits

## Evidence

The synthetic test fixture reproduces numeric deltas from the observed Fatal Kick turn:
5% to 95% used in seven minutes, 4,616,780 input (4,540,823 cached and 75,957 uncached),
9,998 output, 55 exec calls, 3 spawn calls, 12 exec calls with RTKX. The fixture contains
only invented message text and aggregate numerical observations. It does not recreate the
original 69 token records and is not a measurement of the new implementation saving tokens.

Run `node --test codex-cost.test.cjs`. Full regression requires the repository dependencies.
For an A/B benchmark, use matching game tasks, same model, effort and environment,
quality rubric, tool completion and actual input/cache/output plus observed quota.
Check wall time/overhead, repeated reads, warnings and model outcome. Use consented test
sessions and avoid wasting the user's remaining quota. Compare at least 3 runs per arm.

## Atribuição de gasto por ferramenta (Codex Audit)

```powershell
node rtkx.cjs codex-audit --session <ID>
node rtkx.cjs codex-audit --file <rollout.jsonl> --json
node rtkx.cjs codex-audit --bytes-only
```

As categorias distinguem leitura, pesquisa, visual/imagens, testes, alterações,
agentes, planejamento, outras ações e conjuntos mistos. A identificação é uma heurística
do nome da chamada e das referências estáticas a ferramentas dentro de Code Mode;
uma referência JavaScript não confirma execução da chamada interna. Não há estimativa
de tokens para imagens codificadas em base64. Contagem textual usa o vocabulário
o200k_base e uma amostra limitada a 200 mil caracteres; não equivale ao tokenizer
privado do Astra. Sem o tokenizer, informa apenas bytes.

Cada saída é associada ao ID da chamada, quando fornecido. Um grupo misto não é
dividido arbitrariamente. A entrada observada é o delta REAL dos contadores entre
eventos de uso, agrupado segundo as saídas registradas entre as duas amostras
(ou sem saída). Trata-se de associação temporal, inclui toda a conversa relida
e NÃO representa custo isolado ou causado por aquela ferramenta. O crescimento de
contexto registrado é a variação positiva observada, não uma dedução de causalidade.
Chamadas repetidas com argumentos idênticos e respostas iguais são contadas por
hash temporário; o conteúdo não é salvo nem exibido. Uma repetição pode ser
legítima se arquivos ou estado mudaram. O original nunca é modificado.

Próximos passos baseados no relatório: priorizar o maior volume de saída, eliminar
releituras desnecessárias com invalidação após mudanças, separar chamadas mistas
e comparar capturas apenas quando houver uma questão visual concreta. A medição
não substitui a validação da qualidade do resultado.

O perfil strict também sugere `tool_output_token_limit = 6000` em clientes que
suportem a opção. Isso reduz o limite de saída individual mantida no histórico,
mas pode cortar detalhes. Não é aplicado ao perfil balanced nem automaticamente;
use leitura seletiva/recall e preserve o log de teste original. O auditor por
padrão evita tokenizar todas as saídas históricas: identifica e mede só o último
turno, usando a amostra anterior como referência; `--all` opta pela auditoria
completa.
