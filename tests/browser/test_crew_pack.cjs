// Check body selection and real, item-specific commands against a separate
// browser identity. ABYSS_SCREENSHOTS optionally saves the live inventory.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.ABYSS_URL||'http://127.0.0.1:8042/',shots=process.env.ABYSS_SCREENSHOTS;
const fixture=require('../fixtures/expedition-fixture.json');
(async()=>{
 const browser=await chromium.launch();
 try{
  for(const width of [1440,390,320]){
   const ctx=await browser.newContext({viewport:{width,height:width>500?900:800},reducedMotion:'reduce'});
   const request=async(route,data)=>{const url=new URL('api/'+route,base).href;
     const r=data?await ctx.request.post(url,{data}):await ctx.request.get(url);assert.equal(r.status(),200);return r.json()};
   let s=await request('state');
   async function reset(){s=await request('start',{mode:'open',seed:fixture.seed,revision:s.revision})}
   async function post(command){s=await request('action',{revision:s.revision,command})}
   await reset();await post('deploy_intel');
   const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));page.setDefaultTimeout(5000);
   await page.goto(base,{waitUntil:'domcontentloaded',timeout:30000});await page.locator('#start:visible:enabled').click();await page.locator('#overlay[open]').waitFor();
   await page.locator('#close').click();
   const body=id=>page.locator('[data-actor="'+id+'"]'),item=id=>page.locator('[data-pack-item="'+id+'"]').first();
   const panel=page.locator('#overlay[data-view=equipment][open]');
   await body('lin').click();await panel.waitFor();
   assert.equal(await panel.locator('.pack-well').count(),4);
   assert.equal(await panel.locator('.pack-item').count(),1);assert.equal(await item('shock').getAttribute('data-cells'),'1');
   await item('shock').hover();assert.match(await panel.locator('[role=tooltip]:visible').innerText(),/电击枪[\s\S]+停机 2 轮/);
   await item('shock').click();assert.equal(await panel.locator('[data-command="use_cell"]').count(),0);
   const old=s.revision;assert.equal((await request('state')).revision,old,'selecting a slot is free');
   await panel.locator('[data-command="give:shock"]').click();await panel.waitFor({state:'hidden'});
   await page.waitForFunction(()=>!document.querySelector('#start').disabled);
   s=await request('state');assert.equal(s.revision,old+1);
   assert.equal(s.state.agents.find(a=>a.id==='qiao').inventory.length,2);
   await body('qiao').click();await panel.waitFor();assert.equal(await panel.locator('.pack-case').getAttribute('data-owner'),'qiao');
   await item('cell').click();assert.equal(await panel.locator('[data-command="stun"]').count(),0);
   await panel.locator('[data-command="use_cell"]').click();await panel.waitFor({state:'hidden'});
   await page.waitForFunction(()=>!document.querySelector('#start').disabled);
   s=await request('state');assert.equal(s.state.power,6);assert.ok(!s.state.agents.find(a=>a.id==='qiao').inventory.some(i=>i.id==='cell'));
   await reset();for(const cmd of fixture.opening){await post(cmd);if(cmd==='take:intel')break}
   await page.reload({waitUntil:'domcontentloaded',timeout:30000});await body('lin').waitFor();if(await page.locator('#overlay[open]').count())await page.locator('#close').click();
   await body('lin').click();await panel.waitFor();assert.equal(await panel.locator('.pack-item').count(),2);
   const a=await item('intel').boundingBox(),b=await item('shock').boundingBox();assert.ok(a.width>=b.width*2.99);
   assert.equal(await panel.locator('.pack-index').count(),4);assert.equal(await item('intel').getAttribute('data-cells'),'3');
   await item('intel').click();assert.match(await panel.locator('.pack-selection').innerText(),/携带目录乘救生钟撤离/);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
   if(shots&&width!==320){
     fs.mkdirSync(shots,{recursive:true});await page.mouse.move(0,0);
     await page.screenshot({path:path.join(shots,width>500?'pack-v13.png':'pack-v13-mobile.png')});
     if(width>500){await page.locator('#close').click();await body('lin').hover();const r=await body('lin').boundingBox();
       await page.screenshot({path:path.join(shots,'diver-hover-v13.png'),clip:{x:Math.floor(r.x-65),y:Math.floor(r.y-62),width:Math.ceil(r.width+130),height:Math.ceil(r.height+107)}})}
   }
   const duplicate=await page.evaluate(()=>{
     const person={id:'qiao',ap:1,apMax:3,status:'active',inventory:[{id:'cell',qty:2,weight:1,name:'便携电芯'},
       {id:'crate',qty:1,weight:2,name:'补给匣'}],load:4,capacity:4};
     const projection={agents:[person],active:'qiao',power:12,actions:[],ruleset:'expedition'};
     const n=CrewPack.render(projection,person,()=>{throw Error('unadvertised command')});
     n.querySelector('[data-pack-item=cell]').click();return {slots:[...n.querySelectorAll('.pack-item')].map(b=>[b.dataset.packItem,b.dataset.cells,b.style.gridColumn]),
       locked:n.querySelector('.pack-condition').textContent,commands:n.querySelectorAll('[data-command]').length};
   });
   assert.deepEqual(duplicate,{slots:[['cell','1','1 / span 1'],['cell','1','2 / span 1'],['crate','2','3 / span 2']],locked:'共享电力已满。',commands:0});
   assert.deepEqual(errors,[]);await ctx.close();console.log(width+'px: body → own inventory, two equipment actions committed, weights and identical copies passed');
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
