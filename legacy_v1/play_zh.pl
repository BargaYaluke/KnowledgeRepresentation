:- encoding(utf8).
:- module(play_zh, [play/0, play/1]).
:- use_module(adventure, []).
:- use_module(web_game, []).
:- use_module(archive_zh, []).
:- use_module(library(intercept), [intercept_all/4]).
:- use_module(library(readutil), [read_line_to_string/2]).
:- use_module(library(random), [random_between/3]).

play :- random_between(0,4294967295,Seed), play(Seed).
play(Seed) :-
    maplist(utf8_pipe,[user_input,user_output]),
    with_output_to(string(_), once(adventure:start(Seed))),
    format('~n深渊档案　潜水种子 ~d~n',[Seed]),
    writeln('你是调查海底站事故的潜水员。取回档案室的黑匣子，带它抵达可用的出口，启动撤离。'),
    writeln('站内货运机器人是你的对手。工程机开门，搬运机负责运箱。黑匣子一旦落入货运滑槽，任务就会失败。'),
    writeln('你拿到黑匣子后，工程机会开启追踪，搬运机能在信号锁定时截停同舱的你。'),
    writeln('每回合你先行动。移动和拾取都会耗氧，随后机器人小组最多行动一次。'),
    writeln('W 北　A 西　S 南　D 东。输入数字执行操作，按回车确认。'),
    writeln('输入「地图」「计划」「背包」可免费查看情报。「退出」结束本次游戏。'),
    once(web_game:game_view(State)), display_turn(State).

% Windows terminals may already have native wide-character streams.
utf8_pipe(Stream) :-
    ( stream_property(Stream,tty(true)) -> true ; set_stream(Stream,encoding(utf8)) ).

display_turn(State) :-
    ( State.outcome == playing ->
      Zh=State.zh, get_dict(State.room,Zh.rooms,Here),
      format('~n【~s】第 ~d 回合　氧气 ~d / 20　下次基础耗氧 ~d~n',
             [Here,State.turn,State.oxygen,State.baseCost]),
      writeln(Zh.description), writeln(Zh.objective), writeln(Zh.forecast),
      maplist(writeln,Zh.signals),
      show_items('地面',State.floor,Zh.items),
      include(is_move,State.actions,Moves), maplist(move_label(Zh),Moves,MoveLabels),
      print_list('可走方向',MoveLabels),
      exclude(is_move,State.actions,Choices),
      forall(nth1(I,Choices,A), (action_label(Zh,A,Label), format('  ~d　~s~n',[I,Label]))),
      read_choice(State,Choices)
    ; writeln(''), writeln('【潜水报告】'), maplist(writeln,State.zh.report) ).

is_move(A) :- A.group == move.
key(n,"w","北"). key(w,"a","西"). key(s,"s","南"). key(e,"d","东").
opposite(n,s). opposite(s,n). opposite(e,w). opposite(w,e).

action_label(Zh,A,Label) :- atom_string(Id,A.command), get_dict(Id,Zh.actions,Label).
move_label(Zh,A,Label) :-
    key(A.direction,Key,_), string_upper(Key,Upper), action_label(Zh,A,Name),
    format(string(Label),'~s ~s',[Upper,Name]).
print_list(Title,Labels) :-
    ( Labels=[] -> Text="无" ; atomics_to_string(Labels,"　",Text) ),
    format('~w：~s~n',[Title,Text]).
show_items(Title,Items,Names) :-
    findall(Label,(member(I,Items),get_dict(I.id,Names,N),format(string(Label),'~s×~d',[N,I.qty])),Labels),
    print_list(Title,Labels).

read_choice(State,Choices) :-
    write('行动 > '), flush_output,
    read_line_to_string(user_input,Line),
    ( Line == end_of_file -> nl
    ; normalize_space(string(Text),Line), string_lower(Text,Input),
      handle(Input,State,Choices) ).

handle("退出",_,_) :- !, writeln('已结束潜水。').
handle("地图",State,Choices) :- !, show_map(State), read_choice(State,Choices).
handle("计划",State,Choices) :- !,
    writeln(State.zh.teamGoal),
    ( State.zh.plan=[] -> writeln(State.zh.forecast)
    ; forall(nth1(I,State.zh.plan,T),format('  ~d　~s~n',[I,T])) ),
    read_choice(State,Choices).
handle("背包",State,Choices) :- !,
    format('负重 ~d / ~d~n',[State.load,State.capacity]),
    show_items('装备',State.inventory,State.zh.items), read_choice(State,Choices).
handle(Input,State,Choices) :-
    ( chosen_action(Input,State,Choices,Action) ->
        Cmd=Action.command,
        intercept_all(Step,with_output_to(string(_),once(web_game:play_command(Cmd))),robot_step(Step),Executed),
        once(web_game:game_view(Next)),
        archive_zh:journal(command(Cmd),[],Next,Executed,Lines), maplist(writeln,Lines),
        display_turn(Next)
    ; writeln('这里无法执行该操作。请输入上面列出的方向键或编号，回合未推进。'),
      read_choice(State,Choices) ).

chosen_action(Input,State,_,A) :-
    key(Dir,Input,_), !, member(A,State.actions), is_move(A), A.direction == Dir.
chosen_action(Input,_,Choices,A) :-
    number_string(N,Input), integer(N), N > 0, nth1(N,Choices,A).

show_map(State) :-
    format('地点　　相邻通道（北上、东右）~n'),
    forall(member(R,State.rooms),
           ( get_dict(R.id,State.zh.rooms,Name),
             findall(Label,(member(L,State.links),edge(R.id,L,Dir,To),key(Dir,_,Compass),
                            get_dict(To,State.zh.rooms,Dest),
                            format(string(Label),'~s→~s',[Compass,Dest])),Routes),
             print_list(Name,Routes) )),
    P=State.positions, Names=State.zh.rooms,
    get_dict(P.diver,Names,D), get_dict(P.engineer,Names,E), get_dict(P.hauler,Names,H),
    format('潜水员在~s。工程机在~s，搬运机在~s。~n',[D,E,H]),
    ( State.locked==true -> writeln('档案室舱锁关闭。') ; writeln('档案室舱锁已开。') ),
    format('海沟入水耗氧（现在 / 下一回合 / 再下一回合）：~w~n',[State.tides]).

edge(Here,L,Dir,To) :-
    ( Here == L.from -> Dir=L.direction, To=L.to
    ; Here == L.to, opposite(L.direction,Dir), To=L.from ).
