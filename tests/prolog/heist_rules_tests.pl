:- encoding(utf8).
:- module(heist_rules_tests, []).
:- use_module('../../src/heist_game').
:- use_module('../../src/heist_security', []).
:- use_module(library(plunit)).
:- begin_tests(heist_mission).

% Fixtures place units at the decision under test; actual player commands,
% payment, visibility, turn scheduler, planner and results are never mocked.
seq(W,[],W).
seq(W,[C|Cs],Z) :- (perform(W,C,N,_) -> seq(N,Cs,Z) ; throw(error(unavailable(C,W.turn),_))).
a(W,I,A) :- heist_game:agent(W,I,A).
relocate(W,I,P,N) :- a(W,I,A),heist_game:update_agent(W,A.put(P),N).
enemy(W,U,Room,Off,N) :- Unit=W.sec.get(U),put_dict(U,W.sec,Unit.put(_{at:Room,disabled:Off}),S),N=W.put(sec,S).
quiet(W,N) :- heist_security:security_disable(W.sec,drone,30,S),heist_security:security_disable(S,guard,30,T),N=W.put(sec,T).
neighbor(W,F,R) :- heist_game:edges(W,E),heist_game:connected(E,F,R).
cover_neighbor(W,R) :- once((neighbor(W,dock,R),heist_game:room_has_cover(W,R))).
wire(P,R,C) :- format(string(C),"~w:~w",[P,R]).
available(W,C) :- heist_game:legal(W,T,_,_,_,_),heist_game:wire(T,C),!.
says(L,T) :- once((member(Line,L),sub_string(Line,_,_,_,T))).
known(W,R,N) :- sort([R|W.known],K),N=W.put(known,K).
door_zone(W,R) :- heist_game:full_edges(W,E),member(cell(R,_,_),W.layout),
    heist_game:shut_edges(W,R,E,[_|_]),!.
inspect_agent(W,Id,Public) :- view(W,V),member(Public,V.agents),Public.id==Id,!.

test(start_with_three_points_even_after_legacy_stamina_upgrade) :-
    initial(42,_{apMax:5},W), W.apMax=:=3,
    forall(member(A,W.agents),(A.cap=:=3,A.ap=:=3,A.stance==covered,A.sightRounds=:=0)),
    view(W,V),V.turn=:=1,V.outcome==playing,V.enemies==[],V.radarContacts==[].
test(same_seed_same_world_and_view) :-
    initial(42,A),initial(42,B),A==B,view(A,P),view(B,Q),P=@=Q.
test(peek_preserves_position_and_does_not_share_ap) :-
    initial(42,W),once(neighbor(W,dock,R)),wire(peek,R,Peek),seq(W,[Peek,"switch:qiao"],N),
    a(N,lin,L),a(N,qiao,Q),L.room==dock,L.ap=:=2,Q.ap=:=3,memberchk(R,N.known).
test(cannot_use_an_unconnected_door) :-
    initial(42,W),\+neighbor(W,dock,W.terminal),wire(move,W.terminal,Go),\+perform(W,Go,_,_).
test(hidden_rooms_do_not_reveal_cover_or_facility) :-
    initial(42,W),view(W,V), forall((member(R,V.rooms),R.known==false),(R.kind==unknown,\+get_dict(hasCover,R,_))).
test(no_cover_command_at_room_without_physical_cover) :-
    initial(42,W),once((neighbor(W,R,T),\+heist_game:room_has_cover(W,R))),
    relocate(W,lin,_{room:R,stance:open},Here),\+available(Here,"cover"),
    relocate(W,lin,_{room:T},Near),known(Near,R,N),wire(sneak,R,Sneak),\+available(N,Sneak).
test(hidden_entry_needs_recon_and_two_points) :-
    initial(42,W),quiet(W,S),cover_neighbor(S,R),wire(peek,R,P),wire(sneak,R,H),
    \+available(S,H),seq(S,[P,H],N),a(N,lin,A),A.room==R,A.ap=:=0,A.stance==covered.
