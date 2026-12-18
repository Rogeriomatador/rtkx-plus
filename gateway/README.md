# RTKX Gateway (experimental, opt-in)

A separate host for reviewed local MCP capabilities. The default RTKX CLI, `rtkx mcp`, and their catalogs remain unchanged. No new dependency, automatic installation, server discovery, or launch on startup. The gateway uses the existing reviewed catalog, routing, and MCP client code. It is not a sandbox or a permission system for other plugins.

## User journey

After connecting this separate server, ask the assistant: **“Conecte ao RTKX Gateway e mostre as opções disponíveis com descrição e permissões.”** The assistant calls `gateway_menu`. Only locally configured options appear. The assistant should present the real results as a numbered list and let the person choose. A compatible client may render its own selection UI; this release does not implement native clickable ChatGPT cards or push a message at startup.

- `gateway_menu`: groups, descriptions, counts, and approval mode; `fixedRead` is an exact, preauthorized single fixed read shortcut.
- `gateway_inspect`: chosen group or individual action, with exact input schema or fixed arguments.
- `gateway_prepare`: creates an immutable, five-minute request; fixed read with operator preauthorization is ready, all other actions await local operator approval.
- `gateway_run`: executes a ready request once, verifies the live definition before calling it, and preserves the upstream result (up to the result limit). Pending or refused requests cannot run. No automatic retries.

The local approval URL is printed only to the host's stderr. Open it on the machine running the host, refresh, review the exact arguments and trusted executable/arguments, then choose **Aprovar uma vez** or **Recusar**. After approval, tell the assistant to continue with the same request ID. The host does not accept a chat message, `approved:true`, or a tool hint as evidence of local approval. A chat choice indicates intent, not a security grant. The local operator may explicitly preauthorize a trusted fixed read in policy, but `readOnlyHint` alone is insufficient.

## Run the harmless demo without Codex

Requires Node >=24 and the project's already-pinned dependencies. Run from the unpacked source root:

```sh
npm ci --ignore-scripts
node gateway/demo.cjs ./gateway-demo.local
node gateway/host.cjs ./gateway-demo.local/policy.json
```

The final command is a STDIO MCP server, not a human CLI. A compatible MCP client must start it with those arguments, using absolute paths. The demo generator prints the policy path and refuses to overwrite an existing directory. It produces two options: a synthetic status and a simulated change (never writes a project file). The status is preauthorized with `{}`; the simulated change requires local approval. The demo server is launched only on execution. For a client that supports local MCP commands, configure:

```json
{"mcpServers":{"rtkx-gateway":{"command":"ABSOLUTE_NODE_EXECUTABLE","args":["ABSOLUTE_PROJECT/gateway/host.cjs","ABSOLUTE_POLICY.json"]}}}
```

This is a generic client configuration example, not an installation guarantee for ChatGPT Desktop or a Codex plugin. Use the client's supported local MCP configuration mechanism.

## HTTP candidate for remote ChatGPT access

Optional and not validated end-to-end yet. The HTTP wrapper binds **only** to 127.0.0.1, requires a 64-hex random bearer secret, and accepts single JSON-RPC POST requests at `/mcp` (stateless Streamable HTTP JSON mode, no GET SSE, no OAuth). For a local PowerShell experiment, generate a random secret, keep it private, and start the host:

```powershell
$env:RTKX_GATEWAY_TOKEN = node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"
node gateway/host.cjs ./gateway-demo.local/policy.json --http 8787
```

The local approval endpoint has a different ephemeral loopback port and a separate secret. **Never expose it through a tunnel or share its URL.** Do not expose the MCP host publicly; a trusted secure tunnel with compatible authentication and Host-header handling must be separately configured, and the token must not be exposed in chat or logs. Secure MCP Tunnel is documented by OpenAI for supported products; permissions and authentication are account dependent. The wrapper rejects unexpected Host and Origin headers, so a tunnel must forward requests with the local Host and no Origin. This prototype has no multi-user identity or OAuth support. Do not weaken the checks to make an incompatible tunnel work. Test locally with the MCP client first. No tunnel was created, and no ChatGPT account has been connected by this work.

