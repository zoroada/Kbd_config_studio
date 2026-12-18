const $=id=>document.getElementById(id);let templates=[],templatesPromise=null,files={},current='',base='',pinFields=[],formSnapshot='';
const message=(s,error=false)=>{$('status').textContent=s;$('status').style.color=error?'#b44636':'#51825d'};
const editedFiles = new Set();
function approveReplacement(){
  if (!editedFiles.size) return;
  const paths = [...editedFiles].join('\n');
  if (!window.confirm('重新生成将覆盖以下文件的手动修改，是否继续？\n' + paths)) {
    throw Error('已取消生成，手动修改已保留。');
  }
  editedFiles.clear();
}
function save(){if(current)files[current]=$('source').value}
function show(path){save();current=path;$('path').textContent=path;$('source').value=files[path];document.querySelectorAll('#files button').forEach(b=>b.classList.toggle('active',b.dataset.path===path))}
function renderFiles(){const nav=$('files');nav.replaceChildren();let group='';Object.keys(files).sort().forEach(path=>{const g=path.startsWith('keyboard/')?'keyboard/'+base:'boards/zorokb/'+base;if(group!==g){group=g;const label=document.createElement('div');label.className='group';label.textContent=g;nav.append(label)}const b=document.createElement('button');b.textContent=path.split('/').slice(g.startsWith('keyboard')?2:3).join('/');b.dataset.path=path;b.onclick=()=>show(path);nav.append(b)});$('count').textContent=Object.keys(files).length+' 个文件';current='';show(Object.keys(files).find(p=>p.endsWith('/config.h'))||Object.keys(files)[0])}
function defineValue(text,name){return text.match(new RegExp('^\\s*#define\\s+'+name+'\\s+([^\\r\\n]+)','m'))?.[1]?.trim()||''}
function formState(){return JSON.stringify(['name','product','pid','layers',...pinFields.map(p=>'pin_'+p.key)].map(id=>$(id).value))}
function load(){const t=templates.find(t=>t.name===$('template').value);files=structuredClone(t.files);base=t.name;const cfg=files[`keyboard/${base}/config.h`];$('name').value=base.replace(/[^A-Za-z0-9]/g,'');$('product').value=defineValue(cfg,'CONFIG_CUSTOM_USBD_PRODUCT').replace(/^"|"$/g,'')||base;$('pid').value=defineValue(cfg,'CONFIG_CUSTOM_USBD_PID').split(/\s/)[0];$('layers').value=parseInt(defineValue(cfg,'DYNAMIC_KEYMAP_LAYER_COUNT'))||4;pinFields=[];$('pins').replaceChildren();for(const match of cfg.matchAll(/^\s*(?:static\s+const\s+uint8_t\s+(MATRIX_(?:ROW|COL)_PINS)\[[^\]]*\]\s*=\s*\{([^}]+)\}|#define\s+(LDSI|LDSCK|LDSTR|CAPS_LED_PIN|NUMS_LED_PIN|SCRO_LED_PIN|ENCODERS_PAD_A|ENCODERS_PAD_B)\s+([^\r\n]+))/gm)){const key=match[1]||match[3],value=(match[2]||match[4]).split('//')[0].trim();if(!/^[\d\s,]+$/.test(value))continue;const l=document.createElement('label');l.textContent=({'MATRIX_ROW_PINS':'矩阵行引脚','MATRIX_COL_PINS':'矩阵列引脚','LDSI':'HC595 数据引脚','LDSCK':'HC595 时钟引脚','LDSTR':'HC595 锁存引脚'}[key]||key);const input=document.createElement('input');input.value=value;input.id='pin_'+key;l.append(input);$('pins').append(l);pinFields.push({key,array:!!match[1],count:value.split(',').filter(x=>x.trim()).length})}const rows=parseInt(defineValue(cfg,'MATRIX_ROWS')),cols=parseInt(defineValue(cfg,'MATRIX_COLS'));$('templateInfo').textContent=`继承 ${base} · ${rows||'?'} 行 × ${cols||'?'} 列`;drawLayout(t,rows,cols);renderFiles();formSnapshot=$('name').value===base?formState():'';message('模板已载入。可编辑基础配置，也可直接修改文件。')}
function drawLayout(t,rows,cols){$('layout').className='layout';$('layout').replaceChildren();try{const v=JSON.parse(t.files[`keyboard/${t.name}/vial.json`]);const keys=v.layouts?.keymap?.flat().filter(x=>typeof x==='string'&&/\d+,\d+/.test(x));if(keys?.length){[...new Set(keys.map(k=>k.split('\n')[0]))].slice(0,160).forEach(k=>{const e=document.createElement('span');e.className='key';e.textContent=k.split('\n')[0];$('layout').append(e)});return}}catch{}for(let r=0;r<Math.min(rows||0,10);r++)for(let c=0;c<Math.min(cols||0,24);c++){const e=document.createElement('span');e.className='key';e.textContent=`${r},${c}`;$('layout').append(e)}}
function replaceDefine(text,key,val){const re=new RegExp('^(\\s*#define\\s+'+key+'\\s+)[^\\r\\n]+','m');return re.test(text)?text.replace(re,(_,a)=>a+val):text+'\n#define '+key+' '+val+'\n'}
function apply(){save();const name=$('name').value.trim(),product=$('product').value.trim(),pid=$('pid').value.trim(),layers=Number($('layers').value);if(!/^[A-Za-z0-9]{1,48}$/.test(name))throw Error('名称只能包含英文字母和数字（最多 48 字符）。');if(!product||/["\\\r\n]/.test(product))throw Error('USB 产品名称不能为空，也不能包含引号、反斜杠或换行。');if(pid&&!/^(?:0x[0-9a-fA-F]{1,4}|\d{1,5})$/.test(pid)||pid&&Number(pid)>65535)throw Error('USB PID 必须是 0～65535 或 0x0000～0xFFFF。');if(!Number.isInteger(layers)||layers<1||layers>32)throw Error('动态层数需为 1～32 的整数。');const values=pinFields.map(p=>{const val=$('pin_'+p.key).value.trim(),nums=val.split(',').map(x=>x.trim());if(nums.length!==p.count||nums.some(x=>!/^\d+$/.test(x)||Number(x)>255))throw Error(p.key+' 引脚需为 0～255，数量必须与模板一致。');if(p.array&&new Set(nums).size!==nums.length)throw Error(p.key+' 存在重复引脚。');return {...p,val}});const old=base,next={};for(const [path,text]of Object.entries(files)){const newPath=path.split('/').map(part=>part===old?name:part.replace(new RegExp('(^|[._])'+old.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?=[._]|$)','g'),'$1'+name)).join('/');let content=typeof renameBoardText==='function'?renameBoardText(text,old,name):text.split(old).join(name).split('BOARD_'+old.toUpperCase()).join('BOARD_'+name.toUpperCase());if(path.endsWith('/config.h')){content=replaceDefine(content,'CONFIG_CUSTOM_USBD_PRODUCT','"'+product+'"');if(pid)content=replaceDefine(content,'CONFIG_CUSTOM_USBD_PID',pid);content=replaceDefine(content,'DYNAMIC_KEYMAP_LAYER_COUNT',String(layers));for(const p of values){if(p.array)content=content.replace(new RegExp('('+p.key+'\\[[^\\]]*\\]\\s*=\\s*\\{)[^}]+'),(_,a)=>a+p.val);else content=replaceDefine(content,p.key,p.val)}}if(path.endsWith('/vial.json')){let v;try{v=JSON.parse(content)}catch{throw Error('vial.json 格式错误，请修正后再应用配置。')}if('name'in v)v.name=product;content=JSON.stringify(v,null,2)+'\n'}next[newPath]=content}files=next;base=name;renderFiles();formSnapshot=formState();message('配置已应用，文件名称和板级标识已同步更新。')}
function downloadBlob(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
// Dependency-free ZIP, UTF-8 names, stored entries with CRC32.
function zip(entries){const enc=new TextEncoder(),parts=[],central=[];let offset=0;const table=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});const crc=data=>{let c=0xffffffff;for(const b of data)c=table[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0};for(const [path,content]of Object.entries(entries)){const n=enc.encode(path),d=enc.encode(content),check=crc(d),h=new Uint8Array(30+n.length),v=new DataView(h.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint32(14,check,true);v.setUint32(18,d.length,true);v.setUint32(22,d.length,true);v.setUint16(26,n.length,true);h.set(n,30);parts.push(h,d);const c=new Uint8Array(46+n.length),cv=new DataView(c.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x800,true);cv.setUint32(16,check,true);cv.setUint32(20,d.length,true);cv.setUint32(24,d.length,true);cv.setUint16(28,n.length,true);cv.setUint32(42,offset,true);c.set(n,46);central.push(c);offset+=h.length+d.length}const size=central.reduce((a,c)=>a+c.length,0),e=new Uint8Array(22),ev=new DataView(e.buffer);ev.setUint32(0,0x06054b50,true);ev.setUint16(8,central.length,true);ev.setUint16(10,central.length,true);ev.setUint32(12,size,true);ev.setUint32(16,offset,true);return new Blob([...parts,...central,e],{type:'application/zip'})}
$('apply').onclick=()=>{try{apply()}catch(e){message(e.message,true)}};$('template').onchange=load;$('reset').onclick=load;$('source').oninput=()=>{
  if (!current) return;
  editedFiles.add(current);
  save();
};
$('single').onclick=()=>{if(!current){message('请先生成配置文件。',true);return}save();downloadBlob(new Blob([files[current]],{type:'text/plain;charset=utf-8'}),current.split('/').pop())};$('download').onclick=()=>{try{if(formState()!==formSnapshot)apply();else save();for(const [p,c]of Object.entries(files))if(p.endsWith('.json')){try{JSON.parse(c)}catch{throw Error(p+' JSON 格式错误，无法导出。')}}downloadBlob(zip(files),base+'-config.zip');message('ZIP 已生成。解压到固件根目录后，运行：python3 build.py '+base)}catch(e){message(e.message,true)}};
function ensureTemplates(){if(!templatesPromise)templatesPromise=fetch('templates.json').then(r=>{if(!r.ok)throw Error('无法加载模板');return r.json()}).then(data=>{templates=data;for(const t of data){const o=document.createElement('option');o.value=t.name;o.textContent=t.name;$('template').append(o)}$('template').value=data.some(t=>t.name==='TPS40')?'TPS40':data[0].name;if(!$('mode')||$('mode').value==='template')load();return data}).catch(e=>{templatesPromise=null;message(e.message,true);throw e});return templatesPromise}

let customTemplatesPromise;
function ensureCustomTemplates(){
  if (!customTemplatesPromise) {
    customTemplatesPromise = loadStudioAsset('custom-templates.json')
      .then(response => {
        if (!response.ok) throw Error('无法加载自定义模板');
        return response.json();
      })
      .then(data => {
        for (const name of ['CT40', 'lm20a', 'Soap40EC']) {
          if (!data.some(item => item.name === name && item.files)) throw Error('缺少模板 ' + name);
        }
        return data;
      })
      .catch(error => {
        customTemplatesPromise = null;
        throw error;
      });
  }
  return customTemplatesPromise;
}

// Local HTML cannot fetch adjacent JSON files in Chromium. Load a classic
// script on demand, shared by all pending requests, and allow retries.
let offlineDataPromise;
function loadOfflineData() {
  if (!offlineDataPromise) {
    offlineDataPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'offline-data.js?v=1';
      script.onload = () => window.zoroOfflineData ? resolve(window.zoroOfflineData) : reject(Error('离线数据无效'));
      script.onerror = () => reject(Error('无法读取 offline-data.js，请保留完整的 dist 目录'));
      document.head.append(script);
    }).catch(error => {
      offlineDataPromise = null;
      throw error;
    });
  }
  return offlineDataPromise;
}

async function loadStudioAsset(name) {
  if (document.location?.protocol !== 'file:') {
    try {
      const response = await fetch(name);
      if (response.ok) return response;
    } catch {
      // Fall through to the bundled copy if the server is unavailable.
    }

  }
  const data = await loadOfflineData();
  if (!Object.hasOwn(data, name)) throw Error('离线数据缺少 ' + name);
  return new Response(data[name]);
}
