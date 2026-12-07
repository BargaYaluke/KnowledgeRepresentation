:- encoding(utf8).
:- use_module('../../src/heist_security').
:- use_module('../../src/planner/heist_planner').
:- begin_tests(heist_security).

% Focused 4-sector training station so every ground action can be inspected.
% Each first solve uses the real external Pyperplan executable.
layout(spec([dock-hub,hub-pump,pump-gallery],[dock,hub,pump],[pump,gallery])).
start(Spec,S) :- layout(Spec),security_initial(42,Spec,S).
paid(A,U) :- A\=intercept(_,_),arg(1,A,U).
only_paid(S,U,K) :- findall(A,(member(A,S.steps),paid(A,U)),Steps),length(Steps,K).

test(patrol_officer_two_distinct_paid_steps_and_drone_one) :-
    start(Sp,S),security_phase(Sp,S,[],0,N,[],_),only_paid(N,guard,2),only_paid(N,drone,1),
    security_unit(N,guard,pump,0),security_unit(N,drone,gallery,0).

test(no_magic_location_of_unseen_remote_player) :-
    start(Sp,S),security_phase(Sp,S,[],0,A,[],_),
    security_phase(Sp,S,[contact(lin,gallery,covered)],0,B,[],_),A==B.

test(report_precedes_hunt_and_second_step_is_immediately_lethal) :-
    start(Sp,S),Cs=[contact(qiao,pump,open)],
    security_preview(Sp,S,Cs,0,investigate,steps(Plan)),
    Plan=[transmit(drone,pump)|_],memberchk(inspect(guard,pump),Plan),
    security_phase(Sp,S,Cs,0,N,[qiao],_),
    N.steps==[transmit(drone,pump),respond(guard,dock,hub,pump),respond(guard,hub,pump,pump),intercept(guard,pump)],
    N.hits==[hit(qiao,pump,guard)],N.mode==intercept.

test(first_step_crossing_intercepts_even_if_guard_leaves_on_second) :-
    start(Sp,S),security_phase(Sp,S,[contact(lin,hub,open)],0,N,[lin],_),
    append(_,[move(guard,dock,hub),intercept(guard,hub),move(guard,hub,pump)|_],N.steps),!,
    security_unit(N,guard,pump,0),N.hits==[hit(lin,hub,guard)].

test(checks_all_exposed_divers_once_with_same_officer) :-
    start(Sp,S),Cs=[contact(lin,hub,open),contact(qiao,hub,open)],
    security_phase(Sp,S,Cs,0,N,[lin,qiao],_),sort(N.hits,[hit(lin,hub,guard),hit(qiao,hub,guard)]),
    findall(A,(member(A,N.steps),A=intercept(guard,hub)),[intercept(guard,hub)]).

test(live_player_reaction_requires_online_co_located_officer_and_detection) :-
    start(Sp,S),security_contact(S,lin,dock,open,true),security_contact(S,lin,hub,open,false),
    security_contact(S,lin,dock,covered,false),security_contact(S,qiao,pump,open,false),
    security_valid_action(Sp,S,[contact(lin,dock,open)],0,intercept(guard,dock)),
    \+security_valid_action(Sp,S,[contact(lin,dock,covered)],0,intercept(guard,dock)),
    security_disable(S,guard,2,N),security_contact(N,lin,dock,open,false).

test(optional_any_contact_protocol_including_patrol_step) :-
    start(Sp,S),Strict=S.put(contactRule,any),
    security_contact(Strict,lin,dock,covered,true),
    security_phase(Sp,Strict,[contact(lin,hub,covered)],0,_,[lin],_).

test(covered_diver_survives_both_passes_and_optical_scan) :-
    start(Sp,S),security_phase(Sp,S,[contact(lin,hub,covered),contact(qiao,pump,covered)],1,N,[],_),
    N.mode==patrol,N.reported==none,\+memberchk(intercept(_,_),N.steps).

test(thermal_sweep_reports_location_but_does_not_authorize_contact) :-
    start(Sp,S),security_phase(Sp,S,[contact(qiao,pump,covered)],3,N,[],_),
    memberchk(sweep(drone,pump),N.steps),memberchk(respond(guard,hub,pump,pump),N.steps),
    N.reported==pump,\+memberchk(intercept(_,_),N.steps).

test(camera_or_radio_report_does_not_track_someone_who_leaves) :-
    start(Sp,S),security_disable(S,drone,3,Off),security_report(Off,lin,pump,R),
    security_phase(Sp,R,[contact(lin,gallery,covered)],0,N,[],_),N.reported==pump,
    security_phase(Sp,N,[contact(lin,gallery,covered)],0,A,[],_),
    memberchk(inspect(guard,pump),A.steps),A.reported==none.

