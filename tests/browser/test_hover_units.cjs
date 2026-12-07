/* Checks the public scene renderer without creating a game or changing a save.
   Set ABYSS_SCREENSHOTS=artifacts/screenshots to save the security-unit identification plate. */
'use strict';
const project=require('./project_paths.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:960,height:540},reducedMotion:'reduce'});
    await page.route('http://units.test/**',route=>{
      const pathname=new URL(route.request().url()).pathname;
      if(pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0}#room-vista{position:absolute;inset:0}canvas{image-rendering:pixelated}</style><div id="room-vista"><div class="vista-plane"><canvas id="back"></canvas><canvas id="front"></canvas></div></div>'});
      if(!/^\/assets\/[\w.-]+$/.test(pathname))return route.fulfill({status:404,body:''});
      return route.fulfill({path:project.asset(path.basename(pathname))});
    });
    await page.goto('http://units.test/');
    await page.addStyleTag({url:'/assets/scene-interactions.css'});
    await page.addScriptTag({url:'/assets/station-interiors.js'});
    await page.addScriptTag({url:'/assets/heist-room.js'});
    await page.evaluate(async()=>{
      await StationInteriors.ready('pump');
      const bg=document.querySelector('#back'),fg=document.querySelector('#front'),host=document.querySelector('#room-vista');
      const room=HeistRoom.attach(host,bg,fg);
      const names={drone:'侦察机',guard:'巡卫',reserve:'增援巡卫'};
      window.project=(id,disabled=0,animate=false)=>room.draw({seed:42,active:'lin',agents:[{id:'lin',room:'pump',name:'林澈',stance:'standing',status:'active'}],
        rooms:[{id:'pump',name:'泵房',kind:'hall',x:0,y:0,known:true,hasCover:false}],links:[],enemies:id?[{id,name:names[id],room:'pump',disabled}]:[],floor:[]},animate);
      window.measure=id=>{
        project(null);const c=fg.getContext('2d'),{width:w,height:h}=fg,bytes=()=>new Uint32Array(c.getImageData(0,0,w,h).data.buffer);
        const initial=bytes();project(id);const rgb=bytes(),scan=[];
        for(let y=0;y<h;y++){let x0=w,x1=-1;for(let x=0;x<w;x++)if(initial[y*w+x]!==rgb[y*w+x]){x0=Math.min(x0,x);x1=x}
          if(x1>=0)scan.push({y,x0,x1})}
        const runs=[];for(const row of scan){let run=runs.at(-1);if(!run||row.y>run.at(-1).y+1){run=[];runs.push(run)}run.push(row)}
        return runs.map(group=>({x:Math.min(...group.map(r=>r.x0)),right:Math.max(...group.map(r=>r.x1)),y:group[0].y,end:group.at(-1).y}));
      };
      window.capture=(box,withPlate=false)=>{
        const canvas=document.createElement('canvas');canvas.width=box.right-box.x+1;canvas.height=box.end-box.y+1;
        const c=canvas.getContext('2d');if(withPlate)c.drawImage(bg,-box.x,-box.y);c.drawImage(fg,-box.x,-box.y);
        return canvas.toDataURL();
      };
    });
    const boxes={},cards=[];
    for(const [id,name] of [['drone','侦察机'],['guard','巡卫'],['reserve','增援巡卫']]){
      const runs=await page.evaluate(id=>measure(id),id);
      assert.equal(runs.length,id==='drone'?1:2,id+' body must form one unbroken silhouette, separate from the floor shadow');
      const hull=runs[0];
      if(id!=='drone')assert.ok(runs[1].y-hull.end>=10,'the body must clear the deck without feet');
      boxes[id]={x:hull.x-8,right:hull.right+8,y:hull.y-8,end:runs.at(-1).end+6};
      const shots=await page.evaluate(({id,box})=>{
        project(id);const on=capture(box),hull=capture(box,true);project(id,2);
        return {on,off:capture(box),hull,deadHull:capture(box,true),label:document.querySelector('[data-unit]').getAttribute('aria-label')};
      },{id,box:boxes[id]});
      assert.notEqual(shots.on,shots.off);assert.match(shots.label,/停机 2 轮/);
      cards.push({name,on:shots.hull,off:shots.deadHull});
    }
    assert.notEqual(cards[1].on,cards[2].on);
    const still=async (id,disabled,animate)=>page.evaluate(async({id,disabled,animate,box})=>{
      project(id,disabled,animate);const first=capture(box);
      for(let i=0;i<18;i++){await new Promise(r=>setTimeout(r,130));if(capture(box)!==first)return false}return true;
    },{id,disabled,animate,box:boxes[id]});
    assert.ok(await still('guard',0,true),'reduced motion holds a floating body still');
    await page.emulateMedia({reducedMotion:'no-preference'});
    assert.ok(await still('reserve',0,false),'turning off animation freezes its hover');
    assert.ok(await still('guard',2,true),'a disabled robot must not bob');
    assert.ok(!(await still('guard',0,true)),'active patrol should gently rise and fall');
    if(process.env.ABYSS_SCREENSHOTS){
      await page.evaluate(async cards=>{
        const proof=document.createElement('figure');proof.id='proof';
        proof.style.cssText='position:absolute;inset:0 auto auto 0;z-index:5;width:705px;margin:0;padding:18px 22px;background:#102529;color:#e9e8ce;font:14px "Microsoft YaHei",sans-serif';
        ['在线','停机'].forEach((state,i)=>{
          const row=document.createElement('div');row.style.cssText='display:flex;align-items:center;gap:14px;margin:6px 0';const title=document.createElement('strong');title.style.cssText='width:38px;color:#c2c7ac';title.textContent=state;row.append(title);
          cards.forEach(card=>{const col=document.createElement('div'),label=document.createElement('div'),im=document.createElement('img');
            col.style.cssText='flex:1;text-align:center';label.textContent=card.name;label.style.cssText='margin-bottom:4px';
            im.style.cssText='height:145px;max-width:100%;object-fit:contain;image-rendering:pixelated';im.src=i?card.off:card.on;
            if(!i)col.append(label);col.append(im);row.append(col)});proof.append(row)
        });document.body.append(proof);await Promise.all([...proof.querySelectorAll('img')].map(x=>x.decode()));
      },cards);
      fs.mkdirSync(process.env.ABYSS_SCREENSHOTS,{recursive:true});
      await page.locator('#proof').screenshot({path:path.join(process.env.ABYSS_SCREENSHOTS,'hover-units-v12.png')});
    }
    console.log('Three legless security hulls checked. Height, offline lenses, hover and reduced motion passed.');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
