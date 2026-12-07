/* Full-screen intertitles and illustrated transmissions. Pure presentation:
 * the campaign owner decides when to call these, and no scene posts actions. */
(() => {
  'use strict';
  const records = {
    intro: [
      {title:'最后一份档案',plate:'shore',place:'沿岸禁区',speaker:'观测署档案',year:'公元 2486 年',
        line:'战争第六年，最后一座沿岸基因库失守。撤离的研究员留下了一份完整的人类 DNA 档案。它在海底，一只至今仍有电的黑匣子里。'},
      {title:'第一次下潜',plate:'vault',place:'母船指挥室',speaker:'沈博士',
        line:'机器人把基因库从岸上切断了。设施目录还在测绘站的档案终端舱。林澈、乔安，把目录带回来，我需要那张接线图。'},
      {title:'两名潜水员',plate:'crew',place:'对接舱外',speaker:'乔安',
        line:'我的气闸已开。林澈，你先看门，我随后跟上。',notes:[
          ['每人 3 点行动力','点队员切换，两人可以交替行动。点舱门直接进入花 1 点，也可以花 1 点窥察，人留在原地。'],
          ['结束回合','两人都安排好后再点。剩余行动点清零，机器人行动，随后队员恢复行动点。']]},
      {title:'安保已经在线',plate:'spire',place:'母船声呐台',speaker:'母船',exhibit:['guard','drone'],
        line:'收到两种回声。舱里那台负责抓捕，贴着顶棚飞的那台在找人。它们从你们入站时就已开始巡逻。',notes:[
          ['抓捕巡卫 · 每轮 2 点','在线巡卫看见同舱的队员，立即将其击杀。即使你还有行动点，也无法再跑。'],
          ['侦察机 · 每轮 1 点','它看见队员会升警戒，还能向巡卫报告目击地点。侦察机只负责报点，抓捕由巡卫执行。']]},
      {title:'先看门后',plate:'crew',place:'对接舱内',speaker:'林澈',
        line:'前舱有道隔板。等巡卫先走，我再从这边穿门。',notes:[
          ['提前躲好','只有部分舱室有掩体。先藏好，再进舱的巡卫看不见你。当着它的面进舱、躲藏，或起身取物，都会阵亡。'],
          ['隐蔽进入 · 2 点','去已窥察且有掩体的舱室，可直接进入掩体并避开两轮热源扫描。先确认里面没有在线巡卫。']]},
      {title:'装备检查',plate:'crew',place:'潜水器装备架',speaker:'林澈',exhibit:['shock','emp'],
        line:'我的电击枪只有一发。要是想安静些，站里的工具间还有脉冲器。点队员就能打开背包。',notes:[
          ['电击枪','在掩体中电击同舱巡卫，或架枪等它进门。命中才消耗，巡卫停机 2 轮，警戒升一级。'],
          ['脉冲器','消耗一件，让一台可见的在线机器人停机 1 轮，警戒不变。可先窥察，再隔舱使用。']]},
      {title:'终端用电',plate:'vault',place:'测绘站供电线路',speaker:'乔安',exhibit:['cell'],
        line:'我们共用的电力刚好够开一次终端。我的背包里还有一节便携电芯。',notes:[
          ['便携电芯','使用一节补 3 电力，上限 12。结束回合不会回电，继电间还能抽取一次电力。'],
          ['任务终端','测绘站一级警戒下，现场破解花 2 行动点和 3 电力。若搭档站在终端旁，可从控制室远程破解，省 1 电力。']]},
      {title:'第三个信号',plate:'spire',place:'站内警戒网',speaker:'母船',exhibit:['reserve'],
        line:'再听见一种巡卫的回声，就说明站里已经发出增援令。留意面镜右上角的警戒表。',notes:[
          ['Ⅱ级 · 7 格','每次结束回合警戒加 1 格。到二级，枢纽镜头上线，破解终端多耗 1 电力。'],
          ['Ⅲ级 · 14 格','侦察机可扫描同舱掩体后的热源。安保阶段结束时，若巡逻线上有空舱，增援巡卫从那里入站，下个安保阶段起每轮 2 点。']]},
      {title:'失联预案',plate:'shore',place:'母船救援席',speaker:'母船',
        line:'如果只剩一人的信号，我会把敌机坐标发给幸存者。还能带回目录，就继续。',notes:[
          ['队友阵亡','装备落在原舱。事故舱会封住至多一半出口，幸存者此后每轮只有 1 点行动力。'],
          ['幸存者的舱图','接下来 3 轮可看到所有敌机的位置。独自破解终端时，先连接线路，下一轮留在原舱完成破解。']]},
      {title:'登钟前的清单',plate:'directory',place:'救生钟船坞',speaker:'乔安',exhibit:['intel','chip'],
        line:'每人四格。我给目录留三格，钟里见。',notes:[
          ['设施目录 · 必选','破解档案终端后点「物资」拾取。携带目录的人须在救生钟船坞点「救生钟」撤离。仍在站内的搭档也要亲自登钟。'],
          ['回收芯片 · 可选','回收柜开锁耗 1 电力。另行拾取芯片，占 1 格，随队员带出可得 3 经费。']]}
    ],
    return: [
      {title:'目录里的接线图',plate:'directory',place:'母船实验室',speaker:'沈博士',line:'目录上的两条线接在一起。一头锁着黑匣子，一头通向主控站的机器人中枢。我们终于知道从哪里解开它了。'},
      {title:'第二次下潜',plate:'spire',place:'主控站海域',speaker:'沈博士',line:'把这段核心程序传进主机，就能摧毁中枢。封锁一断，黑匣子里的 DNA 档案就能取回。',notes:[
        ['核心主机舱','先破解主机，再接入核心。留一人在舱内结束回合，安保行动后仍有人值守，上传才会确认。']]},
      {title:'返航窗口',plate:'crew',place:'主控站外',speaker:'母船',line:'我会等在救生钟上方。收到上传确认立刻返航，中枢一停，站内的独立巡卫就会进入最高警戒。',notes:[
        ['救生钟船坞','上传完成后，让仍在站内的队员各自登钟。至少一人生还，母船才能收到任务完成的回报。']]}
    ]
  };
  const openCargo={title:'其他站点的委托',plate:'directory',place:'母船货舱',speaker:'补给官',exhibit:['box','crate'],
    line:'档案站和物资站各有一件委托品。出发前，给负责运输的人腾出空位。',notes:[
      ['事故黑匣子 · 3 格','在档案站取出，由携带者登钟带回母船，完成回收委托。'],
      ['补给匣 · 2 格','物资站的任务货物。破解后拾取，由携带者登钟，完成补给委托。']]};
  const captions={guard:'抓捕巡卫',drone:'侦察机',reserve:'增援巡卫',cell:'便携电芯',shock:'电击枪',emp:'脉冲器',intel:'设施目录',chip:'回收芯片',box:'事故黑匣子',crate:'补给匣'};
  const acts = [null,['第一幕','在档案终端舱内取回设施目录'],['第二幕','从救生钟船坞返回母船'],
    ['第三幕','在主控站上传核心'],['最终幕','从救生钟船坞返回母船']];
  const node=(tag,cls,text)=>{
    const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;
  };
  const button=(cls,text)=>{const b=node('button',cls,text);b.type='button';return b};
  const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  const src=plate=>'/assets/story-'+plate+'.webp';
  let current=null, shell=null;
  function frame(){
    if(shell)return shell;
    shell=node('dialog','story-theatre');shell.id='story-scenes';shell.setAttribute('aria-labelledby','story-heading');
    shell.addEventListener('cancel',e=>e.preventDefault());
    shell.addEventListener('close',()=>{if(!shell.open&&current)end(current,'aborted')});
    document.body.append(shell);return shell;
  }
  function end(job,status){
    if(current!==job)return;
    current=null;clearTimeout(job.timer);
    job.animation?.cancel();job.events.abort();
    if(shell.open)shell.close();shell.replaceChildren();
    for(const key of ['act','storySequence','storyPage','storyMode'])delete shell.dataset[key];
    delete document.documentElement.dataset.storyActive;
    if(job.previous instanceof HTMLElement && job.previous.isConnected && job.previous.getClientRects().length){
      job.previous.focus({preventScroll:true});
    }
    job.resolve(status);
  }
  function abort(){if(current)end(current,'aborted')}
  function begin(mode){
    abort();const modal=frame(),previous=document.activeElement;let resolve;
    const promise=new Promise(ok=>{resolve=ok});
    const job={previous,resolve,promise,events:new AbortController(),timer:null,animation:null,closing:false};
    current=job;modal.dataset.storyMode=mode;document.documentElement.dataset.storyActive=mode;
    return job;
  }
  function listen(job,target,event,handler){target.addEventListener(event,handler,{signal:job.events.signal})}
  function show(focus){
    if(!shell.open)shell.showModal();focus.focus({preventScroll:true});
  }
  function leave(job,result,element,ms){
    if(current!==job||job.closing)return;
    job.closing=true;
    if(reduced()||!element.animate){end(job,result);return}
    const a=element.animate([{opacity:1},{opacity:0}],{duration:ms,easing:'ease-in-out',fill:'both'});
    job.animation=a;a.finished.then(()=>end(job,result),()=>{});
  }
  function dialogue(sequence,{replay=false,oldCargo=false,includeReturn=false}={}){
    const source=records[sequence];if(!Array.isArray(source))throw new RangeError('Unknown story sequence');
    const pages=replay&&sequence==='intro'
      ?[...source,...(oldCargo?[openCargo]:[]),...(includeReturn?records.return:[])]
      :source;
    const job=begin('dialogue'),modal=frame();modal.dataset.storySequence=sequence;
    const stage=node('article','story-reel'),head=node('header','story-header'),top=node('div','story-slate');
    const heading=node('h2');heading.id='story-heading';
    top.append(node('span','story-indicator'),node('span','',replay?'背景介绍':sequence==='intro'?'序幕':'幕间'),
      node('span','story-cut'),heading);
    const skip=button('story-skip',replay?'返回菜单':'跳过');skip.dataset.storySkip='';
    head.append(top,skip);
    const art=node('figure','story-image'),pic=node('img');pic.width=480;pic.height=188;pic.alt='';pic.draggable=false;
    const place=node('figcaption','story-location'),specimens=node('div','story-specimens');art.append(pic,specimens,place);
    const bottom=node('div','story-caption'),dialogEl=node('div','story-lines');
    dialogEl.setAttribute('aria-live','polite');dialogEl.setAttribute('aria-atomic','true');
    const controls=node('footer','story-transport'),index=node('span','story-counter'),meter=node('span','story-meter');
    meter.setAttribute('aria-hidden','true');
    for(let i=0;i<pages.length;i++)meter.append(node('i'));
    const previous=button('story-previous','上一页'),next=button('story-next','继续');next.dataset.storyNext='';previous.dataset.storyPrevious='';
    controls.append(index,meter,previous,next);
    bottom.append(dialogEl,controls);stage.append(head,art,bottom);modal.replaceChildren(stage);
    let i=0;
    function paint(){
      const page=pages[i];modal.dataset.storyPage=String(i+1);pic.src=src(page.plate);heading.textContent=page.title;
      const subjects=page.exhibit||[];
      specimens.replaceChildren(...subjects.map(id=>{
        const specimen=node('div','story-specimen');
        const art=['guard','drone','reserve'].includes(id)?window.HeistRoom.portrait(id):window.CrewPack.icon(id);
        specimen.append(art,node('span','',captions[id]));return specimen;
      }));
      art.classList.toggle('with-exhibits',subjects.length>0);
      place.replaceChildren(node('span','story-place-dot'),document.createTextNode(page.year?page.year+'　／　'+page.place:page.place));
      const label=node('span','story-speaker',page.speaker),words=node('p','story-words',page.line);
      dialogEl.replaceChildren(label,words);
      if(page.notes){
        const notes=node('dl','story-notes');
        for(const [name,detail] of page.notes){
          const row=node('div');row.append(node('dt','',name),node('dd','',detail));notes.append(row);
        }
        dialogEl.append(notes);
      }
      index.textContent=String(i+1).padStart(2,'0')+' / '+String(pages.length).padStart(2,'0');
      index.setAttribute('aria-label','第 '+(i+1)+' 页，共 '+pages.length+' 页');
      [...meter.children].forEach((seg,j)=>seg.toggleAttribute('data-lit',j<=i));
      previous.disabled=i===0;
      next.textContent=i===pages.length-1?(replay?'返回菜单':sequence==='intro'?'潜入测绘站':'前往主控站'):'下一页';
      if(pages[i+1]){const preload=new Image();preload.src=src(pages[i+1].plate)}
      if(i&&!reduced()&&pic.animate){
        pic.animate([{opacity:.62},{opacity:1}],{duration:230,easing:'ease-out'});
        dialogEl.animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:210,easing:'ease-out'});
      }
      bottom.scrollTop=0;dialogEl.scrollTop=0;
    }
    listen(job,previous,'click',event=>{if(i&&!job.closing&&event.detail<=1){i--;paint();if(!i)next.focus({preventScroll:true})}});
    listen(job,next,'click',event=>{
      if(job.closing||event.detail>1)return;
      if(i<pages.length-1){i++;paint()}else leave(job,'completed',stage,160);
    });
    listen(job,skip,'click',()=>leave(job,'skipped',stage,140));
    paint();show(next);return job.promise;
  }
  function act(number){
    const chapter=acts[number];if(!chapter)throw new RangeError('Unknown act');
    const job=begin('act'),modal=frame();modal.dataset.act=String(number);
    const card=node('section','story-intertitle'),caption=node('div','story-act-type');
    const title=node('h2','story-act-title',chapter[1]);title.id='story-heading';
    caption.append(node('p','story-act-number',chapter[0]),title);card.append(caption);card.tabIndex=-1;
    modal.replaceChildren(card);show(card);
    // Keep full contrast for three seconds. Reduced motion preserves reading time.
    // Fade the black field itself so the underlying playfield emerges with the text.
    job.timer=setTimeout(()=>leave(job,'completed',modal,440),3000);
    return job.promise;
  }
  window.StoryScenes=Object.freeze({dialogue,act,abort,get busy(){return current!==null}});
})();
