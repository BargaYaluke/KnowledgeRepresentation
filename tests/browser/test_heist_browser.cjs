// Exercise the actual controls in a saved open expedition. Only fixture
// installation uses POST /api/start; all gameplay, including deployment and
// extraction, goes through UI controls.
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {join}=require('node:path');
const {seededStart}=require('./browser_test_seed.cjs');
if(process.env.ABYSS_SCREENSHOTS)require('node:fs').mkdirSync(process.env.ABYSS_SCREENSHOTS,{recursive:true});
const docs=process.env.ABYSS_DOC_SHOTS;
if(docs)require('node:fs').mkdirSync(docs,{recursive:true});
const url=process.env.ABYSS_URL||'http://127.0.0.1:8042/';
const read=async ctx=>{const r=await ctx.request.get(new URL('api/state',url).href);assert.equal(r.status(),200);return r.json()};
const fixture=require('../fixtures/expedition-fixture.json');
const roomFor=(state,id)=>state.agents.find(a=>a.id===id);

async function run(browser,width,height,full){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',hasTouch:width<500});
  try{
    const p=await ctx.newPage();p.setDefaultTimeout(6000);const errors=[],writes=[];
    p.on('pageerror',e=>errors.push(String(e)));p.on('request',r=>{if(r.method()==='POST')writes.push(r.url())});
    p.on('response',r=>{if(r.url().startsWith(new URL('/assets/',url).href)&&r.status()>=400)errors.push('Asset '+r.status()+' '+r.url())});
    const loc=s=>p.locator(s);
    const shot=async name=>{if(process.env.ABYSS_SCREENSHOTS)await p.screenshot({path:join(process.env.ABYSS_SCREENSHOTS,'heist-'+width+'-'+name+'.png')})};
    const close=async()=>{if(await loc('#overlay[open]').count())await loc('#close').click()};
    const chartBack=async()=>{await loc('[data-chart-back]').click();await loc('#room-vista:visible').waitFor()};
    const expand=async()=>{await loc('#toggle-map').click();await loc('#board:visible').waitFor()};
    const panel=name=>loc('#overlay[open][data-view="'+name+'"]');
    const cmdButton=(command,parent=p)=>parent.locator('[data-command="'+command+'"]:visible').first();
    async function menu(item){
      await loc('#field-menu:visible,#hq-menu:visible').click();const d=panel('menu');await d.waitFor();
      if(item)await d.locator('[data-open="'+item+'"]').click();
    }
    async function reveal(command){
      if(command==='end_turn')return loc('#end-turn');
      // Route selection lives on the world itself. Opening the inspection
      // surface is free and choosing a listed command spends the actual AP.
      if(/^(move|peek|sneak|brace):/.test(command)){
        const picked=command.split(':')[1];
        if(await loc('#board:visible').count())await chartBack();
        await loc('#room-vista [data-door="'+picked+'"]:visible').click();
        return cmdButton(command,panel('room'));
      }
      if(await loc('#room-vista:visible').count()){
        if(command.startsWith('switch:')){
          const actor=loc('#agents [data-command="'+command+'"]:visible');
          if(await actor.count())return actor;
        }
        if(['hack','prepare_hack','remote_hack','install_core','rescue','extract','siphon','open_safe'].includes(command)){
          const fixture=loc('#room-vista [data-fixture]:visible');await fixture.click();
          return cmdButton(command,panel('room'));
        }
        if(command==='ambush'){
          await loc('#room-vista [data-cover]:visible').click();return cmdButton(command,panel('context'));
        }
        if(command==='stun'||command.startsWith('stun:')){
          const id=command.includes(':')?command.split(':')[1]:'guard';
          await loc('#room-vista [data-unit="'+id+'"]:visible').click();return cmdButton(command,panel('unit'));
        }
        if(command.startsWith('take:')){
          await loc('#room-vista [data-floor]:visible').click();return cmdButton(command,panel('context'));
        }
        if(command==='use_cell'){
          const current=(await read(ctx)).state;
          await loc('#agents .selected').click();await loc('[data-pack-item=cell]').first().click();return cmdButton(command,panel('equipment'));
        }
      }
      if(await loc('#hq:visible').count() && !await cmdButton(command).count() && await loc('#hq-actions details:not([open])').count())
        await loc('#hq-actions details:not([open]) summary').click();
      const visible=cmdButton(command);
      if(await visible.count())return visible;
      await menu();return cmdButton(command,panel('menu'));
    }
    async function cmd(command,key,fromRoom){
      if(process.env.ABYSS_TEST_TRACE)console.log(width,'click',command);
      if(!fromRoom)await close();
      const b=key?null:fromRoom?cmdButton(command,panel('room')):await reveal(command);
      // Register before the click to cover instant responses. Waiters are
      // short-lived so an inaccessible control produces an actionable failure.
      const click=async()=>{
        if(key)await p.keyboard.press(key);else await b.click();
        const confirm=loc('#overlay[open]:is([data-view=advance],[data-view=rewind],[data-view=extract])');
        if(await confirm.count())await confirm.locator('#modal-foot .gold').click();
        if(await panel('fatal').count())await panel('fatal').getByRole('button',{name:'仍然执行'}).click();
      };
      const [r]=await Promise.all([p.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/api/action'),{timeout:8500}),click()]);
      assert.equal(r.status(),200,command+' '+(r.status()===200?'':await r.text()));
      const v=await r.json();await p.waitForFunction(()=>!document.querySelector('#start').disabled);
      return v.state;
    }
    async function inspectMenu(){
      await loc('#field-menu').click();const d=panel('menu');await d.waitFor();
      assert.deepEqual(await d.locator('[data-open]').evaluateAll(ns=>ns.map(n=>n.dataset.open)),['background','home','fresh','repeat']);
      await close();
    }
    async function noOverflow(){assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'page overflows horizontally')}
    const chooseSeed=seed=>seededStart(p,seed);
    await p.goto(url,{waitUntil:'domcontentloaded',timeout:30000});await loc('#start:enabled').waitFor();
    const keyArt=await loc('.duel-keyart img').evaluate(async img=>{await img.decode();return img.currentSrc});
    assert.ok(keyArt.endsWith(width<height?'abyss-duel-portrait-v15.webp':'abyss-duel-v15.webp'));
    assert.equal(await loc('#start-label').innerText(),'开始游戏');assert.equal(await loc('#continue-old').count(),0);
    await shot('title');assert.equal(await loc('#title-brief').count(),0);assert.equal(writes.length,0);
    await chooseSeed(fixture.seed);await loc('#hq:visible').waitFor();await noOverflow();await shot('hq');
    await cmd('deploy_intel');await panel('dispatch').waitFor();await close();
    await loc('#room-vista:visible').waitFor();await noOverflow();await p.evaluate(()=>document.fonts.ready);await shot('room');
    assert.equal(await loc('#nav-action:visible,#open-operations:visible').count(),0,'movement and operations should not take separate panels');
    assert.equal(await loc('#log:visible').count(),0,'entire journal should not occupy the field');
    const entry=(await read(ctx)).state;
    const chartIDs=s=>s.rooms.map(r=>r.id).sort();
    const chartLinks=s=>s.links.map(l=>l.from+'/'+l.to).sort();
    const checkGoals=async(s)=>{
      if(!s.goals||s.phase==='briefing')return;
      const rows=await loc('#objectives [data-goal]').evaluateAll(ns=>ns.map(n=>({id:n.dataset.goal,kind:n.dataset.kind,status:n.dataset.status,done:n.classList.contains('complete')})));
      assert.deepEqual(rows,s.goals.map(({id,kind,status,done})=>({id,kind,status,done})));
    };
    await checkGoals(entry);assert.deepEqual(entry.goals.map(g=>g.id),['operation']);
    const mini=loc('#toggle-map');
    assert.match(await mini.getAttribute('aria-label'),/舱图|地图/);
    assert.equal((await mini.innerText()).trim(),'','only an illustrated face should open the tactical chart');
    assert.equal(await mini.getAttribute('aria-keyshortcuts'),null);
    assert.equal(await loc('#mini-chart title,#mini-chart text').count(),0,'no hover-only map title or visual legend text');
    assert.deepEqual((await loc('#mini-chart [data-mini-room]').evaluateAll(rs=>rs.map(n=>n.dataset.miniRoom))).sort(),chartIDs(entry));
    assert.equal(await loc('#goal-journal').count(),0);
    assert.match(await loc('#objectives').innerText(),/在档案终端舱内取回设施目录/);
    const sceneDoors=loc('#room-vista [data-door]:visible');
    if(full&&docs){
      const east=p.locator('.scene-door[data-dir="e"]'),r=await east.boundingBox();
      assert.ok(r);const x=Math.max(0,r.x-37),y=Math.max(0,r.y-18);
      const clip={x,y,width:Math.min(width-x,r.width+74),height:Math.min(height-y,r.height+36)};
      await p.mouse.move(width/2,height/2);const idle=await p.screenshot({clip});
      await east.hover();const hover=await p.screenshot({clip});await p.mouse.move(width/2,height/2);
      const plate=await ctx.newPage();
      try{
        const images=[['平时',idle],['鼠标悬停',hover]];
        await plate.setContent('<style>body{margin:0;background:#11252a;color:#d9e8db;font:14px "Microsoft YaHei",sans-serif}main{display:inline-flex;gap:10px;padding:10px}figure{margin:0}img{display:block}figcaption{padding-top:5px}</style><main>'+images.map(([label,data])=>'<figure><img src="data:image/png;base64,'+data.toString('base64')+'"><figcaption>'+label+'</figcaption></figure>').join('')+'</main>');
        await plate.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));await plate.locator('main').screenshot({path:join(docs,'door-v13.png')});
      }finally{await plate.close()}
    }
    const doorIds=await sceneDoors.evaluateAll(ns=>ns.map(n=>n.dataset.door).sort());
    assert.deepEqual(doorIds,entry.actions.filter(a=>a.command.startsWith('move:')).map(a=>a.target).sort());
    await sceneDoors.first().click();await panel('room').waitFor();assert.match(await loc('#modal-title').innerText(),/未勘察|未知/);await close();
    // Opening triggers both an immediate board update and a ResizeObserver
    // notification. Reading a label across that frame must keep the same node.
    // Sampling inside the click event avoids missing the first paint in CI.
    await p.evaluate(()=>document.querySelector('#toggle-map').addEventListener('click',()=>{
      const label=document.querySelector('#room-targets [data-room=dock]');
      window.__firstChartNodeStable=new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>
        resolve(!!label&&label.isConnected&&label.getBoundingClientRect().height>0))));
    },{once:true}));
    await expand();
    assert.equal(await p.evaluate(()=>window.__firstChartNodeStable),true,
      'labels should survive a duplicate refresh for the same chart and viewport');
    const box=await loc('#board').boundingBox();assert.ok(box.width>230&&box.height>105);
    await shot('field');await noOverflow();
    async function chartInert(ids){
      const snapshot=await read(ctx), before=writes.length;
      assert.deepEqual(await loc('#map-box button:not([disabled]),#map-box [tabindex="0"]').evaluateAll(ns=>ns.filter(n=>n.offsetWidth&&n.offsetHeight).map(n=>n.hasAttribute('data-chart-back'))),[true],'only the chart return control should accept focus');
      const hits=loc('#room-targets [data-room]');
      assert.deepEqual((await hits.evaluateAll(ns=>ns.map(n=>n.dataset.room))).sort(),chartIDs(snapshot.state));
      for(const id of ids){
        const label=loc('#room-targets [data-room="'+id+'"]');
        const r=await label.boundingBox();assert.ok(r&&r.height>0,'missing chart label '+id);
        const x=r.x+r.width/2,y=r.y+r.height/2;
        assert.ok(x>=0&&x<width&&y>=0&&y<height,'chart label must fit the viewport');
        if(width<500)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
        assert.equal(await loc('#overlay[open]').count(),0,'touching a chart symbol must not open a room');
        assert.equal(await loc('[data-chart-step],[data-chart-pin],[data-waypoint],#room-targets [aria-pressed=true]').count(),0);
        assert.ok(await loc('#board').isVisible());
      }
      // Field shortcuts also do nothing while readers have the schematic open.
      for(const key of ['w','a','s','d','2','i'])await p.keyboard.press(key);
      assert.equal(await loc('#overlay[open]').count(),0);
      assert.equal(writes.length,before,'reading the chart cannot send a POST');
      assert.deepEqual((await read(ctx)).state,snapshot.state);
    }
    await chartInert(['dock',entry.rooms.find(r=>!r.known).id]);
    await chartBack();await inspectMenu();
    await loc('#open-intel').click();await panel('intel').waitFor();await close();
    await loc('#agents .selected').click();await panel('equipment').waitFor();assert.ok(await loc('[data-pack-item]').count());await close();
    await menu('background');await loc('#story-scenes[open] [data-story-skip]').click();
    await loc('#story-scenes').waitFor({state:'hidden'});assert.ok(await panel('menu').isVisible());
    assert.equal(await loc('#overlay input').count(),0);await close();await noOverflow();
    assert.equal((await read(ctx)).state.turn,1);assert.equal(writes.length,1,'only deployment should write after the seeded fixture is installed');
    let final;
    const opening=fixture.opening.slice(1);
    for(const [i,c] of opening.entries()){
      final=await cmd(c);
      await checkGoals(final);
      if(i===0){
        assert.equal(roomFor(final,'lin').ap,2);const seen=final.rooms.find(r=>r.id==='ballast');
        assert.ok(seen.known&&!seen.visited);assert.deepEqual(chartIDs(final),chartIDs(entry));assert.deepEqual(chartLinks(final),chartLinks(entry));
        const mini=loc('#toggle-map');
    assert.match(await mini.getAttribute('aria-label'),/舱图|地图/);
    assert.equal((await mini.innerText()).trim(),'','only an illustrated face should open the tactical chart');
    assert.equal(await mini.getAttribute('aria-keyshortcuts'),null);
    assert.equal(await loc('#mini-chart title,#mini-chart text').count(),0,'no hover-only map title or visual legend text');
    assert.deepEqual((await loc('#mini-chart [data-mini-room]').evaluateAll(rs=>rs.map(n=>n.dataset.miniRoom))).sort(),chartIDs(entry));
        await close();await expand();await chartInert(['ballast']);await chartBack();
      }
      if(i===1){
        const entered=final.rooms.find(r=>r.id==='ballast');assert.ok(entered.visited);
        assert.ok(chartLinks(final).length>chartLinks(entry).length,'crossing the threshold should reveal additional exits');
        const old=await read(ctx);await close();await expand();await p.reload({waitUntil:'domcontentloaded',timeout:30000});await loc('#board:visible').waitFor();
        const restored=await read(ctx);assert.equal(restored.revision,old.revision);assert.equal(roomFor(restored.state,'lin').room,'ballast');
        await chartBack();
      }
      if(i===2){
        await panel('room').waitFor();assert.match(await loc('#modal-title').innerText(),/控制室/);
        assert.match(await loc('#modal-copy').innerText(),/远程/);await shot('first-facility');await close();

      }
      if(c==='move:supply'&&i<17){
        await close();
        await expand();await chartInert(['berth','dock','supply']);
        if(full&&docs)await p.screenshot({path:join(docs,'chart-v13.png')});
        await chartBack();
        if(full&&docs){
          assert.ok(final.rooms.filter(r=>r.known).length>=5,'the minimap specimen needs an explored station');
          await loc('#toggle-map').screenshot({path:join(docs,'mini-chart-v13.png')});
        }
      }
    }
    assert.equal(final.phase,'briefing');assert.equal(final.campaign.credits,4);assert.equal(final.campaign.roster.length,2);
    await cmdButton('advance_window').click();await panel('advance').waitFor();await close();assert.ok((await read(ctx)).state.campaign.hours>0);
    await loc('#hq-archive summary').click();assert.match(await loc('#hq-archive li').innerText(),/撤出 2 人/);
    let sawUpload=false,confirmed=false;
    for(const c of fixture.ending){
      final=await cmd(c);await checkGoals(final);
      // In this seed Qiao finds the bell before Lin reaches the core. The
      // pending objective appears already checked once Lin identifies it.
      if(c==='move:berth'){
        const checked=loc('#objectives [data-goal=bell][data-status=done]');
        assert.ok(await checked.isVisible(),'the field must visibly credit an earlier discovery');
        assert.ok(await loc('#objectives [data-goal=operation][data-status=active]').isVisible());
      }
      if(c==='install_core'){sawUpload=true;assert.equal(final.coreStatus,'uploading')}
      if(sawUpload&&c==='end_turn'&&!confirmed){assert.equal(final.coreStatus,'confirmed');confirmed=true}
    }
    assert.ok(confirmed);assert.equal(final.outcome,'won');assert.equal(final.phase,'over');assert.equal(final.campaign.history.length,2);assert.equal(final.campaign.roster.length,2);
    await panel('report').waitFor();assert.match(await loc('#modal-title').innerText(),/任务完成/);await shot('complete');
    if(!full){
      await close();await chooseSeed(0);await cmd('deploy_intel');await close();
      await cmd('end_turn');await (await reveal('rewind_round')).click();await panel('rewind').waitFor();await close();
      assert.equal((await read(ctx)).state.turn,2);
      assert.equal((await cmd('rewind_round')).turn,1);
      // The teammate scouts a guard while Lin still has a point to step into its sightline.
      for(const c of ['move:control','move:gallery','switch:qiao','move:control','move:gallery','peek:walkway','switch:lin'])await cmd(c);
      await close();const before=await read(ctx),door='move:walkway';
      assert.match(before.state.actions.find(a=>a.command===door).detail,/^致命/);
      await (await reveal(door)).click();await panel('fatal').waitFor();
      await panel('fatal').getByRole('button',{name:'留在原地'}).click();
      assert.equal((await read(ctx)).revision,before.revision,'declining danger must not spend AP');
      const encounter=await cmd(door);assert.equal(roomFor(encounter,'lin').status,'dead');
      const survivor=roomFor(encounter,'qiao');assert.equal(survivor.apMax,1);assert.equal(survivor.sightRounds,3);
      assert.ok(encounter.links.some(l=>l.closed&&l.remaining===-1),'visible accident doors must show their permanent seal');
      assert.ok(!encounter.actions.some(a=>a.command==='rewind_round'));
      const threat=loc('#threat-panel');await threat.waitFor({state:'visible'});assert.match(await threat.innerText(),/舱图查看敌机位置.*3/);
      const pins=encounter.radarContacts.map(p=>p.id).sort();assert.ok(pins.includes('guard')&&pins.includes('drone'));
      assert.deepEqual(await loc('[data-mini-radar]').evaluateAll(ns=>ns.map(n=>n.dataset.miniRadar).sort()),pins);
      await expand();assert.deepEqual(await loc('[data-radar-unit]').evaluateAll(ns=>ns.map(n=>n.dataset.radarUnit).sort()),pins);
      assert.deepEqual(await loc('.chart-room').evaluateAll(ns=>ns.map(n=>n.dataset.room).sort()),chartIDs(encounter));
      await chartBack();await shot('warning');await noOverflow();
      await p.reload({waitUntil:'domcontentloaded',timeout:30000});await loc('#room-vista:visible').waitFor();assert.equal(roomFor((await read(ctx)).state,'lin').status,'dead');
    }
    await close();await chooseSeed(8);await cmd('deploy_intel');await close();
    await cmd('peek:sonar');let stealth=await cmd('sneak:sonar');
    assert.equal(roomFor(stealth,'lin').quietTurns,2);
    stealth=await cmd('end_turn');assert.equal(roomFor(stealth,'lin').quietTurns,1);
    assert.ok(stealth.enemies.some(e=>e.id==='guard'&&e.room==='sonar'&&e.disabled===0),'guard must enter the diver’s hiding place');
    const alert=stealth.level;
    const disarmed=await cmd('stun');assert.equal(disarmed.level,Math.min(3,alert+1));
    assert.equal(disarmed.enemies.find(e=>e.id==='guard').disabled,2);
    const next=await cmd('end_turn');assert.equal(next.enemies.find(e=>e.id==='guard').disabled,1);
    if(full){
      await chooseSeed(8);await cmd('deploy_intel');await close();
      await cmd('end_turn');const armed=await cmd('ambush');
      assert.equal(armed.level,1);assert.equal(roomFor(armed,'lin').ambush,true);
      assert.ok(roomFor(armed,'lin').inventory.some(i=>i.id==='shock'),'arming should not consume a shot');
      assert.equal(await loc('#cover-mark').count(),0);
      const hit=await cmd('end_turn');assert.equal(hit.level,2);assert.equal(await loc('#alarm-level').innerText(),'Ⅱ');
      assert.equal(roomFor(hit,'lin').status,'active');assert.ok(!roomFor(hit,'lin').inventory.some(i=>i.id==='shock'));
      assert.ok(hit.enemies.some(e=>e.id==='guard'&&e.room==='dock'&&e.disabled===2),'shot must interrupt the patrol in the occupied dock');
      await loc('#room-vista [data-unit="guard"]').click();await panel('unit').waitFor();
      assert.match(await loc('#modal-copy').innerText(),/停机.*2/);await close();
      // Peeking discloses the recovery cabinet, and never a route through it.
      await chooseSeed(8);await cmd('deploy_intel');await close();
      const survey=await cmd('peek:supply');await close();await checkGoals(survey);
      const optional=loc('#objectives [data-goal=chip][data-kind=optional]');
      assert.ok(await optional.isVisible());assert.match(await optional.innerText(),/可选/);
      assert.equal(await loc('#goal-journal').count(),0);assert.ok(!/救生钟/.test(await loc('#objectives').innerText()));
    }
    await noOverflow();
    assert.deepEqual([...new Set(errors)],[]);console.log(width+'×'+height+' '+(full?'two-diver recovery, paid upgrade and campaign victory':'campaign victory, save, confirmed rewind, instant death, permanent seal and survivor radar')+' passed');
  }finally{await ctx.close()}
}
(async()=>{const b=await chromium.launch();try{
  for(const [w,h,full] of [[1440,900,true],[390,844,false],[320,680,false]])await run(b,w,h,full);
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

