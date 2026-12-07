:- encoding(utf8).
:- module(compat_rules_tests, []).
:- use_module(compat_game).
:- use_module(compat_security, []).
:- use_module(library(plunit)).
:- begin_tests(compat_mission).

seq(W,[],W).
seq(W,[H|T],V) :- (perform(W,H,N,_)->seq(N,T,V);throw(error(unavailable(H,W.active,W.turn),_))).
has_action(V,C) :- member(A,V.actions),A.command==C, !.
prerun(W,V) :- seq(W,["move:hub","move:gallery","move:north","switch:qiao","move:hub","move:control","remote_hack","switch:lin"],V).
basic_finish(W,V) :- seq(W,["end_turn","move:control","move:hub","move:pump","move:south","switch:qiao","move:hub","move:pump","move:south","extract","end_turn","extract"],V).

test(same_seed_same_opening_world) :- initial(42,W),initial(42,W),view(W,V),V.turn=:=1,V.level=:=0.
test(unexplored_layout_does_not_disclose_terminal_or_guard) :- initial(42,W),view(W,V), length(V.rooms,4),
    \+ (member(R,V.rooms),memberchk(R.kind,[terminal,exit])), V.enemies==[].
test(layout_seed_changes_objectives) :- initial(42,A),initial(43,B),A.terminal\==B.terminal,A.exit\==B.exit.
test(paid_peek_shared_free_switch) :- initial(42,W),seq(W,["peek:hub","switch:qiao"],V),view(V,D),
    V.turn=:=1,member(A,D.agents),A.id==lin,A.ap=:=3,member(B,D.agents),B.id==qiao,B.ap=:=4,
    member(R,D.rooms),R.id==hub,R.known==true,!.
test(cannot_move_into_remote_room) :- initial(42,W),\+perform(W,"move:north",_,_).
test(cover_does_not_reveal_hidden_guards) :- initial(42,W),seq(W,["peek:hub","sneak:hub"],V),
    compat_game:active_agent(V,A),A.stance==covered,A.ap=:=1,V.alarm=:=0.
test(open_camera_vs_sneaking_changes_alarm) :-
    initial(42,W),seq(W,["move:hub","peek:gallery"],P),
    seq(P,["move:gallery"],Exposed),Exposed.alarm=:=1,
    seq(P,["sneak:gallery"],Hidden),Hidden.alarm=:=0.
test(two_divers_for_real_remote_bypass_and_extraction) :-
    initial(42,W),prerun(W,P),P.power=:=0,seq(P,["take:box"],N),
    basic_finish(N,V),V.outcome==won,V.delivered==true,
    \+perform(V,"end_turn",_,_).
test(finale_install_is_not_item_theft) :-
    initial(42,_{mission:finale,power:4},W),prerun(W,N),view(N,D),
    has_action(D,"install_core"),\+has_action(D,"take:box"),D.coreStatus==ready,
    seq(N,["install_core"],Prep),view(Prep,P),P.coreStatus==uploading, Prep.uploaded==false,
    \+has_action(P,"install_core"),basic_finish(Prep,V),V.outcome==won,V.uploaded==true.

unattended_upload(W) :-
    initial(42,_{mission:finale,power:4,apMax:5},Start),prerun(Start,At),
    seq(At,["install_core","move:control"],W).
test(unattended_upload_pauses_then_a_returning_operator_can_confirm) :-
    unattended_upload(U),view(U,V),V.coreStatus==paused,
    perform(U,"end_turn",Paused,Log),Paused.uploaded==false,
    once((member(M,Log),sub_string(M,_,_,_,"上传暂停"))),
    seq(Paused,["sneak:north"],Back),view(Back,Room),Room.coreStatus==uploading,
    perform(Back,"end_turn",Sent,NewLog),view(Sent,Final),Final.coreStatus==confirmed,
    once((member(L,NewLog),sub_string(L,_,_,_,"确认了上传"))).
test(partner_can_relieve_the_original_operator) :-
    unattended_upload(U),seq(U,["switch:qiao","move:north","end_turn"],V),V.uploaded==true,
    compat_game:agent(V,lin,L), L.room==control,compat_game:agent(V,qiao,Q),Q.room==north.
test(arrest_of_last_operator_is_resolved_before_upload_confirmation) :-
    initial(42,_{mission:finale,power:4},Start),prerun(Start,At),seq(At,["install_core"],U),
    % Isolate an explicitly aimed guard in the host room; use a real planner
    % phase to arrest the exposed operator. Another survivor is in control.
    Guard=U.sec.guard.put(at,north), Sec=U.sec.put(guard,Guard),
    compat_security:security_overwatch(Sec,lin,north,Aimed),
    perform(U.put(sec,Aimed),"end_turn",After,_),view(After,Visible),
    compat_game:agent(After,lin,L),L.status==captured,After.uploaded==false,
    Visible.coreStatus==paused,After.outcome==playing.
