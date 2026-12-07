:- encoding(utf8).
:- module(balance_audit,[audit/0, sample/2, encounter_example/1]).
:- use_module('../src/heist_layout', []).
:- use_module('../src/heist_game', []).
:- use_module(library(lists)).
:- use_module(library(apply)).

% Reproduce all figures from docs/BALANCE.md with:
% swipl -q -s scripts/balance_audit.pl -g balance_audit:audit -t halt
% Graph distances refer to the physical doors before any casualty.
sample(S,R) :-
    heist_layout:station(S,L),E=L.edges,heist_layout:shortest(E,dock,L.terminal,T),
    heist_layout:shortest(E,L.terminal,L.exit,X),MinMoves is T+X,
    length(E,Doors),Cycles is Doors-14,
    findall(Id,member(cell(Id,_,_),L.cells),Ids),
    findall(Leaf,(member(Leaf,Ids),heist_layout:degree(E,Leaf,1)),Leaves),length(Leaves,NLeaf),
    findall(B,(member(B,Ids),heist_layout:degree(E,B,Branch),Branch>=3),Branches),length(Branches,NB),
    findall(D,(member(Id,Ids),nearest_cover(L,Id,D)),ToShelter),max_list(ToShelter,Furthest),
    findall(First,heist_layout:adjacent(E,dock,First),Starts),length(Starts,Exits),
    L.guard=[Guard|_],heist_layout:shortest(E,dock,Guard,GD),
    silhouette(L.cells,Shape),
    R=row{seed:S,cycles:Cycles,leaves:NLeaf,branches:NB,startDoors:Exits,guardDistance:GD,
          entryToTerminal:T,terminalToExit:X,requiredMoves:MinMoves,furthestCover:Furthest,shape:Shape}.

nearest_cover(L,R,D) :-
    heist_layout:distances(L.edges,R,All),
    member(C-D,All),memberchk(C,L.cover),!.

% Canonical silhouette deliberately ignores room names, door placement,
% translation, rotation and reflection. Distinct results therefore differ
% in the footprint itself rather than just in orientation or labels.
silhouette(Cells,Signature) :-
    findall(Canon,(between(0,7,Op),
      findall(U-V,(member(cell(_,X,Y),Cells),transform(Op,X,Y,U,V)),Pairs),
      findall(U,member(U-_,Pairs),Us),min_list(Us,MinU),
      findall(V,member(_-V,Pairs),Vs),min_list(Vs,MinV),
      findall(A-B,(member(U-V,Pairs),A is U-MinU,B is V-MinV),Raw),sort(Raw,Canon)
    ),Variants),sort(Variants,[Signature|_]).
transform(Op,X,Y,U,V) :-
    (Op<4 -> A=X,B=Y;A=Y,B=X),
    (Op mod 2=:=0 -> U=A;U is -A),
    (Op mod 4<2 -> V=B;V is -B).

% Begin in the unmodified seed-0 archive. Reuse the identical pre-decision
% state for both commands. No planner, monster or team state is overridden.
encounter_example(Report) :-
    heist_game:initial(0,W),
    heist_game:perform(W,"move:control",W1,_),heist_game:perform(W1,"move:gallery",Before,_),
    heist_game:active_agent(Before,A),A.ap=:=1,
    heist_game:perform(Before,"peek:walkway",Scout,_),heist_game:view(Scout,Scouted),
    member(Patrol,Scouted.enemies),Patrol.id==guard,Patrol.room==walkway,
    heist_game:agent(Scout,A.id,ScoutA),ScoutA.status==active,
    heist_game:perform(Before,"move:walkway",Rush,_),
    heist_game:agent(Rush,A.id,RushA),RushA.status==dead,
    heist_game:active_agent(Rush,Survivor),length(Rush.blocked,Seals),
    Report=example{seed:0,turn:Before.turn,room:A.room,scout:ScoutA.status,
        rush:RushA.status,incidentDoorsSealed:Seals,survivorCap:Survivor.cap,sightRounds:Survivor.sightRounds}.

audit :-
    findall(R,(between(0,255,S),sample(S,R)),Rows),length(Rows,256),
    findall(Shape,(member(Row,Rows),Shape=Row.shape),Shapes),sort(Shapes,Unique),length(Unique,Count),
    format('seeds 0..255; 256 stations; ~d distinct silhouettes (dihedral and translation invariant).~n',[Count]),
    forall(member(Key,[cycles,leaves,branches,startDoors,guardDistance,entryToTerminal,terminalToExit,requiredMoves,furthestCover]),
           summary(Rows,Key)),
    encounter_example(Report),format('Engine encounter: ~w~n',[Report]).
summary(Rows,Key) :-
    findall(N,(member(R,Rows),get_dict(Key,R,N)),Ns),min_list(Ns,Min),max_list(Ns,Max),
    sum_list(Ns,Sum),length(Ns,Count),Average is Sum/Count,
    format('~w: min ~d, mean ~2f, max ~d~n',[Key,Min,Average,Max]).

