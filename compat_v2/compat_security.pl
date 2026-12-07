:- encoding(utf8).
:- module(compat_security,
          [security_initial/3, security_phase/7, security_forecast/4,
           security_disable/4, security_unit/4, security_warning/3,
           security_last_steps/2, security_mode/2, security_report/4,
           security_public_logs/4, security_preview/6, security_valid_action/5,
           security_overwatch/4, security_evade/3, security_watcher/4]).
:- use_module(compat_planner).
:- use_module(library(lists)).
:- use_module(library(apply)).

% spec(UndirectedEdges,GuardCycle,DroneCycle). The two contacts provided by
% the engine have the form contact(Agent,Sector,covered|open). The planner
% never receives contacts in sectors its sensors cannot actually see.
security_initial(Seed,spec(_,GuardRoute,DroneRoute),Sec) :-
    init_unit(Seed,GuardRoute,G),init_unit(Seed,DroneRoute,D),
    Sec=sec{guard:G,drone:D,reported:none,armed:[],agenda:none,steps:[],mode:patrol}.
init_unit(Seed,[Room|Rest],unit{at:Room,disabled:0,route:Cycle}) :-
    ( Seed mod 2 =:= 0 -> Forward=Rest ; reverse(Rest,Forward) ),
    append(Forward,[Room],Cycle).
security_unit(S,Unit,Room,Count) :-
    (var(Unit)->member(Unit,[guard,drone,reserve]);memberchk(Unit,[guard,drone,reserve])),
    get_dict(Unit,S,U),Room=U.at,Count=U.disabled.
security_warning(S,Agent,Room) :- member(watch(_,Agent,Room),S.armed).
security_watcher(S,Agent,Room,Officer) :- member(watch(Officer,Agent,Room),S.armed).
% Detection may also happen during an exposed player action. An officer can
% hold a single target; an immediately departing/hidden target breaks that lock.
% A warning never captures or consumes a security unit's paid movement step.
security_overwatch(S,Agent,R,Next) :-
    ( security_warning(S,Agent,R) -> Next=S
    ; member(U,[guard,reserve]),security_unit(S,U,R,0),\+memberchk(watch(U,_,_),S.armed) ->
      exclude(by_agent(Agent),S.armed,Old),Next=S.put(_{armed:[watch(U,Agent,R)|Old],agenda:none})
    ; Next=S ).
security_evade(S,Agent,Next) :-
    (memberchk(watch(_,Agent,_),S.armed) ->
      exclude(by_agent(Agent),S.armed,Armed),Next=S.put(_{armed:Armed,agenda:none})
    ; Next=S ).
by_agent(A,watch(_,A,_)).
security_last_steps(S,Steps) :- Steps=S.steps.
security_mode(S,Mode) :- Mode=S.mode.
% Fixed cameras can report movement during the player phase. Retain only
% the location that was observed; never follow the agent through later moves.
security_report(S,_Agent,R,Next) :-
    ( S.reported==R -> Next=S ; Next=S.put(_{reported:R,agenda:none}) ).

security_disable(S,Unit,Count,Next) :-
    memberchk(Unit,[guard,drone,reserve]),integer(Count),Count>=0,
    get_dict(Unit,S,U),D is max(U.disabled,Count),
    put_dict(Unit,S,U.put(disabled,D),S1),
    exclude(by_officer(Unit),S.armed,W),Next=S1.put(_{agenda:none,armed:W}).
by_officer(U,watch(U,_,_)).

% No writes are performed before, during or after a solve. If an external
% dependency fails, retrying this predicate starts at the same world state.
project(Spec,S0,Contacts,Level,S,Sight,Goals,Mode,Facts) :-
    include(still_seen(S0,Contacts),S0.armed,ActiveWarnings),
    S=S0.put(armed,ActiveWarnings),
    observations(S,Contacts,Level,Sight), goals(S,Sight,Goals,Mode),
    facts(Spec,S,Sight,Goals,Facts).
security_preview(Spec,S0,Contacts,Level,Mode,Result) :-
    project(Spec,S0,Contacts,Level,S,_,Goals,Mode,F),choose_plan(Spec,S,Goals,F,Result).
security_valid_action(Spec,S0,Contacts,Level,Action) :-
    project(Spec,S0,Contacts,Level,_,_,_,_,F),legal(F,Action).
