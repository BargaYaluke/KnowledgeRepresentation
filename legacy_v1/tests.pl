:- use_module(adventure).
:- use_module(archive_planner).
:- use_module(library(readutil)).
:- begin_tests(archive).

% Public-command routes. Every action must count once; launch itself is free.
dock_pickup :- take(jammer), e, equalize(tank), e, take(black_box).
pump_pickup :- e, s, equalize(pump), e, n, take(black_box).
dock_return :- s, w, use(jammer), authorize, w, n, escape.

test(dock_clearance_route) :-
    start(42), dock_pickup, dock_return, outcome(won),
    adventure:dive(11,8,_,_), adventure:device(clearance), box_owners([diver]).

test(freight_diversion_changes_pickup_deadline_and_requires_a_real_repair) :-
    start(42), n, snapshot(Before), divert(medical), snapshot(Before),
    divert(freight), adventure:device(grid_offline),
    adventure:mission(recover,steps(Queue),freight_circuit_tripped),
    memberchk('restore-grid'(engineer,relay),Queue),
    assertion(\+ adventure:legal_action('restore-grid'(hauler,relay))),
    assertion(\+ adventure:legal_action('restore-grid'(engineer,supply))),
    with_output_to(string(Forecast),adventure:crew_forecast),
    assertion(sub_string(Forecast,_,_,_,"turn 10 at Archive")),
    snapshot(Latched), divert(medical), divert(freight), snapshot(Latched),
    with_output_to(string(Log),forall(between(1,10,_),wait)),
    assertion(sub_string(Log,_,_,_,"Team executed: restore-grid(engineer,relay)")),
    assertion(\+ adventure:device(grid_offline)), adventure:device(freight_diverted),
    outcome(box_lost), adventure:dive(12,2,_,_), box_owners([depot]).

test(upper_deck_freight_delay_buys_time_to_breathe_before_bell_run) :-
    start(42), n, divert(freight), e,
    adventure:dive(T,Air,Base,_), equalize(manifold), adventure:dive(Next,After,_,_),
    assertion(Next =:= T+1), assertion(After =:= Air-Base-2),
    assertion(adventure:carried(oxygen_tank)),
    use(oxygen_tank), e, s, take(black_box), s, take(oxygen_tank), s, w, escape,
    outcome(won), adventure:position(diver,bell), adventure:dive(12,4,_,_).

test(medical_capsule_needs_recorder_authorization_and_reserved_fuse) :-
    start(42), n, e, equalize(manifold), e, s, take(black_box), n,
    snapshot(Unpowered), escape, snapshot(Unpowered),
    use(oxygen_tank), w, w, divert(medical), adventure:device(medical_power),
    snapshot(Powered), divert(freight), snapshot(Powered), e, e,
    with_output_to(string(Report),escape),
    assertion(sub_string(Report,_,_,_,"Extraction: medical capsule.")),
    outcome(won), adventure:dive(13,5,_,_), adventure:position(diver,infirmary),
    assertion(\+ adventure:device(clearance)), assertion(\+ adventure:carried(oxygen_tank)).

test(upper_deck_service_ducts_are_diver_only_and_reset_on_restart) :-
    start(42), n, divert(freight),
    assertion(adventure:fact(link(dock,relay))),
    forall(adventure:service_duct(A,_,B),
           ( assertion(\+ adventure:fact(link(A,B))), assertion(\+ adventure:fact(link(B,A))) )),
    start(42), assertion(adventure:fact('grid-online')),
    assertion(\+ adventure:device(freight_diverted)), assertion(\+ adventure:device(medical_power)).

test(fast_bell_debrief_is_repeatable_and_does_not_award_a_rescue) :-
    start(42), pump_pickup, s,s,w,
    with_output_to(string(End),escape),
    snapshot(Frozen), with_output_to(string(Again),status), snapshot(Frozen),
    assertion(End == Again),
    forall(member(Detail, ["Extraction: rescue bell.", "Charged turns: 9 | Oxygen remaining: 1/20",
                           "Speed target met", "Recorder: delivered to the surface.", "stranded in the Trench"]),
           assertion(sub_string(End,_,_,_,Detail))).

