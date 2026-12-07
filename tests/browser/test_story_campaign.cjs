// Run against a disposable browser identity. Seed setup is the only test-side
// write; the four acts, purchases of AP actions, and extraction are driven by clicks.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.ABYSS_URL||'http://127.0.0.1:8042/',fixture=require('../fixtures/story-fixture.json');
const docs=process.env.ABYSS_DOC_SHOTS;
async function play(browser,{width,height},reduce){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:reduce?'reduce':'no-preference',hasTouch:width<500});
  const read=async()=>(await ctx.request.get(new URL('/api/state',base).href)).json();
  try{
    const prior=await read();assert.equal(prior.state.campaign.storyBeat,'prologue');
    const set=await ctx.request.post(new URL('/api/start',base).href,{data:{revision:prior.revision,mode:'story',seed:fixture.seed}});
    assert.equal(set.status(),200);
    const p=await ctx.newPage(),errors=[],acts=[],posted=[];
    p.setDefaultTimeout(6000);p.on('pageerror',e=>errors.push(String(e)));
    p.on('request',r=>{if(r.url().endsWith('/api/action')&&r.method()==='POST')posted.push(r.postDataJSON().command)});
    const loc=q=>p.locator(q),open='#story-scenes[open]';
    const snap=async name=>{if(docs&&!reduce){fs.mkdirSync(docs,{recursive:true});await p.screenshot({path:path.join(docs,'story-'+name+'-v15.png')})}};
    const idle=()=>p.waitForFunction(()=>!document.body.classList.contains('story-crossing')&&!document.querySelector('.passage-frame')&&!document.querySelector('#start').disabled);
    const act=async n=>{
      const card=loc(open+'[data-act="'+n+'"]');await card.waitFor();acts.push(n);
      assert.ok((await card.innerText()).includes(n===4?'最终幕':['','第一幕','第二幕','第三幕'][n]));
      if(n===1)await snap('act-one');
      await card.waitFor({state:'hidden',timeout:7500});await idle();
    };
    const dialogue=async(id,skip=false)=>{
      const scene=loc(open+'[data-story-sequence="'+id+'"]');await scene.waitFor();
      const before=(await read()).revision;const text=[];
      if(id==='intro')await snap('briefing');
      if(skip)await scene.locator('[data-story-skip]').click();
      else while(await scene.count()){
        assert.ok(text.length<20,'Dialogue failed to end');
        text.push(await scene.innerText());assert.equal((await read()).revision,before,'reading changed the world');
        const index=await scene.getAttribute('data-story-page');
        await scene.locator('[data-story-next]').click();
        await p.waitForFunction(([id,index])=>{const e=document.querySelector('#story-scenes[open]');return !e||e.dataset.storySequence!==id||e.dataset.storyPage!==index},[id,index]);
      }
      if(!skip){const all=text.join('');assert.equal(text.length,id==='intro'?10:3);assert.match(all,id==='intro'?/抓捕巡卫/:/博士/);assert.match(all,id==='intro'?/回收芯片/:/上传确认/)}
    };
    const closeCard=async()=>{
      const close=loc('#overlay[open] #close');if(await close.isVisible()){await close.click();await loc('#overlay').waitFor({state:'hidden'})}
    };
    const command=async name=>{
      await idle();await closeCard();
      let button;
      const [verb,arg]=name.split(':');
      if(['move','peek'].includes(verb)){await loc('[data-door="'+arg+'"]:visible').click();button=loc('#overlay [data-command="'+name+'"]')}
      else if(verb==='switch')button=loc('#agents [data-command="'+name+'"]');
      else if(name==='end_turn')button=loc('#end-turn');
      else if(name==='use_cell'){await loc('#agents .selected').click();await loc('[data-pack-item=cell]').first().click();button=loc('#overlay [data-command=use_cell]')}
      else if(verb==='take'){await loc('[data-floor]:visible').click();button=loc('#overlay [data-command="'+name+'"]')}
      else {await loc('[data-fixture]:visible').click();button=loc('#overlay [data-command="'+name+'"]')}
      const [response]=await Promise.all([
        p.waitForResponse(r=>r.url().endsWith('/api/action')&&r.request().method()==='POST'&&r.request().postDataJSON().command===name,{timeout:10000}),
        (async()=>{await button.click();const confirm=loc('#overlay[open][data-view=extract] .gold');if(await confirm.isVisible())await confirm.click()})()
      ]);
      assert.equal(response.status(),200,name);return (await response.json()).state;
    };
    await p.goto(base);await loc('#start:enabled').click();
    await dialogue('intro',reduce);await act(1);
    let checkedMenu=false;
    for(const cmd of fixture.opening.slice(1)){
      const state=await command(cmd);
      if(!checkedMenu&&cmd.startsWith('move:')){
        checkedMenu=true;await idle();await closeCard();
        const original=await read(),writes=posted.length;
        await loc('#field-menu').click();
        assert.equal(await loc('[data-open=tutorial]').count(),0);
        await loc('[data-open=home]').click();
        await loc('#title:visible').waitFor();await p.reload();
        await loc('#title:visible #start:enabled').waitFor();assert.equal(await loc('#start-label').innerText(),'继续游戏');
        await loc('#start').click();await loc('#room-vista:visible').waitFor();await idle();
        const resumed=await read();assert.equal(original.revision,resumed.revision);
        assert.deepEqual(original.state.agents,resumed.state.agents);assert.deepEqual(original.state.rooms,resumed.state.rooms);
        assert.equal(posted.length,writes);assert.equal(await loc('#title-brief,#story-scenes[open]').count(),0);
      }
      if(cmd==='take:intel'){assert.equal(state.campaign.storyBeat,'return_intel');await act(2);
        const version=(await read()).revision;await p.reload();await loc('#room-vista:visible').waitFor();await idle();
        assert.equal(await loc(open).count(),0,'refresh replayed an acknowledged act');assert.equal((await read()).revision,version)}
    }
    await dialogue('return',false);await act(3);
    const dial=loc('#field-glass');assert.equal(await dial.getAttribute('data-alert'),'2');
    assert.notEqual(await loc('.alert-rim').evaluate(n=>getComputedStyle(n).boxShadow),'none');await snap('alarm-ii');
    let escaped=false;
    for(const cmd of fixture.ending.slice(1)){
      const state=await command(cmd);
      if(!escaped&&state.campaign.storyBeat==='escape'){
        escaped=true;assert.equal(state.alarm,state.alarmMax);assert.equal(state.level,3);
        await act(4);assert.equal(await dial.getAttribute('data-alert'),'3');
        assert.equal(await loc('.alert-rim').evaluate(e=>getComputedStyle(e).animationName),reduce?'none':'visor-distress');
        await snap('alarm-iii');
      }
    }
    const final=await read();assert.ok(checkedMenu);assert.equal(final.state.outcome,'won');assert.deepEqual(acts,[1,2,3,4]);
    assert.deepEqual(posted,[...fixture.opening,...fixture.ending]);assert.deepEqual(errors,[]);
    await loc('#overlay[open][data-view=report]').waitFor();assert.match(await loc('#modal-copy').innerText(),/DNA/);
    console.log(width+'×'+height+' all four acts, both real dives and debrief, alert II/III, saved act, final extraction passed');
  }finally{await ctx.close()}
}
(async()=>{const b=await chromium.launch();try{
  await play(b,{width:1440,height:900},false);await play(b,{width:390,height:844},true);
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
