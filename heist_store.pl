:- encoding(utf8).
:- module(heist_store,[snapshot/2, write_run/4, forget/1, reset_terminal/2, terminal_action/2]).
:- use_module(heist_campaign, []).
:- use_module(heist_save, []).
:- use_module(library(lists)).
:- use_module(library(random)).

% The KB is partitioned by player session. Commit public state and the
% tactical facts in the same transaction; a rejected input never mutates it.
:- dynamic run_header/4, mission_fact/3.
:- meta_predicate locked(+,0).

locked(Key,Goal) :- term_to_atom(Key,Name), with_mutex(Name,Goal).
snapshot(Key,P) :- locked(Key,(ensure(Key),load(Key,N,C,Journal),reply(C,N,Journal,[],P))).
write_run(Key,Expected,Op,Response) :-
    locked(Key,(ensure(Key),load(Key,N,C,Journal),
        (Expected =\= N -> reply(C,N,Journal,[],P), Response=409-P.put(error,"此窗口的进度已过期。已同步。")
        ; fresh_campaign(Op,Next) ->
          Rev is N+1, Lines=["新战役已建立。"], store(Key,Rev,Next,Lines),
          reply(Next,Rev,Lines,Lines,P),Response=200-P
        ; Op=action(Cmd), heist_campaign:command(C,Cmd,Next,Lines) ->
          append(Journal,Lines,All), trim_log(All,J), Rev is N+1,store(Key,Rev,Next,J),
          reply(Next,Rev,J,Lines,P),Response=200-P
        ; reply(C,N,Journal,[],P),Response=422-P.put(error,"当前条件下无法执行这项行动。")
        ))).
fresh_campaign(begin(Seed),Next) :- heist_campaign:new(Seed,Next).
fresh_campaign(begin_story(Seed),Next) :- heist_campaign:new_story(Seed,Next).
trim_log(All,J) :- length(All,L), Drop is max(0,L-100), length(Prefix,Drop), append(Prefix,J,All).
reply(C,N,Journal,Lines,_{revision:N,state:V,logZh:Lines,journal:Journal}) :- heist_campaign:view(C,V).
ensure(Key) :- run_header(Key,_,_,_), !.
ensure(Key) :- heist_save:restore(Key,N,C,J),!,commit_memory(Key,N,C,J).
ensure(Key) :- random_between(0,4294967295,Seed),heist_campaign:new_story(Seed,C),
    store(Key,0,C,["指挥系统上线。"]).
load(Key,N,C,Journal) :-
    run_header(Key,N,H,Journal),
    ( H.board = stored(Tag) ->
        findall(K-V,mission_fact(Key,K,V),Pairs),dict_pairs(Board,Tag,Pairs),C=H.put(board,Board)
    ; C=H ).
store(Key,N,C,Journal) :-
    heist_save:checkpoint(Key,N,C,Journal),commit_memory(Key,N,C,Journal).
commit_memory(Key,N,C,Journal) :-
    (is_dict(C.board) -> dict_pairs(C.board,Tag,Pairs),Header=C.put(board,stored(Tag))
    ; Header=C,Pairs=[]),
    transaction((retractall(run_header(Key,_,_,_)),retractall(mission_fact(Key,_,_)),
        assertz(run_header(Key,N,Header,Journal)),
        forall(member(K-V,Pairs),assertz(mission_fact(Key,K,V))))).
forget(Key) :- locked(Key,transaction((retractall(run_header(Key,_,_,_)),retractall(mission_fact(Key,_,_))))).
reset_terminal(Seed,P) :- snapshot(console,Old),write_run(console,Old.revision,begin_story(Seed),200-P).
terminal_action(Cmd,P) :- snapshot(console,Old),write_run(console,Old.revision,action(Cmd),200-P).
