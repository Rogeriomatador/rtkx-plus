'use strict'
// Same task text in both arms. The rtkx arm only adds the list of commands; using them is optional.
const base=run=>'Resolva a tarefa abaixo sozinho. Execute todo comando, leitura e edição pelo terminal registrado: '+run+" 'comando'. Não use outra ferramenta de leitura ou edição, subagentes, internet nem arquivos fora da pasta indicada. Seja direto e econômico.\n\nTarefa: "
const extra=bin=>'\n\nTambém está disponível no terminal, se achar útil: '+bin+
  '\n- rtkx symbol PASTA NOME [NOME ...]: código exato de funções, classes ou constantes pelo nome, em uma chamada'+
  '\n- rtkx project-find PASTA TEXTO [LIMITE] [TOKENS]: busca literal com limite de tokens (--count só conta)'+
  '\n- rtkx outline ARQUIVO: mapa de funções com as linhas'+
  '\n- rtkx digest LOG: log resumido, com os erros mantidos'+
  '\nPara arquivo pequeno ou trecho já conhecido, leia direto.'
module.exports=(task,arm,run,bin='rtkx')=>base(run)+task+(arm==='x'?extra(bin).replaceAll('- rtkx ','- '+bin+' '):'')+'\n'
