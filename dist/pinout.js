let pinDatabase={},selectedPackagePin=null,pinoutView='chip';
function setPinoutView(view){pinoutView=view==='hardware'?'hardware':'chip';for(const [id,active] of [['chip',pinoutView==='chip'],['hardware',pinoutView==='hardware']]){const tab=$('pinoutTab-'+id),page=$(id==='chip'?'chipLayoutPage':'matrixHardwarePage');if(tab){tab.classList.toggle('active',active);tab.setAttribute('aria-selected',String(active))}if(page)page.hidden=!active}}
function chipInfo(){return pinDatabase[$('packageSelect').value]||pinDatabase[$('chip').value]}
function chipPins(){return chipInfo()?.pins||[]}
function adcGpio(){if($('battery').value==='')return undefined;return chipPins().find(p=>p.ain===Number($('battery').value))?.gpio}
function reservedPins(){if($('lfclock').value!=='xtal')return[];return $('chip').value==='nrf54lm20a'?[52,53]:[0,1]}
function validatePackagePins(pins){const available=new Set(chipPins().filter(p=>p.gpio!==null).map(p=>p.gpio));for(const p of pins){if(!available.has(p))throw Error('引脚 '+p+' 未在当前封装中引出。');if(reservedPins().includes(p))throw Error('该 GPIO 用于外部低频晶振，请更换引脚或选择内部 RC。')}}
function functionFields(){return [...$('customPins').querySelectorAll('select')].map(e=>({id:e.id,label:e.getAttribute('aria-label'),value:e.value})).concat([{id:'statusPin',label:'CAPS_LED',value:$('statusPin').value}]).concat(typeof rgbPinFields==='function'?rgbPinFields():[])}
function pinAssignments(){const map=new Map();for(const f of functionFields())if(f.value!==''){const n=Number(f.value);map.set(n,[...(map.get(n)||[]),f])}const adc=adcGpio();if(adc!==undefined)map.set(adc,[...(map.get(adc)||[]),{id:'battery',label:'BAT_ADC'}]);for(const n of reservedPins())map.set(n,[...(map.get(n)||[]),{id:'lfclock',label:'LFXO'}]);return map}
function planAutomaticPinAssignments(fields,pins,used){const pending=fields.filter(field=>field.value==='').map(field=>({field,candidates:pins.filter(pin=>pin.gpio!==null&&!used.has(pin.gpio)&&!reservedPins().includes(pin.gpio)&&roleAllowed(pin,field))})).sort((a,b)=>a.candidates.length-b.candidates.length);const byGpio=new Map();function place(item,seen){for(const pin of item.candidates){if(seen.has(pin.gpio))continue;seen.add(pin.gpio);const previous=byGpio.get(pin.gpio);if(!previous||place(previous,seen)){byGpio.set(pin.gpio,item);return true}}return false}for(const item of pending)if(!place(item,new Set()))throw Error(`可用引脚不足，无法分配：${pending.filter(entry=>!byGpioHasField(entry)).map(entry=>entry.field.label).join('、')}`);function byGpioHasField(item){return[...byGpio.values()].includes(item)}return[...byGpio].map(([gpio,item])=>({field:item.field,pin:pins.find(pin=>pin.gpio===gpio)}))}
function autoConfigurePins(){try{const pins=chipPins(),fields=functionFields().map(field=>({...field,target:$(field.id),toValue:pin=>String(pin.gpio)}));fields.push({id:'battery',label:'BAT_ADC',value:$('battery').value,target:$('battery'),toValue:pin=>String(pin.ain)});const used=new Set(fields.filter(field=>field.value!=='').map(field=>field.id==='battery'?adcGpio():Number(field.value)).filter(value=>value!==undefined));const plan=planAutomaticPinAssignments(fields,pins,used);for(const {field,pin} of plan)field.target.value=field.toValue(pin);renderPinout();message(`一键配置完成：新增分配 ${plan.length} 个引脚，已保留原有分配。`)}catch(error){message(error.message,true)}}
function setupPinout(){document.addEventListener('keydown',e=>{if(e.key==='Escape'&&selectedPackagePin!==null){selectedPackagePin=null;renderPinout()}});const shortcut=$('switch52833Package');
shortcut.onclick=()=>{
  if ($('chip').value!=='nrf52833') return;
  $('packageSelect').value=$('packageSelect').value==='nrf52833'?'nrf52833_qdaa':'nrf52833';
  $('packageSelect').onchange();
};
const updatePackage=()=>{
  shortcut.hidden=$('chip').value!=='nrf52833';
  if (!shortcut.hidden) {
    const other=$('packageSelect').value==='nrf52833'?'nrf52833_qdaa':'nrf52833';
    shortcut.textContent='切换至 '+pinDatabase[other].package+'（重置引脚）';
  }
  selectedPackagePin=null;clearOutput();$('customPins').replaceChildren();$('statusPin').innerHTML=pinOptions(true);$('battery').innerHTML='<option value="">请选择</option>'+chipPins().filter(p=>p.ain!==null).sort((a,b)=>a.ain-b.ain).map(p=>`<option value="${p.ain}">AIN${p.ain} · ${p.name}</option>`).join('');if(typeof refreshLightingPins==='function')refreshLightingPins();refreshMatrix()};const updateChip=()=>{const options={nrf54lm20a:['nrf54lm20a','nrf54lm20a_csp61','nrf54lm20a_csp98'],nrf52833:['nrf52833','nrf52833_qdaa'],nrf52840:['nrf52840']}[$('chip').value];$('packageSelect').replaceChildren();for(const id of options){const o=document.createElement('option');o.value=id;o.textContent=pinDatabase[id].package;$('packageSelect').append(o)}$('lfclock').value=$('chip').value==='nrf54lm20a'?'xtal':'rc';updatePackage()};$('chip').onchange=updateChip;$('packageSelect').onchange=updatePackage;$('customPins').onchange=renderPinout;$('battery').onchange=renderPinout;$('statusPin').onchange=renderPinout;$('lfclock').onchange=renderPinout;updateChip()}
