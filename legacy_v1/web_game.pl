:- module(web_game, [game_view/1, play_command/1]).
:- use_module(adventure, []).
:- use_module(archive_zh, []).
:- use_module(library(error)).
:- use_module(library(lists)).

% Project one active dive. The HTTP caller owns session isolation.
game_view(View) :-
    adventure:position(diver,Room), adventure:room(Room,RoomName,Description),
    adventure:position(engineer,Engineer), adventure:position(hauler,Hauler),
    adventure:dive(Turn,Oxygen,BaseCost,_), adventure:flood_forecast(Tides),
    adventure:outcome(Outcome), adventure:phase(Stage), functor(Stage,Phase,_),
    ( adventure:device(diver_lock) -> Locked=false ; Locked=true ),
    findall(_{id:Id,name:Name}, adventure:room(Id,Name,_), Rooms),
    findall(_{from:From,to:To,direction:Dir,kind:Kind}, map_link(From,Dir,To,Kind), Links),
    adventure:bag(Bag), adventure:weight(Bag,Load), adventure:capacity(Capacity),
    findall(_{id:Item,qty:Qty,weight:Unit}, (member(Item-Qty,Bag),adventure:item(Item,Unit)), Inventory),
    findall(_{id:Item,qty:Qty},adventure:pile(Room,Item,Qty),Floor),
    findall(Action, available_action(Outcome,Phase,Action), Actions),
    findall(Signal, dive_signal(Outcome,Turn,Signal), Signals),
    findall(Key-Active,
            ( member(Key,[medical_power,freight_diverted,grid_offline,crew_tethered,hatch,diver_lock,rack_full]),
              ( adventure:device(Key) -> Active=true ; Active=false ) ), DevicePairs),
    ( adventure:rack_released -> RackReleased=true ; RackReleased=false ),
    dict_create(Devices,devices,[rack_released-RackReleased|DevicePairs]),
    objective(Outcome,Goal), team_plan(Phase,Team,Plan), forecast(Outcome,Phase,Forecast),
    next_team_action(Outcome,Phase,NextTeamAction),
    ( adventure:device(cargo) -> HaulerLoaded=true ; HaulerLoaded=false ),
    ( Outcome==playing -> Report="" ; with_output_to(string(Report),adventure:announce(Outcome)) ),
    archive_zh:briefing(Room,Outcome,Phase,Turn,Actions,Zh),
    View = _{zh:Zh,devices:Devices,room:Room,roomName:RoomName,description:Description,positions:_{diver:Room,engineer:Engineer,hauler:Hauler},
             rooms:Rooms,links:Links,locked:Locked,turn:Turn,oxygen:Oxygen,baseCost:BaseCost,tides:Tides,
             inventory:Inventory,load:Load,capacity:Capacity,floor:Floor,actions:Actions,outcome:Outcome,
             phase:Phase,signals:Signals,objective:Goal,teamGoal:Team,plan:Plan,forecast:Forecast,report:Report,
             nextTeamAction:NextTeamAction,haulerLoaded:HaulerLoaded}.

% Only report obtained information and active effects. A paid action advances
% Turn before the robot phase, so Until - Turn counts future masked scans.
dive_signal(playing,_, "Tracking online") :- adventure:device(tracking).
dive_signal(playing,Turn,Text) :-
    adventure:jam_until(Until), Remaining is Until-Turn, Remaining > 0,
    adventure:action_suffix(Remaining,Suffix),
    format(string(Text),"Tracking jammed for ~d more turn~w",[Remaining,Suffix]).
dive_signal(_,_, "Dock clearance filed") :- adventure:device(clearance).
dive_signal(_,_, "Archive manifest copied") :- adventure:device(manifest_read).
dive_signal(playing,_, "Cargo override spent") :- adventure:device(override_spent).
dive_signal(Outcome,_,Text) :-
    adventure:device(crew_tethered),
    ( Outcome==won -> Text="Technician rescued"
    ; Outcome==playing -> Text="Technician tethered"
    ; Text="Technician tethered below the surface" ).

map_link(From,Dir,To,Kind) :-
    adventure:path(From,Dir,To), From @< To,
    ( adventure:station_path(From,Dir,To) -> Kind=corridor
    ; ( adventure:service_duct(From,_,To) ; adventure:service_duct(To,_,From) ) -> Kind=duct
    ; Kind=rope ).

objective(End,Text) :- End \== playing, !, adventure:ending_headline(End,Text).
objective(_, "Recover the recorder at Transfer before freight dispatch.") :- adventure:device(cargo), !.
objective(_, "Take the recorder from the Transfer tray before the hauler returns.") :-
    adventure:pile(transfer,black_box,_), !.
