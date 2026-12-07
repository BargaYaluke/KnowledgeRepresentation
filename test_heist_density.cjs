/* Measure the composed scene and hit-test the controls in the actual viewport. */
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {join}=require('node:path');
const folder=process.env.ABYSS_SCREENSHOTS;
if(folder)require('node:fs').mkdirSync(folder,{recursive:true});
const url=process.env.ABYSS_URL||'http://127.0.0.1:8042/';
async function metrics(browser,width,height){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});
  try{
    const page=await ctx.newPage();await page.goto(url);await page.locator('#start:enabled').waitFor();
    await require('./browser_test_seed.cjs').seededStart(page,2576);
    await page.locator('[data-command="deploy_intel"]:visible').click();
    await page.locator('#overlay[data-view=dispatch][open]').waitFor();await page.locator('#close').click();
    await page.locator('#room-vista [data-door]:visible').first().waitFor();
    await page.evaluate(()=>Promise.all([document.fonts.ready,StationInteriors.ready('dock')]));
    const data=await page.evaluate(()=>{
      const rect=e=>e.getBoundingClientRect(),displayed=e=>{const r=rect(e);return r.width&&r.height&&getComputedStyle(e).visibility==='visible'};
      const inView=e=>{const r=rect(e);return displayed(e)&&r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1};
      const board=document.querySelector('#room-backdrop'),frame=document.querySelector('#field-glass');
      const a=rect(board),b=rect(frame),w=Math.max(0,Math.min(innerWidth,a.right,b.right)-Math.max(0,a.left,b.left)),
            h=Math.max(0,Math.min(innerHeight,a.bottom,b.bottom)-Math.max(0,a.top,b.top));
      const game=document.querySelector('#game'),buttons=[...game.querySelectorAll('button')].filter(displayed);
      const hud=[...document.querySelectorAll('#toggle-map,#end-turn,#agents button,#field-menu,#open-intel')];
      const unreachable=hud.filter(e=>{
        const m=rect(e),center=document.elementFromPoint(m.x+m.width/2,m.y+m.height/2);
        return !frame.contains(e)||!inView(e)||m.left<b.left-1||m.right>b.right+1||m.top<b.top-1||
              m.bottom>b.bottom+1||!center||!e.contains(center);
      }).map(e=>e.id||e.getAttribute('aria-label'));
      const miniature=document.querySelector('#toggle-map');
      const miniText=(miniature.innerText+' '+[...miniature.querySelectorAll('svg text')].map(n=>n.textContent).join('')).trim();
      const pixels=board.getContext('2d').getImageData(0,0,board.width,board.height),tones=new Set();
      for(let i=0;i<pixels.data.length;i+=4*97)tones.add(pixels.data.slice(i,i+4).join(','));
      return {width:innerWidth,height:innerHeight,miniText,miniLabel:miniature.getAttribute('aria-label'),visibleScenePercent:+(100*w*h/(innerWidth*innerHeight)).toFixed(1),
        fieldTextCharacters:game.innerText.replace(/\s/g,'').length,allVisibleFieldButtons:buttons.length,
        paintedColors:tones.size,openDoors:document.querySelectorAll('#room-vista [data-door]').length,
        visibleGoals:document.querySelectorAll('#objectives [data-goal]').length,
        minimapWidth:Math.round(rect(document.querySelector('#toggle-map')).width),unreachable,
        horizontalOverflow:Math.max(0,document.documentElement.scrollWidth-innerWidth)};
    });
    console.log(JSON.stringify(data));
    assert.ok(data.visibleScenePercent>=61,'visible room must occupy at least 61% of viewport');
    assert.ok(data.paintedColors>18,'actual background canvas must contain scenery');
    assert.equal(data.miniText,'','the minimap must have no visible caption, shortcut text or labels');
    assert.match(data.miniLabel,/舱图|地图|船图/,'the map icon still needs an accessible name');
    assert.deepEqual(data.unreachable,[],'HUD controls must be inside the glass, unclipped and clickable');
    assert.ok(data.minimapWidth>(width>900?135:96),'the minimap must be wider than the prior separate console');
    assert.ok(data.openDoors>=2&&data.visibleGoals===1,'the opening scene should disclose only the first required objective');
    assert.equal(data.horizontalOverflow,0);
    if(folder&&[1440,390].includes(width))await page.screenshot({path:join(folder,width===1440?'field-v13.png':'field-v13-mobile.png')});
  }finally{await ctx.close()}
}
(async()=>{const b=await chromium.launch();try{
  for(const [w,h] of [[1440,900],[1280,720],[768,1024],[390,844],[320,680]])await metrics(b,w,h);
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
