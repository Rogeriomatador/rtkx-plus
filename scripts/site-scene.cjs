'use strict'
// The scene that the site shows being built: node scripts/site-scene.cjs RECIPE.js > docs/data/vila.json
const fs=require('node:fs'),{build}=require('../make/program.cjs'),{light}=require('../make/live.cjs')
process.stdout.write(JSON.stringify(light(build(fs.readFileSync(process.argv[2],'utf8'),{file:process.argv[2],phone:true}),50)))
