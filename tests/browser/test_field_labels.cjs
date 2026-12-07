/* Verify the real relay, from its nameplate and from the painted switchgear.
   Each run gets its own browser identity. ABYSS_SCREENSHOTS optionally records
   the relay on desktop/mobile and a resting vs hovered nameplate comparison. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.ABYSS_URL||'http://127.0.0.1:8042/',shots=process.env.ABYSS_SCREENSHOTS;
(async()=>{
 const browser=await chromium.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  const get=async(route,data)=>{const url=new URL('api/'+route,base).href;
    const r=data?await ctx.request.post(url,{data}):await ctx.request.get(url);assert.equal(r.status(),200);return r.json()};
  let s=await get('state');s=await get('start',{mode:'open',seed:42,revision:s.revision});
  for(const command of ['deploy_intel','move:relay']){
    assert.ok(s.state.actions.some(a=>a.command===command));s=await get('action',{revision:s.revision,command});
  }
  const page=await ctx.newPage();await page.goto(base);
  await page.locator('#start:visible:enabled').click();const close=page.locator('#close');
  await page.locator('#overlay[open][data-view=dispatch]').waitFor();
  await close.click();await page.locator('#overlay').waitFor({state:'hidden'});
  const plate=page.locator('.scene-fixture[data-fixture=relay]');
  const field=page.locator('#room-vista');await plate.waitFor();await page.evaluate(()=>StationInteriors.ready('relay'));
  const frames=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  if(shots)fs.mkdirSync(shots,{recursive:true});
  const samples=[];
  for(const [width,height] of [[1440,900],[2559,1390],[768,1024],[650,350],[390,844],[320,680]]){
    await page.setViewportSize({width,height});await frames();
    const read=()=>plate.evaluate(e=>{const n=e.querySelector('.scene-name'),r=e.getBoundingClientRect(),w=n.getBoundingClientRect(),s=getComputedStyle(e);
      const a=e.closest('#room-vista').getBoundingClientRect();
      return {word:n.innerText,size:parseFloat(getComputedStyle(n).fontSize),inside:w.x>=r.x&&w.right<=r.right&&w.y>=r.y&&w.bottom<=r.bottom,tag:[r.x,r.y,r.width,r.height],
        art:[a.x+Number(e.dataset.artX),a.y+Number(e.dataset.artY)],edge:[s.outlineStyle,s.outlineColor],face:[s.backgroundColor,s.color]}});
    await page.mouse.move(2,2);await page.evaluate(()=>document.activeElement.blur());const idle=await read();
    assert.equal(idle.word,'继电器');assert.ok(idle.inside&&idle.size>=20&&idle.tag[3]>=44);
    assert.ok(idle.tag[2]<idle.size*4.25,'a three-character plate must hug its caption');
    if(shots&&[1440,390].includes(width))await page.screenshot({path:path.join(shots,width===1440?'relay-v12.png':'relay-v12-mobile.png')});
    const clip={x:Math.floor(idle.tag[0]-5),y:Math.floor(idle.tag[1]-5),width:Math.ceil(idle.tag[2]+10),height:Math.ceil(idle.tag[3]+10)};
    const before=shots&&width===1440?await page.screenshot({clip}):null;
    await plate.hover();const on=await read();
    for(const key of ['word','size','tag','face'])assert.deepEqual(on[key],idle[key]);assert.notDeepEqual(on.edge,idle.edge);
    if(before){
      const after=await page.screenshot({clip});
      const compare=await ctx.newPage();await compare.setViewportSize({width:480,height:130});
      await compare.setContent(`<style>*{box-sizing:border-box}body{margin:0;font:18px sans-serif;background:#102329;color:#e8e1cd}main{display:inline-flex;gap:20px;padding:12px}figure{margin:0}img{display:block}figcaption{font-size:14px;padding-top:6px}</style><main><figure><img src="data:image/png;base64,${before.toString('base64')}"><figcaption>常态</figcaption></figure><figure><img src="data:image/png;base64,${after.toString('base64')}"><figcaption>指向设备</figcaption></figure></main>`);
      await compare.locator('main').screenshot({path:path.join(shots,'equipment-label-v12.png')});await compare.close();
    }
    await plate.click();
    const siphon=page.locator('#overlay[open] [data-command=siphon]');await siphon.waitFor();
    assert.ok(await siphon.evaluate(n=>parseFloat(getComputedStyle(n).fontSize)>=17));await close.click();
    // Tap the painted relay itself, away from its button, with the same affordance.
    const [x,y]=idle.art;
    assert.ok(await field.evaluate((e,p)=>e.contains(document.elementFromPoint(...p))&&!document.elementFromPoint(...p).closest('button'),idle.art),'relay art must remain exposed');
    await page.mouse.click(x,y);await siphon.waitFor();await close.click();
    samples.push([width,height,idle.size,Math.round(idle.tag[2]),Math.round(idle.tag[3])]);
  }
  assert.equal((await get('state')).revision,s.revision,'looking at the full-size relay or plate must cost no action points');
  console.log(JSON.stringify({relay:samples}));await ctx.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
