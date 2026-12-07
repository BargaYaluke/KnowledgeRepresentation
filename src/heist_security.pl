:- encoding(utf8).
:- module(heist_security,
  [security_initial/3,security_phase/7,security_phase/8,security_forecast/4,security_forecast/5,
   security_disable/4,security_unit/4,security_warning/3,security_watcher/4,
   security_last_steps/2,security_mode/2,security_report/4,security_public_logs/4,
   security_preview/6,security_valid_action/5,security_overwatch/4,security_evade/3,
   security_contact/3,security_contact/5,security_contacts/3,security_lockdown/4]).
:- use_module(planner/heist_planner).
:- use_module(library(lists)).
:- use_module(library(apply)).
:- meta_predicate security_phase(+,+,+,+,5,-,-,-).

security_initial(Seed,spec(_,GuardRoute,DroneRoute),S) :-
    init_unit(Seed,GuardRoute,G),init_unit(Seed,DroneRoute,D),
    S=sec{protocol:hunt,contactRule:sight,guard:G,drone:D,reported:none,
          agenda:none,steps:[],hits:[],mode:patrol,armed:[]}.
init_unit(Seed,[Room|Rest],unit{at:Room,disabled:0,route:Cycle}) :-
    (Seed mod 2=:=0 -> Forward=Rest ; reverse(Rest,Forward)),append(Forward,[Room],Cycle).
officer(guard). officer(reserve).
security_unit(S,Unit,R,N) :-
    (var(Unit)->member(Unit,[guard,drone,reserve]);memberchk(Unit,[guard,drone,reserve])),
    get_dict(Unit,S,U),R=U.at,N=U.disabled.
security_last_steps(S,L) :- L=S.steps.
security_mode(S,M) :- M=S.mode.
% An officer's live contact is final. No pending arrest can carry over
% into the player phase. The v2 compatibility engine has its own watch rules.
security_warning(_,_,_) :- fail.
security_watcher(_,_,_,_) :- fail.
security_overwatch(S,_,_,S).
security_evade(S,_,S).
security_report(S,_,R,N) :-
    (S.reported==R->N=S;N=S.put(_{reported:R,agenda:none})).
security_disable(S,U,K,N) :-
    integer(K),K>=0,security_unit(S,U,_,Off),V=S.get(U),T is max(Off,K),
    put_dict(U,S,V.put(disabled,T),N0),N=N0.put(agenda,none).

% Observation and the interception operator share the identical physical
% preconditions at player-entry time and between enemy actions.
detectable(_,open) :- !.
detectable(S,St) :- memberchk(St,[covered,quiet]),get_dict(contactRule,S,any).
on_contact(S,contact(A,R,St),hit(A,R,U)) :-
    detectable(S,St),officer(U),security_unit(S,U,R,0),
    legal([online(U),officer(U),at(U,R),'local-view'(U,R)],intercept(U,R)),!.
security_contacts(S,Cs,Hits) :- findall(H,(member(C,Cs),on_contact(S,C,H)),Hits).
security_contact(S,Cs,Victims) :- security_contacts(S,Cs,Hits),hit_ids(Hits,Victims).
security_contact(S,A,R,St,Hit) :- (on_contact(S,contact(A,R,St),_)->Hit=true;Hit=false).
% The mission replays closures in this order after the atomic phase restores
% control. Sorting IDs here would scramble two deaths on different steps.
hit_ids(Hits,Ids) :- findall(Id,member(hit(Id,_,_),Hits),L),list_to_set(L,Ids).
dead_contact(Ids,contact(A,_,_)) :- memberchk(A,Ids).

% AP are supplied by the real phase scheduler, not numeric PDDL fluents.
allowance(drone,1). allowance(guard,2). allowance(reserve,2).
budget(S,B) :- findall(U-N,(security_unit(S,U,_,0),allowance(U,N)),B).
available(B,U) :- memberchk(U-N,B),N>0.
spend(B,U,New) :- selectchk(U-N,B,Rest),N>0,K is N-1,New=[U-K|Rest].
% Reserve and patrol routes are cyclic waypoints; the only legal way to
% reach a waypoint is traversing an open immediate passage.
patrol_goal(U,S,[at(U,Target)]) :-
    security_unit(S,U,Here,0),get_dict(U,S,V),member(Target,V.route),Target\==Here,!.
