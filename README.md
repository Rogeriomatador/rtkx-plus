# RTKX Plus

Uma extensão local de exploração de arquivos para complementar o [RTK](https://github.com/rtk-ai/rtk). O RTK original está neste repositório e mantém seus próprios termos de licença.

O RTKX Plus roda localmente e usa Node.js 24 ou superior. Ele não envia conteúdo para a rede. O comando `rtkx` é independente do binário `rtk`.

## Instalação

Instale o RTK conforme as [instruções originais](../INSTALL.md) e instale o Node.js 24 ou superior. Na pasta `rtkx-plus` deste repositório, execute:

```powershell
npm install --global .
rtk --version
rtkx --help
```

O instalador global do npm cria os comandos para o usuário conforme a configuração do npm. No PowerShell, a política de execução pode exigir a chamada `rtkx.cmd`.

## Uso

```powershell
rtkx map arquivo1.luau arquivo2.md
rtkx read arquivo.luau
rtkx find arquivo.luau "nome da função"
rtkx show arquivo.luau 10:50 HASH
rtkx full arquivo.luau
rtkx ls .
rtkx wc *.luau
```

Substitua HASH pelo hash informado na prévia. Um arquivo alterado após a prévia é rejeitado quando o hash é fornecido. Os intervalos são inclusivos e começam em 1. Use caminhos entre aspas quando contiverem espaços.

As prévias são parciais e heurísticas, podendo omitir detalhes importantes. Consulte os trechos necessários antes de editar. Para testes, erros e falhas, execute o comando original e mantenha a saída completa. Arquivos com até 6 KiB são lidos por inteiro no modo `read`. As prévias maiores usam um limite padrão de 1400 bytes. Buscas ignoram caixa e podem omitir resultados. O contador `rtk gain` não inclui chamadas de RTKX.

## Claude Code

No `CLAUDE.md` global ou do projeto, acrescente:

> Use RTK e RTKX para leituras e buscas adequadas. Prévias são parciais. Recupere os trechos necessários com `rtkx show` ou `rtkx full`. Execute testes e diagnósticos diretamente e preserve stdout e stderr completos.

A extensão não instala hooks nem modifica automaticamente configurações do assistente. A integração oficial opcional do RTK está documentada em [INSTALL.md](../INSTALL.md).

## Blender

O script `blender/scene_report.py` produz um resumo JSON da cena ativa sem salvar ou modificar o arquivo. Ele informa objetos, tipos, materiais, modificadores e contagens da malha base. Os objetos selecionados vêm primeiro, com limite de 30 por padrão. O resumo informa quantos objetos foram omitidos. Contagens não incluem modificadores aplicados nem instâncias avaliadas.

No terminal, substitua os caminhos pelos seus:

```powershell
blender --background "C:\projeto\cena.blend" --python "C:\rtkx\rtkx-plus\blender\scene_report.py" -- --limit 30
```

O Blender pode imprimir mensagens adicionais. A linha que começa com `RTKX_BLENDER_REPORT` contém o JSON. Também é possível executar o script no Editor de Texto do Blender para inspecionar a cena aberta. A ferramenta não captura imagens, não verifica a qualidade visual nem altera o projeto. Confirme geometria, materiais e contexto diretamente no Blender. O script não foi testado em uma instalação real do Blender nesta versão.

## Testes e licenças

Execute `npm test` nesta pasta. O código desta pasta é disponibilizado sob a licença Apache 2.0 do repositório. Os componentes originais têm suas próprias licenças, incluindo [engine/LICENSE](../engine/LICENSE) e [proxy/LICENSE](../proxy/LICENSE). Consulte também [DISCLAIMER.md](../DISCLAIMER.md).
