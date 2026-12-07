:- encoding(utf8).
:- module(play_zh,[play/0,play/1]).
:- use_module(adventure,[]).
:- use_module(library(readutil)).
play :- utf8_io,adventure:start,loop.
play(Seed) :- utf8_io,adventure:start(Seed),loop.
utf8_io :- set_stream(user_input,encoding(utf8)),set_stream(user_output,encoding(utf8)).
loop :-
    write('选择编号 / 地图 / 背包 / 计划 / 帮助 / 退出 > '),flush_output,
    read_line_to_string(user_input,L),
    ( L==end_of_file -> true
    ; normalize_space(string(T),L), (memberchk(T,["退出","quit","q"]) -> true
      ; dispatch(T),loop) ).
dispatch("地图") :- !,adventure:map.
dispatch("背包") :- !,adventure:inventory.
dispatch("计划") :- !,adventure:plan.
dispatch("帮助") :- !,adventure:instructions,adventure:actions.
dispatch("") :- !,adventure:look.
dispatch(T) :- (number_string(N,T),integer(N) -> adventure:choose(N);adventure:do(T)).
