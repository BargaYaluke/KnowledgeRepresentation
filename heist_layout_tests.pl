:- encoding(utf8).
:- begin_tests(heist_layout).
:- use_module(heist_layout, []).
:- use_module(heist_game, []).
:- use_module(library(lists)).
:- use_module(library(apply)).

% Distinct named rooms and coordinates, compass-compatible doors, alternatives,
% meaningful objective distances and patrols in the same physical graph.
layout_ok(L) :-
    findall(Id,member(cell(Id,_,_),L.cells),Ids),length(Ids,15),sort(Ids,Unique),length(Unique,15),
    findall(p(X,Y),member(cell(_,X,Y),L.cells),XY),sort(XY,Set),length(Set,15),
    forall(member(p(X,Y),Set),(between(0,5,X),between(0,5,Y))),
    heist_layout:compact(Set), length(L.edges,Doors),between(16,17,Doors),
    sort(L.edges,Sorted),L.edges==Sorted,
    forall(member(A-B,L.edges),(A@<B,memberchk(cell(A,X,Y),L.cells),memberchk(cell(B,U,V),L.cells),
                                 1=:=abs(X-U)+abs(Y-V))),
    forall(member(Id,Ids),heist_layout:shortest(L.edges,dock,Id,_)),
    heist_layout:degree(L.edges,dock,Degree),Degree>=2,
    heist_layout:shortest(L.edges,dock,L.terminal,T),T>=4,
    heist_layout:shortest(L.edges,dock,L.exit,E),E>=3,
    heist_layout:shortest(L.edges,L.terminal,L.exit,TE),TE>=3,
    coordinate(L,dock,DP),coordinate(L,L.terminal,TP),coordinate(L,L.exit,EP),
    heist_layout:separate_landmarks(dte(DP,TP,EP)),
    L.guard=[G|_],L.drone=[D|_],G\==D,
    heist_layout:shortest(L.edges,dock,G,GD),GD>=3,
    heist_layout:shortest(L.edges,dock,D,DD),DD>=2,
    forall(member(P,[L.guard,L.drone]),(P=[F,_|_],append(P,[F],Cycle),walk(L.edges,Cycle))),
    heist_layout:ordinary(Shells),subtract(Shells,[L.terminal,L.exit],Plain),length(Plain,6),
    \+memberchk(L.camera,Plain),\+memberchk(L.safe,Plain),
    length(L.cover,6),sort(L.cover,UniqueCover),length(UniqueCover,6),subset(L.cover,Ids),
    memberchk(dock,L.cover),memberchk(L.terminal,L.cover),
    once((heist_layout:adjacent(L.edges,dock,N),memberchk(N,L.cover))).
walk(_,[_]).
walk(E,[A,B|Rest]) :- once(heist_layout:adjacent(E,A,B)),walk(E,[B|Rest]).
coordinate(L,R,p(X,Y)) :- memberchk(cell(R,X,Y),L.cells).

test(generation_constraints_cover_and_patrols_256_seeds) :-
    forall(between(0,255,S),(once(heist_layout:station(S,L)),assertion(layout_ok(L)))).

% Traverse the 32-bit seed space, rather than testing only consecutive small
% integers. For a wider audit run plunit_heist_layout:spacing_audit(4096).
spacing_audit(Count) :-
    Last is Count-1,
    forall(between(0,Last,I),(Seed is (I*2654435761+4294967295) mod 4294967296,
      once(heist_layout:station(Seed,L)),heist_layout:shortest(L.edges,dock,L.terminal,T),T>=4,
      heist_layout:shortest(L.edges,dock,L.exit,D),D>=3,
      heist_layout:shortest(L.edges,L.terminal,L.exit,X),X>=3,
      coordinate(L,dock,P),coordinate(L,L.terminal,Q),coordinate(L,L.exit,R),
      heist_layout:separate_landmarks(dte(P,Q,R)))).
test(spacing_across_the_unsigned_seed_range) :- spacing_audit(256).