patrol_goal(_,_,[]).
tick_waypoint(U,S,N) :-
    get_dict(U,S,V),V.route=[T|Tail],V.at==T,!,append(Tail,[T],Rs),put_dict(U,S,V.put(route,Rs),N).
tick_waypoint(_,S,S).
tick_disable(U,S,N) :- get_dict(U,S,V),K is max(0,V.disabled-1),put_dict(U,S,V.put(disabled,K),N).

detector_view(S,Cs,Level,Image,Heat) :-
    ( security_unit(S,drone,R,0),memberchk(contact(_,R,open),Cs) -> Image=[optical(R)], Heat=[]
    ; Level>=3,security_unit(S,drone,R,0),memberchk(contact(_,R,covered),Cs) -> Image=[],Heat=[thermal(R)]
    ; Image=[],Heat=[] ).
intel(S,B,Image,Heat,Room) :-
    ( available(B,drone), (Image=[optical(R)];Heat=[thermal(R)]) -> Room=R
    ; Room=S.reported,Room\==none ).
unit_goal(guard,B,S,Target,G,Mode) :- !,
    ( \+available(B,guard) -> G=[],Mode=patrol
    ; Target\==none -> G=[checked(Target)],Mode=investigate
    ; patrol_goal(guard,S,G),Mode=patrol ).
unit_goal(reserve,B,S,_,G,patrol) :- (available(B,reserve)->patrol_goal(reserve,S,G);G=[]).
drone_goal(B,S,I,H,GuardGoal,G) :-
    ( \+available(B,drone) -> G=[]
    ; (I=[optical(R)];H=[thermal(R)]),S.reported\==R ->
       (GuardGoal==[checked(R)] -> G=[];G=[report(R)])
    ; patrol_goal(drone,S,G) ).

base_facts(spec(Edges,_,_),S,Cs,I,H,Guide,Facts) :-
    findall(passage(A,B),(member(X-Y,Edges),(A=X,B=Y;A=Y,B=X)),Pairs),
    findall(at(U,R),security_unit(S,U,R,_),Positions),
    findall(online(U),security_unit(S,U,_,0),Online),
    security_contacts(S,Cs,Hits),
    findall('local-view'(U,R),member(hit(_,R,U),Hits),View),
    (S.reported==none->Reports=[];Reports=[report(S.reported)]),
    append([[officer(guard),officer(reserve),scanner(drone)],Pairs,Positions,Online,Guide,I,H,View,Reports],Ls),sort(Ls,Facts).
rooms(spec(Edges,G,D),Rs) :-
    findall(X,(member(A-B,Edges),(X=A;X=B)),P),append([P,G,D],All),sort(All,Rs).
project(Spec,S,Cs,Level,B,Goals,Mode,Facts) :-
    detector_view(S,Cs,Level,I,H),
    (intel(S,B,I,H,R)->Target=R;Target=none),
    unit_goal(guard,B,S,Target,G,GM),unit_goal(reserve,B,S,Target,X,_),drone_goal(B,S,I,H,G,D),
    ( G=[checked(P)] -> Guide=[assigned(guard,P),patrolling(drone),patrolling(reserve)]
    ; Guide=[patrolling(guard),patrolling(drone),patrolling(reserve)] ),
    append([G,D,X],All),sort(All,Goals),
    (GM==investigate->Mode=investigate;D=[report(_)]->Mode=report;Mode=patrol),
    base_facts(Spec,S,Cs,I,H,Guide,Facts).

% If players move, patrol routes change or doors close, revalidate the head
% against this exact microstep. Unsolvable answers are never reused.
plan(_,_,G,F,steps([])) :- subset(G,F),!.
plan(_,S,G,F,steps(Q)) :- S.agenda=cache(G,steps(Q)),Q=[A|_],legal(F,A),!.
plan(Spec,_,G,F,Plan) :-
    problem_rooms(Spec,F,G,R),security_plan(R,F,G,Full),
    ( Full==no_solution,
      include(reachable_objective(Spec,F),G,Reachable),Reachable\==[],Reachable\==G ->
        % A sealed door may divide the station. Keep viable joint objectives
        % on the other side, with Pyperplan still selecting every action.
        security_plan(R,F,Reachable,Plan)
    ; Plan=Full ).

