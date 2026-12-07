/* Exercise production chart projection and transition geometry without a
   planner process. The fixture intentionally includes stale/unknown reports
   that must never appear as live patrol locations. */
'use strict';
const project=require('./project_paths.cjs');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const output=process.env.ABYSS_SCREENSHOTS;
(async()=>{
 const browser=await chromium.launch();
 try{
  for(const [width,height] of [[1440,900],[390,844],[320,680],[660,345]]){
   const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
   await page.setContent('<html lang="zh-CN"><meta charset=utf-8><style>body{margin:0;background:#163b44}*{box-sizing:border-box} [hidden]{display:none!important}#field-glass{width:100vw;height:100vh;position:relative}#map-box{position:absolute!important;inset:0}#toggle-map{position:absolute!important;bottom:13px;left:14px}#room-vista{position:absolute;inset:0}</style><section id="field-glass"><section id="room-vista"></section><button class="field-map-key" id="toggle-map"><svg id="mini-chart" viewBox="0 0 200 122"></svg></button><section hidden id="map-box"><canvas id="board"></canvas><div id="room-targets"></div></section></section><dialog id="overlay"></dialog>');
   for(const style of ['chart-board.css','mini-chart.css','field-motion.css'])await page.addStyleTag({path:project.asset(style)});
   for(const src of ['heist-board.js','mini-chart.js','field-motion.js'])await page.addScriptTag({path:project.asset(src)});
   await page.evaluate(()=>{
    const $=id=>document.getElementById(id),field=$('field-glass'),map=$('map-box'),mini=$('toggle-map');
    const room=(id,name,x,y,extra={})=>({id,name,x,y,known:true,visited:true,liveVision:true,...extra});
    const enemy=(id,room,disabled=0)=>({id,room,disabled,name:id==='drone'?'侦察机':id==='reserve'?'增援巡卫':'巡卫'});
    const s={active:'lin',rooms:[room('dock','对接舱',0,0),room('relay','继电间',1,0,{visited:false}),room('mess','旧餐厅',2,0,{liveVision:false}),
     room('cable','电缆夹层',0,1),room('control','控制室',1,1),room('sonar','听音舱',2,1),room('ballast','压载间',2,-1),
     room('hidden','不可透露',3,-1,{known:false,visited:false,liveVision:false})],agents:[{id:'lin',name:'林澈',status:'active',room:'dock'},{id:'qiao',name:'乔安',status:'active',room:'sonar'}],
     links:[['dock','relay'],['relay','mess'],['dock','cable'],['cable','control'],['control','sonar'],['mess','ballast'],['mess','sonar'],['ballast','hidden']].map(([from,to])=>({from,to,closed:from==='relay'})),
     enemies:[enemy('guard','relay'),enemy('reserve','cable'),enemy('drone','ballast'),enemy('guard','sonar',2),enemy('guard','mess'),enemy('guard','hidden')]};
    let open=false;
    const motion=FieldMotion.attach({field,map,mini,room:$('room-vista'),dialog:$('overlay'),enabled:()=>true});
    const apply=()=>{const moving=field.hasAttribute('data-chart-motion');map.hidden=!open&&!moving;map.inert=!open;mini.hidden=open&&!moving;board.update(s);drawMiniChart($('mini-chart'),s)};
    const lens=want=>{open=want;motion.chartTo(!want,apply,apply)};
    const board=HeistBoard.attach($('board'),$('room-targets'),()=>lens(false));mini.onclick=()=>lens(true);
    window.registered=[];const animate=Element.prototype.animate;
    Element.prototype.animate=function(...args){const a=animate.apply(this,args);queueMicrotask(()=>{if(a.id)registered.push([a.id,a.effect.getKeyframes()])});return a};
    window.step=()=>{s.enemies=[enemy('drone','ballast')];apply()};
    apply();
   });
   await page.locator('#toggle-map').click();await page.waitForFunction(()=>!document.querySelector('[data-chart-motion]'));
   const result=await page.evaluate(()=>{
    const plot=document.querySelector('.chart-viewport'),canvas=document.querySelector('#board'),cc=canvas.getContext('2d');
    const rect=n=>n.getBoundingClientRect(),bottom=document.querySelector('.chart-legend'),legend=rect(bottom);
    const bad=[];for(const box of document.querySelectorAll('#room-targets [data-room]')){
     const r=rect(box);
     if(!r.width||r.top<rect(document.querySelector('.chart-back')).bottom||r.bottom>legend.top||r.left<0||r.right>innerWidth)bad.push(box.dataset.room);
    }
    const colors=cc.getImageData(0,0,canvas.width,canvas.height).data;
    let red=0;for(let p=0;p<colors.length;p+=4)if(colors[p]===255&&colors[p+1]===137&&colors[p+2]===125)red++;
    return {bad,red,guarded:[...document.querySelectorAll('[data-guarded]')].map(n=>n.dataset.room).sort(),
     mini:[...document.querySelectorAll('.plan-room.guarded')].map(n=>n.dataset.miniRoom).sort(),
     buttons:[...plot.querySelectorAll('button')].map(n=>n.innerText),title:!!plot.querySelector('header,h1,h2'),overflow:document.documentElement.scrollWidth>innerWidth,
     small:parseFloat(getComputedStyle(bottom).fontSize),dark:getComputedStyle(plot).backgroundColor,exposed:plot.innerText.includes('不可透露'),
     reg:registered.find(([id])=>id==='chart-register')?.[1][0].transform};
   });
   assert.deepEqual(result.guarded,['cable','relay']);assert.deepEqual(result.mini,result.guarded);
   assert.ok(result.red>=12);assert.deepEqual(result.bad,[]);assert.equal(result.overflow,false);
   assert.deepEqual(result.buttons,['返回实景']);assert.equal(result.title,false);assert.ok(!result.exposed);assert.ok(result.small>=14);
   assert.equal(result.dark,'rgb(12, 35, 42)');assert.ok(/^matrix\(/.test(result.reg)&&!result.reg.startsWith('matrix(1,'));
   await page.locator('[data-room=relay]').click({force:true});assert.ok(await page.locator('.chart-back').isVisible());
   if(output&&[1440,390].includes(width)){
    fs.mkdirSync(output,{recursive:true});await page.screenshot({path:path.join(output,'chart-patrol-v13'+(width===390?'-mobile':'')+'.png')});
   }
   await page.evaluate(()=>step());assert.equal(await page.locator('[data-guarded],.plan-room.guarded').count(),0);
   await page.locator('.chart-back').click();await page.locator('#map-box').waitFor({state:'hidden'});
   await page.emulateMedia({reducedMotion:'reduce'});
   const count=await page.evaluate(()=>registered.length);
   await page.locator('#toggle-map').click();await page.locator('.chart-back').click();
   assert.equal(await page.evaluate(()=>registered.length),count);console.log(width+'×'+height+' dark chart, fog, patrol, click, registration and reduced motion passed');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
