const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const elements={};
const css=fs.readFileSync(path.join(__dirname,'../dist/style.css'),'utf8');
assert.match(css,/keycap\.key-rotary-encoder \.key-face\{inset:5px!important;border-radius:50%!important/,'rotary inner face must stay circular despite generic key-face overrides');
assert.match(css,/keycap\.key-rotary-encoder \.key-point[\s\S]*?display:none!important/,'rotary key metadata must not overlap the knob');
const ctx={$:id=>elements[id]||={value:'',onclick:null},gridCodes:{},kleLayout:null,customReady:false,renderGrid:()=>{},structuredClone,message(){},Number,Math,JSON,document:{}};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/layout-editor.js'),'utf8'),ctx);
const label='0,0'+'\n'.repeat(9)+'e';
ctx.rotaryInput=[[label,'0,1']];
ctx.rotary=vm.runInContext('parseKleLayout(rotaryInput)',ctx);
assert.equal(ctx.rotary.keys[0].rotaryEncoder,true,'KLE trailing e marker should identify a knob');
ctx.rotaryKeys=ctx.rotary.keys;
assert.equal(vm.runInContext('exportKle(rotaryKeys)[0][0]',ctx),label,'Vial/KLE export should preserve the knob marker');
ctx.keys=[
  {id:'a',row:0,col:1,x:0,y:0,w:1,h:1,r:0,rx:0,ry:0},
  {id:'knob',row:0,col:0,x:20,y:20,w:1,h:1,r:0,rx:0,ry:0,rotaryEncoder:true,tail:'\n'.repeat(9)+'e'}
];
ctx.keys[1].tail='\n'.repeat(9)+'e';
const cad=vm.runInContext('layoutCadGeometry(keys)',ctx);
assert.equal(cad.centers.length,1,'knob must not create a CAD center');
assert.equal(cad.width,19.05,'knob must not expand the CAD outline');
const pcb={};
vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/pcb-generator.js'),'utf8'),vm.createContext(pcb));
const templates=JSON.parse(fs.readFileSync(path.join(__dirname,'../dist/pcb-footprints.json'),'utf8'));
const board=pcb.buildKicadPcb(ctx.keys,templates);
assert.equal(board.sockets,1,'knob must not create an MX socket');
assert.equal(board.diodes,1,'knob must not create a BAT54C');
assert.equal(board.components,2);
assert.equal(board.geometry.width,19.05,'knob must not expand the PCB outline');
console.log('Rotary marker detection, Vial preservation, circular layout classification, and CAD/PCB omission passed.');
