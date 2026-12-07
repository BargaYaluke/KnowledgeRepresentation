/* Exercise the actual room camera with public-shaped projections. Run with
   PLAYWRIGHT_MODULE as for the other browser tests. Optionally use
   ABYSS_SCREENSHOTS=docs to write an atlas and a standing/hidden comparison. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const folder=process.env.ABYSS_SCREENSHOTS;
const ids=['dock','relay','control','hub','gallery','supply','pump','berth','ballast','cable','mess','hatchway','sonar','locker','walkway'];
const names='对接舱 继电间 控制室 中央枢纽 观察廊 工具间 泵房 旧铺舱 压载间 电缆夹层 旧餐厅 检修廊 听音舱 更衣舱 横栈桥'.split(' ');
(async()=>{
 const browser=await chromium.launch();
 try{
 const page=await browser.newPage({viewport:{width:1120,height:960},reducedMotion:'reduce'});
 // Keep this renderer test independent of the Prolog service while serving real
 // WebP assets and scripts at their production paths on a single local origin.
 await page.route('http://art.test/**',async route=>{
   const resource=new URL(route.request().url()).pathname;
   if(resource==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><body></body></html>'});
   if(!/^\/assets\/[\w.-]+$/.test(resource))return route.fulfill({status:404,body:''});
   const file=path.resolve('web','.'+resource);
   return fs.existsSync(file)?route.fulfill({path:file}):route.fulfill({status:404,body:''});
 });
 await page.goto('http://art.test/');
 await page.setContent('<style>*{box-sizing:border-box}body{margin:0;background:#102329;color:#e5e9d6;font:15px "Microsoft YaHei",sans-serif}main{display:grid;grid-template-columns:repeat(3,1fr);gap:16px 12px;padding:18px}figure{margin:0}figcaption{margin:6px 0 0;display:flex;gap:10px;align-items:center}figcaption small{color:#b89971;font:11px Consolas,monospace;letter-spacing:.08em}.picture{display:block;width:100%;image-rendering:pixelated}.fixture{position:absolute;inset:0}.fixture canvas{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated}</style><main></main>');
 await page.addStyleTag({path:path.resolve('web/assets/scene-interactions.css')});
 const scripts=[...fs.readFileSync('web/heist.html','utf8').matchAll(/<script\b[^>]*?src="([^"]+)"/g)].map(m=>m[1]);
 for(const src of scripts){if(src.includes('heist-ui.js'))break;await page.addScriptTag({url:src})}
 const plates=await page.evaluate(async()=>Promise.all(StationInteriors.ids.map(id=>StationInteriors.ready?StationInteriors.ready(id):true)));
 assert.ok(plates.every(Boolean),'every physical room plate must load without fallback');
 if(folder)fs.mkdirSync(folder,{recursive:true});
 const distinct=await page.evaluate(({ids,names})=>{
   const main=document.querySelector('main'),images=[];
   ids.forEach((id,i)=>{
     const box=document.createElement('figure'),cv=document.createElement('canvas'),cap=document.createElement('figcaption');
     cv.className='picture';cv.width=480;cv.height=230;
     StationInteriors.paint(cv.getContext('2d'),{w:480,h:230,deck:180,top:0,end:222},{id},42);
     cap.innerHTML='<small>'+String(i+1).padStart(2,'0')+'</small>'+names[i];
     box.append(cv,cap);main.append(box);images.push(cv.getContext('2d').getImageData(0,0,480,178).data)
   });
   let similar=0;
   for(let i=0;i<images.length;i++)for(let j=0;j<i;j++){let match=0,n=0;for(let k=0;k<images[i].length;k+=4*11){n++;if(images[i][k]===images[j][k]&&images[i][k+1]===images[j][k+1]&&images[i][k+2]===images[j][k+2])match++}similar=Math.max(similar,match/n)}
   return {ids:StationInteriors.ids.length,similar};
 },{ids,names});
 assert.equal(distinct.ids,15);assert.ok(distinct.similar<.55);
 if(folder)await page.locator('main').screenshot({path:path.join(folder,'room-atlas-v11.png')});
 await page.evaluate(()=>{
   document.querySelector('main').remove();
   document.body.insertAdjacentHTML('beforeend','<section id="field-glass" class="fixture"><div class="fixture" id="art"><canvas id="bg"></canvas><canvas id="fg"></canvas></div><div class="scene-location" style="position:absolute;left:6px;top:5px;width:90px;height:48px;pointer-events:none"></div><div class="field-readouts" style="position:absolute;right:6px;top:5px;width:144px;height:44px;pointer-events:auto"></div><div class="navigation-hud" style="position:absolute;left:0;bottom:0;width:170px;height:125px"></div><div class="control-hud" style="position:absolute;right:0;bottom:0;width:130px;height:74px"></div></section>');
   function state(stance){return {agents:[{id:'jo',status:'active',room:'pump',name:'乔安',stance},{id:'lin',status:'active',room:'pump',name:'林策',stance:'standing'}],active:'jo',rooms:[{id:'pump',x:0,y:0,name:'泵房',hasCover:true,kind:'exit',camera:true},...['n','e','s','w'].map((d,i)=>({id:d,name:d,x:[0,1,0,-1][i],y:[-1,0,1,0][i]}))],links:['n','e','s','w'].map(to=>({from:'pump',to})),enemies:[{id:'drone',name:'镜眼',room:'pump'},{id:'warden',name:'巡卫',room:'pump'}],floor:[{id:'cell',name:'电芯',room:'pump'}],actions:[],seed:42}}
   window.clicked=[];const listeners=Object.fromEntries(['onDoor','onInspect','onActor','onUnit','onItem','onCover'].map(k=>[k,id=>clicked.push(k+':'+id)]));
   const room=HeistRoom.attach(document.querySelector('#art'),document.querySelector('#bg'),document.querySelector('#fg'),listeners);
   window.draw=(stance,kind='exit',hasCover=true)=>{const v=state(stance);v.rooms[0].kind=kind;v.rooms[0].hasCover=hasCover;room.draw(v,true)};
   window.drawAmbient=(id,animate,classic=false)=>{
     const v=state('standing');v.agents=[{...v.agents[0],room:id}];v.rooms=[{id,x:0,y:0,name:id,kind:'room',...(classic?{}:{hasCover:false})}];
     v.links=[];v.enemies=[];v.floor=[];if(classic)v.ruleset='classic';room.draw(v,animate);
   };
   window.drawDoors=()=>{
     const v=state('standing');v.rooms[2]={...v.rooms[2],known:true,name:'已勘察工具间'};
     v.rooms[1].name='不应提前公布的舱名';v.links.find(l=>l.to==='w').closed=true;room.draw(v,false);
   };
   window.drawCrowded=()=>{
     const v=state('covered');v.enemies=[{id:'drone',name:'侦察无人机',room:'pump'},
       {id:'guard',name:'巡卫',room:'pump'},{id:'reserve',name:'增援巡卫',room:'pump'}];
     room.draw(v,false);
   };
   window.draw('standing');
 });
 for(const [w,h] of [[2559,1390],[1120,760],[390,844],[320,680],[820,430],[650,350]])for(const large of [false,true]){
   await page.setViewportSize({width:w,height:h});await page.evaluate(large=>{document.body.classList.toggle('large',large);drawCrowded()},large);await page.waitForTimeout(60);
   const errors=await page.evaluate(()=>Array.from(document.querySelectorAll('.scene-hit')).flatMap(e=>{
      const r=e.getBoundingClientRect(),el=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      const label=e.querySelector('.scene-name'),words=label.getBoundingClientRect();
      if(e.matches('.scene-plate')&&(!label.innerText.trim()||parseFloat(getComputedStyle(label).fontSize)<17||
         words.width<20||words.left<r.left||words.right>r.right||words.top<r.top||words.bottom>r.bottom))
        return ['unreadable or misplaced name: '+e.getAttribute('aria-label')];
      for(const other of document.querySelectorAll('.scene-hit'))if(e!==other){
        const b=other.getBoundingClientRect();
        if(Math.min(b.right,r.right)-Math.max(b.left,r.left)>1&&Math.min(b.bottom,r.bottom)-Math.max(b.top,r.top)>1)
          return ['intersecting plates: '+e.getAttribute('aria-label')+' / '+other.getAttribute('aria-label')];
      }
      return e.contains(el)&&r.width>=43.9&&r.height>=43.9?[]:[e.getAttribute('aria-label')+' -> '+el?.outerHTML.slice(0,100)]
   }));assert.deepEqual(errors,[],w+'x'+h+' scene hits, large type '+large);
   for(const btn of await page.locator('.scene-hit').all())await btn.click();
   // Only the artwork accepts clicks. A helmet peeking above the cover
   // remains selectable without turning its floating name into another button.
   for(const id of ['jo','lin']){
     const body=page.locator('[data-actor="'+id+'"]'),name=page.locator('[data-actor-name="'+id+'"]');
     const b=await body.boundingBox(),n=await name.boundingBox();
     assert.ok(Math.abs(n.x+n.width/2-(b.x+b.width/2))<1.1 && n.y+n.height<=b.y-3);
     assert.equal(await name.evaluate(e=>getComputedStyle(e).pointerEvents),'none');
     const before=await page.evaluate(()=>clicked.length);
     await page.mouse.click(n.x+n.width/2,n.y+n.height/2);assert.equal(await page.evaluate(()=>clicked.length),before);
     assert.ok(await body.evaluate(e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+.2,r.y+.2)!==e}),'transparent helmet corner must not select a diver');
     const rim=()=>page.evaluate(()=>{const c=document.querySelector('#fg'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
       let count=0;for(let i=0;i<d.length;i+=4)if(d[i]===255&&d[i+1]===223&&d[i+2]===160&&d[i+3]>0)count++;return count});
     await body.hover();assert.ok(await rim()>0,'pointer must paint an outline on the visible sprite');
     await body.click();assert.equal(await page.evaluate(()=>clicked.at(-1)),'onActor:'+id);
     await page.mouse.move(0,0);assert.equal(await rim(),0,'leaving must clear the sprite outline');
   }
 }
 await page.evaluate(()=>document.body.classList.remove('large'));
 // Exercise actual CSS :hover and keyboard focus for a known, unknown and sealed door.
 // include opacity/invisibility checks because innerText alone exposes invisible children.
 await page.setViewportSize({width:1120,height:760});await page.evaluate(()=>drawDoors());
 async function sign(button){
   return button.evaluate(e=>{
     const box=e.getBoundingClientRect(),walker=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);
     const words=[];let n;
     while((n=walker.nextNode())){
       const word=n.textContent.trim();if(!word)continue;
       let p=n.parentElement,visible=true;
       while(p&&e.contains(p)){
         const st=getComputedStyle(p);
         if(st.visibility!=='visible'||st.display==='none'||parseFloat(st.opacity)<.2||!p.getClientRects().length)visible=false;
         p=p.parentElement;
       }
       if(visible)words.push(word);
     }
     const edges=[],paint=[];
     for(const target of [e,...e.querySelectorAll('*')])for(const pseudo of [null,'::before','::after']){
       const cs=getComputedStyle(target,pseudo);
       if(!pseudo||cs.content!=='none'){
         edges.push([cs.borderTopColor,cs.borderRightColor,cs.outlineColor,cs.outlineStyle,cs.boxShadow]);
         paint.push([cs.color,cs.backgroundColor,cs.backgroundImage,cs.fontSize,cs.opacity,cs.display,cs.visibility,cs.content,cs.transform]);
       }
     }
     return {words:words.join(''),edges:JSON.stringify(edges),paint:JSON.stringify(paint),a11y:e.getAttribute('aria-label'),title:e.querySelector('[title]')?.title||e.title,
       size:[box.x,box.y,box.width,box.height]};
   });
 }
 for(const [dir,expected] of [['e','东'],['n','北'],['w','西']]){
    const b=page.locator('.scene-door[data-dir="'+dir+'"]');await page.mouse.move(561,295);await page.evaluate(()=>document.activeElement.blur());
    const idle=await sign(b);assert.match(idle.words,new RegExp(expected));assert.equal(idle.title,'','native tooltips must not add room information on hover');
    if(dir==='n')assert.ok(!idle.a11y.includes('不应提前公布'),'unknown room name must not leak');
    if(dir==='e')assert.match(idle.a11y,/已勘察工具间/);
    if(dir==='w')assert.match(idle.words,/封|锁/,'the seal should be visible before hover');
    await b.hover();await page.waitForFunction(({dir,edge})=>{
      const e=document.querySelector('.scene-door[data-dir="'+dir+'"]'),edges=[];
      for(const n of [e,...e.querySelectorAll('*')])for(const k of [null,'::before','::after']){
        const cs=getComputedStyle(n,k);if(!k||cs.content!=='none')edges.push([cs.borderTopColor,cs.borderRightColor,cs.outlineColor,cs.outlineStyle,cs.boxShadow]);
      }
      return JSON.stringify(edges)!==edge;
    },{dir,edge:idle.edges},{timeout:1400});
    const on=await sign(b);assert.equal(on.words,idle.words,'pointer must not disclose additional text');assert.deepEqual(on.size,idle.size);assert.equal(on.a11y,idle.a11y);assert.equal(on.paint,idle.paint,'hover must brighten the edge while leaving the sign face and text unchanged');
    await page.mouse.move(561,295);await page.keyboard.press('Tab');await b.focus();const focus=await sign(b);assert.notEqual(focus.edges,idle.edges,'keyboard navigation must also highlight the selected door');assert.equal(focus.words,idle.words,'focus and resting labels must agree');
    await b.press('Enter');assert.equal(await page.evaluate(()=>clicked.at(-1)),'onDoor:'+dir,'button activation should open only that door');
 }
 await page.setViewportSize({width:900,height:600});await page.evaluate(()=>draw('standing'));await page.waitForTimeout(60);
 const overlays=await page.evaluate(()=>{
   draw('standing','exit');const bell=document.querySelector('#bg').toDataURL();
   const title=(selector)=>document.querySelector(selector)?.getAttribute('aria-label');
   const first=title('[data-fixture]');draw('standing','terminal');const second=title('[data-fixture]');
   const same=bell===document.querySelector('#bg').toDataURL();draw('standing','hall',false);
   return {same,first,second,coverRemoved:!document.querySelector('[data-cover]')};
 });
 assert.deepEqual(overlays,{same:true,first:'救生钟',second:'任务终端',coverRemoved:true});
 await page.emulateMedia({reducedMotion:'no-preference'});
 // In these states there is one stationary diver, no moving foes, and no
 // simulated commands. Any changing foreground pixels belong to local ambience.
 const motionDiff=async(id,animate,expectMotion=animate)=>page.evaluate(async({id,animate,expectMotion})=>{
   drawAmbient(id,animate);const cv=document.querySelector('#fg'),c=cv.getContext('2d'),
    pixels=()=>new Uint32Array(c.getImageData(0,0,cv.width,cv.height).data.buffer),
    original=pixels(),changes=[];
   for(const ms of (expectMotion?[150,230,370,530,680,720]:[210,450])){
     await new Promise(resolve=>setTimeout(resolve,ms));const next=pixels();let n=0;
     for(let i=0;i<next.length;i++)if(next[i]!==original[i])n++;changes.push(n);if(expectMotion&&n>0)break;
   }
   return {id,changed:Math.max(...changes),area:original.length};
 },{id,animate,expectMotion});
 const motions=[];
 for(const id of ['dock','pump','sonar']){
   const sample=await motionDiff(id,true);motions.push(sample);
   assert.ok(sample.changed>0&&sample.changed<sample.area*.03,id+' needs subtle, localized visible motion');
 }
 assert.equal((await motionDiff('dock',false)).changed,0,'disabling effects must freeze the room');
 await page.emulateMedia({reducedMotion:'reduce'});
 assert.equal((await motionDiff('sonar',true,false)).changed,0,'OS reduced motion overrides the game setting');
 await page.evaluate(()=>drawAmbient('north',false,true));
 assert.ok(await page.locator('[data-cover]').isVisible(),'legacy nine-cabin saves must still render their cover');
 await page.emulateMedia({reducedMotion:'no-preference'});
 const moving=await page.evaluate(async()=>{
   draw('standing');const fg=document.querySelector('#fg'),cv=document.createElement('canvas'),b=document.querySelector('[data-actor="jo"]').dataset,rect=fg.getBoundingClientRect();
   cv.width=48;cv.height=95;const x=Math.round(b.artX*fg.width/rect.width)-24,y=Math.round(b.artY*fg.height/rect.height)-43;
   const image=()=>{const c=cv.getContext('2d');c.clearRect(0,0,48,95);c.drawImage(fg,x,y,48,95,0,0,48,95);return cv.toDataURL()};
   draw('covered');const first=image();await new Promise(r=>setTimeout(r,135));const middle=image();
   await new Promise(r=>setTimeout(r,255));return first!==middle&&middle!==image();
 });
 assert.ok(moving,'the diver must animate from standing to crouching');
 await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(()=>draw('standing'));
 const cmp=await page.evaluate(async({folder})=>{
   const fg=document.querySelector('#fg'),bg=document.querySelector('#bg');
   function snap(){const cv=document.createElement('canvas');cv.width=fg.width;cv.height=fg.height;const c=cv.getContext('2d');c.drawImage(bg,0,0);c.drawImage(fg,0,0);return cv}
   const old=snap(),back=bg.toDataURL();draw('covered');const hidden=snap();
   const sample=(cv)=>{const c=cv.getContext('2d'),d=c.getImageData(0,0,cv.width,cv.height).data;let gold=0;for(let y=0;y<cv.height;y++)for(let x=Math.floor(cv.width*.15);x<cv.width*.28;x++){const i=(y*cv.width+x)*4;if(d[i]===170&&d[i+1]===128&&d[i+2]===86||d[i]===225&&d[i+1]===172&&d[i+2]===103||d[i]===151&&d[i+1]===113&&d[i+2]===70)gold++}return gold};
   const result={standing:sample(old),hidden:sample(hidden),backgroundStable:back===bg.toDataURL(),clicks:clicked.length};
   if(folder){const actor=document.querySelector('[data-actor="jo"]').dataset,cover=document.querySelector('[data-cover]').dataset,b=fg.getBoundingClientRect(),sx=Math.round(actor.artX*fg.width/b.width)-50,sy=Math.round(cover.artY*fg.height/b.height)-78;
     document.body.replaceChildren();const group=document.createElement('main');group.id='stances';group.style.gridTemplateColumns='repeat(2,1fr)';for(const [img,label] of [[old,'站立'],[hidden,'进入掩体']]){const cv=document.createElement('canvas');cv.className='picture';cv.width=135;cv.height=101;cv.getContext('2d').drawImage(img,sx,sy,135,101,0,0,135,101);const f=document.createElement('figure');const cap=document.createElement('figcaption');cap.textContent=label;f.append(cv,cap);group.append(f)}document.body.append(group)}
   return result;
 },{folder:!!folder});
 assert.ok(cmp.standing>cmp.hidden*1.8&&cmp.hidden>0,'hidden diver must retain visible helmet pixels while body disappears');assert.ok(cmp.backgroundStable);assert.ok(cmp.clicks>=40);
 if(folder)await page.locator('#stances').screenshot({path:path.join(folder,'cover-stances-v11.png')});
 console.log(JSON.stringify({rooms:distinct.ids,closestPlatePixelMatch:Math.round(distinct.similar*100)+'%',motions,...cmp}));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
