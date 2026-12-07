/* The deck repeater reads the same public survey as the large chart.
   It draws the plan as one instrument; none of its marks are controls. */
(() => {
  'use strict';
  const NS='http://www.w3.org/2000/svg', painted=new WeakMap();
  function mark(tag,props={}){
    const e=document.createElementNS(NS,tag);
    for(const [k,v] of Object.entries(props)) e.setAttribute(k,String(v));
    return e;
  }
  const path=(d,cls)=>mark('path',{d,class:cls});
  const pos=(x,y)=>'translate('+x+' '+y+')';
  const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
  const exists=(v)=>Number.isFinite(v.x)&&Number.isFinite(v.y);
  function roomShape(w,h){
    const a=-w/2,b=-h/2,c=w/2,e=h/2,cut=Math.min(3,h*.22);
    return 'M'+(a+cut)+' '+b+'H'+c+'V'+(e-cut)+'L'+(c-cut)+' '+e+'H'+a+'V'+(b+cut)+'Z';
  }
  function frame(){
    // The folded upper-right corner carries the only control glyph.
    const surface=mark('g',{'aria-hidden':'true'});
    surface.append(path('M1 9L9 1H179L199 21V112L190 121H1Z','plan-glass'),
      path('M179 1V16Q179 21 184 21H199','plan-fold'),
      path('M175 7h-8m8 0v8m-.5-7.5-10 10','plan-expand'));
    return surface;
  }
  function draw(svg,state){
    if(!svg||!state)return;
    const rooms=(state.rooms||[]).filter(exists), edges=state.links||[];
    const crew=(state.agents||[]).filter(a=>a.status==='active');
    const reported=(state.enemies||[]).filter(e=>['guard','reserve'].includes(e.id)&&e.disabled===0);
    const guarded=new Set(rooms.filter(r=>r.known&&r.liveVision!==false&&reported.some(e=>e.room===r.id)).map(r=>r.id));
    const contacts=(state.radarContacts||[]).filter(exists);
    const key=JSON.stringify([state.active,contacts,Array.from(guarded),rooms.map(r=>[r.id,r.x,r.y,r.known,r.visited,r.kind]),
      edges.map(e=>[e.from,e.to,e.closed]),crew.map(a=>[a.id,a.room])]);
    if(painted.get(svg)===key&&svg.firstChild)return;
    painted.set(svg,key);const ink=document.createDocumentFragment();ink.append(frame());
    if(!rooms.length){svg.replaceChildren(ink);return}
    const points=rooms.concat(contacts),xs=points.map(r=>r.x),ys=points.map(r=>r.y),
      x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
    // An opening room with two doors should use the glass just as well as a
    // fully mapped station. This is an orthogonal diagram of doors: reserve
    // extra horizontal spacing for compartments in the wide glass. Keep north up.
    const sparse=rooms.length<7;
    const pitchX=Math.min(sparse?70:59,151/Math.max(x1-x0,1)),pitchY=Math.min(sparse?54:46,78/Math.max(y1-y0,1));
    const step=Math.min(pitchX,pitchY),w=clamp(pitchX*.49,11,sparse?27:22),h=clamp(pitchY*.44,8,sparse?19:16);
    const xy=new Map(rooms.map(r=>[r.id,{r,x:Math.round(98+(r.x-(x0+x1)/2)*pitchX),
      y:Math.round(68+(r.y-(y0+y1)/2)*pitchY)}]));
    for(const e of edges){
      const a=xy.get(e.from),b=xy.get(e.to);if(!a||!b)continue;
      const d='M'+a.x+' '+a.y+'L'+b.x+' '+b.y;
      ink.append(path(d,e.closed?'plan-route shut':a.r.known&&b.r.known?'plan-route':'plan-route unsurveyed'));
      if(e.closed){
        const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
        const seal=mark('g',{class:'plan-seal',transform:pos(x,y),'data-mini-seal':''});
        seal.append(mark('circle',{r:4.3}),path('M-1.6 -1.6L1.6 1.6M1.6 -1.6L-1.6 1.6','seal-cross'));ink.append(seal);
      }
    }
    for(const {r,x,y} of xy.values()){
      const hasGoal=r.known&&['terminal','exit'].includes(r.kind);
      const g=mark('g',{'data-mini-room':r.id,transform:pos(x,y),
        class:'plan-room '+(!r.known?'frontier':(r.visited??r.known)?'entered':'surveyed')+(hasGoal?' landmark':'')+(guarded.has(r.id)?' guarded':'')});
      if(!r.known){
        const q=clamp(step*.18,3.2,sparse?7.2:5.3);
        g.append(path('M0 '+(-q)+'L'+q+' 0 0 '+q+' '+(-q)+' 0Z','room-shell'));
      }else{
        g.append(path(roomShape(w,h),'room-shell'));
        if(hasGoal){
          const s=Math.min(1,step/29),emblem=path(r.kind==='exit'?'M-3 2L3 -3M-1 -3H3V1':'M-3 -2H3V1H-3ZM0 1V3M-2 3H2','plan-emblem');
          emblem.setAttribute('transform','scale('+s+')');g.append(emblem);
        }
      }
      ink.append(g);
    }
    // A diamond identifies the selected diver. A round suit light stays
    // visible beside it when both divers occupy one room.
    const selected=crew.find(a=>a.id===state.active);
    for(const a of [...crew].sort((a,b)=>Number(a.id===state.active)-Number(b.id===state.active))){
      const loc=xy.get(a.room);if(!loc)continue;
      const sel=a.id===state.active, shared=!sel&&selected?.room===a.room;
      const g=mark('g',{'data-mini-diver':a.id,class:'plan-diver '+(a.id==='lin'?'cyan':'ochre')+(sel?' active':''),
        transform:pos(loc.x+(shared?w/2:0),loc.y+(shared?h/2:0))});
      if(sel){
        const ext=clamp(step*.2,4.8,sparse?9.5:8);
        g.append(path('M0 '+(-ext)+'L'+ext+' 0 0 '+ext+' '+(-ext)+' 0Z','locator'));
        g.append(mark('circle',{r:Math.max(1.2,ext*.25),class:'locator-lamp'}));
      }else g.append(mark('circle',{r:sparse?4.4:shared?3.1:3.8,class:'suit-lamp'}));
      ink.append(g);
    }
    for(const k of contacts){
      const same=contacts.filter(q=>q.x===k.x&&q.y===k.y);
      const dx=(same.indexOf(k)-(same.length-1)/2)*6;
      const onRoom=rooms.some(r=>r.x===k.x&&r.y===k.y);
      const x=98+(k.x-(x0+x1)/2)*pitchX+dx,y=68+(k.y-(y0+y1)/2)*pitchY+(onRoom?h/2+1:0);
      ink.append(mark('circle',{'data-mini-radar':k.id,class:'radar-pulse',cx:x,cy:y,r:2.8}));
    }
    svg.replaceChildren(ink);
  }
  window.drawMiniChart=draw;
})();
