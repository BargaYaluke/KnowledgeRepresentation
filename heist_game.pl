:- encoding(utf8).
:- module(heist_game, [initial/2, initial/3, perform/4, view/2, migrate_board/2]).
:- use_module(heist_security, []).
:- use_module(heist_layout, []).
:- use_module(library(lists)).
:- use_module(library(apply)).
:- use_module(library(pairs)).

% A world is ground. Web transactions and the terminal can keep separate worlds.
% The nine historical coordinates are used only while finishing an existing
% station saved by the previous release. Every fresh deployment stores its
% own coordinates and full physical graph in its world value.
tile(relay,   0,0,"继电间","墙上的继电器还有一份可抽取的电力。").
tile(control, 1,0,"控制室","远程链路连着档案终端。队友抵达终端时，可以从这里帮忙破解。").
tile(north,   2,0,"北侧密舱","隔压门后装有一套独立的任务设施。").
tile(dock,    0,1,"对接舱","行动组从此进入站内。需要找到救生钟才能返航。").
tile(hub,     1,1,"中央枢纽","主通道交汇在这里。门边可侦察，矮墙后能避开直接视线。").
tile(gallery, 2,1,"观察廊","观察窗后有一道可供藏身的矮墙。").
tile(supply,  0,2,"工具间","应急器材放在开放式柜架上，队员可以自行分配。").
tile(pump,    1,2,"泵房","泵组旁备有一节备用电源。").
tile(south,   2,2,"南侧密舱","隔压门后装有一套独立的任务设施。").
name(R,N) :- (heist_layout:room_meta(R,N,_)->true;tile(R,_,_,N,_)).
world_tile(W,R,X,Y,N,D) :-
    (get_dict(layout,W,Cells) -> member(cell(R,X,Y),Cells),heist_layout:room_meta(R,N,D)
    ;tile(R,X,Y,N,D)).
connected(Edges,A,B) :- member(E,Edges),(E=A-B;E=B-A).
going(W,A,B,Dir) :- world_tile(W,A,X,Y,_,_),world_tile(W,B,U,V,_,_),
    DX is U-X,DY is V-Y,compass(DX,DY,Dir).
compass(0,-1,n). compass(0,1,s). compass(1,0,e). compass(-1,0,w).
dname(n,"北"). dname(s,"南"). dname(e,"东"). dname(w,"西").
station_edges(Seed,E) :- heist_layout:station(Seed,L),E=L.edges.
reachable(_, [R|_],_,R) :- !.
reachable(E, [X|Tail],Seen,R) :-
    findall(Y,(connected(E,X,Y),\+memberchk(Y,[X|Seen]),\+memberchk(Y,Tail)),More),
    append(Tail,More,Queue), reachable(E,Queue,[X|Seen],R).

agent_title(lin,"林澈"). agent_title(qiao,"乔安").
unit_title(guard,"巡卫"). unit_title(drone,"侦察无人机"). unit_title(reserve,"增援巡卫").
item(cell,"便携电芯",1). item(emp,"脉冲器",1). item(shock,"电击枪",1).
item(box,"事故黑匣子",3). item(intel,"设施目录",3). item(crate,"补给匣",2).
item(chip,"回收芯片",1).
item_detail(cell,"共享电力 +3，最多 12。").
item_detail(emp,"干扰一台可见机器人 1 个安保阶段，不增加警戒。").
item_detail(shock,"掩体中可电击同舱巡卫，也可架枪伏击。命中停机 2 轮，警戒升一级。单发。").
item_detail(chip,"带出可得 3 经费。").
item_detail(intel,"测绘站任务物，须由携带者带出。").
item_detail(box,"档案站任务物，须由携带者带出。").
item_detail(crate,"物资站任务物，须由携带者带出。").
mission_item(archive,box). mission_item(intel,intel). mission_item(supply,crate).
mission_item(finale,core).
target_title(W,Text) :- W.mission==detention,!,agent_title(W.captive,Text).
target_title(W,Text) :- (mission_item(W.mission,I),item(I,Text,_) -> true ; Text="核心程序").
capacity(4).
initial_kit(lin,[shock-1]).
initial_kit(qiao,[cell-1]).
kit_agent(Config,AP,Id,A) :-
    (get_dict(kits,Config,Kits),is_list(Kits),member(K,Kits), K.id==Id ->
        findall(I-Q,(member(I0-Q0,K.items),memberchk(I0,[cell,shock,emp]),integer(Q0),Q0>0,I=I0,Q is min(4,Q0)),Pairs),
        foldl(fit_stack,Pairs,[],B)
    ; initial_kit(Id,B)),
    (get_dict(impaired,Config,Impaired),memberchk(Id,Impaired)->Cap=1;Cap=AP),
    (get_dict(scans,Config,Scans),memberchk(Id-T,Scans),integer(T)->Rounds is max(0,min(3,T));Rounds=0),
    A=agent{id:Id,room:dock,ap:Cap,cap:Cap,sightRounds:Rounds,quiet:0,prep:none,stance:covered,status:active,bag:B,pin:false}.

% A v16 expedition used the same countdown to broadcast a diver's position.
% Upgrade the saved duration, never replay a broadcast. A pre-expedition
% nine-room board belongs to the compatibility engine and stays untouched.
migrate_board(W,V) :-
    ( is_dict(W),get_dict(layout,W,_),member(A,W.agents),get_dict(tracked,A,_) ->
        maplist(upgrade_sight,W.agents,Agents),S=W.sec,
        ( member(B,W.agents),get_dict(tracked,B,_),B.cap=:=1,S.reported\==none,
          \+ saved_observation(W,S.reported) ->
            Sec=S.put(_{reported:none,agenda:none,mode:patrol})
        ; Sec=S ),
        V=W.put(_{agents:Agents,sec:Sec})
    ; V=W ).
upgrade_sight(A,B) :-
    (del_dict(tracked,A,T,C)->N is max(0,min(3,T)),B=C.put(sightRounds,N);B=A).
% Provenance of an outstanding v16 report was not stored. Retain reports
% backed by current-round camera evidence or a recorded scanner action.
saved_observation(W,R) :- memberchk(_-R,W.spotted),cam_room(W,R),!.
saved_observation(W,R) :- member(A,W.sec.steps),memberchk(A,[transmit(drone,R),sweep(drone,R)]),!.
fit_stack(I-Q,B,N) :-
    bag_weight(B,Used),Add is min(Q,4-Used), (Add>0->bag_delta(B,I,Add,N);N=B).
pack_extra(I,A,B) :- (memberchk(I,[cell,emp,shock]),fits(A,I)->bag_delta(A.bag,I,1,New),B=A.put(bag,New);B=A).
setup_team(Config,AP,Active,Agents) :-
    AP=3,
    (get_dict(roster,Config,R),is_list(R)->findall(Id,(member(Id,[lin,qiao]),memberchk(Id,R)),Ids);Ids=[lin,qiao]),
    Ids=[Active|_],maplist(kit_agent(Config,AP),Ids,[First|Rest]),
    (get_dict(loadout,Config,Extras),is_list(Extras)->foldl(pack_extra,Extras,First,Equipped);Equipped=First),
    Agents=[Equipped|Rest].

