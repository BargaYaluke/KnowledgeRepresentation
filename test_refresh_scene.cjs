// Hold the save response and WebP independently. Use a fresh browser identity.
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.ABYSS_URL||'http://127.0.0.1:8042/';
const latch=()=>{let open;const done=new Promise(r=>open=r);return {done,open}};
const frames=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
(async()=>{
  const browser=await chromium.launch();
  try{
    const ctx=await browser.newContext({reducedMotion:'reduce'}),p=await ctx.newPage();
    const request=async(kind,data)=>{
      const url=new URL('/api/'+kind,base).href;
      const r=data?await ctx.request.post(url,{data}):await ctx.request.get(url);
      assert.equal(r.status(),200);return r.json();
    };
    const first=await request('state'),hq=await request('start',{mode:'open',seed:2576,revision:first.revision});
    const dock=await request('action',{command:'deploy_intel',revision:hq.revision});
    assert.equal(dock.state.agents.find(a=>a.id===dock.state.active).room,'dock');
    await p.addInitScript(()=>{
      if(sessionStorage.getItem('heist.screen')===null){
        for(const [key,value] of Object.entries({screen:'game',storyTitle15:true,continueOld15:true}))
          sessionStorage.setItem('heist.'+key,JSON.stringify(value));
      }
      window.refreshTrace={title:false,game:false,back:[]};
      const original=CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage=function(source,...rest){
        if(this.canvas.id==='room-backdrop')refreshTrace.back.push(source.tagName==='IMG'?new URL(source.src).pathname:'fallback');
        return original.call(this,source,...rest);
      };
      const observe=()=>{
        for(const id of ['title','game']){
          const e=document.getElementById(id);
          if(e&&!e.hidden&&e.getClientRects().length)refreshTrace[id]=true;
        }
        requestAnimationFrame(observe);
      };
      requestAnimationFrame(observe);
    });
    let apiGate=latch(),apiStarted=latch(),artGate=latch(),artStarted=latch(),apiFail=false,artFail=false,artRequests=0;
    const errors=[],writes=[];
    p.on('request',r=>{if(r.method()==='POST')writes.push(r.url())});
    p.on('pageerror',e=>errors.push(String(e)));
    await p.route('**/api/state',async r=>{
      apiStarted.open();await apiGate.done;
      if(apiFail){apiFail=false;await r.abort('connectionfailed')}else await r.continue();
    });
    await p.route('**/assets/dock-slipway.webp',async r=>{
      artRequests++;artStarted.open();await artGate.done;
      if(artFail)await r.fulfill({status:404,body:''});else await r.continue();
    });
    async function waiting(){
      await frames(p);assert.ok(await p.locator('#boot-status').isVisible());
      assert.deepEqual(await p.evaluate(()=>refreshTrace),{title:false,game:false,back:[]});
    }
    await p.goto(base,{waitUntil:'domcontentloaded'});await apiStarted.done;await waiting();
    apiGate.open();await artStarted.done;await waiting();
    artGate.open();await p.locator('#room-vista [data-door]:visible').first().waitFor();await frames(p);
    const firstArt=await p.evaluate(()=>refreshTrace);
    assert.equal(firstArt.title,false);assert.equal(firstArt.game,true);
    assert.ok(firstArt.back.length>0&&firstArt.back.every(k=>k.endsWith('/dock-slipway.webp')));
    // Reuse a decoded image without another room request.
    if(await p.locator('#overlay[open]').count())await p.locator('#close').click();
    await p.locator('#toggle-map').click();await p.locator('[data-chart-back]').click();
    assert.equal(artRequests,1);
    // A connection failure leaves a usable retry button, then restores the
    // saved room. A real missing asset permits the offline illustration.
    apiFail=true;artFail=true;
    await p.reload({waitUntil:'domcontentloaded'});await p.locator('#reconnect:visible').waitFor();await waiting();
    await p.locator('#reconnect').click();await p.locator('#room-vista [data-door]:visible').first().waitFor();await frames(p);
    assert.deepEqual(await p.evaluate(()=>[refreshTrace.title,refreshTrace.game,refreshTrace.back[0]]),[false,true,'fallback']);
    // The same active save can instead reopen the cover or chart. Neither
    // should fetch the Dock illustration just to hide it.
    const before=artRequests;
    await p.evaluate(()=>sessionStorage.setItem('heist.screen','"title"'));
    await p.reload();await p.locator('#title:visible').waitFor();await frames(p);
    assert.deepEqual(await p.evaluate(()=>refreshTrace),{title:true,game:false,back:[]});
    await p.evaluate(()=>{sessionStorage.setItem('heist.screen','"game"');sessionStorage.setItem('heist.vista','false')});
    await p.reload();await p.locator('#map-box:visible').waitFor();await frames(p);
    assert.deepEqual(await p.evaluate(()=>refreshTrace),{title:false,game:true,back:[]});
    assert.equal(artRequests,before);
    artFail=false;await p.locator('[data-chart-back]').click();await p.locator('#room-vista [data-door]:visible').first().waitFor();
    assert.equal(await p.evaluate(()=>refreshTrace.back[0]),'/assets/dock-slipway.webp');
    assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
    assert.equal((await request('state')).revision,dock.revision);
    console.log('Refresh: delayed save and image, real art on first field frame, cached chart return, reconnect, missing-art fallback, title and chart restoration passed.');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