test(camera_reports_walk_but_not_unobserved_sneak) :-
    initial(42,W),quiet(W,S),cover_neighbor(S,R),known(S,R,N),Cam=N.put(camera,R),
    wire(move,R,M),wire(sneak,R,H),seq(Cam,[M],Open),Open.alarm=:=1,Open.sec.reported==R,
    seq(Cam,[H],Hidden),Hidden.alarm=:=0,Hidden.sec.reported==none.
test(visible_guard_warns_before_move_but_unseen_guard_is_not_leaked) :-
    initial(42,W),cover_neighbor(W,R),enemy(W,guard,R,0,N),wire(peek,R,P),
    heist_game:move_tip(N,R,T),sub_string(T,_,_,_,"看不见"),!,
    seq(N,[P],Seen),heist_game:move_tip(Seen,R,U),once(sub_string(U,_,_,_,"在线巡卫")).
test(direct_contact_dies_before_any_further_player_action) :-
    initial(42,W),cover_neighbor(W,R),enemy(W,guard,R,0,N),wire(move,R,M),perform(N,M,F,Log),
    F.active==qiao,F.outcome==playing,F.turn=:=1,a(F,lin,A),A.status==dead,A.bag==[],A.ap=:=0,A.room==R,
    memberchk(at(R,shock,1),F.floor),a(F,qiao,Q),Q.cap=:=1,Q.ap=:=1,Q.sightRounds=:=3,
    \+available(F,"switch:lin"),says(Log,"阵亡"),inspect_agent(F,qiao,P),P.apMax=:=1,P.sightRounds=:=3.
test(sneaking_into_waiting_guard_is_immediately_fatal) :-
    initial(42,W),cover_neighbor(W,R),enemy(W,guard,R,0,S),wire(peek,R,P),wire(sneak,R,H),
    seq(S,[P],Seen),heist_game:legal(Seen,sneak(R),_,_,_,Hint),sub_string(Hint,_,_,_,"致命"),!,
    seq(Seen,[H],F),a(F,lin,A),A.status==dead,A.room==R.
test(enter_cover_in_front_of_guard_is_too_late) :-
    initial(42,W),enemy(W,guard,dock,0,G),relocate(G,lin,_{stance:open},N),
    seq(N,["cover"],F),a(F,lin,A),A.status==dead.
test(survivor_can_hide_and_scan_but_cannot_hide_in_front_of_a_guard) :-
    initial(42,_{impaired:[qiao],scans:[qiao-3],roster:[qiao]},W),quiet(W,S),
    a(S,qiao,Spawn),Spawn.stance==covered,relocate(S,qiao,_{stance:open},Ready),
    seq(Ready,["cover"],F),a(F,qiao,Q),Q.status==active,Q.stance==covered,Q.sightRounds=:=3,
    enemy(Ready,guard,dock,0,Seen),seq(Seen,["cover"],Dead),Dead.outcome==lost,
    view(Dead,View),View.radarContacts==[].
test(preexisting_cover_stays_safe_when_guard_enters) :-
    initial(42,W),once(neighbor(W,dock,R)),quiet(W,S),enemy(S,guard,R,0,G),
    Guard=G.sec.guard.put(route,[dock,R]),sec_guard(G,Guard,N),perform(N,"end_turn",F,_),
    a(F,lin,A),a(F,qiao,B),A.status==active,B.status==active,
    heist_security:security_last_steps(F.sec,Steps),memberchk(move(guard,R,dock),Steps).
sec_guard(W,G,N) :- S=W.sec.put(guard,G),N=W.put(sec,S).
test(performing_overt_work_exposes_hidden_diver_before_collecting_item) :-
    initial(42,W),enemy(W,guard,dock,0,S),N=S.put(floor,[at(dock,box,1)]),
    once((heist_game:legal(N,take(box),_,_,_,Hint),sub_string(Hint,0,_,_,"致命："))),
    seq(N,["take:box"],F),a(F,lin,A),A.status==dead,memberchk(at(dock,box,1),F.floor),\+F.delivered==true.
