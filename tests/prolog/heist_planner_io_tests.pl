:- encoding(utf8).
:- begin_tests(heist_planner_io).
:- use_module('../../src/heist_security', []).
:- use_module(library(filesex)).
:- use_module(library(thread)).
:- use_module(library(process)).
:- use_module(library(readutil)).
:- use_module(library(uuid)).

% Launch genuine external solves concurrently in one process, as the HTTP
% workers do. Each test run owns its temporary root, so it cannot remove or
% mistake another process's files for its own.
solve_in(Root,_) :-
    setup_call_cleanup(current_prolog_flag(tmp_dir,Old),
       (set_prolog_flag(tmp_dir,Root),
        Spec=spec([dock-hub,hub-pump,pump-gallery],[dock,hub,pump],[pump,gallery]),
        heist_security:security_initial(42,Spec,S),
        heist_security:security_preview(Spec,S,[],0,patrol,steps([_|_]))),
       set_prolog_flag(tmp_dir,Old)).
visible(F) :- F\=='.', F\=='..'.
private_tmp(Prefix,Path) :-
    current_prolog_flag(tmp_dir,Base),uuid(UUID,[version(4)]),
    atom_concat(Prefix,UUID,Name),directory_file_path(Base,Name,Path).
% Keep another child alive while this planner exits, to cover Windows
% handle-inheritance races between overlapping process_create/3 calls.
background :-
    heist_planner:python(Python),process_create(Python,['-c','import time; time.sleep(0.75)'],
      [process(P),stdin(null),stdout(null),stderr(null)]),
    process_wait(P,exit(0)).
start_overlapping_child(Root) :-
    between(1,200,_),
    (directory_files(Root,Fs),member(F,Fs),visible(F),directory_file_path(Root,F,Dir),
       directory_file_path(Dir,'case.pddl',P),exists_file(P)
     -> !,sleep(0.012),background
     ; sleep(0.002),fail).
test(simultaneous_children_release_their_planner_files) :-
    private_tmp('abyss-concurrency-',Root),
    setup_call_cleanup(make_directory(Root),
      (numlist(1,3,Jobs),thread_create(start_overlapping_child(Root),Other,[]),
       call_cleanup(concurrent_maplist(solve_in(Root),Jobs),thread_join(Other,true)),
       directory_files(Root,Files),include(visible,Files,Artifacts),assertion(Artifacts==[])),
      delete_directory_and_contents(Root)).

test(worker_failures_retain_diagnostics) :-
    catch(heist_planner:security_plan([dock],[],[unknown_target(dock)],_),
          error(planner_error(process(exit(Code),Msg)),_),true),
    integer(Code),Code=\=0,string(Msg),sub_string(Msg,_,_,_,"unknown_target"),!.

test(timeout_terminates_and_reaps_the_only_python_process) :-
    heist_planner:python(Python),private_tmp('abyss-test-pid-',Marker),
    setup_call_cleanup(true,(
      % A real child writes its own PID before overstaying the deadline.
      Code='import os,pathlib,sys,time; pathlib.Path(sys.argv[1]).write_text(str(os.getpid())); time.sleep(5)',
      catch(heist_planner:with_process(Python,['-c',Code,Marker],0.45,_),
            error(planner_error(timeout),_),TimedOut=true),
      assertion(TimedOut==true),read_file_to_string(Marker,S,[]),number_string(PID,S),
      no_live_pid(Python,PID)),(exists_file(Marker)->delete_file(Marker);true)).

no_live_pid(Python,PID) :-
    (current_prolog_flag(windows,true)->
       Probe='import ctypes,sys; k=ctypes.windll.kernel32; k.OpenProcess.restype=ctypes.c_void_p; h=k.OpenProcess(0x100000,0,int(sys.argv[1])); sys.exit(1 if h and k.WaitForSingleObject(ctypes.c_void_p(h),0)==258 else 0)'
    ; Probe='import os,sys; exec("try:\\n os.kill(int(sys.argv[1]),0)\\nexcept ProcessLookupError:\\n sys.exit(0)"); sys.exit(1)'),
    process_create(Python,['-c',Probe,PID],[process(P),stdin(null),stdout(null),stderr(null)]),
    process_wait(P,Status),assertion(Status==exit(0)).
:- end_tests(heist_planner_io).

