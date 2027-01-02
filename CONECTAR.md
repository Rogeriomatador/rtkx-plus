# Conecte ao RTKX Plus 0.9.2

Windows x64: pacote inclui Node.js e dependências. Não exige administrador, npm ou alterar a política PowerShell. Chats sem terminal local podem orientar, mas não instalar.

> Conecte ao RTKX Plus de https://github.com/Rogeriomatador/rtkx-plus. Se faltar, autorizo baixar e instalar a 0.9.2 neste aplicativo conforme CONECTAR.md. Verifique o SHA-256 e teste o MCP. Preserve configurações.

1. Tente o MCP connect ou rtkx com op connect primeiro. Informe a versão, escopo e Studio separadamente. Não reinstale se estiver atualizado.
2. Com autorização do usuário, baixe o ZIP e seu SHA-256 da release oficial. Use cliente explícito: desktop (Claude Desktop), claude (Claude Code), codex, cursor, gemini ou auto (exige apenas um detectado).
3. Em computador já cadastrado, use upgrade com confirmação do usuário; install recusa substituir cadastro anterior. O modo inicial evita novos ajudantes e hooks desnecessários. Use rtkx helpers on se desejado.

PowerShell:

```powershell
$ErrorActionPreference='Stop'
$cliente='auto'
$acao='install' # use upgrade se autorizado a atualizar RTKX existente
$dir=Join-Path ([IO.Path]::GetTempPath()) ('rtkx-'+[guid]::NewGuid())
New-Item -ItemType Directory -Path $dir | Out-Null
$url='https://github.com/Rogeriomatador/rtkx-plus/releases/download/v0.9.2/RTKX-Plus-0.9.2-Windows-x64.zip'
$zip=Join-Path $dir 'RTKX.zip'
Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $zip
Invoke-WebRequest -UseBasicParsing -Uri ($url+'.sha256') -OutFile ($zip+'.sha256')
$sha=((Get-Content ($zip+'.sha256') -Raw).Trim() -split '\s+')[0]
if($sha -notmatch '^[0-9a-fA-F]{64}$' -or (Get-FileHash $zip -Algorithm SHA256).Hash -ne $sha){throw 'SHA-256 incorreto. Pare aqui.'}
Expand-Archive -LiteralPath $zip -DestinationPath $dir
$pasta=Join-Path $dir 'RTKX-Plus'
$node=Join-Path $pasta 'node.exe'
$setup=Join-Path $pasta 'setup.cjs'
& $node $setup list
& $node $setup $cliente $acao
if($LASTEXITCODE -ne 0){throw 'Falha na instalação. Confira a mensagem anterior.'}
& $node $setup $cliente check
if($LASTEXITCODE -ne 0){throw 'Falha no teste local.'}
```

4. Reinicie o aplicativo, abra nova conversa e confirme a conexão pelo MCP. O Studio é uma integração separada.
5. Sem terminal: [baixe o ZIP](https://github.com/Rogeriomatador/rtkx-plus/releases/download/v0.9.2/RTKX-Plus-0.9.2-Windows-x64.zip), extraia tudo e abra CONECTAR.cmd. Verifique o checksum pela release oficial. Em outros sistemas consulte README.

Não compartilhe configurações privadas. Se houver bloqueio de segurança, verifique a origem do pacote; não desative proteções.
