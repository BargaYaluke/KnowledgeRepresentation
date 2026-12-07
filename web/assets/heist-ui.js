(() => {
  'use strict';
  const $=id=>document.getElementById(id), overlay=$('overlay');
  const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n};
  const btn=(txt,fn,cls)=>{const n=el('button',txt,cls);n.type='button';n.addEventListener('click',fn===close?dismiss:fn);return n};
  const read=(store,key,def)=>{try{return JSON.parse(store.getItem('heist.'+key))??def}catch{return def}};
  const write=(store,key,val)=>{try{store.setItem('heist.'+key,JSON.stringify(val))}catch{}};
  let state=null,rev=0,entered=false,pending=false,offline=false,view='',toastTimer,history=read(sessionStorage,'history',[]),seen=read(sessionStorage,'seen',[]);
  const statuses={active:'行动中',dead:'已阵亡',captured:'被扣留',escaped:'已撤离',down:'失去行动能力'};
  const stances={covered:'掩蔽',open:'未隐蔽'};
  const arr=x=>Array.isArray(x)?x:[];
  const missions={intel:'测绘站',archive:'档案站',supply:'物资站',detention:'拘留站',finale:'主控站'};
  const dirs={n:'北',e:'东',s:'南',w:'西'};
  const label=(id,text)=>{const n=$(id);if(n)n.textContent=text};
  const expedition=()=>state?.ruleset==='expedition';
  const routeAction=a=>/^(move|sneak|peek|brace):/.test(a.command);
  const safeRoom=id=>state?.rooms?.find(r=>r.id===id);
  const place=id=>{const r=safeRoom(id);return r?.known?r.name:'未勘察舱室'};
  const active=()=>state?.agents?.find(a=>a.id===state.active);
  const live=()=>state?.outcome==='playing';
  const isHq=()=>state?.phase==='briefing' && live();
  const isEnd=a=>a.command==='end_turn'||a.command==='end';
  const switcher=a=>a.group==='team'&&state?.agents?.some(p=>a.target===p.id)&&/switch|select|active/i.test(a.command);
  const isMission=()=>live()&&!isHq();
  const story=()=>state?.campaign?.format==='story';
  const beat=()=>state?.campaign?.storyBeat;
  let narrating=false,restoring=true,entering=false;
  function prepareRoom(s){
    const room=s?.agents?.find(a=>a.id===s.active)?.room;
    if(s?.phase==='briefing'||!room)return;
    return window.StationInteriors.ready(room);
  }
  let vista=read(sessionStorage,'vista',true);
  const motion=window.FieldMotion.attach({field:$('field-glass'),map:$('map-box'),mini:$('toggle-map'),room:$('room-vista'),dialog:overlay,enabled:()=>true});
  const board=window.HeistBoard.attach($('board'),$('room-targets'),()=>setLens(true,true));
  async function setLens(room,focus=false){
    if(vista===room)return;
    if(room){const target=state;await prepareRoom(target);if(state!==target||!entered||vista===room)return}
    vista=room;write(sessionStorage,'vista',room);
    motion.chartTo(room,fieldView,fieldView);
    if(focus)(room?$('toggle-map'):$('map-box').querySelector('[data-chart-back]'))?.focus({preventScroll:true});
  }
  const roomArt=window.HeistRoom.attach($('room-vista'),$('room-backdrop'),$('room-crew'),{
    onDoor:showRoom,onInspect:id=>showRoom(id),onActor:openDiver,
    onItem:()=>showFloor(),
    onCover:()=>localContext('掩体',a=>['cover','ambush'].includes(a.command),'本轮没有可用的掩体行动。'),
    onUnit:showUnit,onAction:cmd=>{const a=arr(state?.actions).find(x=>x.command===cmd);if(a)actionButton(a).click()}
  });
  function fieldView(){
    $('field-glass').dataset.lens=vista?'room':'chart';
    const moving=$('field-glass').hasAttribute('data-chart-motion');
    $('map-box').hidden=vista&&!moving;$('map-box').inert=vista;
    $('room-vista').hidden=!vista&&!moving;
    for(const n of $('field-glass').querySelectorAll('#room-vista,.scene-location,.field-readouts,.dive-hud,#threat-panel'))n.inert=!vista;
    $('toggle-map').setAttribute('aria-label',vista?'展开战术舱图':'返回舱内实景');
    $('toggle-map').setAttribute('aria-pressed',String(!vista));
    if(!state||!entered||isHq()){roomArt.pause();return}
    if(vista){roomArt.draw(state,!overlay.open);board.update(state,false)}else{roomArt.pause();board.update(state,!overlay.open)}
    window.drawMiniChart($('mini-chart'),state);
  }
  function toast(t){$('notice').textContent=t;$('notice').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('notice').hidden=true,3300)}
  function section(head,txt){const n=el('section',undefined,'modal-section');if(head)n.append(el('h3',head));if(txt)n.append(el('p',txt));return n}
  function dialog(id,kicker,title,blocks,buttons=[]){
    const replacing=overlay.open;
    motion.stopPassage();motion.stopSheet();
    overlay.toggleAttribute('data-new-dialog',!overlay.open);
    view=id;overlay.dataset.view=id;
    $('modal-kicker').textContent=kicker;$('modal-title').textContent=title;
    $('modal-copy').replaceChildren(...blocks);$('modal-foot').replaceChildren(...buttons);
    if(!overlay.open)overlay.showModal();overlay.scrollTop=0;$('modal-copy').scrollTop=0;
    if(entered&&isMission())fieldView();
    const first=$('modal-foot').querySelector('.gold')||$('modal-copy').querySelector('button')||$('close');first.focus({preventScroll:true});
    motion.panel(true,undefined,replacing);
  }
  function close(){motion.stopSheet();if(overlay.open)overlay.close()}
  function dismiss(){if(overlay.open)motion.panel(false,close)}
  overlay.addEventListener('cancel',e=>e.preventDefault());
  overlay.addEventListener('close',()=>{if(!overlay.open){view='';if(entered&&isMission())fieldView()}});
  $('close').onclick=dismiss;
  function rememberEntry(){write(sessionStorage,'screen',entered?'game':'title')}
  function markRead(key){if(!seen.includes(key))seen.push(key);write(sessionStorage,'seen',seen)}
  function runKey(){return [state?.seed,state?.campaign?.stage??'',state?.campaign?.mission??'',state?.campaign?.sortie??''].join('|')}
  function logLines(lines){
    const parts=arr(lines).filter(t=>typeof t==='string'&&t);
    if(!parts.length)return;
    const head=isHq()?'母船':'回合 '+(state?.turn??'—');
    history=[...parts.map(t=>({turn:head,line:t})).reverse(),...history].slice(0,80);
    write(sessionStorage,'history',history);
  }
  function fault(message,active){$('fault').hidden=!message;$('fault').firstElementChild.textContent=message||'';$('reconnect').hidden=!active}
  function controls(){
    $('start').disabled=!state||pending||offline||narrating||entering;$('title-settings').disabled=!state||pending||narrating||entering;
    document.querySelectorAll('[data-command]').forEach(n=>{n.disabled=pending||offline});
    $('end-turn').disabled=pending||offline||!arr(state?.actions).some(isEnd);
    $('link-status').textContent=offline?'连接中断':state?'信号已接通':'正在接通';
    const legacy=state?.campaign?.format==='open'&&rev>0;
    const saved=state?.campaign?.stage>0||(!isHq()&&rev>0);
    const entry=($('start-label')||$('start').firstChild);
    entry.textContent=legacy?'开始游戏':state&&!live()?'查看行动报告':saved?'继续游戏':'开始游戏';
    if($('continue-old')){$('continue-old').hidden=!legacy;$('continue-old').disabled=pending||offline||narrating||entering}
    $('save-status').textContent=!state||rev===0?'':isHq()?'上次停在母船':live()?(missions[state.mission]||'潜入中')+' · 第 '+state.turn+' 回合':'战役已结算';
  }
  async function fetchWorld(kind='state',data={},leave=null){
    if(pending)return false;pending=true;controls();
    try{
      const prev=state;const res=await fetch('/api/'+kind,{method:kind==='state'?'GET':'POST',cache:'no-store',
        ...(kind==='state'?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,revision:rev})})});
      const payload=await res.json();
      if(leave)await leave;
      if(!payload.state||payload.state.version!==2){
        if(res.ok)throw Error('当前网址运行的是旧版任务。请打开新版潜入任务网址。');
        if(res.status>=500)throw Error('任务服务器暂时无法响应。');
        toast(payload.error||'当前无法执行此操作。');return false;
      }
      if(kind==='start'&&res.ok){vista=true;write(sessionStorage,'vista',true)}
      // Leave the previous scene intact while a newly occupied room decodes.
      if(entered&&vista)await prepareRoom(payload.state);
      state=payload.state;rev=payload.revision;offline=false;fault(null,false);
      if(kind==='start'&&res.ok){
        history=[];seen=[];write(sessionStorage,'history',history);write(sessionStorage,'seen',seen);write(sessionStorage,'begun',true);
      }
      if(res.ok&&kind!=='state')logLines(payload.logZh);
      if((kind==='state'||kind==='start'||res.status===409)&&Array.isArray(payload.journal)){
        history=payload.journal.filter(t=>typeof t==='string').slice(-80).reverse().map(line=>({turn:'通信',line}));write(sessionStorage,'history',history);
      }
      if(res.status===409){close();toast('另一窗口已推进任务。现已同步到当前进度。')}
      else if(!res.ok)toast(payload.error||'操作没有执行。');
      const mover=prev?.agents?.find(a=>a.id===prev.active), moved=active();
      const door=prev?.actions?.find(a=>a.command===data.command);
      const bearing=door?.direction||(door?.target&&prev.actions.find(a=>a.target===door.target&&a.direction)?.direction);
      const passage=res.ok&&kind==='action'&&entered&&vista&&isMission()&&mover&&moved?.id===mover.id
        &&mover.room!==moved.room&&/^(move|sneak):/.test(data.command)?motion.capture(bearing):null;
      if(!restoring)render();
      if(res.ok&&kind==='action'&&entered&&isMission()){
        const shot=arr(payload.logZh).find(line=>/伏击.+目标停机|中弹，停机/.test(line));
        if(shot)toast(shot);
        // Opening a cabinet, interrupted pickups, and rejected actions do not
        // fill a slot. Only acknowledge a new item in the same diver's bag.
        if(data.command?.startsWith('take:')&&moved&&mover&&moved.id===mover.id){
          const id=data.command.slice(5),item=moved.inventory.find(i=>i.id===id);
          const before=mover.inventory.find(i=>i.id===id)?.qty??0;
          if(item&&item.qty===before+1)toast(moved.name+'拾取了'+item.name+'（'+item.weight+' 格） · 背包 '+moved.load+' / '+moved.capacity+' 格');
        }
      }
      if(kind!=='state'&&res.ok&&entered){
        if(!live()){showReport()}
        else if(isMission()&&(isHqState(prev)||kind==='start')){if(!story())offerEntry()}
        else if(isMission()&&prev&&prev.turn<=state.turn&&active()?.room!==prev.agents?.find(a=>a.id===state.active)?.room){
          const arrived=state;motion.travel(passage,()=>{if(state===arrived&&isMission()&&vista&&!overlay.open&&!narrating)offerRoom()});
        }
      }
      return res.ok;
    }catch(e){offline=true;fault(e.message?.startsWith('当前网址')?e.message:'与站内服务器失去连接。操作不会自动重发，请先同步。',true);return false}
    finally{pending=false;controls()}
  }
  function isHqState(s){return s?.phase==='briefing'}
  // Choreograph committed engine milestones. Reading or skipping a scene never
  // spends AP. Deployment is the same revision-checked order used at the wheel.
  async function presentStory(){
    if(narrating||!entered||!story()||!live())return;
    const film=window.StoryScenes;
    const stage=()=>state.campaign.stage;
    const stamp=b=>['story',campaignSeed(),stage(),b].join('.');
    const act={retrieve:1,return_intel:2,upload:3,escape:4};
    const startBeat=beat();
    if(startBeat==='retry_intel'||(act[startBeat]&&seen.includes(stamp(startBeat))))return;
    if(!film||(!act[startBeat]&&!['prologue','debrief'].includes(startBeat)))return;
    narrating=true;controls();motion.stopPassage();close();
    $('game').inert=true;$('title').inert=true;document.body.classList.add('story-crossing');
    try{
      if(startBeat==='prologue'||startBeat==='debrief'){
        const k=stamp(startBeat),prologue=startBeat==='prologue';
        if(!seen.includes(k)){
          if(await film.dialogue(prologue?'intro':'return')==='aborted')return;
          markRead(k);
        }
        const cmd=prologue?'deploy_intel':'deploy_finale';
        if(!arr(state.actions).some(a=>a.command===cmd))return;
        if(!await fetchWorld('action',{command:cmd}))return;
      }
      const b=beat(),k=stamp(b);
      if(act[b]&&!seen.includes(k)){
        if(await film.act(act[b])!=='aborted')markRead(k);
      }
    }finally{
      narrating=false;$('game').inert=false;$('title').inert=false;
      document.body.classList.remove('story-crossing');controls();
      if(isMission()&&vista&&!overlay.open)fieldView();
    }
  }
  async function action(a){
    if(!a||pending||narrating||offline||overlay.dataset.sheetMotion==='closing')return;
    const valid=arr(state.actions).find(x=>x.command===a.command);if(!valid)return;
    const surveyed=a.command.startsWith('peek:')?a.target:null;
    const diver=state.active;
    motion.stopPassage();
    const leave=overlay.open?new Promise(resolve=>motion.panel(false,()=>{close();resolve()})):null;
    const ok=await fetchWorld('action',{command:a.command},leave);
    if(ok)await presentStory();
    if(ok&&entered&&isMission()&&!overlay.open){if(surveyed)showRoom(surveyed);
      else if(a.command.startsWith('observe:'))showUnit(a.command.slice(8));
      else if(a.command==='open_safe'&&state.active===diver&&arr(state.floor).some(i=>i.room===active()?.room&&i.id==='chip'))showFloor(true);}
  }
  function actionButton(a,klass='cmd',caption=''){
    const decide=()=>{
      if(/^致命[：:]/u.test(a.detail||''))return dialog('fatal','巡卫警告','仍要执行这个动作？',[section(null,a.detail)],[btn('留在原地',close,'gold'),btn('仍然执行',()=>action(a),'danger-action')]);
      if(a.command==='advance_window')return dialog('advance','进度确认','直接准备最终行动？',[section(null,'未使用的航程将全部放弃。你仍然可以使用已获得的经费整备，然后进入主控站。')],[btn('继续准备任务',close),btn('确认结束航程',()=>action(a),'gold')]);
      if(a.command==='rewind_round')return dialog('rewind','回溯确认','回到上一回合开始时？',[section(null,'从上一回合开始至今的移动、物品消耗和安保行动都会撤销。这次出勤只有一次回溯机会。')],[btn('保留当前回合',close),btn('确认回溯',()=>action(a),'gold')]);
      if(a.command==='extract'&&['单人撤离','提前撤离'].includes(a.label)&&!state.objective.includes('已保全')){
        const detail=a.label==='提前撤离'?'核心仍在上传。登钟后无法回来值守；全队现在离站，任务将记作撤退。':'登钟后不能再返回。若目标还留在站内，其他队员需要把它带出来。';
        return dialog('extract','救生钟','让'+active().name+'先撤离？',[section(null,detail)],[btn('留在现场',close),btn('确认单人撤离',()=>action(a),'gold')]);
      }
      return action(a);
    };
    const b=btn(caption||a.label||a.command,decide,klass);b.dataset.command=a.command;b.dataset.group=a.group;
    if(Number.isFinite(a.ap)&&a.ap>0)b.append(el('small',' '+a.ap+' 点','cmd-cost'));
    if(/^致命[：:]/u.test(a.detail||''))b.classList.add('danger-action');
    if(a.detail){b.title=a.detail;b.setAttribute('aria-label',(caption||a.label)+(a.ap?'，消耗 '+a.ap+' 行动点':'')+'。'+a.detail)}
    return b;
  }
  function showTitle(){
    motion.stopPassage();close();entered=false;roomArt.pause();rememberEntry();render();
    clearTimeout(toastTimer);$('notice').hidden=true;window.scrollTo(0,0);
    ($('continue-old')?.hidden===false?$('continue-old'):$('start')).focus({preventScroll:true});
  }
  async function enter(){
    if(!state||pending||narrating||offline||entering)return;
    entering=true;controls();
    try{if(vista)await prepareRoom(state)}finally{entering=false;controls()}
    entered=true;rememberEntry();write(sessionStorage,'begun',true);render();
    if(!live())showReport();else if(story())await presentStory();else if(isMission())offerEntry();
    window.scrollTo(0,0);
  }
  function render(){
    $('boot-status').hidden=true;
    $('title').hidden=entered;$('game').hidden=!entered;controls();
    if(!entered||!state)return;
    $('hq').hidden=!isHq();
    $('game').dataset.screen=isHq()?'hq':'mission';
    document.querySelector('.workbench').hidden=isHq();
    if(isHq()){roomArt.pause();renderHq()}else renderMission();
    if(!live()&&!overlay.open)showReport();
  }
  function renderHq(){
    $('hq-reason').textContent=story()?state.reason:state.campaign?.stage?state.reason:'首站是测绘站。去档案终端舱取出设施目录，带回后即可前往档案站。';
    const camp=state.campaign||{};$('hq-status').replaceChildren();
    if(camp.impaired?.length){const calls={lin:'林澈',qiao:'乔安'};
      $('hq-status').append(el('span',camp.impaired.map(id=>calls[id]||id).join('、')+'受伤 · 下次出勤仍为 1 点／轮'));
    }
    for(const [key,pre,post] of [['hours','剩余 ',' 小时'],['credits','经费 ',''],['stage','出勤 ',' 次']])
      if(camp[key]!==undefined)$('hq-status').append(el('span',pre+camp[key]+post));
    $('hq-archive').replaceChildren(...(arr(camp.history).length?[archive(camp.history)]:[]));
    const panel=$('hq-actions'),keepOpen=panel.querySelector('details')?.open;
    const order=original=>{
      // A running SWI instance may still advertise the former name after
      // a static-client update. Keep its command and travel/payout values.
      const a=original.command==='deploy_intel'&&original.label.includes('站点名单')
        ?{...original,label:'测绘站 · 取回设施目录',
          detail:(original.detail||'').replace('破解测绘终端并带出名单，可以发现新的高回报站点。','在档案终端舱破解任务终端，把设施目录带回母船。')}
        :original;
      const b=actionButton(a,'order '+(a.group==='upgrade'?'upgrade':''));b.replaceChildren(el('strong',a.label+'  ›'));
      // Mission names already describe the job. Keep only the travel and
      // payout figures alongside them, so destinations are easy to compare.
      if(a.group==='mission'){
        const ix=(a.detail||'').lastIndexOf('航程 ');
        if(ix>=0)b.append(el('small',a.detail.slice(ix).replace('任务经费','报酬')));
      }else if(a.command.startsWith('upgrade_')&&a.detail)b.append(el('small',a.detail));
      return b;
    };
    const acts=arr(state.actions),shop=acts.filter(a=>a.group==='upgrade'),strategy=acts.filter(a=>a.group==='strategic');
    panel.replaceChildren(...acts.filter(a=>a.group!=='upgrade'&&a.group!=='strategic').map(order));
    if(shop.length){
      const shelf=el('details',undefined,'hq-fold');shelf.open=!!keepOpen;shelf.append(el('summary','装备与训练 · '+camp.credits+' 经费'),...shop.map(order));panel.append(shelf);
    }
    panel.append(...strategy.map(order));
  }
  function archive(rows){
    const fold=el('details',undefined,'hq-fold');fold.append(el('summary','航行记录 · '+rows.length+' 次出勤'));
    const list=el('ol',undefined,'history-list');list.append(...rows.map(r=>el('li',r.report)));fold.append(list);return fold;
  }
  const agentIcon=(selected)=>{
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 11 13');svg.setAttribute('shape-rendering','crispEdges');svg.setAttribute('aria-hidden','true');
    for(const [data,color] of [['M3 0h5v1h2v6H8v1H3V7H1V2h2zM1 8h8v1h2v4H0V9h1z','#101c25'],['M3 1h5v1h1v4H2V3h1zM2 8h6v4H2z',selected?'#8ccdb9':'#cb985c'],['M3 3h5v2H3z','#c8eee0'],['M3 6h4v1H3zM3 9h1v2H3z','#34535a']]){
      const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',data);p.setAttribute('fill',color);svg.append(p)}
    return svg;
  };
  function switchAction(id){return arr(state?.actions).find(a=>switcher(a)&&a.target===id)}
  const required=g=>g.kind!=='optional';
  const goalState=g=>g.done?'已完成':g.status==='failed'?'未达成':g.status==='missed'?'已错过':'进行中';
  function renderGoals(){
    const list=arr(state.goals),needs=list.filter(required);
    const next=needs.find(g=>!g.done&&(!g.status||g.status==='active'));
    // The projection already contains only disclosed goals (at most five).
    // Keep finished and failed requirements visible on this read-only list.
    label('goal-count',needs.filter(g=>g.done).length+' / '+needs.length);
    $('objectives').replaceChildren(...list.map(g=>{
      const row=el('li',undefined,g.done?'complete':g.id===next?.id?'next':'');
      row.dataset.goal=g.id;row.dataset.kind=g.kind||'required';row.dataset.status=g.status||'active';
      const copy=window.FieldGuide.goalText(state,g);
      row.append(el('span',required(g)?'必选':'可选','goal-kind'),el('span',copy));
      row.setAttribute('aria-label',(required(g)?'必选，':'可选，')+copy+'，'+goalState(g));return row;
    }));
  }
  function localContext(title,filter,empty){
    const choices=arr(state?.actions).filter(filter),list=el('div',undefined,'scene-options');
    list.append(...choices.map(a=>actionButton(a)));dialog('context',place(active()?.room),title,choices.length?[list]:[section(null,empty)],[btn('返回',close)]);
  }
  function showFloor(tray=false){
    const diver=active();if(!diver)return;
    const items=arr(state.floor).filter(i=>i.room===diver.room&&(!tray||i.id==='chip')),free=diver.capacity-diver.load;
    const summary=el('p',diver.name+' · 背包 '+diver.load+' / '+diver.capacity+' 格','cargo-load');
    const list=el('div',undefined,'cargo-list');
    for(const item of items){
      const row=el('div',undefined,'cargo-row'),cmd=arr(state.actions).find(a=>a.command==='take:'+item.id);
      const title=el('div',undefined,'cargo-title');title.append(el('strong',item.name+(item.qty>1?' × '+item.qty:'')),el('span','每件 '+item.weight+' 格'));
      row.append(title);
      if(cmd)row.append(actionButton(cmd,'cmd','拾取'+item.name));
      else row.append(el('small',free<item.weight?'还需腾出 '+(item.weight-free)+' 格':!diver.ap?'本轮行动点已用完':'当前无法拾取','cargo-limit'));
      list.append(row);
    }
    if(!items.length)list.append(el('p','本舱没有可拾取的物资。'));
    dialog('context',tray?'回收柜已开启':place(diver.room),tray?'托盘上的物资':'地面物资',[summary,list],[btn('返回',close)]);
  }
  function showUnit(id){
    const u=arr(state?.enemies).find(x=>x.id===id);if(!u)return;
    const match=a=>a.command==='observe:'+id||a.command==='emp:'+id||a.command==='stun:'+id||a.command==='pin:'+id||(id==='guard'&&['stun','pin'].includes(a.command));
    const list=el('div',undefined,'scene-options');list.append(...arr(state.actions).filter(match).map(a=>actionButton(a)));
    dialog('unit',place(u.room),u.name,[section(null,u.disabled?'停机 · '+u.disabled+' 轮':id==='drone'?'侦察单位 · 通报位置':'在线巡卫 · 同舱目击即截击'),...(u.intent&&!u.disabled&&!u.intent.includes('未观察')?[section(null,u.intent)]:[]),list],[btn('返回',close)]);
  }
  function renderMission(){
    const p=active(),actions=arr(state.actions),room=safeRoom(p?.room);
    const site=missions[state.mission]||'海底站';
    label('target-brief',room?.hullName&&room.hullName!==room.name?site+' · '+room.hullName:site);
    renderGoals();
    label('turn',String(state.turn??0).padStart(2,'0'));
    const l=state.level??1;label('alarm-level',expedition()?(['Ⅰ','Ⅱ','Ⅲ'][l-1]??l):l);
    $('field-glass').dataset.alert=String(live()?(expedition()?l:Math.min(3,l)):0);
    $('open-intel').dataset.level=l;$('open-intel').setAttribute('aria-label','警戒等级，当前 '+$('alarm-level').textContent+' 级');
    $('open-intel').setAttribute('aria-description',state.nextAlarm||'');
    label('power',state.power??'—');label('room-name',p?place(p.room):'行动结束');
    $('open-power').setAttribute('aria-label','小队电力，当前 '+state.power+' 点，查看用途与补给');
    $('agents').replaceChildren(...arr(state.agents).map(a=>{
      const sel=a.id===state.active,cmd=switchAction(a.id),b=btn('',()=>cmd?action(cmd):showPack(),'crew'+(sel?' selected':''));
      const detail=[a.name,place(a.room),statuses[a.status],a.status==='active'?'行动点 '+a.ap+'/'+(a.apMax??state.apMax):'',stances[a.stance]].filter(Boolean).join(' · ');
      b.setAttribute('aria-label',(sel?'查看':'切换至')+detail);b.setAttribute('aria-pressed',String(sel));
      if(cmd)b.dataset.command=cmd.command;else if(!sel)b.disabled=true;
      b.append(agentIcon(a.id==='lin'),el('span',a.name,'crew-name'),el('span',a.status==='active'?a.ap+'/'+(a.apMax??state.apMax):statuses[a.status],'crew-stat'));
      if(a.warning)b.classList.add('in-danger');return b;
    }));
    const end=actions.find(isEnd);$('end-turn').hidden=!end;$('end-turn').onclick=()=>action(end);
    const warnings=arr(state.agents).filter(a=>a.warning).map(a=>a.name+'已被瞄准。结束前先离开、隐蔽或干扰巡卫。');
    if(!warnings.length&&room?.camera)warnings.push('本舱镜头在线。');
    if(state.phase==='pending')warnings.unshift('安保规划器未响应。进度已保留。');
    const signals=warnings.map(s=>el('p',s,'danger'));
    for(const a of arr(state.agents).filter(a=>a.status==='active'&&a.sightRounds>0))
      signals.push(el('p',a.name+'可在舱图查看敌机位置 · 剩 '+a.sightRounds+' 回合','suit-radar'));
    const notice=$('threat-panel');notice.replaceChildren(...signals);
    notice.classList.toggle('radar-only',!warnings.length&&signals.length>0);
    notice.hidden=!signals.length;
    fieldView();
  }
  function offerEntry(){
    const key='entry:'+runKey();if(overlay.open||seen.includes(key))return;markRead(key);
    const brief={
      intel:['测绘站','在档案终端舱破解任务终端，拿上设施目录，从救生钟船坞返回母船。'],
      archive:['档案站','在档案终端舱取出事故黑匣子，从救生钟船坞带回母船。'],
      supply:['物资站','在档案终端舱取出补给匣，从救生钟船坞带回母船。'],
      detention:['拘留站','队友被关在拘留隔舱。打开牢门后，带队友从救生钟船坞撤离。'],
      finale:['主控站','在核心主机舱启动上传。留一人在舱内结束回合，等「上传核心」打勾后再去救生钟船坞。']
    }[state.campaign?.mission||state.mission];
    if(brief)dialog('dispatch','抵达目标',brief[0],[section(null,brief[1])],[btn('进入现场',close,'gold')]);
  }
  function offerRoom(){
    const r=safeRoom(active()?.room);const key='room:'+runKey()+':'+r?.id;
    if(!r?.known||seen.includes(key)||overlay.open||arr(state.agents).some(a=>a.warning))return;
    if(r.kind==='room'&&!arr(state.floor).some(i=>i.room===r.id))return;
    markRead(key);showRoom(r.id,true);
  }
  function showRoom(id,first=false){
    const r=safeRoom(id);if(!r)return;
    const here=r.id===active()?.room,enemies=arr(state.enemies).filter(e=>e.room===id);
    const available=arr(state.actions).filter(a=>routeAction(a)?a.target===id:
      (here&&(a.group==='interact'||(['remote_hack','ambush','pin','stun'].includes(a.command)||/^(pin|stun):/.test(a.command))))||
      enemies.some(e=>a.command==='observe:'+e.id||a.command==='emp:'+e.id));
    const route=available.find(a=>a.direction),where=dirs[route?.direction];
    const title=r.known?r.name:'未勘察舱室';
    const blocks=[],tags=[];
    if(r.known&&typeof r.hasCover==='boolean')tags.push(r.hasCover?'有掩体':'无掩体');
    if(r.known&&r.visited===false)tags.push('已窥察');
    if(r.camera)tags.push('镜头在线');
    if(!here&&r.known&&state.agents?.length&&r.liveVision===true&&!enemies.length)tags.push('未见敌机');
    tags.push(...enemies.map(e=>e.name+(e.disabled>0?' · 停机 '+e.disabled+' 轮':'')));
    if(tags.length)blocks.push(el('p',tags.join('　·　'),'room-facts'));
    if(first||(here&&r.kind!=='room'&&r.kind!=='dock'))blocks.push(section(null,r.description));
    const sealed=arr(state.links).filter(e=>e.closed&&(e.from===id||e.to===id));
    if(sealed.length)blocks.push(section('已封舱门',sealed.map(e=>place(e.from===id?e.to:e.from)).join('、')));
    const floor=arr(state.floor).filter(i=>i.room===id);
    if(floor.length)blocks.push(section('地面物资',floor.map(i=>i.name+' × '+i.qty).join('　')));
    if(available.length){
      const list=el('div',undefined,'room-acts');
      for(const a of available){
        const verb={move:'进入',peek:'窥察',sneak:'隐蔽进入',brace:'准备潜入'}[a.command.split(':')[0]];
        list.append(actionButton(a,'cmd',verb||''));
      }
      blocks.push(list);
    }else if(!first&&!blocks.length)blocks.push(section(null,'当前没有可用行动。'));
    dialog('room',first?'首次到达':here?'本舱':where?where+'侧舱门':'航图记录',title,blocks,[btn('返回',close)]);
  }
  async function openDiver(id){
    if(pending||offline)return;
    if(id!==state.active){
      const select=switchAction(id);if(!select)return;
      await action(select);
    }
    if(state.active===id&&isMission()&&!overlay.open)showPack();
  }
  function showPack(){
    const person=active();if(!person)return;
    dialog('equipment','随身装备',person.name,[window.CrewPack.render(state,person,actionButton)],[btn('返回现场',close,'gold')]);
  }
  function showHistory(){
    const blocks=[],recovery=arr(state.actions).filter(a=>a.group==='support'||a.command==='retry');
    if(recovery.length){const actions=el('div',undefined,'room-acts');actions.append(...recovery.map(a=>actionButton(a)));blocks.push(actions)}
    const list=el('ol',undefined,'history-list');
    list.append(...history.map(h=>el('li',h.line)));blocks.push(history.length?list:section(null,'暂无记录。'));
    dialog('comms','航行日志','行动记录',blocks);
  }
  function showPower(){
    dialog('power',(missions[state.mission]||'本站')+' · 小队仪表','共享电力',
      window.FieldGuide.powerPanel(state),[btn('返回实景',close,'gold')]);
  }
  function showIntel(){
    dialog('intel',(missions[state.mission]||'本站')+' · 安保','警戒等级',
      window.FieldGuide.alarmPanel(state),[btn('返回实景',close,'gold')]);
  }
  function menuRow(key,title,detail,fn){
    const b=btn('',fn,'index-row');b.dataset.open=key;
    const icons={home:'home',comms:'log',settings:'gear',fresh:'plus',repeat:'turn'};
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use');
    svg.setAttribute('class','ic');svg.setAttribute('aria-hidden','true');use.setAttribute('href','#ic-'+icons[key]);svg.append(use);
    const copy=el('span',undefined,'index-copy');copy.append(el('strong',title));if(detail)copy.append(el('small',detail));
    const arrow=el('span','›','index-next');arrow.setAttribute('aria-hidden','true');b.append(svg,copy,arrow);return b;
  }
  function showMenu(){
    const list=el('div',undefined,'index-list');
    list.append(menuRow('comms','行动记录','',showHistory),
      menuRow('settings','游戏设置','',showSettings));
    dialog('menu',isHq()?'母船':'小队','菜单',[list]);
  }
  function showReport(){
    const won=state.outcome==='won';const blocks=[];
    if(story()&&won)blocks.push(section('母船收讯','救生钟浮出了水面。机器人中枢已停止工作，研究员从黑匣子读出了完整的人类 DNA 档案。'));
    blocks.push(section(null,state.reason||state.objective||'这次任务已经结束。'));
    if(arr(state.campaign?.history).length)blocks.push(archive(state.campaign.history));
    const party=arr(state.agents).map(a=>a.name+' · '+(statuses[a.status]||a.status)).join('　');if(party)blocks.push(section('潜水小队',party));
    if(history.length&&history[0].line!==state.reason)blocks.push(section('最后一次通信',history[0].line));
    dialog('report',won?'行动报告 / 完成':'行动报告 / 归档',won?'任务完成':state.outcome==='retreated'?'提前撤离':'任务结束',blocks,[btn('返回主菜单',showTitle),btn('重新开始',askRestart,'gold')]);
  }
  function showSettings(){
    const list=el('div',undefined,'index-list');
    list.append(menuRow('fresh','新游戏','随机生成一座新站点',()=>beginCampaign(true)),
      menuRow('repeat','重新开始','保留本次地图种子，从母船出发',()=>beginCampaign(false)));
    list.prepend(menuRow('home','返回主菜单',entered?'保留当前进度':'',showTitle));
    dialog('settings','','游戏设置',[list]);
  }
  function campaignSeed(){return state?.campaign?.seed??state?.seed}
  function beginCampaign(fresh){
    if(!state||pending||offline)return;
    const submit=async()=>{
      if(pending||offline)return;
      const current=campaignSeed();
      let seed=current;
      if(fresh){const [random]=crypto.getRandomValues(new Uint32Array(1));seed=random===current?(random+1)>>>0:random}
      close();entered=true;rememberEntry();
      if(await fetchWorld('start',{seed,mode:'story'}))await presentStory();
      window.scrollTo(0,0);
    };
    if(rev===0){submit();return}
    const caption=fresh?'新游戏':'重新开始';
    dialog('restart','战役存档',fresh?'开始新游戏？':'从头开始本次战役？',
      [section(null,fresh?'当前进度将被替换，所有站点重新生成。':'当前进度将被清除。相同出勤顺序将生成相同的地图。')],
      [btn('取消',showSettings),btn(caption,submit,'gold')]);
  }
  function askRestart(){beginCampaign(false)}
  $('start').onclick=()=>state?.campaign?.format==='open'?beginCampaign(true):enter();
  if($('continue-old'))$('continue-old').onclick=()=>{write(sessionStorage,'continueOld15',true);enter()};
  $('title-settings').onclick=showSettings;
  $('reconnect').onclick=async()=>{if(restoring)await restoreScreen();else if(await fetchWorld('state'))await presentStory()};
  for(const [id,fn] of [['open-power',showPower],['open-intel',showIntel],['field-menu',showMenu],['hq-menu',showMenu]])if($(id))$(id).onclick=fn;
  const stowing=()=>$('field-glass').dataset.chartMotion==='closing';
  $('field-glass').addEventListener('click',e=>{
    // A tap on the last visible part of the paper must never hit a facility
    // or End Turn underneath it. The map key can reverse the fold immediately.
    if(stowing()&&!e.target.closest('#toggle-map')){e.preventDefault();e.stopImmediatePropagation()}
  },true);
  $('toggle-map').onclick=()=>setLens(false,true);
  document.addEventListener('visibilitychange',()=>{if(entered&&isMission())fieldView()});
  async function restoreScreen(){
    if(pending)return;
    $('boot-status').textContent='正在同步进度…';
    if(!await fetchWorld('state')){
      $('boot-status').textContent='等待连接';
      if(!offline)fault('无法读取任务进度。',true);
      return;
    }
    // An installation upgrading from the old expedition opens on its new title
    // once; the legacy checkpoint is never replaced by a refresh.
    const visited=read(sessionStorage,'storyTitle15',false);
    write(sessionStorage,'storyTitle15',true);
    const resume=state.campaign?.format!=='open'||read(sessionStorage,'continueOld15',false);
    restoring=false;
    if(visited&&resume&&read(sessionStorage,'screen','title')==='game')await enter();
    else{rememberEntry();render()}
  }
  restoreScreen();
})();
