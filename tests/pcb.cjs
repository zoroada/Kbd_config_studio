const fs=require('fs');
const vm=require('vm');
const path=require('path');
const context={};vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/pcb-generator.js'),'utf8'),context);
const templates=JSON.parse(fs.readFileSync(path.join(__dirname,'../dist/pcb-footprints.json'),'utf8'));
const keys=[
  {x:0,y:0,w:1,h:1,r:0,rx:0,ry:0,row:0,col:0},
  {x:1,y:0,w:2,h:1,r:0,rx:0,ry:0,row:0,col:1},
  {x:0.25,y:1,r:0,rx:0,ry:0,w:1,h:1,row:1,col:0},
  {x:20,y:20,r:0,rx:0,ry:0,w:1,h:1,row:2,col:2,rotaryEncoder:true,tail:'\n'.repeat(9)+'e'}
];
const result=context.buildKicadPcb(keys,templates),pcb=result.content;
if(result.components!==5||result.sockets!==3||result.diodes!==2)throw Error('BAT54C 应按同一 ROW 的两键共用封装，且旋钮不得生成轴座。');
for(const socket of result.items.filter(item=>item.template==='MX_KEY'))for(const pad of ['1','2'])if(!socket.padNets[pad])throw Error(`${socket.ref} 的轴座焊盘 ${pad} 没有分配网络。`);
for(const diode of result.items.filter(item=>item.template==='BAT54C'))for(const pad of ['1','2','3'])if(!diode.padNets[pad])throw Error(`${diode.ref} 的 BAT54C 焊盘 ${pad} 没有分配网络。`);
if(result.geometry.keys.length!==3||result.geometry.width>57.2)throw Error('旋钮不得计入 PCB 实体或外框范围。');
for(const diode of result.items.filter(item=>item.template==='BAT54C'))if(diode.at.x<1.5||diode.at.y<1.5||diode.at.x>result.geometry.width-1.5||diode.at.y>result.geometry.height-1.5)throw Error('奇数键行的 BAT54C 封装不能超出 PCB 外框。');
if(!pcb.includes('(footprint "Keyboard:MX_KEY"')||!pcb.includes('(footprint "Keyboard:BAT54C"'))throw Error('缺少参考板封装。');
for(const net of ['ROW0','ROW1','COL0','COL1','KEY_0_0','KEY_0_1','KEY_1_0'])if(!new RegExp(`\\(net \\d+ \"${net}\"\\)`).test(pcb))throw Error(`缺少网络 ${net}。`);
for(const [ref,pad,net] of [['D1','3','ROW0'],['D2','3','ROW1']]){
  const start=pcb.indexOf(`(property "Reference" "${ref}"`),begin=pcb.lastIndexOf('(footprint ',start),end=pcb.indexOf('\n  )',start),footprint=pcb.slice(begin,end);
  if(!footprint.includes(`(pad "${pad}"`)||!footprint.includes(`(net `)||!footprint.includes(`"${net}"`))throw Error(`${ref} 的 ${pad} 网络没有对应 ${net}。`);
}
for(const assignment of result.socketAssignments){
  if(assignment.nearPad!=='2'||assignment.farPad!=='1')throw Error(`${assignment.ref} 应固定使用轴座 2 脚连接 BAT54C、1 脚连接列网络。`);
  const start=pcb.indexOf(`(property "Reference" "${assignment.ref}"`),begin=pcb.lastIndexOf('(footprint ',start),end=pcb.indexOf('\n  )',start),footprint=pcb.slice(begin,end);
  for(const [pad,net] of [[assignment.nearPad,assignment.nearNet],[assignment.farPad,assignment.farNet]])if(!footprint.includes(`(pad "${pad}"`)||!footprint.includes(`"${net}"`))throw Error(`${assignment.ref} 的 ${pad} 网络未按二极管距离设置为 ${net}。`);
  const diodeStart=pcb.indexOf(`(property "Reference" "${assignment.diodeRef}"`),diodeBegin=pcb.lastIndexOf('(footprint ',diodeStart),diodeEnd=pcb.indexOf('\n  )',diodeStart),diode=pcb.slice(diodeBegin,diodeEnd);
  if(!diode.includes(`(pad "${assignment.diodePad}"`)||!diode.includes(`"${assignment.nearNet}"`))throw Error(`${assignment.ref} 的二极管引脚没有与最近轴座引脚共享网络。`);
}
if((pcb.match(/\(fp_text user "BAT54C"/g)||[]).length!==result.diodes)throw Error('BAT54C 丝印名称缺失。');
if(/\(property "Reference" "SW\d+"[^\n]*\(layer "B\.SilkS"\)/.test(pcb))throw Error('轴座参考编号不应压在丝印轮廓上。');
const arcs=pcb.match(/\(fp_arc[^\n]+/g)||[];if(arcs.length!==9)throw Error('轴座参考丝印弧线数量不正确。');
for(const arc of arcs){const start=arc.match(/\(start ([^ ]+) ([^)]+)\)/),mid=arc.match(/\(mid ([^ ]+) ([^)]+)\)/),end=arc.match(/\(end ([^ ]+) ([^)]+)\)/);if(!start||!mid||!end)throw Error('丝印弧线格式错误。');}
for(const expected of [['3.8106 -2.6924','4.8266 -3.7084'],['-3.8094 -6.7564','-6.0954 -4.4704'],['-1.0371 -2.6924','-2.1506 -1.9127']])if(!arcs.some(arc=>arc.includes(`(start ${expected[0]})`)&&arc.includes(`(end ${expected[1]})`)))throw Error(`轴座圆弧没有连接到原始丝印端点：${expected.join(' → ')}`);
let depth=0;for(const c of pcb){if(c==='(')depth++;if(c===')')depth--;if(depth<0)throw Error('KiCad PCB 文件括号格式错误。')}if(depth!==0)throw Error('KiCad PCB 文件括号未闭合。');
console.log('PCB generation checks passed.');
const spatialKeys=[
  {x:0,y:0,w:1,h:1,r:0,rx:0,ry:0,row:2,col:8},
  {x:1,y:0,w:1,h:1,r:0,rx:0,ry:0,row:2,col:0},
  {x:6,y:0,w:1,h:1,r:0,rx:0,ry:0,row:2,col:1},
  {x:7,y:0,w:1,h:1,r:0,rx:0,ry:0,row:2,col:9}
];
const spatial=context.buildKicadPcb(spatialKeys,templates);
if(spatial.diodes!==2||spatial.diodeAssignments.length!==2)throw Error('每两个同 ROW 的实体按键应共用一颗 BAT54C。');
if(spatial.diodeAssignments.some(group=>group.members.length!==2||group.members[1].slice(2)!==String(Number(group.members[0].slice(2))+1)))throw Error('每行应从最左侧按键开始，按相邻顺序 1+2、3+4 配对。');
const leftToRight=context.buildKicadPcb([0,10,11,21].map((x,index)=>({x,y:0,w:1,h:1,r:0,rx:0,ry:0,row:0,col:index})),templates);
if(leftToRight.diodeAssignments.map(group=>group.members.join('+')).join(',')!=='SW1+SW2,SW3+SW4')throw Error('二极管配对必须从每行最左键开始顺序配对，不能通过最近距离跳过中间按键。');
const overlappingSplit=context.buildKicadPcb([
  {x:0,y:0,w:1,h:1,r:0,rx:0,ry:0,row:3,col:0,splitGroup:0,splitVariant:0},
  {x:10,y:0,w:1,h:1,r:0,rx:0,ry:0,row:3,col:0,splitGroup:0,splitVariant:1},
  {x:2,y:0,w:1,h:1,r:0,rx:0,ry:0,row:3,col:1}
],templates);
if(overlappingSplit.sockets!==2||overlappingSplit.diodes!==1||overlappingSplit.geometry.ignoredOverlaps!==1)throw Error('重合分裂配列应按唯一 ROW/COL 点位计算轴座与二极管，忽略较远的分裂位置。');
const splitDiode=overlappingSplit.items.find(item=>item.template==='BAT54C');
if(Math.abs(splitDiode.at.x-28.575)>1e-4)throw Error('分裂重合后，BAT54C 应放在保留的近侧按键与相邻按键正中间。');
if(!overlappingSplit.diodeAssignments[0].members.includes('SW1')||overlappingSplit.diodeAssignments[0].members.includes('SW3'))throw Error('距离相邻按键较远的分裂变体不得进入 PCB 配对。');
const splitWithBase=context.buildKicadPcb([
  {x:0,y:-1,w:2,h:1,r:0,rx:0,ry:0,row:0,col:0},
  {x:0,y:0,w:1,h:1,r:0,rx:0,ry:0,row:0,col:0,splitGroup:2,splitVariant:0},
  {x:1,y:0,w:1,h:1,r:0,rx:0,ry:0,row:0,col:0,splitGroup:2,splitVariant:1},
  {x:2,y:0,w:1,h:1,r:0,rx:0,ry:0,row:0,col:1}
],templates);
if(splitWithBase.sockets!==2||splitWithBase.diodes!==1||splitWithBase.geometry.ignoredOverlaps!==2)throw Error('同一 ROW/COL 点位上的普通键与分裂备选必须合并为一个实际轴座，再与相邻键共用二极管。');
if(splitWithBase.geometry.keys.filter(point=>point.key.col===0).length!==1||splitWithBase.geometry.keys.find(point=>point.key.col===0)?.key.w!==1)throw Error('重叠分裂中的远端大键不能与实际分裂轴座同时导出。');
if(splitWithBase.socketAssignments.length!==splitWithBase.sockets||splitWithBase.socketAssignments.some(assignment=>!assignment.diodeRef||!assignment.diodePad))throw Error('每个保留的分裂轴座都必须分配 BAT54C 输入引脚。');
const splitWithBaseAlone=context.buildKicadPcb([
  {x:0,y:-1,w:2,h:1,r:0,rx:0,ry:0,row:0,col:0},
  {x:0,y:0,w:1,h:1,r:0,rx:0,ry:0,row:0,col:0,splitGroup:3,splitVariant:0}
],templates);
if(splitWithBaseAlone.sockets!==1||splitWithBaseAlone.geometry.keys[0].key.splitGroup!==3)throw Error('没有相邻键时，同点位的分裂封装也必须优先保留分裂按键的位置。');
const overlappingSplitDifferentCells=context.buildKicadPcb([
  {x:-1,y:0,w:1,h:1,r:0,rx:0,ry:0,row:2,col:11},
  {x:0,y:0,w:2.25,h:1,r:0,rx:0,ry:0,row:2,col:13,splitGroup:0,splitVariant:0},
  {x:0,y:0,w:1,h:1,r:0,rx:0,ry:0,row:2,col:12,splitGroup:0,splitVariant:1},
  {x:2.25,y:0,w:1,h:1,r:0,rx:0,ry:0,row:2,col:14}
],templates);
if(overlappingSplitDifferentCells.sockets!==3||overlappingSplitDifferentCells.geometry.ignoredOverlaps!==1)throw Error('不同矩阵点位但实体重叠的分裂配列，应只忽略同组的远端替代键。');
if(overlappingSplitDifferentCells.geometry.keys.some(point=>point.key.col===13)||!overlappingSplitDifferentCells.geometry.keys.some(point=>point.key.col===12))throw Error('分裂替代位置应采用更靠近同一行相邻键的常规按键中心。');
const splitKeyBesideWideAlternative=context.buildKicadPcb([
  {x:0,y:0,w:1,h:1,r:0,rx:0,ry:0,row:3,col:2},
  {x:1,y:0,w:1.25,h:1,r:0,rx:0,ry:0,row:3,col:0,splitGroup:1,splitVariant:1},
  {x:1,y:0,w:2.25,h:1,r:0,rx:0,ry:0,row:3,col:0,splitGroup:1,splitVariant:0},
  {x:2.25,y:0,w:1,h:1,r:0,rx:0,ry:0,row:3,col:1,splitGroup:1,splitVariant:1},
  {x:3.25,y:0,w:1,h:1,r:0,rx:0,ry:0,row:3,col:3}
],templates);
if(splitKeyBesideWideAlternative.sockets!==4||splitKeyBesideWideAlternative.geometry.ignoredOverlaps!==1)throw Error('宽分裂替代键覆盖相邻配列的两个键时，只应折叠同矩阵点位的替代键，不能吞掉旁边的实体按键。');
if(!splitKeyBesideWideAlternative.geometry.keys.some(point=>point.key.col===1))throw Error('相邻分裂配列中的第二个实体按键必须保留轴座封装。');if(splitKeyBesideWideAlternative.geometry.keys.find(point=>point.key.col===0)?.key.w!==1.25)throw Error('分裂大键与相邻键重叠时，必须保留不遮挡相邻键的普通替代位置。');
const wideOverlap=context.buildKicadPcb([
  {x:0,y:0,w:7,h:1,r:0,rx:0,ry:0,row:0,col:0},
  {x:8,y:0,w:1,h:1,r:0,rx:0,ry:0,row:0,col:0},
  {x:10,y:0,w:1,h:1,r:0,rx:0,ry:0,row:0,col:1}
],templates);
if(wideOverlap.sockets!==2||wideOverlap.geometry.keys[0].key.w!==1||wideOverlap.geometry.keys[0].key.x!==8)throw Error('7u 大键与普通键点位重合时，必须忽略大键并采用普通键中心。');
if(wideOverlap.diodes!==1||Math.abs(wideOverlap.items.find(item=>item.template==='BAT54C').at.x-28.575)>1e-4)throw Error('重合大键场景中的二极管应根据普通键与相邻键的中心计算。');
const sharedMatrixKeys=context.buildKicadPcb([
  {x:0,y:0,w:1,h:1,r:0,rx:0,ry:0,row:1,col:4},
  {x:2,y:0,w:1,h:1,r:0,rx:0,ry:0,row:1,col:4},
  {x:3,y:0,w:1,h:1,r:0,rx:0,ry:0,row:1,col:5}
],templates);
if(sharedMatrixKeys.sockets!==3||sharedMatrixKeys.socketAssignments.length!==3)throw Error('不同物理位置的普通按键即使共享 ROW/COL，也必须各自生成轴座并分配二极管引脚。');
if(sharedMatrixKeys.items.filter(item=>item.template==='MX_KEY').length!==3)throw Error('PCB 输出中每个普通物理按键都必须有 MX_KEY 封装。');
const diodeModes=context.buildKicadPcb([
  {x:0,y:0,w:1,h:1,r:0,rx:0,ry:0,row:0,col:0,separateDiode:true},
  {x:1,y:0,w:1,h:1,r:0,rx:0,ry:0,row:0,col:1},
  {x:0,y:1,w:1,h:1,r:0,rx:0,ry:0,row:1,col:0},
  {x:1,y:1,w:1,h:1,r:0,rx:0,ry:0,row:1,col:1}
],templates);
if(diodeModes.diodes!==3)throw Error('独立二极管键应单独计算，同一行剩余键可共享，不同行不得共用。');
if(!diodeModes.diodeAssignments.some(group=>group.members.length===1&&group.members[0]==='SW1'))throw Error('标记为独立二极管的按键必须单独分配 BAT54C。');
const independentDiode=diodeModes.items.find(item=>item.template==='BAT54C'&&diodeModes.diodeAssignments.find(group=>group.ref===item.ref)?.members.length===1);
if(!independentDiode||independentDiode.padNets['1']!==independentDiode.padNets['2'])throw Error('单键独立 BAT54C 的两个输入焊盘都必须连接到该键网络，不能遗留悬空引脚。');
if(diodeModes.diodeAssignments.some(group=>new Set(group.members.map(ref=>diodeModes.items.find(item=>item.ref===ref)?.at.y)).size>1))throw Error('BAT54C 共享配对不得跨矩阵行。');
const physicalRows=context.buildKicadPcb([
  {x:0,y:0,w:1,h:1,r:0,rx:0,ry:0,row:0,col:0,separateDiode:true},
  {x:1,y:1.2,w:1,h:1,r:0,rx:0,ry:0,row:0,col:1}
],templates);
if(physicalRows.diodes!==2||physicalRows.diodeAssignments.some(group=>group.members.length!==1))throw Error('单独分配的物理行不能与另一物理行拼用二极管，即使矩阵 ROW 相同。');
const staggeredRow=context.buildKicadPcb([
  {x:0,y:0,w:1,h:1,r:0,rx:0,ry:0,row:2,col:0},
  {x:1,y:.2,w:1,h:1,r:0,rx:0,ry:0,row:2,col:1}
],templates);
if(staggeredRow.diodes!==1||staggeredRow.diodeAssignments[0].members.length!==2)throw Error('同一物理行的错位按键仍应允许共享二极管。');
const vertical=context.buildKicadPcb([
  {x:0,y:0,w:1,h:1,r:0,rx:0,ry:0,row:0,col:0},
  {x:0,y:4,w:1,h:1,r:0,rx:0,ry:0,row:1,col:0}
],templates);
if(vertical.geometry.keys[0].y>=vertical.geometry.keys[1].y)throw Error('PCB 的上下顺序必须与 KLE 布局一致，不能把顶部按键翻到板底。');
if(vertical.items.filter(item=>item.template==='MX_KEY').length!==2)throw Error('PCB 轴座数量必须与输入布局按键数量一致。');
for(const pair of spatial.diodeAssignments){if(pair.members.length!==2)throw Error('同 ROW 的二极管配对数量不正确。');const a=spatial.geometry.keys[Number(pair.members[0].slice(2))-1],b=spatial.geometry.keys[Number(pair.members[1].slice(2))-1];if(Math.abs(a.x-b.x)>19.051)throw Error('BAT54C 应优先放在物理相邻按键之间，而不是按 COL 顺序配对。');}
for(const diode of spatial.items.filter(item=>item.template==='BAT54C'))if(diode.at.x<1.5||diode.at.y<1.5||diode.at.x>spatial.geometry.width-1.5||diode.at.y>spatial.geometry.height-1.5)throw Error('BAT54C 封装超出 PCB 外框。');
console.log('BAT54C pairing follows physical key proximity and preview/export placements share one source.');
