'use strict'
// The scene that the site shows being built: node scripts/site-scene.cjs RECIPE.js > docs/data/vila.json
const fs=require('node:fs'),{run}=require('../make/program.cjs'),s=run(fs.readFileSync(process.argv[2],'utf8'),{file:process.argv[2]}),n=(x,k)=>Math.round(x*k)/k
const {lines,knobs,...rest}=s;void lines;void knobs
rest.parts=s.parts.map(({flat,solids,paint,light,...p})=>{void flat;void solids;void paint;void light;return {...p,p:p.p.map(x=>n(x,50)),r:p.r.map(x=>n(x,500)),...(p.size&&{size:p.size.map(x=>n(x,50))}),...(p.v&&{v:p.v.map(x=>n(x,50))}),...(p.tone&&{tone:n(p.tone,50)})}})
if(rest.land)rest.land.H=rest.land.H.map(x=>n(x,20))
process.stdout.write(JSON.stringify(rest))
