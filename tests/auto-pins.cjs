const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert');
const elements={chip:{value:'nrf54lm20a'},lfclock:{value:'xtal'}};
const context={document:{getElementById:id=>elements[id]||(elements[id]={value:''})}};
vm.createContext(context);
for(const file of ['app.js','pinout.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',file),'utf8'),context);
const pins=[
 {gpio:33,ain:null},{gpio:34,ain:null},{gpio:5,ain:0},{gpio:6,ain:1},
 {gpio:52,ain:null},{gpio:53,ain:null}
];
const fields=[
 {id:'row_0',label:'ROW0',value:''},
 {id:'hc_data',label:'595_DATA',value:''},
 {id:'battery',label:'BAT_ADC',value:''}
];
const plan=context.planAutomaticPinAssignments(fields,pins,new Set());
assert.equal(plan.length,3);
assert.equal(new Set(plan.map(item=>item.pin.gpio)).size,3);
assert(plan.find(item=>item.field.id==='hc_data').pin.gpio===33||plan.find(item=>item.field.id==='hc_data').pin.gpio===34);
assert([5,6].includes(plan.find(item=>item.field.id==='battery').pin.gpio));
assert(!plan.some(item=>[52,53].includes(item.pin.gpio)));
assert.throws(()=>context.planAutomaticPinAssignments([
 {id:'hc_data',label:'595_DATA',value:''},{id:'hc_clock',label:'595_CLOCK',value:''}
],[{gpio:33,ain:null}],new Set()),/可用引脚不足/);
console.log('automatic pin assignment constraints and insufficient-pin handling passed');