test(guaranteed_fallback_graph) :-
    heist_layout:candidate(28,0,0,Cells,E),length(Cells,15),length(E,16),
    forall(member(C,Cells),heist_layout:shortest(E,p(0,1),C,_)),
    heist_layout:place_objectives(Cells,E,0,_,dte(D,T,X)),
    heist_layout:separate_landmarks(dte(D,T,X)),
    heist_layout:shortest(E,D,T,TD),TD>=4,heist_layout:shortest(E,D,X,DD),DD>=3,
    heist_layout:shortest(E,T,X,DX),DX>=3.

test(shortcuts_in_the_finished_graph_invalidate_otherwise_safe_assignments) :-
    heist_layout:station(42,L),findall(Id,member(cell(Id,_,_),L.cells),Ids),
    Good=dte(dock,L.terminal,L.exit),heist_layout:objective_options(Ids,L.edges,Old),memberchk(Good,Old),
    forall(member(Shortcut,[dock-L.terminal,dock-L.exit,L.terminal-L.exit]),
      (heist_layout:objective_options(Ids,[Shortcut|L.edges],New),\+memberchk(Good,New))).
test(walls_are_not_counted_as_exploration_distance) :-
    \+heist_layout:separate_landmarks(dte(p(0,0),p(0,1),p(5,5))),
    \+heist_layout:separate_landmarks(dte(p(0,0),p(4,4),p(4,3))).

test(replay_is_single_solution_and_independent_of_global_random) :-
    getrand(Previous),setup_call_cleanup(true,(
      set_random(seed(123)),getrand(Before),findall(L,heist_layout:station(42,L),[One]),getrand(After),
      assertion(Before==After),heist_layout:station(43,_),
      set_random(seed(987)),heist_layout:station(42,Again),assertion(One==Again)
    ),setrand(Previous)).

test(seed_changes_silhouette_even_with_labels_removed) :-
    findall(Cells,(between(0,127,S),heist_layout:station(S,L),
       findall(X-Y,member(cell(_,X,Y),L.cells),All),sort(All,Cells)),Geometry),
    sort(Geometry,Distinct),length(Distinct,C),assertion(C>=100).

test(only_dock_frontier_visible_at_start) :-
    heist_game:initial(42,W),heist_game:view(W,V),
    findall(R,(member(Room,V.rooms),R=Room.id),Ids),sort(Ids,Visible),
    findall(R,(W.spec=spec(Edges,_,_),heist_layout:adjacent(Edges,dock,R)),Neighbors),
    sort([dock|Neighbors],Expected),assertion(Visible==Expected),
    forall(member(Room,V.rooms),(Room.id==dock->Room.hasCover==true
       ;Room.known==false,Room.kind==unknown,\+get_dict(hasCover,Room,_))),
    forall(member(Link,V.links),((Link.from==dock;Link.to==dock),Link.closed==false)).

observed_footprint(V,Ids,Doors) :-
    findall(I,(member(R,V.rooms),I=R.id),I0),sort(I0,Ids),
    findall(A-B,(member(E,V.links),A=E.from,B=E.to),D0),sort(D0,Doors).
origin_passage(W,R) :-
    heist_game:full_edges(W,Edges),
    once((heist_layout:adjacent(Edges,dock,R),heist_layout:adjacent(Edges,R,N),N\==dock,
          \+heist_layout:adjacent(Edges,dock,N))).
act(W,Type,R,N) :- format(string(C),"~w:~w",[Type,R]),heist_game:perform(W,C,N,_).

test(peek_only_identifies_contents_and_entering_discovers_exits_for_both_divers) :-
    heist_game:initial(42,W),heist_game:view(W,Before),observed_footprint(Before,Ids,Doors),
    origin_passage(W,R),act(W,peek,R,P),heist_game:view(P,Peek),observed_footprint(Peek,Ids,Doors),
    once((member(K,Peek.rooms),K.id==R,K.known==true,K.visited==false,get_dict(hasCover,K,_))),
    heist_game:perform(P,"switch:qiao",Sw,_),heist_game:view(Sw,Shared),observed_footprint(Shared,Ids,Doors),
    act(Sw,move,R,N),heist_game:view(N,Entered),observed_footprint(Entered,More,NewDoors),
    subset(Ids,More),More\==Ids,subset(Doors,NewDoors),NewDoors\==Doors,
    once((member(M,Entered.rooms),M.id==R,M.visited==true)),
    heist_game:perform(N,"switch:lin",Back,_),heist_game:view(Back,Team),observed_footprint(Team,More,NewDoors).
