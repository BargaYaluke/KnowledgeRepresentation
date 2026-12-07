:- encoding(utf8).
:- module(compat_game, [initial/2, initial/3, perform/4, view/2]).
:- use_module(compat_security, []).
:- use_module(library(lists)).
:- use_module(library(apply)).
:- use_module(library(pairs)).

% A world is ground. Web transactions and the terminal can keep separate worlds.
% Only legal/6 generates commands; wire input is compared as text, never called.
tile(relay,   0,0,"继电间","墙上的继电器还有一份可抽取的电力。").
tile(control, 1,0,"控制室","远程链路连着档案终端。队友抵达终端时，可以从这里帮忙破解。").
tile(north,   2,0,"北侧密舱","隔压门后装有一套独立的任务设施。").
tile(dock,    0,1,"对接舱","行动组从此进入站内。需要找到救生钟才能返航。").
tile(hub,     1,1,"中央枢纽","主通道交汇在这里。门边可侦察，矮墙后能避开直接视线。").
tile(gallery, 2,1,"观察廊","观察窗后有一道可供藏身的矮墙。").
tile(supply,  0,2,"工具间","应急器材放在开放式柜架上，队员可以自行分配。").
tile(pump,    1,2,"泵房","泵组旁备有一节备用电源。").
tile(south,   2,2,"南侧密舱","隔压门后装有一套独立的任务设施。").
name(R,N) :- tile(R,_,_,N,_).
hull([relay-control,control-north,dock-hub,hub-gallery,supply-pump,pump-south,
      relay-dock,control-hub,north-gallery,dock-supply,hub-pump,gallery-south]).
