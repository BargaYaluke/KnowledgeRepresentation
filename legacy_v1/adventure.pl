:- module(adventure, [start/0, start/1, instructions/0, look/0, map/0, status/0,
    inventory/0, plan/0, n/0, s/0, e/0, w/0, go/1, take/1, drop/1, use/1,
    equalize/1, divert/1, authorize/0, vent/0, rescue/0, intercept_cargo/0, wait/0, escape/0, retry/0, outcome/1]).
:- use_module(archive_planner).
:- use_module(library(lists)).
:- use_module(library(apply)).
:- use_module(library(random)).
:- use_module(library(error)).
:- use_module(library(intercept), [send_silent_signal/1]).

:- dynamic position/2, pile/3, bag/1, dive/4, device/1, jam_until/1,
           mission/3, phase/1, outcome/1.
% dive(Turn, Oxygen, NextOxygenCost, RandomState).
% mission(GoalSignature, steps(Actions) | no_solution, LastPlanningReason).

room(dock,    'Dock',     'The sub will launch with the recorder and a departure clearance from Control. The jammer hook is beside the lock.').
room(hub,     'Hub',      'Arrows on the deck point east to the Archive. The diver lock is hand-operated.').
room(archive, 'Archive',  'Blue lamps mark the manual records tray. Robots must use its powered loading hatch.').
room(supply,  'Supply',   'Emergency oxygen and signal jammers sit beside the repair bench.').
room(control, 'Control',  'Two panels share a desk: the Archive pressure pump and the Dock manifest terminal. The engineer works here too.').
room(transfer,'Transfer', 'A dispatch chute feeds the deep-water freight line. A deposited recorder is gone for good.').
room(trench,  'Trench',   'The guide rope runs west to the rescue bell. The freight robots cannot leave the hull.').
room(bell,    'Bell',     'The rescue bell needs one full oxygen_tank for lift. Carry it and the recorder, then type escape.').
room(relay, 'Relay', 'Trip freight now to buy time, or save the only fuse. Return with the recorder to authenticate and power the infirmary capsule.').
room(manifold, 'Manifold', 'Opening the Archive lock here vents two extra suit oxygen. The tank in your pack stays full.').
room(infirmary, 'Infirmary', 'A medical capsule with an attendant seat and a stretcher waits above the Archive. Authenticate the recorder at the Relay to power its launch circuit.').

% One geometric description drives exits, map drawing and PDDL links.
corridor(dock,    e, hub).
corridor(hub,     e, archive).
corridor(supply,  e, control).
corridor(control, e, transfer).
corridor(dock,    s, supply).
corridor(hub,     s, control).
corridor(archive, s, transfer).
corridor(relay, s, dock).
reverse_dir(w,e). reverse_dir(n,s).
station_path(A,D,B) :- corridor(A,D,B).
station_path(A,D,B) :- reverse_dir(D,F), corridor(B,F,A).
% Human-sized service ducts across the upper deck bypass robot corridors.
service_duct(relay,e,manifold).
service_duct(manifold,e,infirmary).
service_duct(manifold,s,hub).
service_duct(infirmary,s,archive).
% Outside the pressure hull only the diver can follow the guide rope.
path(A,D,B) :- station_path(A,D,B).
path(transfer,s,trench).
path(trench,n,transfer).
path(trench,w,bell).
path(bell,e,trench).
path(A,D,B) :- service_duct(A,D,B).
path(A,D,B) :- reverse_dir(D,F), service_duct(B,F,A).

item(black_box, 4).
item(oxygen_tank, 2).
item(jammer, 1).
capacity(6).

start :- random_between(0, 4294967295, Seed), start(Seed).
start(Seed) :-
    must_be(integer, Seed),
    transaction(reset_dive(Seed)),
    format('~nABYSS ARCHIVE  |  Dive seed ~d~n', [Seed]),
    writeln('Recover the black_box. The Archive diver lock is under pressure.'),
    writeln('You act first. After each paid action, the engineering team takes one step.'),
    writeln('You have one tank. Spend it at the Hub, or visit the Control pump to keep it.'),
    writeln('Return by sub (jammer + Control clearance) or by rescue bell (full tank + flooded Trench).'),
    writeln('North of Dock, the Relay can delay freight or power a third exit at the Infirmary. Choose once.'),
    writeln('Optional goals: bring out the Trench technician or launch within 9 charged turns.'),
    writeln('Move with n. s. e. w.   Free queries: map. status. plan.   All commands: instructions.'),
    guarded_planning(initial), once(look).