objective(_,Text) :-
    adventure:carried(black_box), !,
    ( adventure:device(clearance) -> Text="Return to the Dock and launch the submersible."
    ; Text="Escape via the Bell with a full tank, or jam Control to obtain Dock clearance." ).
objective(_,Text) :-
    adventure:pile(Room,black_box,_), adventure:room(Room,Name,_),
    ( Room==archive, \+ adventure:device(diver_lock) ->
      Text="Open the Archive lock at the Hub or Control, then recover the recorder."
    ; format(string(Text),"Retrieve the recorder in ~w before the hauler.",[Name]) ).

team_plan(pending,"Planner paused",[]) :- !.
team_plan(_,Team,Plan) :-
    adventure:mission(Signature,Result,_),
    ( Signature==recover -> Team="Recover the recorder" ; Team="Intercept the diver" ),
    ( Result=steps(Steps) -> maplist(plan_line,Steps,Plan) ; Plan=[] ).

% A description of the current queue head, never a speculative execution.
next_team_action(playing,ready,View) :-
    adventure:mission(_,steps([Step|_]),_), !,
    functor(Step,Kind,_), arg(1,Step,Robot),
    ( Step=move(_,_,To) -> View=_{kind:Kind,robot:Robot,to:To}
    ; View=_{kind:Kind,robot:Robot} ).
next_team_action(_,_,null).

% Use the engine's descriptions so display text follows the actual queued actions.
plan_line(Step,Line) :-
    with_output_to(string(Raw),adventure:describe_next_step(Step)),
    normalize_space(string(Text),Raw), string_concat("Next step: ",Line,Text).

forecast(End,_, "") :- End \== playing, !.
forecast(_,pending,"The planner is paused. Fix the reported dependency, then retry.") :- !.
forecast(_,_,Text) :-
    with_output_to(string(Raw),adventure:crew_forecast),
    ( Raw \== "" -> normalize_space(string(Text),Raw)
    ; adventure:mission(_,steps([intercept(hauler,Here)|_]),_), adventure:position(diver,Here) ->
      Text="Interception next turn. Move or jam before the hauler acts."
    ; adventure:mission(_,no_solution,_) -> Text="The crew has no legal plan and is holding position."
    ; adventure:mission(_,steps([Next|_]),_) -> plan_line(Next,Text)
    ; Text="" ).

% Every command originates in this finite table. No request is parsed as Prolog.
play_command(String) :-
    must_be(string,String),
    ( String=="retry" -> adventure:retry
    ; command_spec(Term,_,_), wire_command(Term,String) -> adventure:command(Term)
    ; domain_error(game_command,String) ).

available_action(playing,pending,_{command:"retry",label:"Retry planner",group:interact}).
available_action(playing,ready,Action) :-
    command_spec(Term,Group,Label),
    % A speculative player action reads all the real preconditions. Its effects
    % are rolled back without ever charging oxygen or advancing the robots.
    snapshot(once(adventure:player_action(Term))),
    wire_command(Term,Wire),
    ( Term=go(Direction) ->
      adventure:position(diver,Here), adventure:path(Here,Direction,Target), adventure:room(Target,Name,_),
      format(string(Description),"~w to ~w",[Label,Name]),
      Action=_{command:Wire,label:Description,group:Group,target:Target,direction:Direction}
    ; Action=_{command:Wire,label:Label,group:Group} ).

wire_command(go(D),String) :- !, atom_string(D,String).
wire_command(Term,String) :- term_string(Term,String).

command_spec(go(n),move,"North").
command_spec(go(s),move,"South").
command_spec(go(e),move,"East").
command_spec(go(w),move,"West").
command_spec(take(Item),interact,Label) :- item_command_label("Take",Item,Label).
command_spec(equalize(tank),interact,"Equalize with tank").
command_spec(equalize(pump),interact,"Activate pressure pump").
command_spec(equalize(manifold),interact,"Bleed manifold pressure").
command_spec(divert(freight),interact,"Cut freight power").
command_spec(divert(medical),interact,"Power the medical pod").
command_spec(authorize,interact,"Authorize departure").
command_spec(intercept_cargo,interact,"Intercept cargo").
command_spec(vent,interact,"Vent spare cylinder").
command_spec(rescue,interact,"Rescue technician").
command_spec(escape,interact,"Launch extraction").
command_spec(use(oxygen_tank),gear,"Breathe from tank").
command_spec(use(jammer),gear,"Activate jammer").
command_spec(drop(Item),gear,Label) :- item_command_label("Drop",Item,Label).
command_spec(wait,wait,"Wait one turn").

item_command_label(Verb,Item,Label) :-
    adventure:item(Item,_), atomic_list_concat(Words,'_',Item), atomics_to_string(Words," ",Name),
    format(string(Label),"~s ~s",[Verb,Name]).
