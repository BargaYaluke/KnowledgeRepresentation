/* Interactive pixel cutaway rendered solely from the public room projection. */
(() => {
  'use strict';
  const gear={a:'#12242c',b:'#aa8056',c:'#e1ac67',d:'#486167',e:'#c9e8d5',f:'#86bfba',g:'#597c80',h:'#977146',i:'#6d6c50',j:'#d19d67',o:'#f5d396'};
  const lin={...gear,b:'#3f777d',c:'#89c4ac',h:'#557f74',i:'#485e5a',j:'#8cbb9c'};
  // Draw on a native one-pixel grid, then scale the finished enamel and glass
  // together. The integral row spans keep even the outermost pixels crisp.
  const unitArt=new Map();
  function unit(c,id,disabled){
    const scout=id==='drone',reserve=id==='reserve',key=(scout?'scan':reserve?'reserve':'guard')+Number(disabled);
    let tile=unitArt.get(key);
    if(!tile){
      tile=document.createElement('canvas');tile.width=56;tile.height=48;
      const q=tile.getContext('2d');q.translate(28,46);
      const rect=(x,y,w,h,col)=>{q.fillStyle=col;q.fillRect(x,y,w,h)};
      const rows=(y,spans,col)=>spans.forEach(([a,b],i)=>rect(a,y+i,b-a+1,1,col));
      const pixelShape=(pts,col)=>{
        const ys=pts.map(p=>p[1]),min=Math.min(...ys),max=Math.max(...ys);
        for(let y=min;y<max;y++){const cut=[];for(let i=0,j=pts.length-1;i<pts.length;j=i++){
          const [x1,y1]=pts[j],[x2,y2]=pts[i],yy=y+.5;
          if((y1<=yy&&y2>yy)||(y2<=yy&&y1>yy))cut.push(x1+(yy-y1)*(x2-x1)/(y2-y1));
        }cut.sort((a,b)=>a-b);for(let i=0;i<cut.length;i+=2){const x=Math.ceil(cut[i]-.5),w=Math.ceil(cut[i+1]-.5)-x;
          if(w>0)rect(x,y,w,1,col)}}
      };
      const ink='#14272c',deep='#33464a',edge='#53666a',cream=reserve?'#aec1bd':scout?'#c5d4c5':'#dbd6be',
        glint=reserve?'#e0e3cf':'#f3ead0',shade=reserve?'#748d91':scout?'#879e99':'#a5ab9f',
        mid=reserve?'#8ea5a5':scout?'#a8bab0':'#c0c1af',accent=reserve?'#d39b60':scout?'#819993':'#ba754e';
      const lamp=disabled?'#566365':scout?'#71d5c5':'#ffae6c',lampHi=disabled?'#718080':'#fff0bb';
      if(scout){
        // A low, broad hydrofoil surrounds one gimballed lens. The lateral
        // float chambers are continuous wings, with no struts or propellers.
        pixelShape([[-26,-25],[-22,-29],[-12,-32],[8,-32],[21,-28],[26,-23],[25,-20],
          [16,-18],[8,-20],[-9,-20],[-17,-17],[-24,-19]],ink);
        pixelShape([[-24,-25],[-20,-28],[-11,-30],[9,-30],[20,-27],[24,-24],[20,-23],
          [9,-24],[-8,-23],[-19,-20],[-24,-21]],shade);
        pixelShape([[-23,-25],[-13,-29],[-4,-29],[-12,-25],[-21,-23]],cream);
        pixelShape([[7,-30],[18,-27],[23,-24],[18,-24],[11,-26]],mid);
        rect(-19,-26,6,1,glint);rect(-21,-23,2,2,accent);rect(20,-24,3,1,accent);
        rect(-18,-22,3,1,deep);rect(15,-22,4,1,deep);
        pixelShape([[-13,-28],[-9,-33],[-2,-36],[6,-36],[12,-33],[15,-28],[15,-23],
          [10,-18],[5,-16],[-4,-16],[-12,-20]],ink);
        pixelShape([[-11,-28],[-8,-32],[-2,-34],[6,-34],[11,-31],[13,-28],[13,-24],
          [7,-22],[-6,-22],[-11,-24]],mid);
        pixelShape([[-10,-29],[-5,-32],[0,-34],[6,-34],[10,-32],[8,-30],[1,-30],[-3,-27]],cream);
        rect(-2,-33,7,1,glint);rect(9,-29,2,2,shade);rect(11,-26,2,1,glint);
        pixelShape([[-9,-26],[-5,-29],[2,-29],[6,-25],[6,-18],[2,-14],[-5,-14],[-10,-18]],ink);
        rows(-27,[[-5,2],[-7,3],[-8,4],[-8,4],[-8,4],[-8,4],[-8,4],[-7,3],[-6,2],[-5,1]],edge);
        rows(-26,[[-5,0],[-6,1],[-7,2],[-7,2],[-7,2],[-6,1],[-5,0]],'#193e45');
        rows(-25,[[-5,-2],[-6,-1],[-6,-1],[-6,-1],[-5,-2]],lamp);
        rect(-5,-24,3,3,disabled?deep:'#266e79');rect(-5,-25,2,2,lampHi);
        rect(-3,-18,4,1,ink);rect(7,-23,3,1,disabled?edge:'#dfaa66');
      }else{
        // The patrol model is a buoyant pressure capsule. Its lower hull
        // narrows into a single flush induction ring with open air below it.
        pixelShape([[-15,-36],[-9,-41],[-4,-43],[6,-43],[13,-41],[18,-36],[20,-31],
          [20,-23],[18,-18],[13,-13],[7,-10],[3,-9],[-5,-9],[-12,-12],[-17,-17],
          [-20,-23],[-20,-30]],ink);
        pixelShape([[-17,-31],[-14,-35],[-9,-39],[-3,-41],[6,-41],[12,-39],[16,-35],
          [18,-30],[18,-24],[15,-20],[9,-17],[-6,-17],[-14,-20],[-18,-25]],shade);
        pixelShape([[-17,-31],[-12,-37],[-6,-40],[5,-41],[11,-39],[13,-36],[10,-31],
          [4,-27],[-6,-26],[-14,-28]],cream);
        pixelShape([[-15,-32],[-9,-38],[-4,-40],[4,-40],[2,-38],[-6,-37],[-11,-32]],glint);
        pixelShape([[10,-38],[14,-36],[17,-32],[17,-29],[12,-30],[9,-32]],mid);
        // Asymmetric ceramic plates, stamped service stripes and two bolts.
        rect(0,-40,3,1,edge);rect(-2,-39,2,1,shade);rect(-4,-38,2,1,shade);
        rect(8,-38,3,1,accent);rect(10,-37,2,1,accent);rect(11,-36,2,2,accent);
        if(reserve){rect(12,-37,2,1,accent);rect(14,-36,2,2,accent)}
        rect(-15,-33,1,1,deep);rect(13,-33,1,1,deep);
        // One unbroken tinted visor wraps around the shell. The reserve unit
        // carries two separate tracking apertures behind its darker visor.
        pixelShape([[-18,-29],[-15,-32],[-9,-34],[2,-34],[10,-32],[16,-29],[17,-26],
          [14,-23],[7,-22],[-7,-22],[-15,-24],[-18,-26]],ink);
        pixelShape([[-16,-29],[-12,-31],[-7,-32],[3,-32],[10,-30],[14,-28],[12,-27],
          [5,-28],[-5,-29],[-13,-27]],'#315057');
        rect(-11,-31,4,1,'#76908c');rect(-15,-29,2,1,'#698686');
        if(reserve){rect(-10,-28,4,3,lamp);rect(-3,-28,4,3,lamp);rect(-10,-28,2,1,lampHi);rect(-3,-28,2,1,lampHi)}
        else{rect(-11,-28,10,2,lamp);rect(-9,-29,6,1,lamp);rect(-10,-28,5,1,lampHi)}
        rect(12,-26,2,1,deep);
        pixelShape([[-17,-24],[-12,-22],[-4,-21],[6,-21],[14,-23],[16,-23],[14,-18],
          [9,-13],[4,-11],[-4,-11],[-10,-14],[-15,-19]],mid);
        pixelShape([[-15,-23],[-7,-21],[2,-20],[0,-15],[-3,-13],[-9,-16],[-13,-19]],cream);
        pixelShape([[3,-20],[12,-22],[15,-23],[13,-19],[8,-15],[2,-13]],shade);
        rect(-11,-20,5,1,glint);rect(7,-19,5,1,deep);rect(7,-17,3,1,edge);
        rect(-3,-12,8,1,deep);rect(-2,-11,5,1,disabled?edge:'#80b5af');
      }
      unitArt.set(key,tile);
    }
    c.drawImage(tile,-28,-46);
  }
  const INK='#0e2029', WALL='#273e46', STEEL='#46616a', TRIM='#708986', BRASS='#bf9565', MINT='#abdcc7';
  const dirNames={n:'北',e:'东',s:'南',w:'西'};
  // Sign and event target have exactly the same footprint, measured in CSS pixels.
  const clamp=(lo,value,hi)=>Math.max(lo,Math.min(hi,value));
  function pen(c){
    const r=(x,y,w,h,col)=>{if(w<=0||h<=0)return;c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))};
    const p=(points,col)=>{c.fillStyle=col;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(Math.round(x),Math.round(y)):c.moveTo(Math.round(x),Math.round(y)));c.closePath();c.fill()};
    const l=(x,y,X,Y,col,d=1)=>{const n=Math.max(Math.abs(X-x),Math.abs(Y-y),1);for(let i=0;i<=n;i++)r(x+(X-x)*i/n,y+(Y-y)*i/n,d,d,col)};
    const panel=(x,y,w,h,col,k=4)=>p([[x+k,y],[x+w-k,y],[x+w,y+k],[x+w,y+h-k],[x+w-k,y+h],[x+k,y+h],[x,y+h-k],[x,y+k]],col);
    return {r,p,l,panel};
  }
  function viewRoom(s){
    const a=s.agents?.find(x=>x.id===s.active);
    const room=s.rooms?.find(r=>r.id===a?.room);if(!room)return;
    const doors=[];
    for(const edge of s.links||[]){
      const id=edge.from===room.id?edge.to:edge.to===room.id?edge.from:null;
      const dest=id&&s.rooms.find(x=>x.id===id);if(!dest)continue;
      const dx=dest.x-room.x,dy=dest.y-room.y;
      const dir=dx===1?'e':dx===-1?'w':dy===1?'s':dy===-1?'n':null;
      if(dir)doors.push({kind:'door',dir,id:dest.id,name:dest.known?dest.name:'未勘察',closed:!!edge.closed});
    }
    const agents=(s.agents||[]).filter(p=>p.room===a.room&&p.status==='active');
    const foes=(s.enemies||[]).filter(p=>p.room===a.room);
    const floor=(s.floor||[]).filter(p=>p.room===a.room);
    return {s,room,a,doors,agents,foes,floor};
  }
  function facility(room,s){
    if(room.kind==='terminal')return s.mission==='detention'?'拘留舱':s.mission==='finale'?'核心主机':'任务终端';
    if(room.kind==='exit')return '救生钟';
    if(room.kind==='store'&&((s.actions||[]).some(a=>a.command==='open_safe')||room.description?.includes('回收柜')))return '回收柜';
    if(room.id==='relay')return '继电器';
    if(room.id==='control')return '控制台';
    return null;
  }
  // Logical pixels share one isotropic scale on both axes. A narrow screen
  // gets a taller cutaway with taller windows, not a crop of a widescreen image.
  // Keep navigation and the cast in the uncovered part of the room. The plate
  // and under-deck still paint to every screen edge behind the instruments.
  function geometry(host,v){
    const bounds=host.getBoundingClientRect(),cw=bounds.width,ch=bounds.height;
    const frame=host.closest('#field-glass');
    const scale=Math.max(1,Math.min(cw/490,ch/260,4.15));
    const w=Math.round(cw/scale),h=Math.round(ch/scale),top=0;
    const signW=Math.round(clamp(60,cw*.056,118)),signH=Math.round(clamp(44,cw*.034,68));
    const upper=Array.from(frame?.querySelectorAll('.scene-location,.field-readouts,#threat-panel')||[])
      .map(e=>e.getBoundingClientRect()).filter(r=>r.width&&r.height&&r.bottom>bounds.top);
    // Paint the background to the first row. Only fixtures sharing horizontal
    // space with a visible top instrument need to move below that instrument.
    const ceiling=(x,halfWidth,gap=7)=>Math.max(7,...upper.filter(r=>
      bounds.left+x+halfWidth+gap>r.left&&bounds.left+x-halfWidth-gap<r.right).map(r=>r.bottom-bounds.top+gap));
    const tight=h-top<178,portrait=cw<=620&&ch>cw*1.25;
    const blocks=Array.from(frame?.querySelectorAll('.navigation-hud,.control-hud')||[])
      .flatMap(el=>el.matches('.navigation-hud')&&el.children.length?Array.from(el.children):[el])
      .map(el=>el.getBoundingClientRect()).filter(r=>r.width&&r.height)
      .map(r=>({x:r.left-bounds.left,right:r.right-bounds.left,top:r.top-bounds.top}));
    const free=(x,radius)=>Math.min(ch,...blocks.filter(b=>x+radius>b.x&&x-radius<b.right).map(b=>b.top))/scale;
    // The keel can pass behind the corner instruments. Only the stations
    // actually sharing their horizontal space need vertical clearance.
    const deck=Math.floor(Math.min(h*.86, v.room.hasCover!==false?free(cw*.30,23)-Math.max(10,30/scale):h,
      v.floor.length?free(cw*.753,22)-Math.max(12,36/scale):h,
      v.doors.some(d=>d.dir==='s')?free(cw*.54,signW/2+3)-Math.max(12,(signH/2+22)/scale):h,
      free(20,22)+8,free(cw-20,22)+8));
    const end=Math.round(Math.min(h-3,deck+Math.min(31,Math.max(22,h*.065))));
    return {w,h,deck,top,end,cw,ch,scale,tight,portrait,ceiling,signW,signH,actorZoom:portrait?1.42:Math.min(1.65,Math.max(1.12,(deck-top)/127))};
  }
  function background(c,g,v){return window.StationInteriors.paint(c,g,v.room,v.s.seed)||[]}
  function ambient(c,anchors,ms){
    const {r,l,p}=pen(c),t=ms*.001;
    for(const {type,x,y,r:radius=10} of anchors){
      if(type==='bubbles'){
        for(let i=0;i<6;i++){
          const f=(t*(.12+i*.006)+i*.371)%1, bx=x+Math.sin(f*7+i)*2+(i%3-1)*2, by=y-f*radius;
          if(f>.94)continue;
          r(bx,by,2,1,'#76b2ad');if(i%2===0){r(bx-1,by+1,1,2,'#4c9294');r(bx+1,by+2,1,1,'#88bdaf')}
        }
      }else if(type==='drip'){
        const f=(t*.79)%1;
        if(f<.40){r(x,y,2,1,'#95b6a4');if(f>.26)r(x,y+1,1,1,'#719b93')}
        else if(f<.88){const fall=(f-.4)/.48,dy=fall*fall*radius;
          r(x,y+dy,2,2,'#81aaa0');r(x,y+dy,1,1,'#c2ccae')}
        else {r(x-2,y+radius,2,1,'#698b83');r(x+2,y+radius-1,1,1,'#a1b3a1')}
      }else if(type==='gauge'){
        // Replace only the inner ivory face. The painted scale divisions,
        // bezel, fasteners and patina around it remain in the cached plate.
        const n=Math.max(2,Math.round(radius)),a=-.79+.25*Math.sin(t*2.2)+.08*Math.sin(t*3.7);
        for(let dy=-n;dy<=n;dy++){const row=Math.floor(Math.sqrt(n*n-dy*dy));
          r(x-row,y+dy,2*row+1,1,dy>n*.6?'#ac8e62':'#c4a775')}
        l(x-Math.cos(a)*n*.71,y-Math.sin(a)*n*.71,x+Math.cos(a)*n,y+Math.sin(a)*n,'#313433');
        r(x-1,y-1,3,3,'#403d31');r(x,y,1,1,'#977751');
      }else if(type==='echo'){
        for(const [dx,dy,offset] of [[.43,-.37,.04],[-.28,.53,.56],[.56,.19,.78]]){
          const phase=(t*.45+offset)%1;
          if(phase>.72)continue;
          const bx=x+dx*radius,by=y+dy*radius,col=phase<.16?'#b9ef99':phase<.42?'#70aa71':'#497e61';
          r(bx,by,2,1,col);
          if(phase>.16&&phase<.42){r(bx-1,by+1,1,1,col);r(bx+2,by-1,1,1,col)}
        }
      }else if(type==='fan'){
        for(let i=0;i<4;i++){const a=t*.88+i*Math.PI/2, ex=x+Math.cos(a)*radius,ey=y+Math.sin(a)*radius;
          p([[x,y],[ex,ey],[ex-Math.sin(a)*2,ey+Math.cos(a)*2],[x+Math.cos(a+.72)*radius*.46,y+Math.sin(a+.72)*radius*.46]],'#6d8c88')}
        r(x-1,y-1,3,3,'#c49b6a');
      }else if(type==='sonar'){
        const a=t*.72;for(let i=3;i>=0;i--){const q=a-i*.13;l(x,y,x+Math.cos(q)*radius,y+Math.sin(q)*radius,['#98c9ac','#619c8a','#3e776e','#305e5a'][i])}
        r(x,y,1,1,'#c0dab5');
      }
    }
  }
  function doorArt(c,g,d,room){
    const {w,deck,h,top}=g,P=pen(c),side=d.dir==='w'||d.dir==='e',open=!d.closed;
    const signal=open?'#a7dbc1':'#d48165';
    if(side){
      const flip=d.dir==='e';c.save();if(flip){c.translate(w,0);c.scale(-1,1)}
      const y=deck-(g.tight?40:54);
      P.p([[0,y-5],[20,y-5],[27,y+3],[27,deck],[0,deck]],INK);
      P.p([[0,y-2],[18,y-2],[24,y+4],[24,deck-1],[0,deck-1]],STEEL);
      P.p([[0,y+3],[15,y+3],[19,y+8],[19,deck-1],[0,deck-1]],'#152d35');
      for(let j=0;j<4;j++){P.l(0,y+11+j*8,10,y+13+j*8,'#395157');P.r(3,y+13+j*8,1,1,'#6b817c')}
      P.r(2,y+6,3,43,'#304a51');P.r(18,y+10,2,35,'#57736e');
      P.r(21,y+13,2,5,BRASS);P.r(21,y+34,2,5,BRASS);
      if(!open){P.r(1,y+6,14,42,'#4e5055');for(let i=0;i<4;i++)P.l(0,y+8+i*9,14,y+12+i*9,'#283b45',2)}
      // Exposed layers across the cut: gasket, brass dogs, outer flange.
      P.l(1,y-3,17,y-3,'#8f9b86');P.l(18,y-2,24,y+4,'#798c80');
      P.l(16,y+2,22,y+8,'#374e50',2);P.r(23,y+6,2,deck-y-7,'#354b4d');
      for(const off of [9,deck-y-9]){P.r(20,y+off,3,3,'#28363b');P.r(20,y+off,2,1,'#beab83')}
      P.r(0,y+8,3,deck-y-9,'#182a32');P.r(4,y+9,1,deck-y-12,'#6a776d');
      P.panel(1,y+16,6,12,'#23383e',1);P.r(2,y+17,3,8,'#8a7258');P.r(2,y+17,3,1,'#b9a07c');
      P.panel(15,y+22,6,9,'#26373c',2);P.r(16,y+23,4,2,'#a98c63');P.r(16,y+26,2,3,'#715f4e');
      for(const [px,py] of [[5,-3],[8,1],[20,5],[22,18],[19,32],[22,40]]){
        P.r(px,y+py,2,1,'#82755e');P.r(px+1,y+py+1,1,1,'#43524e')}
      P.r(2,y,12,3,INK);P.r(3,y,9,1,signal);P.r(3,y+1,9,1,open?'#658b78':'#a56950');
      P.r(0,deck,25,3,'#84745c');P.r(1,deck,15,1,'#b8a07a');P.r(4,deck+1,2,1,INK);P.r(18,deck+1,3,1,INK);c.restore();
      return {x:flip?w-17:17,y:y+27,w:32,h:54};
    }
    if(d.dir==='n'){
      const leftBay=['control','berth','locker','cable'].includes(room.id);
      const x=Math.round(w*(leftBay?.16:room.camera?.68:.81)),
        y=Math.max(g.portrait?Math.min(54,Math.round(deck*.13)):Math.ceil(12/g.scale),
          Math.ceil((g.ceiling(x*g.scale,g.signW/2,21)+g.signH/2)/g.scale)-11);
      const end=Math.min(deck-30,y+Math.min(90,Math.round((deck-top)*.37)));P.r(x-11,y+20,2,end-y-20,'#2c454d');P.r(x+9,y+20,2,end-y-20,'#50676a');
      for(let ry=y+31;ry<end;ry+=8){P.r(x-10,ry,20,2,'#536c6b');P.r(x-10,ry+1,20,1,'#2b454c')}
      P.r(x-13,end-2,27,3,STEEL);P.panel(x-15,y-2,31,29,INK,5);P.panel(x-13,y,27,26,STEEL,4);P.panel(x-10,y+3,21,22,'#112c35',3);
      P.r(x-8,y+6,16,15,open?'#223e46':'#775b4b');P.r(x-4,y+6,2,16,'#899286');P.r(x+4,y+6,2,16,'#899286');
      for(let j=0;j<4;j++)P.r(x-4,y+7+j*4,10,1,'#9baca1');
      P.r(x-5,y-1,11,2,signal);return {x,y:y+11,w:32,h:32};
    }
    const x=Math.round(w*.54),y=Math.min(Math.round(deck+(g.end-deck)*.52),g.h-Math.ceil(30/g.scale));
    P.p([[x-23,y+6],[x-16,y-7],[x+16,y-7],[x+23,y+6]],INK);
    P.p([[x-20,y+4],[x-15,y-5],[x+15,y-5],[x+19,y+4]],STEEL);
    P.p([[x-17,y+2],[x-13,y-3],[x+13,y-3],[x+17,y+2]],open?'#0c222b':'#755649');
    P.r(x-9,y-2,18,1,'#5a7473');P.r(x-5,y,10,1,'#42585d');
    for(const a of [-13,7])P.r(x+a,y+4,6,2,signal);
    return {x,y:y+1,w:41,h:19};
  }
  function floorItems(c,x,base,items){
    const P=pen(c);P.r(x-17,base,36,2,'#162b30');P.panel(x-15,base-12,30,13,INK,2);
    P.r(x-14,base-10,28,9,'#846448');P.r(x-13,base-10,26,2,'#c19b67');P.r(x-15,base-5,30,2,'#493f36');
    P.r(x-2,base-5,5,3,'#d3ba81');
    if(items.some(i=>['box','intel','core','crate'].includes(i.id))){P.r(x-9,base-15,18,3,INK);P.r(x-7,base-15,14,1,'#baa570')}
    else if(items.some(i=>i.id==='cell')){P.r(x-6,base-18,5,6,'#78a49a');P.r(x-5,base-19,3,1,'#bfd3af')}
  }
  function rack(g){
    const h=g.tight?15:g.portrait?24:19;
    // The cover lies in a separate foreground plane. Walking in the room does
    // not obscure a standing diver. A hidden diver physically kneels behind it.
    const base=Math.round(g.deck+Math.max(10,(g.end-g.deck)*.36));
    return {x:Math.round(g.w*.30),width:Math.round(g.w*.29),base,height:h,top:base-h};
  }
  function anchors(g,v){
    const {w,deck,top}=g,drone=v.foes.find(f=>f.id==='drone'),guards=v.foes.filter(f=>f.id!=='drone');
    const cast=[];
    v.agents.forEach((p,i)=>cast.push({p,kind:'actor',x:Math.round(w*(v.agents.length===1?.299:i?.375:.228)),base:deck-1}));
    guards.forEach((p,i)=>cast.push({p,kind:'unit',x:Math.round(w*(guards.length===1?.665:i?.773:.635)),base:deck-1}));
    if(drone)cast.push({p:drone,kind:'unit',x:Math.round(w*.613),base:Math.round(top+(deck-top)*.40)});
    return cast;
  }
  function diver(c,x,head,k,map){
    // Helmet stays rigid while the hips descend and the knees hinge forwards.
    const P=pen(c),{r,l,p}=P,X=Math.round(x),Y=Math.round(head),lean=Math.round(k*3);
    x=X+lean;head=Y;
    const hip=Y+Math.round(28-5*k),knee=hip+Math.round(6-8*k),sole=hip+Math.round(14-7*k);
    const leg=(side,offset)=>{const lx=X+side,bend=lx+Math.round(7*k);
      l(lx,hip,bend,knee,INK,5);l(bend,knee,bend-1,sole,INK,5);
      l(lx+1,hip,bend+1,knee,map.i,3);l(bend+1,knee,bend,sole-1,map.d,3);
      r(bend-2+offset,sole-1,9,3,INK);r(bend-1+offset,sole-1,7,1,map.d)};
    leg(-6,-1);leg(3,0);
    p([[x-9,Y+14],[x+5,Y+13],[x+9,Y+20],[X+7,hip+2],[X-7,hip+2],[x-10,Y+21]],INK);
    p([[x-7,Y+15],[x+4,Y+15],[x+6,Y+20],[X+5,hip],[X-5,hip],[x-8,Y+21]],map.h);
    r(X-5,hip-3,12,2,map.d);r(X+1,hip-3,3,2,map.c);
    P.panel(x-14,Y+11,7,17,INK,2);r(x-13,Y+13,4,12,map.d);r(x-13,Y+14,1,8,map.g);
    P.panel(x+5,Y+15,6,12,INK,2);r(x+6,Y+16,4,6,map.j);r(x+6,Y+24,4,3,map.d);
    P.panel(x-9,Y,20,16,INK,5);P.panel(x-7,Y+1,17,13,map.b,4);
    r(x-4,Y+1,11,2,map.c);r(x-6,Y+3,4,2,map.o);P.panel(x-4,Y+5,15,9,map.d,2);
    P.panel(x-3,Y+6,12,6,map.f,2);r(x-2,Y+6,7,2,map.e);r(x+6,Y+7,2,3,map.g);
    p([[x-3,Y+8],[x,Y+6],[x+3,Y+6],[x-1,Y+11],[x-3,Y+11]],map.e);
    r(x+4,Y+10,4,1,map.g);r(x-5,Y+2,2,1,map.o);r(x+5,Y+2,2,1,map.h);
    r(x-8,Y+9,3,4,map.d);r(x-6,Y+14,15,2,INK);r(x-3,Y+15,8,1,map.b);
    // Qiao wears a bolted brass collar and side lamp. Lin's rebreather has
    // a low brow guard and a hose that returns to the air cylinder.
    if(map===lin){
      r(x-8,Y+4,15,2,INK);r(x-8,Y+4,12,1,map.j);r(x-8,Y+6,3,4,map.c);
      l(x+8,Y+12,x+10,Y+15,INK,2);l(x+10,Y+16,x+8,Y+22,INK,2);
      r(x+8,Y+15,2,3,map.g);r(x-5,Y+17,7,2,map.c);
    }else{
      P.panel(x-12,Y+4,6,7,INK,1);r(x-11,Y+5,4,4,map.c);r(x-10,Y+5,2,2,'#fff0bf');
      r(x-6,Y+13,3,2,map.c);r(x+5,Y+13,3,2,map.c);
      l(x-6,Y+18,x+4,Y+24,map.d,2);r(x-1,Y+21,3,2,map.c);
    }
  }
  // Paint every pose once on its native pixel grid. The alpha of this exact
  // sprite also defines the mouse target and the one-pixel hover rim.
  const diverTiles=new Map();
  function diverTile(id,k){
    const pose=Math.round(k*20),key=(id==='lin'?'l':'q')+pose;if(diverTiles.has(key))return diverTiles.get(key);
    const tile=document.createElement('canvas');tile.width=36;tile.height=46;
    const c=tile.getContext('2d');diver(c,18,0,pose/20,id==='lin'?lin:gear);
    const alpha=c.getImageData(0,0,tile.width,tile.height).data,masks=new Map();
    const has=(x,y)=>x>=0&&x<36&&y>=0&&y<46&&alpha[4*(y*36+x)+3]>=100;
    const mask=height=>{
      if(masks.has(height))return masks.get(height);
      let left=36,right=0,top=46,bottom=0,d='';
      for(let y=0;y<height;y++)for(let x=0;x<36;){
        if(!has(x,y)){x++;continue}const start=x;while(x<36&&has(x,y))x++;
        left=Math.min(start,left);right=Math.max(right,x);top=Math.min(top,y);bottom=y+1;
        d+='M'+start+' '+y+'h'+(x-start)+'v1H'+start+'z';
      }
      const result={left,right,top,bottom,d};masks.set(height,result);return result;
    };
    const rim=document.createElement('canvas');rim.width=38;rim.height=48;const r=rim.getContext('2d');r.fillStyle='#ffdfa0';
    for(let y=-1;y<47;y++)for(let x=-1;x<37;x++)if(!has(x,y)&&(has(x-1,y)||has(x+1,y)||has(x,y-1)||has(x,y+1)))r.fillRect(x+1,y+1,1,1);
    const data={tile,rim,mask,key};diverTiles.set(key,data);return data;
  }
  let nextClip=0;
  function attach(host,bg,fg,callbacks={}){
    const layer=document.createElement('div');layer.className='scene-interactions';
    layer.setAttribute('role','group');layer.setAttribute('aria-label','舱内可交互物件');
    (fg.parentElement||host).append(layer);host.setAttribute('role','group');
    const oldTags=host.querySelector('#foe-names');if(oldTags)oldTags.hidden=true;
    const ctx=fg.getContext('2d'),back=bg.getContext('2d');
    const nodes=new Map(),transitions=new Map();let effects=[],view=null,geo=null,requested=false,motion=false,last='',ticker=0,when=0;
    const invoke=(fn,...args)=>callbacks[fn]?.(...args);
    const ns='http://www.w3.org/2000/svg',leaders=document.createElementNS(ns,'svg');
    leaders.classList.add('scene-leaders');leaders.setAttribute('aria-hidden','true');
    leaders.setAttribute('focusable','false');layer.prepend(leaders);
    const defs=document.createElementNS(ns,'defs');leaders.append(defs);
    for(const cl of ['leader-shadow','leader-line']){
      const path=document.createElementNS(ns,'path');path.setAttribute('class',cl);leaders.append(path);
    }
    const actors=new Map();
    let paintings=[],lit=null,bodyLit=null;
    function makeBody(id){
      const b=document.createElement('button'),name=document.createElement('span'),clip=document.createElementNS(ns,'clipPath'),path=document.createElementNS(ns,'path');
      b.type='button';b.className='scene-body';b.dataset.actor=id;
      name.className='crew-nametag';name.dataset.actorName=id;name.setAttribute('aria-hidden','true');
      clip.id='crew-pixels-'+ ++nextClip;clip.setAttribute('clipPathUnits','objectBoundingBox');clip.append(path);defs.append(clip);
      b.style.clipPath='url(#'+clip.id+')';layer.append(b,name);
      const lightBody=state=>{if(bodyLit===(state?id:null))return;bodyLit=state?id:null;paintFrame(performance.now())};
      b.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')lightBody(true)});
      b.addEventListener('pointerleave',()=>lightBody(false));
      b.addEventListener('focus',()=>{if(b.matches(':focus-visible'))lightBody(true)});
      b.addEventListener('blur',()=>{if(bodyLit===id)lightBody(false)});
      b.addEventListener('click',()=>invoke('onActor',id));
      const actor={b,name,clip,path,stamp:'',pose:''};actors.set(id,actor);return actor;
    }
    function positionBody(person,appearance,crop,x,head,z){
      const actor=actors.get(person.id)||makeBody(person.id),{b,name,path}=actor,mask=appearance.mask(crop);
      const {w,h,cw,ch}=geo,sx=cw/w,sy=ch/h;
      const width=mask.right-mask.left,height=mask.bottom-mask.top;
      if(width<=0||height<=0){b.hidden=name.hidden=true;return}
      b.hidden=name.hidden=false;
      const left=(x+(mask.left-18)*z)*sx,top=(head+mask.top*z)*sy,bw=width*z*sx,bh=height*z*sy;
      const stamp=[left,top,bw,bh,person.name,person.stance].join('|');
      if(stamp!==actor.stamp){
        actor.stamp=stamp;Object.assign(b.style,{left:left+'px',top:top+'px',width:bw+'px',height:bh+'px'});
        b.dataset.artX=left+bw/2;b.dataset.artY=top+bh/2;
        name.style.left=(left+bw/2)+'px';name.style.top=top+'px';name.textContent=person.name;
        b.setAttribute('aria-label',person.name+' · 随身装备');
      }
      const pose=appearance.key+'/'+crop;
      if(actor.pose!==pose){actor.pose=pose;path.setAttribute('d',mask.d);
        path.setAttribute('transform','scale('+1/width+' '+1/height+') translate('+(-mask.left)+' '+(-mask.top)+')')}
    }
    function targetAt(event){
      if(event.target.closest?.('button')||!paintings.length)return null;
      const r=host.getBoundingClientRect(),x=event.clientX-r.left,y=event.clientY-r.top;
      return paintings.filter(a=>x>=a.left&&x<=a.right&&y>=a.top&&y<=a.bottom)
        .sort((a,b)=>a.w*a.h-b.w*b.h)[0]?.button||null;
    }
    function light(button){
      if(lit===button)return;
      lit?.classList.remove('art-hover');lit=button;lit?.classList.add('art-hover');
      host.classList.toggle('scene-art-target',!!lit);
    }
    const hoverArt=e=>light(e.pointerType==='touch'?null:targetAt(e));
    const leaveArt=()=>light(null);
    const pickArt=e=>{const b=targetAt(e);if(b){b.focus({preventScroll:true});b.click()}};
    host.addEventListener('pointermove',hoverArt);host.addEventListener('pointerleave',leaveArt);host.addEventListener('click',pickArt);
    // Position each physical nameplate beside its own artwork. The solver uses
    // the actual font, viewport and HUD rectangles, so a narrow cabin can move
    // a tag to the other side without ever changing its text or hit area.
    function arrange(rows){
      const {cw,ch,w,h}=geo,sx=cw/w,sy=ch/h,hostRect=host.getBoundingClientRect();
      const bounds=(x,y,width,height)=>({x,y,w:width,h:height,left:x-width/2,right:x+width/2,top:y-height/2,bottom:y+height/2});
      const abs=e=>{const r=e.getBoundingClientRect();return bounds(r.x-hostRect.x+r.width/2,r.y-hostRect.y+r.height/2,r.width,r.height)};
      const hud=Array.from(host.closest('#field-glass')?.querySelectorAll('.scene-location,.field-readouts,#threat-panel,.navigation-hud,.control-hud')||[])
        .flatMap(e=>e.matches('.navigation-hud')&&e.children.length?[...e.children]:[e])
        .map(abs).filter(r=>r.w&&r.h);
      const taken=[...hud,...rows.filter(r=>r.dir).map(r=>abs(nodes.get('door:'+r.id))),
        ...[...actors.values()].flatMap(({b,name})=>[abs(b),abs(name)])];
      const tags=rows.filter(r=>!r.dir).map(row=>{
        const b=nodes.get(row.kind+':'+row.id),a=row.art||row,box=bounds(a.x*sx,a.y*sy,a.w*sx,a.h*sy);
        b.dataset.artX=box.x;b.dataset.artY=box.y;
        return {row,box,b,bw:b.offsetWidth,bh:b.offsetHeight};
      });
      const overlap=(a,b,pad=0)=>Math.max(0,Math.min(a.right,b.right+pad)-Math.max(a.left,b.left-pad))*
        Math.max(0,Math.min(a.bottom,b.bottom+pad)-Math.max(a.top,b.top-pad));
      const paths=[];paintings=tags.map(t=>({...t.box,button:t.b}));
      // Cover/loot have only a small strip of deck between them and the HUD.
      // Give those tags first choice; people can label above or to either side.
      const rank={cover:0,floor:1,fixture:2,actor:3,unit:4,camera:5};
      tags.sort((a,b)=>rank[a.row.kind]-rank[b.row.kind]);
      for(const {row,box,b,bw,bh} of tags){
        let best,score=Infinity;
        const choose=(x,y,order)=>{
          x=clamp(bw/2+5,x,cw-bw/2-5);y=clamp(bh/2+5,y,ch-bh/2-5);
          const p=bounds(Math.round(x),Math.round(y),bw,bh);
          const blocked=taken.reduce((s,r)=>s+overlap(p,r,5),0);
          const ink=tags.reduce((s,t)=>s+overlap(p,t.box,1),0);
          const cost=blocked*200+ink*.52+Math.hypot(p.x-box.x,p.y-box.y)+order*.4;
          if(cost<score){score=cost;best=p}
        };
        const gap=5,dy=box.h/2+bh/2+gap,dx=box.w/2+bw/2+gap;
        const firstUp=row.kind==='actor'||row.kind==='unit',vertical=firstUp?-1:1;
        for(let band=0;band<=3;band++){
          const vo=dy+band*(bh+6),ho=dx+band*(bw*.55+5);
          for(const [idx,d] of [vertical,-vertical].entries())
            for(const shift of [0,-.54,.54,-1,1,-1.5,1.5])choose(box.x+shift*(bw+6),box.y+d*vo,idx*12+Math.abs(shift)*4+band);
          for(const sign of [-1,1])for(const shift of [0,-.56,.56])
            choose(box.x+sign*ho,box.y+shift*(bh+6),11+Math.abs(shift)*4+band);
        }
        taken.push(best);b.style.left=best.x+'px';b.style.top=best.y+'px';
        const distX=best.x-box.x,distY=best.y-box.y;
        const k=Math.min(Math.abs((box.w/2)/(distX||.001)),Math.abs((box.h/2)/(distY||.001)),1);
        const m=Math.min(Math.abs((bw/2)/(distX||.001)),Math.abs((bh/2)/(distY||.001)),1);
        if((1-k-m)*Math.hypot(distX,distY)>3.5){
          const x=Math.round(box.x+k*distX),y=Math.round(box.y+k*distY),X=Math.round(best.x-m*distX),Y=Math.round(best.y-m*distY);
          paths.push('M'+x+' '+y+'L'+X+' '+Y);
        }
      }
      leaders.setAttribute('viewBox','0 0 '+cw+' '+ch);
      for(const p of leaders.querySelectorAll(':scope > path'))p.setAttribute('d',paths.join(' '));
    }
    function hotspots(rows){
      const used=new Set();
      for(const row of rows){
        const key=row.kind+':'+row.id;used.add(key);
        let b=nodes.get(key);
        if(!b){
          b=document.createElement('button');b.type='button';b.className='scene-hit scene-'+row.kind+(row.dir?'':' scene-plate');
          const flag=document.createElement('span');flag.className='scene-callout';flag.setAttribute('aria-hidden','true');
          const marker=document.createElement('span');marker.className='scene-marker';
          const label=document.createElement('span');label.className='scene-name';
          if(row.kind==='door'){
            const ns='http://www.w3.org/2000/svg',arrow=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
            arrow.setAttribute('class','door-vector');arrow.setAttribute('viewBox','0 0 18 18');
            arrow.setAttribute('aria-hidden','true');arrow.setAttribute('focusable','false');
            path.setAttribute('d','M2 9h13M9 3l6 6-6 6');arrow.append(path);
            const bearing=document.createElement('span');bearing.className='door-bearing';
            marker.append(arrow,bearing);
          }
          flag.append(marker,label);b.append(flag);b.addEventListener('click',()=>b._choose?.());
          layer.append(b);nodes.set(key,b);
        }
        b._choose=row.choose;b.classList.toggle('sealed',!!row.closed);
        b.classList.toggle('selected',!!row.selected);b.classList.toggle('down',!!row.down);
        b.dataset[row.kind]=row.id;
        if(row.dir){b.dataset.dir=row.dir;b.dataset.destination=row.id}
        if(row.dir){
          const minX=Math.max(22/geo.cw*geo.w,row.w/2)+5/geo.scale;
          const safeX=clamp(minX,row.x,geo.w-minX);
          b.style.left=safeX/geo.w*100+'%';b.style.top=row.y/geo.h*100+'%';
          b.style.setProperty('--hit-x',row.w/geo.w*100+'%');b.style.setProperty('--hit-y',row.h/geo.h*100+'%');
        }
        b.setAttribute('aria-label',row.label);
        const flag=b.firstChild,marker=flag.firstChild;
        if(row.dir){
          marker.lastChild.textContent=dirNames[row.dir];
          flag.lastChild.textContent=row.closed?'封闭':'';
        }else{
          marker.textContent=row.marker||'';
          flag.lastChild.textContent=row.title||row.label;
        }
      }
      for(const [key,b] of nodes)if(!used.has(key)){b.remove();nodes.delete(key)}
      light(null);arrange(rows);
    }
    function paintFrame(time,withControls=false){
      if(!geo||!view)return;
      const g=geo,v=view,c=ctx,{room,s,a}=v,{w,h,deck,top}=g,P=pen(c),rows=[],cover=rack(g);
      c.clearRect(0,0,w,h);c.imageSmoothingEnabled=false;ambient(c,effects,motion?time:0);
      for(const d of v.doors){
        const rect=doorArt(c,g,d,room);
        rows.push({...rect,...d,w:g.signW/g.cw*g.w,h:g.signH/g.ch*g.h,
          label:dirNames[d.dir]+'门 · '+d.name+(d.closed?'（已封闭）':''),choose:()=>invoke('onDoor',d.id)});
      }
      const f=facility(room,s);
      if(f){
        const x=Math.round(w*.79),z=g.actorZoom,y=Math.round(f==='救生钟'?top+(deck-top)*.54:deck-Math.max(40*z,(deck-top)*.29));
        if(f==='救生钟'){
          P.r(x-2,0,3,Math.max(0,y-28*z),'#162c33');P.r(x,0,1,Math.max(0,y-28*z),'#78918b');
          P.panel(x-7,top+1,15,8,INK,2);P.r(x-4,top+3,8,2,BRASS);
        }else{
          P.panel(x-19*z,y-21*z,38*z,45*z,'#243b41',4);
          P.l(x-15*z,y+22*z,x-15*z,deck-2,'#364e51',3);
          P.l(x+14*z,y+22*z,x+14*z,deck-2,'#364e51',3);
        }
        c.save();c.translate(x,y);c.scale(g.actorZoom,g.actorZoom);window.StationInteriors.fixture(c,0,0,f);c.restore();
        rows.push({id:room.id,kind:'fixture',x,y,w:40*z,h:46*z,label:f,title:f,choose:()=>invoke('onInspect',room.id)});
      }
      if(room.camera){
        const x=Math.round(w*.88),y=Math.max(12,Math.ceil((g.ceiling(x*g.scale,22)+22)/g.scale)-2);
        P.r(x+1,y-5,8,3,STEEL);P.l(x+5,y-3,x,y+1,STEEL,2);
        P.panel(x-9,y,12,7,INK,2);P.r(x-8,y+2,4,2,'#efaa80');
        rows.push({id:room.id,kind:'camera',x,y:y+2,w:18,h:12,label:'监控镜头',title:'镜头',
          choose:()=>s.actions?.some(b=>b.command==='disable_camera')?invoke('onAction','disable_camera'):invoke('onInspect',room.id)});
      }
      if(withControls)for(const [id,obj] of actors)if(!v.agents.some(p=>p.id===id)){
        obj.b.remove();obj.name.remove();obj.clip.remove();actors.delete(id);if(bodyLit===id)bodyLit=null;
      }
      for(const o of anchors(g,v)){
        const {x,base,kind,p}=o;let y=base-20;
        if(kind==='actor'){
          const target=p.stance==='covered'?1:0,transition=transitions.get(p.id);
          const u=transition&&motion?Math.min(1,Math.max(0,(time-transition.start)/280)):1;
          const k=transition?(transition.from+(transition.to-transition.from)*u*u*(3-2*u)):target;
          const z=g.actorZoom,standing=base-44*z,hidden=cover.top-10*z,head=Math.round(standing+(hidden-standing)*k);
          P.r(x-12,base-1,26,3,'#243b40');
          c.save();
          // Once seated, every body pixel below the lip is occluded even if
          // a short viewport compresses the distance between the two planes.
          if(k>.96){c.beginPath();c.rect(0,0,w,cover.top+1);c.clip()}
          const appearance=diverTile(p.id,k);
          c.translate(x,head);c.scale(z,z);
          if(bodyLit===p.id)c.drawImage(appearance.rim,-19,-1);
          c.drawImage(appearance.tile,-18,0);c.restore();
          const masked=room.hasCover;
          const crop=masked?clamp(1,Math.floor((cover.top+1-head)/z),46):46;
          positionBody(p,appearance,crop,x,head,z);
          continue;
        }else {
          const scout=p.id==='drone',disabled=p.disabled>0,z=g.actorZoom;
          const dy=motion&&!disabled?Math.round(Math.sin(time/(scout?670:880)+(p.id==='reserve'?2.45:0))*1.45*z):0;
          // The cast shadow remains on the deck while the enclosed body floats.
          if(!scout){c.save();c.globalAlpha=.4;P.r(x-12*z,base+1,24*z,2,'#0c1e22');P.r(x-8*z,base,16*z,3,'#0c1e22');c.restore()}
          c.save();c.translate(x,base+dy);c.scale(z,z);unit(c,p.id,disabled);c.restore();
          // Keep the hit target steady through the two-pixel idle cycle.
          y=base-(scout?25:26)*z;
        }
        const z=g.actorZoom,art={x,y,w:(p.id==='drone'?51:40)*z,h:(p.id==='drone'?22:34)*z};
        rows.push({id:p.id,kind,x,y,w:30,h:32,art,
          label:p.name+(p.disabled>0?' · 停机 '+p.disabled+' 轮':''),
          title:p.name==='侦察无人机'?'侦察机':p.name,down:p.disabled>0,choose:()=>invoke('onUnit',p.id)});
      }
      if(room.hasCover){
        window.StationInteriors.cover(c,room.id,cover.x,cover.base,cover.width,cover.height);
        rows.push({id:room.id,kind:'cover',x:cover.x,y:cover.base-cover.height/2,w:cover.width,h:cover.height,label:'掩体',title:'掩体',choose:()=>invoke('onCover',room.id)});
      }
      if(v.floor.length){
        const x=Math.round(w*.753),base=Math.round(deck+(g.end-deck)*.52);floorItems(c,x,base,v.floor);
        rows.push({id:room.id,kind:'floor',x,y:base-7,w:34,h:16,label:'查看物资 · '+v.floor.map(i=>i.name).join('、'),title:'物资',choose:()=>invoke('onItem',room.id)});
      }
      if(withControls)hotspots(rows);
    }
    function run(now){
      ticker=0;if(!motion||host.hidden||document.hidden)return;
      const shifting=[...transitions.values()].some(t=>now-t.start<320);
      if(now-when>=(shifting?16:125)){paintFrame(now);when=now}
      if(shifting||effects.length||view?.foes.some(e=>!e.disabled))ticker=requestAnimationFrame(run);
    }
    function refresh(reset=false){
      if(!view||host.hidden||!host.clientWidth||!host.clientHeight)return;
      const g=geometry(host,view);geo=g;
      const sig=[view.s.seed,view.room.id,view.room.kind,+!!view.room.camera,g.w,g.h,g.top,g.deck,g.end].join('|');
      if(sig!==last||reset){last=sig;
        for(const canvas of [bg,fg]){if(canvas.width!==g.w)canvas.width=g.w;if(canvas.height!==g.h)canvas.height=g.h}
        back.imageSmoothingEnabled=false;effects=background(back,g,view);
      }
      paintFrame(performance.now(),true);
      if(motion&&!ticker&&!document.hidden)ticker=requestAnimationFrame(run);
    }
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    const onPreference=()=>{
      motion=requested&&!reduced.matches;
      if(!motion){if(ticker)cancelAnimationFrame(ticker);ticker=0;transitions.clear()}
      refresh();
    };
    reduced.addEventListener('change',onPreference);
    const onReady=e=>{if(view?.room.id===e.detail)refresh(true)};
    window.addEventListener('station-plate-ready',onReady);
    const ro=new ResizeObserver(()=>refresh());ro.observe(host);
    for(const e of host.closest('#field-glass')?.querySelectorAll('.scene-location,.field-readouts,#threat-panel,.navigation-hud,.control-hud,#end-turn')||[])ro.observe(e);
    return {draw(s,animate){
      const previous=view,next=viewRoom(s),now=performance.now();
      requested=!!animate;motion=requested&&!reduced.matches;
      if(next?.room.id!==previous?.room.id||!motion)transitions.clear();
      else for(const p of next?.agents||[]){
        const old=previous?.agents.find(v=>v.id===p.id);
        if(old&&old.stance!==p.stance)transitions.set(p.id,{from:+(old.stance==='covered'),to:+(p.stance==='covered'),start:now});
      }
      view=next;
      if(!motion&&ticker){cancelAnimationFrame(ticker);ticker=0}
      if(!view){light(null);bodyLit=null;paintings=[];layer.replaceChildren(leaders);defs.replaceChildren();actors.clear();
        for(const p of leaders.querySelectorAll(':scope > path'))p.setAttribute('d','');nodes.clear();ctx.clearRect(0,0,fg.width,fg.height);return}
      host.setAttribute('aria-label',view.room.name+' · 舱内实景');refresh();
    },pause(){requested=false;motion=false;if(ticker)cancelAnimationFrame(ticker);ticker=0},
    destroy(){reduced.removeEventListener('change',onPreference);window.removeEventListener('station-plate-ready',onReady);
      host.removeEventListener('pointermove',hoverArt);host.removeEventListener('pointerleave',leaveArt);host.removeEventListener('click',pickArt);
      light(null);paintings=[];motion=false;if(ticker)cancelAnimationFrame(ticker);ro.disconnect();layer.remove();nodes.clear()}};
  }
  // The briefing identifies enemies by the same silhouettes seen in the room.
  function portrait(id){
    const sprite=document.createElement('canvas');sprite.width=56;sprite.height=46;
    sprite.setAttribute('aria-hidden','true');
    const c=sprite.getContext('2d');c.translate(28,42);unit(c,id,false);return sprite;
  }
  window.HeistRoom={attach,portrait};
})();