test(tethering_alone_does_not_award_a_rescue) :-
    start(42), pump_pickup, s,s,use(oxygen_tank),take(oxygen_tank),rescue,
    forall(between(1,5,_),wait),outcome(oxygen_lost),
    with_output_to(string(End),status),
    assertion(sub_string(End,_,_,_,"below the surface")),
    assertion(sub_string(End,_,_,_,"tethered to your suit")),
    assertion(\+ sub_string(End,_,_,_,"SURVIVOR RECOVERED")),
    assertion(\+ sub_string(End,_,_,_,"Speed target met")).

test(old_rush_and_unapproved_launch) :-
    start(42), e, snapshot(Hub), e, snapshot(Hub),
    equalize(tank), e, take(black_box), w, w, snapshot(Dock), escape, snapshot(Dock),
    outcome(playing).

test(optimistic_eight_turn_shortcut_cannot_refill_a_clamped_rack) :-
    start(42), e, equalize(tank), e, take(black_box), s,
    snapshot(Before), take(oxygen_tank), snapshot(Before), s,
    snapshot(Outside), take(oxygen_tank), snapshot(Outside), w, escape,
    outcome(playing), assertion(\+ adventure:carried(oxygen_tank)).

test(bell_spends_reserved_tank_and_blocks_robot_route) :-
    start(42), pump_pickup, s, s,
    assertion(\+ adventure:fact(link(transfer,trench))),
    adventure:mission(chase(trench,clear),no_solution,_), w, escape,
    outcome(won), adventure:dive(9,1,_,_), assertion(\+ adventure:carried(oxygen_tank)).

test(field_change_of_exit_and_rack_override) :-
    start(18), dock_pickup, s, use(jammer), take(oxygen_tank),
    assertion(\+ adventure:device(rack_full)), s,w,escape,
    outcome(won), adventure:dive(10,1,_,_), assertion(\+ adventure:device(clearance)).

test(crew_rescue_changes_epilogue) :-
    start(9001), pump_pickup, s,s, rescue, snapshot(A),rescue,snapshot(A),w,
    with_output_to(string(End),escape), assertion(sub_string(End,_,_,_,"SURVIVOR RECOVERED")),
    outcome(won), adventure:dive(10,2,_,_).

test(suit_refill_and_single_shared_spare_make_rescue_possible) :-
    start(42), pump_pickup, s,s, use(oxygen_tank), take(oxygen_tank),
    assertion(\+ adventure:device(rack_full)),rescue,w,escape,
    outcome(won),adventure:device(crew_tethered),adventure:dive(12,2,_,_).

test(early_jam_expires_before_authorization) :-
    start(42),dock_pickup,s,use(jammer),w,snapshot(A),authorize,snapshot(A),
    assertion(\+ adventure:device(clearance)).

test(default_joint_plan_executes) :-
    start(42),
    with_output_to(string(Log), forall(between(1,8,_), wait)),
    outcome(box_lost),
    forall(member(Name, ["move(", "open-hatch(engineer", "collect-box(hauler", "deposit-box(hauler"]),
           assertion(sub_string(Log,_,_,_,Name))),
    box_owners([depot]).

test(forecasts_count_player_actions_and_follow_the_live_plan) :-
    with_output_to(string(Opening),start(42)),
    assertion(sub_string(Opening,_,_,_,"turn 6 at Archive (6 diver actions left")),
    e, snapshot(A),
    with_output_to(string(AtHub),(look,map,plan,status)), snapshot(A),
    assertion(sub_string(AtHub,_,_,_,"turn 6 at Archive (5 diver actions left")),
    assertion(sub_string(AtHub,_,_,_,"e to Archive (sealed)")),
    assertion(sub_string(AtHub,_,_,_,"!Archive")),
    equalize(tank),e,take(black_box),
    with_output_to(string(NewPlan),plan),
    assertion(\+ sub_string(NewPlan,_,_,_,"Pickup forecast")),
    assertion(sub_string(NewPlan,_,_,_,"chase")).

