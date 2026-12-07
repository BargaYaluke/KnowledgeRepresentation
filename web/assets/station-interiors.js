/* Room interiors resolve from the physical room ID. Original raster environments
   load once per room. An offline illustration is used only after an image
   fails. Mission props, cover and doors stay in independent layers. */
(() => {
  'use strict';
  const W=480,H=198, K='#12232b',D='#1b333b',S='#324e54',M='#597473',L='#94a79a',
    O='#a67c56',A='#dbb77d',G='#8ec1af',C='#c2d6bc';
  const palettes={
    dock:['#223c46','#477278','#1a323c'], relay:['#383b36','#687065','#2f3836'],
    hub:['#273e43','#4e6867','#243a42'], control:['#263c43','#416166','#20333b'],
    gallery:['#224954','#436f75','#193d49'], supply:['#423e35','#736b53','#343a35'],
    pump:['#293f42','#556b64','#273936'], berth:['#343d40','#6a685b','#313b40'],
    ballast:['#324745','#617466','#283f40'], cable:['#323b3c','#575b53','#27383d'],
    mess:['#404a46','#827e65','#313f3d'], hatchway:['#293c42','#556b69','#203239'],
    sonar:['#283b42','#4c6061','#1b3037'], locker:['#394640','#697567','#2a3837'],
    walkway:['#214552','#496e73','#1b3640']
  };
  const plates=new Map();
  function ink(c) {
    function r(x,y,w,h,col){if(w<=0||h<=0)return;c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
    function line(x,y,X,Y,col,sz=1){const nx=Math.max(1,Math.ceil(Math.max(Math.abs(X-x),Math.abs(Y-y))));for(let i=0;i<=nx;i++)r(x+(X-x)*i/nx,y+(Y-y)*i/nx,sz,sz,col)}
    // Scan into one-pixel rows to keep curved and diagonal edges crisp.
    function poly(points,col){const ys=points.map(p=>p[1]);for(let y=Math.floor(Math.min(...ys));y<Math.ceil(Math.max(...ys));y++){const xs=[],sy=y+.5;for(let j=0,i=points.length-1;j<points.length;i=j++){const [x0,y0]=points[i],[x1,y1]=points[j];if((y0>sy)!==(y1>sy))xs.push(x0+(sy-y0)*(x1-x0)/(y1-y0))}xs.sort((a,b)=>a-b);for(let k=0;k<xs.length;k+=2){const x=Math.ceil(xs[k]-.5);r(x,y,Math.ceil(xs[k+1]-.5)-x,1,col)}}}
    function oval(x,y,rx,ry,col){for(let i=-Math.floor(ry);i<=ry;i++){const n=Math.round(rx*Math.sqrt(Math.max(0,1-(i/ry)**2)));r(x-n,y+i,n*2+1,1,col)}}
    function box(x,y,w,h,col,k=3){poly([[x+k,y],[x+w-k,y],[x+w,y+k],[x+w,y+h-k],[x+w-k,y+h],[x+k,y+h],[x,y+h-k],[x,y+k]],col)}
    function path(pts,col,width=1){for(let i=1;i<pts.length;i++)line(...pts[i-1],...pts[i],col,width)}
    function ring(x,y,rx,ry,col,inside){oval(x,y,rx,ry,col);oval(x,y,rx-3,ry-3,inside)}
    function cable(x,y,X,Y,sag,col,n=1){let old=[x,y];for(let i=1;i<=24;i++){const t=i/24,now=[x+(X-x)*t,y+(Y-y)*t+4*sag*t*(1-t)];path([old,now],col,n);old=now}}
    function brace(x,y,X,Y){line(x+1,y+2,X+1,Y+2,K,5);line(x,y,X,Y,S,4);line(x,y,X,Y,M)}
    function rivets(x,y,w,step=17){for(let i=x;i<=x+w;i+=step){r(i,y,2,2,K);r(i,y,1,1,L)}}
    function beam(x,y,w,h,tone=S){r(x,y,w,h,K);r(x,y,w,h-2,tone);r(x,y,w,1,M);rivets(x+4,y+2,w-7,27)}
    function glow(x,y,w){box(x-2,y-2,w+4,7,K,2);r(x,y,w,3,A);r(x+1,y,w-2,1,'#f2dba3')}
    function meter(x,y,rad=8){oval(x,y,rad+2,rad+2,K);oval(x,y,rad,rad,L);oval(x,y,rad-2,rad-2,'#aeb6a2');line(x,y,x+rad*.45,y-rad*.56,D);r(x-1,y,3,1,O)}
    function pipe(pts,w=8,tone=M){path(pts,K,w+2);path(pts.map(([x,y])=>[x+1,y]),tone,w);path(pts.map(([x,y])=>[x+2,y+1]),'#8c9885',1)}
    return {r,line,poly,oval,box,path,ring,cable,brace,rivets,beam,glow,meter,pipe}
  }
  function sea(p,x,y,w,h){const {r,poly,oval,line}=p;
    r(x,y,w,h,'#47757c');r(x,y+h*.29,w,h*.72,'#3e6870');
    for(const [a,b] of [[.16,.26],[.66,.74]])poly([[x+w*a,y],[x+w*b,y],[x+w*(b-.13),y+h*.73],[x+w*(a-.07),y+h*.74]],'#568285');
    const reef=(level,amp,col,phase)=>{const pts=[[x,y+h]];for(let dx=0;dx<=w;dx+=4)pts.push([x+dx,y+h*level+Math.sin(dx*.044+phase)*amp+Math.sin(dx*.141)*amp*.24]);pts.push([x+w,y+h*level],[x+w,y+h]);poly(pts,col)};
    reef(.71,9,'#355c67',2);reef(.89,8,'#2c505b',1);
    for(let i=0;i<8;i++){const xx=x+w*(.57+i*.034),yy=y+h*(.45+Math.sin(i*1.7)*.08);oval(xx,yy,2,1,'#345a64');line(xx-2,yy,xx-4,yy-1,'#345a64')}
  }
  const designs={
    dock(p){const {r,poly,oval,box,beam,path,line,cable,glow,ring}=p;
      // A flooded slipway with a single survey sub suspended from its gantry.
      sea(p,0,0,480,198);
      // Offset derrick, load blocks and umbilical frame the little workboat.
      poly([[0,0],[171,0],[154,11],[57,22],[29,89],[0,117]],'#162f38');
      path([[2,89],[37,17],[151,3]],'#607a76',3);
      path([[0,72],[26,16],[111,4]],'#9b8869');
      for(const [x,y,h] of [[117,9,43],[175,6,38]]){r(x,y,2,h,'#203943');box(x-4,y+h,10,9,K,2);p.ring(x+1,y+h+5,4,4,O,D);path([[x,y+h+8],[x-4,y+h+28]],D,2)}
      cable(58,16,160,79,23,'#213b43',2);cable(63,15,158,80,19,'#65807b');
      // Broad ballast tanks sit behind a steel frame and an offset glazed pressure cabin.
      poly([[96,87],[108,76],[143,71],[174,69],[190,75],[202,87],[201,101],[186,114],[113,114],[96,105]],K);
      poly([[100,86],[113,78],[149,74],[149,92],[105,97]],'#bf8453');
      poly([[103,94],[154,88],[163,103],[147,109],[102,104]],'#775648');
      poly([[142,72],[151,60],[174,58],[186,65],[195,76],[194,86],[147,91]],'#213a42');
      poly([[150,71],[155,63],[166,62],[164,75],[148,79]],'#82b2af');
      poly([[169,62],[174,62],[184,67],[190,75],[188,80],[166,76]],'#57878b');
      path([[151,69],[155,63],[166,62]],'#d3d1ac');path([[178,64],[185,69],[189,74]],'#a1c0ac');
      poly([[151,84],[172,78],[189,82],[197,85],[197,93],[163,97],[145,94]],'#b78c64');
      path([[150,85],[172,79],[187,82]],'#e3c38e',2);
      poly([[91,85],[84,77],[78,77],[81,91],[77,101],[82,106],[95,101],[103,94]],'#344f54');
      ring(92,96,9,10,K,'#526d6c');path([[87,91],[96,102],[93,95],[98,90]],L);
      for(const x of [115,126,138]){line(x,81,x-3,92,'#514f46',2);line(x+2,80,x-1,90,'#d8ac78')}
      path([[107,104],[115,118],[177,118],[188,108]],'#283f43',3);path([[106,119],[179,119],[193,112]],'#9da597',2);
      path([[191,99],[207,107],[216,97],[228,100]],'#263e43',4);path([[193,99],[207,105],[215,96],[224,98]],'#a38c66',2);
      path([[225,97],[231,96],[233,91]],L);path([[225,100],[231,103],[236,101]],M);
      oval(197,89,3,3,'#f1cb8c');r(154,67,3,1,'#bad0bb');r(151,100,9,2,'#ccc3a0');
      p.rivets(111,102,31,7);box(123,66,12,7,K,2);r(126,64,7,3,M);
      poly([[369,0],[385,0],[480,114],[480,141]],'#1e3840');path([[385,0],[479,113]],'#627976',2);
      p.cable(326,-3,458,47,23,'#1b323b',3);p.cable(332,-3,456,48,19,'#4d6463');
      for(const [x,y] of [[256,119],[279,120],[299,109],[310,116],[333,130]]){r(x,y,2,26,'#315862');r(x-3,y+5,4,2,'#315862')}    },
    relay(p){const {r,box,beam,line,poly,ring,rivets}=p;beam(0,23,480,10);beam(0,157,480,8);
      box(53,42,345,108,K,5);r(57,46,337,99,'#474b40');
      for(let i=0;i<3;i++){const y=51+i*9;r(48+i*8,y,344-i*15,4,'#795c44');r(48+i*8,y,343-i*15,1,'#b28b61')}
      for(let i=0;i<5;i++){const x=79+i*65,yy=72+(i%2)*8;
        r(x,54,4,yy-50,O);p.oval(x+2,yy+1,8,3,K);r(x-3,yy,11,50,'#969b87');
        for(let j=0;j<6;j++){const Y=yy+4+j*7;poly([[x-10,Y],[x+12,Y],[x+16,Y+3],[x+10,Y+5],[x-6,Y+5],[x-12,Y+3]],'#b4b29a');r(x-11,Y+3,25,2,'#777f70')}
        box(x-12,133,30,10,S,2);r(x-13,142,32,3,O);line(x+3,145,x+3,154,O,3)}
      p.pipe([[12,37],[28,37],[28,141],[42,150]],5);rivets(63,149,320,27);
      r(111,165,125,15,D);rivets(115,170,112,14);p.glow(172,19,23);
    },
    control(p){const {r,box,line,poly,beam,oval,path}=p;
      poly([[24,142],[48,39],[83,24],[338,24],[369,44],[385,141]],'#172c34');
      box(66,35,244,88,K,6);box(72,40,233,76,'#486d68',4);box(76,44,224,67,'#294c4d',3);
      for(let i=0;i<7;i++)r(80+i*30,46,1,62,'#345654');for(let i=0;i<4;i++)r(77,48+i*16,219,1,'#345654');
      for(let i=0;i<5;i++){const pts=[];for(let x=0;x<178;x+=3)pts.push([91+x,59+i*9+Math.sin(x*.047+i*.46)*7+Math.sin(x*.115)*2]);path(pts,i===2?'#a1c5a6':'#698d7d')}
      for(const x of [125,208,256]){r(x-2,73,5,1,A);r(x,71,1,5,A)}
      for(let i=0;i<3;i++){box(321,46+i*24,26,17,'#525f58',2);r(325,51+i*24,15,2,i===1?O:G)}
      poly([[50,124],[331,124],[362,149],[28,149]],M);poly([[28,149],[362,149],[353,175],[37,175]],D);
      for(let i=0;i<7;i++){const x=56+i*37;for(let j=0;j<3;j++)r(x+j*5,135,3,2,j?L:A);line(x-3,142,x+19,142,S)}
      [97,264].forEach(x=>{box(x,135,27,21,K,4);box(x+2,135,23,16,'#706956',3);r(x+12,156,4,19,M);r(x+4,175,20,2,D)});
      beam(0,12,480,5);p.glow(372,53,22)
    },
    hub(p){const {poly,r,beam,rivets,box}=p;
      const arc=(x,y,w,h,th,col)=>poly([[x,y+h],[x,y+th],[x+th,y],[x+w-th,y],[x+w,y+th],[x+w,y+h]],col);
      arc(12,9,456,175,53,'#59706b');arc(23,18,434,167,53,'#233c43');
      arc(59,36,355,143,50,'#819184');arc(66,43,340,136,48,'#324f54');
      arc(91,57,292,119,39,'#5e7470');arc(96,61,282,115,36,'#263f45');
      arc(126,74,222,97,30,'#58716d');arc(131,78,210,91,29,'#1e333b');
      for(const [x,y] of [[39,62],[92,76],[135,91],[348,76],[403,56]])p.glow(x,y,12);
      p.path([[12,188],[162,142],[313,142],[467,188]],M,2);
      for(const x of [92,181,292,383])p.line(x,195,226+(x-226)*.29,144,'#495f5f');
      r(166,41,95,4,D);p.rivets(169,42,85,12);box(180,87,99,48,K,6);r(186,94,85,4,S);
      for(let i=0;i<7;i++)r(189+i*12,105,4,18,'#32484c');
    },
    gallery(p){const {poly,r,oval,brace,beam,path}=p;
      sea(p,0,6,480,157);
      // Southern right whale beyond the viewport: smooth outline, broad flukes and pectoral fin.
      poly([[62,75],[82,82],[109,76],[140,65],[170,60],[195,61],[220,68],[233,74],[235,81],[225,88],[204,92],[167,96],[138,93],[112,86],[83,88],[63,100],[67,88],[49,82]],'#325662');
      poly([[161,90],[153,106],[146,111],[144,106],[149,91]],'#2e515c');p.line(216,77,219,77,'#78978e');
      [37,143,309,445].forEach((x,i)=>{const lean=i<2?-10:9;brace(x+lean,5,x,156);r(x-6,153,15,6,M)});
      poly([[0,0],[480,0],[480,12],[414,18],[327,21],[141,21],[43,14],[0,11]],S);
      poly([[0,149],[53,155],[146,161],[318,161],[432,155],[480,149],[480,169],[0,169]],M);
      beam(0,168,480,7);for(const x of [53,136,295,405])r(x,174,4,24,S)
    },
    supply(p){const {r,box,beam,oval,ring,poly}=p;
      box(40,29,270,107,K,4);box(43,32,263,101,'#756b50',3);
      for(let x=49;x<299;x+=8)for(let y=38;y<130;y+=8)r(x,y,1,1,'#4e5041');
      [64,90,114,144,172].forEach((x,i)=>{let y=46+(i%2)*9;p.ring(x,y+11,6,8,K,'#9caa96');r(x-3,y+3,6,8,'#756b50');r(x-2,y+18,4,26+i*4,L);r(x-1,y+20,1,21,C);r(x-3,y+43+i*4,6,5,S)});
      r(198,58,64,5,D);for(let i=0;i<5;i++){let x=200+i*12;r(x,53,5,30,'#7a5743');r(x,53,2,28,O);r(x+1,82,2,17,M)}
      beam(27,139,365,7,'#8d7857');r(42,146,7,44,D);r(369,146,7,44,D);
      for(let i=0;i<3;i++){box(245,147+i*11,103,11,'#4c594e',2);r(285,149+i*11,23,2,L)}
      box(103,126,37,13,D,3);r(96,121,22,7,M);r(117,115,12,10,M);r(100,118,9,6,O);
      p.glow(204,22,51);p.pipe([[339,39],[345,33],[444,33]],5)
    },
    pump(p){const {r,oval,ring,box,pipe,beam,meter,path}=p;
      pipe([[0,76],[89,76],[122,100],[151,100]],15,'#667668');pipe([[200,80],[200,39],[239,26],[479,26]],13,'#6d7867');
      box(149,156,175,9,K,2);r(160,141,18,16,S);r(265,139,20,18,S);
      box(204,86,121,52,K,10);box(206,89,114,44,'#59716a',8);
      for(let i=0;i<12;i++){r(219+i*7,91,3,39,'#324d4d');r(218+i*7,91,1,38,'#809180')}
      ring(177,112,47,45,K,'#566e65');ring(176,111,37,36,'#80907a','#425e59');
      ring(176,111,24,23,'#61796a','#3d5652');ring(176,111,8,8,K,O);
      for(let i=0;i<8;i++){const a=i*Math.PI/4;p.oval(176+32*Math.cos(a),111+32*Math.sin(a),2,2,L)}
      meter(91,66,8);p.pipe([[328,108],[354,108],[367,121],[467,121]],6);p.glow(128,26,25);
      beam(41,166,359,8);r(300,159,28,4,O);
    },
    berth(p){const {r,box,line,path,beam,cable,poly}=p;
      box(29,26,359,132,K,7);r(36,32,345,120,'#3e4644');
      for(const [x,y,w] of [[46,46,134],[208,49,151],[43,103,139],[214,104,146]]){
        r(x-2,y-4,3,41,M);r(x+w-1,y-4,3,41,M);
        poly([[x,y+11],[x+14,y+17],[x+36,y+23],[x+w-27,y+24],[x+w,y+12],[x+w-1,y+28],[x+w-22,y+33],[x+43,y+33],[x+13,y+26]],'#8d8b70');
        cable(x,y+11,x+w,y+12,14,L,2);
        box(x+15,y+13,26,8,'#aaae91',3);r(x+52,y+24,39,5,'#596b63');
        beam(x-2,y+36,w+3,3)}
      cable(16,25,433,25,8,S);poly([[193,27],[222,28],[211,50],[206,75],[196,82],[190,81]],'#9c8066');
      for(const x of [193,198,204])line(x,33,x-1,71,'#6e6458');p.glow(111,37,16);p.glow(286,95,13);
      r(95,161,85,6,'#6f6552');r(102,168,4,21,D);r(168,168,4,21,D);
      box(292,151,34,12,'#736653',2);r(301,152,4,10,M)
    },
    ballast(p){const {r,box,oval,ring,path,beam,pipe}=p;
      for(const [x,y,w,h] of [[115,105,59,69],[288,106,65,66]]){
        oval(x,y,w,h,K);oval(x,y,w-3,h-3,'#66796b');oval(x-7,y-1,w-14,h-4,'#84917a');
        r(x-w/2,y-39,5,63,'#99a18b');r(x-w+4,y-1,w*2-7,5,'#50685e');r(x-w+4,y,w*2-7,1,'#acb099');
        r(x-19,y-h-3,38,6,S);r(x-8,y-h-10,15,9,M);
        for(const dx of [-28,21]){r(x+dx,y+h-12,8,18,S);r(x+dx-3,y+h+4,14,3,L)}
        ring(x+22,y+15,11,10,'#475954','#64756a');p.rivets(x+16,y+10,12,4)}
      pipe([[104,31],[104,18],[292,18],[292,32]],5);box(191,58,21,84,K,4);
      r(198,65,5,69,'#445957');r(198,97,5,37,'#85b3a2');for(let i=0;i<10;i++)r(205,68+i*6,i%3?3:5,1,L);
      beam(18,181,451,6);p.glow(371,43,22)
    },
    cable(p){const {r,oval,ring,cable,beam,path,poly}=p;
      for(let i=0;i<4;i++)cable(-15,24+i*4,482,16+i*4,24+i*2,i===2?'#8c795c':'#4d5b55',3);
      beam(0,17,480,5);[57,196,325,423].forEach(x=>{r(x,20,4,37,D);r(x-4,51,13,3,M)});
      for(let i=0;i<6;i++)cable(50+i*4,50,313+i*4,48,64+i*3,i%2?'#586762':'#242f34',3);
      ring(181,126,49,49,K,'#716c59');ring(181,126,43,43,'#a19574','#3b4543');
      for(let i=0;i<4;i++)ring(181,126,36-i*6,36-i*6,i%2?'#7d7964':'#626e60','#394542');
      ring(181,126,9,9,'#b29a71',S);p.line(181,125,200,148,'#b19a73',3);
      poly([[162,162],[143,180],[218,180],[199,162],[190,168],[175,169]],M);
      p.cable(216,151,345,157,19,'#8c7962',3);p.glow(349,52,24);p.rivets(34,186,387,43)
    },
    mess(p){const {r,oval,box,poly,line,beam,ring}=p;
      box(62,37,280,74,K,10);sea(p,72,44,258,58);[146,242].forEach(x=>r(x,43,4,60,S));
      for(const [x,len] of [[102,39],[289,51]]){r(x,0,2,len,K);poly([[x-3,len],[x+4,len],[x+13,len+10],[x-12,len+10]],'#48514b');r(x-10,len+10,21,2,A)}
      poly([[67,117],[305,117],[342,132],[45,132]],'#9e8d6b');r(45,132,298,5,'#675d4b');
      for(const x of [77,276]){r(x,137,7,38,S);r(x-8,174,25,3,M)}
      for(const [x,y] of [[90,109],[236,108],[254,110]]){box(x,y,8,9,'#b6b79c',1);r(x+8,y+2,3,5,L);r(x+8,y+3,2,2,'#475851');r(x,y,8,2,'#65766b')}
      poly([[77,148],[288,148],[312,156],[62,156]],'#85775c');r(62,156,249,4,D);
      r(75,160,5,21,M);r(294,160,5,21,M);p.glow(376,64,14);p.beam(0,185,480,5)
    },
    hatchway(p){const {poly,path,line,r,glow}=p;const vx=310,vy=101;
      poly([[0,0],[480,0],[vx,vy]],'#425656');poly([[480,0],[480,198],[vx,vy]],'#30484c');
      poly([[0,198],[480,198],[vx,vy]],'#475e5e');poly([[0,0],[vx,vy],[0,198]],'#354e53');
      const edges=[[0,21],[53,0],[423,0],[480,26],[480,179],[434,197],[42,197],[0,166]];
      for(const [x,y] of edges)line(x,y,vx,vy,'#829289',2);
      for(const t of [1.02,.74,.53,.38,.26,.17]){
        const points=edges.map(([x,y])=>[vx+(x-vx)*t,vy+(y-vy)*t]);points.push(points[0]);
        path(points,K,Math.max(2,8*t));path(points.map(([x,y])=>[x+1,y+1]),'#5a706c',Math.max(1,3*t));
        const ax=vx+(136-vx)*t,ay=vy+(22-vy)*t;glow(ax,ay,Math.max(3,39*t))}
      for(let i=0;i<2;i++)p.cable(21,49+i*6,299,100+i,9,'#192f37',2);
      r(302,96,15,10,D);r(304,97,10,2,G)
    },
    sonar(p){const {r,ring,box,oval,line,beam,cable,path}=p;
      for(let i=0;i<24;i++){const x=14+i*20;path([[x,42],[x+7,35],[x+12,42],[x+12,128],[x+6,135],[x,128]],'#3d5051',3)}
      ring(173,96,70,69,K,'#697b6e');ring(173,96,63,62,'#879583','#345651');
      for(const rr of [51,36,20]){ring(173,96,rr,rr,'#608170','#345651')}
      p.poly([[173,96],[198,51],[208,58]],'#668d75');line(173,96,208,58,G);
      line(121,96,226,96,'#709080');line(173,45,173,147,'#709080');
      for(const [x,y] of [[153,114],[192,79],[198,82],[147,76]])r(x,y,3,2,C);
      box(256,76,61,48,'#53665d',4);r(262,82,49,19,D);
      for(let i=0;i<12;i++)r(264+i*4,97-(i*13%12),2,i*13%12,'#99ad90');
      p.meter(270,112,6);p.meter(296,112,6);cable(316,98,345,134,27,M,2);
      beam(70,169,290,7);p.glow(343,42,15)
    },
    locker(p){const {r,box,line,beam,poly,oval}=p;
      for(let i=0;i<7;i++){const x=40+i*53;
        box(x,26,50,124,K,3);box(x+2,29,46,118,i===2?'#23363a':i%2?'#56665b':'#647061',2);
        if(i===2){r(x+7,34,36,3,M);p.line(x+23,38,x+23,46,L);
          poly([[x+9,54],[x+20,47],[x+28,48],[x+38,57],[x+36,83],[x+31,81],[x+29,111],[x+22,111],[x+19,84],[x+17,109],[x+11,109],[x+12,80],[x+7,83]],'#899585');
          r(x+11,58,20,3,M);r(x+14,112,18,8,'#495a50');r(x+3,142,40,2,O);
          poly([[x+47,27],[x+59,33],[x+59,144],[x+47,149]],M);continue}
        for(let j=0;j<4;j++)r(x+10,43+j*4,29,2,'#394a43');
        r(x+7,86,3,12,L);r(x+11,87,2,4,K);r(x+14,32,18,4,'#a5a389');r(x+17,33,8+i,1,S);
        r(x+4,139,42,1,M)}
      p.beam(33,151,377,5);poly([[83,157],[261,157],[285,165],[67,165]],'#9a896a');
      r(67,165,218,4,'#5d584a');for(const x of [78,260]){r(x,169,5,19,D);r(x-4,188,14,2,M)}p.glow(150,16,57)
    },
    walkway(p){const {r,poly,beam,brace,line,path}=p;
      sea(p,0,0,480,171);for(const [x,y,w] of [[17,89,69],[318,59,49],[397,78,38]]){
        r(x,y,w,67,'#355a63');r(x+5,y-7,w-10,8,'#355a63');
        for(let i=0;i<5;i++)r(x+5+i*7,y+12,3,2,'#71928e');r(x+w/2,y-23,2,19,'#3d6167')}
      poly([[0,150],[480,148],[480,198],[0,198]],'#365e65');for(let i=0;i<35;i++)r(i*41%469,157+(i*17%37),4+i%11,1,'#5a7e7c');
      beam(0,127,480,7);for(let x=-20;x<480;x+=60){brace(x,136,x+30,159);brace(x+30,159,x+58,136);r(x,98,3,28,S)}
      p.line(0,97,480,97,M,2);p.line(0,111,480,111,'#456466');
      for(const x of [32,365]){brace(x,5,x+68,128);brace(x+3,5,x+3,128)}
      beam(0,3,480,8);p.glow(59,12,16)
    }
  };
  // Film-like exposure with just a few steps per ramp. Light is tied to real
  // objects (a window, reading lamp, CRT or pendant), not to a moving overlay.
  const lightPlots={
    dock:[167,80,149,69,'cool'],relay:[159,56,174,93,'warm'],control:[167,70,126,64,'mint'],
    hub:[258,91,165,74,'cool'],gallery:[174,65,208,98,'cool'],supply:[173,64,141,83,'warm'],
    pump:[155,69,120,89,'warm'],berth:[116,67,116,58,'warm'],ballast:[197,74,167,84,'mint'],
    cable:[182,102,121,72,'warm'],mess:[171,86,143,79,'warm'],hatchway:[305,98,109,53,'cool'],
    sonar:[174,92,92,87,'mint'],locker:[178,77,151,89,'warm'],walkway:[223,48,192,83,'cool']
  };
  function expose(c,id) {
    const ctx=c.getContext('2d'),im=ctx.getImageData(0,0,W,H),data=im.data;
    const [lx,ly,rx,ry,temp]=lightPlots[id]||lightPlots.hub;
    const cast=temp==='warm'?[19,10,-1]:temp==='mint'?[1,17,9]:[1,13,19];
    const dither=[0,2,3,1], tones=new Uint8ClampedArray(data);
    for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i+=4){
      const xx=(x-lx)/rx,yy=(y-ly)/ry,pool=1/(1+xx*xx+yy*yy);
      const vignette=((x-235)/260)**2*.16+((y-94)/120)**2*.05;
      const phase=dither[((x&1)<<1)|(y&1)]*.17;
      const exposure=Math.round((.70+.48*pool-vignette)*21+phase)/21;
      // Short islands of worn paint follow material planes and directional edge light.
      const n=(Math.imul((x>>2)+53,83492791)^Math.imul((y>>1)+71,19349663))>>>0;
      const patina=n%73<5 && ((x+y+n)%5<3)?(n%2?5:-5):0;
      const rim=(x&&y&&tones[i+1]-tones[i-W*4+1]>19&&tones[i+1]>65)?3:0;
      const shoulder=(1-pool)*.75+(x/W)*.24;
      for(let ch=0;ch<3;ch++)data[i+ch]=Math.max(0,Math.min(255,(data[i+ch]-37)*(exposure*1.10)+31+cast[ch]*pool+[ -8,-2,9 ][ch]*shoulder+patina+rim));
    }
    ctx.putImageData(im,0,0)
  }
  function surfaceDetails(p,id){
    const {r,line,poly,path,oval,ring,box,cable,beam}=p;
    if(id==='dock'){
    }else if(id==='relay'){
      for(let i=0;i<5;i++){const x=72+i*65;box(x,153,18,6,M,1);r(x+3,155,3,1,A);r(x+9,155,4,1,K)}
      for(let i=0;i<3;i++){r(34,64+i*21,6,3,O);r(32,64+i*21,2,3,L)}
    }else if(id==='control'){
      r(85,49,26,2,'#8aa792');r(85,53,12,1,M);
      for(let x=82;x<291;x+=13)r(x,106,1,x%2?2:3,'#688779');
      for(let i=0;i<4;i++){r(330+i*6,121,3,3,i<2?O:S)}
    }else if(id==='hub'){
      for(const [x,y] of [[29,91],[78,98],[100,116],[352,98],[394,79],[433,87]]){r(x,y,3,1,L);r(x+1,y+4,2,1,K)}
      for(const x of [189,210,230,250])poly([[x,150],[x+5,150],[x+8,153],[x+3,153]],'#8b8267');
    }else if(id==='gallery'||id==='walkway'){
      const tower=id==='gallery'?353:274;poly([[tower-9,106],[tower-4,102],[tower+12,102],[tower+17,106],[tower+17,113],[tower-9,113]],'#41636a');
      r(tower+5,93,1,10,'#51747a');r(tower,114,2,14,'#44656c');
      for(let i=0;i<4;i++)r(tower-4+i*4,106,2,1,'#789190');
      if(id==='gallery'){for(const [x,y] of [[75,165],[161,166],[332,164],[420,158]]){r(x,y,5,2,S);r(x+2,y,1,1,L)}}
    }else if(id==='supply'){
      box(184,126,13,12,'#617063',1);r(186,123,8,4,L);r(186,131,8,3,O);
      for(const [x,y] of [[60,131],[154,136],[210,136],[257,134]]){r(x,y,10,1,M);r(x+2,y-1,3,1,L)}
    }else if(id==='pump'){
      r(163,139,27,5,'#6b7665');r(165,141,8,1,K);r(175,141,6,1,L);
      for(const x of [41,71,348,401]){r(x,75-(x>320?49:0),5,17-(x>320?3:0),S);r(x,75-(x>320?49:0),1,17-(x>320?3:0),L)}
      r(249,94,35,3,'#718477');r(254,95,16,1,'#b1b198');
    }else if(id==='berth'){
      for(const [x,y] of [[107,69],[280,73],[106,126],[279,129]])for(let j=0;j<3;j++)line(x+j*4,y,x+2+j*4,y+4,'#6b786a');
      r(364,94,10,16,'#8d8b74');r(366,96,6,7,'#465a58');p.line(366,104,371,100,M);
    }else if(id==='ballast'){
      for(const [x,y] of [[87,68],[251,68],[253,123]]){r(x,y,21,4,'#788678');r(x+3,y+1,7,1,'#b6b398');r(x+11,y+1,6,1,S)}
      for(let x=156;x<278;x+=23){r(x,17,3,9,S);r(x,17,1,8,L)}
    }else if(id==='cable'){
      for(const [x,y] of [[82,91],[269,105],[286,91],[116,113]]){line(x,y,x+2,y+5,'#958d70',2)}
      p.box(337,140,21,10,K,2);r(340,141,15,7,'#776d59');r(345,142,5,3,L);
    }else if(id==='mess'){
      oval(159,124,12,2,'#747663');oval(159,123,10,2,'#a3a38a');oval(159,123,6,1,'#858c78');
      for(const x of [149,263]){line(x,129,x+14,129,'#7f725a');line(x+3,128,x+8,128,'#aa9672')}
    }else if(id==='hatchway'){
      for(const [x,y] of [[18,65],[104,77],[161,91],[388,73],[345,94]]){box(x,y,8,5,M,1);r(x+2,y+2,3,1,A)}
    }else if(id==='sonar'){
      cable(333,128,351,123,16,K,2);p.path([[319,140],[316,131],[319,124],[326,121],[332,122],[336,130],[335,137]],M,2);
      p.box(316,134,6,10,'#7f846e',2);p.box(331,132,6,9,'#7f846e',2);
      for(let i=0;i<8;i++)r(164+i*3,154,1,1,L)
    }else if(id==='locker'){
      for(const [x,y] of [[82,119],[213,78],[323,128],[106,105]]){line(x,y,x-2,y+3,'#83907b');r(x-3,y+4,2,1,'#798675')}
      r(157,59,10,2,L);r(155,71,15,2,'#5d7269');r(161,71,4,2,O);
    }
  }
  // Human traces painted at the native resolution of the rear plate.
  function dressing(p,id){
    const {r,poly,path,line,cable,box,oval}=p,iron='#253b44',rust='#ad7854',edge='#d1a879',paper='#b1b09a';
    function tag(x,y,w=10){r(x,y,w,7,'#525951');r(x+1,y+1,w-2,5,paper);r(x+2,y+2,w-4,1,'#6e776a');r(x+2,y+4,w-6,1,'#858978')}
    function chain(x,y,n){for(let i=0;i<n;i++){r(x+(i%2),y+i*4,2,4,iron);r(x+(i%2),y+i*4,1,2,'#7e8a7b')}}
    function lamp(x,y){r(x-1,y-13,2,13,iron);poly([[x-3,y],[x+3,y],[x+8,y+5],[x-8,y+5]],'#475854');r(x-6,y+5,13,2,'#edbb80');r(x-4,y+6,8,1,'#ffe0a1')}
    function workboard(x,y){box(x,y,37,23,'#303f40',2);r(x+2,y+2,33,19,'#785f4f');tag(x+4,y+3);tag(x+19,y+9,12);r(x+17,y+4,8,3,'#b38b5c')}
    function satchel(x,y){box(x,y,21,11,'#534c43',3);box(x+2,y+1,17,6,'#9c7854',2);r(x+4,y+2,11,1,edge);r(x+14,y+4,2,5,paper);path([[x+3,y],[x+6,y-4],[x+13,y-4],[x+16,y]],'#785c46')}
    function valve(x,y){oval(x,y,7,7,iron);p.ring(x,y,6,6,'#a66e55',iron);path([[x-4,y-3],[x+4,y+3]],rust);line(x,y-5,x,y+4,rust);r(x-1,y-1,3,2,edge)}
    function boots(x,y){for(let i=0;i<2;i++){const xx=x+i*8;r(xx,y-i,5,7,'#5b5548');r(xx,y-i,5,1,O);box(xx-3,y+6-i,9,4,iron,1)}}
    function thermos(x,y){r(x+1,y,5,2,'#9a927e');box(x,y+2,7,14,'#3e5859',2);r(x+1,y+4,1,8,L);r(x+1,y+13,5,2,'#b6a987')}
    function paintMark(x,y){r(x,y,17,5,'#8a634b');for(let i=0;i<3;i++)line(x+2+i*5,y+3,x+5+i*5,y,'#d0a374')}
    switch(id){
      case 'dock':chain(37,-3,17);lamp(284,26);break;
      case 'relay':workboard(400,67);chain(21,-2,13);valve(32,117);paintMark(324,145);break;
      case 'hub':workboard(28,103);lamp(273,77);poly([[208,139],[242,139],[276,167],[167,167]],'#395355');r(217,138,15,1,'#82918a');break;
      case 'control':tag(57,114,15);thermos(308,114);satchel(254,161);cable(379,37,423,90,21,iron,2);break;
      case 'gallery':chain(18,-3,15);r(282,142,16,4,'#667978');r(287,138,5,4,'#597375');path([[287,139],[285,135],[292,131],[298,133]],iron,3);break;
      case 'supply':workboard(373,69);satchel(308,127);lamp(77,29);r(131,134,25,3,edge);break;
      case 'pump':valve(355,111);paintMark(229,151);chain(49,-3,15);tag(303,99,11);break;
      case 'berth':boots(116,178);satchel(71,91);workboard(400,64);r(223,136,19,4,'#a0755f');break;
      case 'ballast':valve(202,151);tag(93,88,17);paintMark(272,88);chain(384,-2,18);break;
      case 'cable':chain(349,-3,15);paintMark(150,173);satchel(335,152);workboard(390,76);break;
      case 'mess':thermos(205,105);r(133,122,22,2,paper);r(137,120,17,2,'#849084');boots(301,169);tag(350,73,13);break;
      case 'hatchway':workboard(29,80);paintMark(102,138);chain(72,-2,12);break;
      case 'sonar':tag(253,135,14);thermos(278,151);path([[138,149],[145,156],[162,160]],'#6e8a79');break;
      case 'locker':satchel(198,149);boots(144,175);tag(101,65,10);r(271,77,8,7,'#ad8268');break;
      case 'walkway':chain(39,-2,15);lamp(349,18);paintMark(109,127);p.cable(305,15,428,26,20,iron,2);break;
    }
  }

  function plate(id){
    if(plates.has(id))return plates.get(id);
    const c=document.createElement('canvas');c.width=W;c.height=H;const p=ink(c.getContext('2d')),palette=palettes[id]||palettes.hub;
    p.r(0,0,W,H,palette[0]);
    for(let x=0;x<W;x+=71){p.r(x,7,1,H-7,palette[2]);p.r(x+2,9,1,H-12,palette[1]);p.r(x+5,16,2,1,palette[1]);p.r(x+5,H-12,2,1,palette[1])}
    (designs[id]||designs.hub)(p);surfaceDetails(p,id);dressing(p,id);expose(c,id);
    plates.set(id,c);return c;
  }
  const decoded=new Map(),pending=new Map(),failed=new Set();
  const plateFiles={dock:'dock-slipway.webp'};
  for(const id of Object.keys(designs))if(id!=='dock')plateFiles[id]='hull-'+id+'.webp';
  // Bottom edge of the illustrated wall in each 800 px wide WebP, measured
  // in source pixels. The dark matte below this row is outside the station.
  // The procedural fallback illustrations use their entire canvas.
  const wallRows={dock:300,relay:290,control:289,hub:299,gallery:291,supply:248,
    pump:304,berth:287,ballast:300,cable:281,mess:305,hatchway:260,
    sonar:282,locker:305,walkway:303};
  const scriptURL=document.currentScript?.src;
  function ready(id){
    if(!Object.hasOwn(plateFiles,id))return Promise.resolve(false);
    if(pending.has(id))return pending.get(id);
    if(!scriptURL&&!/^https?:|^file:/.test(document.baseURI))return Promise.resolve(false);
    const img=new Image(),url=new URL(scriptURL?plateFiles[id]:'/assets/'+plateFiles[id],scriptURL||document.baseURI);
    const promise=new Promise(resolve=>{
      const fail=()=>{failed.add(id);window.dispatchEvent(new CustomEvent('station-plate-ready',{detail:id}));resolve(false)};
      img.onload=async()=>{try{await img.decode()}catch{if(!img.naturalWidth){fail();return}}
        decoded.set(id,img);window.dispatchEvent(new CustomEvent('station-plate-ready',{detail:id}));resolve(true)};
      img.onerror=fail;
    });
    pending.set(id,promise);img.src=url.href;return promise;
  }

  function paint(c,g,room,seed){
    const {w,h,top,deck}=g,key=room.id,p=ink(c),colors=palettes[key]||palettes.hub;
    ready(key);
    const image=decoded.get(key);
    if(!image&&pending.has(key)&&!failed.has(key))return [];
    p.r(0,0,w,h,K);p.r(0,0,w,deck,colors[0]);
    const art=image||plate(key);
    const landscapeFocus={dock:.49,sonar:.43,pump:.49,gallery:.51,ballast:.62,cable:.42,hatchway:.60,hub:.50,control:.37,relay:.67,mess:.62,berth:.45,supply:.40,locker:.58,walkway:.49};
    const focal=landscapeFocus[key]??.5;
    const sourceH=image?Math.min(art.height,wallRows[key]??art.height):art.height;
    const fit=Math.max(w/art.width,Math.max(1,deck-top+1)/sourceH);
    const plateW=Math.ceil(art.width*fit),plateHeight=Math.ceil(sourceH*fit);
    const plateX=Math.round(Math.max(w-plateW,Math.min(0,w*.48-plateW*focal)));
    const plateY=Math.round(top-Math.max(0,plateHeight-(deck-top))*.46);
    c.imageSmoothingEnabled=false;c.drawImage(art,0,0,art.width,sourceH,plateX,plateY,plateW,plateHeight);
    // Thin side elevation. A sparse service cable and a couple of brackets give
    // the void scale without turning it into another navigable surface.
    p.r(0,deck,w,h-deck,'#0a151e');
    const lip=deck+Math.max(10,Math.min(20,Math.round((g.end-deck)*.64)));
    p.r(0,deck,w,lip-deck,'#243940');p.r(0,deck,w,1,'#6f817c');
    for(let x=-11;x<w+5;x+=9){
      p.poly([[x+3,deck+2],[x+9,deck+2],[x+4,lip-2],[x-3,lip-2]],'#14272f');
      p.line(x+3,deck+2,x-3,lip-2,'#435b5e')}
    p.r(0,deck+Math.floor((lip-deck)*.5),w,1,'#344c50');
    p.r(0,lip,w,1,'#8c9d92');p.r(0,lip+1,w,2,'#50686a');p.r(0,lip+3,w,2,'#263c46');
    for(let x=-7;x<w;x+=16){p.r(x,lip+1,8,1,'#364b50');p.r(x,lip+4,5,1,'#14262f')}
    for(const x of [Math.round(w*.11),Math.round(w*.61),Math.round(w*.87)]){
      p.poly([[x-8,lip+5],[x+14,lip+5],[x,lip+15],[x-5,lip+15]],'#263a43');p.r(x-2,lip+7,2,1,'#74908b')}
    p.cable(-8,lip+9,w*.42,lip+6,11,'#293940');p.cable(w*.49,lip+9,w*.81,lip+6,8,'#1e3039');
    const plot={dock:[['bubbles',334,124,13]],gallery:[['bubbles',270,119,28]],walkway:[['bubbles',232,108,22]],sonar:[['sonar',173,96,48]],pump:[['fan',176,111,19]]};
    if(decoded.has(key)){
      // A leak just ahead of the cockpit remains in frame in both aspect ratios.
      plot.dock=[['bubbles',.577*W,.44*H,.079*H]];
      plot.pump=[['gauge',.896*W,.20*H,.026*H],['drip',.665*W,.734*H,.08*H]];
      plot.gallery=[['bubbles',.44*W,.48*H,.12*H]];
      plot.walkway=[['drip',.64*W,.81*H,.055*H]];
      plot.sonar=[['echo',.429*W,.46*H,.27*H]];
    }
    // Animation anchors are authored against the full uncropped source.
    const originalHeight=plateHeight*art.height/sourceH;
    return (plot[key]||[]).map(([type,x,y,r])=>({type,x:Math.round(plateX+x*plateW/W),y:Math.round(plateY+y*originalHeight/H),r:Math.round(r*originalHeight/H)}));
  }

  function fixture(c,x,y,type){
    const p=ink(c),{r,box,oval,ring,poly}=p;
    if(type==='救生钟'){
      p.cable(x-3,y-54,x-1,y-31,2,'#17272e',2);p.cable(x+1,y-51,x+3,y-31,1,'#838980');
      box(x-7,y-33,15,8,K,2);r(x-3,y-32,7,2,'#a9a998');r(x-10,y-26,21,4,'#867964');
      const shell=[[x-7,y-23],[x+6,y-23],[x+15,y-17],[x+20,y-8],[x+23,y+11],[x+27,y+16],[x+25,y+23],[x-24,y+23],[x-27,y+18],[x-23,y+10],[x-19,y-10],[x-14,y-18]];
      poly(shell,'#192a32');
      poly([[x-7,y-22],[x+5,y-22],[x+13,y-16],[x+17,y-7],[x+20,y+11],[x-20,y+11],[x-16,y-9],[x-12,y-17]],'#977040');
      poly([[x-8,y-21],[x-3,y-21],[x-7,y-10],[x-11,y+10],[x-18,y+10],[x-15,y-9]],'#d7a660');
      poly([[x+8,y-17],[x+13,y-13],[x+17,y-4],[x+19,y+10],[x+10,y+10]],'#654f40');
      p.path([[x-18,y-9],[x-12,y-18],[x-6,y-21]],'#f1d499');
      r(x-19,y+7,39,2,'#514b42');ring(x+1,y-3,10,10,'#584c3c','#293f47');oval(x+1,y-3,7,7,'#578286');
      poly([[x-5,y-4],[x-2,y-9],[x+3,y-9],[x-2,y-1]],'#abc9b5');p.path([[x+7,y-5],[x+7,y-2],[x+4,y+2]],'#405b60');
      for(const [xx,yy] of [[-8,-7],[7,-11],[10,0],[-6,4],[-16,3],[15,3]])r(x+xx,y+yy,2,1,'#d7b579');
      box(x-25,y+13,51,8,'#283c42',2);r(x-22,y+13,44,2,'#a39470');p.rivets(x-18,y+16,37,9);
      p.path([[x-19,y+20],[x-19,y+23],[x-7,y+23]],'#53676b',2);p.path([[x+9,y+22],[x+21,y+22],[x+22,y+19]],'#53676b',2);
    }else if(type==='回收柜'||type==='拘留舱'){
      box(x-21,y-24,43,48,K,4);box(x-19,y-22,39,42,'#586c69',3);
      r(x-17,y-19,30,36,'#89958a');box(x-14,y-16,28,30,'#293f46',2);
      r(x-17,y-20,12,2,'#e4b77a');r(x+14,y-15,3,24,'#77867d');
      if(type==='拘留舱'){for(let i=0;i<4;i++){r(x-12+i*6,y-14,3,25,'#526a6c');r(x-12+i*6,y-14,1,24,'#a5b3a4')}r(x-11,y+11,20,1,'#8f765c')}
      else{box(x-12,y-14,24,26,'#52615a',2);r(x-10,y-12,18,1,'#a6a88c');ring(x,y-2,7,7,'#a5936c','#344847');p.path([[x-4,y+2],[x+4,y-6]],O,2)}
      box(x+12,y-3,7,12,K,1);r(x+13,y-1,4,2,G);r(x+13,y+3,3,2,O);r(x-17,y+17,34,2,'#364c50');r(x-17,y+21,6,3,D);r(x+11,y+21,6,3,D)
    }else{
      // Thick CRT glass, an offset keyboard tray and a bolted floor pedestal.
      poly([[x-21,y-25],[x+13,y-25],[x+22,y-19],[x+21,y+5],[x-19,y+5],[x-24,y]],K);
      box(x-21,y-23,37,26,'#86928a',3);box(x-18,y-20,31,18,'#213a42',2);box(x-16,y-18,27,14,'#39605a',2);
      p.line(x-14,y-16,x-8,y-16,'#c1d5aa');for(let i=0;i<3;i++)r(x-13,y-13+i*3,6+(i*9%15),1,i===1?'#9bc4a7':'#78a393');
      poly([[x+16,y-22],[x+20,y-18],[x+19,y+1],[x+15,y+3]],'#485c5d');
      for(let i=0;i<4;i++)r(x+16,y-12+i*3,3,1,K);r(x-12,y+1,6,1,O);
      poly([[x-18,y+6],[x+15,y+6],[x+22,y+12],[x-24,y+12]],'#9aa393');r(x-24,y+12,46,3,'#42595d');
      for(let i=0;i<7;i++)r(x-16+i*4,y+9,3,1,'#506565');r(x+12,y+9,4,2,A);
      poly([[x-12,y+15],[x+12,y+15],[x+9,y+21],[x+16,y+23],[x-16,y+23],[x-10,y+20]],'#32494e');
      p.cable(x+19,y+2,x+13,y+21,8,'#26373d',2)
    }
  }

  function cover(c,id,x,base,width,height){
    const p=ink(c),l=Math.round(x-width/2),y=Math.round(base-height);
    if(id==='dock'){
      // Low mooring winch. End cheeks, tightly wound steel wire, motor, dog
      // clutch and bolted feet read sideways without hiding the diver's helmet.
      const {r,box,poly,path,oval}=p,hh=Math.max(7,Math.round(height)),yy=y+2;
      const a=l+Math.round(width*.13),b=l+Math.round(width*.63),m=b+Math.round(width*.10),end=l+width;
      box(l+1,base-4,width-2,7,'#182932',2);r(l+4,base-3,width-8,2,'#617572');
      for(const xx of [a-5,b-4,end-14]){box(xx,base-3,12,5,'#394c50',1);r(xx+2,base-3,4,1,'#a4a390')}
      box(l+1,yy+5,a-l+7,hh-6,'#2e434a',3);box(l+3,yy+5,a-l,hh-10,'#657574',2);
      r(l+6,yy+6,Math.max(3,a-l-6),2,'#a2a694');
      box(a,yy,b-a,hh-2,'#423f38',4);
      for(let xx=a+3;xx<b-1;xx+=4){
        const j=(xx-a)%3;
        p.line(xx,yy+2,xx-2,base-5,'#373d3e',2);
        p.line(xx+1,yy+3,xx-1,base-6,j?'#8a8069':'#9a8970',2);
        p.line(xx,yy+4,xx-1,yy+6,j?'#b1a087':'#a6957b');
      }
      for(const xx of [a-3,b-4]){box(xx,y,7,hh,'#1c3039',2);r(xx+1,y+2,2,hh-4,'#677776');r(xx+2,y,3,2,'#a4ac9a')}
      box(b+2,yy+6,m-b+1,hh-9,'#4c5753',2);
      box(m,yy+3,end-m-1,hh-7,'#384c4e',3);r(m+3,yy+4,end-m-7,2,'#78867a');
      for(let xx=m+5;xx<end-4;xx+=5){r(xx,yy+7,2,Math.max(3,hh-15),'#202f37');r(xx+2,yy+7,1,Math.max(3,hh-16),'#61736d')}
      r(m+3,base-6,9,2,'#b29468');r(m+6,base-6,2,2,'#625b4c');
      path([[b+2,y+8],[b+7,y+2],[b+15,y+2]],'#38494c',2);r(b+9,y+1,7,2,'#b49168');
      p.cable(a+5,base-5,l-8,base+1,3,'#5f645a',2);r(a+12,yy+2,3,1,'#c8b699');return y;
    }    p.r(l-2,base-1,width+4,4,K);p.box(l,y,width,height+1,K,3);
    const tone=['berth','mess','supply'].includes(id)?'#796e57':id==='ballast'||id==='pump'?'#526e62':'#546b6a';
    p.r(l+2,y+3,width-4,height-4,tone);p.r(l+2,y+1,width-4,2,L);p.r(l+3,base-3,width-6,2,D);
    if(['berth','mess','supply','locker'].includes(id)){
      p.r(l+4,y+height*.47,width-8,2,D);
      for(const xx of [l+7,l+width-12]){p.r(xx,y+3,4,height-5,'#958970');p.r(xx,y+6,4,2,K)}
      p.r(x-6,y+6,13,4,K);p.r(x-4,y+6,9,1,L)
    }else if(['pump','ballast','relay','sonar','control'].includes(id)){
      for(let xx=l+9;xx<l+width-20;xx+=5)p.r(xx,y+6,2,height-12,D);
      p.box(l+width-19,y+5,13,10,D,2);p.r(l+width-16,y+8,7,2,G);
    }else{
      for(const xx of [l+5,l+width-13]){p.line(xx,y+height-5,xx+6,y+5,M,3);p.r(xx+2,y+5,3,1,L)}
      p.r(x-7,y+5,14,2,D);p.r(x-5,y+5,10,1,L)
    }
    // Cast corner guards, localized chipped paint and a recessed inventory seal.
    const bw=Math.round(width),bh=Math.round(height);
    for(const off of [0,bw-8]){
      p.poly([[l+off+1,y+2],[l+off+7,y+2],[l+off+7,y+4],[l+off+4,y+4],[l+off+3,y+10],[l+off+1,y+10]],'#394c50');
      p.r(l+off+2,y+3,3,1,'#b8bbaa');p.r(l+off+2,base-4,5,2,'#293a40')
    }
    if(bw>=34){
      p.r(l+bw-24,base-8,13,4,'#454d47');p.r(l+bw-23,base-7,11,2,'#ad9e76');
      p.r(l+bw-20,base-7,2,2,'#666753');p.r(l+bw-16,base-7,1,2,'#666753')
    }
    const idx=Math.max(0,Object.keys(designs).indexOf(id));
    for(let i=0;i<Math.floor(width/7);i++){const dx=(i*19+idx*7)%Math.max(1,bw-10),dy=(i*5+idx)%Math.max(1,bh-9);
      p.r(l+5+dx,y+5+dy,1+(i%3===0),1,i%2?'#879189':'#495a59')}    return y;
  }
  window.StationInteriors={paint,ready,fixture,cover,ids:Object.freeze(Object.keys(designs))};
})();
