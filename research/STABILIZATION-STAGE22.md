# Stage 22 — Estabilização e barreira de validação

Base: ZIP stage 21. Mantida a versão 0.7.0-beta.3 e a publicação remota intactas. Nenhuma nova dependência nem alteração no catálogo MCP. Não é candidato aprovado para lançamento.

## Correções

- `bounded-file.cjs`: leitor de bytes compartilhado entre fonte de contexto, configuração/catálogo MCP e evidência binária do diário. Limite efetivo de bytes (máximo global 4 MiB); rejeita não-regulares, crescimento, mudanças observáveis de metadados e substituição observável de caminho durante a leitura. Compara identidade e timestamps em nanossegundos. Usa flags POSIX de não bloqueio e não seguimento do último link quando disponíveis; Windows mantém as verificações de metadados. Para fontes de projeto e diário, exige caminho resolvido canônico; configuração local continua aceitando aliases. Não protege contra todas as corridas de filesystem, nem contra um adversário capaz de substituir diretórios entre chamadas; não é sandbox. A política de workspace continua obrigatória. O diário preserva a capacidade de verificar arquivos binários; o leitor de texto continua rejeitando UTF-8 inválido e NUL, e a configuração MCP preserva BOM e valida UTF-8 como antes.
- `scripts/release-check.cjs`: preflight estrito (Node 24+, dependências reais, parser TypeScript explícito, teste rápido de paridade do tokenizer), execução da lista completa de testes com TAP e falha se houver erros, cancelamentos, TODO ou skips não esperados. Exceções explícitas para teste negativo do runtime quando este existe e casos específicos de plataforma Windows. Não instala, não publica, não altera configurações do usuário. A verificação não substitui auditoria humana nem protege contra testes que tenham sido adulterados.
- CI `check.yml`: execução manual permitida, Node 24 em Windows e Ubuntu, parser opcional instalado somente para a validação; execução da barreira e benchmarks reais com artefatos. Não modifica o workflow legado de publicação nem cria lançamento; a CI nova ainda não foi executada remotamente.

## Reprodução

Com Node 24+, na cópia experimental (não na instalação global):

```sh
npm ci --ignore-scripts
npm install --no-save --package-lock=false --ignore-scripts typescript@5.8.3
export RTKX_CONTEXT_PARSER="$(node -p 'require.resolve("typescript")')"
npm run release:check
python -m unittest discover -s blender
node scripts/token-bench.cjs
node scripts/read-stability-bench.cjs /caminho/stage21
```

PowerShell: substitua `export ...` por `$env:RTKX_CONTEXT_PARSER = node -p 'require.resolve("typescript")'`. Execute os demais comandos separadamente e verifique os códigos de saída. Não publique se a validação falhar. `node scripts/release-check.cjs --preflight` apenas verifica o ambiente.

## Evidências locais

Linux Node v22.16.0, parser TypeScript global. Suíte stage 21: 267 pass, 58 fail, 11 skip. Stage 22: 277 pass, 58 fail, 11 skip, sem cancelados; multiconjunto dos nomes dos 58 testes falhos idêntico. Novos 10 testes aprovados. 28 testes direcionados passaram, incluindo a suíte de diário e leitura física. Python Blender 2/2. Preflight retorna código 1, corretamente, com Node e módulos ausentes (SDK, diff, js-tiktoken, web-tree-sitter). DNS de npm indisponível; a tentativa de baixar diretamente o pacote do tokenizer também falhou. O comparador TAP recusou explicitamente a suíte incompleta. Não foi possível executar a barreira ponta a ponta em ambiente pronto; seu parser e as recusas foram testados.

Benchmark `stage22-read-bench.json`: cinco processos por cenário e versão, alternando ordem, 100 leituras medidas por processo após cinco aquecimentos. 2000 operações, oracle verifica texto, bytes e digest exatos a cada leitura. Tempos incluem leitura e assertion; pico RSS inclui processo e fixture. Não mede rede ou IA. Medianas:

| Cenário | Stage 21 | Stage 22 | RSS antes/depois |
|---|---:|---:|---:|
| 20 linhas | 10,56 ms | 12,38 ms | 30,98 / 30,98 MiB |
| 90 mil linhas | 495,21 ms | 492,73 ms | 35,35 / 36,32 MiB |

A regressão de tempo na leitura pequena e aumento de RSS no cenário grande são registrados, não ocultados. A diferença pequena de tempo no cenário grande não demonstra ganho estável. As verificações extras justificam uma pequena sobrecarga no cenário pequeno; novos benchmarks em Windows e Node 24 são necessários. Não medimos economia de tokens. A regressão large-tail do stage 20 continua não reavaliada por este benchmark específico.

## Bloqueadores para publicação

1. Executar CI real com dependências e passar a barreira; verificar também o pacote instalado e os benchmarks em tokens reais.
2. Avaliar tarefas de agentes reais incluindo custo de ferramentas e respostas; sem isso, nenhuma alegação global de economia.
3. Testar conexão com ChatGPT/Claude e painel visual, e revisar segurança de integrações e permissões.
4. Reavaliar RAM e latência em Windows; promover somente as estratégias com evidências adequadas. Nenhuma estratégia nova foi promovida aqui.
