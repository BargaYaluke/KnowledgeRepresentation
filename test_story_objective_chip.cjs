// Two real story starts with new browser identities. Only the seed and
// starting revision are supplied by the test; each paid action is a UI click.
'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.ABYSS_URL||'http://127.0.0.1:8042/',out=process.env.ABYSS_DOC_SHOTS;
const title='在档案终端舱内取回设施目录';
async function run(browser,width,height){
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<500,reducedMotion:'reduce'});
  try{
    const get=async()=>(await ctx.request.get(new URL('api/state',base).href)).json();
    const before=await get();
    const set=await ctx.request.post(new URL('api/start',base).href,{data:{mode:'story',seed:8,revision:before.revision}});assert.ok(set.ok());
    const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(7000);p.on('pageerror',e=>errors.push(String(e)));
    const l=selector=>p.locator(selector),panel=l('#overlay[open][data-view=equipment]'),chip=panel.locator('[data-pack-item=chip]');
    const idle=()=>p.waitForFunction(()=>!document.querySelector('#start').disabled&&!document.body.classList.contains('story-crossing'));
    const act=async(name,button)=>{
      const [r]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/api/action')&&r.request().method()==='POST'&&r.request().postDataJSON().command===name),button.click()]);
      assert.equal(r.status(),200,name);await idle();return (await r.json()).state;
    };
    const close=async()=>{if(await l('#overlay[open]').isVisible()){await l('#close').click();await l('#overlay').waitFor({state:'hidden'})}};
    const bag=s=>s.agents.find(a=>a.id==='lin'),ground=s=>s.floor.filter(i=>i.room==='supply'&&i.id==='chip');
    const openBag=async()=>{
      if(!await panel.isVisible()){await close();await l('#agents .selected').click()}await panel.waitFor();
      assert.equal(await panel.locator('.pack-case').getAttribute('data-owner'),'lin');
    };
    const meter=async used=>{
      // Check both the rendered capacity number and the actual number of
      // individual wells occupied by the buttons, including wide items.
      assert.match(await panel.locator('.pack-meta').innerText(),new RegExp(used+'\\s*/\\s*4\\s*格'));
      const wellCount=await panel.locator('.pack-well').count();assert.equal(wellCount,4);
      const cells=await panel.locator('.pack-item').evaluateAll(items=>items.reduce((n,i)=>n+Number(i.dataset.cells),0));
      assert.equal(cells,used);
    };
    const shot=async name=>{if(out){fs.mkdirSync(out,{recursive:true});await p.screenshot({path:path.join(out,name+'.png')})}};
    await p.goto(base);await l('#start:enabled').click();await l('[data-story-skip]:visible').click();
    const card=l('#story-scenes[data-act="1"][open]');await card.waitFor();
    assert.equal(await card.locator('h2').innerText(),title);
    await card.waitFor({state:'hidden'});await idle();
    const goal=l('#objectives li.next');await goal.waitFor();
    const copy=(await goal.innerText()).replace(/\s/g,'');assert.match(copy,/档案终端舱/);assert.match(copy,/设施目录/);
    assert.ok(!copy.includes('设施名录')&&!copy.includes('在测绘站找到任务终端'));
    await p.evaluate(()=>document.fonts.ready);
    const fit=await goal.evaluate(row=>{
      const region=row.closest('.manifest').getBoundingClientRect(),text=row.lastElementChild;
      const range=new Range();range.selectNodeContents(text);
      return [...range.getClientRects()].every(r=>r.left>=Math.max(0,region.left)-1&&r.right<=Math.min(innerWidth,region.right)+1&&
        r.top>=Math.max(0,region.top)-1&&r.bottom<=Math.min(innerHeight,region.bottom)+1);
    });assert.ok(fit,'full objective must fit the visible HUD at '+width+'px');
    if(width===320)await shot('archive-objective-v16-mobile');
    await l('[data-door="supply"]:visible').click();await act('move:supply',l('#overlay [data-command="move:supply"]'));
    const open=l('#overlay[open] [data-command="open_safe"]');
    if(!await open.isVisible()){await close();await l('[data-fixture]:visible').click()}
    const unlocked=await act('open_safe',open);
    assert.equal(ground(unlocked).length,1);assert.equal(bag(unlocked).load,1);
    const tray=l('#overlay[open][data-view=context]');await tray.waitFor();assert.match(await tray.innerText(),/托盘上的物资/);
    assert.match(await tray.locator('.cargo-load').innerText(),/林澈.*1\s*\/\s*4/);
    assert.ok(await tray.locator('[data-command="take:chip"]').isVisible());
    await openBag();await meter(1);assert.equal(await chip.count(),0);await close();
    await l('[data-floor]:visible').click();
    const picked=await act('take:chip',l('#overlay[open] [data-command="take:chip"]'));
    assert.equal(ground(picked).length,0);assert.equal(bag(picked).load,2);
    assert.match(await l('#notice:visible').innerText(),/林澈.*回收芯片.*1\s*格.*2\s*\/\s*4/);
    assert.equal(bag(picked).inventory.find(i=>i.id==='chip').weight,1);
    await openBag();await meter(2);assert.equal(await chip.count(),1);assert.equal(await chip.getAttribute('data-cells'),'1');
    const other=panel.locator('[data-pack-item=shock]');const a=await chip.boundingBox(),b=await other.boundingBox();
    assert.ok(a&&b&&a.width>0&&Math.abs(a.width-b.width)<2&&(a.x+a.width<=b.x+1||b.x+b.width<=a.x+1));
    await chip.click();assert.match(await panel.locator('.pack-item-title').innerText(),/回收芯片[\s\S]*?1\s*格/);
    if(width>500){await p.mouse.move(0,0);await shot('recovery-chip-pack-v16')}
    await close();await act('end_turn',l('#end-turn'));await openBag();await chip.click();
    const dropped=await act('drop:chip',panel.locator('[data-command="drop:chip"]'));
    assert.equal(ground(dropped).length,1);assert.equal(bag(dropped).load,1);await openBag();await meter(1);assert.equal(await chip.count(),0);
    assert.deepEqual(errors,[]);console.log(width+'×'+height+' archive objective and intertitle, cabinet/tray, pickup 1→2/4 and drop 2→1/4 verified');
  }finally{await ctx.close()}
}
(async()=>{const browser=await chromium.launch();try{await run(browser,1440,900);await run(browser,320,680)}finally{await browser.close()}})()
 .catch(e=>{console.error(e);process.exitCode=1});
