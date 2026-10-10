/* KiCad PCB generator built from the MX_KEY and BAT54C footprints in the supplied Altium reference board. */
(function(root){
  'use strict';
  const fmt=n=>Number(n.toFixed(4)).toString();
  function pcbGeometry(keys,pitch=19.05,margin=20){
    if(!Array.isArray(keys)||!keys.length)throw Error('布局没有按键，无法生成 PCB。');
    const points=keys.map(key=>{
      if(!Number.isFinite(key.x)||!Number.isFinite(key.y)||!Number.isFinite(key.w)||!Number.isFinite(key.h))throw Error('布局按键坐标无效。');
      const a=(Number(key.r)||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a),x=key.x+key.w/2,y=key.y+key.h/2;
      return{x:key.rx+(x-key.rx)*c-(y-key.ry)*s,y:key.ry+(x-key.rx)*s+(y-key.ry)*c,key};
    });
    const minX=Math.min(...points.map(p=>p.x)),maxX=Math.max(...points.map(p=>p.x)),minY=Math.min(...points.map(p=>p.y)),maxY=Math.max(...points.map(p=>p.y));
    return{keys:points.map(p=>({...p,x:margin+(p.x-minX)*pitch,y:margin+(maxY-p.y)*pitch})),width:(maxX-minX)*pitch+2*margin,height:(maxY-minY)*pitch+2*margin};
  }
  function buildKicadPcb(keys,templates){
    const geo=pcbGeometry(keys),nets=new Map([['',0]]),netId=name=>{if(!nets.has(name))nets.set(name,nets.size);return nets.get(name)};
    const items=[],rows=new Map();
    geo.keys.forEach((point,index)=>{const key=point.key,row=Number(key.row),col=Number(key.col),internal=`KEY_${row}_${col}`,cnet=`COL${col}`;netId(`ROW${row}`);netId(cnet);netId(internal);items.push({template:'MX_KEY',ref:'SW'+(index+1),value:'MX_KEY',at:point,rotation:Number(key.r)||0,padNets:{'1':cnet,'2':internal}});const group=rows.get(row)||[];group.push({point,key,internal});rows.set(row,group)});
    let diodeIndex=1;
    for(const[row,group]of rows){group.sort((a,b)=>Number(a.key.col)-Number(b.key.col));for(let i=0;i<group.length;i+=2){const first=group[i],second=group[i+1],members=second?[first,second]:[first],rotation=Number(first.key.r)||0,angle=rotation*Math.PI/180;let center;if(second){center={x:(first.point.x+second.point.x)/2,y:(first.point.y+second.point.y)/2+0.889}}else{const dx=-13.2969,dy=0.889;center={x:first.point.x+dx*Math.cos(angle)-dy*Math.sin(angle),y:first.point.y+dx*Math.sin(angle)+dy*Math.cos(angle)}}const padNets={'1':first.internal,'3':`ROW${row}`};if(second)padNets['2']=second.internal;items.push({template:'BAT54C',ref:'D'+diodeIndex++,value:'BAT54C',at:center,rotation,padNets})}}
    const q=[];q.push('(kicad_pcb (version 20250114) (generator "keyboard-layout-studio")','  (general (thickness 1.6))','  (paper "A4")','  (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (36 "B.SilkS" user "b.silkscreen") (37 "F.SilkS" user "f.silkscreen") (44 "Edge.Cuts" user))','  (setup (pad_to_mask_clearance 0) (allow_soldermask_bridges_in_footprints no))');
    for(const[name,id]of nets)if(name)q.push(`  (net ${id} ${JSON.stringify(name)})`);
    const padLines=(fp,item)=>fp.pads.map(p=>{
      const type=p.type==='through_hole'?'np_thru_hole':'smd',shape=type==='np_thru_hole'?'circle':p.shape==='rectangular'?'rect':'roundrect',at=p.at.map(fmt).join(' '),size=p.size.map(fmt).join(' '),number=JSON.stringify(p.number||''),padnet=item.padNets[p.number],net=padnet?` (net ${netId(padnet)} ${JSON.stringify(padnet)})`:'';
      if(type==='np_thru_hole')return `    (pad ${number} ${type} ${shape} (at ${at}) (size ${fmt(p.drill||p.size[0])} ${fmt(p.drill||p.size[0])}) (drill ${fmt(p.drill||p.size[0])}) (layers "*.Cu" "*.Mask")${net})`;
      return `    (pad ${number} ${type} ${shape} (at ${at} ${fmt(p.rotation||0)}) (size ${size}) (layers "B.Cu" "B.Paste" "B.Mask")${net})`;
    }).join('\n');
    for(const item of items){
      const fp=templates[item.template];if(!fp)throw Error(`缺少 ${item.template} 参考封装。`);
      const at=item.at,rot=fmt(item.rotation);
      q.push(`  (footprint "Keyboard:${item.template}" (layer "B.Cu") (at ${fmt(at.x)} ${fmt(at.y)} ${rot})`,
        `    (property "Reference" ${JSON.stringify(item.ref)} (at 0 -5 0) (layer "B.SilkS") (effects (font (size 1 1) (thickness 0.18))))`,
        `    (property "Value" ${JSON.stringify(item.value)} (at 0 5 0) (layer "B.Fab") (effects (font (size 1 1) (thickness 0.15))))`);
      for(const t of fp.silkTracks)q.push(`    (fp_line (start ${t.start.map(fmt).join(' ')}) (end ${t.end.map(fmt).join(' ')}) (stroke (width ${fmt(t.width)}) (type default)) (layer "B.SilkS"))`);
      for(const a of fp.silkArcs)q.push(`    (fp_arc (start ${a.center.map(fmt).join(' ')}) (mid ${fmt(a.center[0]+a.radius*Math.cos((a.start+a.end)*Math.PI/360))} ${fmt(a.center[1]+a.radius*Math.sin((a.start+a.end)*Math.PI/360))}) (end ${fmt(a.center[0]+a.radius*Math.cos(a.end*Math.PI/180))} ${fmt(a.center[1]+a.radius*Math.sin(a.end*Math.PI/180))}) (stroke (width ${fmt(a.width)}) (type default)) (layer "B.SilkS"))`);
      q.push(padLines(fp,item),'  )');
    }
    q.push(`  (gr_rect (start 0 0) (end ${fmt(geo.width)} ${fmt(geo.height)}) (stroke (width 0.05) (type default)) (fill none) (layer "Edge.Cuts"))`,'  )');return{content:q.join('\n')+'\n',geometry:geo,components:items.length,sockets:geo.keys.length,diodes:diodeIndex-1,nets:[...nets.keys()].filter(Boolean)};
  }
  root.pcbGeometry=pcbGeometry;root.buildKicadPcb=buildKicadPcb;
})(globalThis);
