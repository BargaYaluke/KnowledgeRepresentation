/* Public game projections from SWI-Prolog. Intercept every API request: the
   page uses normal rendering and action handlers without touching a save. */
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const url=process.env.ABYSS_URL||'http://127.0.0.1:8042/';

function projections(known){
  const swi=process.env.SWIPL||(process.env.CONDA_PREFIX
    ?path.join(process.env.CONDA_PREFIX,process.platform==='win32'?'Library/swipl/bin/swipl.exe':'bin/swipl'):'swipl');
  const placement=known?'Room=gallery':
    'get_dict(layout,F,Cells),get_dict(rooms,V,Public),once((member(cell(Room,_,_),Cells),\\+ (member(R,Public),get_dict(id,R,Room))))';
  const q=[
    'set_stream(current_output,encoding(utf8))','use_module(library(http/json))',
    'heist_game:initial(0,_{mission:intel},I)',
    'heist_game:perform(I,"move:control",M,_)','heist_game:perform(M,"move:gallery",G,_)',
    'heist_game:perform(G,"move:walkway",F,_)','heist_game:view(F,V)',placement,
    // Hold both units still to guarantee the same exact coordinate throughout
    // the UI test. Death, countdown and public data are actual engine results.
    'get_dict(sec,F,S)','get_dict(guard,S,U)','get_dict(drone,S,D)',
    'put_dict(_{at:Room,disabled:6},U,Guard)','put_dict(_{at:Room,disabled:6},D,Drone)',
    'put_dict(_{guard:Guard,drone:Drone},S,Sec)','put_dict(sec,F,Sec,Three)',
    'heist_game:perform(Three,"end_turn",Two,_)','heist_game:perform(Two,"end_turn",One,_)',
    'heist_game:perform(One,"end_turn",Zero,_)','maplist(heist_campaign:field_view,[Three,Two,One,Zero],Views)',
    'json_write_dict(current_output,Views,[width(0)])'
  ].join(',');
  return JSON.parse(execFileSync(swi,['-q','-s',require('./project_paths.cjs').campaign,'-g',q,'-t','halt'],{cwd:__dirname,encoding:'utf8'}));
}
async function scenario(browser,known,width){
  const states=projections(known),ctx=await browser.newContext({viewport:{width,height:830},reducedMotion:'reduce'});
  const p=await ctx.newPage(),errors=[],requests=[];let current=0;
  try{
    p.on('pageerror',e=>errors.push(String(e)));
    await p.addInitScript(()=>{
      for(const [key,value] of Object.entries({screen:'game',storyTitle15:true,seen:['entry:0|||','room:0|||:dock']}))
        sessionStorage.setItem('heist.'+key,JSON.stringify(value));
    });
    await p.route('**/api/**',async r=>{
      const req=r.request(),k=new URL(req.url()).pathname;
      if(k==='/api/action'&&req.method()==='POST'){
        const b=req.postDataJSON();requests.push(b.command);
        if(b.revision!==current+1||b.command!=='end_turn'||current>=3)return r.fulfill({status:422,json:{}});
        current++;
      }else if(k!=='/api/state'||req.method()!=='GET')return r.abort();
      return r.fulfill({json:{state:states[current],revision:current+1,journal:[],logZh:[]}});
    });
    await p.goto(url,{waitUntil:'domcontentloaded'});
    for(const [i,v] of states.entries()){
      const left=3-i,contacts=v.radarContacts,crew=v.agents.find(a=>a.id==='qiao');
      assert.equal(crew.sightRounds,left);assert.equal(crew.apMax,1);assert.deepEqual(v.enemies,[]);
      assert.deepEqual(v.rooms.map(r=>r.id),states[0].rooms.map(r=>r.id));
      assert.deepEqual(v.links,states[0].links);
      assert.ok(v.actions.every(a=>!a.command.startsWith('observe:')&&!a.command.startsWith('emp:')));
      const hud=p.locator('.suit-radar');
      if(left){
        await hud.filter({hasText:'剩 '+left+' 回合'}).waitFor();
        assert.deepEqual(contacts.map(c=>c.id).sort(),['drone','guard']);
        assert.equal(contacts[0].x,contacts[1].x);assert.equal(contacts[0].y,contacts[1].y);
        for(const c of contacts)assert.equal(c.room,known?'gallery':undefined);
      }else{await hud.waitFor({state:'detached'});assert.deepEqual(contacts,[])}
      const mini=p.locator('[data-mini-radar]');
      assert.equal(await mini.count(),contacts.length);
      if(left){
        const centers=await mini.evaluateAll(ms=>ms.map(m=>[+m.getAttribute('cx'),+m.getAttribute('cy'),+m.getAttribute('r')]));
        assert.equal(centers[0][1],centers[1][1]);
        assert.ok(Math.abs(centers[0][0]-centers[1][0])>=centers[0][2]+centers[1][2]);
      }
      assert.equal(await p.locator('.plan-route').count(),v.links.length);
      assert.equal(await p.locator('[data-mini-room]').count(),v.rooms.length);
      await p.locator('#toggle-map').click();
      const chart=p.locator('#map-box'),marks=chart.locator('[data-radar-unit]'),key=chart.locator('.key-radar');
      await chart.waitFor({state:'visible'});await chart.locator('[data-room]').first().waitFor();
      assert.equal(await marks.count(),contacts.length);
      assert.deepEqual((await chart.locator('[data-room]').evaluateAll(ns=>ns.map(n=>n.dataset.room))).sort(),v.rooms.map(r=>r.id).sort());
      assert.deepEqual(await chart.getByRole('button').allTextContents(),['返回实景']);
      assert.equal(await chart.locator('.chart-sr li').count(),v.rooms.length+contacts.length);
      if(left){
        assert.equal(await key.textContent(),'敌机信号 · '+left+' 回合');assert.ok(await key.isVisible());
        const boxes=await marks.evaluateAll(ns=>ns.map(n=>{const b=n.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]}));
        assert.ok(Math.abs(boxes[0][0]-boxes[1][0])>=12);assert.equal(boxes[0][1],boxes[1][1]);
        const labels=await chart.locator('.chart-sr li').allTextContents();
        assert.equal(labels.filter(s=>s.startsWith('定位信号 · ')).length,2);
      }else{assert.equal(await key.isVisible(),false)}
      await chart.getByRole('button',{name:'返回实景'}).click();
      if(left)await p.locator('#end-turn').click();
    }
    assert.deepEqual(requests,['end_turn','end_turn','end_turn']);assert.deepEqual(errors,[]);
  }finally{await ctx.close()}
}
(async()=>{const b=await chromium.launch();try{
  await scenario(b,false,1360);await scenario(b,true,390);
  console.log('Survivor radar: real casualty, shared unknown and mapped coordinates, read-only charts, 3/2/1/0 HUD, no map disclosure passed.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