test(leaving_cover_to_board_a_guarded_bell_is_fatal_before_delivery) :-
    initial(42,W),enemy(W,guard,W.exit,0,S),relocate(S,lin,_{bag:[box-1],room:W.exit},N),
    seq(N,["extract"],F),a(F,lin,A),A.status==dead,F.delivered==false,memberchk(at(W.exit,box,1),F.floor).
test(inactive_guard_and_drones_do_not_intercept) :-
    initial(42,W),cover_neighbor(W,R),enemy(W,guard,R,2,G),enemy(G,drone,R,0,D),
    wire(move,R,M),seq(D,[M],F),a(F,lin,A),A.status==active,F.alarm=:=1.
test(last_death_ends_game_deterministically) :-
    initial(42,_{roster:[qiao]},W),cover_neighbor(W,R),enemy(W,guard,R,0,S),wire(move,R,M),seq(S,[M],F),
    F.outcome==lost,F.phase==over,view(F,V),V.actions==[],\+perform(F,"end_turn",_,_).
test(team_shock_cannot_grant_an_already_spent_point) :-
    initial(42,W),relocate(W,qiao,_{ap:0},S),heist_game:casualty(lin,S,F,_),a(F,qiao,Q),Q.ap=:=0,Q.cap=:=1.
test(lock_approximately_half_local_doors_preserving_required_routes) :-
    initial(42,W),door_zone(W,R),relocate(W,lin,_{room:R},Prep),known(Prep,R,S),
    heist_game:casualty(lin,S,F,_),F.blocked=[_|_],
    heist_game:full_edges(F,All),heist_game:edges(F,Open),findall(X,heist_game:connected(All,R,X),Adj),
    length(Adj,Degree),length(F.blocked,K), K=<Degree//2,
    forall(member(closed(X,Y,permanent),F.blocked),((X==R;Y==R),\+heist_game:connected(Open,X,Y))),
    forall(member(Start,[dock,R,F.terminal]),heist_game:escape_connected(Open,Start,F.exit)),
    view(F,V),once((member(Link,V.links),Link.closed==true,Link.remaining=:= -1)).
test(lock_persists_after_three_security_phases_and_fresh_map_starts_open) :-
    initial(42,W),door_zone(W,R),quiet(W,S),relocate(S,lin,_{room:R},P),
    heist_game:casualty(lin,P,N,_),heist_game:finalize(N,F,_),F.blocked=[_|_],
    seq(F,["end_turn","end_turn","end_turn"],Z),Z.blocked==F.blocked,
    a(Z,qiao,Q),Q.sightRounds=:=0,Q.cap=:=1,Q.ap=:=1,initial(43,New),New.blocked==[].
test(lock_cannot_isolate_a_previously_dropped_objective) :-
    initial(42,W),heist_game:full_edges(W,Open),
    forall((member(cell(R,_,_),W.layout),member(cell(Drop,_,_),W.layout)),
       (N=W.put(floor,[at(Drop,box,1)]),heist_game:shut_edges(N,R,Open,Cut),
        subtract(Open,Cut,After),heist_game:escape_connected(After,Drop,W.exit))).
test(phase_death_grants_three_future_scans_without_revealing_the_survivor_to_security) :-
    initial(42,W),quiet(W,S),enemy(S,guard,dock,0,G),relocate(G,lin,_{stance:open},P),
    seq(P,["end_turn"],F),F.turn=:=2,a(F,lin,A),A.status==dead,a(F,qiao,Q),Q.sightRounds=:=3,Q.ap=:=1,
    quiet(F,Off),seq(Off,["end_turn"],F1),a(F1,qiao,B),B.sightRounds=:=2,F1.sec.reported==none,
    seq(F1,["end_turn"],F2),a(F2,qiao,C),C.sightRounds=:=1,view(F2,V2),V2.radarContacts\==[],
    seq(F2,["end_turn"],F3),a(F3,qiao,D),D.sightRounds=:=0,D.ap=:=1,view(F3,V3),V3.radarContacts==[].