security_phase(Spec,S0,Contacts,Level,Next,Captured,Lines) :-
    project(Spec,S0,Contacts,Level,S,Sight,Goals,Mode,Facts),
    choose_plan(Spec,S,Goals,Facts,Result),
    run_plan(Result,Spec,S,Sight,Goals,Facts,Applied,Rest,Worked,Captured,Events),
    findall(U,security_unit(Worked,U,_,_),Units),foldl(advance_unit,Units,Worked,AfterTick),
    Updated=AfterTick.put(_{agenda:cache(Goals,Rest),steps:Applied,mode:Mode}),
    deploy_reserve(Spec,Level,Updated,Next,Dispatch),
    phase_logs(S,Mode,Events,Messages),append(Messages,Dispatch,Lines),!.

% Deployment uses the phase in which level 3 is reached. The marked entry
% is public. The new officer can first inspect or move in the following phase.
deploy_reserve(Spec,Level,S,N,[T]) :-
    Level>=3,\+get_dict(reserve,S,_),!,rooms(Spec,Rooms),
    ( memberchk(north,Rooms) ->
      include(in_rooms(Rooms),[north,gallery,south,pump,hub,control],Route)
    ; Spec=spec(_,Route,_) ),
    init_unit(42,Route,R),N=S.put(_{reserve:R,agenda:none}),rname(R.at,Place),
    format(string(T),'全站广播：增援巡卫已从~s入站，下一安保阶段开始巡查。',[Place]).
deploy_reserve(_,_,S,S,[]).
in_rooms(Rooms,Room) :- memberchk(Room,Rooms).

still_seen(S,Contacts,watch(U,A,R)) :-
    security_unit(S,U,R,0),memberchk(contact(A,R,open),Contacts).
observations(S,Contacts,Level,sight(G,D,T,W)) :-
    W=S.armed, allocate_sightings([guard,reserve],S,Contacts,W,[],G),
    visible_contacts(S,drone,Contacts,D),
    ( Level>=3,D=[],security_unit(S,drone,R,0),memberchk(contact(_,R,covered),Contacts)
    -> T=[R] ; T=[] ).
% Two officers can both act, but cannot arrest the same person twice. Already
% issued warnings reserve a particular target before other targets are chosen.
allocate_sightings([],_,_,_,_,[]).
allocate_sightings([U|Us],S,Contacts,W,Busy,Seen) :-
    ( memberchk(watch(U,A,R),W) -> Selected=watch(U,A,R)
    ; security_unit(S,U,R,0), member(contact(A,R,open),Contacts),
      \+memberchk(A,Busy),\+memberchk(watch(_,A,_),W) -> Selected=watch(U,A,R)
    ; Selected=none ),
    ( Selected=watch(_,Who,_) -> Seen=[Selected|Rest],Next=[Who|Busy]
    ; Seen=Rest,Next=Busy ),allocate_sightings(Us,S,Contacts,W,Next,Rest).
visible_contacts(S,Unit,Contacts,Found) :-
    (security_unit(S,Unit,R,0) ->
     findall(watch(A,R),member(contact(A,R,open),Contacts),Found)
    ;Found=[]).

goals(S,sight(G,D,T,W),Goals,Mode) :-
    officer_goal(guard,S,G,D,T,W,Guard,MG),
    officer_goal(reserve,S,G,D,T,W,Reserve,MR),
    ( member(Mode,[detain,challenge,investigate,report,patrol]),memberchk(Mode,[MG,MR])->true ),
    ( Guard=[checked(Target)],Target\==S.reported, (D\=[];T\=[]) ->
      Observer=[] % the joint investigation itself requires the drone's report
    ; drone_goal(S,D,T,Observer) ),
    append([Guard,Observer,Reserve],All),sort(All,Goals).
officer_goal(U,S,G,D,T,W,Goal,Mode) :-
    ( memberchk(watch(U,_,R),W) -> Goal=[detained(U,R)], Mode=detain
    ; memberchk(watch(U,_,R),G) -> Goal=[warned(U,R)], Mode=challenge
    ; U==guard,intel(D,T,S,Target),security_unit(S,guard,_,0) ->
      Goal=[checked(Target)], Mode=investigate
    ; U==guard,(D\=[];T\=[]) -> patrol_goal(S,U,Goal),Mode=report
    ; patrol_goal(S,U,Goal), Mode=patrol ).
intel([watch(_,R)|_],_,_,R) :- !.
intel([], [R|_],_,R) :- !.
intel([],[],S,R) :- R=S.reported,R\==none.
drone_goal(S,_,_,[]) :- security_unit(S,drone,_,N),N>0,!.
drone_goal(S,D,T,[report(R)]) :-
    (D=[watch(_,R)|_];T=[R|_]),R\==S.reported,!.
