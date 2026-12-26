# RTKX Plus — Etapa 9: aprendizado experimental controlado

Base: ZIP local da etapa 8, derivado de aa65d44. Decisão C: aprendizado experimental controlado. Não altera a versão npm, instalação, GitHub, permissões ou catálogo MCP. Sem Codex e sem dependências novas.

## D9-01 — Registro de políticas opcional

`learning.cjs` reutiliza `auditStrategies` e `validateStrategies`, com SQLite nativo carregado apenas pelo novo comando local `learning`. Registra um experimento por escopo aberto (raiz canônica, identificador de agente, categoria e cache frio/quente), candidato e referência, hashes de builds declarados pelo operador, limites de regressão e IDs de tarefas pré-reservados. Transições transacionais:

```
freeze -> frozen -> holdout -> eligible -> start -> trial
         -> rejected          -> rejected
trial -> review -> promote -> active -> monitor -> active / rolled-back
      -> rejected                    -> rollback -> rolled-back
```

- Descoberta, holdout e teste controlado exigem 30–256 pares cada, IDs não sobrepostos, exatamente duas observações por tarefa, todos os componentes de custo, zero falhas de qualidade, ganho agregado, teste de sinais e teto de regressão individual declarado. Holdout e trial também bloqueiam p95 de custo extra positivo. Holdout e trial têm IDs pré-registrados antes de receber seus resultados. Um conjunto válido reprovado é terminal. O banco impede reutilizar IDs já reservados, inclusive em outro escopo no mesmo banco; não garante independência semântica, integridade de rótulos ou ausência de testes repetidos em outros bancos.
- Promoção explícita local, somente após review. Recomendação consultiva por escopo e hashes de builds idênticos; divergência ou ausência retorna referência. Janela de monitoramento de sete dias (decisão conservadora, relógio local); vencimento volta à referência. Nova amostra monitorada válida pode renovar a janela; não é garantia de representatividade. Monitoramento reverte estado ativo diante de qualquer falha de qualidade, estouro do limite individual ou custo agregado pior. Não executa estratégia, não modifica configuração do agente, não concede permissões, não dispara chamadas MCP. A referência é a estratégia declarada, não necessariamente a última candidata ativa.
- O banco deve ficar fora da raiz do projeto, sob controle do operador. SQLite transacional, sem criptografia em repouso. Retém identificadores, medidas numéricas e agregados; não aceita prompts, caminhos de arquivos de tarefas ou respostas brutas como observações. A descoberta detalhada é removida do registro lógico após holdout; SQLite não garante apagamento físico imediato. Limites: 64 experimentos, 32.768 IDs reservados, 4.096 eventos; recomendação volta à referência se a capacidade for esgotada. Não há compactação/arquivamento automático. Não compartilhar a pasta com ferramentas de escrita. Não exposto por MCP/HTTP.
- `source: operator-attested-measured` é declaração de procedência do operador, não prova de medição. Exige `encoding: o200k_base`. Os custos importados devem incluir instruções, definições, input, pedidos, respostas e output, inclusive retries e instrumentação relevante. O registro não mede automaticamente, nem verifica artefatos reais a partir dos hashes declarados. Requer revisão dos registros originais. Dados sintéticos e de bytes não são elegíveis. Testes unitários usam valores fabricados exclusivamente para testar transições; nunca importar como evidência real. O teste de sinais não resolve comparações repetidas entre experimentos; não promover só por p-valor.

## Uso (operador local)

```
rtkx learning DB ROOT freeze experiment.json
rtkx learning DB ROOT holdout EXPERIMENT holdout.json
rtkx learning DB ROOT start EXPERIMENT
rtkx learning DB ROOT trial EXPERIMENT trial.json
rtkx learning DB ROOT promote EXPERIMENT
rtkx learning DB ROOT recommend request.json
rtkx learning DB ROOT monitor EXPERIMENT monitor.json
rtkx learning DB ROOT status EXPERIMENT
rtkx learning DB ROOT rollback EXPERIMENT
```

