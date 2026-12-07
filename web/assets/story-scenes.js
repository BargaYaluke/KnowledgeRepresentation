/* Full-screen intertitles and illustrated transmissions. Pure presentation:
 * the campaign owner decides when to call these, and no scene posts actions. */
(() => {
  'use strict';
  const records = {
    intro: [
      {plate:'shore', place:'沿岸禁区', speaker:'观测署档案', year:'公元 2486 年',
        line:'人类与机器人开战后的第六年，沿岸的基因库陆续失守。人类最后一份完整的 DNA 档案，留在海底的一只黑匣子里。'},
      {plate:'vault', place:'海底基因库', speaker:'母船', line:'林澈、乔安，机器人封死了黑匣子。设施目录在测绘站的档案终端舱里。把它带回船，我们就能查到封锁线路。'},
      {plate:'crew', place:'测绘站外', speaker:'乔安', reply:'林澈', line:'测绘站到了。林澈，你听见母船了吗？', answer:'听见了。我去档案终端舱，救生钟船坞见。'}
    ],
    return: [
      {plate:'directory', place:'母船实验室', speaker:'沈博士', line:'目录上的两条线接在一起。一头锁着黑匣子，一头通向主控站的机器人中枢。我们终于知道从哪里解开它了。'},
      {plate:'spire', place:'主控站海域', speaker:'沈博士', reply:'母船', line:'把这段核心程序传进主机，就能摧毁中枢。封锁一断，黑匣子里的 DNA 档案就能取回。', answer:'收到。上传确认后立刻撤离。全站的巡卫都会收到警报。'}
    ]
  };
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
  function dialogue(sequence){
    const pages=records[sequence];if(!Array.isArray(pages))throw new RangeError('Unknown story sequence');
    const job=begin('dialogue'),modal=frame();modal.dataset.storySequence=sequence;
    const stage=node('article','story-reel'),head=node('header','story-header'),top=node('div','story-slate');
    top.append(node('span','story-indicator'),node('span','',sequence==='intro'?'序幕':'幕间'),
      node('span','story-cut'),node('h2','','黑匣子'));top.lastChild.id='story-heading';
    if(sequence==='return')top.lastChild.textContent='目录里的接线图';
    const skip=button('story-skip','跳过对话');skip.dataset.storySkip='';
    head.append(top,skip);
    const art=node('figure','story-image'),pic=node('img');pic.width=480;pic.height=188;pic.alt='';pic.draggable=false;
    const place=node('figcaption','story-location');art.append(pic,place);
    const bottom=node('div','story-caption'),dialogEl=node('div','story-lines');
    dialogEl.setAttribute('aria-live','polite');dialogEl.setAttribute('aria-atomic','true');
    const controls=node('footer','story-transport'),index=node('span','story-counter'),meter=node('span','story-meter');
    meter.setAttribute('aria-hidden','true');
    for(let i=0;i<pages.length;i++)meter.append(node('i'));
    const next=button('story-next','继续');next.dataset.storyNext='';
    controls.append(index,meter,next);
    bottom.append(dialogEl,controls);stage.append(head,art,bottom);modal.replaceChildren(stage);
    let i=0;
    function paint(){
      const page=pages[i];modal.dataset.storyPage=String(i+1);pic.src=src(page.plate);
      place.replaceChildren(node('span','story-place-dot'),document.createTextNode(page.year?page.year+'　／　'+page.place:page.place));
      const label=node('span','story-speaker',page.speaker),words=node('p','story-words',page.line);
      dialogEl.replaceChildren(label,words);
      if(page.reply){
        const reply=node('div','story-reply');reply.append(node('span','story-speaker',page.reply),node('p','story-words',page.answer));
        dialogEl.append(reply);
      }
      index.textContent=String(i+1).padStart(2,'0')+' / '+String(pages.length).padStart(2,'0');
      index.setAttribute('aria-label','第 '+(i+1)+' 页，共 '+pages.length+' 页');
      [...meter.children].forEach((seg,j)=>seg.toggleAttribute('data-lit',j<=i));
      next.textContent=i===pages.length-1?(sequence==='intro'?'潜入测绘站':'前往主控站'):'继续';
      if(pages[i+1]){const preload=new Image();preload.src=src(pages[i+1].plate)}
      if(i&&!reduced()&&pic.animate){
        pic.animate([{opacity:.62},{opacity:1}],{duration:230,easing:'ease-out'});
        dialogEl.animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:210,easing:'ease-out'});
      }
      bottom.scrollTop=0;dialogEl.scrollTop=0;
    }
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
