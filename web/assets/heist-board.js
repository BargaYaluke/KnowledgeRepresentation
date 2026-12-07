/* Read-only ship's chart. The game exports the explored cells and public
   doors. The chart never inspects world state, requests commands, or saves
   a preference. Its sole control closes the chart. */
(() => {
  'use strict';
  const deep='#0d242b', ink='#a0cfc3', faded='#73998f', warning='#ff897d';
  const visibleAt=(foes,r)=>r.known&&r.liveVision!==false?foes.filter(e=>e.room===r.id):[];
  const patrol=e=>(e.id==='guard'||e.id==='reserve')&&e.disabled===0;
  const clip=(x,a,b)=>Math.min(b,Math.max(a,x));
  const cell=r=>String.fromCharCode(65+r.x)+String(r.y+1).padStart(2,'0');
  const visited=r=>r.visited??r.known;
  const node=(tag,cls,content)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(content!=null)n.textContent=content;return n};
  const line=(c,x,y,X,Y,col,w=1)=>{c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.strokeStyle=col;c.lineWidth=w;c.stroke()};
  const path=(c,pts,stroke,fill,w=1,close=true)=>{if(!pts.length)return;c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));if(close)c.closePath();if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke()}};
  const ring=(c,x,y,r,col,fill,w=1)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);if(fill){c.fillStyle=fill;c.fill()}if(col){c.strokeStyle=col;c.lineWidth=w;c.stroke()}};
  const text=(c,str,x,y,size,col,align='center')=>{c.font=size+'px Consolas, monospace';c.textAlign=align;c.textBaseline='middle';c.fillStyle=col;c.fillText(str,x,y)};
  function silhouette(r,w,h){
    const a=-w/2,b=-h/2,x=w/2,y=h/2,k=Math.min(h*.22,w*.13);
    if(!r.known)return [[a+k,b],[x-k,b],[x,b+k],[x,y-k],[x-k,y],[a+k,y],[a,y-k],[a,b+k]];
    if(r.kind==='terminal')return [[a,b+k],[a+k,b],[x-k*2,b],[x-k*2,b+k*.5],[x-k,b+k*.5],[x,b+k*1.5],[x,y-k],[x-k,y],[a,y]];
    if(r.kind==='exit'||r.id==='dock')return [[a,b+2*k],[a+1.7*k,b],[x-1.7*k,b],[x,b+2*k],[x,y-k],[x-k,y],[a+k,y],[a,y-k]];
    if(['pump','ballast','berth'].includes(r.id))return [[a,b+k],[a+k,b],[x-k,b],[x,b+k],[x,y-k],[x-k,y],[a+k,y],[a,y-k]];
    return [[a,b],[x-k,b],[x,b+k],[x,y],[a+k*.65,y],[a,y-k*.65]];
  }
  function symbol(c,r,x,y,scale,col){
    c.save();c.translate(x,y);c.scale(scale,scale);c.strokeStyle=col;c.fillStyle=col;c.lineWidth=1.4;
    const l=(x,y,X,Y)=>line(c,x,y,X,Y,col,1.4);
    const rect=(x,y,w,h)=>c.strokeRect(x,y,w,h);
    if(!r.known){rect(-5,-7,10,13);l(-2,-4,1,-4);l(1,-4,1,-1);l(1,-1,-1,0);l(-1,2,-1,3)}
    else if(r.kind==='terminal'||r.id==='control'){rect(-8,-6,16,10);l(-5,-3,3,-3);l(-5,0,0,0);l(0,4,0,7);l(-4,7,4,7)}
    else if(r.kind==='exit'){path(c,[[-8,4],[-6,1],[-5,-4],[-2,-7],[2,-7],[5,-4],[6,1],[8,4]],col,null,1.4);l(-9,6,9,6);ring(c,0,-1,2,col,null)}
    else if(r.id==='dock'){l(-8,-6,-8,4);l(8,-6,8,4);l(-8,4,-4,7);l(-4,7,4,7);l(4,7,8,4);l(-4,-5,-4,1);l(4,-5,4,1);l(-4,1,4,1)}
    else if(r.id==='pump'||r.id==='ballast'){ring(c,0,0,5,col,null,1.3);ring(c,0,0,1.6,col,null);l(-10,0,-5,0);l(5,0,9,0);l(9,0,9,-4)}
    else if(r.id==='relay'){path(c,[[-1,-7],[-6,1],[-1,1],[-3,7],[6,-2],[1,-2],[3,-7]],col,null,1.2)}
    else if(r.id==='supply'||r.id==='locker'){rect(-8,-5,8,10);rect(1,-5,7,10);l(-6,-2,-3,-2);l(3,-2,6,-2)}
    else{for(const i of [-5,0,5])l(i-2,4,i+2,-4)}
    c.restore();
  }
  function door(c,A,B,closed){
    const dx=B.x-A.x,dy=B.y-A.y,L=Math.hypot(dx,dy);if(!L)return;
    const px=-dy/L,py=dx/L,gap=clip(Math.min(A.h,B.h)*.082,2,4.3);
    const col=closed?'#c98b6d':A.r.known&&B.r.known?'#86b6a9':'#5f817d';
    line(c,A.x,A.y,B.x,B.y,deep,2*gap+3);
    if(!A.r.known||!B.r.known)c.setLineDash([4,3]);
    for(const m of [-1,1])line(c,A.x+m*gap*px,A.y+m*gap*py,B.x+m*gap*px,B.y+m*gap*py,col,1.2);
    c.setLineDash([]);const x=(A.x+B.x)/2,y=(A.y+B.y)/2;
    if(closed){
      ring(c,x,y,6,'#e4ac83','#352e29',1.2);
      line(c,x-2.8,y-2.8,x+2.8,y+2.8,'#ffd2a7',1.7);
      line(c,x-2.8,y+2.8,x+2.8,y-2.8,'#ffd2a7',1.7)
    }else line(c,x-px*(gap+1),y-py*(gap+1),x+px*(gap+1),y+py*(gap+1),faded,1.3);
  }
  const inks={lin:'#8cdbca',qiao:'#f4be82'};
  function paint(c,m,s,crew,enemies){
    const {x,y,w,h,r}=m,here=crew.some(a=>a.id===s.active),tiny=w<47||h<30,known=r.known;
    const guard=enemies.some(patrol),entered=known&&visited(r);
    const fill=here?'#345950':guard?'#432e32':entered?'#253f41':known?'#152f35':deep;
    c.save();c.translate(x,y);c.lineJoin='round';
    if(!known)c.setLineDash([3,3]);
    path(c,silhouette(r,w,h),guard?warning:here?'#d4efcf':entered?ink:known?'#85a99f':'#698982',fill,guard?3:here?2.3:1.35);c.setLineDash([]);
    if(entered&&w>51)path(c,silhouette(r,w-7,h-7),guard?'#8f5251':here?'#729f88':'#527770',null,.8);
    if(!tiny)symbol(c,r,0,-h*.18,Math.min(1.52,h/38,w/46),here?'#e0f3d7':known?ink:faded);
    // Locators run along the upper edge. Both remain visible in a shared room.
    const pinW=clip(w*.17,7,13);
    crew.forEach((a,i)=>{
      const cx=(i-(crew.length-1)/2)*(pinW+2),cy=-h/2-1;
      path(c,[[cx-pinW/2,cy-3],[cx+pinW/2,cy-3],[cx+pinW/2,cy+1.5],[cx,cy+5],[cx-pinW/2,cy+1.5]],deep,inks[a.id]||ink,1)
    });
    if(guard){ // The triangle repeats the red edge for colour-blind readers.
      const X=-w/2+3,Y=-h/2+1;
      path(c,[[X,Y-6],[X+5.5,Y+4],[X-5.5,Y+4]],deep,warning,.9);
    }
    if(enemies.some(e=>e.id==='drone'&&e.disabled===0)){
      const X=w/2-3,Y=-h/2+1;ring(c,X,Y,3.6,deep,'#f4c485',1.2);
    }
    c.restore();
  }
  function attach(canvas,targets,onReturn){
    const host=canvas.parentElement,c=canvas.getContext('2d');
    host.setAttribute('aria-label','战术舱图');
    const meter=node('span','chart-meter');
    const back=node('button','chart-back','返回实景');back.type='button';back.dataset.chartBack='';
    back.addEventListener('click',()=>onReturn?.());
    const plot=node('div','chart-viewport'),drawing=node('div','chart-drawing');
    targets.setAttribute('aria-hidden','true');drawing.append(canvas,targets);
    const bottom=node('aside','chart-legend'),keys=node('div','chart-keys'),teamKey=node('div','chart-team'),scannerKey=node('span','key-scanner','侦察机');
    bottom.setAttribute('aria-label','图例与队员位置');
    for(const [cls,title] of [['here','所在舱'],['seen','已进入'],['peek','已窥察'],['fog','未知舱门'],['seal','封门'],['guard','巡卫在场']]){
      keys.append(node('span','key-'+cls,title))
    }
    const radarKey=node('span','key-radar','敌机信号');
    keys.append(scannerKey,radarKey);bottom.append(keys,teamKey);
    // Screen-reader browsing provides a spatial equivalent for the ink. The
    // directory is intentionally plain text, so Tab only reaches the close button.
    const transcript=node('section','chart-sr');transcript.setAttribute('aria-label','航图文字索引');
    plot.append(drawing,meter,back,bottom);host.replaceChildren(plot,transcript);
    let s=null,last='',painted=null;
    function siteRooms(){return (s?.rooms||[]).filter(r=>Number.isFinite(r.x)&&Number.isFinite(r.y))}
    function refresh(){
      if(!s||host.hidden||!plot.clientWidth||!plot.clientHeight)return;
      const w=plot.clientWidth,h=plot.clientHeight,d=clip(window.devicePixelRatio||1,1,2),
        rooms=siteRooms(),links=s.links||[],members=(s.agents||[]).filter(a=>a.status==='active'),foes=s.enemies||[];
      // Showing the sheet draws immediately and schedules a ResizeObserver
      // notification. Keep the same labels when neither data nor size changed.
      const top=Math.max(meter.offsetTop+meter.offsetHeight,back.offsetTop+back.offsetHeight)+8,
        bottomY=bottom.offsetTop-8,available=Math.max(72,bottomY-top);
      if(painted&&painted.stamp===last&&painted.w===w&&painted.h===h&&painted.d===d&&painted.top===top&&painted.bottom===bottomY)return;
      painted={stamp:last,w,h,d,top,bottom:bottomY};
      if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
        canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)
      }
      c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);targets.replaceChildren();if(!rooms.length)return;
      const contacts=s.radarContacts||[],points=rooms.concat(contacts);
      const xs=points.map(r=>r.x),ys=points.map(r=>r.y),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
      const cols=x1-x0+1,rows=y1-y0+1,mx=w<450?14:w<750?25:46;
      const pitchX=Math.min(194,(w-2*mx)/cols),pitchY=Math.min(143,available/rows,pitchX*1.25);
      const rx=Math.min(137,pitchX*.76),ry=Math.min(83,pitchY*.65,rx*.74);
      const frame=rooms.map(r=>({r,x:w/2+(r.x-(x0+x1)/2)*pitchX,y:top+available/2+(r.y-(y0+y1)/2)*pitchY,w:rx*(r.known?1:.78),h:ry*(r.known?1:.82)}));
      const index=new Map(frame.map(m=>[m.r.id,m]));
      if(w>=650&&available>=235){
        for(let x=x0;x<=x1;x++){
          const X=w/2+(x-(x0+x1)/2)*pitchX;
          text(c,String.fromCharCode(65+x),X,top+3,11,faded);
        }
        for(let y=y0;y<=y1;y++){
          const Y=top+available/2+(y-(y0+y1)/2)*pitchY;text(c,String(y+1).padStart(2,'0'),mx/2,Y,11,faded);
        }
      }
      for(const e of links){const A=index.get(e.from),B=index.get(e.to);if(A&&B)door(c,A,B,e.closed)}
      for(const m of frame){
        const r=m.r,crew=members.filter(a=>a.room===r.id),enemies=visibleAt(foes,r);
        paint(c,m,s,crew,enemies);
        const label=node('span','chart-room',r.known?r.name:cell(r));
        label.dataset.room=r.id;label.dataset.known=String(r.known);label.dataset.here=String(crew.some(a=>a.id===s.active));
        if(enemies.some(patrol))label.dataset.guarded='true';
        label.dataset.cx=m.x;label.dataset.cy=m.y;
        const name=label.textContent,small=m.w<47||m.h<30;
        label.style.left=m.x+'px';label.style.top=(m.y+(small?0:m.h*.205))+'px';
        // Long Chinese landmark names use two lines on the narrowest charts.
        const limit=small&&name.length>3?Math.ceil(name.length/2):name.length;
        if(limit!==name.length)label.replaceChildren(document.createTextNode(name.slice(0,limit)),node('br'),document.createTextNode(name.slice(limit)));
        label.style.fontSize=clip((m.w-3)/(limit+.35),9,w<450?14:18)+'px';
        targets.append(label);
      }
      // A radio fix grants coordinates only. It never draws a room or corridor.
      for(const contact of contacts){
        const same=contacts.filter(k=>k.x===contact.x&&k.y===contact.y);
        const slot=same.indexOf(contact)-(same.length-1)/2;
        const marker=node('span','chart-radar',({guard:'巡',drone:'侦',reserve:'援'})[contact.id]||'•');marker.dataset.radarUnit=contact.id;
        marker.style.left=(w/2+(contact.x-(x0+x1)/2)*pitchX+slot*16)+'px';
        const overlaps=frame.find(m=>m.r.x===contact.x&&m.r.y===contact.y);
        marker.style.top=(top+available/2+(contact.y-(y0+y1)/2)*pitchY+(overlaps?overlaps.h*.5:0))+'px';
        targets.append(marker);
      }
    }
    function describe(){
      const rooms=siteRooms(),ref=new Map(rooms.map(r=>[r.id,r])),doors=s.links||[],members=(s.agents||[]).filter(a=>a.status==='active'&&ref.has(a.room)),foes=s.enemies||[];
      const label=id=>{const r=ref.get(id);return cell(r)+' '+(r.known?r.name:'未知舱门')};
      const known=rooms.filter(r=>r.known).length;
      meter.textContent='已辨认 '+known+' 舱';
      scannerKey.hidden=!rooms.some(r=>visibleAt(foes,r).some(e=>e.id==='drone'&&e.disabled===0));
      const contacts=s.radarContacts||[],rounds=Math.max(0,...members.map(a=>a.sightRounds||0));
      radarKey.hidden=!rounds;radarKey.textContent='敌机信号 · '+rounds+' 回合';
      teamKey.replaceChildren();for(const a of members){const b=node('span','chart-crew',a.name+' '+cell(ref.get(a.room)));b.dataset.crew=a.id;teamKey.append(b)}
      const list=node('ul');for(const r of rooms){
        const crew=members.filter(a=>a.room===r.id).map(a=>a.name+(a.id===s.active?'（当前队员）':''));
        const seen=visibleAt(foes,r).map(e=>e.name+(e.disabled?'（停机）':''));
        const adjacent=doors.filter(d=>(d.from===r.id||d.to===r.id)&&ref.has(d.to)&&ref.has(d.from))
          .map(d=>{const id=d.from===r.id?d.to:d.from;return label(id)+(d.closed?'（封锁）':'')});
        list.append(node('li','',[label(r.id),r.known?(visited(r)?'已进入':'已窥察'):'未窥察',...crew,...seen,adjacent.length?'相连舱门 '+adjacent.join('、'):''].filter(Boolean).join('。')))
      }
      for(const k of contacts){
        const name=({guard:'巡卫',drone:'侦察机',reserve:'增援巡卫'})[k.id]||'敌机';
        list.append(node('li','','定位信号 · '+name+' · '+cell(k)));
      }
      transcript.replaceChildren(node('p','','此图只供查阅。舱门和设施的操作在实景内进行。'),list)
    }
    const ro=new ResizeObserver(refresh);ro.observe(plot);ro.observe(bottom);ro.observe(back);
    return {update(next){s=next;if(!s)return;
      // Information can change while the chart is closed. Draw on return at
      // the visible size; harmless dialog rerenders can reuse the transcript.
      const stamp=JSON.stringify([s.rooms,s.links,s.agents?.map(a=>[a.id,a.name,a.room,a.status,a.sightRounds]),s.active,s.enemies,s.radarContacts]);
      if(stamp!==last){last=stamp;describe()}refresh()
    },destroy(){ro.disconnect()}};
  }
  window.HeistBoard={attach};
})();