reset_dive(Seed) :-
    retractall(position(_,_)), retractall(pile(_,_,_)), retractall(bag(_)),
    retractall(dive(_,_,_,_)), retractall(device(_)), retractall(jam_until(_)),
    retractall(mission(_,_,_)), retractall(phase(_)), retractall(outcome(_)),
    assertz(position(diver,dock)), assertz(position(engineer,supply)),
    assertz(position(hauler,supply)), assertz(pile(archive,black_box,1)),
    assertz(pile(supply,oxygen_tank,2)), assertz(pile(supply,jammer,2)),
    assertz(pile(dock,jammer,1)), assertz(device(rack_full)),
    assertz(bag([oxygen_tank-1])), assertz(jam_until(0)),
    forecast(Seed, R, Cost), assertz(dive(0,18,Cost,R)),
    assertz(outcome(playing)), assertz(phase(ready)).

% Keep the weather sequence local to this dive. Querying the UI consumes no draws.
forecast(R0, R, Cost) :-
    R is (1664525*R0 + 1013904223) mod 4294967296,
    ( R >> 30 =:= 0 -> Cost = 2 ; Cost = 1 ).

instructions :-
    writeln('MISSION  Open the diver lock, recover the recorder, choose your way to the surface.'),
    writeln('equalize(tank).   Hub: spend one tank on the Archive lock.'),
    writeln('equalize(pump).   Control: open that same lock using station power; keep your tank.'),
    writeln('equalize(manifold). Upper deck: spend 2 extra suit oxygen to open the lock and keep your tank.'),
    writeln('divert(freight).  Relay: trip the freight circuit; the engineer must come here to restore pickup and delivery.'),
    writeln('divert(medical).  Relay: present the recorder to power the infirmary capsule, then carry it there to escape. One fuse per dive.'),
    writeln('authorize.        Control: jam the scan with the box to clear the Dock and draw 5 oxygen.'),
    writeln('vent.             Transfer: dump the released spare cylinder to hide for one turn and ride a later tide.'),
    writeln('rescue.           Trench: give 2 suit oxygen plus one turn to tether the technician for extraction.'),
    writeln('n.  s.  e.  w.  or go(e).    Move one room.'),
    writeln('take(Item).  drop(Item).     Transfer one unit between floor and pack.'),
    writeln('use(oxygen_tank).            Restore 6 oxygen, up to 20, before turn cost.'),
    writeln('use(jammer).                 Block tracking for this and the next robot turn.'),
    writeln('intercept_cargo.    At Transfer, spend a jammer to eject the recorder from the loaded hauler.'),
    writeln('                    Enter Archive for its manifest code first. You get one override per dive.'),
    writeln('escape. Dock: clearance. Bell: full tank. Infirmary: medical power. All require the recorder.'),
    writeln('wait.    Pass one turn. Trench entry costs 3 oxygen in calm water or 6 in a surge.'),
    writeln('look.  map.  inventory.  status.  plan.    Free instruments.'),
    writeln('start.  start(42).           New dive, random or repeatable.'),
    writeln('retry.                       Resume a pending planner request after a fault.'),
    writeln('halt.                        Exit SWI-Prolog.').

look :-
    ( position(diver,P) ->
        room(P,Label,Story), format('~n[~w] ~w~n', [Label,Story]),
        local_details(P),
        instruments
    ; before_start ).

local_details(P) :-
    findall(Text, (path(P,D,Q), exit_label(D,Q,Text)), Exits),
    atomics_to_string(Exits, ', ', ExitText), format('Exits: ~s~n', [ExitText]),
    findall(I-N, pile(P,I,N), Objects), format('On the floor: ~w~n', [Objects]),
    findall(R, (robot(R), position(R,P)), Robots), format('Robots here: ~w~n', [Robots]),
    local_advice(P).

exit_label(D,Q,Text) :-
    room(Q,Name,_),
    ( Q == archive, \+ device(diver_lock) -> Suffix=' (sealed)' ; Suffix='' ),
    format(string(Text),'~w to ~w~w',[D,Name,Suffix]).

local_advice(hub) :- \+ device(diver_lock), !,
    writeln('Archive sealed. equalize(tank). here spends a tank; south in Control, equalize(pump). saves it.').
local_advice(control) :- !,
    (device(diver_lock) -> true ; writeln('Pump ready: equalize(pump). opens the diver lock.')),
    writeln('Dock terminal: bring the black_box, use(jammer). then authorize. The service line supplies 5 oxygen.').
local_advice(transfer) :- !,
    writeln('Bell route: south into the Trench, then west. A full tank weighs 2 beside the recorder (4).'),
    rack_advice,
    (device(rack_full),rack_released -> writeln('Or vent. that same spare for one turn of bubble cover. Compare the tide costs.') ; true).