initial(Seed,World) :- initial(Seed,_{},World).
initial(Seed,Config,World) :-
    must_be(integer,Seed), must_be(dict,Config),
    (get_dict(mission,Config,M0), atom_string(M,M0),memberchk(M,[archive,intel,supply,finale,detention])->true;M=archive),
    (get_dict(power,Config,P0),integer(P0)->P is max(0,min(12,P0));P=3),
    heist_layout:station(Seed,L),Spec=spec(L.edges,L.guard,L.drone),
    heist_security:security_initial(Seed,Spec,Sec),
    setup_team(Config,AP,Active,Agents),
    (M==detention ->
        Agents=[Starter], selectchk(Starter.id,[lin,qiao],[Captive]),
        (get_dict(captiveId,Config,Requested)->Requested==Captive;true)
    ; Captive=none),
    alarm_ceiling(MaxAlarm),(get_dict(startAlarm,Config,SA),integer(SA)->InitialAlarm is min(MaxAlarm,max(0,SA)); InitialAlarm=0),
    World=world{seed:Seed,mission:M,power:P,turn:1,alarm:InitialAlarm,phase:player,outcome:playing,
                reason:"",active:Active,apMax:AP,agents:Agents,terminal:L.terminal,exit:L.exit,camera:L.camera,
                layout:L.cells,cover:L.cover,blocked:[],safe:L.safe,safeOpen:false,bonus:0,visited:[dock],known:[dock],glimpses:[],observed:[],drained:[],spotted:[],
                floor:[at(supply,emp,2),at(supply,shock,1),at(pump,cell,1)],
                shutter:sealed,captive:Captive,rescued:false,cameraDown:0,installed:false,uploaded:false,delivered:false,sec:Sec,spec:Spec}.

full_edges(W,E) :- W.spec=spec(E,_,_).
closed_link(W,A,B,N) :- get_dict(blocked,W,Blocks),member(closed(U,V,T),Blocks),
    ((A==U,B==V);(A==V,B==U)),closure_remaining(T,N),!.
closure_remaining(permanent,-1).
closure_remaining(-1,-1).
closure_remaining(T,T) :- integer(T),T>0.
room_has_cover(W,R) :- (get_dict(cover,W,Rooms) -> memberchk(R,Rooms) ; tile(R,_,_,_,_)).
unavailable(W,A-B) :- closed_link(W,A,B,_).
edges(W,E) :- full_edges(W,All),exclude(unavailable(W),All,E).
agent(W,Id,A) :- member(A,W.agents),A.id==Id, !.
active_agent(W,A) :- agent(W,W.active,A), A.status==active.
update_agent(W,A,V) :- select(Prev,W.agents,Rest), Prev.id==A.id, !,
    append([A],Rest,Unsorted), sort_agents(Unsorted,Agents), V=W.put(agents,Agents).
sort_agents(Agents,Sorted) :- map_list_to_pairs(agent_key,Agents,Pairs),keysort(Pairs,KS),pairs_values(KS,Sorted).
agent_key(A,A.id).
active_at(W,R,A) :- member(A,W.agents), A.status==active,R=A.room.
patch_agent(W,Dict,V) :- active_agent(W,A),B0=A.put(Dict),
    (get_dict(stance,Dict,open)->B1=B0.put(quiet,0);B1=B0),
    ((get_dict(room,Dict,_);get_dict(stance,Dict,open);get_dict(status,Dict,_))->B=B1.put(ambush,false);B=B1),
    update_agent(W,B,V).
spend(W,N,V) :- active_agent(W,A), AP is A.ap-N, AP>=0,patch_agent(W,_{ap:AP},V).
team_other(W,A,B) :- member(B,W.agents), B.id\==A.id,B.status==active.
held(A,I) :- memberchk(I-N,A.bag), N>0.
bag_weight(B,W) :- findall(K,(member(I-Q,B),item(I,_,U),K is Q*U),Ns),sum_list(Ns,W).
fits(A,I) :- bag_weight(A.bag,N),item(I,_,L),capacity(C), N+L=<C.
bag_delta(B,I,D,N) :-
    (selectchk(I-Q,B,Rest)->true;Q=0,Rest=B),Left is Q+D,Left>=0,
    (Left=:=0->N=Rest;N=[I-Left|Rest]).
adjust(W,I,D,V) :- active_agent(W,A),bag_delta(A.bag,I,D,B),
    (I==shock,D<0,\+memberchk(shock-_,B)->Patch=_{bag:B,ambush:false};Patch=_{bag:B}),
    patch_agent(W,Patch,V).
floor_delta(F,R,I,D,New) :-
    (selectchk(at(R,I,Q),F,T)->true;Q=0,T=F), N is Q+D,N>=0,
    (N=:=0->New=T;New=[at(R,I,N)|T]).
remember(X,Xs,Ys) :- (memberchk(X,Xs)->Ys=Xs;Ys=[X|Xs]).
resolve_terminal(W,normal,C) :-
    (level(W,L),L>=2->Tier=1;Tier=0), (memberchk(W.mission,[archive,finale])->Base=4;W.mission==supply->Base=2;Base=3), C is Base+Tier.