reachable_objective(spec(E,_,_),F,at(U,R)) :- memberchk(at(U,Here),F),accessible(E,Here,R).
reachable_objective(spec(E,_,_),F,checked(R)) :-
    member(assigned(U,R),F),memberchk(at(U,Here),F),accessible(E,Here,R),!.
reachable_objective(_,F,report(R)) :-
    (memberchk(report(R),F);memberchk(optical(R),F);memberchk(thermal(R),F)),!.
accessible(E,A,R) :- visit([A],E,[],R).
visit([R|_],_,_,R) :- !.
visit([A|Q],E,Seen,R) :-
    findall(B,(member(X-Y,E),(X==A->B=Y;Y==A,B=X),
               \+memberchk(B,[A|Seen]),\+memberchk(B,Q)),Next),
    append(Q,Next,Rest),visit(Rest,E,[A|Seen],R).

% A full lockdown can isolate a room outside every patrol cycle. Sensor
% reports and physical positions still need PDDL object declarations.
problem_rooms(Spec,F,G,R) :-
    rooms(Spec,Base),append(F,G,Atoms),
    findall(X,(member(T,Atoms),location_argument(T,X)),Used),
    append(Base,Used,All),sort(All,R).
location_argument(T,R) :-
    T=..[P|Args],memberchk(P,[at,assigned,report,optical,thermal,'local-view',checked,secured]),
    last(Args,R).

security_preview(Spec,S,Cs,L,Mode,Plan) :-
    security_contacts(S,Cs,Hits),
    (Hits\=[] -> Mode=intercept,reaction_plan(Spec,S,Cs,Hits,_,Actions),Plan=steps(Actions)
    ;budget(S,B),project(Spec,S,Cs,L,B,G,Mode,F),plan(Spec,S,G,F,Plan)).
security_valid_action(Spec,S,Cs,L,A) :-
    budget(S,B),project(Spec,S,Cs,L,B,_,_,F),legal(F,A).

% The immutable input to a phase is untouched if Python is missing or a
% planner times out. Caller can retry the whole transaction once repaired.
security_phase(Spec,S,Cs,L,N,Victims,Lines) :-
    security_phase(Spec,S,Cs,L,remove_losses,N,Victims,Lines).
remove_losses(Ids,Spec,Cs,Spec,Next) :- exclude(dead_contact(Ids),Cs,Next).
security_phase(Spec,S,Cs,L,OnHits,N,Victims,Lines) :-
    budget(S,B),Start=S.put(_{steps:[],hits:[],shots:[],mode:patrol}),
    react(Spec,Start,Cs,OnHits,Sp1,S1,C1),
    paid_loop(Sp1,S1,C1,L,B,OnHits,Sp2,Paid,C2),
    findall(U,security_unit(Paid,U,_,_),Us),foldl(tick_disable,Us,Paid,Awake),
    % A waking officer immediately regains physical sight. Announced
    % reinforcements enter a vacant room and cannot move until next phase.
    react(Sp2,Awake,C2,OnHits,Sp3,S3,C3),shot_level(L,S3,FinalLevel),
    deploy(Sp3,FinalLevel,C3,S3,Done,Dispatch),N=Done.put(watches,[]),
    hit_ids(N.hits,Victims),maplist(step_text,N.steps,Steps),
    (N.agenda=cache(_,no_solution)->Prelude=["安保没有可行路线，未执行无效动作。"];Prelude=[]),
    append([Prelude,Steps,Dispatch],Lines),!.

paid_loop(Spec,S,Cs,L,B0,Callback,FinalSpec,FinalS,FinalCs) :-
    include(still_online(S),B0,B),shot_level(L,S,CurrentLevel),
    (member(_-K,B),K>0 -> project(Spec,S,Cs,CurrentLevel,B,G,Mode,F),plan(Spec,S,G,F,Plan)
    ;G=[],F=[],Mode=S.mode,Plan=steps([])),
    ( Plan=steps([A|Tail]),arg(1,A,U),available(B,U),legal(F,A) ->
       spend(B,U,Rest),apply_step(A,S,Worked),tick_waypoint(U,Worked,Waypoint),
       record([A],Waypoint,S0),
       (Mode==patrol->LastMode=S.mode;LastMode=Mode),
       S1=S0.put(_{agenda:cache(G,steps(Tail)),mode:LastMode}),
       fire_on_entry(A,Cs,S1,Fired),react(Spec,Fired,Cs,Callback,Sp1,Ready,C1),
       paid_loop(Sp1,Ready,C1,L,Rest,Callback,FinalSpec,FinalS,FinalCs)
    ; FinalSpec=Spec,FinalCs=Cs,
      (Plan==no_solution->FinalS=S.put(agenda,cache(G,no_solution))
      ;Plan=steps([H|_])->throw(error(planner_error(illegal_head(H)),_))
      ;FinalS=S) ).