local_advice(trench) :- !,
    rack_advice,
    ( device(crew_tethered) -> true
    ; dive(_,O,C,_), Cost is C+2,
      format('The technician holds out a torn hose. rescue. needs ~d oxygen this turn; you have ~d before the swim west.~n',[Cost,O]) ).
local_advice(archive) :- !,
    (device(manifest_read) -> writeln('Freight manifest copied to your suit. It identifies the recorder aboard the hauler.') ; true),
    (pile(archive,black_box,_) -> writeln('The recorder is in the tray. take(black_box). needs 4 pack units.')
    ; carried(black_box) -> writeln('Extraction: via Control for the Dock, or south through Transfer to the Bell.')
    ; true).
local_advice(relay) :- !,
    ( device(medical_power) -> writeln('Relay latched to medical. Escape at the Infirmary with the recorder.')
    ; device(freight_diverted) -> writeln('Relay fuse spent. Inspect plan. for the freight crew response.')
    ; writeln('One fuse: divert(freight). calls the engineer here. Save it and return with the recorder for divert(medical). Both cost a turn.') ).
local_advice(_).

rack_advice :-
    ( \+ device(rack_full) -> writeln('The shared Transfer/Trench cylinder rack is empty.')
    ; rack_released -> writeln('Through-hull rack: one full spare. take(oxygen_tank). from either side. A carried tank can refill your suit.')
    ; writeln('Spare cylinder clamped. The engineer releases it with the freight hatch; a jammer overrides the clamp.') ).

instruments :-
    dive(T,O,C,_), format('Turn ~d | Oxygen ~d/20 | Next base oxygen cost ~d', [T,O,C]),
    ( C =:= 2 -> writeln(' (pressure surge forecast).') ; writeln(' (stable).') ),
    ( position(diver,P), path(P,_,trench) ->
      flood_forecast(Costs), format('Trench entry now and next two turns: ~w oxygen. Each turn spent here costs its base oxygen.~n',[Costs])
    ; true ),
    crew_forecast,
    ( outcome(playing), phase(ready), mission(_,steps([intercept(hauler,Here)|_]),_), position(diver,Here) ->
      writeln('Lock warning: the hauler can intercept here next turn. Move or jam before stopping.')
    ; true ).

% The diver acts before the next queued step, including on the forecast turn.
crew_forecast :-
    ( outcome(playing), phase(ready), mission(_,steps(Steps),_) ->
      dive(T,_,_,_),
      ( nth1(N,Steps,'collect-box'(hauler,P)) ->
        At is T+N, room(P,Room,_), action_suffix(N,Suffix),
        format('Pickup forecast: turn ~d at ~w (~d diver action~w left, including pickup).~n',[At,Room,N,Suffix]),
        ( device(override_spent), pile(transfer,black_box,1) ->
          writeln('Recorder on the Transfer tray. Make 4 pack units available and take(black_box). before the hauler.')
        ; true )
      ; device(cargo), nth1(N,Steps,'deposit-box'(hauler,P)) ->
        At is T+N, room(P,Room,_), position(hauler,Current), room(Current,Here,_), action_suffix(N,Suffix),
        format('Hauler carrying recorder in ~w. Delivery forecast: turn ~d at ~w (~d diver action~w left).~n',
               [Here,At,Room,N,Suffix]), cargo_recovery_hint(N)
      ; true )
    ; true ).

action_suffix(1,'') :- !.
action_suffix(_,s).

cargo_recovery_hint(ActionsLeft) :-
    ( device(override_spent) -> writeln('Manual cargo override already spent this dive.')
    ; ActionsLeft =:= 1, \+ position(diver,transfer) ->
      writeln('Too late to reach the chute and operate the override: each needs a separate action.')
    ; ActionsLeft =:= 1, \+ device(manifest_read) ->
      writeln('Last freight action: the override needs the manifest from the Archive. There is no time to fetch it.')
    ; ActionsLeft =:= 1, \+ carried(jammer) ->
      writeln('Last freight action: the override needs a packed jammer. There is no time to fetch one.')
    ; \+ device(manifest_read) -> writeln('Manual override needs the Archive manifest code and a jammer. Enter Archive to read the code.')
    ; \+ carried(jammer) -> writeln('Manifest code on file. The manual override also needs a jammer in your pack.')
    ; position(diver,transfer), position(hauler,transfer) ->
      writeln('Last freight stop: intercept_cargo. now spends one jammer to eject the recorder. You act first.')
    ; writeln('Manifest code and jammer ready. Meet the loaded hauler at Transfer before delivery and use intercept_cargo.') ).