drone_goal(S,_,_,G) :- patrol_goal(S,drone,G).
patrol_goal(S,Unit,[at(Unit,R)]) :-
    security_unit(S,Unit,_,0),get_dict(Unit,S,U),U.route=[R|_],!.
patrol_goal(_,_,[]).

facts(spec(Edges,_,_),S,sight(G,D,T,W),Goals,Facts) :-
    findall(passage(A,B), (member(X-Y,Edges),(A=X,B=Y;A=Y,B=X)),Links),
    findall(at(U,R),security_unit(S,U,R,_),At),
    findall(online(U),security_unit(S,U,_,0),Online),
    ( memberchk(checked(Target),Goals) -> Guide=[assigned(guard,Target),patrolling(drone),patrolling(reserve)]
    ; Guide=[patrolling(guard),patrolling(drone),patrolling(reserve)] ),
    findall('local-view'(U,R),member(watch(U,_,R),G),View),
    findall(optical(R),member(watch(_,R),D),Image),
    findall(thermal(R),member(R,T),Sweep),findall(warrant(U,R),member(watch(U,_,R),W),Warrants),
    ( S.reported==none -> Reports=[] ; Reports=[report(S.reported)] ),
    append([[officer(guard),officer(reserve),scanner(drone)],Guide,Links,At,Online,View,Image,Sweep,Warrants,Reports],All),
    sort(All,Facts).
rooms(spec(Edges,G,D),Rooms) :-
    findall(P,(member(A-B,Edges),(P=A;P=B)),PairRooms),
    append([PairRooms,G,D],All),sort(All,Rooms).

% Retain a remaining valid joint plan if the physical goal is unchanged.
% Empty or invalid cached heads cause a re-solve. Negative answers are not
% cached: online units and sensor facts may change on the next round.
choose_plan(_,_,Goals,Facts,steps([])) :- subset(Goals,Facts),!.
choose_plan(_,S,G,F,steps(Queue)) :-
    S.agenda=cache(G,steps(Queue)), Queue=[Head|_],
    legal(F,Head),!. 
choose_plan(Spec,_,G,F,R) :- rooms(Spec,Rooms),security_plan(Rooms,F,G,R).

run_plan(no_solution,_,S,_,_,_,[],no_solution,S,[],
         ["安保没有可行路线，本轮原地监视。"]) :- !.
run_plan(steps([]),_,S,_,_,_,[],steps([]),S,[],[]) :- !.
run_plan(steps(Q),Spec,S,Sight,Goals,Facts,Actions,Rest,Next,Victims,Lines) :-
    Q=[First|_],
    (legal(Facts,First) -> Valid=Q
    ; rooms(Spec,Rooms),security_plan(Rooms,Facts,Goals,Repair),
      (Repair=steps(Valid),Valid=[A|_],legal(Facts,A)->true
      ;throw(error(planner_error(invalid_team_plan),_))) ),
    findall(U,security_unit(S,U,_,0),Active),
    take_round(Valid,Active,S,Sight,Facts,Actions,Remainder,Next,Victims,Lines),
    Rest=steps(Remainder).

% A linear STRIPS plan can contain several moves by the same actor. Inside
% this security phase a second actor may execute its first remaining step
% early only when its live preconditions *already* hold. A guard can travel
% toward a sighting while the drone reports; it cannot inspect before report.
take_round(Queue,Available,S,Sight,Facts,Actions,Rest,Next,Victims,Lines) :-
    ( next_eligible(Queue,Available,Facts,A,Remainder) ->
      arg(1,A,Unit),selectchk(Unit,Available,More),
      apply_step(A,S,Sight,S1,Victim,Text), apply_facts(A,Facts,F1),
      Actions=[A|A1],Lines=[Text|L1],
      take_round(Remainder,More,S1,Sight,F1,A1,Rest,Next,V1,L1),
      append(Victim,V1,Victims)
    ; Actions=[],Lines=[],Victims=[],Rest=Queue,Next=S ).
next_eligible([A|Tail],Available,F,A,Tail) :-
    arg(1,A,U),memberchk(U,Available),legal(F,A),!.
next_eligible([H|T],Available,F,A,[H|R]) :-
    arg(1,H,U),delete(Available,U,Next),Next\=[],next_eligible(T,Next,F,A,R).

