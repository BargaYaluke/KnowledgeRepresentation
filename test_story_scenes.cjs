/* Read-only presentation test. The harness serves the actual shipped files
 * from memory; it has no access to a player's session or campaign API. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.join(__dirname,'web','assets'),docs=process.env.ABYSS_SCREENSHOTS;
const base='http://story.invalid/',host=new URL(base).host;
const html=`<!doctype html><html lang="zh-CN"><meta name=viewport content="width=device-width,initial-scale=1">
<link rel=stylesheet href="/heist-ui.css"><link rel=stylesheet href="/story-scenes.css"><body>
<button id=host>行动现场</button><script src="/story-scenes.js"></script></body></html>`;
async function visit(browser,width,height,reduce){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:reduce?'reduce':'no-preference'});
  const p=await ctx.newPage(),errors=[],assets=[];
  try{
    p.setDefaultTimeout(6000);p.on('pageerror',e=>errors.push(String(e)));
    await p.route('**/*',r=>{
      const u=new URL(r.request().url());assert.equal(u.host,host);assert.equal(r.request().method(),'GET');
      if(u.pathname==='/')return r.fulfill({contentType:'text/html; charset=utf-8',body:html});
      const name=path.basename(u.pathname);
      if(name==='favicon.ico')return r.fulfill({status:204,body:''});
      const type={'.css':'text/css','.js':'text/javascript','.webp':'image/webp','.woff2':'font/woff2'}[path.extname(name)];
      assert.ok(type);assets.push(name);
      return r.fulfill({contentType:type,body:fs.readFileSync(path.join(root,name))});
    });
    await p.goto(base);await p.locator('#host').focus();
    const modal=p.locator('#story-scenes[open]'),next=p.locator('[data-story-next]'),skip=p.locator('[data-story-skip]');
    const startTalk=sequence=>p.evaluate(s=>{window.result=null;StoryScenes.dialogue(s).then(r=>window.result=r)},sequence);
    const startAct=n=>p.evaluate(i=>{window.result=null;StoryScenes.act(i).then(r=>window.result=r)},n);
    const shot=async name=>{if(docs){fs.mkdirSync(docs,{recursive:true});await p.screenshot({path:path.join(docs,name)})}};
    async function measure(){
      const m=await modal.evaluate(el=>{
        const rect=n=>n.getBoundingClientRect(),a=rect(el.querySelector('.story-image')),buttons=[...el.querySelectorAll('button')];
        return {w:el.scrollWidth,h:el.scrollHeight,view:[innerWidth,innerHeight],art:a.height,
          clipped:buttons.some(b=>{const r=rect(b);return r.left<0||r.right>innerWidth+1||r.bottom>innerHeight+1||r.top<0||r.height<43}),
          captionClip:rect(el.querySelector('.story-caption')).bottom>innerHeight+1,
          cover:document.elementFromPoint(5,5)?.closest('#story-scenes')===el
        };
      });
      assert.ok(m.w<=m.view[0]+1&&m.h<=m.view[1]+1&&!m.clipped&&!m.captionClip&&m.cover,JSON.stringify(m));
      assert.ok(m.art>=52);
    }
    for(const [seq,len] of [['intro',3],['return',2]]){
      await startTalk(seq);await modal.waitFor();assert.equal(await modal.getAttribute('data-story-sequence'),seq);
      for(let i=1;i<=len;i++){
        assert.equal(await modal.getAttribute('data-story-page'),String(i));
        await p.locator('.story-image img').evaluate(im=>im.decode());
        assert.ok(await p.locator('.story-image img').evaluate(im=>im.naturalWidth===480&&im.naturalHeight===188));
        await measure();
        // Excerpts can be read at any speed, even in reduced-motion mode.
        if(seq==='intro'&&i===1)assert.match(await modal.innerText(),/DNA.*黑匣子/s);
        if(seq==='intro'&&i===2)assert.match(await modal.innerText(),/设施目录.*测绘站.*档案终端舱/);
        if(seq==='return'&&i===2)assert.match(await modal.innerText(),/核心程序.*摧毁中枢.*DNA/s);
        if((width===1440||width===390)&&(i===1&&seq==='intro'||i===2&&seq==='return'))await shot('reel-'+seq+'-v15'+(width<500?'-mobile':'')+'.png');
        await next.click();
      }
      await p.waitForFunction(()=>window.result==='completed');await modal.waitFor({state:'hidden'});
      assert.equal(await p.locator('#host').evaluate(e=>document.activeElement===e),true);
    }
    await startTalk('intro');await skip.click();await p.waitForFunction(()=>window.result==='skipped');
    const start=Date.now();await startAct(1);await modal.waitFor();
    assert.equal(await modal.getAttribute('data-act'),'1');
    assert.equal(await modal.locator('.story-act-title').innerText(),'在档案终端舱内取回设施目录');
    assert.equal(await modal.locator('button').count(),0);
    assert.ok(await modal.evaluate(d=>getComputedStyle(d).backgroundColor==='rgb(0, 0, 0)'));
    await p.keyboard.press('Escape');await modal.click({position:{x:8,y:8}});assert.equal(await modal.count(),1);
    await p.waitForFunction(()=>window.result==='completed');const elapsed=Date.now()-start;
    assert.ok(elapsed>=2960&&elapsed<5900,'Act elapsed '+elapsed);
    for(const [i,text] of [[2,'第二幕'],[3,'第三幕'],[4,'最终幕']]){
      await startAct(i);assert.ok((await modal.innerText()).includes(text));await p.evaluate(()=>StoryScenes.abort());
      assert.equal(await p.evaluate(()=>window.result),'aborted');
    }
    assert.equal(await p.evaluate(()=>StoryScenes.busy),false);
    assert.deepEqual(errors,[]);assert.ok(assets.filter(s=>s.endsWith('webp')).length>=5);
    console.log(width+'x'+height+' '+(reduce?'reduced':'normal')+' five panels, skip, focus, four acts, occupied frame '+elapsed+' ms');
  }finally{await ctx.close()}
}
(async()=>{const b=await chromium.launch();try{
  await Promise.all([[1440,900,false],[390,844,true],[320,568,true],[844,390,false]].map(v=>visit(b,...v)));
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