resolve_terminal(W,remote,C) :- resolve_terminal(W,normal,N), C is N-1.
seen_now(W,R) :- (active_at(W,R,_);memberchk(R,W.glimpses)),!.
visible_unit(W,U,R,Disabled) :- heist_security:security_unit(W.sec,U,R,Disabled),seen_now(W,R).
% A quiet entry suppresses new sensor evidence. A report already transmitted
% remains true in the planner, as does another diver's independently seen position.
% Older saves do not have a quiet counter and resume with ordinary cover.
quiet_turns(A,N) :- (A.status==active,A.stance==covered,get_dict(quiet,A,V)->N=V;N=0).
signature(A,quiet) :- quiet_turns(A,Q),Q>0,!.
signature(A,Signature) :- Signature=A.stance.
contacts(W,Cs) :- findall(contact(Id,R,St),(member(A,W.agents),A.status==active,Id=A.id,R=A.room,signature(A,St)),Cs).
% Seven segments between each of three alert levels. Old saves with a larger
% stored meter read as level III and are clamped the next time alarm advances.
alarm_step(7).
alarm_ceiling(Max) :- alarm_step(S),Max is S*2.
alarm_level(Value,Level) :- alarm_step(S),Level is min(3,1+max(0,Value)//S).
level(W,Level) :- alarm_level(W.alarm,Level).
raise_alarm(W,Amount,N) :- alarm_ceiling(Max),N is min(Max,max(0,W.alarm)+Amount).
cam_active(W) :- W.cameraDown=:=0.
can_operate(W,A) :- A.room==W.terminal,W.shutter==sealed.
other_on_terminal(W,A) :- team_other(W,A,B),B.room==W.terminal.
goal_id(W,I) :- mission_item(W.mission,I).

% Prices are action points. All costs and availability are shared by the UI
% projection and the accepted-command relation, including team switching.
legal(W,retry,turn,0,"重试安保规划","重新运行刚才未结算的安保阶段，不会重复扣费。") :- W.phase==pending,!.
legal(W,Term,Group,C,Text,Tip) :-
    W.outcome==playing,W.phase==player,active_agent(W,A),
    choice(W,A,Term,Group,C,Text,Base),A.ap>=C,
    ( exposes_to_guard(Term),contact_hit(W,A.id,A.room,open)
    -> Tip="致命：同舱有在线巡卫。离开掩体执行此操作会当场阵亡。"
    ; Tip=Base ).
choice(W,A,switch(Id),team,0,Text,"切换控制对象，保留两人的位置和剩余行动点。") :-
    team_other(W,A,B), Id=B.id,agent_title(Id,N),format(string(Text),"切换至~s",[N]).
choice(_,_,end_turn,turn,0,"结束回合","放弃本轮剩余行动点，安保行动、警戒推进一格，再恢复行动点。").
choice(W,A,move(R),move,1,Text,Tip) :- edges(W,E),connected(E,A.room,R),
    dest_label(W,A.room,R,Text),move_tip(W,R,Tip).
choice(W,A,peek(R),intel,1,Text,"从门后侦察舱室与当前安保位置，不暴露、不移动。") :-
    edges(W,E),connected(E,A.room,R),\+seen_now(W,R),
    dest_label(W,A.room,R,L),format(string(Text),"窥察 · ~s",[L]).
choice(W,A,sneak(R),move,2,Text,Tip) :-
    A.cap>1,edges(W,E),connected(E,A.room,R),memberchk(R,W.known),room_has_cover(W,R),
    entry_hint(W,A,R,Tip),room_name(W,R,N),format(string(Text),"隐蔽进入~s",[N]).
choice(W,A,brace(R),move,1,Text,"分两轮潜行。先在本舱准备隐蔽路线，再花 1 行动点穿门；改走其他门会取消准备。") :-
    A.cap=:=1,edges(W,E),connected(E,A.room,R),memberchk(R,W.known),room_has_cover(W,R),A.prep\==sneak(R),
    room_name(W,R,N),format(string(Text),"准备潜入~s",[N]).
choice(W,A,sneak(R),move,1,Text,Tip) :-
    A.cap=:=1,A.prep=sneak(R),edges(W,E),connected(E,A.room,R),room_has_cover(W,R),
    entry_hint(W,A,R,Tip),room_name(W,R,N),
    format(string(Text),"隐蔽进入~s",[N]).
choice(W,A,cover,interact,1,"进入掩体",Tip) :-
    A.stance\==covered,room_has_cover(W,A.room),hide_hint(W,A,A.room,Tip).
choice(W,_,observe(U),intel,1,Text,"查看该单位在当前局势下的意图。新报告可能令计划改变。") :-
    visible_unit(W,U,_,_),\+memberchk(U,W.observed),unit_title(U,N),format(string(Text),"观察~s",[N]).
choice(W,A,open_safe,interact,1,"破解回收柜","耗 1 电力开柜。托盘上的回收芯片需另行拾取，占 1 格背包。") :-
    A.room==W.safe,W.safeOpen==false,W.power>=1.
choice(W,A,siphon,interact,1,"抽取继电电力","抽取 3 电力。这座继电器只能使用一次。") :-
    A.room==relay,\+memberchk(relay,W.drained),W.power<12.
choice(W,A,disable_camera,interact,1,"循环监控画面","消耗 1 电力，固定镜头在接下来的两个安保阶段停用。") :-
    W.power>=1,cam_active(W),
    (A.room==control -> once((member(R,W.known),cam_room(W,R))); cam_room(W,A.room)).
choice(W,A,hack,interact,2,"破解设施终端",Tip) :-
    A.cap>1,can_operate(W,A),resolve_terminal(W,normal,C),W.power>=C,
    format(string(Tip),"耗 ~d 电力解锁。操作面板会离开掩体。",[C]).
choice(W,A,prepare_hack,interact,1,"连接终端线路","分两轮破解。连接后需留在本舱，下一轮执行破解并支付电力。连接会离开掩体。") :-
    A.cap=:=1,A.prep\==hack,can_operate(W,A),resolve_terminal(W,normal,C),W.power>=C.
choice(W,A,hack,interact,1,"完成终端破解",Tip) :-
    A.cap=:=1,A.prep==hack,can_operate(W,A),resolve_terminal(W,normal,C),W.power>=C,
    format(string(Tip),"终端线路已经接好。花费 ~d 电力解锁，操作会暴露位置。",[C]).
choice(W,A,remote_hack,team,2,"为队友远程破解",Tip) :-
    A.room==control,W.shutter==sealed,other_on_terminal(W,A),
    resolve_terminal(W,remote,C),W.power>=C,
    format(string(Tip),"队友已靠近终端。从控制室接入只需 ~d 电力，队友无需操作面板。",[C]).
choice(W,A,rescue,interact,1,Text,"解除束带并放出队员。获救者没有装备，本轮先在掩体等待，下一轮恢复行动。") :-
    W.mission==detention,W.shutter==unlocked,W.rescued==false,A.room==W.terminal,
    \+agent(W,W.captive,_),agent_title(W.captive,N),format(string(Text),"解救~s",[N]).
choice(W,A,install_core,interact,1,"接入并上传核心","直到本轮安保行动结束，主机舱都需要有队员值守。可以提前藏好，也可以让队友接班。") :-
    W.mission==finale,A.room==W.terminal,W.shutter==unlocked,W.installed==false.
choice(W,A,take(I),interact,1,Text,"取入自己的背包。取物会离开掩体。") :-
    member(at(R,I,_),W.floor),R==A.room,fits(A,I),item(I,N,_),format(string(Text),"拾取~s",[N]).
choice(_,A,drop(I),gear,1,Text,"把一件物品留在当前舱室，队友稍后也可拾取。") :-
    member(I-_,A.bag),item(I,N,_),format(string(Text),"放下~s",[N]).
choice(W,A,give(I),team,1,Text,"同舱交接一件物品，耗当前队员的 1 行动点。") :-
    team_other(W,A,B),B.room==A.room,member(I-_,A.bag),fits(B,I),
    agent_title(B.id,Who),item(I,N,_),format(string(Text),"把~s交给~s",[N,Who]).
choice(W,A,use_cell,gear,1,"接入便携电芯","消耗一节电芯，为全队补充 3 电力，最多储存 12。") :-
    held(A,cell),W.power<12.
choice(W,A,emp(U),gear,1,Text,"可见机器人停机 1 个安保阶段。警戒不变。") :-
    held(A,emp),visible_unit(W,U,_,D),D=:=0,unit_title(U,N),format(string(Text),"脉冲干扰~s",[N]).
choice(W,A,ambush,gear,1,"架枪伏击","守到本轮结束。首台进舱的巡卫停机 2 轮，开枪才消耗电击枪并升一级警戒。") :-
    A.stance==covered,room_has_cover(W,A.room),held(A,shock),\+get_dict(ambush,A,true),
    \+ (member(U,[guard,reserve]),heist_security:security_unit(W.sec,U,A.room,0)).
% Unqualified commands preserve hotkeys and saves for the original patrol.
% With two officers present, the player can always pick the intended target.
choice(W,A,Cmd,gear,1,Text,Tip) :-
    arm_command(stun,U,Cmd),held(A,shock),A.stance==covered,room_has_cover(W,A.room),
    heist_security:security_unit(W.sec,U,R,0),R==A.room,
    unit_title(U,Name),format(string(Text),"电击~s",[Name]),level(W,L),
    (L<3->Tip="从掩体射击。停机 2 个安保阶段，警戒升一级。";Tip="从掩体射击。停机 2 个安保阶段，警戒已满。").
choice(W,A,Cmd,team,1,Text,"留在同舱维持停机。离舱或操作设施会中断压制。") :-
    arm_command(pin,U,Cmd),A.pin==false,heist_security:security_unit(W.sec,U,R,D),R==A.room,D>0,
    unit_title(U,Name),format(string(Text),"留守压制~s",[Name]).
choice(W,A,extract,interact,1,Text,Tip) :- A.room==W.exit,
    (W.mission==detention,A.id==W.captive ->Text="获救队员撤离",Tip="获救队员亲自登上救生钟，救援才会计入战役。"
    ; goal_id(W,I),held(A,I) -> Text="携目标乘钟撤离",Tip="本名队员与目标离站。其他队员仍可行动。"
    ; W.uploaded==true -> Text="撤离核心站",Tip="上传已确认，本名队员离站。"
    ; W.installed==true -> Text="提前撤离",Tip="上传尚未确认。若全队此时离站，只会记为撤退。"
    ; Text="单人撤离",Tip="本名队员立即离站。尚未完成目标时全员撤离，任务将判为撤退。").

arm_command(stun,guard,stun).
arm_command(stun,reserve,stun(reserve)).
arm_command(pin,guard,pin).
arm_command(pin,reserve,pin(reserve)).

dest_label(W,H,T,Text) :-
    going(W,H,T,D),dname(D,L),(memberchk(T,W.known)->room_name(W,T,N);N="未勘察舱室"),
    format(string(Text),"向~s · ~s",[L,N]).
move_tip(W,R,Tip) :-
    ( seen_now(W,R),(heist_security:security_unit(W.sec,guard,R,0);heist_security:security_unit(W.sec,reserve,R,0))->
       Tip="致命：在线巡卫在门后。直接进入会当场阵亡。"
    ; memberchk(R,W.known),cam_room(W,R),cam_active(W) ->
       Tip="镜头工作中。直接走入会暴露位置并增加一格警戒。"
    ; \+seen_now(W,R)->Tip="看不见门后。"
    ; Tip="步行进入。").

hide_hint(W,A,R, "致命：在线巡卫就在这里。在它面前进入掩体会当场阵亡。") :-
    seen_now(W,R),contact_hit(W,A.id,R,open),!.
hide_hint(_,_,_, "隐蔽。").

entry_hint(W,A,R,Tip) :- hide_hint(W,A,R,Base),
    (Base=="隐蔽。"->Tip="遮蔽热源 2 个安保阶段。";Tip=Base).

wire(T,S) :- (T=..[V,Arg] -> format(string(S),"~w:~w",[V,Arg]); atom_string(T,S)).
perform(W,Command,V,Lines) :-
    string(Command), once((legal(W,T,_,C,_,_),wire(T,Command))),
    (memberchk(T,[end_turn,retry]) ->
       catch(end_phase(W,V,Lines),Error,recover_planner(Error,W,V,Lines))
    ; spend(W,C,W0), perform_paid(T,W0,V1,Messages),finalize(V1,V,Flags),
      append(Messages,Flags,Lines)), !.

% At a live guarded terminal, standing up is resolved before loot, upload or
% unlocking. Someone eliminated while reaching for an item cannot take it.
perform_paid(T,W,V,Lines) :-
    T==cover,active_agent(W,A),hide_fatal(W,A,A.room,Reason),!,
    casualty(A.id,W,V,Death),Lines=[Reason|Death].
perform_paid(T,W,V,Lines) :-
    exposes_to_guard(T),active_agent(W,A),contact_hit(W,A.id,A.room,open),!,
    casualty(A.id,W,V,Death),Lines=["离开掩体时，巡卫发现了你。"|Death].
perform_paid(T,W,V,Lines) :-
    apply_choice(T,W,N,Messages),action_exposure(T,N,V,Notices),append(Messages,Notices,Lines).
exposed_work(take(_)).
exposed_work(T) :- memberchk(T,[hack,prepare_hack,remote_hack,install_core,open_safe,siphon,rescue,disable_camera]).
exposes_to_guard(extract).
exposes_to_guard(T) :- exposed_work(T).

hide_fatal(W,A,R, "巡卫已在舱内，穿过它的视线时你被发现了。") :- contact_hit(W,A.id,R,open).

% Planner errors freeze the old security state in place. Retry neither advances
% time twice nor restores spent player AP. Programming errors stay visible.
recover_planner(error(planner_error(Detail),_),W,V,[Line]) :- !,
    V=W.put(phase,pending),format(string(Line),"安保规划暂停。本轮尚未结算，修复规划器后可重试。原因：~w",[Detail]).
recover_planner(Error,_,_,_) :- throw(Error).

apply_choice(switch(Id),W,V,[Line]) :-
    V=W.put(active,Id),agent_title(Id,N),format(string(Line),"现由~s行动。",[N]).
apply_choice(move(R),W,V,Lines) :- travel(W,R,open,V,Lines).
apply_choice(sneak(R),W,V,Lines) :- travel(W,R,covered,Arrived,Lines),
    (active_agent(Arrived,_)->patch_agent(Arrived,_{quiet:2},V);V=Arrived).
apply_choice(brace(R),W,V,["已选好隐蔽路线。留在本舱，下一轮可以隐蔽穿门。"]) :-
    patch_agent(W,_{prep:sneak(R)},V).
apply_choice(peek(R),W,V,[]) :-
    remember(R,W.known,K),remember(R,W.glimpses,G),V=W.put(_{known:K,glimpses:G}).
apply_choice(cover,W,V,["已躲入掩体。"]) :-
    heist_security:security_evade(W.sec,W.active,S),
    patch_agent(W,_{stance:covered,pin:false},N),V=N.put(sec,S).
apply_choice(observe(U),W,V,[Line]) :-
    remember(U,W.observed,O),V=W.put(observed,O),observed_intent(W,U,Line).
apply_choice(open_safe,W,V,["回收柜已开启。芯片仍在托盘上，拾取需 1 格背包。"]) :-
    patch_agent(W,_{stance:open,pin:false},N),P is W.power-1,
    floor_delta(W.floor,W.safe,chip,1,F),V=N.put(_{power:P,floor:F,safeOpen:true}).
apply_choice(siphon,W,V,["继电器已放电，电力增加 3（储能上限 12）。"]) :-
    P is min(12,W.power+3),patch_agent(W,_{stance:open,pin:false},N),V=N.put(_{power:P,drained:[relay|W.drained]}).
apply_choice(disable_camera,W,V,["监控已切换为旧画面，两个安保阶段后恢复。"]) :-
    P is W.power-1,patch_agent(W,_{stance:open,pin:false},N),V=N.put(_{power:P,cameraDown:2}).
apply_choice(hack,W,V,[Line]) :-
    unlock(normal,W,V),
    ( W.mission==finale -> Line="核心主机已解锁，可以接入核心。"
    ; W.mission==detention -> Line="拘留隔舱的牢门已解锁，可以解救队友。"
    ; goal_id(W,Item),item(Item,Name,_),format(string(Line),"终端已解锁。~s可在本舱拾取。",[Name]) ).
apply_choice(prepare_hack,W,V,["已接好终端线路。留在本舱，下一轮完成破解。"]) :-
    patch_agent(W,_{prep:hack,stance:open,pin:false},V).
apply_choice(remote_hack,W,V,["远程链路已接通。终端前的队员可以领取任务物或安装核心。"]) :- unlock(remote,W,V).
apply_choice(rescue,W,V,[Line]) :-
    patch_agent(W,_{stance:open,pin:false},N),
    Freed=agent{id:W.captive,room:W.terminal,ap:0,cap:3,sightRounds:0,quiet:0,prep:none,stance:covered,status:active,bag:[],pin:false},
    sort_agents([Freed|N.agents],Agents),V=N.put(_{agents:Agents,rescued:true}),
    agent_title(W.captive,Name),format(string(Line),"~s脱离拘留，本轮在掩体中休整。下轮可切换并带其撤离。",[Name]).
apply_choice(install_core,W,V,["核心开始上传。下一次安保行动结束时，主机舱内至少要有一名队员。可以进掩体，也可以让队友接班。"]) :-
    patch_agent(W,_{stance:open,pin:false},N),V=N.put(installed,true).
apply_choice(take(I),W,V,[Line]) :- active_agent(W,A),floor_delta(W.floor,A.room,I,-1,F),
    adjust(W,I,1,N),patch_agent(N,_{stance:open,pin:false},N1),Packed=N1.put(floor,F),
    (I==intel->V=Packed.put(directoryTaken,true);V=Packed),
    item(I,T,Slots),agent_title(A.id,Who),active_agent(V,P),bag_weight(P.bag,Load),capacity(Cap),format(string(Line),"~s拾取了~s（~d 格），背包已用 ~d / ~d 格。",[Who,T,Slots,Load,Cap]).
apply_choice(drop(I),W,V,[Line]) :- active_agent(W,A),floor_delta(W.floor,A.room,I,1,F),
    adjust(W,I,-1,N),V=N.put(floor,F),item(I,T,_),format(string(Line),"~s留在当前舱室。",[T]).
apply_choice(give(I),W,V,[Line]) :- active_agent(W,A),team_other(W,A,B),adjust(W,I,-1,N),
    bag_delta(B.bag,I,1,Bag),update_agent(N,B.put(bag,Bag),V),
    item(I,Item,_),agent_title(B.id,Name),format(string(Line),"已将~s交给~s。",[Item,Name]).
apply_choice(use_cell,W,V,["电芯已接入全队电网，最多恢复 3 点电力。"]) :-
    adjust(W,cell,-1,N),P is min(12,W.power+3),V=N.put(power,P).
apply_choice(emp(U),W,V,[Line]) :- adjust(W,emp,-1,N),heist_security:security_disable(W.sec,U,1,S),
    V=N.put(sec,S),unit_title(U,T),format(string(Line),"~s受干扰，停机 1 个安保阶段。",[T]).
apply_choice(ambush,W,V,["已架枪。伏击持续到本轮安保行动结束。"]) :- patch_agent(W,_{ambush:true},V).
apply_choice(Cmd,W,V,Lines) :- arm_command(stun,U,Cmd),!,
    adjust(W,shock,-1,N),heist_security:security_disable(W.sec,U,2,S),
    alarm_step(Step),raise_alarm(W,Step,Alarm),V=N.put(_{sec:S,alarm:Alarm}),
    unit_title(U,Name),format(string(L),"~s中弹，停机 2 个安保阶段。",[Name]),
    alarm_transition(W,V,Alerts),append([L],Alerts,Lines).
apply_choice(Cmd,W,V,["已开始留守压制。"]) :- arm_command(pin,U,Cmd),!,
    patch_agent(W,_{pin:true,pinTarget:U},V).
apply_choice(extract,W,V,[Line]) :- active_agent(W,A),
    ((W.mission==detention,A.id==W.captive ; goal_id(W,I),held(A,I))->Delivered=true;Delivered=W.delivered),
    (memberchk(chip-Q,A.bag)->Bonus is W.bonus+3*Q;Bonus=W.bonus),
    patch_agent(W,_{status:escaped,ap:0,pin:false},N),V=N.put(_{delivered:Delivered,bonus:Bonus}),
    agent_title(A.id,Name),format(string(Line),"~s已乘救生钟撤离。",[Name]).

action_exposure(T,W,V,Flags) :-
    exposed_work(T),!,
    active_agent(W,A),exposure(W,A.room,A.stance,V,Flags).
action_exposure(_,W,W,[]).

unlock(Mode,W,V) :- resolve_terminal(W,Mode,C), P is W.power-C,
    patch_agent(W,_{stance:open,pin:false,prep:none},W0),
    (memberchk(W.mission,[finale,detention])->F=W.floor;goal_id(W,I),floor_delta(W.floor,W.terminal,I,1,F)),
    V=W0.put(_{power:P,shutter:unlocked,floor:F}).
travel(W,R,St,V,[Line|Flags]) :-
    visited_rooms(W,Prev),remember(R,Prev,Visited),
    remember(R,W.known,K),patch_agent(W,_{room:R,stance:St,pin:false,prep:none},W1),
    heist_security:security_evade(W.sec,W.active,S),W2=W1.put(_{known:K,visited:Visited,sec:S}),
    room_name(W2,R,N),(St==open->M="抵达";M="隐蔽进入"),
    format(string(Line),"~s~s。",[M,N]),
    (St==covered,active_agent(W2,A),hide_fatal(W2,A,R,Reason) ->
       casualty(A.id,W2,V,Death),Flags=[Reason|Death]
    ; exposure(W2,R,St,V,Flags)).

% Entering an active surveillance cone is evidence at that moment. Hiding
% later prevents apprehension, but never refunds the alarm or reports.
contact_hit(W,Id,R,St) :- heist_security:security_contact(W.sec,Id,R,St,true).
exposure(W,R,St,V,Lines) :- active_agent(W,A),contact_hit(W,A.id,R,St),!,casualty(A.id,W,V,Lines).
exposure(W,R,open,V,Lines) :- !, active_agent(W,A),
    (\+memberchk(A.id-R,W.spotted),sight_source(W,R,Sensor,Source) ->
        raise_alarm(W,1,Alarm),
        (Sensor==drone->S0=W.sec;heist_security:security_report(W.sec,A.id,R,S0)),
        N=W.put(_{alarm:Alarm,spotted:[A.id-R|W.spotted],sec:S0}),
        (Sensor==drone->Note="侦察机发现了你，警戒增加一格。若安保阶段仍暴露在它面前，它可以向巡卫通报。"
        ;format(string(Note),"~s记录了你的位置，警戒增加一格。",[Source])), alarm_transition(W,N,Bump),Alerts=[Note|Bump]
    ; N=W, Alerts=[]),
    V=N,Lines=Alerts.
exposure(W,_,_,W,[]).
sight_source(W,R,camera,"固定镜头") :- cam_room(W,R),cam_active(W),!.
sight_source(W,R,U,N) :- member(U,[guard,reserve,drone]),heist_security:security_unit(W.sec,U,R,0),unit_title(U,N),!.

end_phase(W,V,Lines) :-
    foldl(hold_officer,W.agents,W.sec,Prepared),
    raise_alarm(W,1,BaseAlarm),alarm_level(BaseAlarm,Lv),contacts(W,Contacts),
    effective_spec(W,Current),
    findall(Id-R,(member(A,W.agents),ready_ambush(A),Id=A.id,R=A.room),Watch),
    heist_security:security_phase(Current,Prepared.put(watches,Watch),Contacts,Lv,heist_game:midphase_lock(W),S,Victims,_EngineText),
    foldl(spend_ambush,S.shots,W,Armed),length(S.shots,Fired),alarm_step(Step),raise_alarm(W,1+Fired*Step,Alarm),
    maplist(ambush_log,S.shots,Gunfire),
    findall(R,(active_at(W,R,_);member(R,W.glimpses)),VisibleRooms),
    Next is W.turn+1,Down is max(0,W.cameraDown-1),
    Base=Armed.put(_{turn:Next,alarm:Alarm,cameraDown:Down,sec:S,phase:player,observed:[],spotted:[],glimpses:[]}),
    % Reproduce the same lockdown on the persisted world as the planner used
    % between its steps. Tick existing effects before granting sight for any
    % death in this phase, so the survivor gets three full future phases.
    maplist(tick_effects,Base.agents,Older),
    resolve_victims(Victims,Base.put(agents,Older),AfterCapture,CaptureNotes),
    settle_upload(AfterCapture,AfterUpload,UploadLines),
    heist_security:security_public_logs(Prepared,AfterUpload.sec,VisibleRooms,SecurityText),
    maplist(refresh,AfterUpload.agents,Agents),
    New=AfterUpload.put(agents,Agents),finalize(New,V,EndLines),
    alarm_transition(W,V,Bump),
    format(string(Head),"第 ~d 轮安保结算。",[W.turn]),
    append([[Head],SecurityText,Gunfire,CaptureNotes,Bump,UploadLines,EndLines],Lines).
ready_ambush(A) :- A.status==active,A.stance==covered,held(A,shock),get_dict(ambush,A,true).
spend_ambush(shot(Id,_,_),W,N) :-
    agent(W,Id,A),bag_delta(A.bag,shock,-1,Bag),update_agent(W,A.put(bag,Bag),N).
ambush_log(shot(Id,U,_),Text) :-
    agent_title(Id,Name),unit_title(U,Unit),format(string(Text),"~s伏击~s。目标停机 2 轮。",[Name,Unit]).
hold_officer(A,S,Prepared) :-
    (A.status==active,A.pin==true,(get_dict(pinTarget,A,Target)->true;Target=guard),
     heist_security:security_unit(S,Target,At,Off),Off>0,At==A.room ->
      heist_security:security_disable(S,Target,2,Prepared);Prepared=S).
% A camera, a captured operator or an evacuated teammate cannot confirm the
% uplink. Resolve this only once the planner's arrests are actually applied.
settle_upload(W,V,Lines) :-
    ( W.installed==true,W.uploaded==false ->
       (active_at(W,W.terminal,A) ->
         alarm_ceiling(Max),contacts(W,Cs),effective_spec(W,Spec),
         heist_security:security_lockdown(Spec,Cs,W.sec,Sec),
         V=W.put(_{uploaded:true,alarm:Max,sec:Sec}),agent_title(A.id,Who),
         format(string(Note),"~s确认上传。机器人中枢已离线，独立运行的站内巡卫进入最高警戒。立即前往救生钟船坞。",[Who])
       ; V=W, Note="主机舱无人值守，上传暂停。让队员回到主机舱，留到下一次安保行动结束。"),
       Lines=[Note]
    ; V=W,Lines=[] ).
refresh(A,B) :- (A.status==active->B=A.put(_{ap:A.cap,ambush:false});B=A).
tick_effects(A,B) :-
    (A.status==active,A.sightRounds>0->N is A.sightRounds-1,B0=A.put(sightRounds,N);B0=A),
    (quiet_turns(A,Q),Q>0->Next is Q-1,B=B0.put(quiet,Next);B=B0).
effective_spec(W,spec(E,G,D)) :- edges(W,E),W.spec=spec(_,G,D).
resolve_victims([],W,W,[]).
resolve_victims([Id|Rest],W,V,Notes) :-
    casualty(Id,W,N,Lines),resolve_victims(Rest,N,V,Tail),append(Lines,Tail,Notes).
casualty(Id,W,V,Lines) :-
    agent(W,Id,A),A.status==active,!,
    foldl(stash_bag(A.room),A.bag,W.floor,F),
    update_agent(W,A.put(_{bag:[],status:dead,ap:0,sightRounds:0,prep:none,pin:false}),N),
    maplist(survivor_shock(Id),N.agents,Team),edges(W,E),shut_edges(W,A.room,E,Doors),
    findall(closed(X,Y,permanent),member(X-Y,Doors),New),append(W.blocked,New,Blocked),
    V=N.put(_{floor:F,agents:Team,blocked:Blocked}),
    agent_title(Id,Who),room_name(W,A.room,Place),format(string(Death),"~s在~s阵亡。",[Who,Place]),
    (A.bag==[]->Bag=[];Bag=["遗留的装备可由队友在现场回收。"]),
    (member(B,Team),B.id\==Id,memberchk(B.status,[active,escaped])->
      agent_title(B.id,Partner),format(string(H),"~s每轮最多 1 点行动力。接下来 3 轮，舱图会标出所有机器人的位置。",[Partner]),Shock=[H];Shock=[]),
    length(Doors,Count),(Count>0 -> format(string(L),"~s有 ~d 条通道封锁，本次任务内不再开放。",[Place,Count])
    ; format(string(L),"~s未关闭通道，保留通行。",[Place])),Lock=[L],
    append([[Death],Bag,Shock,Lock],Lines).
casualty(_,W,W,[]).
survivor_shock(Id,A,B) :-
    (A.id\==Id,memberchk(A.status,[active,escaped])->AP is min(1,A.ap),B=A.put(_{ap:AP,cap:1,sightRounds:3});B=A).

% The callback receives the already filtered live graph. The mission repeats
% the pure selection when committing deaths, so both simulations close the
% same physical doors. No global random stream or hidden location is used.
midphase_lock(W,Ids,spec(Open,G,D),Cs,spec(Next,G,D),Remaining) :-
    foldl(lock_for_id(W),Ids,Open,Next),exclude(fallen(Ids),Cs,Remaining).
fallen(Ids,contact(Id,_,_)) :- memberchk(Id,Ids).
lock_for_id(W,Id,E,Next) :- agent(W,Id,A),shut_edges(W,A.room,E,Cut),subtract(E,Cut,Next).
shut_edges(W,R,Open,Closed) :-
    findall(Order-(A-B),(member(A-B,Open),(R==A;R==B),term_hash(key(W.seed,R,A,B),Order)),Pairs),
    keysort(Pairs,Sorted),pairs_values(Sorted,Candidates),length(Candidates,K),Quota is K//2,
    choose_shutters(Candidates,Open,W,R,Quota,Closed).
choose_shutters(_,_,_,_,0,[]) :- !.
choose_shutters([],_,_,_,_,[]).
choose_shutters([Gate|Tail],Open,W,R,N,Out) :-
    selectchk(Gate,Open,Trial),
    % Preserve the route to the exit for every living diver, the incident
    % room (dropped objective), and the host. Do not enforce optional rooms.
    ( forall(member(A,W.agents),escape_connected(Trial,A.room,W.exit)),
      escape_connected(Trial,R,W.exit),escape_connected(Trial,W.terminal,W.exit),
      forall((goal_id(W,Item),member(at(Drop,Item,_),W.floor)),escape_connected(Trial,Drop,W.exit)),
      power_route(W,Open,Trial)
    -> M is N-1,Out=[Gate|More],choose_shutters(Tail,Trial,W,R,M,More)
    ; choose_shutters(Tail,Open,W,R,N,Out)).
% A casualty must not cut the squad off from its only available means of
% powering a still-sealed terminal. Deliberate earlier spending still matters.
power_route(W,Open,Trial) :-
    (W.shutter==sealed,resolve_terminal(W,normal,Cost),W.power<Cost,
      \+ (active_at(W,_,A),held(A,cell)),power_reachable(W,Open)
    -> once(power_reachable(W,Trial))
    ; true).
power_reachable(W,E) :-
    (\+memberchk(relay,W.drained),Source=relay;member(at(Source,cell,N),W.floor),N>0),
    escape_connected(E,Source,W.exit).
escape_connected(E,A,B) :- flood([A],[],E,B).
flood([B|_],_,_,B) :- !.
flood([R|Rest],Seen,E,B) :-
    findall(X,(connected(E,R,X),\+memberchk(X,[R|Seen]),\+memberchk(X,Rest)),Neighbors),
    append(Rest,Neighbors,Queue),flood(Queue,[R|Seen],E,B).
stash_bag(R,I-Q,F,N) :- floor_delta(F,R,I,Q,N).
finalize(W,V,Flags) :-
    (member(A,W.agents),A.status==active ->
        (active_agent(W,_)->V=W;V=W.put(active,A.id)),Flags=[]
    ; findall(X,(member(B,W.agents),B.status==escaped,X=B.id),Survivors),
      (Survivors==[]->End=lost,T="没有潜水员生还，行动终止。"
      ; (W.delivered==true;W.uploaded==true)-> End=won,T="任务完成。救生钟已向海面发送任务成果。"
      ; W.installed==true ->End=retreated,T="有队员成功撤离，但主机未确认核心上传。"
      ; End=retreated,T="有队员成功撤离，但任务目标仍留在水下。"),
      V=W.put(_{outcome:End,phase:over,reason:T}),Flags=[T]).
alarm_message(2,"二级警戒：枢纽镜头启用，终端破解多耗 1 电力。").
alarm_message(3,"三级警戒：启用热源扫描，安保阶段派遣增援巡卫。").
alarm_transition(Before,After,Lines) :-
    level(Before,L),level(After,Next),(Next>L->alarm_message(Next,Info),Lines=[Info];Lines=[]).

room_name(W,R,Name) :-
    (R==W.terminal -> (W.mission==finale->Name="核心主机舱";W.mission==detention->Name="拘留隔舱";Name="档案终端舱")
    ; R==W.exit->Name="救生钟船坞";name(R,Name)).

% Old expedition saves did not distinguish an identified room from an entered
% one. Recover only provable visits, never every room the team peeked at.
visited_rooms(W,Rooms) :-
    (get_dict(visited,W,Saved)->Base=Saved;Base=[dock]),
    findall(R,proven_visit(W,R),Evidence),append(Base,Evidence,All),sort(All,Rooms).
proven_visit(W,R) :- member(A,W.agents),R=A.room.
proven_visit(W,R) :- member(R,W.drained).
proven_visit(W,R) :- W.safeOpen==true,R=W.safe.
proven_visit(W,R) :- W.shutter==unlocked,R=W.terminal.
mapped_edge(Visited,X,Y) :- (memberchk(X,Visited)->true;memberchk(Y,Visited)).
frontier(Visited,E,R) :- member(K,Visited),connected(E,K,R),!.
display_room(W,Visited,E,R) :- world_tile(W,R,_,_,_,_), (memberchk(R,W.known)->true;frontier(Visited,E,R)).
room_data(W,R,View) :- world_tile(W,R,X,Y,Hull,Base),
    (memberchk(R,W.known) ->
       Known=true,room_name(W,R,N),room_info(W,R,Base,D,Kind)
    ; Known=false,N="未知舱室",D="在门口窥察或进入后才能辨认。",Kind=unknown),
    (Known==true,cam_room(W,R),cam_active(W)->Camera=true;Camera=false),
    (seen_now(W,R)->Sight=true;Sight=false),
    Basic=room{id:R,name:N,x:X,y:Y,known:Known,liveVision:Sight,description:D,kind:Kind,camera:Camera},
    (Known==true->(room_has_cover(W,R)->C=true;C=false),View=Basic.put(_{hasCover:C,hullName:Hull});View=Basic).
room_info(W,R,_,D,terminal) :- R==W.terminal,!,
    (W.shutter==sealed ->
        resolve_terminal(W,normal,C), resolve_terminal(W,remote,RC),
        (findall(Id,(member(A,W.agents),A.status==active,Id=A.id),[_,_]) ->
          format(string(Help),"控制室的队友远程接入需 ~d 电力。",[RC])
        ; Help="单人行动须亲自破解。"),
        (W.power<C -> Charge="电力不足时可用便携电芯，或前往继电间抽电。";Charge=""),
        format(string(D),"现场破解需 2 行动点、~d 电力（现有 ~d）。受伤队员可分两轮连接并破解。~s~s",[C,W.power,Help,Charge])
    ; W.mission==finale->core_status(W,State),core_detail(State,D)
    ; W.mission==detention-> (W.rescued==true->D="拘留隔舱已空。";D="牢门已解锁。解开队友的束带，再带其一同撤离。")
    ; goal_id(W,I),item(I,Item,Unit),format(string(D),"档案柜已解锁。~s占 ~d 格背包负重。",[Item,Unit])).
room_info(W,R,_,"在现场行动中选择撤离。每位队员分别登钟；最后一人离站才结算。",exit) :- R==W.exit,!.
room_info(W,R,Base,D,store) :- R==W.safe,!, (W.safeOpen==false->H="柜内有一枚回收芯片。开柜后另行拾取，占 1 格，携出后获得 3 经费。";H="回收柜已经开启。"),
    string_concat(Base,H,D).
room_info(_,control,D,D,console) :- !.
room_info(_,relay,D,D,power) :- !.
room_info(_,supply,D,D,store) :- !.
room_info(_,_,D,D,room).
cam_room(W,R) :- R==W.camera,!.
cam_room(W,R) :- R==hub,level(W,L),L>=2.
item_data(I-Q,D) :- item(I,N,Weight),item_detail(I,Tip),D=item{id:I,name:N,qty:Q,weight:Weight,detail:Tip}.
agent_data(_W,A,D) :-
    agent_title(A.id,N),maplist(item_data,A.bag,Items),bag_weight(A.bag,Load),
    (A.prep=sneak(R)->format(string(Prep),"sneak:~w",[R]);atom_string(A.prep,Prep)),
    quiet_turns(A,Quiet),(ready_ambush(A)->Armed=true;Armed=false),D=agent{ambush:Armed,id:A.id,name:N,room:A.room,ap:A.ap,apMax:A.cap,sightRounds:A.sightRounds,quietTurns:Quiet,prep:Prep,
            stance:A.stance,status:A.status,inventory:Items,load:Load,capacity:4,pinning:A.pin,warning:""}.
observed_intent(W,U,Intent) :-
    effective_spec(W,Spec),heist_security:security_forecast(Spec,W.sec,U,W.known,Intent).
enemy_data(W,U,D) :- visible_unit(W,U,R,C),unit_title(U,N),
    (C>0->format(string(Intent),"停机，剩余 ~d 次安保阶段。",[C])
    ; memberchk(U,W.observed)->observed_intent(W,U,Intent)
    ; Intent="未观察。花 1 行动点辨认下一步。"),
    D=enemy{id:U,name:N,room:R,intent:Intent,disabled:C}.

% A passive contact is only a position. Never feed it back into seen_now/2,
% which also governs room contents, observe and EMP targeting.
radar_contacts(W,Rooms,Contacts) :-
    ( active_at(W,_,A),A.sightRounds>0 ->
        findall(P,(heist_security:security_unit(W.sec,U,R,_),world_tile(W,R,X,Y,_,_),
            Basic=ping{id:U,x:X,y:Y},
            (member(Room,Rooms),Room.id==R->P=Basic.put(room,R);P=Basic)),Contacts)
    ; Contacts=[] ).

action_data(W,D) :-
    legal(W,T,G,C,N,H),wire(T,S),
    Base=action{command:S,label:N,group:G,detail:H,ap:C,cost:C},
    (T=move(R)->active_agent(W,A),going(W,A.room,R,Dir),D=Base.put(_{target:R,direction:Dir})
    ; T=sneak(R)->D=Base.put(target,R);T=peek(R)->D=Base.put(target,R);T=brace(R)->D=Base.put(target,R)
    ; T=switch(Id)->D=Base.put(target,Id)
    ; target_unit(T,Unit)->D=Base.put(targetUnit,Unit)
    ; D=Base).
target_unit(emp(U),U).
target_unit(observe(U),U).
target_unit(T,U) :- arm_command(_,U,T).
objective(W,Text) :-
    (W.outcome\==playing->Text=W.reason
    ; W.uploaded==true->Text="核心上传已确认。让仍在站内的队员乘救生钟撤离。"
    ; W.delivered==true->Text="目标已保全。让仍在站内的队员抵达救生钟并撤离。"
    ; W.installed==true->core_status(W,State),core_detail(State,Text)
    ; W.mission==detention,W.rescued==true -> agent_title(W.captive,CN),
        (agent(W,W.captive,C),C.status==active ->
           format(string(Text),"~s已脱离拘留。让获救者亲自登上救生钟。",[CN])
        ;format(string(Text),"~s已阵亡。其余队员仍可以撤退。",[CN]))
    ; W.mission==detention,W.shutter==unlocked -> target_title(W,CN),format(string(Text),"牢门已开启。在隔舱内解救~s。",[CN])
    ; goal_id(W,I),member(A,W.agents),A.status==active,held(A,I)->
       agent_title(A.id,N),target_title(W,T),
       format(string(Text),"~s携有~s。找到救生钟，让携带者撤离。",[N,T])
    ; W.mission==finale, W.shutter==unlocked->core_detail(ready,Text)
    ; goal_id(W,I),member(at(R,I,_),W.floor) ->
       target_title(W,T),room_name(W,R,Place),
       (active_agent(W,A),A.room==R,\+fits(A,I) ->
          item(I,_,U),bag_weight(A.bag,Load),Need is U+Load-4,
          format(string(Text),"~s在本舱，还要腾出 ~d 格才能拾取。可消耗装备、放下物品或交给队友。",[T,Need])
       ;format(string(Text),"~s留在~s。取到目标后，携带者需要到救生钟撤离。",[T,Place]))
    ; memberchk(W.terminal,W.known)->resolve_terminal(W,normal,C),
       (W.power<C->format(string(Text),"终端需 ~d 电力，现有 ~d。可用电芯或继电间补电；若有队友，可在控制室远程破解并节省 1 电力。",[C,W.power])
       ; Text="任务终端已定位。抵达终端并破解防火墙。")
    ; W.mission==detention->target_title(W,CN),format(string(Text),"侦察密舱，找到并解救~s，让获救者乘钟撤离。",[CN])
    ; Text="勘察舱站，找到任务终端和救生钟。").
alarm_hint(W,T) :-
    level(W,L),
    (L>=3->T="最高警戒。增援与热扫描已启用，救生钟仍可使用。"
    ; alarm_step(S),K is S-W.alarm mod S,Next is L+1,alarm_message(Next,What),
      format(string(T),"距下一级还差 ~d 格。~s",[K,What])).

core_status(W,S) :-
    (W.mission\==finale -> S=not_applicable ; W.uploaded==true -> S=confirmed
    ; W.installed==true -> (active_at(W,W.terminal,_) -> S=uploading ; S=paused)
    ; W.shutter==unlocked -> S=ready ; S=sealed).
core_detail(ready,"主机已解锁。接入核心后，至少一名队员须留在主机舱，直到下一次安保行动结束。").
core_detail(uploading,"核心正在上传。至少一名队员须留在主机舱，直到这次安保行动结束。可以进掩体或换人值守。").
core_detail(paused,"上传暂停，主机舱无人值守。让任一队员返回主机舱，留到下一次安保行动结束。").
core_detail(confirmed,"核心上传已确认。队员可以前往救生钟。").

view(W,D) :-
    visited_rooms(W,Visited),full_edges(W,E),
    findall(RD,(display_room(W,Visited,E,R),room_data(W,R,Info),
        (memberchk(R,Visited)->Entered=true;Entered=false),RD=Info.put(visited,Entered)),Rooms),
    findall(link{from:X,to:Y,closed:B,remaining:N},(member(X-Y,E),mapped_edge(Visited,X,Y),
        (closed_link(W,X,Y,N)->B=true;B=false,N=0)),Links),
    maplist(agent_data(W),W.agents,Agents),findall(ED,enemy_data(W,_,ED),Enemies),radar_contacts(W,Rooms,Contacts),
    (W.outcome==playing->findall(AD,action_data(W,AD),Actions);Actions=[]),
    findall(FData,(member(at(Place,I,Q),W.floor),seen_now(W,Place),item_data(I-Q,ID),FData=ID.put(room,Place)),Floor),
    objective(W,Goal),alarm_hint(W,Hint),level(W,Level),target_title(W,TName),core_status(W,Core),
    alarm_step(Step),alarm_ceiling(Max),Alarm is min(W.alarm,Max),
    D=_{version:2,seed:W.seed,turn:W.turn,alarm:Alarm,alarmStep:Step,alarmMax:Max,level:Level,apMax:W.apMax,power:W.power,
        outcome:W.outcome,reason:W.reason,objective:Goal,phase:W.phase,active:W.active,
        agents:Agents,rooms:Rooms,links:Links,enemies:Enemies,radarContacts:Contacts,actions:Actions,nextAlarm:Hint,
        floor:Floor,bonusCredits:W.bonus,mission:W.mission,targetName:TName,coreStatus:Core},!.