% The same predicates used to serialize a problem validate its returned
% actions. In particular, a report/thermal contact can never justify arrest.
operator(move(U,A,B),[online(U),patrolling(U),at(U,A),passage(A,B)],[at(U,B)],[at(U,A)]).
operator(respond(U,A,B,R),[online(U),officer(U),at(U,A),passage(A,B),assigned(U,R),report(R)],
         [at(U,B)],[at(U,A)]).
operator(transmit(U,R),[online(U),scanner(U),at(U,R),optical(R)],[report(R)],[]).
operator(sweep(U,R),[online(U),scanner(U),at(U,R),thermal(R)],[report(R)],[]).
operator(inspect(U,R),[online(U),officer(U),at(U,R),assigned(U,R),report(R)],[checked(R)],[report(R)]).
operator(challenge(U,R),[online(U),officer(U),at(U,R),'local-view'(U,R)],[warned(U,R)],[]).
operator(detain(U,R),[online(U),officer(U),at(U,R),'local-view'(U,R),warrant(U,R)],[detained(U,R)],[]).
legal(F,A) :- ground(A),operator(A,Required,_,_),subset(Required,F).
apply_facts(A,F,Next) :-
    operator(A,_,Add,Remove),subtract(F,Remove,F1),
    ( memberchk(report(_),Add) -> exclude(is_report,F1,Kept) ; Kept=F1 ),
    append(Add,Kept,Next).
is_report(report(_)).

apply_step(move(U,A,B),S,_,Next,[],T) :-
    get_dict(U,S,V),put_dict(U,S,V.put(at,B),Next),
    uname(U,N),rname(A,From),rname(B,To),format(string(T),'~s从~s移至~s。',[N,From,To]).
apply_step(respond(U,A,B,_),S,Sight,N,V,T) :- apply_step(move(U,A,B),S,Sight,N,V,T).
apply_step(transmit(drone,R),S,_,Next,[],T) :-
    Next=S.put(reported,R),rname(R,N),format(string(T),'侦察机拍到未隐蔽的潜水员，向巡卫通报~s的位置。',[N]).
apply_step(sweep(drone,R),S,_,Next,[],T) :-
    Next=S.put(reported,R),rname(R,N),format(string(T),'高警戒热感扫描在~s发现热源，仅上报舱室。',[N]).
apply_step(inspect(U,R),S,_,Next,[],T) :-
    (S.reported==R -> Next=S.put(reported,none) ; Next=S),
    rname(R,N),uname(U,Unit),format(string(T),'~s按通报检查~s，完成现场复核。',[Unit,N]).
apply_step(challenge(U,R),S,sight(G,_,_,_),Next,[],T) :-
    memberchk(watch(U,A,R),G),exclude(by_officer(U),S.armed,Old),
    Next=S.put(armed,[watch(U,A,R)|Old]),rname(R,N),aname(A,Name),uname(U,Unit),
    format(string(T),'~s在~s锁定~s。下次结束回合前离开、隐蔽或使其停机，否则会被拘留。',[Unit,N,Name]).
apply_step(detain(U,R),S,sight(_,_,_,W),Next,[A],T) :-
    memberchk(watch(U,A,R),W),exclude(by_officer(U),S.armed,Other),
    Next=S.put(armed,Other),aname(A,Name),uname(U,Unit),format(string(T),'~s拘留了~s。',[Unit,Name]).

advance_unit(U,S,Next) :-
    get_dict(U,S,V),N is max(0,V.disabled-1),V.route=[Target|Others],
    (V.at==Target -> append(Others,[Target],Route);Route=V.route),
    put_dict(U,S,V.put(_{disabled:N,route:Route}),Next).
phase_logs(S,Mode,E,Lines) :-
    (S.mode\==Mode,mode_text(Mode,M)->Lines=[M|E];Lines=E).
% Full phase logs are useful to the assessor. The player's radio reveals
% only units in visible sectors, and never names an unseen destination.
security_public_logs(Before,After,Visible,Lines) :-
    findall(L,(member(A,After.steps),local_entry(A,Before,After,Visible,L)),Local),
    ( \+get_dict(reserve,Before,_),security_unit(After,reserve,Entry,_) ->
       rname(Entry,Name),format(string(Dispatch),'全站广播：增援巡卫已从~s入站。',[Name]),Append=[Dispatch]
    ; Append=[] ),
    ( After.agenda=cache(_,no_solution) -> Base=["安保线路暂时受阻，未推进计划。"|Local]
    ; Local=[],Append=[] -> Base=["本轮视野内没有新的安保动静。"]
    ; Base=Local ),append(Base,Append,Lines).