test(freight_in_transit_reports_delivery_until_terminal) :-
    start(42), forall(between(1,6,_),wait),
    with_output_to(string(Carrying),status),
    assertion(sub_string(Carrying,_,_,_,"Delivery forecast: turn 8 at Transfer (2 diver actions left")),
    wait,with_output_to(string(Last),look),
    assertion(sub_string(Last,_,_,_,"turn 8 at Transfer (1 diver action left")),
    wait,outcome(box_lost),with_output_to(string(Ended),(status,look,map,plan)),
    assertion(\+ sub_string(Ended,_,_,_,"Delivery forecast")).

% Each branch starts at the same public-command encounter, without an idle
% turn on the approach. Movement, pickup and interception are distinct steps.
meet_hauler_at_tray :-
    start(42), e, s, equalize(pump), e, n,
    adventure:dive(5,11,_,_), adventure:position(diver,archive),
    adventure:position(hauler,archive), adventure:mission(recover,
      steps(['collect-box'(hauler,archive)|_]),_), outcome(playing).

test(last_pickup_turn_and_robot_arrival_do_not_capture_on_contact) :-
    meet_hauler_at_tray, take(black_box), box_owners([diver]), outcome(playing),
    adventure:device(tracking), adventure:mission(_,steps([intercept(hauler,archive)|_]),_),
    s, adventure:position(hauler,transfer), outcome(playing),
    s, w, escape, outcome(won).

test(only_an_executed_intercept_captures_the_carrier) :-
    meet_hauler_at_tray, take(black_box), outcome(playing),
    wait, outcome(captured), adventure:dive(7,8,_,_).

test(walking_back_into_a_stationary_hauler_uses_your_escape_window) :-
    meet_hauler_at_tray, take(black_box), s, s,
    adventure:position(diver,trench), adventure:position(hauler,transfer),
    adventure:device(tracking), outcome(playing),
    n, outcome(captured), adventure:position(diver,transfer).

test(passing_the_pickup_window_changes_custody_without_capturing_diver) :-
    meet_hauler_at_tray, wait, box_owners([hauler]), outcome(playing),
    adventure:mission(recover,steps([move(hauler,archive,transfer)|_]),_).

% The extra turn spent packing a jammer puts the diver beside the empty Archive
% tray on turn 6 and beside the loaded hauler at Transfer on turn 7.
late_at_transfer :- take(jammer),e,s,equalize(pump),e,n,s.

test(last_chance_replaces_stale_delivery_then_allows_real_bell_escape) :-
    start(42), late_at_transfer, box_owners([hauler]),
    with_output_to(string(Last),status), assertion(sub_string(Last,_,_,_,"intercept_cargo.")),
    intercept_cargo, adventure:dive(8,6,_,_), box_owners([floor(transfer)]),
    assertion(\+ adventure:carried(jammer)),
    assertion(\+ adventure:legal_action('collect-box'(hauler,transfer))),
    assertion(\+ adventure:legal_action('deposit-box'(hauler,transfer))),
    adventure:mission(recover,steps(['reset-clamp'(engineer,transfer)|_]),invalid_step),
    take(black_box),box_owners([diver]),s,w,escape,outcome(won),adventure:dive(11,1,_,_).

test(ignoring_ejected_recorder_lets_two_robots_repair_reload_and_deliver) :-
    start(42),late_at_transfer,intercept_cargo,
    with_output_to(string(Repair),wait),
    assertion(sub_string(Repair,_,_,_,"Team executed: reset-clamp(engineer,transfer)")),
    wait,box_owners([hauler]),snapshot(Spent),intercept_cargo,snapshot(Spent),
    wait,outcome(box_lost),box_owners([depot]),
    start(42),late_at_transfer,intercept_cargo,box_owners([floor(transfer)]).

