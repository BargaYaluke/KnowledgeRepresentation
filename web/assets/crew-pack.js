/* A slot is one unit of the Prolog bag capacity. A wide item owns all its
   cells; two copies of a one-cell item are independently selectable. */
(() => {
  'use strict';
  const tag=(name,cls,text)=>{const n=document.createElement(name);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n};
  const art={
    shock:[['#26333b','M2 7h19v5h-7v2h-4l-2 5H4l2-8H2z'],['#c69b63','M3 6h14v2h3v3H8v2H5l1-4H3z'],['#ece3bb','M5 5h9v2H5zM17 7h4v2h-4z'],['#6b8c8c','M9 8h6v3H9zM6 13h3l-2 4H5z'],['#b0e9d0','M10 8h2v2h-2zM14 8h1v2h-1z']],
    cell:[['#364d50','M7 4h10v15H7zM9 2h6v2H9z'],['#97aea2','M7 4h9v2H7zM7 16h9v3H7z'],['#588b82','M7 6h10v10H7z'],['#a9ebc0','M12 7h2l-2 3h3l-5 5 1-4H9z'],['#d6dbb6','M9 2h4v2H9zM8 6h1v8H8zM8 17h5v1H8z']],
    emp:[['#263840','M5 6h2V4h10v2h2v10h-2v2H7v-2H5z'],['#8097a1','M5 7h2V5h10v2h2v8h-2v2H7v-2H5z'],['#354c5b','M8 6h8v2h2v6h-2v2H8v-2H6V8h2z'],['#8ddcc4','M9 7h6v1H9zM8 9h8v1H8zM8 12h8v1H8zM10 14h4v1h-4z'],['#e1c692','M6 9h2v3H6zM16 9h2v3h-2z']],
    chip:[['#557873','M6 7h12v9H6zM8 5h8v1H8zM8 17h8v1H8zM4 9h1v5H4zM19 9h1v5h-1z'],['#b9c2a0','M7 8h10v7H7z'],['#394d4c','M9 9h6v5H9z'],['#e3bf77','M10 10h4v3h-4zM6 6h2v2H6zM15 15h2v2h-2z']],
    intel:[['#376260','M4 7h16v11H4zM6 4h12v3H6z'],['#b7c7a5','M6 4h11v10H6z'],['#6b8a7b','M6 7h12v9H6z'],['#e4d3a0','M4 9h16v8H4z'],['#826a4c','M5 14h14v3H5z'],['#456c66','M7 10h7v2H7z']],
    box:[['#222d35','M2 7h20v11H2zM8 4h8v3h-2V6h-4v1H8z'],['#b27950','M2 8h20v8H2z'],['#d69e63','M3 7h18v2H3z'],['#4b5757','M5 8h2v9H5zM17 8h2v9h-2z'],['#e2c58c','M10 10h4v2h-4z']],
    crate:[['#805f47','M3 6h18v12H3z'],['#d0a879','M3 6h18v2H3zM4 11h16v2H4z'],['#4d6466','M5 6h2v12H5zM17 6h2v12h-2z'],['#e1d2a0','M10 9h4v3h-4z']]
  };
  const svgNS='http://www.w3.org/2000/svg';
  function icon(id){
    const svg=document.createElementNS(svgNS,'svg');svg.setAttribute('viewBox','0 0 24 22');svg.setAttribute('aria-hidden','true');
    svg.setAttribute('shape-rendering','crispEdges');svg.setAttribute('focusable','false');
    for(const [fill,d] of art[id]||art.crate){const p=document.createElementNS(svgNS,'path');p.setAttribute('d',d);p.setAttribute('fill',fill);svg.append(p)}
    return svg;
  }
  const tips={cell:'恢复 3 点共享电力，上限 12。',emp:'使一台可见机器人停机 1 轮。',shock:'在掩体内电击巡卫或架枪伏击。命中后停机 2 轮，警戒升一级。',
    chip:'占 1 格。携带芯片登钟，获得 3 经费。',intel:'携带目录乘救生钟撤离。',box:'携带黑匣子乘救生钟撤离，完成回收。',crate:'携带补给匣乘救生钟撤离，完成补给委托。'};
  function description(item,world){
    if(world.ruleset==='classic'&&item.id==='emp')return '使一台可见机器人停机 2 轮。';
    if(world.ruleset==='classic'&&item.id==='shock')return '从掩体电击同舱巡逻机，使其停机 2 轮。';
    return tips[item.id]||item.detail||'任务物资。';
  }
  function commands(id,world){
    return (world.actions||[]).filter(a=>{
      const c=a.command;
      if(c==='drop:'+id||c==='give:'+id)return true;
      if(id==='shock')return c==='ambush'||c==='stun'||c.startsWith('stun:');
      if(id==='emp')return c.startsWith('emp:');
      if(id==='cell')return c==='use_cell';
      return ['intel','box','crate','chip'].includes(id)&&c==='extract';
    });
  }
  function contextHint(id,person,world,actions){
    if(!person.ap)return '本轮行动点已用完。';
    if(person.status!=='active')return '队员已离场。';
    if(id==='cell'&&world.power>=12)return '共享电力已满。';
    if(id==='emp'&&!actions.some(a=>a.command.startsWith('emp:')))return '视野内没有在线目标。';
    if(id==='shock'&&!actions.some(a=>a.command==='ambush'||a.command.startsWith('stun'))){
      if(person.ambush)return '已架枪，等待巡卫进舱。';
      return person.stance==='covered'?'同舱没有可射击的巡卫。':'进入掩体后可使用。';
    }
    return '';
  }
  function render(world,person,actionButton){
    const root=tag('section','pack-case'),meta=tag('div','pack-meta'),load=Number(person.load)||0,cap=person.capacity;
    root.dataset.owner=person.id;
    meta.append(tag('span','','行动点 '+person.ap+' / '+(person.apMax??world.apMax)),
      tag('strong','','背包 '+load+' / '+cap+' 格'));
    const grid=tag('div','pack-grid');grid.setAttribute('role','group');grid.setAttribute('aria-label','随身装备');
    grid.style.setProperty('--slots',cap);
    for(let j=0;j<cap;j++){
      const slot=tag('div','pack-well');slot.style.gridColumn=String(j+1);slot.setAttribute('aria-hidden','true');
      slot.append(tag('span','pack-index',String(j+1).padStart(2,'0')));grid.append(slot);
    }
    const tip=tag('aside','pack-tip');tip.id='pack-hover-tip';tip.setAttribute('role','tooltip');tip.hidden=true;
    const info=tag('div','pack-selection'),prompt=tag('p','pack-prompt',load?'点选装备':'背包为空');
    info.append(prompt);
    const actions=tag('div','pack-action-list'),buttons=[];let cursor=0,reveal=null;
    const tooltip=(button,item)=>{
      tip.replaceChildren(tag('strong','',item.name),tag('span','',description(item,world)));
      tip.hidden=false;
      const gb=grid.getBoundingClientRect(),bb=button.getBoundingClientRect();
      const w=tip.getBoundingClientRect().width;
      tip.style.left=Math.max(0,Math.min(gb.width-w,bb.left-gb.left+(bb.width-w)/2))+'px';
    };
    function choose(item,button){
      tip.hidden=true;if(button.getAttribute('aria-pressed')==='true')return;
      for(const b of buttons)b.setAttribute('aria-pressed',String(b===button));
      const available=commands(item.id,world),hint=contextHint(item.id,person,world,available),top=tag('div','pack-item-title');
      top.append(tag('h3','',item.name),tag('small','',item.weight+' 格'));
      info.replaceChildren(top,tag('p','pack-effect',description(item,world)));
      if(hint)info.append(tag('p','pack-condition',hint));
      const rank=a=>a.command==='drop:'+item.id?2:a.command==='give:'+item.id?1:0;
      actions.replaceChildren(...available.sort((a,b)=>rank(a)-rank(b)).map(a=>{
        const give=a.command.startsWith('give:'),caption=give?a.label.replace(/^.*交给/u,'交给'):(a.command.startsWith('drop:')?'放下':a.command==='use_cell'?'接入电芯':a.label);
        const b=actionButton(a,'cmd',caption);if(rank(a)===0)b.classList.add('pack-use');
        b.removeAttribute('title');return b;
      }));
      if(available.length)info.append(actions);
      reveal?.cancel();
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&info.animate){
        reveal=info.animate([{opacity:.35,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],
          {duration:135,easing:'ease-out'});reveal.id='inspect-pack-item';
      }
    }
    for(const item of person.inventory||[])for(let i=0;i<item.qty;i++){
      const w=item.weight;if(!(w>0)||cursor+w>cap)continue;
      const b=tag('button','pack-item');b.type='button';b.dataset.packItem=item.id;b.dataset.cells=w;b.setAttribute('aria-pressed','false');
      b.style.gridColumn=(cursor+1)+' / span '+w;
      b.setAttribute('aria-label',item.name+'，第 '+(cursor+1)+(w>1?' 至 '+(cursor+w):'')+' 格');
      b.setAttribute('aria-description',description(item,world));b.append(icon(item.id));
      if(w>1){const rail=tag('span','pack-linked');rail.setAttribute('aria-hidden','true');b.append(rail)}
      b.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')tooltip(b,item)});
      b.addEventListener('pointerleave',()=>tip.hidden=true);
      b.addEventListener('focus',()=>{if(b.matches(':focus-visible'))tooltip(b,item)});
      b.addEventListener('blur',()=>tip.hidden=true);
      b.addEventListener('click',()=>choose(item,b));grid.append(b);buttons.push(b);cursor+=w;
    }
    grid.append(tip);root.append(meta,grid,info);return root;
  }
  window.CrewPack={render};
})();
