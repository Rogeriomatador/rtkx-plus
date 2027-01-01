# Conecte ao RTKX Plus

No Windows x64, o pacote V8 inclui Node.js 24 e as dependências. Requer Windows com tar.exe e um cliente compatível instalado. Prévia da comunidade sobre 0.8.0-beta.9, separada da versão estável. O cliente pode solicitar autorização ou reinicialização. Um chat com acesso só à web consegue orientar a instalação. A execução precisa de terminal autorizado no computador de destino.

## Pedido para copiar

> Conecte ao RTKX Plus de https://github.com/Rogeriomatador/rtkx-plus. Se faltar, autorizo baixar e instalar a prévia V8 para este aplicativo no meu PC conforme CONECTAR.md. Verifique o SHA-256 e teste o MCP. Preserve outras configurações.

## Para a IA com acesso ao terminal local

1. Procure primeiro a ferramenta MCP `connect` ou `rtkx` com `{"op":"connect","usage":true}`. Se responder, informe a versão e o estado do Studio. Não reinstale. Se o cliente já tiver um cadastro, verifique a configuração e o caminho antes de alterá-lo.
2. Se o usuário autorizou a instalação e o Windows for x64, use o bloco PowerShell abaixo. Selecione o cliente deste usuário. Os nomes são `desktop` (Claude Desktop), `claude` (Claude Code), `codex`, `cursor` e `gemini` (Gemini CLI). Use `auto` quando houver apenas um cliente detectável. Para vários, use o solicitado. Sem indicação clara, confirme qual usar.
3. O instalador registra o servidor no perfil do usuário. Permite acesso ao texto do projeto aberto e memória local. O Claude Code recebe hooks de economia. A integração opcional com o Roblox Studio depende do MCP oficial. Preserve erros e não desative proteções.

```powershell
$ErrorActionPreference = 'Stop'
$cliente = 'auto'
$dir = Join-Path ([IO.Path]::GetTempPath()) ('rtkx-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $dir | Out-Null
$zip = Join-Path $dir 'RTKX.zip'
$url = 'https://github.com/Rogeriomatador/rtkx-plus/releases/download/efficiency-v8-win-x64/RTKX-Plus-V8-Windows-x64.zip'
Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $zip
if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne 'E9D7805FA5DEBAE85904E971D7E33D2448210AC3C97375FF51DA7208BF624E17') { throw 'SHA-256 incorreto. Pare aqui.' }
Expand-Archive -LiteralPath $zip -DestinationPath $dir
$pasta = Join-Path $dir 'RTKX-Plus'
$node = Join-Path $pasta 'node.exe'
$setup = Join-Path $pasta 'setup.cjs'
& $node $setup list
& $node $setup $cliente install
if ($LASTEXITCODE -ne 0) { throw 'Cadastro incompleto. Confira o cliente e a mensagem anterior.' }
& $node $setup $cliente check
if ($LASTEXITCODE -ne 0) { throw 'Falha no teste local.' }
```

4. Ao receber OK, informe que o servidor local respondeu. Reabra o aplicativo se necessário e confirme a conexão pelo próprio cliente com `connect`. Informe separadamente se o Roblox Studio está conectado.
5. Sem terminal, [baixe a prévia](https://github.com/Rogeriomatador/rtkx-plus/releases/download/efficiency-v8-win-x64/RTKX-Plus-V8-Windows-x64.zip), extraia tudo e abra **CONECTAR.cmd**. Para outros sistemas consulte a instalação estável no README.
