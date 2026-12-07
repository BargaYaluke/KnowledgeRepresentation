:- module(web_server, [serve/0, serve/1]).

:- use_module(adventure, []).
:- use_module(web_game, []).
:- use_module(archive_zh, []).
:- use_module(library(intercept), [intercept_all/4]).
:- use_module(library(http/thread_httpd)).
:- use_module(library(http/http_dispatch)).
:- use_module(library(http/http_json)).
:- use_module(library(http/http_session)).
:- use_module(library(apply)).
:- use_module(library(error)).
:- use_module(library(random)).

:- multifile user:file_search_path/2.
:- prolog_load_context(directory, Here),
   directory_file_path(Here, web, Public),
   asserta(user:file_search_path(abyss_web, Public)).

:- http_handler(root(.),           static('index.html'), [method(get)]).
:- http_handler(root('index.html'), static('index.html'), [method(get)]).
:- http_handler(root('app.js'),    static('app.js'), [method(get)]).
:- http_handler(root('style.css'), static('style.css'), [method(get)]).
:- http_handler(root('assets/'),   asset, [prefix, method(get)]).
:- http_handler(root(api/state),   api(state), [method(get)]).
:- http_handler(root(api/action),  api(action), [method(post)]).
:- http_handler(root(api/start),   api(start), [method(post)]).

serve :- serve(8042).
serve(Port) :-
    must_be(between(1,65535), Port),
    Address = '127.0.0.1':Port,
    http_set_session_options([cookie(abyss_dive), path('/api'), create(noauto), route(''),
                              http_only(true), samesite(strict), timeout(7200)]),
    setup_call_cleanup(
        http_server(http_dispatch, [port(Address)]),
        ( format(user_error, 'Abyss Archive: http://127.0.0.1:~d/~n', [Port]),
          thread_get_message(stop) ),
        http_stop_server(Address, [])).

static(Name, Request) :-
    http_reply_file(abyss_web(Name), [], Request).

asset(Request) :-
    % Only regular public assets. Reject alternate separators, drive names,
    % hidden entries and traversal even when the host filesystem is Windows.
    ( memberchk(path_info(Tail), Request), atomic_list_concat(Parts, '/', Tail),
      maplist(asset_component, Parts),
      atom_concat('assets/', Tail, Name),
      absolute_file_name(abyss_web(Name), _, [access(read),file_errors(fail),file_type(regular)])
    -> static(Name, Request)
    ;  memberchk(path(Path), Request), throw(http_reply(not_found(Path))) ).

asset_component(Part) :-
    atom_codes(Part, [First|Rest]), code_type(First, alnum),
    maplist(asset_char, Rest).
asset_char(Char) :- code_type(Char, alnum), !.
asset_char(Char) :- memberchk(Char, [0'-,0'_,0'.]).

api(Endpoint, Request) :-
    catch(handle_api(Endpoint, Request, Status, Payload),
          api_error(Status, Message), Payload = _{error:Message}),
    format('Cache-Control: no-store~n'),
    reply_json_dict(Payload, [status(Status)]).

handle_api(Endpoint, Request, Status, Payload) :-
    request_operation(Endpoint, Request, Operation),
    http_open_session(Session, []),
    with_mutex(Session, session_request(Session, Operation, Status, Payload)).

request_operation(state, _, read) :- !.
request_operation(Endpoint, Request, write(Expected, Operation)) :-
    ( memberchk(content_length(Size), Request), Size =< 4096 -> true
    ; throw(api_error(413, "Expected a small JSON request.")) ),
    ( catch(http_read_json_dict(Request, Data), _, fail), is_dict(Data) -> true
    ; throw(api_error(400, "Expected a JSON object.")) ),
    ( get_dict(revision, Data, Expected), integer(Expected), Expected >= 0 -> true
    ; throw(api_error(400, "A non-negative integer revision is required.")) ),
    mutation(Endpoint, Data, Operation).

mutation(action, Data, command(Command)) :-
    ( get_dict(command, Data, Command), string(Command),
      string_length(Command, Length), between(1,80,Length) -> true
    ; throw(api_error(400, "Expected a game command.")) ).
mutation(start, Data, begin(Seed)) :-
    ( get_dict(seed, Data, Value),
      ( Value == null -> random_between(0,4294967295,Seed)
      ; integer(Value), between(0,4294967295,Value), Seed = Value ) -> true
    ; throw(api_error(400, "Choose a seed between 0 and 4294967295, or random.")) ).

session_request(Session, Operation, Status, Payload) :-
    ( http_session_data(dive(Facts, Current), Session) -> true
    ; run_dive(begin(42), [], 42, 0, Facts, Current),
      http_session_assert(dive(Facts, Current), Session) ),
    ( Operation == read -> Status = 200, Payload = Current
    ; Operation = write(Expected, Mutation), get_dict(revision, Current, Revision),
      ( Expected =\= Revision ->
          Status = 409, Payload = Current.put(error,"This dive changed. The current turn has been restored.")
      ; Next is Revision + 1, Seed = Current.state.seed,
        run_dive(Mutation, Facts, Seed, Next, After, Payload),
        transaction((http_session_retractall(dive(_,_), Session),
                     http_session_assert(dive(After, Payload), Session))),
        Status = 200 ) ).

% The terminal world uses process-wide dynamic facts. Give one HTTP request
% exclusive access while its dive is loaded, and restore the previous world
% even if planning or projection fails. The view's speculative snapshots then
% run independently of the transactions used to commit an actual turn.
run_dive(Operation, Before, OldSeed, Revision, After, Payload) :-
    with_mutex(abyss_web_world,
        setup_call_cleanup(capture_world(Original),
            ( intercept_all(Step,
                  with_output_to(string(Output), once(apply_operation(Operation, Before, OldSeed, Seed))),
                  robot_step(Step), Executed),
              capture_world(After), once(web_game:game_view(State)) ),
            restore_world(Original))),
    split_string(Output, "\n", "\r", Lines), exclude(==(""), Lines, Log),
    archive_zh:journal(Operation, Before, State, Executed, LogZh),
    Payload = _{revision:Revision, state:State.put(seed,Seed), log:Log, logZh:LogZh}.

apply_operation(begin(Seed), _, _, Seed) :- adventure:start(Seed).
apply_operation(command(Command), Facts, Seed, Seed) :-
    restore_world(Facts),
    ( catch(web_game:play_command(Command), error(domain_error(_, _), _), fail) -> true
    ; throw(api_error(400, "Unknown game command.")) ).

capture_world(Facts) :-
    findall(Fact, (world_fact(Fact), adventure:Fact), Facts).
restore_world(Facts) :-
    forall(world_fact(Template), retractall(adventure:Template)),
    maplist(restore_fact, Facts).
restore_fact(Fact) :- assertz(adventure:Fact).

world_fact(position(_,_)).
world_fact(pile(_,_,_)).
world_fact(bag(_)).
world_fact(dive(_,_,_,_)).
world_fact(device(_)).
world_fact(jam_until(_)).
world_fact(mission(_,_,_)).
world_fact(phase(_)).
world_fact(outcome(_)).