test(scan_reveals_live_robot_coordinates_only_and_follows_reinforcements) :-
    initial(42,_{roster:[lin],loadout:[emp]},W),view(W,Base),
    % Move the three contacts behind the frontier. Two can occupy one tile.
    findall(R,(member(cell(R,_,_),W.layout),\+ (member(Shown,Base.rooms),Shown.id==R)),[One,Two|_]),
    enemy(W,guard,One,0,G),enemy(G,drone,Two,1,D),
    Sec=D.sec.put(reserve,D.sec.guard),Here=D.put(_{sec:Sec,floor:[at(One,chip,1)]}),
    view(Here,Before),relocate(Here,lin,_{sightRounds:3},Scan),view(Scan,V),
    V.rooms=@=Before.rooms,V.links=@=Before.links,V.floor==[],V.actions=@=Before.actions,
    V.enemies==[],length(V.radarContacts,3),
    forall(member(C,V.radarContacts),
        (dict_pairs(C,_,[id-Id,x-X,y-Y]),heist_security:security_unit(Scan.sec,Id,Actual,_),
         memberchk(cell(Actual,X,Y),W.layout))),
    enemy(Scan,drone,dock,0,Nearby),view(Nearby,V1),
    once((member(Ping,V1.radarContacts),Ping.id==drone,Ping.room==dock)),
    once((member(Enemy,V1.enemies),Enemy.id==drone)),available(Nearby,"observe:drone"),
    \+available(Nearby,"observe:guard"),\+available(Nearby,"emp:guard").

test(passive_sight_does_not_change_a_single_planner_decision) :-
    initial(42,_{roster:[lin]},W),relocate(W,lin,_{sightRounds:3},Scan),
    seq(W,["end_turn"],Plain),seq(Scan,["end_turn"],Enhanced),
    Plain.sec==Enhanced.sec,Plain.alarm=:=Enhanced.alarm.
test(watcher_disabled_by_emp_allows_entry) :-
    initial(42,_{loadout:[emp]},W),cover_neighbor(W,R),enemy(W,guard,R,0,G),
    wire(peek,R,P),wire(move,R,M),seq(G,[P,"emp:guard",M],F),a(F,lin,L),L.status==active,L.room==R.
test(shock_and_pin_keep_dormant_hunter_at_its_actual_room) :-
    initial(42,W),enemy(W,guard,dock,0,G),seq(G,["stun","pin","switch:qiao","end_turn","end_turn"],F),
    heist_security:security_unit(F.sec,guard,dock,1),a(F,lin,L),L.pin==true,\+memberchk(shock-1,L.bag).
test(single_ap_survivor_can_sneak_in_two_turns) :-
    initial(42,_{impaired:[lin],roster:[lin]},W),quiet(W,S),cover_neighbor(S,R),known(S,R,N),
    wire(brace,R,Brace),wire(sneak,R,Sneak),\+available(N,Sneak),seq(N,[Brace,"end_turn",Sneak],F),
    a(F,lin,L),L.room==R,L.stance==covered,L.ap=:=0,L.prep==none.
test(two_step_hack_spends_power_only_when_complete_and_allows_solo_victory) :-
    initial(42,_{mission:archive,impaired:[lin],roster:[lin],power:5},W),quiet(W,S),
    relocate(S,lin,_{room:S.terminal},N),seq(N,["prepare_hack"],P),P.shutter==sealed,P.power=:=5,
    seq(P,["end_turn","hack"],U),U.shutter==unlocked,U.power=:=1,
    seq(U,["end_turn","take:box","end_turn"],Loot),relocate(Loot,lin,_{room:Loot.exit},At),
    seq(At,["extract"],F),F.outcome==won.
test(walking_away_cancels_hack_preparation) :-
    initial(42,_{roster:[qiao],impaired:[qiao],power:5},W),quiet(W,S),relocate(S,qiao,_{room:S.terminal},N),
    once(neighbor(S,S.terminal,R)),wire(move,R,Go),seq(N,["prepare_hack","end_turn",Go],F),a(F,qiao,A),A.prep==none.