test(waiting_at_chute_without_manifest_cannot_skip_archive) :-
    start(42),take(jammer),s,e,e,wait,wait,wait,
    box_owners([hauler]),adventure:position(diver,transfer),adventure:position(hauler,transfer),
    snapshot(Untagged),intercept_cargo,snapshot(Untagged),wait,outcome(box_lost).

test(override_without_jammer_leaves_world_and_turn_unchanged) :-
    start(42),e,s,equalize(pump),e,n,wait,s,box_owners([hauler]),
    snapshot(NoTool),intercept_cargo,snapshot(NoTool),wait,outcome(box_lost).

test(retry_resumes_clamp_repair_without_charging_override_twice) :-
    start(42),late_at_transfer,getenv('CONDA_PREFIX',Prefix),
    setup_call_cleanup(unsetenv('CONDA_PREFIX'),
        (intercept_cargo,adventure:phase(pending(advance)),box_owners([floor(transfer)]),
         with_output_to(string(Paused),(plan,map,status)),
         assertion(\+ sub_string(Paused,_,_,_,"Delivery forecast"))),
        setenv('CONDA_PREFIX',Prefix)),
    retry,adventure:phase(ready),adventure:dive(8,6,_,_),box_owners([floor(transfer)]),
    take(black_box),s,w,escape,outcome(won).

test(jammer_blocks_two_team_turns_then_real_plan_captures) :-
    start(42), dock_pickup,
    with_output_to(string(Jam), (use(jammer),wait)),
    findall(X, sub_string(Jam,X,_,_,"holding position"), Hits), length(Hits,2),
    with_output_to(string(Recovery), (wait, wait, wait)),
    assertion(sub_string(Recovery,_,_,_,"activate-tracking(engineer,control)")),
    assertion(sub_string(Recovery,_,_,_,"intercept(hauler,archive)")),
    outcome(captured), box_owners([diver]).

test(drop_outside_archive_changes_goal_and_pickup_site) :-
    start(42), dock_pickup, w, drop(black_box),
    adventure:mission(recover,_,changed(chase(hub,clear),recover)),
    forall(between(1,3,_),wait), outcome(box_lost), box_owners([depot]).

test(pack_stacks_splits_and_consumes) :-
    start(42), s, take(oxygen_tank), take(oxygen_tank),
    with_output_to(string(Full),inventory), assertion(sub_string(Full,_,_,_,"Pack 6/6: [oxygen_tank-3")),
    drop(oxygen_tank), use(oxygen_tank),
    adventure:bag([oxygen_tank-1]), adventure:pile(supply,oxygen_tank,1),
    adventure:dive(5,17,_,_).

test(overweight_and_pointless_inputs_are_free) :-
    start(42), s,take(oxygen_tank),take(oxygen_tank),snapshot(Before),
    take(jammer), drop(black_box), use(black_box), take(_), go(_), go(up), escape,
    look, map, status, plan, inventory, instructions, retry,
    snapshot(After), assertion(After == Before), box_owners([floor(archive)]).

test(last_breath_and_frozen_ending) :-
    start(18), pump_pickup, s,s,w,escape,
    outcome(oxygen_lost), adventure:dive(9,0,_,_),
    snapshot(Before), wait, drop(black_box), escape, snapshot(After), assertion(After == Before).

test(same_surge_and_loadout_can_be_survived_by_venting_instead_of_diving) :-
    start(18), pump_pickup, s,
    with_output_to(string(Forecast),status), assertion(sub_string(Forecast,_,_,_,"[6,3,3]")),
    vent, adventure:mission(chase(transfer,jammed),no_solution,_),
    snapshot(Spent),vent,snapshot(Spent), assertion(\+ adventure:device(rack_full)),
    s,w,escape,outcome(won),adventure:dive(10,1,_,_).

