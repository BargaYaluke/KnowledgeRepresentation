:- encoding(utf8).
:- module(adventure,[start/0,start/1,look/0,map/0,inventory/0,actions/0,instructions/0,
    do/1,choose/1,end_turn/0,status/0,outcome/1,plan/0]).
:- use_module(heist_store,[]).
:- use_module(library(random)).
:- use_module(library(lists)).
start :- random_between(0,4294967295,N),start(N).
start(N) :- must_be(between(0,4294967295),N), heist_store:reset_terminal(N,_),
    writeln('人类与机器人交战数百年后，黑匣子成了人类 DNA 档案最后的线索。'),
    writeln('母船派出林澈和乔安。第一趟前往测绘站，在档案终端舱内取回设施目录。'),instructions,look.
current(V) :- heist_store:snapshot(console,P),V=P.state.
instructions :- writeln('《深渊档案》　你一人指挥两名潜水员。潜入、获取目标、从救生钟撤出。'),
    writeln('输入 choose(编号). 或 do(命令). 执行行动。actions. 列出本处所有合法行动。'),
    writeln('地图 map.　队伍 inventory.　敌情 plan.　状态 look.　结束队员阶段 end_turn.'),
    writeln('出勤后每人每轮 3 点。巡卫最多用 2 点，侦察机负责报告。过门可以直接进入，也可先窥察。'),
    writeln('在测绘站的档案终端舱取到设施目录，把它带回母船后，下一次下潜前往主控站。上传完成会触发最高警戒，至少一名队员需乘钟撤离。').
do(C) :- (string(C)->Cmd=C;ground(C)->term_string(C,Cmd,[quoted(false)]);fail),current(Before),
    (heist_store:terminal_action(Cmd,P) -> maplist(writeln,P.logZh),
     (P.state.campaign.storyBeat\==Before.campaign.storyBeat,story_card(P.state.campaign.storyBeat,Card)->nl,writeln(Card);true),look
    ;writeln('这里不能这样行动，进度未改变。输入 actions. 查看可用操作。')), !.
story_card(retrieve,'第一幕　在档案终端舱内取回设施目录').
story_card(return_intel,'第二幕　从救生钟船坞返回母船').
story_card(debrief,'母船科学组从目录中找到了中枢的维护接口。在主控站上传核心，就能摧毁机器人的指挥系统。').
story_card(upload,'第三幕　在主控站上传核心').
story_card(escape,'最终幕　从救生钟船坞返回母船').
choose(N) :- current(V),
    (integer(N),nth1(N,V.actions,A) -> do(A.command);writeln('没有这个行动编号。')).
end_turn :- do(end_turn).
status :- look.
outcome(O) :- current(V),O=V.outcome.
look :- current(V),nl,
    format('深渊档案　|　航程 ~d 小时　经费 ~d~n',[V.campaign.hours,V.campaign.credits]),
    (V.phase==briefing -> writeln('【指挥舱】'),writeln(V.reason)
    ;V.phase==over -> writeln('【行动结算】'),writeln(V.reason),mission_goals(V.goals)
    ;format('第 ~d 回合　警戒 ~d 级（~d 格）　系统电力 ~d~n',[V.turn,V.level,V.alarm,V.power]),
     (member(G,V.goals),G.label==V.objective->true;writeln(V.objective)),
     mission_goals(V.goals),inventory_view(V),plan_view(V)),
    list_actions(V).
mission_goals(Goals) :-
    forall(member(G,Goals),
        (goal_mark(G.status,Mark),(G.kind==optional->Kind="可选";Kind="必选"),
         format('  ~w 〔~s〕~s',[Mark,Kind,G.label]),
         (get_dict(rewardCredits,G,C)->format('（+~d 经费）',[C]);true),nl)).
goal_mark(active,'·'). goal_mark(done,'✓'). goal_mark(failed,'×'). goal_mark(missed,'—').
actions :- current(V),list_actions(V).
list_actions(V) :- forall(nth1(N,V.actions,A),
    (get_dict(target,A,R),member(T,V.rooms),T.id==R,T.known==false ->
       format('  ~d. ~s　~s~n',[N,A.label,A.detail])
    ;format('  ~d. ~s　[~s]　~s~n',[N,A.label,A.command,A.detail]))).
inventory :- current(V),inventory_view(V).
inventory_view(V) :- forall(member(A,V.agents),
    (room_name(V,A.room,R),agent_status(A.status,S),(get_dict(apMax,A,Max)->true;Max=V.apMax),format('  ~s · ~s　行动点 ~d/~d　~s　',[A.name,R,A.ap,Max,S]),
     (get_dict(sightRounds,A,T),T>0->format('敌情扫描剩余 ~d 轮　',[T]);true),forall(member(I,A.inventory),format('~s×~d ',[I.name,I.qty])),nl)).
agent_status(dead,"已阵亡"). agent_status(active,"在站内"). agent_status(captured,"被拘留"). agent_status(escaped,"已撤出").
room_name(V,R,N) :- (member(A,V.rooms),A.id==R -> N=A.name ; N="舱外").
plan :- current(V),plan_view(V).
plan_view(V) :- (V.enemies==[]->writeln('没有可见敌情。')
   ;forall(member(E,V.enemies),(room_name(V,E.room,R),format('  ~s · ~s　~s~n',[E.name,R,E.intent])))).
map :- current(V),
    (V.rooms==[] -> writeln('出勤后可以查看站内地图。')
    ;writeln('已勘察的舱室与可见舱门（坐标与战术舱图一致）'),
     forall(member(R,V.rooms),(Col is 65+R.x,Row is R.y+1,
       format('  ~c~d　~s',[Col,Row,R.name]),
       (get_dict(visited,R,false),R.known==true->write('〔仅窥察〕');true),
       (get_dict(hasCover,R,Has)->(Has==true->write('（有掩体）');write('（无掩体）'));true),nl)),
     forall(member(E,V.links),(chart_label(V,E.from,F),chart_label(V,E.to,T),
        (get_dict(closed,E,true)->Door="已封至任务结束";Door="可通行"),
        format('  ~s — ~s　~s~n',[F,T,Door]))),
     (get_dict(radarContacts,V,Contacts)->forall(member(P,Contacts),print_contact(P));true)).
print_contact(P) :-
    heist_game:unit_title(P.id,N),Col is 65+P.x,Row is P.y+1,
    format('  ~c~d　~s〔扫描信号〕~n',[Col,Row,N]).
chart_label(V,Id,L) :- member(R,V.rooms),R.id==Id,!,Col is 65+R.x,Row is R.y+1,format(string(L),'~c~d ~s',[Col,Row,R.name]).
