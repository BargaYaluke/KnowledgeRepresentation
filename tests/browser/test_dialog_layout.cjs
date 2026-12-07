// Use a public Prolog field projection and an isolated read-only browser.
// No action or restart is posted to the player's running game.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.ABYSS_URL||'http://127.0.0.1:8042/';
const bundled=process.env.CONDA_PREFIX&&path.join(process.env.CONDA_PREFIX,'Library','swipl','bin','swipl.exe');
const swi=process.env.SWIPL||(bundled&&fs.existsSync(bundled)?bundled:'swipl');
const projection=JSON.parse(execFileSync(swi,['-q','-s',require('./project_paths.cjs').campaign,'-g',
  'set_stream(current_output,encoding(utf8)),use_module(library(http/json)),heist_game:initial(42,_{mission:intel},W),heist_campaign:field_view(W,V),json_write_dict(current_output,V,[width(0)])','-t','halt'],{encoding:'utf8'}));
const journal=['测试通信'];

async function run(browser,width,height){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});
  try{
    const p=await ctx.newPage(),errors=[],writes=[],sizes={};p.setDefaultTimeout(5000);
    p.on('pageerror',e=>errors.push(String(e)));p.on('request',r=>{if(r.method()==='POST')writes.push(r.url())});
    await p.route('**/api/state',r=>r.fulfill({json:{state:projection,revision:1,journal}}));
    const loc=s=>p.locator(s),open=id=>loc('#overlay[open][data-view="'+id+'"]');
    const close=async()=>{await loc('#close').click();await loc('#overlay').waitFor({state:'hidden'})};
    async function menu(which){
      await loc('#field-menu').click();if(which)await loc('#overlay [data-open='+which+']').click();
    }
    async function measure(id,label=id){
      const overlay=open(id);await overlay.waitFor();
      const m=await overlay.evaluate(d=>{
        const rect=n=>{const b=n.getBoundingClientRect();return {x:b.left,y:b.top,right:b.right,bottom:b.bottom,w:b.width,h:b.height}};
        const copy=d.querySelector('#modal-copy'),foot=d.querySelector('#modal-foot');
        return {box:rect(d),close:rect(d.querySelector('#close')),copy:rect(copy),foot:foot.childElementCount?rect(foot):null,
          pageWidth:document.documentElement.scrollWidth,scrollWidth:copy.scrollWidth,width:copy.clientWidth,
          scrollHeight:copy.scrollHeight,height:copy.clientHeight,scroll:d.scrollHeight,heightOfDialog:d.clientHeight};
      });
      const b=m.box;
      assert.ok(b.x>=0&&b.right<=width+1&&b.y>=0&&b.bottom<=height+1,label+' off screen');
      assert.ok(m.close.y>=b.y&&m.close.bottom<=b.bottom&&m.close.right<=b.right&&m.close.x>=b.x,label+' clipped close');
      assert.ok(m.copy.h>0&&m.scrollWidth<=m.width+1&&m.pageWidth===width,label+' hidden or horizontally overflowing body');
      assert.ok(m.scroll<=m.heightOfDialog+1,label+' scrolls away its header');
      if(m.foot)assert.ok(m.foot.y>=m.copy.bottom-1&&m.foot.bottom<=b.bottom+1,label+' unreachable footer');
      sizes[label]=[Math.round(b.w),Math.round(b.h)];return m;
    }
    await p.goto(base,{waitUntil:'domcontentloaded',timeout:30000});await loc('#start:enabled').click();
    await measure('dispatch');await close();
    await menu();await measure('menu');
    const buttons=loc('#overlay .index-row');
    assert.deepEqual(await buttons.evaluateAll(ns=>ns.map(n=>n.dataset.open)),['background','home','fresh','repeat']);
    const hit=await buttons.evaluateAll(ns=>ns.every(n=>n.offsetHeight>=44&&n.offsetWidth>=44));assert.ok(hit);
    assert.equal(await loc('[data-open=comms],[data-open=settings]').count(),0);
    await loc('[data-open=repeat]').click();await measure('restart');await loc('#modal-foot button').first().click();await measure('menu');
    await loc('[data-open=background]').click();const reel=loc('#story-scenes[open][data-story-sequence=intro]');await reel.waitFor();
    await reel.locator('[data-story-next]').click();await reel.locator('[data-story-skip]').click();
    await reel.waitFor({state:'hidden'});assert.ok(await open('menu').isVisible());
    assert.ok(await loc('[data-open=background]').evaluate(n=>document.activeElement===n));
    await close();
    await loc('#open-intel').click();await measure('intel');await close();
    await loc('#agents .selected').click();await measure('equipment');await close();
    await loc('[data-door]').first().click();await measure('room');await close();
    assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
    if(width>=1100){
      assert.ok(sizes.menu[0]>=640&&sizes.menu[0]>sizes.intel[0]);
      assert.ok(sizes.room[0]<sizes.intel[0]);
    }
    console.log(width+'×'+height,JSON.stringify(sizes));
  }finally{await ctx.close()}
}
// An unsupported save may still have an old "resume game" tab preference. It
// must never enter or be replaced until the player confirms a new campaign.
async function obsoleteCheckpoint(browser){
  const ctx=await browser.newContext({reducedMotion:'reduce'});
  try{
    const page=await ctx.newPage();page.setDefaultTimeout(5000);
    await page.addInitScript(()=>sessionStorage.setItem('heist.screen','"game"'));
    const unavailable={...projection,restartRequired:true,phase:'briefing',actions:[],
      campaign:{format:'story',seed:42,stage:0,storyBeat:'prologue'},reason:'此存档使用已停止支持的地图。请开始新游戏。'};
    const posts=[];
    await page.route('**/api/**',r=>{
      if(r.request().method()==='GET')return r.fulfill({json:{revision:0,state:unavailable,journal:[]}});
      posts.push([new URL(r.request().url()).pathname,r.request().postDataJSON()]);
      return r.fulfill({json:{revision:1,state:projection,journal:[]}});
    });
    const loc=s=>page.locator(s);
    await page.goto(base);await loc('#title:visible #start:enabled').waitFor();
    assert.equal(await loc('#start-label').innerText(),'开始新游戏');
    assert.equal(await loc('#save-status').innerText(),unavailable.reason);
    assert.equal(await loc('#game:visible,#story-scenes[open]').count(),0);
    await loc('#start').click();const confirm=loc('#overlay[data-view=restart][open]');
    await confirm.getByRole('button',{name:'取消',exact:true}).click();await confirm.waitFor({state:'hidden'});
    assert.deepEqual(posts,[]);
    await loc('#start').click();await confirm.getByRole('button',{name:'新游戏',exact:true}).click();
    await loc('#room-vista:visible').waitFor();
    assert.equal(posts.length,1);assert.equal(posts[0][0],'/api/start');
    assert.equal(posts[0][1].revision,0);assert.notEqual(posts[0][1].seed,42);
    console.log('Unsupported checkpoint held at title until explicit new-game confirmation.');
  }finally{await ctx.close()}
}
async function pausedSecurity(browser){
  const ctx=await browser.newContext({reducedMotion:'reduce'});
  try{
    const page=await ctx.newPage();page.setDefaultTimeout(5000);const posts=[];
    const paused={...projection,phase:'pending',actions:[
      {command:'retry',group:'turn',ap:0,label:'重试安保规划',detail:'重新运行未结算的安保阶段。'}]};
    await page.route('**/api/**',r=>{
      if(r.request().method()==='GET')return r.fulfill({json:{revision:3,state:paused,journal:[]}});
      posts.push(r.request().postDataJSON());
      return r.fulfill({json:{revision:4,state:projection,journal:[]}});
    });
    const loc=s=>page.locator(s);
    await page.goto(base);await loc('#start:enabled').click();await loc('#overlay[open] #close').click();
    await loc('#field-menu').click();
    assert.ok(await loc('#overlay [data-command=retry]').isVisible());
    assert.equal(await loc('#overlay [data-open=comms]').count(),0);
    await loc('#overlay [data-command=retry]').click();await loc('#overlay').waitFor({state:'hidden'});
    assert.deepEqual(posts,[{command:'retry',revision:3}]);
    console.log('Paused security can be retried in one menu without opening a journal.');
  }finally{await ctx.close()}
}
async function replayEntitlement(browser){
  const ctx=await browser.newContext({reducedMotion:'reduce'});
  try{
    const p=await ctx.newPage();p.setDefaultTimeout(5000);
    let state;const writes=[];
    await p.route('**/api/**',r=>{
      if(r.request().method()!=='GET'){writes.push(r.request().url());return r.abort()}
      return r.fulfill({json:{revision:3,state,journal:[]}});
    });
    const cases=[
      ['story','retry_intel','none',false,false,false],
      ['story','return_intel','intel',false,false,false],
      ['story','debrief','none',false,false,false],
      ['story','debrief','none',true,false,true],
      ['story','escape','finale',false,false,true],
      ['story','won','none',false,false,true],
      ['open','none','archive',false,true,false]
    ];
    for(const [format,beat,mission,read,oldCargo,includeReturn] of cases){
      state={...projection,mission,campaign:{format,stage:1,seed:42,mission,storyBeat:beat}};
      // Keep a fresh title view. No deployment is needed (or allowed) for a replay.
      await p.goto(base);await p.evaluate(read=>sessionStorage.setItem('heist.seen',JSON.stringify(read?['story.42.1.debrief']:[])),read);
      await p.reload();await p.click('#title-settings:enabled');
      // Observe the arguments to the actual reader while allowing it to play.
      await p.evaluate(()=>{const real=window.StoryScenes;window.StoryScenes={...real,dialogue(id,opts){
        window.readerRequest={id,opts};return real.dialogue(id,opts);
      }}});
      await p.click('[data-open=background]');
      assert.deepEqual(await p.evaluate(()=>window.readerRequest),{id:'intro',opts:{replay:true,oldCargo,includeReturn}},beat);
      await p.click('[data-story-skip]');await p.locator('#story-scenes').waitFor({state:'hidden'});
    }
    assert.deepEqual(writes,[]);
    console.log('Menu replay uses only unlocked briefings and performs no writes.');
  }finally{await ctx.close()}
}
(async()=>{const b=await chromium.launch();try{
  for(const [w,h] of [[1440,900],[390,844],[320,568],[844,390]])await run(b,w,h);
  await obsoleteCheckpoint(b);await pausedSecurity(b);await replayEntitlement(b);
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