status :- outcome(End), End \== playing, !, announce(End).
status :-
    ( outcome(S) -> instruments, format('Mission: ~w~n', [S]),
      flood_forecast(FloodCosts),
      format('Trench entry forecast, this turn and next two: ~w oxygen.~n',[FloodCosts]),
      (device(crew_tethered) -> writeln('Technician tethered to your suit.') ; writeln('Trench distress beacon active.')),
      (device(diver_lock) -> writeln('Archive diver lock open.') ; writeln('Archive sealed: Hub tank or Control pump.')),
      (device(clearance) -> writeln('Dock clearance filed.') ; writeln('Dock needs Control clearance. Bell needs a full tank.')),
      (device(medical_power) -> writeln('Medical capsule powered and ready in Infirmary.') ; true),
      (device(grid_offline) -> writeln('Freight interlock tripped. Engineer must restore it in Relay.') ; true),
      dive(T,_,_,_), jam_until(J), Left is max(0,J-T),
      format('Future jammed turns: ~d | ', [Left]),
      ( device(tracking) -> writeln('Tracking online.') ; writeln('Tracking offline.') ),
      phase(P), format('Turn stage: ~w~n', [P])
    ; before_start ).

inventory :-
    ( bag(B) -> weight(B,W), capacity(C), format('Pack ~d/~d: ~w~n', [W,C,B])
    ; before_start ).
weight(B,W) :- findall(M, (member(I-N,B), item(I,Unit), M is Unit*N), Masses), sum_list(Masses,W).

map :-
    ( position(diver,_) ->
      map_row(relay,manifold,infirmary), map_bridges([relay,manifold,infirmary]),
      map_row(dock,hub,archive), map_bridges([dock,hub,archive]), map_row(supply,control,transfer),
      writeln('                                             :'), tab(19), map_cell(bell), write('...'), map_cell(trench), nl,
      writeln('D diver   E engineer   H hauler   ! sealed diver entrance'),
      writeln('Robots can reach Relay from Dock. All other upper-deck ducts and the exterior rope are diver-only.'),
      ( device(diver_lock) -> writeln('Archive diver lock: open.') ; writeln('Archive diver lock: sealed (Hub tank / Control pump / upper Manifold).') ),
      ( device(hatch) -> State = open ; State = closed ),
      format('Archive loading hatch: ~w (robot pickup only).~n',[State]), crew_forecast
    ; before_start ).
map_row(A,B,C) :-
    map_cell(A), map_link(A,B), map_cell(B), map_link(B,C), map_cell(C), nl.
map_cell(P) :-
    room(P,Name,_), actor_mark(diver,P,'D',D), actor_mark(engineer,P,'E',E), actor_mark(hauler,P,'H',H),
    ( P == archive, \+ device(diver_lock) -> Lock='!' ; Lock=' ' ),
    format(string(Cell), '[~w~w~w ~w~w~t~15|]', [D,E,H,Lock,Name]), write(Cell).
actor_mark(A,P,Symbol,Mark) :- (position(A,P) -> Mark=Symbol ; Mark=' ').
map_link(A,B) :- (path(A,e,B) -> write('---') ; write('   ')).
map_bridges(Rooms) :-
    forall(member(P,Rooms), (path(P,s,_) -> write('       |           ') ; tab(19))), nl.

plan :-
    ( phase(pending(Stage)) ->
      format('Planner paused at ~w. Type retry. after repair.~n', [Stage])
    ; mission(Sig,Result,Why) ->
      ( outcome(playing) -> true ; writeln('Dive complete. Final planning record:') ),
      format('Team objective: ~w | Last plan: ~w~n', [Sig,Why]),
      ( Result = steps(Actions) ->
        ( Actions=[Next|_], outcome(playing) -> crew_forecast, service_forecast(Actions),
          ( describe_next_step(Next) -> true ; format('Next planned action: ~w.~n',[Next]) )
        ; true ),
        format('Remaining team actions: ~w~n', [Actions])
      ; writeln('No solution in this snapshot. The team stands by.') )
    ; writeln('No plan available yet.') ).

describe_next_step(move(R,_,P)) :- room(P,Room,_), format('Next step: ~w moves to ~w.~n',[R,Room]).
describe_next_step('open-hatch'(_,_,_)) :- writeln('Next step: engineer releases the loading hatch and spare cylinder.').
describe_next_step('collect-box'(_,_)) :- writeln('Next step: hauler picks up the recorder. You act first.').
describe_next_step('deposit-box'(_,_)) :- writeln('Next step: hauler sends the recorder down the freight chute.').
describe_next_step('activate-tracking'(_,_)) :- writeln('Next step: engineer switches on the tracking array.').
describe_next_step('reset-clamp'(_,_)) :- writeln('Next step: engineer repairs the hauler clamp for another pickup.').
describe_next_step('restore-grid'(_,_)) :- writeln('Next step: engineer restores the freight circuit at Relay.').
describe_next_step(intercept(_,_)) :- writeln('Next step: hauler attempts to capture the diver.').