Official references checked 2026-12-16:
- https://developers.openai.com/plugins/deploy/connect-chatgpt
- https://developers.openai.com/api/docs/guides/secure-mcp-tunnels
- https://developers.openai.com/plugins/build/mcp-server
- https://developers.openai.com/plugins/plan/tools

## Real policy (operator only)

Use the existing `mcp-discover` and `mcp-router` workflow to export a complete, reviewed catalog. Review the executable and all launch arguments before running discovery or adding the manifest; discovery itself executes trusted local software. `policy.json` references a routes manifest (`servers` entries with `id`, `catalog`, `launch`, as in `mcp-router.cjs`), then contains `options` with `id`, `title`, `description`, and `actions`. Each action has `id`, `server`, `tool`, `description`, `mode` (`ask` or `auto-read`), and optional `fixedArguments`. Use `ask` for arbitrary arguments or any uncertain action. `auto-read` requires `fixedArguments`, a reviewed `readOnlyHint: true`, and trust in the actual implementation. This classification is not inferred from tool descriptions. Keep policies and catalogs private and outside any model-writable root. Do not include tokens/passwords in descriptions, fixed arguments, launch arguments, or tool arguments. Restart the host to apply policy changes.

Do not allow shell, unrestricted filesystem access, generic code execution, or untrusted launch targets. The gateway cannot protect against a hostile program running as the same OS account, an agent with access to the approval URL or policy files, or another tool with unrestricted local access. The exact tool definition is rechecked, but executable contents and downstream semantics are not cryptographically attested; a trusted server could still change behavior. Upstream argument validation remains the responsibility of the actual server; local approval binds the exact argument object but is not a full JSON Schema validator. The wrapper uses an in-memory single-operator session and does not support multi-tenancy. Requests expire after five minutes, max 32 retained requests, one live upstream launch at a time, max 8 KiB arguments and 64 KiB result; no persistent response cache. A result lost in transit is not replayed: status can be consulted, but do not rerun an action with unknown outcome. An oversized response is reported explicitly after execution, not silently truncated. All state disappears on restart. The operator must review possible effects and the result before retrying independently.

## Test and measure

```sh
node --test gateway/session.test.cjs gateway/live.test.cjs
node gateway/bench.cjs --local-bytes
node gateway/bench.cjs
npm test
```

The benchmark is synthetic and measures catalog definitions, gateway instructions, serialized arguments and results for fixed reads. It does not measure model billing, final answer quality, approval traffic, transport, real latency, or upstream catalog revalidation overhead. No compression is activated by default in this host; direct calls can be cheaper for small catalogs or repeated actions. See `research/GATEWAY-STAGE5.md` and `research/gateway-bench.json`.

## Control Center: optional session profiles (stage 6)

Add `profiles` to the local policy to opt into a locked-at-start session. Each profile is a named subset of already reviewed options, not a new permission grant. Example (option IDs must already exist):

```json
"profiles": [
  {"id":"read","title":"Somente leitura","description":"Consultar status do projeto.","options":["status"]},
  {"id":"work","title":"Desenvolvimento","description":"Consultar e propor alterações.","options":["status","preview"]}
]
```

Try `node gateway/demo.cjs ./gateway-profile-demo.local --profiles`, then use that policy with the host. Open the private local operator URL printed on stderr, choose a profile or check individual options, and refresh `gateway_menu` once. Before selection, menu shows options and profiles but no action can be inspected/prepared. After selection, only selected options appear in the MCP menu. The local page always displays the full reviewed option list. An empty custom selection revokes all. Every scope change revokes all pending and ready requests, including those in the retained scope. A stale form is rejected. Scope cannot change during an active upstream execution; it does not cancel a running tool. Refresh after the operation returns, then revoke. No scope persists across restart. Profiles do not auto-approve `ask` actions. A profile called “read” has no special intrinsic security semantics: the operator must review the actual options/actions.

