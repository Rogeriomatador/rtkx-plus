'use strict'
// Synthetic, bilingual fixture. Expectations are explicit and independent of rank.
const fs=require('node:fs'),path=require('node:path')
const specs=[
  ['skills/a-token-audit','token-audit','Audit token costs for API requests.'],
  ['skills/b-token-audit-ui','token-audit-ui','Audit token dashboards and charts.'],
  ['skills/c-token-budget','token-budget','Audit budgets and token limits.'],
  ['skills/d-audit','audit','Review financial audit records.'],
  ['skills/deploy-a','deploy-api','Deploy an API to a Linux server.'],
  ['skills/deploy-b','deploy-db','Deploy migrations to a database.'],
  ['skills/deploy-c','deploy-static','Deploy a static website.'],
  ['skills/deploy-d','deploy-windows','Deploy Windows installers.'],
  ['skills/deploy-e','deploy-worker','Deploy background workers.'],
  ['skills/revisao-codigo','revisão-código','Revisão de código e estilo.'],
  ['skills/revisao-regressao','revisão-regressão','>-\n  Revisão de testes de regressão\n  e código modificado.'],
  ['.agents/skills/review','review','Review database migrations.'],
  ['.codex/skills/review','review','Review accessibility.'],
  ['skills/seguranca','segurança','|\n  Auditoria de permissões\n  e autenticação.'],
  ['skills/z-notes','notes','Record meeting notes.']
]
const cases=[
  {id:'exact',query:'token-audit',target:'skills/a-token-audit/SKILL.md'},
  {id:'similar',query:'token audit',target:'skills/b-token-audit-ui/SKILL.md'},
  {id:'rank-four',query:'deploy',target:'skills/deploy-d/SKILL.md'},
  {id:'rank-five',query:'deploy',target:'skills/deploy-e/SKILL.md'},
  {id:'accent',query:'revisao codigo',target:'skills/revisao-codigo/SKILL.md'},
  {id:'false-confidence',query:'revisao codigo',target:'skills/revisao-regressao/SKILL.md'},
  {id:'duplicate',query:'review',target:'.codex/skills/review/SKILL.md'},
  {id:'multiline',query:'autenticacao',target:'skills/seguranca/SKILL.md'},
  {id:'empty-query',query:'',target:'skills/z-notes/SKILL.md'},
  {id:'no-match',query:'astronomia espectral',target:null}
]
// Follow-up scenarios, kept separate from the exploratory ten cases. This is
// a targeted challenge set, not a randomly sampled or blinded holdout.
const challengeCases=[
  {id:'exact-wrong-intent',query:'token-audit',target:'skills/b-token-audit-ui/SKILL.md'},
  {id:'exact-deploy',query:'deploy-windows',target:'skills/deploy-d/SKILL.md'},
  {id:'partial-english',query:'database migrations',target:'.agents/skills/review/SKILL.md'},
  {id:'pt-accented',query:'permissões',target:'skills/seguranca/SKILL.md'},
  {id:'zero',query:'geometria fractal',target:null}
]
function writeFixture(root){
  for(const [dir,name,desc] of specs){
    const folder=path.join(root,dir)
    fs.mkdirSync(folder,{recursive:true})
    // Distinct bodies to detect wrong skill reads. Newlines included in comparison.
    fs.writeFileSync(path.join(folder,'SKILL.md'),`---\nname: ${name}\ndescription: ${desc}\n---\n# ${name}\nConfirm prerequisites for ${dir}.\nRecord exit code and check the original source before editing.\nUnique marker: ${dir}.\n`)
  }
}
module.exports={writeFixture,cases,challengeCases}