service_forecast(Steps) :-
    ( nth1(N,Steps,Service), service_effect(Service,Effect), N > 1 ->
      dive(T,_,_,_), At is T+N, format('Engineering forecast: turn ~d, ~w.~n',[At,Effect])
    ; true ).
service_effect('open-hatch'(_,_,_), 'engineer releases the loading hatch and spare cylinder').
service_effect('activate-tracking'(_,_), 'engineer activates tracking for the hauler').
service_effect('reset-clamp'(_,_), 'engineer restores the hauler clamp at Transfer').
service_effect('restore-grid'(_,_), 'engineer restores the freight circuit in Relay').

before_start :- writeln('Type start. to begin a dive.').
n :- go(n).
s :- go(s).
e :- go(e).
w :- go(w).
go(D) :- command(go(D)).
take(I) :- command(take(I)).
drop(I) :- command(drop(I)).
use(I) :- command(use(I)).
equalize(Method) :- command(equalize(Method)).
divert(Circuit) :- command(divert(Circuit)).
authorize :- command(authorize).
vent :- command(vent).
rescue :- command(rescue).
intercept_cargo :- command(intercept_cargo).
wait :- command(wait).
escape :- command(escape).

command(C) :-
    ( \+ outcome(_) -> before_start
    ; \+ outcome(playing) -> writeln('Dive complete. Type start. for a new dive.')
    ; phase(pending(_)) -> writeln('Planner paused. Resolve the diagnostic, then type retry.')
    ; \+ ground(C) -> writeln('Name a specific item or direction.')
    ; once(transaction(player_action(C))) -> finish_turn(C)
    ; rejection(C,Message), writeln(Message) ), !.

player_action(go(D)) :-
    position(diver,P), path(P,D,Q),
    ( Q == archive -> device(diver_lock), switch_on(manifest_read) ; true ),
    relocate(diver,P,Q).
player_action(equalize(tank)) :-
    position(diver,hub), \+ device(diver_lock), carried(oxygen_tank),
    change_bag(oxygen_tank,-1), switch_on(diver_lock).
player_action(equalize(pump)) :-
    position(diver,control), \+ device(diver_lock), switch_on(diver_lock).
player_action(equalize(manifold)) :-
    position(diver,manifold), \+ device(diver_lock), dive(_,Oxygen,Base,_),
    Oxygen > Base+2, switch_on(diver_lock).
player_action(divert(Circuit)) :-
    position(diver,relay), \+ device(medical_power), \+ device(freight_diverted),
    divert_power(Circuit).
player_action(authorize) :-
    position(diver,control), carried(black_box), \+ device(clearance),
    next_scan_jammed, switch_on(clearance), restore_air(5).
player_action(vent) :-
    position(diver,transfer), rack_released, retract(device(rack_full)), mask_signal(1).
% Eject to the tray: the diver can free a pack slot before attempting pickup.
player_action(intercept_cargo) :-
    position(diver,transfer), position(hauler,transfer), device(manifest_read),
    carried(jammer), \+ device(override_spent), retract(device(cargo)),
    change_bag(jammer,-1), assertz(pile(transfer,black_box,1)),
    switch_on(override_spent), switch_on(clamp_tripped).
player_action(rescue) :-
    position(diver,trench), \+ device(crew_tethered),
    dive(_,O,Base,_), O > Base+2, switch_on(crew_tethered).
player_action(take(I)) :-
    position(diver,P), bag(B), item(I,U), weight(B,W), capacity(C), W+U =< C,
    lift_item(P,I), change_bag(I,1).
player_action(drop(I)) :-
    carried(I), position(diver,P), change_bag(I,-1),
    ( pile(P,I,N) -> true ; N=0 ), change_pile(P,I,N,1).
player_action(use(oxygen_tank)) :-
    carried(oxygen_tank), dive(_,O,_,_), O < 20, change_bag(oxygen_tank,-1), restore_air(6).
player_action(use(jammer)) :-
    carried(jammer), change_bag(jammer,-1), mask_signal(2).
player_action(wait).
player_action(escape) :- carried(black_box), position(diver,Exit), launch(Exit), end_game(won).
launch(dock) :- device(clearance).
launch(bell) :- carried(oxygen_tank), change_bag(oxygen_tank,-1).
launch(infirmary) :- device(medical_power).

divert_power(medical) :- carried(black_box), switch_on(medical_power).
divert_power(freight) :- switch_on(freight_diverted), switch_on(grid_offline).