function roleAllowed(pin,role){if(['ec_adc','battery'].includes(role.id))return pin.ain!==null;if($('chip').value==='nrf54lm20a'&&['hc_data','hc_clock','rgbData'].includes(role.id)){const port=Math.floor(pin.gpio/32);return port===1||port===3}return true}
function renderPinout(){const info=chipInfo();if(!info)return;const reset=$('reset'),panel=$('pinoutPanel');if(reset&&panel.contains(reset))panel.before(reset);panel.hidden=$('mode').value!=='custom';const assigned=pinAssignments(),conflicts=[...assigned.values()].filter(v=>v.length>1).length;
$('batteryLabel').textContent='电量 ADC';
$('pinoutPanel').innerHTML=`<div class="pinout-head"><span class="pin-summary ${conflicts?'conflict':''}">${assigned.size} 个引脚已分配${conflicts?' · '+conflicts+' 处冲突':''}</span><nav class="pinout-view-tabs" role="tablist" aria-label="引脚设置页面"><button id="pinoutTab-chip" class="pinout-view-tab" type="button" role="tab" aria-selected="true">芯片引脚布局</button><button id="pinoutTab-hardware" class="pinout-view-tab" type="button" role="tab" aria-selected="false">595 / 4051 映射</button></nav></div><section id="chipLayoutPage" class="pinout-view-page" role="tabpanel"><div class="pin-toolbar"><a href="${info.source}" target="_blank" rel="noopener">官方引脚表 ↗</a></div><div class="pinout-body"><div class="pin-svg" id="chipDiagram"></div><div class="pin-side"><div id="pinDetails" class="pin-details"></div><div id="functionOverview" class="function-overview"></div><div id="pinoutResetArea" class="pinout-reset-area"></div></div></div><div id="pinDialogBackdrop" class="pin-dialog-backdrop" hidden></div><div class="pin-legend"><span><i class="available"></i>可用 GPIO</span><span><i class="used"></i>已分配</span><span><i class="clock"></i>时钟 / 晶振</span><span><i class="dedicated"></i>专用引脚</span><span class="adc-legend">ADC 引脚（红字）</span><span><i class="conflict"></i>冲突</span></div></section><section id="matrixHardwarePage" class="matrix-hardware-page" role="tabpanel" aria-labelledby="pinoutTab-hardware" hidden><div class="matrix-hardware-heading"><div class="step">矩阵扩展芯片</div><h2 id="matrixHardwareTitle">595 / 4051 列映射</h2><p id="matrixHardwareHelp" class="muted">点击 Q / Y 输出引脚选择对应 COL；控制脚方框显示对应的 MCU GPIO。红色表示未分配。</p></div><div id="matrixHardwareControls" class="matrix-hardware-controls"></div><div id="matrixHardwareDiagram" class="matrix-hardware-diagram"></div></section>`;
  $('pinoutTab-chip').onclick=()=>setPinoutView('chip');$('pinoutTab-hardware').onclick=()=>setPinoutView('hardware');setPinoutView(pinoutView);
const backdrop=$('pinDialogBackdrop');backdrop.onclick=()=>{selectedPackagePin=null;renderPinout()};
const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),csp=info.layout==='csp',aq=info.layout==='aqfn';svg.classList.add(csp?'csp-package':aq?'aqfn-package':'qfn-package');svg.setAttribute('viewBox',csp?`0 0 880 ${info.rows*78+200}`:aq?'190 190 500 500':'115 110 650 610');svg.setAttribute('aria-label',info.label+' '+info.package+' 封装引脚图，顶视图');svg.setAttribute('role','group');$('chipDiagram').append(svg);const add=(tag,attrs,parent=svg,text)=>{const e=document.createElementNS(ns,tag);for(const[k,v]of Object.entries(attrs))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;parent.append(e);return e};
const letters=aq?['A','B','C','D','E','F','G','H','J','K','L','M','N','P','R','T','U','V','W','Y','AA','AB','AC','AD']:['A','B','C','D','E','F','G','H','J','K'];
if(csp){add('rect',{x:40,y:70,width:800,height:info.rows*78+115,rx:12,fill:'#34424c'});add('circle',{cx:57,cy:87,r:6,fill:'#95a7b0'});add('text',{x:440,y:108,'text-anchor':'middle',fill:'#fff','font-size':20},svg,info.label+' · '+info.package);add('text',{x:440,y:info.rows*78+160,'text-anchor':'middle',fill:'#a2b8c3','font-size':12},svg,'TOP VIEW · 顶视图');for(let col=1;col<=info.cols;col++)add('text',{x:95+(col-1)*76,y:120,'text-anchor':'middle',fill:'#78909a','font-size':11},svg,String(col));for(let row=0;row<info.rows;row++)add('text',{x:58,y:160+row*78+4,'text-anchor':'middle',fill:'#95a7b0','font-size':11},svg,letters[row])}else{const bx=aq?225:230,by=aq?240:190,bw=aq?430:420,bh=aq?430:420;add('rect',{x:bx-14,y:by-14,width:bw+28,height:bh+28,rx:8,fill:'#e8edef'});add('rect',{x:bx,y:by,width:bw,height:bh,rx:3,fill:'#34424c'});add('circle',{cx:bx+25,cy:by+25,r:7,fill:'#83929c'});add('text',{x:440,y:by+bh*.38,'text-anchor':'middle',fill:'#62747d','font-size':74,'font-weight':600},svg,'N');add('text',{x:440,y:by+bh*.57,'text-anchor':'middle',fill:'#f2f6f7','font-size':25},svg,info.label);add('text',{x:440,y:by+bh*.64,'text-anchor':'middle',fill:'#b4c1c8','font-size':15},svg,info.package);add('text',{x:440,y:by+bh*.77,'text-anchor':'middle',fill:'#8d9fa7','font-size':12},svg,'TOP VIEW · 顶视图');add('text',{x:440,y:by+bh*.84,'text-anchor':'middle',fill:'#8d9fa7','font-size':11},svg,'EP / VSS · 裸露焊盘接地')}
for(const p of info.pins){let x,y,side;if(csp){const m=p.number.match(/^([A-Z]+)(\d+)$/);x=95+(Number(m[2])-1)*76;y=160+letters.indexOf(m[1])*78;side='grid'}else if(aq){const m=p.number.match(/^([A-Z]+)(\d+)$/);x=250+(Number(m[2])-1)*16;y=260+letters.indexOf(m[1])*16;side=Number(m[2])<=2?'left':Number(m[2])>=23?'right':letters.indexOf(m[1])<=1?'top':'bottom'}else{const n=Number(p.number)-1,q=info.pins.length/4,idx=n%q,s=Math.floor(n/q),pitch=360/(q-1);if(s===0){x=214;y=210+idx*pitch;side='left'}else if(s===1){x=250+idx*pitch;y=626;side='bottom'}else if(s===2){x=666;y=210+(q-1-idx)*pitch;side='right'}else{x=250+(q-1-idx)*pitch;y=174;side='top'}}const occupied=assigned.get(p.gpio)||[],selected=p.number===selectedPackagePin,conflict=occupied.length>1,fill=conflict?'#d76762':occupied.length?'#16a7bb':p.gpio===null?'#77838c':'#d5dfe3',roles=occupied.map(f=>f.label).join('/');const g=add('g',{'data-pin':p.number,role:'button',tabindex:'0','pointer-events':'bounding-box','aria-label':`引脚 ${p.number} ${p.name}${roles?' '+roles:''}`,class:'svg-pin'+(selected?' selected':'')});add('title',{},g,`${p.number} · ${p.name}\n${p.extra}\n${roles||'未分配'}`);add('circle',{cx:x,cy:y,r:csp?13:aq?10:12,fill,stroke:selected?'#244f40':p.clock?'#e1a024':'#8b989f','stroke-width':selected?4:p.clock?2.5:1},g);add('text',{x,y:y+3.7,'text-anchor':'middle',fill:occupied.length||p.gpio===null?'#fff':'#364651','font-size':aq?8.5:csp?9:11,'font-weight':600},g,p.number);
const adc=p.ain!==null,inside=!!roles;
if(csp){add('text',{x,y:y+28,'text-anchor':'middle',fill:adc?'#ff8b86':p.gpio===null?'#98acb6':'#dfe9ed','font-size':12,class:'pin-name-label'+(adc?' adc-capable':'')},g,p.name);if(roles)add('text',{x,y:y-20,'text-anchor':'middle',fill:conflict?'#ffb8af':'#62d9e5','font-size':11,'font-weight':700,class:'pin-role-label'},g,roles)}else if(!aq){
const nameColor=adc?(inside?'#ff8b86':'#c74848'):(inside?'#dfe9ed':'#4e646e');
if(side==='left'||side==='right'){const tx=inside?x+(side==='left'?30:-30):x+(side==='left'?-20:20),anchor=inside?(side==='left'?'start':'end'):(side==='left'?'end':'start');add('text',{x:tx,y:y+4,'text-anchor':anchor,fill:nameColor,'font-size':12,class:'pin-name-label'+(adc?' adc-capable':'')},g,p.name);if(roles)add('text',{x:x+(side==='left'?-20:20),y:y+4,'text-anchor':side==='left'?'end':'start',fill:conflict?'#be5850':'#098c9e','font-size':12,'font-weight':700,class:'pin-role-label'},g,roles)}else{const tx=x+(inside?(side==='top'?-5:5):0),ty=inside?y+(side==='top'?42:-42):y+(side==='top'?-22:23),angle=inside?(side==='top'?90:-90):-55;add('text',{x:tx,y:ty,transform:`rotate(${angle} ${tx} ${ty})`,'text-anchor':inside?'middle':side==='top'?'start':'end',fill:nameColor,'font-size':11,class:'pin-name-label'+(adc?' adc-capable':'')},g,p.name);if(roles){const oy=y+(side==='top'?-22:23);add('text',{x:tx,y:oy,transform:`rotate(-55 ${tx} ${oy})`,'text-anchor':side==='top'?'start':'end',fill:conflict?'#be5850':'#098c9e','font-size':11,'font-weight':700,class:'pin-role-label'},g,roles)}}
}else{const m=p.number.match(/^([A-Z]+)(\d+)$/);if(roles||adc){let tx=x,ty=y+4,angle=0,anchor='middle';if(side==='top'){ty=y+20;angle=90}else if(side==='bottom'){ty=y-18;angle=-90}else if(side==='left'){tx=x+12;anchor='start'}else{tx=x-12;anchor='end'}add('text',{x:tx,y:ty,transform:`rotate(${angle} ${tx} ${ty})`,'text-anchor':anchor,fill:adc?'#ff8b86':'#dfe9ed','font-size':8,class:'pin-name-label'+(adc?' adc-capable':'')},g,p.name)}if(roles){let tx=x,ty=y-13,angle=0,anchor='middle';if(side==='top')ty=y-13;else if(side==='bottom')ty=y+15;else if(side==='left'){tx=x+12;ty=y+13;anchor='start'}else{tx=x-12;ty=y+13;anchor='end'}add('text',{x:tx,y:ty,transform:`rotate(${angle} ${tx} ${ty})`,'text-anchor':anchor,fill:conflict?'#be5850':'#098c9e','font-size':7,'font-weight':700,class:'pin-role-label'},g,roles)}}
const action=()=>{selectedPackagePin=p.number;renderPinout()};g.onclick=action;g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();action()}}}renderPinDetails();renderFunctionOverview();if(typeof renderColumns==='function'){const cols=Number($('cols').value),ec=$('keyboardType').value==='ec',hc=!ec&&$('scan').value==='hc595';renderColumns(cols,ec,hc)}}
function renderFunctionOverview(){
 const panel=$('functionOverview');
 const roles=[...functionFields(),{id:'battery',label:'BAT_ADC',value:adcGpio()}];
 const rolePin=role=>role.value!==''&&role.value!==undefined?chipPins().find(pin=>pin.gpio===Number(role.value)):null;
 const assigned=roles.filter(rolePin).length;
 const header=document.createElement('div');header.className='function-overview-head';panel.append(header);
 const copy=document.createElement('div');copy.className='function-overview-copy';header.append(copy);
 const heading=document.createElement('h3');heading.textContent='功能分配';copy.append(heading);
 const count=document.createElement('p');count.className='function-overview-count';count.textContent=`已分配 ${assigned} / ${roles.length}`;copy.append(count);
 const legend=document.createElement('p');legend.className='function-overview-legend';legend.textContent='绿色已分配 · 红色未分配';copy.append(legend);
 const groups=[['ROW',roles.filter(role=>/^row_\d+$/.test(role.id)),false],['COL',roles.filter(role=>/^col_\d+$/.test(role.id)),false],['其他功能',roles.filter(role=>!/^row_\d+$|^col_\d+$/.test(role.id)),true]];
 for(const [title,items,named] of groups){
  if(!items.length)continue;
  const group=document.createElement('section');group.className='function-overview-group';panel.append(group);
  const label=document.createElement('h4');label.textContent=title;group.append(label);
  const list=document.createElement('div');list.className='function-overview-list'+(named?' named':'');
  list.style.cssText=named?'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px':'display:grid;grid-template-columns:repeat(auto-fill,minmax(40px,1fr));gap:8px 5px;justify-items:center';
  group.append(list);
  items.forEach((role,index)=>{
   const pin=rolePin(role),item=document.createElement('div');item.className='function-overview-item '+(pin?'is-assigned':'is-unassigned');
   item.setAttribute('aria-label',`${role.label}：${pin?pin.name:'未分配'}`);
   item.title=`${role.label} · ${pin?pin.name:'未分配'}`;
   item.style.cssText='display:flex;align-items:center;gap:9px;min-width:0;padding:0;border:0;border-radius:0;background:transparent;box-shadow:none';
   const circle=document.createElement('span');circle.className='function-overview-circle';circle.textContent=named?'':role.label.match(/\d+$/)?.[0]||String(index);
   const size=named?20:32;
   circle.style.cssText=`display:flex;align-items:center;justify-content:center;box-sizing:border-box;flex:none;width:${size}px;height:${size}px;border:${named?4:4}px solid ${pin?'#254d3c':'#ed5b55'};border-radius:50%;background:${pin?'#77838c':'#fff'};color:${pin?'#fff':'#c44e49'};font-size:12px;font-weight:700;line-height:1;overflow:visible`;
   item.append(circle);
   if(named){const name=document.createElement('span');name.className='function-overview-name';name.textContent=role.label+(pin?' · '+pin.name:'');name.style.color=pin?'#26734c':'#b75049';item.append(name)}
   list.append(item);
  });
 }
 const actions=document.createElement('div');actions.className='function-overview-actions';const auto=document.createElement('button');auto.type='button';auto.className='secondary function-overview-auto';auto.textContent='一键配置';auto.title='自动分配所有未分配的功能引脚，并保留已有分配';auto.onclick=autoConfigurePins;actions.append(auto);const reset=$('reset');if(reset)actions.append(reset);header.append(actions)
}
function pinExplanation(pin){
 if(pin.gpio===null){
  const fixed={VDD:'电源管脚，不可分配。',VSS:'接地管脚，不可分配。','N.C.':'未连接管脚。',XC1:'晶振管脚，不可分配。',XC2:'晶振管脚，不可分配。',ANT:'天线管脚，不可分配。',SWDIO:'调试数据管脚。',SWDCLK:'调试时钟管脚。',nRESET:'复位管脚。'};
  return [fixed[pin.name]||(pin.name.startsWith('DEC')||pin.name==='DCC'?'电源去耦管脚，不可分配。':'固定功能管脚，不可分配。')];
 }
 const match=/^P(\d+)\.(\d+)$/.exec(pin.name);
 const facts=[match?`GPIO 编号 ${pin.gpio}（P${match[1]} 第 ${Number(match[2])} 位）`:`GPIO 编号 ${pin.gpio}`];
 if(pin.ain!==null)facts.push(`支持 AIN${pin.ain} 模拟输入。`);
 if(pin.extra&&pin.extra!==pin.name)facts.push(`附加标记：${pin.extra}`);
 return facts;
}
function pinRoleExplanation(id){
 if(!id)return '此引脚暂不分配键盘功能。';
 if(/^row_\d+$/.test(id))return `ROW${id.slice(4)}：矩阵第 ${id.slice(4)} 行。`;
 if(/^col_\d+$/.test(id))return `COL${id.slice(4)}：矩阵第 ${id.slice(4)} 列。`;
 if(/^mux_sel_\d+$/.test(id))return '静电容通道选择线。';
 if(/^mux_en_\d+$/.test(id))return '静电容多路选择器使能线。';
 return ({ec_discharge:'静电容放电控制线。',ec_adc:'静电容 ADC 采样输入。',hc_data:'74HC595 串行数据线。',hc_clock:'74HC595 移位时钟线。',hc_latch:'74HC595 输出锁存线。',battery:'电量检测 ADC 输入。',statusPin:'Caps Lock 指示灯控制。',rgbData:'RGB 灯珠数据输出。',rgbPower:'RGB 电源控制。'})[id]||'将此功能分配到当前 GPIO。';
}
function renderPinDetails(){
 const pin=chipPins().find(p=>p.number===selectedPackagePin),panel=$('pinDetails');panel.replaceChildren();panel.hidden=!pin;
 panel.classList.toggle('is-dialog',!!pin);
 const backdrop=$('pinDialogBackdrop');if(backdrop)backdrop.hidden=!pin;
 if(pin){panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label',`引脚 ${pin.number} 详情`)}else{panel.removeAttribute('role');panel.removeAttribute('aria-modal');panel.removeAttribute('aria-label')}
 const add=(tag,className,text)=>{const el=document.createElement(tag);el.className=className;el.textContent=text;panel.append(el);return el};
 if(!pin)return;
 const close=document.createElement('button');close.type='button';close.className='pin-details-close';close.setAttribute('aria-label','关闭引脚详情');close.textContent='×';close.onclick=()=>{selectedPackagePin=null;renderPinout()};panel.append(close);
 const roles=pinAssignments().get(pin.gpio)||[],reserved=reservedPins().includes(pin.gpio);
 add('div','detail-kicker',`${chipInfo().package} · 管脚 ${pin.number}`);
 add('h3','',pin.name);
 const facts=add('div','pin-facts','');for(const line of pinExplanation(pin)){const p=document.createElement('p');p.textContent=line;facts.append(p)}
 add('div','current-role',pin.gpio===null?'固定功能管脚':roles.length?'当前分配：'+roles.map(f=>f.label).join(' / '):'当前未分配');
 if(pin.gpio===null)return;if(reserved){add('p','pin-unavailable','低频晶振占用；选择内部 RC 后可用。');return}
 const field=document.createElement('div');field.className='pin-role-field';
 const label=document.createElement('label');label.id='pinRoleLabel';label.textContent='分配功能';field.append(label);
 const options=[{id:'',label:'未启用',assigned:false},...functionFields().filter(f=>roleAllowed(pin,f)).map(f=>({id:f.id,label:f.label,assigned:f.value!==''})),...(pin.ain!==null?[{id:'battery',label:'BAT_ADC · AIN'+pin.ain,assigned:$('battery').value!==''}]:[])];
 const current=roles.find(f=>f.id!=='lfclock')?.id||'',grid=document.createElement('div');grid.className='pin-role-options';grid.setAttribute('role','listbox');grid.setAttribute('aria-labelledby',label.id);
 for(const option of options){const item=document.createElement('button');item.type='button';item.className='pin-role-option '+(option.assigned?'is-assigned':'is-unassigned')+(option.id===current?' is-current':'');item.setAttribute('role','option');item.setAttribute('aria-selected',String(option.id===current));item.textContent=option.label;item.title=option.label;item.onclick=()=>{const target=option.id;if((target==='battery'||target==='ec_adc')&&pin.ain===null){message('该引脚不支持 ADC。',true);return}const targetLabel=target==='battery'?'BAT_ADC':target?$(target).getAttribute('aria-label')||'CAPS_LED':'';for(const role of pinAssignments().get(pin.gpio)||[]){if(role.id==='battery')$('battery').value='';else if(role.id!=='lfclock')$(role.id).value=''}if(target==='battery')$('battery').value=String(pin.ain);else if(target)$(target).value=String(pin.gpio);renderPinout();message(target?pin.name+' → '+targetLabel:pin.name+' 已设为未启用')};grid.append(item)}
 field.append(grid);panel.append(field);
 add('p','pin-role-help',pinRoleExplanation(current));
 const confirm=document.createElement('button');confirm.type='button';confirm.className='pin-role-confirm';confirm.textContent='确定';confirm.onclick=()=>{selectedPackagePin=null;renderPinout()};panel.append(confirm);grid.querySelector('.is-current')?.focus();
}