test(restart_and_replay_identical) :-
    with_output_to(string(A),(start(42),dock_pickup,use(jammer),wait)),
    start(781), s, take(oxygen_tank),
    with_output_to(string(B),(start(42),dock_pickup,use(jammer),wait)),
    assertion(A == B), box_owners([diver]),
    findall(X,adventure:position(diver,X),[archive]), findall(O,outcome(O),[playing]).

test(seed_changes_pressure) :-
    start(42), costs(A), start(9001), costs(B), assertion(A \== B).

test(mutated_world_rejects_stale_plan_head) :-
    start(42),
    % Pretend the cached plan still places the hauler at the Archive.
    retractall(adventure:mission(_,_,_)),
    assertz(adventure:mission(recover,steps(['collect-box'(hauler,archive)]),dive_started)),
    wait, adventure:mission(recover,_,invalid_step),
    box_owners([floor(archive)]), adventure:dive(1,17,_,_).

test(stolen_box_cannot_be_collected_twice) :-
    start(42), dock_pickup, box_owners([diver]),
    assertion(\+ adventure:legal_action('collect-box'(hauler,archive))),
    assertion(\+ adventure:legal_action('open-hatch'(hauler,control,archive))),
    assertion(\+ adventure:legal_action(move(hauler,archive,dock))).

test(planner_failure_reserves_turn_and_retry_charges_once) :-
    start(42), take(jammer),e,equalize(tank),e, getenv('CONDA_PREFIX', Prefix),
    setup_call_cleanup(unsetenv('CONDA_PREFIX'),
        (take(black_box), adventure:phase(pending(advance)), snapshot(Reserved),
         w, use(jammer), retry, snapshot(Still), assertion(Reserved == Still)),
        setenv('CONDA_PREFIX',Prefix)),
    retry, adventure:phase(ready), adventure:dive(5,11,_,_), box_owners([diver]),
    dock_return,outcome(won).

test(startup_fault_can_resume_at_turn_zero) :-
    getenv('CONDA_PREFIX',Prefix),
    setup_call_cleanup(unsetenv('CONDA_PREFIX'),
        (start(42), wait, adventure:phase(pending(initial))),
        setenv('CONDA_PREFIX',Prefix)),
    retry, adventure:dive(0,18,_,_), adventure:mission(recover,steps([_|_]),dive_started).

test(reject_unknown_plan_syntax, [throws(error(planner_error(malformed_action(_)),_))]) :-
    archive_planner:parse_action("(teleport hauler dock)",_).

test(missing_output_is_not_no_solution, [throws(error(planner_error(missing_solution(_)),_))]) :-
    tmp_file_stream(text,Log,S), close(S), atom_concat(Log,'.missing',Absent),
    setup_call_cleanup(true, archive_planner:planner_result(exit(0),Absent,Log,_), delete_file(Log)).

costs([A,B,C,D]) :-
    adventure:dive(_,_,A,_),wait,adventure:dive(_,_,B,_),wait,
    adventure:dive(_,_,C,_),wait,adventure:dive(_,_,D,_).

box_owners(Owners) :-
    findall(P, (adventure:pile(R,black_box,1), P=floor(R)
               ; adventure:carried(black_box), P=diver
               ; adventure:device(cargo), P=hauler
               ; outcome(box_lost), P=depot), Owners).

snapshot(state(Turn,Positions,Piles,Bag,Devices,Jam,Plan,Phase,End)) :-
    findall(t(T,O,C,R),adventure:dive(T,O,C,R),Turn),
    findall(A-P,adventure:position(A,P),Positions),
    findall(p(P,I,N),adventure:pile(P,I,N),Piles),
    adventure:bag(Bag), findall(D,adventure:device(D),Devices),
    adventure:jam_until(Jam), findall(m(G,Q,Why),adventure:mission(G,Q,Why),Plan),
    adventure:phase(Phase), outcome(End).

:- end_tests(archive).
