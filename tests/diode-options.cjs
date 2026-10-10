const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const elements={};function element(id){return elements[id]||={value:'',onclick:null}}
const ctx={$:element,gridCodes:{},kleLayout:null,customReady:false,renderGrid:()=>{},structuredClone,message(){},Number,Math,JSON,document:{}};
vm.createContext(ctx);
const source=fs.readFileSync(path.join(__dirname,'../dist/layout-editor.js'),'utf8');
vm.runInContext(source,ctx);
assert(source.includes('keySeparateDiode')&&source.includes('单独分配一颗二极管'),'each regular key should expose an individual diode setting');
const splitInspector=source.slice(source.indexOf('inspector-group inspector-split'),source.indexOf('const splitGroupSelect'));
assert(splitInspector.includes('diode-option')&&splitInspector.includes('class=\"split-switch\"')&&splitInspector.includes('</section>'),'diode toggle should share the compact split-key card and switch styling');
ctx.imported=vm.runInContext('parseKleLayout({layouts:{keymap:[["0,0",{x:1},"0,0"]]},zorokbOptions:{diodeSingles:[{row:0,col:0,x:2,y:0,w:1,h:1}]}})',ctx);
assert.equal(ctx.imported.keys[1].separateDiode,true,'import should restore individual diode preferences');
ctx.keys=ctx.imported.keys;vm.runInContext('layoutKeys=keys;layoutLabels=null',ctx);
ctx.definition=vm.runInContext('layoutDefinition()',ctx);
assert.equal(ctx.definition.diodeSingles.length,1,'Vial export metadata should retain individual diode choices');
ctx.roundTrip=vm.runInContext('parseKleLayout({layouts:{keymap:definition.keymap},zorokbOptions:{diodeSingles:definition.diodeSingles}})',ctx);
assert.equal(ctx.roundTrip.keys.find(key=>key.x===2).separateDiode,true,'individual diode preferences should survive layout export and re-import');
console.log('Per-key diode preferences survive layout export and re-import.');