test(both_may_leave_unconfirmed_upload_and_retreat) :-
    unattended_upload(U),seq(U,["end_turn","move:hub","move:pump","move:south","extract",
       "move:hub","move:pump","move:south","extract"],End),
    End.outcome==retreated,End.uploaded==false,once(sub_string(End.reason,_,_,_,"未确认")).
test(standing_on_exit_does_not_auto_launch) :- initial(42,W),seq(W,["move:hub","move:pump","move:south"],V),
    V.outcome==playing,view(V,D),has_action(D,"extract"), \+ V.delivered==true.
test(leave_separately_and_retreat) :-
    initial(42,W),seq(W,["move:hub","move:pump","move:south","extract"],V),
    V.active==qiao,V.outcome==playing,seq(V,["move:hub","move:pump","move:south","extract"],End),
    End.outcome==retreated.
test(hand_off_changes_two_bags_and_only_giver_spends) :-
    initial(42,W),seq(W,["give:shock"],V),compat_game:agent(V,qiao,B),compat_game:agent(V,lin,A),
    memberchk(shock-1,B.bag),A.bag==[],A.ap=:=3,B.ap=:=4.
test(side_safe_only_pays_if_evacuated) :- initial(42,W),
    seq(W,["move:supply","open_safe","take:chip","move:pump","end_turn","move:south","extract"],V),
    V.bonus=:=3,V.safeOpen==true,\+V.delivered==true.
test(one_survivor_and_campaign_upgrades) :-
    initial(42,_{roster:[qiao],kits:[_{id:qiao,items:[]}],apMax:5,power:7,startAlarm:9},W),view(W,V),
    V.active==qiao,V.agents=[A],A.ap=:=5,A.inventory==[],V.power=:=7,V.alarm=:=9,
    \+has_action(V,"switch:lin"),\+has_action(V,"remote_hack").
test(inventory_capacity_enforced) :- initial(42,_{loadout:[cell,emp,shock,cell,cell]},W),compat_game:active_agent(W,A),
    compat_game:bag_weight(A.bag,4),seq(W,["move:supply"],V),view(V,D),\+has_action(D,"take:emp").
test(alarm_thresholds_cover_sweeps_and_firewalls) :-
    initial(42,_{startAlarm:9},W),seq(W,["end_turn"],V),view(V,D), D.level=:=2,
    compat_game:resolve_terminal(V,normal,5).
test(known_view_stable_and_free) :- initial(42,W),view(W,A),view(W,B),A=@=B.
test(planner_failure_freezes_and_retry_meets_once) :-
    initial(42,W),getenv('CONDA_PREFIX',Old),
    setup_call_cleanup(setenv('CONDA_PREFIX',''),perform(W,"end_turn",P,_),setenv('CONDA_PREFIX',Old)),
    P.phase==pending,P.turn=:=1,P.alarm=:=0,
    \+perform(P,"move:hub",_,_),perform(P,"retry",V,_),V.phase==player,V.turn=:=2,V.alarm=:=1.

test(run_into_patrol_triggers_visible_overwatch_and_hiding_ends_it) :-
    initial(42,W),seq(W,["move:hub","move:gallery"],N),view(N,V),
    member(A,V.agents),A.id==lin,A.warning\=="",!,
    \+has_action(V,"drop:shock"),has_action(V,"cover"),
    seq(N,["cover"],Safe),view(Safe,S),has_action(S,"drop:shock"),
    compat_game:active_agent(Safe,B), B.stance==covered.

test(exposed_at_end_captured_items_dropped_teammate_can_play) :-
    initial(42,W),seq(W,["move:hub","move:gallery","end_turn"],V),
    compat_game:agent(V,lin,L),L.status==captured,L.bag==[],memberchk(at(gallery,shock,1),V.floor),
    V.active==qiao,V.outcome==playing.

test(stun_support_allows_ally_to_keep_guard_offline) :-
    initial(42,W),seq(W,["switch:qiao","move:hub","peek:gallery","switch:lin","move:hub",
      "sneak:gallery","stun","end_turn","pin","switch:qiao","end_turn","end_turn","end_turn"],V),
    compat_security:security_unit(V.sec,guard,gallery,C),C>0,
    compat_game:agent(V,lin,L),L.pin==true,L.bag==[],
    seq(V,["switch:lin","move:hub","end_turn"],Released),
    compat_security:security_unit(Released.sec,guard,_,0).

test(full_loss_after_solo_diver_ignores_warning) :-
    initial(42,_{roster:[lin]},W),seq(W,["move:hub","move:gallery","end_turn"],V),
    V.outcome==lost,view(V,Public),Public.actions==[].

