/* Presentation only. Game state commits immediately; a cancelled animation
   always leaves the real destination on screen. No external runtime or CDN. */
(() => {
  'use strict';
  function attach({field,map,mini,room,dialog,enabled}) {
    const preference=matchMedia('(prefers-reduced-motion: reduce)');
    const allowed=()=>enabled()&&!preference.matches&&!document.hidden&&typeof field.animate==='function';
    const ease='cubic-bezier(.22,.72,.19,1)';
    let chart=null, sheet=null, passage=null;

    function stopChart(){
      if(!chart)return;
      const job=chart;chart=null;job.tracks.forEach(t=>t.cancel());
      delete field.dataset.chartMotion;job.settle();
    }
    // Register the full diagram against the existing rooms on the mini display.
    // These are coordinates of already projected marks, never of unseen rooms.
    function miniTransform(){
      const box=map.getBoundingClientRect(),small=mini.getBoundingClientRect(),
        rooms=new Map(Array.from(mini.querySelectorAll('[data-mini-room]'),n=>[n.dataset.miniRoom,n.getScreenCTM()]));
      const pairs=Array.from(map.querySelectorAll('[data-room][data-cx]')).flatMap(n=>{
        const m=rooms.get(n.dataset.room);if(!m)return [];
        return [{x:+n.dataset.cx,y:+n.dataset.cy,u:m.e-box.left,v:m.f-box.top}];
      });
      if(!pairs.length)return 'matrix(.16,0,0,.16,'+(small.left-box.left)+','+(small.top-box.top)+')';
      const mean=k=>pairs.reduce((sum,n)=>sum+n[k],0)/pairs.length;
      const slope=(k,v)=>{
        const c=mean(k),m=mean(v),variance=pairs.reduce((s,n)=>s+(n[k]-c)**2,0);
        return variance>1?pairs.reduce((s,n)=>s+(n[k]-c)*(n[v]-m),0)/variance:0;
      };
      const rx=slope('x','u'),ry=slope('y','v'),sx=rx||ry||.16,sy=ry||rx||.16;
      return 'matrix('+sx+',0,0,'+sy+','+(mean('u')-sx*mean('x'))+','+(mean('v')-sy*mean('y'))+')';
    }
    function chartTo(toRoom,apply,settle){
      stopPassage();
      const diagram=map.querySelector('.chart-drawing'),annotations=Array.from(map.querySelectorAll('.chart-back,.chart-meter,.chart-legend'));
      const current=chart?{ink:getComputedStyle(map).opacity,transform:getComputedStyle(diagram).transform,
        labels:getComputedStyle(annotations[0]).opacity}:null;
      if(chart){chart.tracks.forEach(t=>t.cancel());chart=null}
      if(!allowed()){delete field.dataset.chartMotion;apply();return}
      field.dataset.chartMotion=toRoom?'closing':'opening';apply();
      const folded=miniTransform(),identity='matrix(1,0,0,1,0,0)',duration=toRoom?255:355;
      const options={duration,fill:'both',easing:toRoom?'cubic-bezier(.38,.03,.32,1)':'cubic-bezier(.24,.64,.22,1)'};
      const fade=map.animate([{opacity:current?.ink??(toRoom?1:0)},{opacity:toRoom?0:1}],options);
      fade.id=toRoom?'chart-stow':'chart-unfold';
      const registration=diagram.animate([{transform:current?.transform||(toRoom?identity:folded)},
        {transform:toRoom?folded:identity}],options);registration.id='chart-register';
      const from=current?.labels??(toRoom?1:0);
      const labels=annotations.map(n=>n.animate(toRoom?[{opacity:from},{opacity:0,offset:.57},{opacity:0}]
        :[{opacity:from},{opacity:from,offset:.28},{opacity:1}],options));
      chart={tracks:[fade,registration,...labels],settle};
      fade.finished.then(()=>{if(chart?.tracks[0]===fade)stopChart()},()=>{});
    }

    function stopSheet(){
      if(!sheet)return;
      const job=sheet;sheet=null;job.animation.cancel();delete dialog.dataset.sheetMotion;
    }
    function panel(open,done=()=>{},replace=false){
      if(!open&&sheet?.closing)return;
      const previous=sheet?getComputedStyle(dialog):null;
      const from=previous?{transform:previous.transform,opacity:previous.opacity}:null;
      stopSheet();
      if(!allowed()){done();return}
      const id=dialog.dataset.view||'panel';
      // When the player turns a page, keep the instrument case still. Fade
      // and shift the new page inside its case without flashing the backdrop.
      const target=open&&replace?dialog.querySelector('.modal-inner'):dialog;
      const docked={transform:'translate(0,0) scale(1)',opacity:1};
      const away=replace&&open?{transform:'translateX(8px)',opacity:.40}:
        {transform:'translateY('+ (id==='settings'?18:10)+'px) scale(.985)',opacity:0};
      const animation=target.animate([(!replace&&from)||(open?away:docked),open?docked:away],
        {duration:open?(replace?155:190):115,easing:open?ease:'cubic-bezier(.4,0,.8,.4)',fill:'both'});
      animation.id=id+(open?'-arrive':'-dismiss');
      dialog.dataset.sheetMotion=open?'opening':'closing';
      sheet={animation,closing:!open,done};
      animation.finished.then(()=>{if(sheet?.animation===animation){stopSheet();done()}},()=>{});
    }
    function stopPassage(){
      if(!passage)return;
      const job=passage;passage=null;job.animation.cancel();job.picture.remove();
    }
    // Only the two low-resolution painted layers are copied. Buttons and
    // focus targets remain live DOM and the cockpit stays fixed in the frame.
    function capture(direction) {
      stopPassage();
      if(!allowed()||room.hidden||!['n','s','w','e'].includes(direction))return null;
      const back=room.querySelector('#room-backdrop'),crew=room.querySelector('#room-crew');
      const picture=document.createElement('canvas');picture.width=back.width;picture.height=back.height;
      const ctx=picture.getContext('2d');if(!ctx)return null;
      ctx.drawImage(back,0,0);ctx.drawImage(crew,0,0);picture.className='passage-frame';picture.setAttribute('aria-hidden','true');
      return {picture,direction};
    }
    function travel(frame,arrive) {
      if(!frame||!allowed()){arrive();return}
      const {picture,direction}=frame;
      // The far side of the old room uncovers the new one first. The old
      // hull also slips a little, so east/west and ladder travel read spatially.
      const [crop,shift]={n:['100% 0 0 0','0,7%'],s:['0 0 100% 0','0,-7%'],
        e:['0 100% 0 0','-7%,0'],w:['0 0 0 100%','7%,0']}[direction];
      room.append(picture);
      const animation=picture.animate([{clipPath:'inset(0)',transform:'translate(0,0)'},
        {clipPath:'inset('+crop+')',transform:'translate('+shift+')'}],{duration:290,easing:'cubic-bezier(.45,.03,.23,1)',fill:'both'});
      animation.id='traverse-'+direction;passage={picture,animation,arrive};
      animation.finished.then(()=>{if(passage?.animation===animation){stopPassage();arrive()}},()=>{});
    }
    function sync(){
      if(allowed())return;
      stopChart();
      if(sheet){const {done}=sheet;stopSheet();done()}
      if(passage){const {arrive}=passage;stopPassage();arrive()}
    }
    preference.addEventListener('change',sync);
    document.addEventListener('visibilitychange',sync);
    return {chartTo,panel,stopSheet,capture,travel,stopPassage,sync};
  }
  window.FieldMotion={attach};
})();
