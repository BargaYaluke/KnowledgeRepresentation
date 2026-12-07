/* Real integration projection: a patrol reaches a concealed diver, remains
   visible to the team, then is stunned. UI inspection itself is read-only. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const url=process.env.ABYSS_URL||'http://127.0.0.1:8042/',shots=process.env.ABYSS_SCREENSHOTS,frames=process.env.ABYSS_CHART_FRAMES;
(async()=>{
 const browser=await chromium.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
  const read=async()=>(await(await ctx.request.get(new URL('api/state',url).href)).json());
  const post=async(api,data)=>{const r=await ctx.request.post(new URL('api/'+api,url).href,{data});assert.ok(r.ok(),await r.text());return r.json()};
  let s=await read();s=await post('start',{mode:'open',revision:s.revision,seed:8});
  const action=async cmd=>{assert.ok(s.state.actions.some(a=>a.command===cmd),cmd);s=await post('action',{command:cmd,revision:s.revision})};
  for(const cmd of ['deploy_intel','peek:sonar','sneak:sonar','end_turn','switch:qiao'])await action(cmd);
  for(let n=0;n<3;n++){
   const peek=s.state.actions.find(a=>a.command.startsWith('peek:')&&!s.state.rooms.find(r=>r.id===a.target)?.known);if(!peek)break;await action(peek.command);
  }
  await action('switch:lin');assert.ok(s.state.enemies.some(e=>e.id==='guard'&&e.room==='sonar'&&e.disabled===0));
  const p=await ctx.newPage();p.setDefaultTimeout(6000);
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));
  if(frames)await p.addInitScript(()=>{
   // Sample the browser's original keyframes; do not substitute JS-drawn
   // screenshots or re-create a scene for the optional playback preview.
   const animate=Element.prototype.animate;
   Element.prototype.animate=function(...args){
    const a=animate.apply(this,args);if(window.captureChart&&this.closest('#map-box')){a.pause();window.chartTracks.push(a)}return a;
   };
  });
  await p.goto(url,{waitUntil:'domcontentloaded',timeout:30000});await p.locator('#start:visible:enabled').click();
  const close=p.locator('#close');await p.locator('#overlay[open][data-view=dispatch]').waitFor();await close.click();
  await p.locator('#overlay').waitFor({state:'hidden'});await p.locator('#toggle-map:visible').waitFor();
  await p.evaluate(()=>document.fonts.ready);
  const visible=()=>p.waitForFunction(()=>!document.querySelector('[data-chart-motion]'));
  const revision=(await read()).revision;
  for(const [w,h] of [[1440,900],[390,844]]){
   await p.setViewportSize({width:w,height:h});await p.locator('#toggle-map').click();await visible();
   assert.ok(await p.locator('[data-room=sonar][data-guarded=true]').isVisible());
   assert.ok(await p.locator('.chart-viewport [data-chart-back]').isVisible());
   if(shots){fs.mkdirSync(shots,{recursive:true});await p.screenshot({path:path.join(shots,'chart-v13'+(w===390?'-mobile':'')+'.png')})}
   await p.locator('[data-room=sonar]').click({force:true});assert.equal(await p.locator('#overlay[open]').count(),0);
   await p.locator('[data-chart-back]').click();await visible();assert.ok(await p.locator('#map-box').isHidden());
  }
  if(frames){
   fs.mkdirSync(frames,{recursive:true});await p.setViewportSize({width:940,height:620});await p.mouse.move(4,5);
   let index=0;const sample=async()=>p.screenshot({path:path.join(frames,String(index++).padStart(3,'0')+'.png')});
   const run=async(selector,times)=>{
    await p.evaluate(()=>{window.captureChart=true;window.chartTracks=[]});await p.locator(selector).click();await p.mouse.move(5,5);
    for(const ms of times){await p.evaluate(async ms=>{for(const a of window.chartTracks)a.currentTime=ms;await new Promise(r=>requestAnimationFrame(r))},ms);await sample()}
    await p.evaluate(()=>{window.captureChart=false;for(const a of window.chartTracks)a.finish()});await visible();
   };
   await sample();await run('#toggle-map',Array.from({length:14},(_,i)=>4+26*i));await sample();
   await run('[data-chart-back]',Array.from({length:10},(_,i)=>6+27*i));await sample();
  }
  assert.equal((await read()).revision,revision);assert.deepEqual(errors,[]);
  await action('stun');await p.reload({waitUntil:'domcontentloaded',timeout:30000});await p.locator('#toggle-map:visible').waitFor();await p.locator('#toggle-map').click();await visible();
  assert.equal(await p.locator('[data-room=sonar][data-guarded]').count(),0);
  console.log('Real seed 8: visible patrol outlined, offline patrol cleared. Native chart open/close and room inks use no actions.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
