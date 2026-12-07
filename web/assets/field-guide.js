/* All station and room names here come from the team's public projection.
 * The objectives and gauges are readers of the rules, never command sources. */
(() => {
  'use strict';
  const node=(tag,cls,value)=>{
    const n=document.createElement(tag);if(cls)n.className=cls;
    if(value!==undefined)n.textContent=value;return n;
  };
  const siteNames={intel:'测绘站',archive:'档案站',supply:'物资站',detention:'拘留站',finale:'主控站'};
  const roman=['','Ⅰ','Ⅱ','Ⅲ'];
  function goalText(s,g){
    const site=siteNames[s.mission]||'本站',rooms=(s.rooms||[]).filter(r=>r.known);
    const terminal=rooms.find(r=>r.kind==='terminal'),bell=rooms.find(r=>r.kind==='exit');
    const at=r=>r?.hullName||r?.name;
    const equipment=s.mission==='detention'?'拘留舱':s.mission==='finale'?'核心主机':'任务终端';
    // For the survey sortie Prolog projects the next real action (retrieve,
    // crack, pick up or recover a dropped directory) even before discovery.
    if(s.mission==='intel'&&g.id==='operation')return g.label;
    if(s.mission==='intel'&&g.id==='terminal'&&terminal){
      return terminal.hullName&&terminal.hullName!==terminal.name
        ?terminal.name+'／'+terminal.hullName:terminal.name;
    }
    if(g.id==='terminal')return terminal?at(terminal)+' · '+(equipment==='任务终端'?'终端':equipment):'在'+site+'找到'+equipment;
    if(g.id==='bell')return bell?at(bell)+' · 救生钟':'在'+site+'找到救生钟';
    if(g.id==='operation'){
      if(!g.done&&s.mission==='finale'){
        if(s.coreStatus==='paused')return '返回'+(at(terminal)||'主机舱')+'值守';
        if(s.coreStatus==='uploading')return '留守主机至安保阶段结束';
        if(s.coreStatus==='ready')return '在'+(at(terminal)||'主机舱')+'接入核心';
      }
      if(g.done||!terminal)return g.label;
      // A target can be dropped in a different room after a capacity change
      // or loss. A known floor record overrides its original terminal.
      const item=(s.floor||[]).find(i=>s.targetName&&i.name===s.targetName);
      const drop=rooms.find(r=>r.id===item?.room)||
        rooms.find(r=>s.targetName&&String(s.objective||'').includes(s.targetName+'留在'+r.name+'。'));
      return drop&&drop.id!==terminal.id?g.label+' · '+at(drop):g.label;
    }
    // The bell goal already names the discovered exit on this checklist.
    return g.label;
  }
  const expeditionLevels=[
    ['常规巡逻','巡卫在站内巡逻，侦察机可通报目击位置。'],
    ['监控升级','枢纽备用镜头上线。终端破解多消耗 1 电力。'],
    ['增援入站','安保阶段派出增援巡卫。侦察机可扫描同舱掩体后的热源。']
  ];
  const classicLevels=[
    ['常规巡逻','巡卫和侦察机按路线巡逻。'],
    ['监控升级','中央枢纽的备用镜头上线。'],
    ['防火墙升级','终端破解多消耗 1 电力。'],
    ['高级戒备','启用同舱热源扫描，安保阶段派出增援巡卫。']
  ];
  function powerPanel(s){
    const rules=s.powerInfo||{},max=rules.capacity??12,value=s.power;
    const gauge=node('div','watch-gauge power-charge'),header=node('div','watch-reading');
    header.append(node('strong','','剩余电力'),node('span','watch-value',value+' / '+max+' 点'));
    const meter=node('div','watch-meter');meter.style.setProperty('--segments',max);
    for(const [a,v] of Object.entries({role:'meter','aria-label':'共享电力','aria-valuemin':0,'aria-valuemax':max,'aria-valuenow':value}))meter.setAttribute(a,String(v));
    for(let i=0;i<max;i++)meter.append(node('i',i<value?'filled':''));
    gauge.append(header,meter,node('p','watch-next','整支小队共用。移动不耗电，结束回合不会回电。'));
    const list=title=>{const section=node('section','power-list');section.append(node('h3','',title));return section};
    const row=(list,label,charge,detail)=>{
      const line=node('div','power-row'),key=node('span');
      key.append(node('strong','',label));if(detail)key.append(node('small','',detail));
      line.append(key,node('b','',charge));list.append(line);
    };
    const spend=list('耗电'),supply=list('补电'),crew=(s.agents||[]).filter(a=>a.status==='active');
    const unlocked=rules.terminal==='unlocked',short=rules.local-value;
    const fee=n=>Number.isInteger(n)?'−'+n+' 点':'见终端';
    row(spend,'现场破解终端',fee(rules.local),unlocked?'本站终端已解锁':short>0?'当前还差 '+short+' 点':null);
    if(crew.length>1)
      row(spend,'远程破解终端',fee(rules.remote),'一人在控制室，一人在终端舱');
    row(spend,'开启回收柜','−1 点');
    row(spend,'循环监控画面','−1 点','固定镜头停用两个安保阶段');
    const recharge=value>=max?'已满':('+'+Math.min(3,max-value)+' 点');
    const cells=crew.reduce((total,a)=>total+(a.inventory||[]).filter(i=>i.id==='cell').reduce((sum,i)=>sum+i.qty,0),0);
    row(supply,'便携电芯',cells?recharge:'未携带','从装备栏接入，每节最多补充 3 点');
    row(supply,'继电器',rules.relaySpent?'已抽取':recharge,'在继电间抽取，本站限用一次，最多补充 3 点');
    return [gauge,spend,supply];
  }
  function alarmPanel(s){
    const classic=s.ruleset==='classic',step=classic?5:s.alarmStep||7,max=classic?30:s.alarmMax||14,
      value=Math.max(0,Math.min(max,s.alarm||0)),level=s.level??(classic?0:1),tier=n=>classic?String(n):roman[n];
    const h=node('div','watch-gauge'),header=node('div','watch-reading');
    header.append(node('strong','','当前 '+tier(level)+' 级'),node('span','watch-value',value+' / '+max+' 格'));
    const meter=node('div','watch-meter');meter.style.setProperty('--segments',max);
    meter.setAttribute('role','meter');meter.setAttribute('aria-label','警戒值');meter.setAttribute('aria-valuemin','0');
    meter.setAttribute('aria-valuemax',String(max));meter.setAttribute('aria-valuenow',String(value));
    for(let i=0;i<max;i++)meter.append(node('i',i<value?'filled':''));
    const next=value>=max?'最高警戒 · 救生钟仍可使用':'再增 '+(step-value%step)+' 格进入 '+tier(level+1)+' 级';
    h.append(header,meter,node('p','watch-next',next));
    const levels=node('ol','watch-levels');
    for(const [i,[title,detail]] of (classic?classicLevels:expeditionLevels).entries()){
      const threshold=classic?i:i+1,current=classic&&i===3?level>=3:level===threshold;
      const row=node('li',current?'current':'');if(current)row.setAttribute('aria-current','step');
      row.append(node('b','watch-grade',classic&&i===3?'3–6':tier(threshold)));
      const text=node('div'),top=node('div','watch-tier-title');
      top.append(node('strong','',title));
      if(current)top.append(node('small','','当前'));
      text.append(top,node('p','',detail));row.append(text);levels.append(row);
    }
    const causes=node('section','watch-causes');causes.append(node('h3','','警戒何时上升'));
    for(const [label,n] of [
      ['结束回合',1],[classic?'本轮在本舱首次被镜头或敌机发现':'本轮在本舱首次被镜头或侦察机发现',1],
      ...(!classic?[['电击枪命中（含伏击）',step]]:[])
    ]){
      const row=node('div');row.append(node('span','',label),node('b','','+'+n+' 格'));causes.append(row);
    }
    if(s.campaign?.format==='story'&&s.mission==='finale'){
      const row=node('div');row.append(node('span','','核心上传完成'),node('b','','直接升至 Ⅲ 级'));causes.append(row);
    }
    return [h,levels,causes];
  }
  window.FieldGuide={goalText,alarmPanel,powerPanel};
})();
