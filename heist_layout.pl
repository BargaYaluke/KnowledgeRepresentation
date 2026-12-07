:- encoding(utf8).
:- module(heist_layout,[station/2, room_meta/3, shortest/4, adjacent/3]).
:- use_module(library(lists)).
:- use_module(library(apply)).
:- use_module(library(pairs)).

% All randomness is threaded as integers: generating a map cannot alter the
% random stream of another HTTP session, including concurrent seed replays.
mix32(X,Y) :-
    A is (X xor (X>>16))*2246822507 /\ 0xffffffff,
    B is (A xor (A>>13))*3266489909 /\ 0xffffffff,
    Y is B xor (B>>16).
sample(L,State,Next,Item) :-
    Next is (State+2654435769) /\ 0xffffffff, mix32(Next,R),
    length(L,N),N>0,I is R mod N,nth0(I,L,Item).
shuffle([],S,S,[]).
shuffle(L,S,SN,[X|R]) :-
    L=[_|_],sample(L,S,T,X),selectchk(X,L,Rest),shuffle(Rest,T,SN,R).
adjacent(E,A,B) :- member(P,E),(P=A-B;P=B-A).
canonical(A,B,A-B) :- A @< B,!.
canonical(A,B,B-A).
offset(1,0). offset(-1,0). offset(0,1). offset(0,-1).
neighbor(p(X,Y),p(A,B)) :-
    offset(DX,DY),A is X+DX,B is Y+DY,between(0,5,A),between(0,5,B).
frontier(P,F) :- findall(V,(member(U,P),neighbor(U,V),\+memberchk(V,P)),V0),sort(V0,F).
grow(0,Cells,S,S,Cells) :- !.
grow(N,Cells,S,Z,Final) :-
    frontier(Cells,Boundary),sample(Boundary,S,T,P),
    M is N-1,grow(M,[P|Cells],T,Z,Final).
compact(P) :-
    findall(X,member(p(X,_),P),Xs),findall(Y,member(p(_,Y),P),Ys),
    min_list(Xs,X0),max_list(Xs,X1),min_list(Ys,Y0),max_list(Ys,Y1),
    W is X1-X0+1,H is Y1-Y0+1,W>=4,H>=4,W*H>=20.
lattice(P,E) :-
    findall(A-B,(member(A,P),neighbor(A,B),A@<B,memberchk(B,P)),E0),sort(E0,E).

% Randomized Kruskal tree plus two or three unused edges. Shared walls do
% not automatically become doors. This creates both detours and alternatives.
join_edges([],_,[],[]).
join_edges([A-B|Rest],Groups,Tree,Extra) :-
    select(G,Groups,Others),memberchk(A,G),!,
    ( memberchk(B,G) -> Tree=T,Extra=[A-B|X],New=Groups
    ; select(H,Others,Left),memberchk(B,H),!,append(G,H,Merged),
      New=[Merged|Left],Tree=[A-B|T],Extra=X ),
    join_edges(Rest,New,T,X).
singleton(P,[P]).
degree(E,P,D) :- findall(Q,adjacent(E,P,Q),Qs),length(Qs,D).
% Breadth-first distances also support generation tests and the campaign audit.
distances(E,Root,Ds) :- bfs([Root-0],E,[Root],Ds).
bfs([],_,_,[]).
bfs([P-N|Queue],E,Seen,[P-N|Rest]) :-
    M is N+1,findall(Q,(adjacent(E,P,Q),\+memberchk(Q,Seen)),Qs),
    findall(Q-M,member(Q,Qs),More),append(Seen,Qs,NextSeen),
    append(Queue,More,NextQueue),bfs(NextQueue,E,NextSeen,Rest).
shortest(E,A,B,D) :- distances(E,A,Ds),memberchk(B-D,Ds).

% Retry only if all possible assignments fail the geometric constraints.
% The last hull is a certified seed-independent fallback shape. Facility and
% patrol placement on it still use the requested seed.
candidate(28,S,S,P,E) :- !,
    P=[p(0,1),p(0,2),p(1,1),p(1,2),p(1,3),p(2,0),p(2,1),p(2,2),
       p(2,3),p(3,0),p(3,1),p(3,3),p(3,4),p(4,3),p(4,4)],
    lattice(P,Border),subtract(Border,[p(0,2)-p(1,2),p(1,3)-p(2,3),p(2,0)-p(2,1)],E).
candidate(Attempt,S,T,P,E) :-
    Attempt<28,grow(11,[p(2,2),p(3,2),p(2,3),p(3,3)],S,S1,P0),sort(P0,P),compact(P),
    lattice(P,Border),shuffle(Border,S1,S2,Random),maplist(singleton,P,Groups),
    join_edges(Random,Groups,Tree,Spare),length(Spare,Count),Count>=2,
    sample([2,3],S2,T,Requested),K is min(Count,Requested),length(XX,K),append(XX,_,Spare),
    append(Tree,XX,Links),sort(Links,E).

% Count the actual shortest path after every shortcut door has been added.
% A dock with fewer than two doors offers no opening route choice.
mission_minima(4,3,3).  % dock -> terminal, dock -> bell, terminal -> bell
objective_options(Cells,Edges,Options) :-
    findall(A-D,(member(A,Cells),distances(Edges,A,D)),Table),
    mission_minima(Tmin,Emin,TEmin),
    findall(dte(Dock,Term,Exit),(
        member(Dock-FromDock,Table),degree(Edges,Dock,Doors),Doors>=2,
        member(Term-TD,FromDock),TD>=Tmin,member(Exit-ED,FromDock),ED>=Emin,
        memberchk(Term-FromTerm,Table),memberchk(Exit-TE,FromTerm),
        TE>=TEmin),Options).

