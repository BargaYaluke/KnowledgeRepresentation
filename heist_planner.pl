:- module(heist_planner, [security_plan/4]).
:- use_module(library(process)).
:- use_module(library(filesex)).
:- use_module(library(readutil)).
:- use_module(library(lists)).
:- use_module(library(uuid)).

% Each invocation owns a temporary directory. A planner outage must never
% masquerade as an unsolvable map, or advance a player's round.
security_plan(Rooms, Facts, Goals, Result) :-
    catch(run(Rooms,Facts,Goals,Result), E, classify_error(E)).
classify_error(error(planner_error(E),Where)) :- !, throw(error(planner_error(E),Where)).
classify_error(E) :- throw(error(planner_error(E),heist_planner:security_plan/4)).

run(Rooms,Facts,Goals,Result) :-
    source_file(heist_planner:run(_,_,_,_),File), file_directory_name(File,Dir),
    directory_file_path(Dir,'heist-domain.pddl',Domain),
    current_prolog_flag(tmp_dir,Tmp),uuid(Id,[version(4)]),atom_concat('abyss-plan-',Id,Name),
    directory_file_path(Tmp,Name,Work),
    setup_call_cleanup(make_directory(Work),invoke(Work,Domain,Rooms,Facts,Goals,Result),
                       cleanup_workspace(Work,3)).

% Each run owns a UUID directory, including when several HTTP workers solve
% simultaneously. Bounded retries also tolerate a temporary filesystem lock.
% A cleanup error must not discard an already valid plan.
cleanup_workspace(Dir,N) :-
    catch((exists_directory(Dir)->delete_directory_and_contents(Dir);true),E,
          (N>0 -> sleep(0.04),M is N-1,cleanup_workspace(Dir,M)
          ;print_message(warning,E))).

invoke(Work,Domain,Rooms,Facts,Goals,Result) :-
    directory_file_path(Work,'case.pddl',Problem),
    setup_call_cleanup(open(Problem,write,Out,[encoding(utf8)]),
      write_problem(Out,Rooms,Facts,Goals),close(Out)),
    directory_file_path(Work,'planner.log',Log),
    python(Python),
    file_directory_name(Domain,Dir),directory_file_path(Dir,'heist_planner_worker.py',Worker),
    (exists_file(Worker) -> true ; throw(error(planner_error(missing_worker(Worker)),_))),
    with_process(Python,[Worker,Domain,Problem,Log],15,Exit),
    atom_concat(Problem,'.soln',Solution),
    ( Exit==exit(0), exists_file(Solution) ->
      read_file_to_string(Solution,Raw,[encoding(utf8)]),
      split_string(Raw,"\n","\r\t ",Lines),exclude(=(""),Lines,Nonempty),
      maplist(decode,Nonempty,Steps),Result=steps(Steps)
    ; (exists_file(Log)->read_file_to_string(Log,Msg,[encoding(utf8)]);Msg="Planner did not produce a diagnostic log."),
      ( Exit==exit(0),sub_string(Msg,_,_,_,"No solution could be found") -> Result=no_solution
      ; throw(error(planner_error(process(Exit,Msg)),_)) ) ).

python(Python) :-
    ( getenv('CONDA_PREFIX',Prefix) ->
      (current_prolog_flag(windows,true)-> Rel='python.exe' ; Rel='bin/python'),
      directory_file_path(Prefix,Rel,Python)
    ; throw(error(planner_error('Activate the abyss-archive Conda environment.'),_)) ).

% The child opens its own log after creation. No shared server file is
% passed as an inheritable Windows stdout/stderr handle. Its only Python
% interpreter runs Pyperplan directly (there is no grandchild to orphan).
with_process(Python,Args,Limit,Exit) :-
    setup_call_cleanup(
      process_create(Python,Args,[process(Pid),stdin(null),stdout(null),stderr(null),
        environment(['PYTHONHASHSEED'='0','PYTHONUTF8'='1','PYTHONNOUSERSITE'='1'])]),
      (get_time(Start),Deadline is Start+Limit,wait_for(Pid,Deadline,Observed),
       Reaped=true,Exit=Observed),
      (Reaped==true->true;terminate_child(Pid))).
terminate_child(Pid) :-
    catch(process_kill(Pid),_,true),catch(process_wait(Pid,_),_,true).
wait_for(Pid,Deadline,Exit) :-
    process_wait(Pid,Status,[timeout(0)]),
    ( Status\==timeout -> Exit=Status
    ; get_time(Now),Now>=Deadline -> throw(error(planner_error(timeout),_))
    ; sleep(0.02),wait_for(Pid,Deadline,Exit) ).

write_problem(Out,Rooms,Facts,Goals) :-
    maplist(identifier,Rooms), atomic_list_concat(Rooms,' ',Names),
    format(Out,'(define (problem mission) (:domain station-security)~n  (:objects guard drone reserve - unit ~w - sector)~n  (:init~n',[Names]),
    forall(member(F,Facts),write_atom(Out,F)),
    format(Out,'  )~n  (:goal (and~n',[]),forall(member(G,Goals),write_atom(Out,G)),
    format(Out,'  )))~n',[]).
write_atom(Out,Term) :-
    Term=..Parts,maplist(identifier,Parts),atomic_list_concat(Parts,' ',Line),
    format(Out,'    (~w)~n',[Line]).
identifier(A) :-
    atom(A),atom_codes(A,[H|T]),code_type(H,lower),
    forall(member(C,T),(code_type(C,alnum);memberchk(C,[0'-,0'_]))),!.
identifier(A) :- domain_error(pddl_identifier,A).

decode(Line,Term) :-
    ( sub_string(Line,0,1,_,"("),sub_string(Line,_,1,0,")"),
      sub_string(Line,1,_,1,Inner),split_string(Inner," \t"," \t",Strings),
      maplist(atom_string,[Name|Args],Strings),
      memberchk(Name-N,[move-3,respond-4,transmit-2,sweep-2,inspect-2,intercept-2]),
      length(Args,N),maplist(identifier,Args) -> Term=..[Name|Args]
    ; throw(error(planner_error(malformed_action(Line)),_)) ).
