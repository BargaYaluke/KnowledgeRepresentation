/* Compare the *painted* deck baseline to the viewport, including the floor behind
   the HUD. --record-only allows measurements against a separately running v9
   archive without making the new composition limits part of its contract.
   ABYSS_URL selects the site. Each run uses its own temporary browser identity. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const record=process.argv.includes('--record-only'),base=process.env.ABYSS_URL||'http://127.0.0.1:8042/',
  output=process.env.ABYSS_SCREENSHOTS,version=record?'v9':'v13';
const sizes=[[2559,1390,'wide'],[1440,900,'desktop'],[1280,720],[768,1024],[430,932],[390,844,'mobile'],[320,680],[844,390],[650,350]];
const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
(async()=>{
  if(output)fs.mkdirSync(output,{recursive:true});
  const browser=await chromium.launch();
  try{
    const ctx=await browser.newContext({viewport:{width:sizes[0][0],height:sizes[0][1]},reducedMotion:'reduce'});
    // Intercept the documented painter entry, not private state or a duplicate
    // implementation of the camera formula. Existing painting proceeds normally.
    await ctx.addInitScript(()=>{
      let published;
      Object.defineProperty(window,'StationInteriors',{configurable:true,get:()=>published,set(value){
        published={...value,paint(...args){
          const out=value.paint(...args),{w,h,deck,top,end}=args[1];
          window.__renderedCutaway={w,h,deck,top,end,id:args[2].id};return out;
        }};
      }});
    });
    const page=await ctx.newPage(),errors=[],posts=[];
    page.on('pageerror',e=>errors.push(String(e)));page.on('request',r=>{if(r.method()==='POST')posts.push(r.url())});
    await page.goto(base);await page.locator('#start:enabled').waitFor();if(record){await page.locator('#title-settings').click();await page.getByRole('button',{name:'新开行动'}).click();await page.locator('#seed').fill('2576');await page.getByRole('button',{name:'确认重新开始'}).click()}
    else await require('./browser_test_seed.cjs').seededStart(page,2576);
    await page.locator('[data-command="deploy_intel"]:visible').click();
    await page.locator('#overlay[data-view=dispatch][open]').waitFor();await page.locator('#close').click();
    await page.locator('#room-vista [data-door]:visible').first().waitFor();await page.evaluate(()=>document.fonts.ready);
    if(!record)assert.ok(await page.evaluate(()=>StationInteriors.ready('dock')),'capture the decoded dock art');
    const world=async()=>(await ctx.request.get(new URL('api/state',base).href)).json();
    const start=await world(),writes=posts.length;
    for(const [width,height,key] of sizes){
      await page.setViewportSize({width,height});await page.evaluate(frame);
      const metrics=await page.evaluate(()=>{
        const g=window.__renderedCutaway,glass=document.querySelector('#field-glass').getBoundingClientRect(),canvas=document.querySelector('#room-backdrop'),b=canvas.getBoundingClientRect();
        if(!g||g.id!=='dock'||canvas.width!==g.w||canvas.height!==g.h)throw Error('Did not observe current dock painter');
        const deckY=b.top+b.height*g.deck/g.h,frontage=(glass.bottom-deckY)/glass.height;
        const blocked=[],squeezed=[],crowded=[],signFonts=[];
        const upperHUD=Array.from(document.querySelectorAll('.scene-location,.field-readouts')).map(n=>n.getBoundingClientRect());
        const topCentre=document.elementFromPoint(glass.left+glass.width*.5,glass.top+2);
        for(const e of document.querySelectorAll('#room-vista button.scene-hit,#toggle-map,#end-turn,#agents button,#open-intel,#field-menu')){
          const r=e.getBoundingClientRect();if(!r.width||!r.height)continue;
          const target=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
          if(!e.contains(target))blocked.push((e.title||e.id||e.getAttribute('aria-label'))+' ← '+(target?.closest('button')?.title||target?.id||target?.tagName));
          if(e.classList.contains('scene-door')){
            // A door center can stay clickable even if a HUD corner covers most
            // of the handle. Check nine points spanning its inner touch target.
            const marker=e.querySelector('.scene-marker');
            const dir=e.dataset.dir,word={n:'北',e:'东',s:'南',w:'西'}[dir];
            if(marker){
              const walker=document.createTreeWalker(marker,NodeFilter.SHOW_TEXT);let n;
              while((n=walker.nextNode()))if(n.textContent.includes(word))signFonts.push(parseFloat(getComputedStyle(n.parentElement).fontSize));
            }
            if(upperHUD.some(b=>b.width&&b.height&&Math.min(b.right,r.right)-Math.max(b.left,r.left)>1&&Math.min(b.bottom,r.bottom)-Math.max(b.top,r.top)>1))crowded.push(dir+' overlaps a top instrument');
            let hits=0;
            for(const dx of [-12,0,12])for(const dy of [-12,0,12]){
              if(e.contains(document.elementFromPoint(r.left+r.width/2+dx,r.top+r.height/2+dy)))hits++;
            }
            if(hits<8)crowded.push(e.getAttribute('aria-label')+' '+hits+'/9');
          }
          if(e.matches('.scene-hit')&&(r.width<43.9||r.height<43.9||r.left<-.5||r.right>innerWidth+.5||r.top<-.5||r.bottom>innerHeight+.5))squeezed.push(e.getAttribute('aria-label'));
        }
        return {origin:g.top,topCentreInScene:document.querySelector('#room-vista').contains(topCentre),topGroups:upperHUD.length,signFonts,floorPercent:+(100*frontage).toFixed(1),deckY:Math.round(deckY),height:Math.round(glass.height),blocked,squeezed,crowded,overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth)};
      });
      console.log(JSON.stringify({width,height,...metrics}));
      if(!record){
        assert.equal(metrics.origin,0,'station wall must extend all the way to the top');
        assert.ok(metrics.topCentreInScene,'the top center must belong to the room, free of a full-width HUD');
        assert.equal(metrics.topGroups,2,'location and instruments must be separate overlays');
        assert.ok(metrics.signFonts.length>=2&&metrics.signFonts.every(n=>n>=20),'all available directions must be readable at rest');
        // On portrait and short landscape devices keep a little space for touch controls.
        assert.ok(metrics.floorPercent<=(width>=1000?20:height>width?27:29),'floor occupies too much of '+width+'×'+height+' field');
        assert.ok(metrics.floorPercent>0);assert.deepEqual(metrics.blocked,[],'overlapping field controls');
        assert.deepEqual(metrics.crowded,[],'an instrument overlaps a door handle');
        assert.deepEqual(metrics.squeezed,[],'clipped or undersized scene targets');assert.equal(metrics.overflow,0);
      }
      if(key&&output)await page.screenshot({path:path.join(output,'field-'+version+(key==='desktop'?'':'-'+key)+'.png')});
    }
    if(!record){
      // A real dock scene running ambient effects must leave the server inert.
      await page.setViewportSize({width:1440,height:900});await page.emulateMedia({reducedMotion:'no-preference'});
      for(const [width,height] of [[1440,900],[390,844]]){
        await page.setViewportSize({width,height});await page.evaluate(frame);
        const moving=await page.evaluate(async()=>{
          const fg=document.querySelector('#room-crew'),before=fg.toDataURL();
          await new Promise(resolve=>setTimeout(resolve,500));return fg.toDataURL()!==before;
        });
        assert.ok(moving,'a live dock should have on-screen motion at '+width+'×'+height);
      }
    }
    assert.deepEqual(await world(),start,'resizing and passive presentation cannot mutate the server state');
    assert.equal(posts.length,writes);assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