test(remote_bypass_still_rewards_splitting_the_team) :-
    initial(42,W),quiet(W,S),relocate(S,lin,_{room:S.terminal},A),relocate(A,qiao,_{room:control},B),
    seq(B,["switch:qiao","remote_hack","switch:lin","take:box"],F),F.power=:=0,F.shutter==unlocked,a(F,lin,L),L.ap=:=2,memberchk(box-1,L.bag).
test(weight_capacity_and_cooperation) :-
    initial(42,_{loadout:[emp]},W),N=W.put(floor,[at(dock,box,1)]),\+available(N,"take:box"),
    seq(N,["give:emp","take:box"],F),a(F,lin,L),a(F,qiao,Q),Q.ap=:=3,memberchk(emp-1,Q.bag),heist_game:bag_weight(L.bag,4),L.ap=:=1.
test(core_needs_living_witness_and_player_must_extract) :-
    initial(42,_{mission:finale},W),quiet(W,S),relocate(S,lin,_{room:S.terminal},Loc),N=Loc.put(shutter,unlocked),
    seq(N,["install_core"],Pending),Pending.uploaded==false,view(Pending,P),P.coreStatus==uploading,
    seq(Pending,["end_turn"],Confirmed),Confirmed.uploaded==true,Confirmed.outcome==playing,
    enemy(Pending,guard,Pending.terminal,0,Unsafe),seq(Unsafe,["end_turn"],Interrupted),
    a(Interrupted,lin,L),L.status==dead,Interrupted.uploaded==false,view(Interrupted,V),V.coreStatus==paused.
test(covered_partner_can_confirm_unattended_upload) :-
    initial(42,_{mission:finale},W),quiet(W,S),N=S.put(_{shutter:unlocked,installed:true}),
    seq(N,["end_turn"],Empty),Empty.uploaded==false,relocate(Empty,qiao,_{room:Empty.terminal},At),
    seq(At,["end_turn"],Done),Done.uploaded==true.
test(manual_extraction_separate_retreat_submits_no_objective) :-
    initial(42,W),relocate(W,lin,_{room:W.exit},A),relocate(A,qiao,_{room:W.exit},Here),
    available(Here,"extract"),Here.outcome==playing,seq(Here,["extract"],Alone),Alone.outcome==playing,Alone.active==qiao,
    seq(Alone,["extract"],F),F.outcome==retreated,F.delivered==false.
test(optional_chip_only_pays_on_extraction) :-
    initial(42,W),quiet(W,S),relocate(S,lin,_{room:S.safe},At),seq(At,["open_safe"],Tray),
    inspect_agent(Tray,lin,P),P.load=:=1,memberchk(at(Tray.safe,chip,1),Tray.floor),
    perform(Tray,"take:chip",N,Log),says(Log,"林澈拾取了回收芯片（1 格），背包已用 2 / 4 格"),
    inspect_agent(N,lin,Bag),Bag.load=:=2,Bag.capacity=:=4,
    once((member(I,Bag.inventory),I.id==chip,I.weight=:=1,I.qty=:=1)),
    \+memberchk(at(N.safe,chip,_),N.floor),\+available(N,"take:chip"),
    N.bonus=:=0,relocate(N,lin,_{room:N.exit},Bell),seq(Bell,["extract"],F),F.bonus=:=3.
test(chip_stays_on_tray_if_pack_is_full) :-
    initial(42,W),quiet(W,S),relocate(S,lin,_{room:S.safe,bag:[shock-1,cell-3]},At),
    seq(At,["open_safe"],Full),inspect_agent(Full,lin,P),P.load=:=P.capacity,
    \+available(Full,"take:chip"),\+perform(Full,"take:chip",_,_),
    memberchk(at(Full.safe,chip,1),Full.floor),Full.bonus=:=0,
    seq(Full,["drop:cell","take:chip"],N),inspect_agent(N,lin,Q),Q.load=:=4,
    memberchk(at(N.safe,cell,Cells),N.floor),Cells>=1,\+memberchk(at(N.safe,chip,_),N.floor).