test(quiet_entry_also_surveys_the_room) :-
    heist_game:initial(42,W),heist_game:full_edges(W,E),
    once((heist_layout:adjacent(E,dock,R),heist_game:room_has_cover(W,R))),
    act(W,peek,R,P),act(P,sneak,R,N),heist_game:view(N,V),
    once((member(Room,V.rooms),Room.id==R,Room.visited==true)).
test(two_surveyed_ends_do_not_disclose_a_door_between_them) :-
    heist_game:initial(42,W),heist_game:full_edges(W,E),
    once((member(X-Y,E),X\==dock,Y\==dock)),N=W.put(known,[dock,X,Y]),heist_game:view(N,V),
    forall((member(K,V.rooms),memberchk(K.id,[X,Y])),(K.known==true,K.visited==false)),
    \+ (member(D,V.links),D.from==X,D.to==Y).
test(legacy_save_recovers_occupants_without_promoting_peeked_rooms) :-
    heist_game:initial(42,W),origin_passage(W,R),act(W,peek,R,P),
    del_dict(visited,P,_,Legacy),heist_game:view(Legacy,A),
    once((member(K,A.rooms),K.id==R,K.known==true,K.visited==false)),
    heist_game:view(P,B),observed_footprint(A,Ids,Doors),observed_footprint(B,Ids,Doors),
    act(Legacy,move,R,New),memberchk(R,New.visited),memberchk(dock,New.visited),
    del_dict(visited,New,_,Legacy2),heist_game:view(Legacy2,At),once((member(K2,At.rooms),K2.id==R,K2.visited==true)).
test(remote_terminal_requires_a_teammate_physically_there) :-
    heist_game:initial(42,W),heist_game:active_agent(W,A),heist_game:update_agent(W,A.put(room,control),S),
    Surveyed=S.put(known,[dock,control,S.terminal]),\+heist_game:perform(Surveyed,"remote_hack",_,_),
    heist_game:agent(Surveyed,qiao,B),heist_game:update_agent(Surveyed,B.put(room,S.terminal),At),
    once(heist_game:legal(At,remote_hack,team,2,_,_)).
test(observing_a_patrol_does_not_name_its_unidentified_destination) :-
    heist_game:initial(42,W),origin_passage(W,R),
    once((member(cell(U,_,_),W.layout),U\==dock,U\==R)),
    Guard=W.sec.guard.put(_{at:R,route:[U]}),S=W.put(sec,W.sec.put(guard,Guard)),act(S,peek,R,P),
    heist_game:perform(P,"observe:guard",Seen,[Line]),
    once(sub_string(Line,_,_,_,"未勘察区域")),heist_game:view(Seen,V),
    once((member(E,V.enemies),E.id==guard,E.intent==Line)).

test(physical_and_traversable_edges_diverge_without_leaking_unseen_room) :-
    heist_game:initial(55,W),heist_game:full_edges(W,E),
    once(heist_layout:adjacent(E,dock,R)),
    once((member(U-V,E),U\==dock,V\==dock)),
    W1=W.put(blocked,[closed(R,dock,permanent),closed(V,U,-1)]),heist_game:edges(W1,Open),
    \+heist_layout:adjacent(Open,dock,R),\+heist_game:legal(W1,move(R),_,_,_,_),
    \+heist_game:legal(W1,peek(R),_,_,_,_),heist_game:view(W1,Snapshot),
    once((member(Door,Snapshot.links),Door.closed==true,Door.remaining=:= -1,
          (Door.from==R;Door.to==R))),
    \+ (member(Far,Snapshot.links),Far.from==U,Far.to==V),
    W2=W.put(blocked,[closed(dock,R,0)]),heist_game:edges(W2,E),
    once(heist_game:legal(W2,move(R),_,_,_,_)).

test(legacy_coordinates_remain_on_serialized_world) :-
    heist_game:initial(42,New),del_dict(layout,New,_,NoLayout),del_dict(cover,NoLayout,_,Old),
    findall(R,heist_game:world_tile(Old,R,_,_,_,_),Rooms),length(Rooms,9),
    once(heist_game:world_tile(Old,dock,0,1,_,_)),heist_game:room_has_cover(Old,south).

:- end_tests(heist_layout).