connected(Edges,A,B) :- member(E,Edges),(E=A-B;E=B-A).
going(A,B,n) :- tile(A,X,Y,_,_), tile(B,X,Z,_,_), Z is Y-1.
going(A,B,s) :- tile(A,X,Y,_,_), tile(B,X,Z,_,_), Z is Y+1.
going(A,B,e) :- tile(A,X,Y,_,_), tile(B,Z,Y,_,_), Z is X+1.
going(A,B,w) :- tile(A,X,Y,_,_), tile(B,Z,Y,_,_), Z is X-1.
dname(n,"北"). dname(s,"南"). dname(e,"东"). dname(w,"西").
% Carve one or two bulkheads from the authored lattice. Every generated
% configuration must be connected and have at least two routes out of Dock.
station_edges(Seed,E) :-
    hull(H),B is Seed mod 4,
    nth0(B,[relay-control,hub-pump,gallery-south,dock-supply],Wall),
    selectchk(Wall,H,Baseline),
    ( Seed mod 7=<2, Seed mod 7=\=0,
      Walls=[relay-dock,north-gallery,supply-pump,control-north,hub-gallery,pump-south],
      I is (Seed//7 + Seed//4) mod 6, nth0(I,Walls,Extra), selectchk(Extra,Baseline,Candidate),
      findall(X,connected(Candidate,dock,X),DockExits), length(DockExits,K), K>=2,
      forall(tile(R,_,_,_,_),reachable(Candidate,[dock],[],R))
    -> E=Candidate ; E=Baseline ).
reachable(_, [R|_],_,R) :- !.
reachable(E, [X|Tail],Seen,R) :-
    findall(Y,(connected(E,X,Y),\+memberchk(Y,[X|Seen]),\+memberchk(Y,Tail)),More),
    append(Tail,More,Queue), reachable(E,Queue,[X|Seen],R).

agent_title(lin,"林澈"). agent_title(qiao,"乔安").
unit_title(guard,"巡逻机"). unit_title(drone,"侦察无人机"). unit_title(reserve,"增援巡卫").
item(cell,"便携电芯",1). item(emp,"脉冲器",1). item(shock,"电击栓",1).
item(box,"事故黑匣子",3). item(intel,"设施目录",3). item(crate,"补给匣",2).
item(chip,"回收芯片",1).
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
    A=agent{id:Id,room:dock,ap:AP,stance:covered,status:active,bag:B,pin:false}.
fit_stack(I-Q,B,N) :-
    bag_weight(B,Used),Add is min(Q,4-Used), (Add>0->bag_delta(B,I,Add,N);N=B).
pack_extra(I,A,B) :- (memberchk(I,[cell,emp,shock]),fits(A,I)->bag_delta(A.bag,I,1,New),B=A.put(bag,New);B=A).
setup_team(Config,AP,Active,Agents) :-
    (get_dict(apMax,Config,N),memberchk(N,[4,5])->AP=N;AP=4),
    (get_dict(roster,Config,R),is_list(R)->findall(Id,(member(Id,[lin,qiao]),memberchk(Id,R)),Ids);Ids=[lin,qiao]),
    Ids=[Active|_],maplist(kit_agent(Config,AP),Ids,[First|Rest]),
    (get_dict(loadout,Config,Extras),is_list(Extras)->foldl(pack_extra,Extras,First,Equipped);Equipped=First),
    Agents=[Equipped|Rest].

initial(Seed,World) :- initial(Seed,_{},World).
initial(Seed,Config,World) :-
    must_be(integer,Seed), must_be(dict,Config),
    (get_dict(mission,Config,M0), atom_string(M,M0),memberchk(M,[archive,intel,supply,finale,detention])->true;M=archive),
    (get_dict(power,Config,P0),integer(P0)->P is max(0,min(12,P0));P=3),
    station_edges(Seed,Edges),
    (Seed mod 2 =:= 0 -> Terminal=north, Exit=south, Cam=gallery ; Terminal=south,Exit=north,Cam=pump),
    (Seed mod 3 =:= 0 -> GR=[gallery,north,control,hub] ; GR=[control,north,gallery,hub]),
    DR=[pump,supply,dock,hub], Spec=spec(Edges,GR,DR),
    compat_security:security_initial(Seed,Spec,Sec),
    setup_team(Config,AP,Active,Agents),
    (M==detention ->
        Agents=[Starter], selectchk(Starter.id,[lin,qiao],[Captive]),
        (get_dict(captiveId,Config,Requested)->Requested==Captive;true)
    ; Captive=none),
    (get_dict(startAlarm,Config,SA),integer(SA)->InitialAlarm is min(9,max(0,SA)); InitialAlarm=0),
    (Seed mod 2 =:= 0->Safe=supply;Safe=relay),
    World=world{seed:Seed,mission:M,power:P,turn:1,alarm:InitialAlarm,phase:player,outcome:playing,
                reason:"",active:Active,apMax:AP,agents:Agents,terminal:Terminal,exit:Exit,camera:Cam,
                safe:Safe,safeOpen:false,bonus:0,known:[dock],glimpses:[],observed:[],drained:[],spotted:[],
                floor:[at(supply,emp,2),at(supply,shock,1),at(pump,cell,1)],
                shutter:sealed,captive:Captive,rescued:false,cameraDown:0,installed:false,uploaded:false,delivered:false,sec:Sec,spec:Spec}.

edges(W,E) :- W.spec=spec(E,_,_).
agent(W,Id,A) :- member(A,W.agents),A.id==Id, !.
active_agent(W,A) :- agent(W,W.active,A), A.status==active.
update_agent(W,A,V) :- select(Prev,W.agents,Rest), Prev.id==A.id, !,
    append([A],Rest,Unsorted), sort_agents(Unsorted,Agents), V=W.put(agents,Agents).
sort_agents(Agents,Sorted) :- map_list_to_pairs(agent_key,Agents,Pairs),keysort(Pairs,KS),pairs_values(KS,Sorted).
agent_key(A,A.id).
active_at(W,R,A) :- member(A,W.agents), A.status==active,R=A.room.
patch_agent(W,Dict,V) :- active_agent(W,A), B=A.put(Dict),update_agent(W,B,V).
spend(W,N,V) :- active_agent(W,A), AP is A.ap-N, AP>=0,patch_agent(W,_{ap:AP},V).
team_other(W,A,B) :- member(B,W.agents), B.id\==A.id,B.status==active.
held(A,I) :- memberchk(I-N,A.bag), N>0.
bag_weight(B,W) :- findall(K,(member(I-Q,B),item(I,_,U),K is Q*U),Ns),sum_list(Ns,W).
fits(A,I) :- bag_weight(A.bag,N),item(I,_,L),capacity(C), N+L=<C.
bag_delta(B,I,D,N) :-
    (selectchk(I-Q,B,Rest)->true;Q=0,Rest=B),Left is Q+D,Left>=0,
    (Left=:=0->N=Rest;N=[I-Left|Rest]).
adjust(W,I,D,V) :- active_agent(W,A),bag_delta(A.bag,I,D,B),patch_agent(W,_{bag:B},V).
floor_delta(F,R,I,D,New) :-
    (selectchk(at(R,I,Q),F,T)->true;Q=0,T=F), N is Q+D,N>=0,
    (N=:=0->New=T;New=[at(R,I,N)|T]).
remember(X,Xs,Ys) :- (memberchk(X,Xs)->Ys=Xs;Ys=[X|Xs]).
resolve_terminal(W,normal,C) :-
    (W.alarm>=10->Tier=1;Tier=0), (memberchk(W.mission,[archive,finale])->Base=4;W.mission==supply->Base=2;Base=3), C is Base+Tier.
resolve_terminal(W,remote,C) :- resolve_terminal(W,normal,N), C is N-1.
seen_now(W,R) :- (active_at(W,R,_);memberchk(R,W.glimpses)),!.
visible_unit(W,U,R,Disabled) :- compat_security:security_unit(W.sec,U,R,Disabled),seen_now(W,R).
contacts(W,Cs) :- findall(contact(Id,R,St),(member(A,W.agents),A.status==active,Id=A.id,R=A.room,St=A.stance),Cs).
level(W,Level) :- Level is min(6,W.alarm//5).
cam_active(W) :- W.cameraDown=:=0.
can_operate(W,A) :- A.room==W.terminal,W.shutter==sealed.
other_on_terminal(W,A) :- team_other(W,A,B),B.room==W.terminal.
goal_id(W,I) :- mission_item(W.mission,I).

% Prices are action points. All costs and availability are shared by the UI
% projection and the accepted-command relation, including team switching.
legal(W,retry,turn,0,"重试安保规划","重新运行刚才未结算的安保阶段，不会重复扣费。") :- W.phase==pending,!.
legal(W,Term,Group,C,Text,Tip) :-
    W.outcome==playing,W.phase==player,active_agent(W,A),
    choice(W,A,Term,Group,C,Text,Tip),A.ap>=C,
    ( under_watch(W,A) -> escape_response(Term) ; true ).
under_watch(W,A) :-
    A.stance==open, compat_security:security_warning(W.sec,A.id,A.room).
escape_response(move(_)). escape_response(sneak(_)). escape_response(cover).
escape_response(emp(_)). escape_response(switch(_)). escape_response(end_turn).
choice(W,A,switch(Id),team,0,Text,"切换控制对象，保留两人的位置和剩余行动点。") :-
    team_other(W,A,B), Id=B.id,agent_title(Id,N),format(string(Text),"切换至~s",[N]).
choice(_,_,end_turn,turn,0,"结束回合","放弃本轮剩余行动点，安保行动、警戒推进一格，再恢复行动点。").
choice(W,A,move(R),move,1,Text,Tip) :- edges(W,E),connected(E,A.room,R),
    dest_label(W,A.room,R,Text),move_tip(W,R,Tip).
choice(W,A,peek(R),intel,1,Text,"从门后侦察舱室与当前安保位置，不暴露、不移动。") :-
    edges(W,E),connected(E,A.room,R),\+seen_now(W,R),
    dest_label(W,A.room,R,L),format(string(Text),"窥察 · ~s",[L]).
choice(W,A,sneak(R),move,2,Text,"进入已勘察舱室并直接利用掩体；不会触发固定镜头。") :-
    edges(W,E),connected(E,A.room,R),memberchk(R,W.known),room_name(W,R,N),format(string(Text),"隐蔽进入~s",[N]).
choice(_,A,cover,interact,1,"进入掩体","掩护可避开直接截停，不能让安保忘记此前的报告。") :- A.stance\==covered.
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
    can_operate(W,A),resolve_terminal(W,normal,C),W.power>=C,
    format(string(Tip),"耗 ~d 电力解锁。操作面板会离开掩体。",[C]).
choice(W,A,remote_hack,team,2,"为队友远程破解",Tip) :-
    A.room==control,W.shutter==sealed,other_on_terminal(W,A),
    resolve_terminal(W,remote,C),W.power>=C,
    format(string(Tip),"队友已靠近终端。从控制室接入只需 ~d 电力，队友无需操作面板。",[C]).
choice(W,A,rescue,interact,1,Text,"解除束带并放出队员。获救者没有装备，本轮先在掩体等待，下一轮恢复行动。") :-
    W.mission==detention,W.shutter==unlocked,W.rescued==false,A.room==W.terminal,
    \+agent(W,W.captive,_),agent_title(W.captive,N),format(string(Text),"解救~s",[N]).
choice(W,A,install_core,interact,1,"接入并上传核心","下一次安保行动结束时，主机舱内须有一名未被拘留的队员。可以进掩体，也可以换人值守。") :-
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
choice(W,A,emp(U),gear,1,Text,"消耗脉冲器，使可见目标停机两个安保阶段。") :-
    held(A,emp),visible_unit(W,U,_,D),D=:=0,unit_title(U,N),format(string(Text),"脉冲干扰~s",[N]).
choice(W,A,stun,gear,1,"电击巡逻机","从掩体中消耗一枚电击栓，使同舱巡逻机停机两个安保阶段。") :-
    held(A,shock),A.stance==covered,compat_security:security_unit(W.sec,guard,R,0),R==A.room.
choice(W,A,pin,team,1,"留守压制巡逻机","留在同舱持续压制停机的巡逻机。你可以切换队员；主动离位或操作设施将解除压制。") :-
    A.pin==false,compat_security:security_unit(W.sec,guard,R,D),R==A.room,D>0.
choice(W,A,extract,interact,1,Text,Tip) :- A.room==W.exit,
    (W.mission==detention,A.id==W.captive ->Text="获救队员撤离",Tip="获救队员亲自登上救生钟，救援才会计入战役。"
    ; goal_id(W,I),held(A,I) -> Text="携目标乘钟撤离",Tip="本名队员与目标离站。其他队员仍可行动。"
    ; W.uploaded==true -> Text="撤离核心站",Tip="上传已确认，本名队员离站。"
    ; W.installed==true -> Text="提前撤离",Tip="上传尚未确认。若全队此时离站，只会记为撤退。"
    ; Text="单人撤离",Tip="本名队员立即离站。尚未完成目标时全员撤离，任务将判为撤退。").

dest_label(W,H,T,Text) :-
    going(H,T,D),dname(D,L),(memberchk(T,W.known)->room_name(W,T,N);N="未勘察舱室"),
    format(string(Text),"向~s · ~s",[L,N]).
move_tip(W,R,Tip) :-
    ( seen_now(W,R),(compat_security:security_unit(W.sec,guard,R,0);compat_security:security_unit(W.sec,reserve,R,0))->
       Tip="此舱有值守巡卫。公开进舱会被瞄准，必须先离开、隐蔽或解除威胁。"
    ; memberchk(R,W.known),cam_room(W,R),cam_active(W) ->
       Tip="镜头工作中。直接走入会暴露位置并增加一格警戒。"
    ; Tip="前进一舱，到达时处于暴露状态。也可先侦察门后。").

wire(T,S) :- (T=..[V,Arg] -> format(string(S),"~w:~w",[V,Arg]); atom_string(T,S)).
perform(W,Command,V,Lines) :-
    string(Command), once((legal(W,T,_,C,_,_),wire(T,Command))),
    (memberchk(T,[end_turn,retry]) ->
       catch(end_phase(W,V,Lines),Error,recover_planner(Error,W,V,Lines))
    ; spend(W,C,W0), apply_choice(T,W0,V0,Messages), action_exposure(T,V0,V1,Notices),finalize(V1,V,Flags),
      append([Messages,Notices,Flags],Lines)), !.

% Planner errors freeze the old security state in place. Retry neither advances
% time twice nor restores spent player AP. Programming errors stay visible.
recover_planner(error(planner_error(Detail),_),W,V,[Line]) :- !,
    V=W.put(phase,pending),format(string(Line),"安保规划暂停。本轮尚未结算，修复规划器后可重试。原因：~w",[Detail]).
recover_planner(Error,_,_,_) :- throw(Error).

apply_choice(switch(Id),W,V,[Line]) :-
    V=W.put(active,Id),agent_title(Id,N),format(string(Line),"现由~s行动。",[N]).
apply_choice(move(R),W,V,Lines) :- travel(W,R,open,V,Lines).
apply_choice(sneak(R),W,V,Lines) :- travel(W,R,covered,V,Lines).
apply_choice(peek(R),W,V,[Line]) :-
    remember(R,W.known,K),remember(R,W.glimpses,G),V=W.put(_{known:K,glimpses:G}),
    room_name(V,R,N),format(string(Line),"门后是~s。本轮可观察这里的安保单位。",[N]).
apply_choice(cover,W,V,["已躲入掩体。"]) :-
    compat_security:security_evade(W.sec,W.active,S),
    patch_agent(W,_{stance:covered,pin:false},N),V=N.put(sec,S).
apply_choice(observe(U),W,V,[Line]) :-
    remember(U,W.observed,O),V=W.put(observed,O),compat_security:security_forecast(W.spec,W.sec,U,Line).
apply_choice(open_safe,W,V,["回收柜已开启。芯片仍在托盘上，拾取需 1 格背包。"]) :-
    patch_agent(W,_{stance:open,pin:false},N),P is W.power-1,
    floor_delta(W.floor,W.safe,chip,1,F),V=N.put(_{power:P,floor:F,safeOpen:true}).
apply_choice(siphon,W,V,["继电器已放电，电力增加 3（储能上限 12）。"]) :-
    P is min(12,W.power+3),patch_agent(W,_{stance:open,pin:false},N),V=N.put(_{power:P,drained:[relay|W.drained]}).
apply_choice(disable_camera,W,V,["监控已切换为旧画面，两个安保阶段后恢复。"]) :-
    P is W.power-1,patch_agent(W,_{stance:open,pin:false},N),V=N.put(_{power:P,cameraDown:2}).
apply_choice(hack,W,V,["防火墙已解除。继续操作终端才能完成任务。"]) :- unlock(normal,W,V).
apply_choice(remote_hack,W,V,["远程链路已接通。终端前的队员可以领取任务物或安装核心。"]) :- unlock(remote,W,V).
apply_choice(rescue,W,V,[Line]) :-
    patch_agent(W,_{stance:open,pin:false},N),
    Freed=agent{id:W.captive,room:W.terminal,ap:0,stance:covered,status:active,bag:[],pin:false},
    sort_agents([Freed|N.agents],Agents),V=N.put(_{agents:Agents,rescued:true}),
    agent_title(W.captive,Name),format(string(Line),"~s脱离拘留，本轮在掩体中休整。下轮可切换并带其撤离。",[Name]).
apply_choice(install_core,W,V,["核心开始上传。下一次安保行动结束时，主机舱内至少要有一名队员。可以进掩体，也可以让队友接班。"]) :-
    patch_agent(W,_{stance:open,pin:false},N),V=N.put(installed,true).
apply_choice(take(I),W,V,[Line]) :- active_agent(W,A),floor_delta(W.floor,A.room,I,-1,F),
    adjust(W,I,1,N),patch_agent(N,_{stance:open,pin:false},N1),V=N1.put(floor,F),
    item(I,T,Slots),agent_title(A.id,Who),active_agent(V,P),bag_weight(P.bag,Load),capacity(Cap),format(string(Line),"~s拾取了~s（~d 格），背包已用 ~d / ~d 格。",[Who,T,Slots,Load,Cap]).
apply_choice(drop(I),W,V,[Line]) :- active_agent(W,A),floor_delta(W.floor,A.room,I,1,F),
    adjust(W,I,-1,N),V=N.put(floor,F),item(I,T,_),format(string(Line),"~s留在当前舱室。",[T]).
apply_choice(give(I),W,V,[Line]) :- active_agent(W,A),team_other(W,A,B),adjust(W,I,-1,N),
    bag_delta(B.bag,I,1,Bag),update_agent(N,B.put(bag,Bag),V),
    item(I,Item,_),agent_title(B.id,Name),format(string(Line),"已将~s交给~s。",[Item,Name]).
apply_choice(use_cell,W,V,["电芯已接入全队电网，最多恢复 3 点电力。"]) :-
    adjust(W,cell,-1,N),P is min(12,W.power+3),V=N.put(power,P).
apply_choice(emp(U),W,V,[Line]) :- adjust(W,emp,-1,N),compat_security:security_disable(W.sec,U,2,S),
    V=N.put(sec,S),unit_title(U,T),format(string(Line),"~s受到干扰，接下来两个安保阶段停机。",[T]).
apply_choice(stun,W,V,["巡逻机已短路两个安保阶段。留守压制可以延长停机。"]) :-
    adjust(W,shock,-1,N),compat_security:security_disable(W.sec,guard,2,S),V=N.put(sec,S).
apply_choice(pin,W,V,["留守压制已开始。切换队员不会中断压制。"]) :-
    patch_agent(W,_{pin:true,stance:covered},V).
apply_choice(extract,W,V,[Line]) :- active_agent(W,A),
    ((W.mission==detention,A.id==W.captive ; goal_id(W,I),held(A,I))->Delivered=true;Delivered=W.delivered),
    (memberchk(chip-Q,A.bag)->Bonus is W.bonus+3*Q;Bonus=W.bonus),
    patch_agent(W,_{status:escaped,ap:0,pin:false},N),V=N.put(_{delivered:Delivered,bonus:Bonus}),
    agent_title(A.id,Name),format(string(Line),"~s已乘救生钟撤离。",[Name]).

action_exposure(T,W,V,Flags) :-
    (T=take(_);memberchk(T,[hack,remote_hack,install_core,open_safe,siphon,rescue])),!,
    active_agent(W,A),exposure(W,A.room,A.stance,V,Flags).
action_exposure(_,W,W,[]).

unlock(Mode,W,V) :- resolve_terminal(W,Mode,C), P is W.power-C,
    patch_agent(W,_{stance:open,pin:false},W0),
    (memberchk(W.mission,[finale,detention])->F=W.floor;goal_id(W,I),floor_delta(W.floor,W.terminal,I,1,F)),
    V=W0.put(_{power:P,shutter:unlocked,floor:F}).
travel(W,R,St,V,[Line|Flags]) :-
    remember(R,W.known,K),patch_agent(W,_{room:R,stance:St,pin:false},W1),
    compat_security:security_evade(W.sec,W.active,S),W2=W1.put(_{known:K,sec:S}),
    room_name(W2,R,N),(St==open->M="抵达";M="隐蔽进入"),
    format(string(Line),"~s~s。",[M,N]),
    exposure(W2,R,St,V,Flags).

% Entering an active surveillance cone is evidence at that moment. Hiding
% later prevents apprehension, but never refunds the alarm or reports.
exposure(W,R,open,V,Lines) :- !, active_agent(W,A),
    (\+memberchk(A.id-R,W.spotted),sight_source(W,R,Sensor,Source) ->
        Alarm is min(30,W.alarm+1),
        (Sensor==drone->S0=W.sec;compat_security:security_report(W.sec,A.id,R,S0)),
        N=W.put(_{alarm:Alarm,spotted:[A.id-R|W.spotted],sec:S0}),
        (Sensor==drone->Note="侦察机发现了你，警戒增加一格。若安保阶段仍暴露在它面前，它可以向巡卫通报。"
        ;format(string(Note),"~s记录了你的位置，警戒增加一格。",[Source])), Alerts=[Note]
    ; N=W, Alerts=[]),
    compat_security:security_overwatch(N.sec,A.id,R,S),
    (compat_security:security_warning(S,A.id,R),\+compat_security:security_warning(N.sec,A.id,R) ->
        Danger=["巡卫已经瞄准。先离开当前舱室、进入掩体或解除威胁，才能继续操作设施。"]
    ; Danger=[]),
    V=N.put(sec,S),append(Alerts,Danger,Lines).
exposure(W,_,_,W,[]).
sight_source(W,R,camera,"固定镜头") :- cam_room(W,R),cam_active(W),!.
sight_source(W,R,U,N) :- member(U,[guard,reserve,drone]),compat_security:security_unit(W.sec,U,R,0),unit_title(U,N),!.

end_phase(W,V,Lines) :-
    (member(A,W.agents),A.status==active,A.pin==true,compat_security:security_unit(W.sec,guard,At,_),At==A.room ->
       compat_security:security_disable(W.sec,guard,2,Prepared)
    ; Prepared=W.sec),
    Alarm is min(30,W.alarm+1),Lv is Alarm//5, contacts(W,Contacts),
    compat_security:security_phase(W.spec,Prepared,Contacts,Lv,S,Victims,_EngineText),
    findall(R,(active_at(W,R,_);member(R,W.glimpses)),VisibleRooms),
    compat_security:security_public_logs(Prepared,S,VisibleRooms,SecurityText),
    Next is W.turn+1,Down is max(0,W.cameraDown-1),
    Base=W.put(_{turn:Next,alarm:Alarm,cameraDown:Down,sec:S,phase:player,observed:[],spotted:[],glimpses:[]}),
    foldl(detain,Victims,Base,AfterCapture),
    findall(Note,(member(Id,Victims),agent(W,Id,A),A.bag\==[],agent_title(Id,N),room_name(W,A.room,Place),
        format(string(Note),"~s的背包留在~s，幸存队员仍可回收。",[N,Place])),CaptureNotes),
    settle_upload(AfterCapture,AfterUpload,UploadLines),
    maplist(refresh(W.apMax),AfterUpload.agents,Agents),
    New=AfterUpload.put(agents,Agents),finalize(New,V,EndLines),
    level(W,Old),(Lv>Old->alarm_message(Lv,Alert),Bump=[Alert];Bump=[]),
    format(string(Head),"第 ~d 轮安保结算。警戒 ~d / 30。",[W.turn,Alarm]),
    append([[Head],SecurityText,CaptureNotes,Bump,UploadLines,EndLines],Lines).
% A camera, a captured operator or an evacuated teammate cannot confirm the
% uplink. Resolve this only once the planner's arrests are actually applied.
settle_upload(W,V,Lines) :-
    ( W.installed==true,W.uploaded==false ->
       (active_at(W,W.terminal,A) -> V=W.put(uploaded,true),agent_title(A.id,Who),
         format(string(Note),"~s在主机舱确认了上传。核心已送达，现在可以撤离。",[Who])
       ; V=W, Note="主机舱无人值守，上传暂停。让队员回到主机舱，留到下一次安保行动结束。"),
       Lines=[Note]
    ; V=W,Lines=[] ).
refresh(AP,A,B) :- (A.status==active->B=A.put(ap,AP);B=A).
detain(Id,W,V) :-
    (agent(W,Id,A),A.status==active ->
        foldl(stash_bag(A.room),A.bag,W.floor,F),
        update_agent(W,A.put(_{bag:[],status:captured,ap:0,pin:false}),N),V=N.put(floor,F)
    ; V=W).
stash_bag(R,I-Q,F,N) :- floor_delta(F,R,I,Q,N).
finalize(W,V,Flags) :-
    (member(A,W.agents),A.status==active ->
        (active_agent(W,_)->V=W;V=W.put(active,A.id)),Flags=[]
    ; findall(X,(member(B,W.agents),B.status==escaped,X=B.id),Survivors),
      (Survivors==[]->End=lost,T="全队被安保拘留，没有潜水员返回。"
      ; (W.delivered==true;W.uploaded==true)-> End=won,T="任务完成。救生钟已向海面发送任务成果。"
      ; W.installed==true ->End=retreated,T="有队员成功撤离，但主机未确认核心上传。"
      ; End=retreated,T="有队员成功撤离，但任务目标仍留在水下。"),
      V=W.put(_{outcome:End,phase:over,reason:T}),Flags=[T]).
alarm_message(1,"安保一级。中央枢纽的备用镜头已联网。").
alarm_message(2,"安保二级。终端防火墙升级，破解需额外 1 电力。").
alarm_message(3,"安保三级。增援巡卫入站，从下一阶段开始出动。侦察无人机同时启用本舱热源扫描。").
alarm_message(L,"安保网络持续维持高级戒备。") :- L>=4.

room_name(W,R,Name) :-
    (R==W.terminal -> (W.mission==finale->Name="核心主机舱";W.mission==detention->Name="拘留隔舱";Name="档案终端舱")
    ; R==W.exit->Name="救生钟船坞";name(R,Name)).

frontier(W,R) :- edges(W,E),member(K,W.known),connected(E,K,R),!.
display_room(W,R) :- tile(R,_,_,_,_), (memberchk(R,W.known)->true;frontier(W,R)).
room_data(W,R,View) :- tile(R,X,Y,_,Base),
    (memberchk(R,W.known) ->
       Known=true,room_name(W,R,N),room_info(W,R,Base,D,Kind)
    ; Known=false,N="未知舱室",D="在门口窥察或进入后才能辨认。",Kind=unknown),
    (Known==true,cam_room(W,R),cam_active(W)->Camera=true;Camera=false),
    View=room{id:R,name:N,x:X,y:Y,known:Known,description:D,kind:Kind,camera:Camera}.
room_info(W,R,_,D,terminal) :- R==W.terminal,!,
    (W.shutter==sealed ->
        resolve_terminal(W,normal,C), resolve_terminal(W,remote,RC),
        (findall(Id,(member(A,W.agents),A.status==active,Id=A.id),[_,_]) ->
          format(string(Help),"控制室的队友远程接入需 ~d 电力。",[RC])
        ; Help="单人行动须亲自破解。"),
        (W.power<C -> Charge="电力不足时可用便携电芯，或前往继电间抽电。";Charge=""),
        format(string(D),"现场破解需 2 行动点、~d 电力（现有 ~d）。~s~s",[C,W.power,Help,Charge])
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
cam_room(W,R) :- R==hub,W.alarm>=5.
item_data(I-Q,D) :- item(I,N,Weight),D=item{id:I,name:N,qty:Q,weight:Weight}.
agent_data(W,A,D) :-
    agent_title(A.id,N),maplist(item_data,A.bag,Items),bag_weight(A.bag,Load),
    (A.status==active,compat_security:security_warning(W.sec,A.id,Place),Place==A.room,A.stance==open ->
       Warn="巡卫已瞄准！现在只能离开、隐蔽或用脉冲器干扰。若结束回合时仍暴露，将被拘留。"
    ; Warn=""),
    D=agent{id:A.id,name:N,room:A.room,ap:A.ap,stance:A.stance,status:A.status,
            inventory:Items,load:Load,capacity:4,pinning:A.pin,warning:Warn}.
enemy_data(W,U,D) :- visible_unit(W,U,R,C),unit_title(U,N),
    (C>0->format(string(Intent),"停机，剩余 ~d 次安保阶段。",[C])
    ; memberchk(U,W.observed)->compat_security:security_forecast(W.spec,W.sec,U,Intent)
    ; Intent="未观察。花 1 行动点辨认下一步。"),
    D=enemy{id:U,name:N,room:R,intent:Intent,disabled:C}.

action_data(W,D) :-
    legal(W,T,G,C,N,H),wire(T,S),
    Base=action{command:S,label:N,group:G,detail:H,ap:C,cost:C},
    (T=move(R)->active_agent(W,A),going(A.room,R,Dir),D=Base.put(_{target:R,direction:Dir})
    ; T=sneak(R)->D=Base.put(target,R);T=peek(R)->D=Base.put(target,R)
    ; T=switch(Id)->D=Base.put(target,Id);D=Base).
objective(W,Text) :-
    (W.outcome\==playing->Text=W.reason
    ; W.uploaded==true->Text="核心上传已确认。让仍在站内的队员乘救生钟撤离。"
    ; W.delivered==true->Text="目标已保全。让仍在站内的队员抵达救生钟并撤离。"
    ; W.installed==true->core_status(W,State),core_detail(State,Text)
    ; W.mission==detention,W.rescued==true -> agent_title(W.captive,CN),
        (agent(W,W.captive,C),C.status==active ->
           format(string(Text),"~s已脱离拘留。让获救者亲自登上救生钟。",[CN])
        ;format(string(Text),"~s再次被拘留。其余队员仍可以撤退。",[CN]))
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
    ; Text="侦察站内两座密舱，找到任务终端和救生钟。").
alarm_hint(W,T) :-
    level(W,L),
    (L>=6->T="警戒已达最高。抵达出口仍可撤离。"
    ; K is 5-W.alarm mod 5,Next is L+1,alarm_message(Next,What),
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
    findall(RD,(display_room(W,R),room_data(W,R,RD)),Rooms),
    edges(W,E),findall(link{from:X,to:Y},(member(X-Y,E),(memberchk(X,W.known)->true;memberchk(Y,W.known))),Links),
    maplist(agent_data(W),W.agents,Agents),findall(ED,enemy_data(W,_,ED),Enemies),
    (W.outcome==playing->findall(AD,action_data(W,AD),Actions);Actions=[]),
    findall(FData,(member(at(Place,I,Q),W.floor),seen_now(W,Place),item_data(I-Q,ID),FData=ID.put(room,Place)),Floor),
    objective(W,Goal),alarm_hint(W,Hint),level(W,Level),target_title(W,TName),core_status(W,Core),
    D=_{version:2,seed:W.seed,turn:W.turn,alarm:W.alarm,level:Level,apMax:W.apMax,power:W.power,
        outcome:W.outcome,reason:W.reason,objective:Goal,phase:W.phase,active:W.active,
        agents:Agents,rooms:Rooms,links:Links,enemies:Enemies,actions:Actions,nextAlarm:Hint,
        floor:Floor,bonusCredits:W.bonus,mission:W.mission,targetName:TName,coreStatus:Core},!.