test(chip_transfer_consumes_receivers_slot_and_drop_restores_it) :-
    initial(42,W),quiet(W,S),relocate(S,lin,_{room:S.safe},A),
    relocate(A,qiao,_{room:A.safe,bag:[cell-4]},Together),seq(Together,["open_safe","take:chip"],N),
    \+available(N,"give:chip"),seq(N,["switch:qiao","drop:cell","switch:lin","give:chip"],Given),
    inspect_agent(Given,lin,Lin),inspect_agent(Given,qiao,Qiao),Lin.load=:=1,Qiao.load=:=4,
    \+ (member(I,Lin.inventory),I.id==chip),once((member(J,Qiao.inventory),J.id==chip,J.qty=:=1)),
    seq(Given,["switch:qiao","drop:chip"],Dropped),inspect_agent(Dropped,qiao,Light),Light.load=:=3,
    memberchk(at(Dropped.safe,chip,1),Dropped.floor),
    relocate(Dropped,qiao,_{room:Dropped.exit},Bell),seq(Bell,["extract"],F),F.bonus=:=0.
test(dead_diver_cannot_use_rescue_for_themselves) :-
    initial(42,_{mission:detention,roster:[lin],captiveId:qiao},W),quiet(W,S),
    relocate(S,lin,_{room:S.terminal},At),N=At.put(shutter,unlocked),seq(N,["rescue"],F),
    F.rescued==true,a(F,qiao,Q),Q.ap=:=0,Q.cap=:=3,Q.stance==covered,\+available(F,"rescue"),
    heist_game:casualty(qiao,F,D,_),a(D,qiao,X),X.status==dead,\+available(D,"rescue").
test(emergency_planner_retry_does_not_consume_ap_time_or_sight_twice) :-
    initial(42,_{impaired:[lin],scans:[lin-2]},W),getenv('CONDA_PREFIX',Env),
    setup_call_cleanup(unsetenv('CONDA_PREFIX'),perform(W,"end_turn",Frozen,_),setenv('CONDA_PREFIX',Env)),
    Frozen.phase==pending,Frozen.turn=:=1,Frozen.alarm=:=0,a(Frozen,lin,P),P.sightRounds=:=2,
    \+perform(Frozen,"switch:qiao",_,_),seq(Frozen,["retry"],F),F.turn=:=2,F.phase==player,a(F,lin,Q),Q.sightRounds=:=1.

% A versioned seed replay supplements the layout-independent rule fixtures.
% Everything here, including scouting and both enemy phases, goes through the
% same command interface as a human player. Changing the seed algorithm
% intentionally requires recording a new replay.
seed42_terminal(W) :-
    initial(42,Start),seq(Start,["move:hatchway","move:control","move:cable",
      "switch:qiao","move:hatchway","move:control","end_turn","switch:lin",
      "move:ballast","switch:qiao","remote_hack"],W).
test(live_seed42_grouping_at_intersection_loses_both_to_pursuit) :-
    seed42_terminal(W),seq(W,["move:cable","switch:lin","take:box","move:cable","end_turn"],N),
    N.outcome==lost,forall(member(A,N.agents),A.status==dead).
test(live_seed42_wait_for_patrol_then_evacuate_both) :-
    seed42_terminal(W),seq(W,["move:relay","switch:lin","take:box","cover",
        "end_turn","peek:cable","end_turn","move:cable","move:supply","move:berth",
        "switch:qiao","cover","end_turn","switch:lin","extract","move:control",
        "move:cable","move:supply","end_turn","move:berth","extract"],N),
    N.outcome==won,N.delivered==true,N.turn=:=6,forall(member(A,N.agents),A.status==escaped).

