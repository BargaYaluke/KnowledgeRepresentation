/* Regression for a baked-in blue strip above the walkable deck. Inspect the
   real, decoded scene buffer, independent of actors, HUD and static DOM sizing.
   ABYSS_DECK_SAMPLE optionally writes one relay-room screenshot for inspection. */
'use strict';
const project=require('./project_paths.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const browser=await chromium.launch();
 try{
   const page=await browser.newPage();
   await page.route('http://deck.test/**',route=>{
     const url=new URL(route.request().url());
     if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!DOCTYPE html><style>*{box-sizing:border-box}body{margin:0}#room{position:relative;width:100vw;height:100vh}canvas{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated}</style><main id="room"><canvas id="back"></canvas><canvas id="crew"></canvas></main>'});
     if(!/^\/assets\/[\w.-]+$/.test(url.pathname))return route.fulfill({status:404,body:''});
     return route.fulfill({path:project.asset(path.basename(url.pathname))});
   });
   await page.goto('http://deck.test/');
   const scripts=[...fs.readFileSync(path.join(project.web,'heist.html'),'utf8').matchAll(/<script\b[^>]*?src="([^"]+)"/g)].map(m=>m[1]);
   for(const src of scripts){if(src.includes('heist-ui.js'))break;await page.addScriptTag({url:src})}
   await page.evaluate(async()=>{
     const plates=StationInteriors;
     if(!(await Promise.all(plates.ids.map(k=>plates.ready(k)))).every(Boolean))throw Error('Could not load every room plate');
     window.StationInteriors={...plates,paint(c,g,...args){window.currentDeck=g.deck;return plates.paint(c,g,...args)}};
     const back=document.querySelector('#back'),room=HeistRoom.attach(document.querySelector('#room'),back,document.querySelector('#crew'),{});
     window.showRoom=id=>room.draw({seed:42,agents:[{id:'lin',room:id,status:'active',name:'林澈'}],active:'lin',
       rooms:[{id,x:0,y:0,name:id,kind:'room',hasCover:false}],links:[],enemies:[],floor:[],actions:[]},false);
     window.flatRows=()=>{
       // Count consecutive, near-uniform dark blue rows immediately touching
       // the deck. The artwork may have dark areas or metal seams naturally.
       const w=back.width,y=currentDeck,px=back.getContext('2d').getImageData(0,0,w,y).data;
       let n=0;
       for(let j=y-1;j>=0;j--){
         const values=[];
         for(let i=0;i<w;i+=2){const k=(j*w+i)*4;values.push((px[k]+2*px[k+1]+px[k+2])/4)}
         values.sort((a,b)=>a-b);
         if(values[Math.floor(values.length*.9)]-values[Math.floor(values.length*.1)]>6)break;
         n++;
       }
       return n/y;
     };
   });
   const issues=[];
   for(const [width,height] of [[2559,1390],[1440,900],[844,390],[390,844],[320,680]]){
     await page.setViewportSize({width,height});
     const results=await page.evaluate(()=>StationInteriors.ids.map(id=>{
       showRoom(id);return {id,ratio:flatRows()};
     }));
     for(const {id,ratio} of results)if(ratio>.025)issues.push(width+'×'+height+' '+id+' '+(ratio*100).toFixed(1)+'%');
     if(process.env.ABYSS_DECK_SAMPLE&&width===1440){
       await page.evaluate(()=>showRoom('relay'));
       await page.locator('#back').screenshot({path:process.env.ABYSS_DECK_SAMPLE});
     }
   }
   assert.deepEqual(issues,[],'flat rows between the room artwork and foreground deck (as % of wall height)');
   console.log('15 decoded rooms × 5 viewport sizes: no blue strip above the deck.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