next_scan_jammed :- dive(T,_,_,_), jam_until(Last), T < Last.
mask_signal(Duration) :-
    dive(T,_,_,_), retract(jam_until(Previous)), Until is max(Previous,T+Duration),
    assertz(jam_until(Until)), retractall(device(tracking)).
rack_released :- device(hatch), !.
rack_released :- next_scan_jammed.

rack_side(transfer).
rack_side(trench).

lift_item(P,I) :- pile(P,I,N), !, change_pile(P,I,N,-1).
lift_item(P,oxygen_tank) :- rack_side(P), rack_released, retract(device(rack_full)).

rejection(take(oxygen_tank), Message) :-
    position(diver,P), rack_side(P), device(rack_full), \+ pile(P,oxygen_tank,_), !,
    ( rack_released -> Message='Pack too heavy for the spare cylinder.'
    ; Message='Freight rack latched. Jam it or check plan. for the engineer opening the hatch.' ).
rejection(take(I), 'Pack too heavy. Check inventory. or drop an item.') :-
    position(diver,P), pile(P,I,_), !.
rejection(take(black_box), 'The hauler has the recorder. Type status. for the delivery deadline and recovery options.') :-
    device(cargo), !.
rejection(take(_), 'That item is not on the floor here.').
rejection(drop(_), 'You do not carry that item.').
rejection(go(D), 'Archive diver lock sealed. Use the Hub tank, Control pump or upper Manifold.') :-
    position(diver,P), path(P,D,archive), \+ device(diver_lock), !.
rejection(go(_), 'No exit in that direction. Type look. for exits.').
rejection(equalize(_), 'Archive diver lock already open.') :- device(diver_lock), !.
rejection(equalize(_), 'Use a tank at Hub, the pump at Control, or the upper Manifold with two spare suit oxygen beyond this turn.').
rejection(divert(_), 'The Relay fuse has latched. Its circuit cannot be switched again.') :-
    (device(medical_power) ; device(freight_diverted)), !.
rejection(divert(medical), 'At the Relay, present the recorder to power the Infirmary capsule.').
rejection(divert(_), 'Use the freight or medical circuit at the Relay.').
rejection(authorize, 'Dock clearance is already on file.') :- device(clearance), !.
rejection(authorize, 'At Control with the recorder, use(jammer). then authorize. before the next scan.').
rejection(intercept_cargo, 'The one-shot freight override has already fired.') :- device(override_spent), !.
rejection(intercept_cargo, 'Enter the Archive through the diver lock to read the freight manifest.') :-
    \+ device(manifest_read), !.
rejection(intercept_cargo, 'Fit a jammer to the override. Check inventory.') :- \+ carried(jammer), !.
rejection(intercept_cargo, 'Meet the loaded hauler at Transfer before it deposits the recorder.').
rejection(vent, 'Use the released spare cylinder at Transfer. A spent or empty rack cannot make bubble cover.').
rejection(rescue, 'The technician is already tethered to you.') :- device(crew_tethered), !.
rejection(rescue, 'Your reserve cannot sustain the air transfer and this turn. The bell is west.') :-
    position(diver,trench), !.
rejection(rescue, 'Follow the distress beacon to the Trench to reach the technician.').
rejection(use(oxygen_tank), 'Oxygen is already full.') :- carried(oxygen_tank), !.
rejection(use(_), 'Carry a jammer or oxygen_tank to use it.').
rejection(escape, 'Carry the recorder to the cleared Dock, the Bell with a full tank, or the powered Infirmary capsule.').

relocate(R,A,B) :- retract(position(R,A)), assertz(position(R,B)).
carried(I) :- bag(B), memberchk(I-_,B).
change_bag(I,Delta) :-
    retract(bag(B)), ( select(I-N,B,Tail) -> true ; N=0, Tail=B ),
    New is N+Delta, (New > 0 -> Next=[I-New|Tail] ; Next=Tail), assertz(bag(Next)).
change_pile(P,I,N,Delta) :-
    retractall(pile(P,I,_)), New is N+Delta,
    (New > 0 -> assertz(pile(P,I,New)) ; true).

finish_turn(escape) :- !, announce(won).
finish_turn(C) :-
    format('Diver: ~w.~n', [C]),
    transaction(charge_turn(C)),
    ( outcome(playing) -> guarded_planning(advance) ; announce(oxygen_lost) ),
    ( outcome(playing) -> arrival(C), instruments ; true ).
arrival(go(_)) :- !,
    position(diver,P), room(P,Name,Story), format('~n[~w] ~w~n',[Name,Story]), local_details(P).
arrival(_).
restore_air(Amount) :-
    retract(dive(T,O,C,R)), A is min(20,O+Amount), assertz(dive(T,A,C,R)).