`DB` é arquivo fora da raiz autorizada. `experiment.json` contém `id`, `scope: {agent,category,phase}`, `baseline`, `candidate`, `baselineBuild`, `candidateBuild` (SHA-256 hex de 64 caracteres, obtidos pelo operador dos artefatos), `maxExtra` (0..10000 tokens), `discovery` (formato abaixo), `holdoutTasks` e `trialTasks` (arrays de IDs distintos, 30..256 cada). `request.json`: somente `scope`, `baseline`, `baselineBuild`, `candidateBuild`. Cada arquivo de observações tem `source: "operator-attested-measured"`, `encoding: "o200k_base"` e `observations`: linhas `task,category,phase,strategy,verified,pass,tokens`, onde `tokens` contém `instructions,definitions,input,requests,responses,output` inteiros não negativos. `verified:true` e `pass` só podem ser atribuídos após verificação real dos requisitos; pares da mesma tarefa precisam do mesmo cenário e orçamento. Use IDs inéditos também em monitoramento. Se faltar qualquer evidência, não promova. Consulte `learning.test.cjs` somente para exemplos de estrutura (números fabricados).

## H9-02 — Simulador de seleção de skills

`node scripts/learning-bench.cjs --local-bytes` executa funções reais `findSkills`, `Context.ranges` e `checkView`, em raízes temporárias sintéticas, 36 tarefas de descoberta, 36 tarefas de holdout com domínios diferentes, quatro estratégias (padrão 5, página 1, página 10, adaptativa), cache frio e quente; mais seis tarefas de desafio em domínios inéditos, duas estratégias, dois estados de cache. Total: 600 execuções. O script compara texto integral recuperado com fonte e seleção esperada. Rótulos fixos, alvo conhecido pelo simulador (oráculo), uma leitura errada quando primeira página não inclui o alvo. Não mede julgamento de LLM ou qualidade final. A política escolhe no conjunto de descoberta o menor custo sem regressão individual; classes observáveis: consulta com hífen, frase, consulta curta; cache frio/quente. Congelada antes de comparar holdout e desafio. Não é o gate estatístico do registro (amostra por classe insuficiente), nem é aplicada ao produto.

Mede bytes UTF-8 dos pedidos lógicos, respostas, guia comum, query e saída simulada do caminho escolhido; exclui esquemas completos de ferramentas, treinamento, consulta ao registro, transporte, raciocínio e resposta real do modelo. O custo de testar alternativas é adicional e não pode ser apresentado como economia líquida. IDs de captura variam, tamanho estável neste teste. Cache quente retém conteúdo exato; verifica o hash e a vista, mede marcador de reuso e pedido. Não confundir bytes com tokens. A variante sem flag tenta usar contador real, mas falhou nesta máquina por falta do js-tiktoken.

| Classe | Cache | Escolhida | Pares holdout | Referência B | Escolhida B | Regressões |
|---|---|---|---:|---:|---:|---:|
| specific | cold | adaptive | 6 | 10180 | 7174 | 0 |
| specific | warm | adaptive | 6 | 7246 | 4240 | 0 |
| phrase | cold | baseline | 12 | 15488 | 15488 | 0 |
| phrase | warm | baseline | 12 | 9508 | 9508 | 0 |
| short | cold | baseline | 18 | 45678 | 45678 | 0 |
| short | warm | baseline | 18 | 27728 | 27728 | 0 |

Desafio: nome com hífen parece exato, mas alvo real é outra skill.

| Cache | Referência B | Escolhida B | Regressões |
|---|---:|---:|---:|
| cold | 9750 | 16148 | 6/6 |
| warm | 7246 | 10710 | 6/6 |

**Hipótese rejeitada para uso geral:** consulta com hífen não garante intenção exata. Não promover a política aprendida. Retestar com casos humanos inéditos, sem oráculo, incluindo custo de seleção, monitoramento, e falhas de recuperação. Não retreinar usando holdout ou desafio e depois reivindicar validação independente.

## Validação e limitações

Node 22.16.0 (projeto requer >=24), npm 10.9.2. Testes novos 12/12, auditores anteriores 9/9, suíte completa 147 pass / 58 fail / 1 skip; base reexecutada 135 pass / 58 fail / 1 skip; nomes das 58 falhas iguais. Python Blender 2/2. SDK MCP e js-tiktoken não disponíveis. Não há conexão real com ChatGPT, medição integral de tokens, benchmark de CPU/RAM, avaliação de LLM ou promoção de uma estratégia real. Nenhuma publicação. Próximo: captura de métricas de execuções reais com verificador de qualidade independente, testando custo de instrumentação e alternativas em modo shadow; integração explícita com clientes somente após evidência.