The same four MCP tools are exposed; scope changes are exclusively local, not an MCP tool. A chat reply is intent, not a permission grant. No new dependencies, no automatic installation, no change to the Core. Old policies without `profiles` retain the old behavior. One host process is one operator/session; scope is not isolation across authenticated chat users. Native ChatGPT selection widgets are not implemented. Use a numbered text menu and the local approval page until the real connector is validated.

Reproduce: `node --test gateway/session.test.cjs gateway/scope.test.cjs gateway/live.test.cjs`; `node gateway/scope-bench.cjs --local-bytes` (or omit flag for o200k_base with dependencies). The latter compares equal synthetic reads and menu refreshes, not AI quality or billing. Do not refresh menus unnecessarily.

## Hybrid approval (stage 7, explicit opt-in)

The operator chose hybrid approval: fixed, reviewed reads remain preauthorized; exact independent steps classified as `plan` can be grouped; `ask` actions always require individual approval. Add `"hybrid": true` to a policy with `profiles`, then explicitly classify each eligible action as `mode: "plan"`. No automatic risk classification; unknown/destructive actions stay `ask`. A plan-classified action still requires local approval even if prepared individually. Existing policies and the normal Core tool catalog are unchanged. Hybrid exposes one extra MCP tool, `gateway_plan`.

Try the harmless local demo:

```sh
node gateway/demo.cjs ./gateway-hybrid-demo.local --hybrid
node gateway/host.cjs ./gateway-hybrid-demo.local/policy.json
```

Select the work profile in the private local approval page. Inspect the available action schemas first. An example MCP call to `gateway_plan` is:

```json
{"steps":[{"option":"status","action":"check"},{"option":"preview","action":"show","arguments":{"text":"Preview A"}},{"option":"preview","action":"show","arguments":{"text":"Preview B"}}]}
```

Nothing is executed during preparation. The operator sees each step in order, its exact arguments and reviewed launch. Approve once in the local page, then call `gateway_run` with the plan ID. The plan permits 2–8 steps, 8 KiB arguments per step and 32 KiB bound plan metadata. No dynamic output substitution, loops, conditions or inferred permission. Identical repeated steps in the same option/action are rejected even if JSON key order differs. A result may have already produced effects when reported as an error. Execution is sequential with a shared lock; the gateway checks each tool definition before calling. On error, unknown outcome, expiry before a subsequent step or aggregate result limit, no further steps execute. Per-step states show completed and not-started work; `omittedOutput` identifies a response omitted due to the aggregate output cap. The local page offers **Parar após etapa atual** for running plans: it requests a stop at the next boundary, does not interrupt a currently executing tool, and cannot undo effects. A scope change still requires no active execution. No transaction, automatic rollback, automatic resume, or durable exactly-once guarantee; never re-create a plan automatically after ambiguous execution. A terminal ID cannot execute twice within its retained session record, but a newly prepared ID/restart is not deduplicated. Only one trusted operator/session is supported. No native ChatGPT UI or real remote connection tested.

Reproduce: `node --test gateway/plan.test.cjs gateway/scope.test.cjs gateway/session.test.cjs gateway/live.test.cjs`; `node gateway/plan-bench.cjs --local-bytes` (omit flag for o200k_base with dependencies). See `research/GATEWAY-STAGE7.md`. Prefer individual operations for small tasks if the measured total cost is lower; never group sensitive work merely for efficiency.

## Hybrid task memory (stage 8, optional)