entry_cost(trench,Base,Cost) :- !, Cost is 3*Base.
entry_cost(_,Base,Base).

flood_forecast(Costs) :-
    dive(_,_,Base,R), forecast(R,R1,Next), forecast(R1,_,Later),
    maplist(entry_cost(trench),[Base,Next,Later],Costs).

charge_turn(Command) :-
    retract(dive(T,O,Base,R)),
    ( Command = go(_) -> position(diver,Room), entry_cost(Room,Base,Cost)
    ; memberchk(Command,[rescue,equalize(manifold)]) -> Cost is Base+2
    ; Cost=Base ),
    Next is T+1, Air is max(0,O-Cost),
    forecast(R,R1,NextCost), assertz(dive(Next,Air,NextCost,R1)),
    (Air =:= 0 -> end_game(oxygen_lost) ; true).
end_game(End) :- retract(outcome(playing)), assertz(outcome(End)).
announce(End) :-
    position(diver,Place), dive(Turn,Air,_,_), room(Place,Name,_),
    ending_headline(End,Headline), format('~n~w~n',[Headline]),
    ( End == won ->
      extraction_label(Place,Vehicle), format('Extraction: ~w.~n',[Vehicle])
    ; format('Extraction: none. Last position: ~w.~n',[Name]) ),
    format('Charged turns: ~d | Oxygen remaining: ~d/20~n',[Turn,Air]),
    report_recorder(End), report_technician(End),
    ( End == won, Turn =< 9 -> writeln('Speed target met: surfaced within 9 charged turns.')
    ; End == won -> writeln('Speed target for a future dive: surface within 9 charged turns.')
    ; true ).

extraction_label(bell,'rescue bell').
extraction_label(dock,'Dock submersible').
extraction_label(infirmary,'medical capsule').

ending_headline(won, 'ESCAPED | You reached the surface.').
ending_headline(oxygen_lost, 'OUT OF OXYGEN | Suit reserve exhausted.').
ending_headline(box_lost, 'RECORDER LOST | The freight chute seals.').
ending_headline(captured, 'INTERCEPTED | The hauler locks your suit into the recovery cradle.').

report_recorder(won) :- !, writeln('Recorder: delivered to the surface.').
report_recorder(box_lost) :- !, writeln('Recorder: dispatched into the deep-water freight line.').
report_recorder(_) :-
    ( carried(black_box) -> writeln('Recorder: still in your pack below the surface.')
    ; device(cargo) -> writeln('Recorder: aboard the freight hauler.')
    ; pile(Place,black_box,_), room(Place,Name,_), format('Recorder: on the floor in ~w.~n',[Name]) ).

report_technician(End) :-
    ( device(crew_tethered) ->
      ( End == won -> writeln('SURVIVOR RECOVERED | The technician surfaced with you.')
      ; writeln('Technician: tethered to your suit when the dive ended below the surface.') )
    ; writeln('Technician: stranded in the Trench. The distress beacon is active.') ).

robot(engineer). robot(hauler).
clear_signal :- dive(T,_,_,_), jam_until(J), (J =:= 0 ; T > J), !.
signature(chase(P,Signal), captured) :-
    carried(black_box), !, position(diver,P), (clear_signal -> Signal=clear ; Signal=jammed).
signature(recover, delivered).

% Facts projected into STRIPS are also used for live action validation.
fact(at(R,P)) :- robot(R), position(R,P).
fact(link(A,B)) :- station_path(A,_,B).
fact(engineer(engineer)).
fact(retriever(hauler)).
fact(console(control)).
fact('archive-port'(archive)).
fact(depot(transfer)).
fact('relay-panel'(relay)).
fact('grid-online') :- \+ device(grid_offline).
fact('grid-offline') :- device(grid_offline).
fact(accessible(P)) :- room(P,_,_), (P == archive -> device(hatch) ; true).
fact('box-at'(P)) :- pile(P,black_box,1).
fact(cargo(hauler)) :- device(cargo).
fact('clamp-ready') :- \+ device(clamp_tripped).
fact('clamp-tripped') :- device(clamp_tripped).
fact('diver-at'(P)) :- position(diver,P).
fact('diver-has-box') :- carried(black_box).
fact('signal-clear') :- clear_signal.
fact(tracking) :- device(tracking).
fact(delivered) :- outcome(box_lost).
fact(captured) :- outcome(captured).

guarded_planning(Stage) :-
    catch(( transaction(planner_stage(Stage)) -> true
          ; throw(error(planner_error(inconsistent_team_state), _)) ),
          E, pause_planner(Stage,E)).