% Even without a usable door, seeing the target immediately on the opposite
% side of a starting wall undermines the exploration. Keep the three
% landmarks off each other's walls. Retain seeded placements already valid.
apart(p(X,Y),p(A,B)) :- abs(X-A)+abs(Y-B)>=2.
separate_landmarks(dte(D,T,E)) :- apart(D,T),apart(T,E),apart(D,E).
place_objectives(Cells,Edges,S0,S1,Assignment) :-
    objective_options(Cells,Edges,Options),sample(Options,S0,S1,First),
    ( separate_landmarks(First) -> Assignment=First
    ; include(separate_landmarks,Options,Allowed),sample(Allowed,S0,S1,Assignment) ).

station(Seed,Layout) :-
    must_be(integer,Seed),between(0,28,Attempt),
    Mixed is (Seed+Attempt*747796405) /\ 0xffffffff,mix32(Mixed,Start),
    candidate(Attempt,Start,S0,P,E),
    place_objectives(P,E,S0,S1,dte(D,T,X)),!,
    ordinary(Names),shuffle(Names,S1,S2,[Terminal,Exit|Plain]),
    append([relay,control,supply,pump,hub,gallery],Plain,RemainingIds),
    subtract(P,[D,T,X],Rest),shuffle(Rest,S2,S3,Locs),
    pairs_keys_values(Assignment,Locs,RemainingIds),Pairs=[D-dock,T-Terminal,X-Exit|Assignment],
    findall(cell(Id,A,B),member(p(A,B)-Id,Pairs),Cells),
    findall(A-B,(member(U-V,E),memberchk(U-I,Pairs),memberchk(V-J,Pairs),canonical(I,J,A-B)),E1),sort(E1,Edges),
    distances(Edges,dock,Ds),
    findall(R,(member(R-N,Ds),N>=3),GuardStarts),sample(GuardStarts,S3,S4,Guard),
    findall(R,(member(R-N,Ds),N>=2,R\==Guard),DroneStarts),sample(DroneStarts,S4,S5,Drone),
    patrol(Edges,Guard,S5,S6,GR),patrol(Edges,Drone,S6,S7,DR),
    sample([gallery,pump,control],S7,S8,Cam),sample([supply,pump,relay],S8,S9,Safe),
    cover_sites(Cells,Edges,Terminal,S9,Cover),
    Layout=station{cells:Cells,edges:Edges,terminal:Terminal,exit:Exit,camera:Cam,safe:Safe,guard:GR,drone:DR,cover:Cover}.

% Both the entry lock and terminal racks provide cover by construction.
% One safe first step and three more seed-specific shelters keep most rooms
% exposed. The fixed camera, supply cabinet and shelters can share a room.
cover_sites(Cells,E,Terminal,S,Cover) :-
    findall(First,adjacent(E,dock,First),Near),sample(Near,S,T,Start),
    findall(R,member(cell(R,_,_),Cells),Rooms),subtract(Rooms,[dock,Terminal,Start],Pool),
    shuffle(Pool,T,_,[A,B,C|_]),sort([dock,Terminal,Start,A,B,C],Cover).
% Patrol waypoints form a real closed walk. The goal selector advances the
% cyclic list, while Pyperplan decides how to reach it with today's doors.
patrol(E,Origin,S,N,[Origin|Route]) :-
    wander(3,E,Origin,[Origin],S,N,Out),Out=[_|Tail],
    reverse(Tail,Back),(Back=[_|ReverseSteps]->true;ReverseSteps=[]),append(Tail,ReverseSteps,Route).
wander(0,_,At,_,S,S,[At]) :- !.
wander(K,E,At,Seen,S,N,[At|Path]) :-
    findall(Q,(adjacent(E,At,Q),\+memberchk(Q,Seen)),Free),
    (Free=[]->Path=[],N=S;sample(Free,S,T,Next),L is K-1,wander(L,E,Next,[Next|Seen],T,N,Path)).

ordinary([berth,ballast,cable,mess,hatchway,sonar,locker,walkway]).
room_meta(dock,"对接舱","行动组从此进入站内。需要找到救生钟才能返航。").
room_meta(relay,"继电间","墙上的继电器还有一份可抽取的电力。").
room_meta(control,"控制室","远程链路连着任务终端。队友抵达终端时，可以从这里帮忙破解。").
room_meta(hub,"中央枢纽","几条主通道在这里汇合，甲板上还留着褪色的引导线。").
room_meta(gallery,"观察廊","一整排舷窗面向深海，探照灯早已熄灭。").
room_meta(supply,"工具间","应急器材放在开放式柜架上，队员可以自行分配。").
room_meta(pump,"泵房","泵组旁备有一节备用电芯。").
room_meta(berth,"旧铺舱","吊床已经卷起。上下铺之间只留着一条窄道。").
room_meta(ballast,"压载间","舱里只有封死的压载罐。沿罐壁可以绕到下一扇门。").
room_meta(cable,"电缆夹层","成束电缆沿着墙壁通向黑暗，两侧没有可用的接线口。").
room_meta(mess,"旧餐厅","长桌还拴在甲板上。桌下散落着几只搪瓷杯。").
room_meta(hatchway,"检修廊","闲置工具挂钩下只有一条窄道。").
room_meta(sonar,"听音舱","耳机仍搁在监听台上，表针早已停住。").
room_meta(locker,"更衣舱","空衣柜贴着褪色的名签，舱里没有留下补给。").
room_meta(walkway,"横栈桥","钢架横跨一池积水。桥下传来海流的闷响。").