still_online(S,U-_) :- security_unit(S,U,_,0).
shot_level(Base,S,L) :- length(S.shots,N),L is min(3,Base+N).
enters(move(U,_,R),U,R).
enters(respond(U,_,R,_),U,R).
% A pre-authorised diver action interrupts an officer between paid moves.
% It cannot read fogged destinations or trigger on a distant report. The
% current partial phase is followed by two full offline phases.
fire_on_entry(Action,Contacts,S,N) :-
    enters(Action,U,R),officer(U),get_dict(watches,S,List),
    select(Id-R,List,Rest),member(contact(Id,R,St),Contacts),memberchk(St,[covered,quiet]),!,
    security_disable(S,U,3,Off),append(S.shots,[shot(Id,U,R)],Shots),
    N=Off.put(_{watches:Rest,shots:Shots}).
fire_on_entry(_,_,S,S).
record(Actions,S,N) :- append(S.steps,Actions,Steps),N=S.put(steps,Steps).
reaction_plan(Spec,S,Cs,Hits,Facts,Actions) :-
    base_facts(Spec,S,Cs,[],[],[],Facts),findall(secured(U,R),member(hit(_,R,U),Hits),Gs),sort(Gs,Goals),
    problem_rooms(Spec,Facts,Goals,Rooms),
    security_plan(Rooms,Facts,Goals,Result),
    ( Result=steps(Actions),forall(member(A,Actions),(A=intercept(_,_),legal(Facts,A))),
      forall(member(secured(U,R),Goals),memberchk(intercept(U,R),Actions)) -> true
    ; throw(error(planner_error(invalid_contact_plan(Result)),_)) ).
react(Spec,S,Cs,Callback,NextSpec,N,NextCs) :-
    security_contacts(S,Cs,Hits),
    ( Hits=[] -> NextSpec=Spec,N=S,NextCs=Cs
    ; reaction_plan(Spec,S,Cs,Hits,_,Reactions),record(Reactions,S,S1),
      append(S1.hits,Hits,H),N=S1.put(_{hits:H,agenda:none,mode:intercept}),hit_ids(Hits,Ids),
      call(Callback,Ids,Spec,Cs,NextSpec,Modified),exclude(dead_contact(Ids),Modified,NextCs) ).

% An upload confirmed at phase end raises a station-wide alarm. Use the
% ordinary reserve dispatcher so a new officer never materialises on a diver
% or gets an extra action in the already-completed robot phase.
security_lockdown(Spec,Contacts,S,N) :- deploy(Spec,3,Contacts,S,N,_).
deploy(spec(_,Route,_),L,Cs,S,N,[Text]) :-
    L>=3,\+get_dict(reserve,S,_),member(Entry,Route),
    \+memberchk(contact(_,Entry,_),Cs),\+security_unit(S,_,Entry,_),!,
    append(Front,[Entry|Back],Route),append([Entry|Back],Front,Patrol),
    init_unit(42,Patrol,R),N=S.put(_{reserve:R,agenda:none}),rname(Entry,Name),
    format(string(Text),'全站广播：增援巡卫从~s入站，下个安保阶段开始移动。',[Name]).
deploy(_,_,_,S,S,[]).

