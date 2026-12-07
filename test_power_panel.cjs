/* Read-only UI checks against real field projections. No commands are sent
 * to the running server or to a player's save. */
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const url=process.env.ABYSS_URL||'http://127.0.0.1:8042/';
function cases(){
  const swi=process.env.SWIPL||(process.env.CONDA_PREFIX?path.join(process.env.CONDA_PREFIX,'Library','swipl','bin','swipl.exe'):'swipl');
  const q='set_stream(current_output,encoding(utf8)),use_module(library(http/json)),'+
    'heist_game:initial(42,_{mission:intel},I),heist_game:perform(I,"switch:qiao",Q,_),heist_game:perform(Q,"use_cell",Charged,_),'+
    'put_dict(_{alarm:7,power:1},I,Low),heist_game:initial(42,_{mission:finale,roster:[qiao],power:11},Solo),'+
    'heist_game:perform(Solo,"use_cell",Full,_),compat_game:initial(42,_{mission:supply},Classic),put_dict(alarm,Classic,10,Firewall),'+
    'heist_game:active_agent(I,A),put_dict(room,A,relay,R),heist_game:update_agent(I,R,At),heist_game:perform(At,"siphon",Drained,_),'+
    'maplist(heist_campaign:field_view,[I,Low,Charged,Solo,Full,Firewall,Drained],Vs),json_write_dict(current_output,Vs,[width(0)])';
  return JSON.parse(execFileSync(swi,['-q','-s','heist_campaign.pl','-g',q,'-t','halt'],{encoding:'utf8'}));
}
async function run(browser,width,height,snapshots){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:width===320?'reduce':'no-preference'});
  const p=await ctx.newPage(),errors=[],writes=[];
  const expected=[
    [3,3,2,'+3 点','+3 点'],[1,4,3,'+3 点','+3 点'],[6,3,2,'未携带','+3 点'],
    [11,4,null,'+1 点','+1 点'],[12,4,null,'未携带','已满'],[3,3,2,'+3 点','+3 点'],[6,3,2,'+3 点','已抽取']
  ];
  let state;
  try{
    await p.route('**/api/**',r=>{
      if(r.request().method()!=='GET'){writes.push(r.request().url());return r.abort()}
      return r.fulfill({json:{state,revision:1,journal:[]}});
    });
    await p.addInitScript(()=>{
      // Restore directly to the field of the generated public board.
      for(const [k,v] of Object.entries({screen:'game',storyTitle15:true,seen:['entry:42|||']}))
        sessionStorage.setItem('heist.'+k,JSON.stringify(v));
    });
    p.on('pageerror',e=>errors.push(String(e)));
    p.setDefaultTimeout(7000);
    for(const [i,view] of snapshots.entries()){
      state=view;await p.goto(url,{waitUntil:'domcontentloaded'});
      const [charge,local,remote,cell,relay]=expected[i];
      const hud=p.getByRole('button',{name:'小队电力，当前 '+charge+' 点，查看用途与补给'}),panel=p.locator('#overlay[open][data-view=power]');
      const bounds=await hud.boundingBox();assert.ok(bounds&&bounds.width>=44&&bounds.height>=44);
      await hud.click();await panel.waitFor();assert.equal(await panel.locator('[data-command]').count(),0);
      const meter=panel.getByRole('meter',{name:'共享电力'});
      assert.equal(await meter.getAttribute('aria-valuenow'),String(charge));assert.equal(await meter.getAttribute('aria-valuemax'),'12');
      assert.equal(await meter.locator('.filled').count(),charge);
      assert.equal(await meter.locator('i').count(),12);
      const row=text=>panel.locator('.power-row').filter({hasText:text});
      assert.equal(await row('现场破解终端').locator('b').innerText(),'−'+local+' 点');
      if(remote===null)assert.equal(await row('远程破解终端').count(),0);
      else assert.equal(await row('远程破解终端').locator('b').innerText(),'−'+remote+' 点');
      if(i===1)assert.match(await row('现场破解终端').innerText(),/还差 3 点/);
      for(const l of ['开启回收柜','循环监控画面'])assert.equal(await row(l).locator('b').innerText(),'−1 点');
      assert.equal(await row('便携电芯').locator('b').innerText(),cell);
      assert.equal(await row('继电器').locator('b').innerText(),relay);
      assert.ok(await panel.evaluate(n=>n.scrollWidth<=n.clientWidth+1&&n.getBoundingClientRect().bottom<=innerHeight));
      const close=panel.getByRole('button',{name:'返回实景'});await close.click();await panel.waitFor({state:'hidden'});
      assert.equal(await hud.locator('b').innerText(),String(charge));
    }
    assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  }finally{await ctx.close()}
}
(async()=>{const states=cases(),browser=await chromium.launch();try{
  await run(browser,1360,768,states);await run(browser,320,640,states);
  console.log('Shared power meter: 14 desktop and narrow-screen projections passed.');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
