:- module(archive_planner, [solve/4]).
:- use_module(library(process)).
:- use_module(library(filesex)).
:- use_module(library(readutil)).
:- use_module(library(lists)).
:- use_module(library(apply)).
:- use_module(library(error)).

% solve(+Rooms, +InitialFacts, +Goal, -Result)
% Result is steps(List) or no_solution. Infrastructure faults throw.
solve(Rooms, Facts, Goal, Result) :-
    source_file(archive_planner:solve(_,_,_,_), Source),
    file_directory_name(Source, Project),
    directory_file_path(Project, 'archive-domain.pddl', Domain),
    tmp_file(abyss, Base), current_prolog_flag(pid, Pid),
    atomic_list_concat([Base, Pid], '-', Dir),
    setup_call_cleanup(make_directory(Dir),
        solve_in(Dir, Domain, Rooms, Facts, Goal, Result),
        delete_directory_and_contents(Dir)).

solve_in(Dir, Domain, Rooms, Facts, Goal, Result) :-
    directory_file_path(Dir, 'turn.pddl', Problem),
    setup_call_cleanup(open(Problem, write, Out, [encoding(utf8)]),
        write_problem(Out, Rooms, Facts, Goal), close(Out)),
    directory_file_path(Dir, 'planner.log', Log),
    environment_python(Python),
    setup_call_cleanup(open(Log, write, Diagnostic, [type(binary)]),
        run_process(Python, Domain, Problem, Diagnostic, Status), close(Diagnostic)),
    atom_concat(Problem, '.soln', Solution),
    planner_result(Status, Solution, Log, Result).

environment_python(Python) :-
    ( getenv('CONDA_PREFIX', Prefix) -> true
    ; throw(error(planner_error('Activate the abyss-archive Conda environment.'), _)) ),
    ( current_prolog_flag(windows, true) -> Rel = 'python.exe' ; Rel = 'bin/python' ),
    directory_file_path(Prefix, Rel, Python),
    ( exists_file(Python) -> true ; existence_error(file, Python) ).

write_problem(Out, Rooms, Facts, Goal) :-
    format(Out, '(define (problem current-dive) (:domain abyss-archive)~n', []),
    atomic_list_concat(Rooms, ' ', RoomNames),
    format(Out, '  (:objects engineer hauler - robot ~w - room)~n  (:init~n', [RoomNames]),
    forall(member(F, Facts), (write_fact(Out, F), nl(Out))),
    format(Out, '  )~n  (:goal ', []), write_fact(Out, Goal), format(Out, '))~n', []).

write_fact(Out, Fact) :-
    Fact =.. Tokens, atomic_list_concat(Tokens, ' ', Text), format(Out, '(~w)', [Text]).

run_process(Python, Domain, Problem, Log, Status) :-
    process_create(Python, ['-m', pyperplan, '-s', bfs, Domain, Problem],
        [process(PID), stdout(stream(Log)), stderr(stream(Log)), stdin(null),
         environment(['PYTHONHASHSEED'='0', 'PYTHONUTF8'='1', 'PYTHONNOUSERSITE'='1'])]),
    get_time(Start), Deadline is Start + 15,
    catch(await_exit(PID, Deadline, Status), E,
          (catch(process_kill(PID), _, true), process_wait(PID, _), throw(E))).

await_exit(PID, Deadline, Status) :-
    process_wait(PID, Current, [timeout(0)]),
    ( Current \== timeout -> Status = Current
    ; get_time(Now), Now >= Deadline -> throw(error(planner_error(timeout), _))
    ; sleep(0.02), await_exit(PID, Deadline, Status) ).

planner_result(exit(0), File, Log, Result) :- !,
    ( exists_file(File) ->
        read_file_to_string(File, Text, [encoding(utf8)]),
        split_string(Text, "\n", "\r\t ", Lines), exclude(=(""), Lines, Data),
        maplist(parse_action, Data, Actions), Result = steps(Actions)
    ; read_file_to_string(Log, Text, [encoding(utf8)]),
      ( sub_string(Text, _, _, _, "No solution could be found") -> Result = no_solution
      ; throw(error(planner_error(missing_solution(Text)), _)) ) ).
planner_result(Status, _, Log, _) :-
    read_file_to_string(Log, Text, [encoding(utf8)]),
    throw(error(planner_error(process(Status, Text)), _)).

% Parse the pinned planner's ground action format, without executing input.
parse_action(Line, Action) :-
    ( sub_string(Line, 0, 1, _, "("), sub_string(Line, _, 1, 0, ")"),
      sub_string(Line, 1, _, 1, Inner), split_string(Inner, " \t", " \t", Parts),
      maplist(atom_string, Tokens, Parts), Tokens = [Name|Args],
      action_arity(Name, N), length(Args, N), maplist(valid_token, Args)
    -> Action =.. Tokens
    ; throw(error(planner_error(malformed_action(Line)), _)) ).

valid_token(A) :- atom_codes(A, [H|T]), code_type(H, lower), maplist(token_char, T).
token_char(C) :- code_type(C, alnum), !.
token_char(0'-).
token_char(0'_).

action_arity(move, 3).
action_arity('open-hatch', 3).
action_arity('collect-box', 2).
action_arity('deposit-box', 2).
action_arity('reset-clamp', 2).
action_arity('restore-grid', 2).
action_arity('activate-tracking', 2).
action_arity(intercept, 2).
