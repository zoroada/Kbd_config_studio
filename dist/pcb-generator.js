/* KiCad PCB generator built from the MX_KEY and BAT54C footprints in the supplied Altium reference board. */
(function(root){
  'use strict';
  const fmt=n=>Number(n.toFixed(4)).toString();
  const isRotaryEncoder=key=>key?.rotaryEncoder===true||/\n{8,}e\s*$/i.test(String(key?.tail??key?.label??''));
  const splitPosition=key=>{
    if(Number.isInteger(key?.splitGroup)&&Number.isInteger(key?.splitVariant))return{group:key.splitGroup,variant:key.splitVariant};
    const match=String(key?.tail??key?.label??'').match(/\n\n\n(\d+),(\d+)(?:\n|$)/);
    return match?{group:Number(match[1]),variant:Number(match[2])}:null;
  };
  function pcbGeometry(keys,pitch=19.05,margin=9.525){
    if(!Array.isArray(keys)||!keys.length)throw Error('布局没有按键，无法生成 PCB。');
    const candidates=keys.filter(key=>!isRotaryEncoder(key));
    // Only explicit split variants describe alternative physical positions.
    // Ordinary keys may intentionally share a ROW/COL point and still each
    // need a physical MX_KEY footprint in the exported board.
    const cells=new Map();
    for(const key of candidates){const cell=`${Number(key.row)},${Number(key.col)}`,members=cells.get(cell)||[];members.push(key);cells.set(cell,members)}
    const centers=new Map(candidates.map(key=>[key,{x:Number(key.x)+Number(key.w)/2,y:Number(key.y)+Number(key.h)/2}]));
    const replaced=new Set(),splitGroups=new Map();
    for(const key of candidates){const split=splitPosition(key);if(!split)continue;const group=splitGroups.get(split.group)||[];group.push({key,split});splitGroups.set(split.group,group)}
    const chooseAlternative=alternatives=>{
      if(alternatives.length<2)return;
      const keysInGroup=alternatives.map(entry=>entry.key);
      const otherKeys=candidates.filter(key=>!keysInGroup.includes(key)&&Number(key.row)===Number(keysInGroup[0].row));
      const score=key=>otherKeys.length?Math.min(...otherKeys.map(other=>Math.hypot(centers.get(key).x-centers.get(other).x,centers.get(key).y-centers.get(other).y))):0;
      const overlapArea=(key,other)=>Math.max(0,Math.min(Number(key.x)+Number(key.w),Number(other.x)+Number(other.w))-Math.max(Number(key.x),Number(other.x)))*Math.max(0,Math.min(Number(key.y)+Number(key.h),Number(other.y)+Number(other.h))-Math.max(Number(key.y),Number(other.y)));
      const collisionScore=key=>otherKeys.reduce((sum,other)=>sum+overlapArea(key,other),0);
      const normalKeys=keysInGroup.filter(key=>Math.max(Number(key.w)||1,Number(key.secondary?.w2)||0)<6.75),eligible=normalKeys.length?normalKeys:keysInGroup;
      const kept=eligible.reduce((best,key)=>{const collision=collisionScore(key),bestCollision=collisionScore(best),distance=score(key),bestDistance=score(best),explicit=splitPosition(key)?1:0,bestExplicit=splitPosition(best)?1:0;return collision<bestCollision-1e-6||Math.abs(collision-bestCollision)<1e-6&&(distance<bestDistance-1e-6||Math.abs(distance-bestDistance)<1e-6&&explicit>bestExplicit)?key:best});
      for(const key of keysInGroup)if(key!==kept)replaced.add(key);
    };
    for(const group of splitGroups.values()){
      const consumed=new Set(),byCell=new Map();
      // Match explicit alternatives that share the same electrical point
      // first. This prevents a wide alternate key from bridging two adjacent
      // keys that belong to the other split variant.
      for(const entry of group){const cell=`${Number(entry.key.row)},${Number(entry.key.col)}`,members=byCell.get(cell)||[];members.push(entry);byCell.set(cell,members)}
      for(const members of byCell.values())if(new Set(members.map(entry=>entry.split.variant)).size>1){chooseAlternative(members);for(const entry of members)consumed.add(entry.key)}
      const remaining=group.filter(entry=>!consumed.has(entry.key));
      // Some variants use different ROW/COL points for the same physical
      // switch. Collapse only one-to-one overlapping alternatives; do not
      // form transitive clusters that can swallow neighboring split keys.
      const overlapPairs=[];
      for(let i=0;i<remaining.length;i++)for(let j=i+1;j<remaining.length;j++){
        const a=remaining[i],b=remaining[j];if(a.split.variant===b.split.variant)continue;
        const ax=Number(a.key.x),ay=Number(a.key.y),aw=Number(a.key.w),ah=Number(a.key.h),bx=Number(b.key.x),by=Number(b.key.y),bw=Number(b.key.w),bh=Number(b.key.h);
        const overlapW=Math.max(0,Math.min(ax+aw,bx+bw)-Math.max(ax,bx)),overlapH=Math.max(0,Math.min(ay+ah,by+bh)-Math.max(ay,by));
        const smallerArea=Math.min(aw*ah,bw*bh),ratio=smallerArea>0?overlapW*overlapH/smallerArea:0;
        if(ratio>=.6)overlapPairs.push({a,b,ratio});
      }
      overlapPairs.sort((a,b)=>b.ratio-a.ratio);
      for(const pair of overlapPairs){if(consumed.has(pair.a.key)||consumed.has(pair.b.key))continue;chooseAlternative([pair.a,pair.b]);consumed.add(pair.a.key);consumed.add(pair.b.key)}
    }
    const physicalKeys=[];
    for(const members of cells.values()){
      // A hand-built split can contain the original unsplit key plus several
      // explicit split variants at the same ROW/COL point. They are alternate
      // representations of one electrical switch, so choose one physical
      // footprint across the whole cell instead of keeping the untagged base
      // key alongside the selected split representative.
      const active=members.filter(key=>!replaced.has(key));
      if(active.length>1&&active.some(key=>splitPosition(key))){
        chooseAlternative(active.map(key=>({key,split:splitPosition(key)||{group:-1,variant:-1}})));
      }
      // When a regular key and a 7u+ key use the same matrix point, the wide
      // key is the alternate representation described by the layout; keep the
      // normal switch center for the socket and its diode placement.
      const normalKeys=members.filter(key=>Math.max(Number(key.w)||1,Number(key.secondary?.w2)||0)<6.75&&!replaced.has(key));
      if(normalKeys.length)for(const key of members)if(Math.max(Number(key.w)||1,Number(key.secondary?.w2)||0)>=6.75)replaced.add(key);
      for(const key of members)if(!replaced.has(key))physicalKeys.push(key);
    }
    if(!physicalKeys.length)throw Error('布局中没有需要放置轴座的普通按键。');
    const points=physicalKeys.map(key=>{
      if(!Number.isFinite(key.x)||!Number.isFinite(key.y)||!Number.isFinite(key.w)||!Number.isFinite(key.h))throw Error('布局按键坐标无效。');
      const a=(Number(key.r)||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a),x=key.x+key.w/2,y=key.y+key.h/2;
      return{x:key.rx+(x-key.rx)*c-(y-key.ry)*s,y:key.ry+(x-key.rx)*s+(y-key.ry)*c,key};
    });
    const minX=Math.min(...points.map(p=>p.x)),maxX=Math.max(...points.map(p=>p.x)),minY=Math.min(...points.map(p=>p.y)),maxY=Math.max(...points.map(p=>p.y));
    // KLE and KiCad both use increasing Y toward the bottom of the board view.
    // Keeping that direction places offset keys on the same side as the layout
    // preview (the previous maxY - p.y mirrored those keys vertically).
    return{keys:points.map(p=>({...p,x:margin+(p.x-minX)*pitch,y:margin+(p.y-minY)*pitch})),width:(maxX-minX)*pitch+2*margin,height:(maxY-minY)*pitch+2*margin,ignoredOverlaps:candidates.length-physicalKeys.length};
  }
  function buildKicadPcb(keys,templates){
    const geo=pcbGeometry(keys),nets=new Map([['',0]]),netId=name=>{if(!nets.has(name))nets.set(name,nets.size);return nets.get(name)};
    const items=[],rows=new Map(),rowCandidates=new Map(),socketAssignments=[],diodeAssignments=[];
    const transform=(origin,offset,rotation)=>{const angle=rotation*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);return{x:origin.x+offset[0]*c-offset[1]*s,y:origin.y+offset[0]*s+offset[1]*c}};
    geo.keys.forEach((point,index)=>{const key=point.key,row=Number(key.row),col=Number(key.col),internal=`KEY_${row}_${col}`,cnet=`COL${col}`;netId(`ROW${row}`);netId(cnet);netId(internal);const socketItem={template:'MX_KEY',ref:'SW'+(index+1),value:'MX_KEY',at:point,rotation:Number(key.r)||0,padNets:{}};items.push(socketItem);const group=rowCandidates.get(row)||[];group.push({point,key,internal,cnet,socketItem});rowCandidates.set(row,group)});
    // Keep physical keyboard rows isolated too: duplicated or sparse matrix ROW
    // assignments must never make switches on different visual lines share a diode.
    for(const[row,group]of rowCandidates){group.sort((a,b)=>a.point.y-b.point.y);let line=-1,anchor=null;for(const member of group){if(anchor===null||member.point.y-anchor>19.05*.55){line++;anchor=member.point.y}const id=`${row}:${line}`,entry=rows.get(id)||{row,group:[]};entry.group.push(member);rows.set(id,entry)}}
    let diodeIndex=1;
    const socketSignalPads=templates.MX_KEY.pads.filter(p=>p.number==='1'||p.number==='2'),diodeInputPads=templates.BAT54C.pads.filter(p=>p.number==='1'||p.number==='2');
    for(const{row,group}of rows.values()){
      // Walk each physical row from left to right. Pair consecutive keys
      // (1+2, 3+4, ...) so a diode can never skip over a nearer key.
      const ordered=[...group].sort((a,b)=>a.point.x-b.point.x||a.point.y-b.point.y),pairs=[];
      for(let i=0;i<ordered.length;){if(ordered[i].key.separateDiode===true){pairs.push([ordered[i]]);i++;continue}if(i+1<ordered.length&&ordered[i+1].key.separateDiode!==true){pairs.push([ordered[i],ordered[i+1]]);i+=2;continue}pairs.push([ordered[i]]);i++}
      for(const members of pairs){const[first,second]=members;let rotation,center;
      if(second){const dx=second.point.x-first.point.x,dy=second.point.y-first.point.y,axis=Math.atan2(dy,dx);rotation=axis*180/Math.PI;center={x:(first.point.x+second.point.x)/2,y:(first.point.y+second.point.y)/2}}
      else{const angle=(Number(first.key.r)||0)*Math.PI/180,axis={x:Math.cos(angle),y:Math.sin(angle)},normal={x:-axis.y,y:axis.x},towardCenter=(geo.width/2-first.point.x)*axis.x+(geo.height/2-first.point.y)*axis.y,side=towardCenter>=0?1:-1;rotation=angle*180/Math.PI;center={x:first.point.x+axis.x*side*8+normal.x*.889,y:first.point.y+axis.y*side*8+normal.y*.889}}
      // Preserve the reference BAT54C silkscreen geometry. Route each switch's
      // diode-side pad to the physically nearest diode input, with the other
      // switch pad carrying the column net.
      // The reference MX_KEY footprint uses pad 2 for the diode-side signal
      // and pad 1 for the column. Keep this pinout fixed for every switch.
      const assignments=members.map(member=>{const socketPad=socketSignalPads.find(p=>p.number==='2');return{member,socketPad,point:transform(member.point,socketPad.at,Number(member.key.r)||0)}});
      const diodeWorld=diodeInputPads.map(diodePad=>({diodePad,point:transform(center,diodePad.at,rotation)}));
      let best=null;
      if(second){for(const swap of [false,true]){const left=assignments[0],right=assignments[1],p0=diodeWorld[swap?1:0],p1=diodeWorld[swap?0:1],cost=Math.hypot(left.point.x-p0.point.x,left.point.y-p0.point.y)+Math.hypot(right.point.x-p1.point.x,right.point.y-p1.point.y);if(!best||cost<best.cost)best={cost,pairs:[{...left,diodePad:p0.diodePad},{...right,diodePad:p1.diodePad}]}}}
      else{const choice=assignments[0];for(const diode of diodeWorld){const cost=Math.hypot(choice.point.x-diode.point.x,choice.point.y-diode.point.y);if(!best||cost<best.cost)best={cost,pairs:[{...choice,diodePad:diode.diodePad}]}}}
      const diodeRef='D'+diodeIndex++,padNets={'3':`ROW${row}`};for(const pair of best.pairs){const{member,socketPad,diodePad}=pair;member.socketItem.padNets[socketPad.number]=member.internal;member.socketItem.padNets[socketSignalPads.find(p=>p.number!==socketPad.number).number]=member.cnet;padNets[diodePad.number]=member.internal;socketAssignments.push({row:Number(row),col:Number(member.key.col),ref:member.socketItem.ref,diodeRef,nearPad:socketPad.number,farPad:socketSignalPads.find(p=>p.number!==socketPad.number).number,diodePad:diodePad.number,nearNet:member.internal,farNet:member.cnet})}
      // A singleton still uses the full BAT54C footprint. Connect its unused
      // junction input to the same key net so no diode pad is left floating.
      if(!second){const unused=diodeInputPads.find(p=>!padNets[p.number]);padNets[unused.number]=first.internal}
      items.push({template:'BAT54C',ref:diodeRef,value:'BAT54C',at:center,rotation,padNets});diodeAssignments.push({ref:diodeRef,row:Number(row),members:members.map(member=>member.socketItem.ref),at:center})}}
    for(const item of items){const pads=templates[item.template].pads.filter(p=>p.number);for(const pad of pads)if(!item.padNets[pad.number])throw Error(`${item.ref} 的 ${item.template} 焊盘 ${pad.number} 没有分配网络。`)}
    if(socketAssignments.length!==geo.keys.length)throw Error('有轴座没有分配到 BAT54C 二极管引脚。');
    for(const assignment of socketAssignments){const diode=items.find(item=>item.ref===assignment.diodeRef),socket=items.find(item=>item.ref===assignment.ref);if(assignment.nearPad!=='2'||assignment.farPad!=='1'||socket?.padNets['2']!==assignment.nearNet||socket?.padNets['1']!==assignment.farNet||!diode||diode.padNets[assignment.diodePad]!==assignment.nearNet)throw Error(`${assignment.ref} 必须使用轴座 2 脚连接对应 BAT54C，1 脚连接列网络。`)}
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
        `    (property "Reference" ${JSON.stringify(item.ref)} (at 0 -5 0) (layer "B.Fab") (effects (font (size 1 1) (thickness 0.18))))`,
        `    (property "Value" ${JSON.stringify(item.value)} (at 0 5 0) (layer "B.Fab") (effects (font (size 1 1) (thickness 0.15))))`);
      if(item.template==='BAT54C')q.push('    (fp_text user "BAT54C" (at 0 2.7) (layer "B.SilkS") (effects (font (size 0.85 0.85) (thickness 0.14))))');
      for(const t of fp.silkTracks)q.push(`    (fp_line (start ${t.start.map(fmt).join(' ')}) (end ${t.end.map(fmt).join(' ')}) (stroke (width ${fmt(t.width)}) (type default)) (layer "B.SilkS"))`);
      for(const a of fp.silkArcs){let sweep=(a.end-a.start)%360;if(sweep<0)sweep+=360;const point=angle=>[a.center[0]+a.radius*Math.cos(angle*Math.PI/180),a.center[1]-a.radius*Math.sin(angle*Math.PI/180)],start=point(a.start),mid=point(a.start+sweep/2),end=point(a.start+sweep);q.push(`    (fp_arc (start ${start.map(fmt).join(' ')}) (mid ${mid.map(fmt).join(' ')}) (end ${end.map(fmt).join(' ')}) (stroke (width ${fmt(a.width)}) (type default)) (layer "B.SilkS"))`)}
      q.push(padLines(fp,item),'  )');
    }
    q.push(`  (gr_rect (start 0 0) (end ${fmt(geo.width)} ${fmt(geo.height)}) (stroke (width 0.05) (type default)) (fill none) (layer "Edge.Cuts"))`,'  )');return{content:q.join('\n')+'\n',geometry:geo,items,components:items.length,sockets:geo.keys.length,diodes:diodeIndex-1,nets:[...nets.keys()].filter(Boolean),socketAssignments,diodeAssignments};
  }
  root.pcbGeometry=pcbGeometry;root.buildKicadPcb=buildKicadPcb;
})(globalThis);