local_entry(move(U,A,B),_,_,V,L) :- !,
    uname(U,N),
    (memberchk(A,V),memberchk(B,V) ->
       rname(A,From),rname(B,To),format(string(L),'~s从~s移至~s。',[N,From,To])
    ;memberchk(A,V) ->
       rname(A,From),format(string(L),'~s离开~s，去向不明。',[N,From])
    ;memberchk(B,V) ->
       rname(B,To),format(string(L),'~s进入~s。',[N,To]) ).
local_entry(respond(U,A,B,_),S,N,V,L) :- !,local_entry(move(U,A,B),S,N,V,L).
local_entry(A,Before,After,V,L) :-
    A=..[Verb,U,R],memberchk(R,V),rname(R,Room),uname(U,Unit),
    (Verb==transmit -> format(string(L),'侦察机已向巡卫通报~s的目击位置。',[Room])
    ;Verb==sweep -> format(string(L),'侦察机在~s上报掩体后的热源。',[Room])
    ;Verb==inspect -> format(string(L),'~s检查了~s的报告位置。',[Unit,Room])
    ;Verb==challenge -> memberchk(watch(U,Who,R),After.armed),aname(Who,Name),
       format(string(L),'~s已被~s锁定。下次结束回合前离开、隐蔽或使其停机。',[Name,Unit])
    ;Verb==detain -> member(watch(U,Who,R),Before.armed),aname(Who,Name),!,
       format(string(L),'~s在~s拘留了~s。',[Unit,Room,Name]) ).
mode_text(patrol,"安保恢复例行巡逻。").
mode_text(investigate,"安保更改任务，调查侦察机报告的舱室。").
mode_text(report,"侦察机发现了需要上报的动静。").
mode_text(challenge,"巡卫目视发现潜水员，停止例行巡逻。").
mode_text(detain,"巡卫开始执行拘留。").

% Forecasts describe the current plan, not secret coordinates or a promise
% about a player's future moves. A new sighting can invalidate this preview.
security_forecast(_,S,Unit,Text) :-
    security_unit(S,Unit,Here,Off),uname(Unit,Name),
    ( Off>0 -> format(string(Text),'~s停机，还会跳过 ~d 次安保阶段。',[Name,Off])
    ; memberchk(watch(Unit,_,R),S.armed) ->
      rname(R,P),format(string(Text),'~s正在~s瞄准。目标若仍暴露，下一步将拘留。',[Name,P])
    ; S.agenda=cache(_,steps(Queue)),member(Step,Queue),arg(1,Step,Unit) ->
      describe_step(Step,Text)
    ; Unit==guard,S.reported\==none ->
      rname(S.reported,P),format(string(Text),'巡卫正调查~s的报告。',[P])
    ; get_dict(Unit,S,V),V.route=[Target|_],rname(Target,P),rname(Here,H),
      format(string(Text),'~s在~s，例行路线的下一站是~s。',[Name,H,P]) ).
describe_step(move(U,_,R),T) :- uname(U,N),rname(R,P),format(string(T),'当前计划：~s下一步移至~s。',[N,P]).
describe_step(respond(U,_,R,_),T) :- uname(U,N),rname(R,P),format(string(T),'按当前通报，~s下一步移至~s。',[N,P]).
describe_step(transmit(_,_),"侦察机准备向巡卫发送目视报告。").
describe_step(sweep(_,_),"侦察机准备上报本舱热源。").
describe_step(inspect(_,R),T) :- rname(R,P),format(string(T),'巡卫将复核~s的报告。',[P]).
describe_step(challenge(_,_),"巡卫将警告暴露在视线中的潜水员。").
describe_step(detain(_,_),"巡卫准备拘留仍暴露的目标。").
uname(guard,"巡卫"). uname(drone,"侦察机"). uname(reserve,"增援巡卫").
aname(lin,"林澈") :- !. aname(qiao,"乔安") :- !.
aname(alpha,"甲潜水员") :- !. aname(beta,"乙潜水员") :- !.
aname(A,S) :- atom_string(A,S).
rname(dock,"对接舱") :- !. rname(relay,"继电间") :- !. rname(control,"控制室") :- !.
rname(north,"北侧密舱") :- !. rname(hub,"中央枢纽") :- !. rname(gallery,"观察廊") :- !.
rname(supply,"工具间") :- !. rname(pump,"泵房") :- !. rname(south,"南侧密舱") :- !.
rname(R,S) :- atom_string(R,S).
