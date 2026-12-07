/* Exercise the production UI with public projections from SWI-Prolog. The
 * only override is GET /api/state in an isolated browser context. No game
 * action is posted and no running player's save is needed. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const url=process.env.ABYSS_URL||'http://127.0.0.1:8042/';
const docs=process.env.ABYSS_SCREENSHOTS;
const condaSWI=process.env.CONDA_PREFIX&&path.join(process.env.CONDA_PREFIX,'Library','swipl','bin','swipl.exe');
const swipl=process.env.SWIPL||(condaSWI&&fs.existsSync(condaSWI)?condaSWI:'swipl');
function projections(){
  const query="set_stream(current_output,encoding(utf8)),use_module(library(http/json)),findall(V,("+
    "member(E-N-K,[heist_game-0-fog,heist_game-6-fog,heist_game-7-seen,heist_game-13-seen,heist_game-14-seen,compat_game-0-fog,compat_game-5-fog,compat_game-10-fog,compat_game-15-fog,compat_game-20-fog,compat_game-25-fog,compat_game-30-fog]),"+
    "call(E:initial(42,_{mission:intel},W)),get_dict(terminal,W,T),get_dict(exit,W,X),"+
    "(K==seen->Known=[dock,T,X];Known=[dock]),put_dict(_{known:Known,alarm:N},W,A),"+
    "heist_campaign:field_view(A,V)),Vs),json_write_dict(current_output,Vs,[width(0)])";
  return JSON.parse(execFileSync(swipl,['-q','-s','heist_campaign.pl','-g',query,'-t','halt'],{encoding:'utf8'}));
}
// Obtain a genuine projected campaign board for each kind of outing. A
// previously lost teammate is a precondition for selecting the detention site.
function campaignViews(){
  const query="set_stream(current_output,encoding(utf8)),use_module(library(http/json)),"+
    "findall(V,(member(M,[intel,archive,supply,detention,finale]),heist_campaign:new(41,C),"+
    "(M==intel->D=C;M==finale->put_dict(_{hours:0,sorties:1},C,D);M==detention->put_dict(_{roster:[lin],sorties:1},C,D);put_dict(_{sites:[M],sorties:1},C,D)),"+
    "format(string(Cmd),'deploy_~w',[M]),heist_campaign:command(D,Cmd,F,_),heist_campaign:view(F,V)),Vs),json_write_dict(current_output,Vs,[width(0)])";
  const result=JSON.parse(execFileSync(swipl,['-q','-s','heist_campaign.pl','-g',query,'-t','halt'],{encoding:'utf8'}));
  assert.equal(result.length,5);return result;
}
async function preventWrites(p,posts){
  // A regression in a read-only panel may try to post. Reject it before it
  // reaches any server; an empty list at test completion is the assertion.
  await p.route('**/api/**',r=>{
    if(r.request().method()==='GET')return r.fallback();
    posts.push(r.request().method()+' '+r.request().url());return r.abort();
  });
}
async function run(browser,views,w,h){
  const ctx=await browser.newContext({viewport:{width:w,height:h},reducedMotion:'reduce'});
  try{
    let state=views[0];const p=await ctx.newPage(),posts=[],errors=[];
    p.setDefaultTimeout(6000);p.on('pageerror',e=>errors.push(String(e)));await preventWrites(p,posts);
    await p.route('**/api/state',r=>r.fulfill({json:{state,revision:1,journal:[]}}));
    const loc=s=>p.locator(s),panel=id=>loc('#overlay[data-view="'+id+'"][open]');
    const closed=async()=>{await loc('#close').click();await loc('#overlay').waitFor({state:'hidden'})};
    const shot=async(f)=>{if(docs){fs.mkdirSync(docs,{recursive:true});await p.screenshot({path:path.join(docs,f+'.png')})}};
    await p.goto(url,{waitUntil:'domcontentloaded',timeout:30000});await loc('#start:enabled').click();
    await panel('dispatch').waitFor();
    assert.equal(await loc('#title-brief,[data-open=tutorial]').count(),0);
    await closed();
    await loc('#field-menu').click();
    assert.deepEqual(await panel('menu').locator('[data-open]').evaluateAll(nodes=>nodes.map(n=>n.dataset.open)),['comms','settings']);
    await closed();
    const unknown=state.rooms.find(r=>!r.known&&state.actions.some(a=>a.command==='move:'+r.id));
    assert.ok(unknown);
    await loc('#room-vista [data-door="'+unknown.id+'"]').click();
    await panel('room').waitFor();
    for(const verb of ['move','peek']){
      const command=panel('room').locator('[data-command="'+verb+':'+unknown.id+'"]');
      assert.ok(await command.isVisible()&&await command.isEnabled());
    }
    await closed();
    for(const v of views){
      state=v;await p.reload({waitUntil:'domcontentloaded',timeout:30000});await loc('#room-vista:visible').waitFor();
      await loc('#objectives [data-goal=operation]').waitFor({state:'attached'});
      const goals=await loc('#objectives').innerText();
      if(!v.rooms.some(r=>r.kind==='terminal'&&r.known)){
        assert.match(goals,/在档案终端舱内取回设施目录/);assert.doesNotMatch(goals,/船坞|救生钟/);
      }else{
        const concrete=v.rooms.find(r=>r.kind==='terminal'&&r.known);
        assert.ok(goals.includes(concrete.hullName||concrete.name));
      }
      assert.equal(await loc('#goal-journal,#cover-mark').count(),0);
      await loc('#open-intel').click();await panel('intel').waitFor();
      const meter=loc('.watch-meter'),classic=v.ruleset==='classic',step=classic?5:v.alarmStep,cap=classic?30:v.alarmMax;
      assert.equal(await meter.getAttribute('aria-valuenow'),String(v.alarm));
      assert.equal(await meter.getAttribute('aria-valuemax'),String(cap));
      assert.equal(await loc('.watch-levels [aria-current=step]').count(),1);
      const range=await loc('.watch-next').innerText();
      if(v.alarm===cap)assert.match(range,/最高警戒.*救生钟/);
      else assert.ok(range.includes((step-v.alarm%step)+' 格进入'));
      assert.equal(await panel('intel').locator('[data-command]').count(),0);
      assert.ok(!await loc('#modal-copy').innerText().then(t=>t.includes('任务目标')||t.includes('队友阵亡')));
      if(!classic){
        assert.equal(await loc('.watch-levels li').count(),3);assert.match(await loc('.watch-causes').innerText(),/电击枪.*\+7 格/s);
        if(v.alarm===7)await shot('alarm-v13'+(w<500?'-mobile':''));
      }
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await closed();
    }
    assert.deepEqual(posts,[]);assert.deepEqual(errors,[]);
    console.log(w+'x'+h+' menu, station and revealed hull goals, three current and seven legacy alert levels passed');
  }finally{await ctx.close()}
}
// Late-sortie layout test: the discovered terminal in seed 12 has four doors.
// All five objective records must fit alongside its real physical controls.
async function compactHUD(browser){
  const query="set_stream(current_output,encoding(utf8)),use_module(library(http/json)),"+
    "heist_game:initial(12,_{mission:intel},W),get_dict(terminal,W,T),get_dict(exit,W,E),get_dict(safe,W,S),"+
    "heist_game:patch_agent(W,_{room:T},P),put_dict(_{known:[dock,T,E,S],visited:[dock,T],shutter:unlocked,floor:[at(T,intel,1)]},P,A),"+
    "heist_campaign:field_view(A,V),json_write_dict(current_output,V,[width(0)])";
  const state=JSON.parse(execFileSync(swipl,['-q','-s','heist_campaign.pl','-g',query,'-t','halt'],{encoding:'utf8'}));
  assert.equal(state.goals.length,5);
  const ctx=await browser.newContext({reducedMotion:'reduce'});try{
    const p=await ctx.newPage(),loc=s=>p.locator(s);p.setDefaultTimeout(5500);
    await p.route('**/api/state',r=>r.fulfill({json:{state,revision:1,journal:[]}}));
    await p.goto(url,{waitUntil:'domcontentloaded',timeout:30000});await loc('#start:enabled').click();await loc('#overlay[open] #close').click();
    const overlap=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
    for(const [w,h] of [[320,680],[650,350],[844,390]]){
      await p.setViewportSize({width:w,height:h});
      await p.evaluate(()=>document.fonts.ready);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const m=await p.evaluate(()=>{
        const rect=n=>n.getBoundingClientRect().toJSON();
        return {notes:rect(document.querySelector('.manifest')),map:rect(document.querySelector('#toggle-map')),crew:rect(document.querySelector('.control-hud')),
          goals:[...document.querySelectorAll('#objectives li')].map(n=>[n.innerText,rect(n)]),
          objects:[...document.querySelectorAll('.scene-door,.scene-fixture')].map(n=>({label:n.getAttribute('aria-label'),r:rect(n),hit:n.contains(document.elementFromPoint(rect(n).x+rect(n).width/2,rect(n).y+rect(n).height/2))}))};
      });
      assert.ok(m.notes.height/h<.32&&m.notes.width*m.notes.height/(w*h)<.13,JSON.stringify(m.notes));
      assert.equal(m.goals.length,5);assert.ok(m.goals.every(([,r])=>r.height>0&&r.left>=0&&r.right<=w));
      assert.ok(!overlap(m.notes,m.map)&&!overlap(m.notes,m.crew));
      assert.equal(m.objects.length,5,JSON.stringify(m.objects));
      assert.ok(m.objects.every(o=>!overlap(m.notes,o.r)&&!overlap(m.map,o.r)&&o.hit),
        JSON.stringify({w,h,notes:m.notes,map:m.map,objects:m.objects}));
      if(docs)await p.screenshot({path:path.join(docs,'objectives-v13-'+w+'.png')});
      console.log(w+'x'+h+' five objectives, four doors and terminal clear; list height '+Math.round(m.notes.height)+'px');
    }
  }finally{await ctx.close()}
}
async function guideByMission(browser){
  for(const v of campaignViews()){
    const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',hasTouch:true});
    try{
      const p=await ctx.newPage(),loc=s=>p.locator(s),writes=[];p.setDefaultTimeout(5000);
      await preventWrites(p,writes);
      await p.route('**/api/state',r=>r.fulfill({json:{state:v,revision:1,journal:[]}}));
      await p.goto(url,{waitUntil:'domcontentloaded',timeout:30000});await loc('#start:enabled').waitFor();
      assert.equal(await loc('#title-brief').count(),0);
      await loc(v.campaign?.format==='open'?'#continue-old:visible':'#start:enabled').click();
      await loc('#overlay[open][data-view=dispatch]').waitFor();
      const copy=await loc('#overlay').innerText();
      const site={intel:'测绘站',archive:'档案站',supply:'物资站',detention:'拘留站',finale:'主控站'}[v.mission];
      assert.ok(copy.includes(site),'dispatch should name its destination');
      await loc('#close').click();await loc('#room-vista:visible').waitFor();
      assert.deepEqual(writes,[]);
      console.log('Legacy sortie briefing names '+site);
    }finally{await ctx.close()}
  }
}
(async()=>{const browser=await chromium.launch();try{await compactHUD(browser);
  if(!process.argv.includes('--layout-only')){const views=projections();for(const [w,h] of [[1440,900],[390,844]])await run(browser,views,w,h);await guideByMission(browser)}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
