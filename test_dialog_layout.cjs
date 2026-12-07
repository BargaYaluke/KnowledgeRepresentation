// Use a public Prolog field projection and an isolated read-only browser.
// No action or restart is posted to the player's running game.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.ABYSS_URL||'http://127.0.0.1:8042/';
const bundled=process.env.CONDA_PREFIX&&path.join(process.env.CONDA_PREFIX,'Library','swipl','bin','swipl.exe');
const swi=process.env.SWIPL||(bundled&&fs.existsSync(bundled)?bundled:'swipl');
const projection=JSON.parse(execFileSync(swi,['-q','-s','heist_campaign.pl','-g',
  'set_stream(current_output,encoding(utf8)),use_module(library(http/json)),heist_game:initial(42,_{mission:intel},W),heist_campaign:field_view(W,V),json_write_dict(current_output,V,[width(0)])','-t','halt'],{encoding:'utf8'}));
const journal=Array.from({length:65},(_,i)=>(i+1)+'　巡卫离开泵房。乔安取出电芯并与林澈会合。');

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
    await loc('[data-open=settings]').click();await measure('settings');
    await loc('[data-open=repeat]').click();await measure('restart');await close();
    await loc('#open-intel').click();await measure('intel');await close();
    await loc('#agents .selected').click();await measure('equipment');await close();
    await loc('[data-door]').first().click();await measure('room');await close();
    await menu('comms');const log=await measure('comms');assert.ok(log.scrollHeight>log.height);
    const copy=loc('#modal-copy');await copy.evaluate(n=>{n.scrollTop=n.scrollHeight});
    assert.ok(await copy.evaluate(n=>n.scrollTop>0));await close();
    await menu('comms');assert.equal(await copy.evaluate(n=>n.scrollTop),0,'reopened log retained its old offset');await close();
    assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
    if(width>=1100){
      assert.ok(sizes.comms[0]>sizes.equipment[0]&&sizes.equipment[0]>sizes.menu[0]);
      assert.ok(sizes.settings[0]<sizes.intel[0]&&sizes.room[0]<sizes.intel[0]);
      assert.ok(sizes.restart[1]+100<sizes.comms[1]);
    }
    console.log(width+'×'+height,JSON.stringify(sizes));
  }finally{await ctx.close()}
}
(async()=>{const b=await chromium.launch();try{
  for(const [w,h] of [[1440,900],[390,844],[320,568],[844,390]])await run(b,w,h);
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