operator(move(U,A,B),[online(U),patrolling(U),at(U,A),passage(A,B)],[at(U,B)],[at(U,A)]).
operator(respond(U,A,B,R),[online(U),officer(U),at(U,A),passage(A,B),assigned(U,R),report(R)],[at(U,B)],[at(U,A)]).
operator(transmit(U,R),[online(U),scanner(U),at(U,R),optical(R)],[report(R)],[]).
operator(sweep(U,R),[online(U),scanner(U),at(U,R),thermal(R)],[report(R)],[]).
operator(inspect(U,R),[online(U),officer(U),at(U,R),assigned(U,R),report(R)],[checked(R)],[report(R)]).
operator(intercept(U,R),[online(U),officer(U),at(U,R),'local-view'(U,R)],[secured(U,R)],[]).
legal(F,A) :- ground(A),operator(A,Pre,_,_),subset(Pre,F).
apply_step(move(U,_,B),S,N) :- V=S.get(U),put_dict(U,S,V.put(at,B),N).
apply_step(respond(U,A,B,_),S,N) :- apply_step(move(U,A,B),S,N).
apply_step(transmit(drone,R),S,N) :- N=S.put(reported,R).
apply_step(sweep(drone,R),S,N) :- N=S.put(reported,R).
apply_step(inspect(_,R),S,N) :- (S.reported==R->N=S.put(reported,none);N=S).

security_public_logs(Before,After,Visible,Lines) :-
    findall(L,(member(A,After.steps),public_step(A,Visible,L)),Actions),
    ( \+get_dict(reserve,Before,_),security_unit(After,reserve,R,_) ->
      (memberchk(R,Visible)->rname(R,Room),format(string(Note),'增援巡卫从~s入站。',[Room])
      ;Note="增援巡卫已入站。"),Dispatch=[Note]
    ;Dispatch=[] ),
    append(Actions,Dispatch,Raw),
    (After.agenda=cache(_,no_solution)->Lines=["有安保路线受阻。"|Raw]
    ;Raw=[]->Lines=["本轮视野内没有新的安保动静。"];Lines=Raw).
public_step(respond(U,A,B,_),V,T) :- !,public_step(move(U,A,B),V,T).
public_step(move(U,A,B),V,T) :- !,
    uname(U,Name),
    ( memberchk(A,V),memberchk(B,V)->step_text(move(U,A,B),T)
    ; memberchk(A,V)->rname(A,F),format(string(T),'~s离开~s，去向不明。',[Name,F])
    ; memberchk(B,V)->rname(B,D),format(string(T),'~s进入~s。',[Name,D]) ).
public_step(Action,V,T) :- Action=..[_,_,R],memberchk(R,V),step_text(Action,T).

step_text(move(U,A,B),T) :- uname(U,N),rname(A,F),rname(B,D),format(string(T),'~s从~s移至~s。',[N,F,D]).
step_text(respond(U,A,B,_),T) :- step_text(move(U,A,B),T).
step_text(transmit(_,R),T) :- rname(R,N),format(string(T),'侦察机通报了~s的目击位置。',[N]).
step_text(sweep(_,R),T) :- rname(R,N),format(string(T),'侦察机扫描到~s的热源，已通报舱位。',[N]).
step_text(inspect(U,R),T) :- rname(R,N),uname(U,P),format(string(T),'~s复核了~s的报告位置。',[P,N]).
step_text(intercept(U,R),T) :- rname(R,N),uname(U,P),format(string(T),'~s在~s发现并截获目标。',[P,N]).

security_forecast(Spec,S,U,T) :- security_forecast(Spec,S,U,all,T).
forecast_name(all,Room,Name) :- !,rname(Room,Name).
forecast_name(Known,Room,Name) :- (memberchk(Room,Known)->rname(Room,Name);Name="未勘察区域").
security_forecast(_,S,U,Known,T) :-
    security_unit(S,U,_,Off),uname(U,N),
    ( Off>0->format(string(T),'~s还会停机 ~d 个安保阶段。',[N,Off])
    ; U==guard,S.reported\==none->forecast_name(Known,S.reported,R),format(string(T),'巡卫正在调查~s。',[R])
    ; patrol_goal(U,S,[at(U,Target)])->forecast_name(Known,Target,R),allowance(U,K),
      format(string(T),'巡逻目标：~s。每轮 ~d 点行动力。',[R,K])
    ;format(string(T),'~s原地监视。',[N]) ).
uname(guard,"巡卫"). uname(reserve,"增援巡卫"). uname(drone,"侦察机").
rname(R,N) :- current_predicate(heist_layout:room_meta/3),heist_layout:room_meta(R,N,_),!.
rname(dock,"对接舱") :- !. rname(hub,"中央枢纽") :- !. rname(pump,"泵房") :- !.
rname(gallery,"观察廊") :- !. rname(control,"控制室") :- !. rname(supply,"工具间") :- !.
rname(R,T) :- atom_string(R,T).