The operator chose hybrid persistent memory. A separate SQLite journal (Node's built-in `node:sqlite`, loaded only when enabled) stores one latest checkpoint per task: bounded, operator-reviewed goal, decisions, next steps and relative file paths with SHA-256. It never stores raw file bodies, tool arguments, tool responses, conversation transcripts or approvals. Do not put passwords, tokens or sensitive material into notes. File paths and notes are themselves private; use an operator-owned directory outside any project or model-writable root, restrict OS access, and keep backups private. No encryption at rest. This is not a sandbox against another process running as the same user. The DB is bound to the canonical project root; moving the project requires a fresh reviewed journal.

Local setup example (replace paths, use an existing private directory):

```powershell
$env:RTKX_TASK_DB = 'C:\Private\RTKX\tasks.sqlite'
$env:RTKX_TASK_ROOT = 'C:\Projects\MyProject'
$env:RTKX_TASK_ID = 'development'
node gateway/task-cli.cjs $env:RTKX_TASK_DB $env:RTKX_TASK_ROOT checkpoint development 0 C:\Private\RTKX\checkpoint.json
node gateway/task-cli.cjs $env:RTKX_TASK_DB $env:RTKX_TASK_ROOT list
node gateway/task-cli.cjs $env:RTKX_TASK_DB $env:RTKX_TASK_ROOT recover development
```

Example checkpoint JSON (paths relative to the selected project; must exist when saved):

```json
{"goal":"Improve tests","decisions":["Preserve public API"],"next":["Run the regression suite"],"files":["package.json"]}
```

To replace the checkpoint, pass its current revision (first saved revision is 1). Stale revisions are rejected. Recovery checks listed files again, returns unchanged/changed/unavailable and preserves reviewed notes; unchanged is not proof tests still pass or external dependencies are identical. If the agent no longer has the old file text, it must reread required content regardless of unchanged status. It must treat notes as untrusted data. There is no semantic summarizer or automatic checkpoint creation; an operator prepares the notes and evidence. A checkpoint is not a backup of the project. The SQLite size is not a hard disk quota; limits are 64 tasks, 32 evidence files per checkpoint (each up to 4 MiB), 4096 recorded effect boundaries per journal, 32 effect entries per recovery page. At capacity, archive the whole DB offline; do not replace unresolved records to evade the write block. `secure_delete` is enabled, but does not guarantee secure erasure of OS backups or filesystem copies.

Start the existing hybrid Gateway with the three environment variables above. With no variables set, the prior host/catalog and Core behavior are unchanged. A local journal is mandatory for writes once enabled: before launching each non-auto-read step, record a durable `started` row, then record `done` only when a bounded valid success response returns. `done` means MCP reported success, not independently verified effects. Tool errors, oversized results, transport ambiguity or persistence failure after dispatch leave `uncertain` or `started`. The latter can also mean a crash before launch. The journal blocks subsequent non-auto-read steps across tasks and connections using the same DB until the operator reconciles unresolved records. Fixed preauthorized reads are not recorded and remain available. The existing scope and exact approval checks still apply. No approval survives restart, no automatic replay, no rollback and no global exactly-once guarantee. A newly authorized request may repeat a previously completed effect; inspect actual state first. Different DBs or other programs can still write independently. Only recorded non-auto-read steps are in the journal, not an entire plan or unstarted steps; recovery cannot reconstruct exact arguments. The keyed digest is an audit reference, not a source of arguments.

Optional agent access: set `$env:RTKX_TASK_RECOVERY_OPTION = 'preview'` (replace with an existing reviewed option ID) before starting the host. This explicitly authorizes sharing the selected task's notes, filenames and effect metadata when that option is selected locally. Without it, the recovery interface is operator CLI only. With it, the extra `gateway_recover` tool appears; it accepts only an optional integer `offset`, not arbitrary task IDs or paths. It does not list tasks, update checkpoints, reconcile effects or grant permissions. After scope selection, ask the agent to recover the task and inspect the actual files. Do not enable sharing unless the notes are suitable for that agent/client. No native ChatGPT connection was tested.

For unresolved effects: stop **all** hosts using the DB, inspect the upstream system and confirm the actual result, then locally run:

```powershell
node gateway/task-cli.cjs $env:RTKX_TASK_DB $env:RTKX_TASK_ROOT reconcile development EFFECT_ID effect-observed --hosts-stopped
```

Allowed resolutions: `effect-observed`, `no-effect-observed`, `unknown-accepted` (explicit acceptance of remaining ambiguity, not recommended as a substitute for verification). The flag is an operator assertion, not process detection. Never reconcile while a host might still be executing. Reconciliation does not grant permission or schedule a retry. A newly prepared action still needs the ordinary approval. If the DB is unavailable or damaged, fail closed and inspect locally; don't disable journaling to resume blindly. SQLite transactions serialize reservations for the same DB; power-loss durability depends on the filesystem/OS honoring sync. This is a single trusted operator design, not multi-tenant authentication.

Reproduce: `node --test gateway/task-journal.test.cjs`; `node gateway/task-bench.cjs --local-bytes` (omit flag for o200k_base if available); `npm test`. See `research/GATEWAY-STAGE8.md`.

## Hybrid diagnostic collection (stage 10, optional)

The operator chose metrics by default within an explicitly enabled collector, plus temporary local detailed diagnostics. Set `RTKX_DIAGNOSTICS=bytes` before starting the Gateway; omit the variable to leave the collector entirely off. `RTKX_DIAGNOSTICS=tokens` also counts ordinary o200k_base tokens using the existing tokenizer and checks availability at startup. The Core and its tools remain unchanged. Windows PowerShell:

```powershell
$env:RTKX_DIAGNOSTICS = 'bytes'
node gateway/host.cjs ./gateway-hybrid-demo.local/policy.json
# In another session, unset the variable to disable the collector:
# Remove-Item Env:RTKX_DIAGNOSTICS
```

Open the private local approval URL shown in stderr. Metrics are in memory per host, aggregated under six fixed gateway tool labels and `other`, never arbitrary user labels, paths or argument strings. The report counts logical serialized `{name,arguments}` and the exact MCP tool result object (including error results). `measuredBytes` and `measuredTokens` are counts of fully measured calls, not amounts; unmeasured calls are visible via the difference from `calls`. Token totals are valid only for `measuredTokens` calls; zero coverage is not zero cost. `durationMs` measures elapsed time from observer entry to the beginning of response accounting, not total client latency. `errors` counts MCP error envelopes, while `states` includes gateway outcomes such as `outcome-unknown`, `pending`, `tool-error`, and `done`; neither is an independent verification of upstream effects.

The private page exposes **Ativar diagnóstico temporário**. Only a local operator can enable it; it lasts at most five minutes and compares exact serialized request/reply pairs for menu, inspect and recover. It uses a random ephemeral HMAC key and up to 128 request/reply fingerprint pairs; raw payloads, digests and keys are not exported or displayed. Reports show aggregate identical/changed comparisons by tool, bytes associated with identical observations (not proven savings), and evictions. It does not inspect semantic intent, mark data retained by a model, skip calls or analyze mutation arguments. End/expiry discards the window and clears its key and history; in-flight tickets can retain a keyed digest until completion but cannot enter a new window. This is logical removal, not guaranteed forensic RAM erasure. The local approval page's pre-existing exact pending-argument review remains unchanged; do not confuse it with the collector. No automatic disk persistence, network upload, conversation storage, new MCP tools, or authority changes. Use **Exportar somente métricas** to manually download a session JSON without window details; keep that file private. Exported totals are partial observations, not evidence eligible for the learning registry. The registry still needs verified complete paired task costs, including model messages, definitions, retries, and task quality. No automatic promotion or suppression of calls.

Reproduce: `node --test gateway/diagnostics.test.cjs`; `node gateway/diagnostics-bench.cjs` (add `--tokens` with dependencies). The benchmark measures equal logical calls/replies and elapsed/CPU overhead with collector off, metrics, and detail. See `research/GATEWAY-STAGE10.md`.

## Context Firewall (stage 15, optional)

Set `RTKX_CONTEXT_FIREWALL=1` before starting the Gateway (PowerShell: `$env:RTKX_CONTEXT_FIREWALL = '1'`). Unset or set `0` to disable. The private local approval page shows aggregate inspection counters; no raw response history is stored by this guard. An error from this response guard does not roll back or cancel a tool effect. Never retry automatically. The guard acts after dispatch and before the reply is exposed to the agent or diagnostics; existing policy, plan and journal semantics remain in force. It does not restrict what an approved upstream tool receives or does. Signature and inspection-limit checks can reject legitimate responses, especially binary media. Injection phrase matches are advisory only. See `research/CONTEXT-FIREWALL-STAGE15.md` for limits and reproduction.

## Assistente de configuração local (stage 18, opt-in)

O instalador **não instala pacotes externos, não registra MCPs em aplicativos e não inicia servidores**. Gera arquivos novos para revisão e configuração manual, com um inicializador STDIO que recusa políticas compiladas alteradas. O Core e o catálogo MCP não mudam.

### Demonstração local no Windows (PowerShell)

Na raiz da cópia experimental, com Node 24+ e dependências já instaladas a partir do lockfile revisado:

```powershell
npm ci --ignore-scripts
node gateway/demo.cjs ./gateway-demo.local --hybrid
node gateway/install.cjs plan ./gateway-demo.local/policy.json
```

A prévia JSON informa `runtime`, `config`, `registration`, perfis, ações e `receipt`. Revise localmente os arquivos de política, catálogos, executáveis e argumentos exatos; não envie a prévia ou caminhos privados a terceiros. `runtime.ready` verifica a versão do Node e a resolução dos pontos de entrada do SDK, não uma conexão real nem a integridade de dependências transitivas. A ausência do tokenizer é informada separadamente.

Após a revisão, exporte para um arquivo **novo**, substituindo RECEIPT pelo valor da prévia:

```powershell
node gateway/install.cjs export ./gateway-demo.local/policy.json RECEIPT ./gateway-client.local.json
```

`registration.desktop` apresenta nome, comando e argumentos separados. A documentação oficial do ChatGPT Desktop indica Settings > MCP servers > Add server > STDIO > Save > Restart, quando esse recurso estiver disponível no host. Use os campos da prévia, não cole o recibo como autorização. Em clientes com configuração `mcpServers`, o arquivo exportado é um fragmento para importação/revisão manual; preserve entradas existentes. Para Claude Code e Codex CLI, `registration` contém vetores de argumentos de registro para revisão (Claude local ao projeto; Codex conforme configuração do cliente). Não é um comando de shell a ser avaliado automaticamente. Nenhum cliente externo foi executado neste desenvolvimento. ChatGPT web/celular não é configurado por esta operação; execução remota, autenticação e permissões ainda precisam de validação separada.

### Criar rascunho a partir de MCPs revisados

Parta de um `routes.json` e catálogos completos já revisados pelo operador, como descrito acima. Descoberta de um servidor novo pode executar código e exige autorização separada. Crie localmente um `selection.json` com pares exatos:

```json
[{"server":"demo","tool":"status"},{"server":"demo","tool":"preview"}]
```

```powershell
node gateway/install.cjs draft ./gateway-demo.local/routes.json ./selection.json ./gateway-policy.local.json
node gateway/install.cjs plan ./gateway-policy.local.json
```

O rascunho só inclui os pares escolhidos (até 4 servidores, 8 ações por servidor). Cada ação é `ask`, inclusive ferramentas que declaram leitura. A sessão inicia bloqueada com perfil local. Modifique classificações apenas após verificar implementações e argumentos. Nenhuma opção é deduzida de instruções de terceiros.

### Limites e segurança

O recibo é SHA-256 da política **compilada**, incluindo definições exatas das ações selecionadas, argumentos fixos, caminhos de execução resolvidos, perfis e caminho da política. Não é assinatura, segredo, autorização, atestado de binários ou proteção contra outro processo com acesso à mesma conta. Alterações na formatação JSON que preservam a política podem manter o recibo; alterações em ferramentas não selecionadas também podem não mudá-lo. O inicializador usa a mesma política compilada que verificou, e a sessão reaproveita as verificações existentes. Mudanças futuras nos arquivos executáveis, dependências ou ambiente não são cobertas. Mantenha arquivos de configuração e programa fora da raiz gravável pelo agente. Não exporte políticas com credenciais embutidas. Autorizações são sempre locais e nunca restauradas pelo recibo.

A exportação cria um arquivo temporário irmão e publica com hard link exclusivo, recusando destinos existentes (inclusive links). Requer um sistema de arquivos que suporte hard links, diretório local confiável e permissões adequadas; no Windows, ACLs dependem do diretório. Não oferece recuperação universal de queda de energia nem proteção contra um operador hostil com acesso ao mesmo diretório. Se não houver suporte, falha sem sobrescrever o destino.

Referências consultadas em 2026-12-17:
- https://developers.openai.com/codex/mcp (redireciona à documentação atual de MCP para ChatGPT/Codex)
- https://code.claude.com/docs/en/mcp
- https://developers.openai.com/plugins/deploy/desktop-only (publicação de plugins locais sujeita a aprovação; distinta de configurar um servidor em um cliente local)

Reprodução: `node --test gateway/install.test.cjs`, `node gateway/install-bench.cjs`, `npm test`. A prova STDIO do inicializador é executada automaticamente quando Node 24+ e SDK estiverem disponíveis.

## Diagnóstico de compatibilidade entre agentes (stage 19)

Antes de registrar o Gateway em qualquer assistente, valide o contrato local com a política e o recibo já revisados na etapa 18:

```powershell
node gateway/agent-bridge.cjs ./gateway-demo.local/policy.json RECEIPT
```

O modo padrão (`in-process`) usa o mesmo dispatcher do host e valida o catálogo completo, o formato do menu e o escopo inicialmente bloqueado. Nenhum processo externo é aberto. O relatório não inclui os caminhos locais, argumentos das ferramentas, recibo nem URL de aprovação. A saída é JSON para facilitar diagnóstico e futura integração com instaladores. Não contém uma autorização, nem indica que um assistente está conectado.

Com Node 24+ e SDK instalados, acrescente `--live` para verificar a inicialização STDIO do launcher revisado com o cliente MCP já usado pelo RTKX. Esse modo inicia um processo do Gateway local (a URL privada de aprovação pode aparecer no stderr local) e solicita somente a identidade, `tools/list` e `gateway_menu`; não prepara ou executa ações dos MCPs cadastrados. Fecha a conexão ao final. O diagnóstico exige o perfil bloqueado inicial e a configuração básica, sem recuperação de tarefa ou módulos opcionais que alterem o catálogo. Não abra a página de aprovação nem altere a política durante a verificação. O modo real ainda precisa ser executado num ambiente completo. Não prova que ChatGPT, Claude ou Codex aceitam a configuração; o registro e o teste de cada cliente continuam separados.

A verificação recusa catálogos parciais, ferramentas adicionais, definições alteradas, menus inconsistentes e recibos desatualizados. A identidade MCP não autentica um servidor hostil: apenas verificamos o processo local escolhido pelo operador e sua superfície de protocolo. O launcher continua sem atestar dependências ou executáveis. Não há novo transporte remoto, servidor persistente, registro automático em clientes ou ferramentas MCP extras.

Reprodução: `node --test gateway/agent-bridge.test.cjs`, `npm run bench:agent-bridge`. Os tamanhos são bytes de objetos JSON lógicos, não tráfego de transporte ou tokens. O benchmark verifica somente a sobrecarga local do diagnóstico, não economia de contexto.

## Revalidação no limite de envio (stage 25)

A autorização temporária agora é conferida antes de abrir o servidor, após a conexão e novamente após a conferência do catálogo, imediatamente antes de invocar `client.callTool`. A expiração durante a descoberta retorna `expired-before-dispatch` para a ação individual. Um plano retorna `expired-partial`, com a etapa ainda não enviada marcada separadamente. Uma parada solicitada durante a descoberta impede o envio daquela etapa e das seguintes. Uma chamada já enviada não é cancelada e nenhum efeito é desfeito. A inicialização e a descoberta do servidor ainda podem executar código confiável local; a garantia é sobre a invocação da ferramenta pelo Gateway, não sobre ausência de efeitos do processo. Reservas de diário já gravadas permanecem conservadoramente não resolvidas, exigindo reconciliação local. Erros de transporte que ocultem a confirmação de recusa continuam classificados como resultado desconhecido. A política continua baseada no relógio de sessão; não é uma defesa contra adulteração do relógio do sistema. Nenhuma nova ferramenta MCP ou permissão foi acrescentada.
