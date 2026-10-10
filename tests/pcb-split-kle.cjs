const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert');
const root=path.join(__dirname,'..'),layoutContext={$:id=>({value:'',onclick:null}),gridCodes:{},kleLayout:null,customReady:false,renderGrid:()=>{},structuredClone,message(){},Number,Math,JSON,document:{}};
vm.createContext(layoutContext);vm.runInContext(fs.readFileSync(path.join(root,'dist/layout-editor.js'),'utf8'),layoutContext);
const encoder='\n'.repeat(8)+'e';
layoutContext.sample=[
  [{x:1.5},'4,4'],
  ['0,0'+encoder,'0,0','0,1','0,2','0,3','0,4','0,5','0,6','0,7','0,8','0,9','0,10','0,11','0,12',{w:2},'0,13','0,14'],
  ['4,3',{w:1.5},'1,0','1,1','1,2','1,3','1,4','1,5','1,6','1,7','1,8','1,9','1,10','1,11','1,12',{w:1.5},'1,13\n\n\n0,0',{x:-1.25,w:1.25,h:2,w2:1.5,h2:1,x2:-.25},'1,13\n\n\n0,1','1,14'],
  ['0,1'+encoder,{w:1.75},'2,0','2,1','2,2','2,3','2,4','2,5','2,6','2,7','2,8','2,9','2,10','2,11',{w:2.25},'2,13\n\n\n0,0',{x:-2.25},'2,12\n\n\n0,1',{x:1.25},'2,14'],
  [{x:1,w:1.25},'3,0\n\n\n1,1',{x:-1.25,w:2.25},'3,0\n\n\n1,0',{x:-1},'3,1\n\n\n1,1','3,2','3,3','3,4','3,5','3,6','3,7','3,8','3,9','3,10','3,11',{w:1.75},'3,12','3,13','3,14'],
  [{x:1,w:1.25},'4,0',{w:1.25},'4,1',{w:1.25},'4,2',{w:6.25},'4,6',{w:1.25},'4,10',{w:1.25},'4,11',{x:.5},'4,12','4,13','4,14']
];
const parsed=vm.runInContext('parseKleLayout(sample)',layoutContext),pcbContext={};vm.createContext(pcbContext);vm.runInContext(fs.readFileSync(path.join(root,'dist/pcb-generator.js'),'utf8'),pcbContext);
const templates=JSON.parse(fs.readFileSync(path.join(root,'dist/pcb-footprints.json'),'utf8')),result=pcbContext.buildKicadPcb(parsed.keys,templates),splitKeys=result.geometry.keys.map(point=>point.key).filter(key=>key.tail?.match(/\n\n\n\d+,\d+/));
assert.equal(parsed.keys.length,74,'sample should retain all 73 matrix keys and its rotary encoder');
assert.equal(result.sockets,73,'every non-rotary split and regular key should get a socket footprint');
assert.equal(result.geometry.ignoredOverlaps,0,'split alternatives should retain their own socket footprints');
assert.equal(result.socketAssignments.length,73,'every exported socket must be assigned to a diode pin');
assert.equal(result.socketAssignments.filter(assignment=>assignment.nearPad==='2').length,73,'every switch pin 2 must connect to a diode');
assert(splitKeys.some(key=>key.row===3&&key.col===0&&key.w===1.25),'the narrow ROW3/COL0 split variant should remain so its adjacent switch is not obscured');
assert(splitKeys.some(key=>key.row===3&&key.col===1),'the neighboring ROW3/COL1 split key must also get a footprint');
console.log('Provided KLE split layout exports every switch footprint and assigns a diode pin to every switch.');