test(real_campaign_kits_survive_and_empty_bag_is_not_auto_refilled) :-
    initial(42,_{kits:[kit{id:lin,items:[emp-2]},kit{id:qiao,items:[]}]},W),
    compat_game:agent(W,lin,A),A.bag==[emp-2],compat_game:agent(W,qiao,B),B.bag==[].

test(side_loot_has_mass_and_no_cash_while_held) :-
    initial(42,W),seq(W,["move:supply","open_safe","take:chip"],N),
    view(N,V),V.bonusCredits=:=0,compat_game:active_agent(N,A),
    compat_game:bag_weight(A.bag,2),N.safeOpen==true.


test(journal_includes_drone_entering_an_occupied_sector_without_peeking) :-
    initial(42,W),seq(W,["move:supply"],N),perform(N,"end_turn",_,Lines),
    once((member(Line,Lines),sub_string(Line,_,_,_,"侦察机进入工具间"))).

test(weight_blocks_pickup_with_explanation_then_dropping_frees_space) :-
    initial(42,_{loadout:[emp]},W),prerun(W,N),view(N,P),
    \+has_action(P,"take:box"),sub_string(P.objective,_,_,_,"腾出"),!,
    seq(N,["drop:emp","end_turn","take:box"],V),compat_game:active_agent(V,A),memberchk(box-1,A.bag).

test(level_three_reinforcement_and_thermal_coverage_appear) :-
    initial(42,_{startAlarm:9},W),seq(W,["end_turn","end_turn","end_turn","end_turn","end_turn","end_turn"],V),
    V.alarm=:=15,compat_security:security_unit(V.sec,reserve,north,0).

test(drone_sighting_requires_its_pddl_transmission) :-
    initial(42,W),seq(W,["move:hub","move:pump"],Contact),
    Contact.alarm=:=1,Contact.sec.reported==none,
    perform(Contact,"end_turn",After,_),
    compat_security:security_last_steps(After.sec,Steps),memberchk(transmit(drone,pump),Steps).

rescue_setup(Seed,Missing,Rescuer,W) :-
    initial(Seed,_{mission:detention,captiveId:Missing,roster:[Rescuer]},W).

test(single_diver_recovers_detained_partner_and_both_escape) :-
    rescue_setup(42,qiao,lin,W),seq(W,["move:hub","move:gallery","move:north","cover",
      "end_turn","hack","rescue"],R),view(R,Known),
    compat_game:agent(R,qiao,Q),Q.ap=:=0,Q.bag==[],Q.stance==covered,R.rescued==true,
    \+has_action(Known,"rescue"),has_action(Known,"switch:qiao"),
    seq(R,["move:control","end_turn","switch:qiao","move:control","move:hub","move:pump",
      "move:south","switch:lin","move:hub","move:pump","move:south","extract",
      "end_turn","extract"],V),
    V.outcome==won, V.delivered==true,forall(member(A,V.agents),A.status==escaped).

test(detention_cannot_duplicate_or_recruit_someone_outside_campaign) :-
    \+initial(42,_{mission:detention,roster:[lin,qiao],captiveId:qiao},_),
    \+initial(42,_{mission:detention,roster:[lin],captiveId:lin},_),
    rescue_setup(42,lin,qiao,W), length(W.agents,1).

test(abandoning_detention_without_freeing_partner_is_retreat) :-
    rescue_setup(42,qiao,lin,W),seq(W,["move:hub","move:pump","move:south","extract"],V),
    V.outcome==retreated, V.rescued==false, V.delivered==false, length(V.agents,1).

test(seeded_stations_remain_connected_and_have_genuine_topological_variation) :-
    findall(E,(between(0,127,Seed),compat_game:station_edges(Seed,E)),All),
    sort(All,Layouts),length(Layouts,N),N>=10,
    forall(member(Edges,Layouts),
      (forall(compat_game:tile(R,_,_,_,_),compat_game:reachable(Edges,[dock],[],R)),
       findall(X,compat_game:connected(Edges,dock,X),Exits),length(Exits,K),K>=2)).

test(archive_firewall_requires_real_power_or_team_choice) :-
    initial(42,_{mission:archive,roster:[qiao]},A),
    seq(A,["move:hub","move:gallery","move:north","cover","end_turn"],At),
    view(At,V),\+has_action(V,"hack"),once(sub_string(V.objective,_,_,_,"电芯")),
    seq(At,["use_cell","hack","take:box"],N),N.power=:=2,
    seq(N,["end_turn","move:control","move:hub","move:pump","move:south",
           "end_turn","extract"],End),End.outcome==won,
    initial(42,_{mission:intel},I),compat_game:resolve_terminal(I,normal,3).
:- end_tests(compat_mission).