pause_planner(Stage, Error) :-
    set_phase(pending(Stage)),
    ( Error = error(planner_error(Reason),_) -> format(string(Message),'~w',[Reason])
    ; message_to_string(Error,Message) ),
    format('PLANNER PAUSED | ~s~nRepair the dependency and type retry. The turn is reserved.~n', [Message]).
set_phase(P) :- retractall(phase(_)), assertz(phase(P)).
retry :-
    ( phase(pending(Stage)) -> guarded_planning(Stage)
    ; writeln('No planner request is pending.') ).

planner_stage(initial) :- new_plan(dive_started), set_phase(ready).
planner_stage(advance) :-
    ensure_plan, perform_step(first_attempt), set_phase(ready),
    ( outcome(playing) -> true ; outcome(End), announce(End) ).

ensure_plan :-
    signature(Current,_),
    ( device(grid_offline), Current == recover,
      mission(recover,steps(Queue),_), \+ memberchk('restore-grid'(engineer,relay),Queue)
    -> new_plan(freight_circuit_tripped)
    ; mission(Old,_,_), Old \== Current -> new_plan(changed(Old,Current))
    ; mission(Current,steps([]),_) -> new_plan(plan_consumed)
    ; mission(Current,_,_) -> true
    ; new_plan(no_cached_plan) ).

new_plan(Reason) :-
    signature(Sig,Goal), findall(P,room(P,_,_),Rooms), findall(F,fact(F),Facts),
    archive_planner:solve(Rooms,Facts,Goal,Result),
    retractall(mission(_,_,_)), assertz(mission(Sig,Result,Reason)),
    planning_bulletin(Reason),
    format('Team planning: ~w (~w).~n', [Sig,Reason]).

planning_bulletin(changed(recover,chase(_,_))) :- !,
    writeln('Dispatch: recorder in diver custody. Cancel freight recovery; track the diver.').
planning_bulletin(changed(chase(_,_),recover)) :- !,
    writeln('Dispatch: loose recorder detected. Resume freight recovery.').
planning_bulletin(_).

perform_step(_) :- mission(_,no_solution,_), !, writeln('Team: no legal plan in this snapshot; holding position.').
perform_step(Attempt) :-
    mission(Sig,steps(Queue),Reason),
    ( Queue=[Action|Rest], ground(Action), once(legal_action(Action)) ->
        apply_action(Action), retractall(mission(_,_,_)), assertz(mission(Sig,steps(Rest),Reason)),
        send_silent_signal(robot_step(Action)),
        format('Team executed: ~w.~n', [Action])
    ; Attempt == first_attempt -> new_plan(invalid_step), perform_step(replanned)
    ; throw(error(planner_error(repeated_illegal_step(Queue)), _)) ).

legal_action(move(R,A,B)) :- fact(at(R,A)), fact(link(A,B)).
legal_action('open-hatch'(R,P,A)) :- fact(engineer(R)), fact(at(R,P)), fact(console(P)), fact('archive-port'(A)).
legal_action('collect-box'(R,P)) :-
    fact(retriever(R)), fact(at(R,P)), fact('box-at'(P)), fact(accessible(P)), fact('clamp-ready'), fact('grid-online').
legal_action('deposit-box'(R,P)) :-
    fact(retriever(R)), fact(at(R,P)), fact(depot(P)), fact(cargo(R)), fact('clamp-ready'), fact('grid-online').
legal_action('restore-grid'(R,P)) :-
    fact(engineer(R)), fact(at(R,P)), fact('relay-panel'(P)), fact('grid-offline').
legal_action('reset-clamp'(R,P)) :-
    fact(engineer(R)), fact(at(R,P)), fact(depot(P)), fact('clamp-tripped').
legal_action('activate-tracking'(R,P)) :-
    fact(engineer(R)), fact(at(R,P)), fact(console(P)), fact('signal-clear'), fact('diver-has-box').
legal_action(intercept(R,P)) :-
    fact(retriever(R)), fact(at(R,P)), fact('diver-at'(P)), fact('diver-has-box'), fact('signal-clear'), fact(tracking).

switch_on(D) :- (device(D) -> true ; assertz(device(D))).
apply_action(move(R,A,B)) :- relocate(R,A,B).
apply_action('open-hatch'(_,_,_)) :- switch_on(hatch).
apply_action('collect-box'(_,P)) :- retract(pile(P,black_box,1)), assertz(device(cargo)).
apply_action('deposit-box'(_,_)) :- retract(device(cargo)), end_game(box_lost).
apply_action('reset-clamp'(_,_)) :- retract(device(clamp_tripped)).
apply_action('restore-grid'(_,_)) :- retract(device(grid_offline)).
apply_action('activate-tracking'(_,_)) :- switch_on(tracking).
apply_action(intercept(_,_)) :- end_game(captured).