% Confirm physical timing, costs and alarm effects through normal commands.
test(ambush_wait_for_guard_to_enter_fire_then_leave) :-
    initial(42,_{roster:[lin]},W),quiet(W,Off),
    once((neighbor(W,dock,Mid),neighbor(W,Mid,Far),Far\==dock,\+neighbor(W,dock,Far))),
    G=Off.sec.guard.put(_{at:Far,disabled:0,route:[dock,Mid,Far]}),sec_guard(Off,G,Setup),
    \+available(Setup,"stun"),seq(Setup,["end_turn"],Shared),
    a(Shared,lin,H),H.stance==covered,H.status==active,heist_security:security_unit(Shared.sec,guard,dock,0),
    perform(Shared,"stun",Shot,Lines),says(Lines,"二级"),Shot.alarm=:=Shared.alarm+7,
    a(Shot,lin,A),A.ap=:=H.ap-1,\+heist_game:held(A,shock),
    seq(Shot,["end_turn"],Second),heist_security:security_unit(Second.sec,guard,dock,1),
    seq(Second,["end_turn"],Wake),heist_security:security_unit(Wake.sec,guard,dock,0),a(Wake,lin,L),L.status==active,
    forall(member(Phase,[Second,Wake]),\+ (member(Op,Phase.sec.steps),arg(1,Op,guard))).
test(shock_requires_occupied_cover_and_can_target_either_officer) :-
    initial(42,W),enemy(W,guard,dock,0,Guard),Unit=Guard.sec.guard.put(route,[dock]),Both=Guard.put(sec,Guard.sec.put(reserve,Unit)),
    available(Both,"stun"),available(Both,"stun:reserve"),relocate(Both,lin,_{stance:open},Open),
    \+available(Open,"stun"),\+available(Open,"stun:reserve"),
    seq(Both,["stun:reserve"],Shot),heist_security:security_unit(Shot.sec,reserve,dock,2),
    heist_security:security_unit(Shot.sec,guard,dock,0),\+available(Shot,"stun:reserve"),available(Shot,"pin:reserve").
test(shock_crosses_one_level_and_never_creates_level_four) :-
    initial(42,W),enemy(W,guard,dock,0,G),
    forall(member(N-L,[0-2,6-2,7-3,13-3,14-3]),(
       Input=G.put(alarm,N),perform(Input,"stun",Shot,_),view(Shot,V),
       assertion(V.level=:=L),assertion(V.alarm=<14),assertion(V.alarmMax=:=14),assertion(V.alarmStep=:=7))).
test(tier_transitions_change_both_rules_and_player_information) :-
    initial(42,_{mission:archive},W),
    Normal=W.put(alarm,6),Alert=W.put(alarm,7),High=W.put(alarm,14),
    heist_game:resolve_terminal(Normal,normal,4),heist_game:resolve_terminal(Alert,normal,5),
    \+heist_game:cam_room(Normal,hub),heist_game:cam_room(Alert,hub),
    view(Normal,V),V.level=:=1,sub_string(V.nextAlarm,_,_,_,"1 格"),!,
    view(High,H),H.level=:=3,\+sub_string(H.nextAlarm,_,_,_,"下一级").
test(quiet_emp_reaches_peeked_room_and_spends_one_charge_for_one_phase) :-
    initial(42,_{loadout:[emp]},W),cover_neighbor(W,R),enemy(W,guard,R,0,G),
    wire(peek,R,Peek),\+available(G,"emp:guard"),seq(G,[Peek,"emp:guard"],Hit),
    Hit.alarm=:=G.alarm,heist_security:security_unit(Hit.sec,guard,R,1),
    a(Hit,lin,P),P.ap=:=1,\+heist_game:held(P,emp),
    seq(Hit,["end_turn"],Awake),heist_security:security_unit(Awake.sec,guard,R,0),
    \+ (member(Op,Awake.sec.steps),arg(1,Op,guard)).
test(emp_can_silence_drone_while_shock_only_applies_to_officers) :-
    initial(42,_{loadout:[emp]},W),enemy(W,drone,dock,0,G),
    available(G,"emp:drone"),\+available(G,"stun:drone").
