// Real UI transitions and their cancellation paths on a dedicated test save.
// An animation event is recorded only when the browser accepts real keyframes.
'use strict';
const assert=require('node:assert/strict'),fixture=require('./expedition-fixture.json');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const url=process.env.ABYSS_URL||'http://127.0.0.1:8042/';
async function run(browser,width,height){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'no-preference'});
  try{
    await ctx.addInitScript(()=>{
      window.effects=[];const animate=Element.prototype.animate;
      Element.prototype.animate=function(...args){
        const a=animate.apply(this,args);
        queueMicrotask(()=>{if(a.id)effects.push({id:a.id,frames:a.effect.getKeyframes(),width:this.getBoundingClientRect().width})});return a;
      };
    });
    const p=await ctx.newPage(),errors=[],writes=[];p.setDefaultTimeout(6000);
    p.on('pageerror',e=>errors.push(String(e)));
    p.on('request',r=>{if(r.method()==='POST')writes.push(r.url())});
    const loc=s=>p.locator(s),ids=()=>p.evaluate(()=>effects.map(e=>e.id));
    const world=async()=>(await(await ctx.request.get(new URL('/api/state',url).href)).json());
    const settled=()=>p.waitForFunction(()=>!document.querySelector('[data-chart-motion],[data-sheet-motion],.passage-frame'));
    await p.goto(url,{waitUntil:'domcontentloaded',timeout:30000});await loc('#title-settings:enabled').click();await settled();
    assert.deepEqual(await ids(),['settings-arrive']);
    assert.deepEqual(await loc('#modal-copy [data-open]').evaluateAll(bs=>bs.map(b=>b.dataset.open)),['home','fresh','repeat']);
    assert.equal(await loc('#overlay input').count(),0);
    if(process.env.ABYSS_SCREENSHOTS&&width===1440){
      require('node:fs').mkdirSync(process.env.ABYSS_SCREENSHOTS,{recursive:true});
      await loc('#overlay').screenshot({path:require('node:path').join(process.env.ABYSS_SCREENSHOTS,'settings-v13.png')});
    }
    await loc('#close').click();await loc('#overlay').waitFor({state:'hidden'});assert.ok((await ids()).includes('settings-dismiss'));
    // A new game requires no seed input and draws a distinct seed. Repeat
    // uses the original campaign seed even while inside a derived mission.
    const initial=await world();
    async function throughPrologue(){
      await loc('#story-scenes[open][data-story-sequence=intro] [data-story-skip]').click();
      const act=loc('#story-scenes[open][data-act="1"]');await act.waitFor();
      await act.waitFor({state:'hidden',timeout:8000});await loc('#field-menu:visible').waitFor();
      return world();
    }
    await loc('#title-settings').click();await loc('[data-open=fresh]').click();
    const first=await throughPrologue();assert.equal(first.state.campaign.format,'story');
    assert.notEqual(first.state.campaign.seed,initial.state.campaign.seed);
    async function menu(key){await loc('#field-menu:visible,#hq-menu:visible').click();await loc('#overlay [data-open='+key+']').click()}
    await menu('settings');await loc('[data-open=repeat]').click();await loc('#overlay[data-view=restart] .gold').click();
    const again=await throughPrologue();assert.equal(again.state.campaign.seed,first.state.campaign.seed);
    assert.deepEqual(again.state.rooms,first.state.rooms);assert.deepEqual(again.state.agents,first.state.agents);
    await require('./browser_test_seed.cjs').seededStart(p,fixture.seed);await loc('[data-command="deploy_intel"]').click();
    await loc('#overlay[data-view=dispatch][open]').waitFor();await loc('#close').click();await loc('#overlay').waitFor({state:'hidden'});
    const entry=await world(),before=writes.length;
    for(const key of ['w','a','s','d','1','2','m','i','Escape'])await p.keyboard.press(key);
    assert.ok(await loc('#map-box').isHidden());assert.ok(await loc('#overlay').isHidden());
    await loc('#toggle-map').click();await settled();assert.ok(await loc('#map-box').isVisible());
    assert.ok(await loc('[data-chart-back]').evaluate(n=>document.activeElement===n));
    await loc('.chart-viewport').click();
    await loc('[data-chart-back]').click();await p.evaluate(()=>{
      if(document.querySelector('#field-glass').dataset.chartMotion!=='closing')throw Error('missed close transition');
      document.querySelector('#end-turn').click();
    });await settled();
    assert.ok(await loc('#toggle-map').evaluate(n=>document.activeElement===n));
    const chartFrames=await p.evaluate(()=>effects.filter(e=>e.id.startsWith('chart-')));
    assert.ok(chartFrames.some(x=>x.id==='chart-unfold'&&Number(x.frames[0].opacity)===0&&Number(x.frames.at(-1).opacity)===1));
    assert.ok(chartFrames.some(x=>x.id==='chart-register'&&x.frames[0].transform!==x.frames.at(-1).transform));
    assert.ok(chartFrames.some(x=>x.id==='chart-stow'));
    await loc('#toggle-map').click();await p.emulateMedia({reducedMotion:'reduce'});await settled();
    const count=(await ids()).length;await loc('[data-chart-back]').click();await settled();assert.equal((await ids()).length,count);
    assert.equal(writes.length,before);assert.equal((await world()).revision,entry.revision);
    await p.emulateMedia({reducedMotion:'no-preference'});
    await menu('settings');assert.equal(await loc('#overlay input').count(),0);await loc('#close').click();await loc('#overlay').waitFor({state:'hidden'});
    assert.ok((await ids()).includes('menu-arrive'));
    // Looking through a door must never play the travel animation. Crossing it
    // commits one move, releases the temporary frame, and leaves the room usable.
    const target='ballast',command='move:'+target;
    await loc('[data-door="'+target+'"]').click();
    const [peekReply]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/api/action')&&r.request().method()==='POST'),
      loc('[data-command="peek:'+target+'"]').click()]);
    const peek=await peekReply.json();
    await p.getByRole('heading',{name:peek.state.rooms.find(r=>r.id===target).name,exact:true}).waitFor();
    assert.ok(!(await ids()).some(x=>x.startsWith('traverse-')));
    const dir=peek.state.actions.find(a=>a.command===command).direction;
    await loc('[data-command="'+command+'"]').click();
    await p.waitForFunction(d=>effects.some(x=>x.id==='traverse-'+d),dir);await settled();
    const after=await world();assert.equal(after.revision,peek.revision+1);
    assert.equal(after.state.agents.find(a=>a.id===after.state.active).room,target);
    assert.equal(after.state.turn,entry.state.turn);
    assert.deepEqual(errors,[]);console.log(width+'×'+height+' new/random and same-seed repeat, mouse-only controls, menu motion, dark chart registration, OS motion preferences and traversal passed');
  }finally{await ctx.close()}
}
(async()=>{const b=await chromium.launch();try{for(const [w,h] of [[1440,900],[390,844]])await run(b,w,h)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