test(emp_ticks_once_per_phase_and_waking_exposed_contact_is_lethal) :-
    start(Sp,S),security_disable(S,guard,2,Off),
    security_phase(Sp,Off,[contact(lin,dock,open)],0,N,[],_),security_unit(N,guard,dock,1),
    security_phase(Sp,N,[contact(lin,dock,open)],0,Awake,[lin],_),
    security_unit(Awake,guard,dock,0),only_paid(Awake,guard,0),memberchk(intercept(guard,dock),Awake.steps).

% An interception on the first leg immediately closes the corridor the
% original route was going to use for its second movement point.
close_hub_pump(_,spec(Edges,G,D),Contacts,spec(New,G,D),Contacts) :-
    selectchk(hub-pump,Edges,New).
test(midphase_lockdown_replaces_stale_graph_before_next_paid_action) :-
    start(Sp,S),security_phase(Sp,S,[contact(lin,hub,open)],0,
        close_hub_pump,N,[lin],_),
    security_unit(N,guard,hub,0),\+memberchk(move(guard,hub,pump),N.steps),
    memberchk(intercept(guard,hub),N.steps),N.agenda=cache(_,no_solution).

test(stale_plan_is_repaired_against_current_edges) :-
    start(Sp,S),Old=cache([at(drone,gallery),at(guard,hub)],steps([move(guard,pump,dock)])),
    security_phase(Sp,S.put(agenda,Old),[],0,N,[],_),memberchk(move(guard,dock,hub),N.steps),
    \+memberchk(move(guard,pump,dock),N.steps).

test(disconnected_goal_yields_honest_no_solution) :-
    Sp=spec([dock-hub,pump-gallery],[dock,pump],[gallery,hub]),security_initial(42,Sp,S),
    security_phase(Sp,S,[],0,N,[],Lines),N.steps==[],N.agenda=cache(_,no_solution),
    member(Line,Lines),sub_string(Line,_,_,_,"没有可行路线"),!.

test(disconnected_guard_does_not_idle_a_drone_on_the_other_side) :-
    Sp=spec([dock-hub,pump-gallery],[dock,pump],[gallery,pump]),security_initial(42,Sp,S),
    security_phase(Sp,S,[],0,N,[],_),N.steps==[move(drone,gallery,pump)],
    security_unit(N,guard,dock,0),N.agenda=cache(_,no_solution).

test(report_about_isolated_room_still_declares_its_pddl_object) :-
    start(Sp,S),security_report(S,lin,sealed_locker,Reported),
    security_phase(Sp,Reported,[],0,N,[],_),N.steps==[move(drone,pump,gallery)],
    N.agenda=cache(_,no_solution).

test(planner_outage_is_distinct_from_no_solution_and_retry_is_atomic) :-
    start(Sp,S),getenv('CONDA_PREFIX',Prefix),
    setup_call_cleanup(unsetenv('CONDA_PREFIX'),
      catch(security_phase(Sp,S,[],0,_,_,_),error(planner_error(_),_),Failed=yes),
      setenv('CONDA_PREFIX',Prefix)),Failed==yes,
    security_phase(Sp,S,[],0,N,[],_),only_paid(N,guard,2).

test(a_fogged_patrol_does_not_reveal_its_destination) :-
    start(Sp,S),security_phase(Sp,S,[],0,N,[],_),security_public_logs(S,N,[dock],[L]),
    sub_string(L,_,_,_,"离开对接舱"),\+sub_string(L,_,_,_,"中央枢纽"),!.

test(reserve_starts_in_a_vacant_room_and_has_no_action_on_arrival) :-
    start(Sp,S),security_phase(Sp,S,[contact(qiao,dock,covered)],3,N,[],_),
    security_unit(N,reserve,R,0),R\==dock,only_paid(N,reserve,0),
    security_phase(Sp,N,[],3,Q,[],_),only_paid(Q,reserve,2),only_paid(Q,guard,2).

test(player_phase_second_officer_is_also_lethal) :-
    start(Sp,S),security_phase(Sp,S,[],3,N,[],_),security_unit(N,reserve,R,0),
    security_unit(N,guard,G,0),R\==G,security_contacts(N,[contact(lin,R,open)],[hit(lin,R,reserve)]),
    security_disable(N,reserve,2,Off),security_contact(Off,lin,R,open,false).

:- end_tests(heist_security).