test(sneak_blocks_two_real_thermal_sweeps_then_signal_returns) :-
    initial(42,_{roster:[lin],startAlarm:14},W),cover_neighbor(W,R),known(W,R,N),quiet(N,Off),
    Scanner=Off.sec.drone.put(_{at:R,disabled:0,route:[R]}),Ready=Off.put(sec,Off.sec.put(drone,Scanner)),
    wire(sneak,R,Enter),seq(Ready,[Enter],Hidden),inspect_agent(Hidden,lin,S),S.quietTurns=:=2,
    seq(Hidden,["end_turn"],H1),inspect_agent(H1,lin,P1),P1.quietTurns=:=1,\+memberchk(sweep(drone,R),H1.sec.steps),
    seq(H1,["end_turn"],H2),inspect_agent(H2,lin,P2),P2.quietTurns=:=0,\+memberchk(sweep(drone,R),H2.sec.steps),
    seq(H2,["end_turn"],H3),memberchk(sweep(drone,R),H3.sec.steps),a(H3,lin,Survivor),Survivor.status==active.
test(quiet_entry_does_not_erase_existing_report_and_work_breaks_silence) :-
    initial(42,_{roster:[lin]},W),cover_neighbor(W,R),known(W,R,N),quiet(N,Off),
    heist_security:security_report(Off.sec,lin,dock,S),World=Off.put(_{sec:S,floor:[at(R,cell,1)]}),
    wire(sneak,R,Enter),seq(World,[Enter],Hidden),Hidden.sec.reported==dock,
    seq(Hidden,["take:cell"],Active),inspect_agent(Active,lin,A),A.quietTurns=:=0,A.stance==open.
test(all_inventory_items_have_descriptions_and_cell_caps_supply) :-
    forall(heist_game:item(Id,Name,K),(heist_game:item_data(Id-2,D),D.name==Name,D.qty=:=2,D.weight=:=K,string_length(D.detail,L),L>0)),
    initial(42,_{power:11,roster:[qiao]},W),seq(W,["use_cell"],F),F.power=:=12,a(F,qiao,Q),\+heist_game:held(Q,cell).


test(seed8_armed_diver_interrupts_the_first_of_two_planned_movements) :-
    initial(8,W),seq(W,["end_turn"],Ready),
    seq(Ready,["end_turn"],Waited),
    memberchk(move(guard,sonar,dock),Waited.sec.steps),memberchk(move(guard,dock,sonar),Waited.sec.steps),
    seq(Ready,["ambush"],Armed),inspect_agent(Armed,lin,Before),Before.ambush==true,Before.ap=:=2,
    seq(Armed,["end_turn"],Shot),Shot.sec.shots==[shot(lin,guard,dock)],Shot.alarm=:=9,
    memberchk(move(guard,sonar,dock),Shot.sec.steps),\+memberchk(move(guard,dock,sonar),Shot.sec.steps),
    heist_security:security_unit(Shot.sec,guard,dock,2),inspect_agent(Shot,lin,F),F.ambush==false,F.status==active,
    seq(Shot,["end_turn","end_turn"],After),heist_security:security_unit(After.sec,guard,dock,0).
test(ambush_expires_without_spending_ammo_or_raising_alarm_if_no_one_enters) :-
    initial(8,W),seq(W,["ambush","end_turn"],End),End.alarm=:=1,End.sec.shots==[],
    a(End,lin,A),heist_game:held(A,shock),inspect_agent(End,lin,P),P.ambush==false,available(End,"ambush").
test(standing_or_leaving_cover_cancels_ambush_and_no_free_reaction) :-
    initial(8,W),seq(W,["end_turn","ambush"],Ready),once(neighbor(W,dock,R)),wire(move,R,Go),seq(Ready,[Go],Moved),
    inspect_agent(Moved,lin,P),P.ambush==false,
    seq(Ready,["give:shock","end_turn"],Gifted),Gifted.sec.shots==[],a(Gifted,qiao,Peer),heist_game:held(Peer,shock).
:- end_tests(heist_mission).

