:- encoding(utf8).
:- module(archive_zh, [briefing/6, journal/5]).
:- use_module(adventure, []).

% Machine IDs are shared by the planner, terminal and browser. Only these
% presentation predicates turn game facts and executed steps into Chinese.
room(dock,     "潜艇泊位", "潜艇停在外闸旁。沿北侧梯井可到继电室。从这里撤离，需要先去控制室签发许可。").
room(hub,      "中央枢纽", "东侧是档案室。可以用一瓶氧气当场开锁，也可以往南去控制室用泵，或往北去调压舱用潜水服余氧泄压。").
room(archive,  "档案室",   "蓝灯照着黑匣子的托盘。踏入舱门时，潜水服会抄录货单。黑匣子占四格负重。").
room(supply,   "补给间",   "工作台存着备用氧气瓶和干扰器。背包限重六格，取物也会消耗一回合。").
room(control,  "控制室",   "压力泵可以打开档案室。带着黑匣子，在扫描受干扰时签发离站许可，还可从服务管获得五点氧气。").
room(transfer, "转运站",   "滑槽直通深水货线。若搬运机已取走黑匣子，带着货单和干扰器在这里截货。南侧引导绳通往海沟。").
room(trench,   "海沟",     "受困技师在引导绳旁等待。救援会额外用掉两点氧气。沿绳向西可到救生钟，机器人无法跟进海沟。").
room(bell,     "救生钟",   "将一整瓶氧气接入浮升气囊，带着黑匣子上浮。").
room(relay,    "继电室",   "一次性分流开关只能拨向一边。现在切断货运可拖延搬运机。也可保留熔丝，携黑匣子回来用事故编号启动医疗救生舱。").
room(manifold, "调压舱",   "泄压阀可用潜水服的两点额外氧气打开档案室，保留整瓶氧气。东侧通往医务舱。").
room(infirmary,"医务舱",   "救生舱接在北层应急回路上。继电室拨向医疗后，带着黑匣子就能从这里弹射上浮。").

item(black_box, "黑匣子").
item(oxygen_tank, "氧气瓶").
item(jammer, "干扰器").
role(engineer, "工程机").
role(hauler, "搬运机").
direction(n, "向北"). direction(s, "向南").
direction(w, "向西"). direction(e, "向东").

briefing(Room, End, Phase, Turn, Actions, Zh) :-
    room(Room,_,Description),
    findall(Id-Name, (adventure:room(Id,_,_),room(Id,Name,_)), RoomNames),
    findall(Id-Name, item(Id,Name), ItemNames),
    findall(Key-Name, (member(A,Actions), atom_string(Key,A.command), action_name(A,Name)), Labels),
    dict_create(RoomDict,rooms,RoomNames), dict_create(ItemDict,items,ItemNames),
    dict_create(ActionDict,actions,Labels),
    objective(End,Goal), team(Phase,Team,Steps), maplist(step_label,Steps,Plan),
    forecast(End,Phase,Turn,Steps,Forecast),
    findall(Note,signal(End,Room,Turn,Note),Signals),
    report(End,Room,Turn,Report),
    Zh = _{rooms:RoomDict,items:ItemDict,actions:ActionDict,description:Description,
           objective:Goal,teamGoal:Team,plan:Plan,forecast:Forecast,signals:Signals,report:Report}.

action_name(A, Text) :-
    ( get_dict(target,A,Target) ->
      room(Target,Name,_), direction(A.direction,D), string_concat(D,Name,Text)
    ; term_string(Term,A.command), command_name(Term,Text) ).

command_name(take(I),T) :- item(I,N), string_concat("拾取",N,T).
command_name(drop(I),T) :- item(I,N), string_concat("放下",N,T).
command_name(use(oxygen_tank),"使用氧气瓶（补 6 氧）").
command_name(use(jammer),"启动干扰器").
command_name(equalize(tank),"用一瓶氧气开锁").
command_name(equalize(pump),"启动压力泵").
command_name(equalize(manifold),"手动泄压（额外耗 2 氧）").
command_name(divert(freight),"熔断货运回路").
command_name(divert(medical),"为医疗救生舱供电").
command_name(authorize,"签发泊位许可").
command_name(intercept_cargo,"干扰货钳并截货").
command_name(vent,"排空备用瓶掩护").
command_name(rescue,"接上技师的救援绳").
command_name(escape,"启动撤离").
command_name(wait,"等待一回合").
command_name(retry,"重试规划器").

objective(End,Text) :- End \== playing, !, headline(End,Text).
objective(_, "赶在投送前，到转运站用货单和干扰器截回黑匣子。") :- adventure:device(cargo), !.
objective(_,Text) :- adventure:carried(black_box), !,
    ( adventure:device(medical_power) -> Text="医疗救生舱已通电。前往医务舱，带黑匣子上浮。"
    ; adventure:device(clearance) -> Text="携黑匣子返回潜艇泊位，启动撤离。"
    ; adventure:device(freight_diverted) -> Text="携箱撤离。在控制室用干扰器办理泊位许可，或留一瓶氧气乘救生钟。"
    ; Text="携箱撤离。可在控制室办理泊位许可，留一瓶氧气乘救生钟，或用保留的熔丝启动医疗舱。" ).
objective(_, "打开档案室舱锁，在搬运机之前拿到黑匣子。") :-
    adventure:pile(archive,black_box,_), \+ adventure:device(diver_lock), !.
objective(_,Text) :- adventure:pile(P,black_box,_), room(P,Name,_),
    format(string(Text),"抢在搬运机前，从~s取走黑匣子。",[Name]).

team(pending,"规划器等待重试",[]) :- !.
team(_,Team,Steps) :-
    adventure:mission(Signature,Result,_),
    ( Signature == recover -> Team="取回黑匣子并投送货线" ; Team="追踪并截停潜水员" ),
    ( Result=steps(Steps) -> true ; Steps=[] ).

step_label(move(R,_,P),T) :- role(R,N), room(P,D,_), format(string(T),"~s移向~s",[N,D]).
step_label('open-hatch'(_,_,_), "工程机释放装载舱门与备用瓶锁扣").
step_label('collect-box'(_,P),T) :- room(P,D,_), format(string(T),"搬运机在~s夹取黑匣子",[D]).
step_label('deposit-box'(_,_), "搬运机将黑匣子投入深水货线").
step_label('activate-tracking'(_,_), "工程机开启追踪阵列").
step_label('reset-clamp'(_,_), "工程机复位搬运机的货钳").
step_label('restore-grid'(_,_), "工程机在继电室恢复货运供电").
step_label(intercept(_,_), "搬运机截停潜水员").

forecast(End,_,_,_,"") :- End \== playing, !.
forecast(_,pending,_,_,"规划器已暂停。检查运行环境后重试，这一回合已保留。") :- !.
forecast(_,_,_,[intercept(hauler,P)|_],"警报：搬运机下一步可在这里截停你。先移动或启动干扰器。") :-
    adventure:position(diver,P), !.
forecast(_,_,Turn,Steps,T) :-
    nth1(N,Steps,'collect-box'(_,P)), !, At is Turn+N, room(P,D,_),
    format(string(T),"预计第 ~d 回合在~s取件。含本回合，你还能行动 ~d 次。",[At,D,N]).
forecast(_,_,Turn,Steps,T) :-
    nth1(N,Steps,'deposit-box'(_,_)), !, At is Turn+N,
    freight_hint(Hint),
    format(string(T),"第 ~d 回合投送，还可行动 ~d 次。~s",[At,N,Hint]).
forecast(_,_,_,[Next|_],T) :- !, step_label(Next,N), string_concat("下一步：",N,T).
forecast(_,_,_,[],"机器人目前没有可执行的计划。").

freight_hint("货钳已使用过手动解锁。") :- adventure:device(override_spent), !.
freight_hint("去档案室抄录货单，携干扰器到转运站截货。") :-
    \+ adventure:device(manifest_read), !.
freight_hint("已取得货单，还需要一台干扰器。") :- \+ adventure:carried(jammer), !.
freight_hint("在现场行动中截货，再从托盘取回黑匣子。") :-
    adventure:position(diver,transfer), adventure:position(hauler,transfer), !.
freight_hint("前往转运站，在搬运机投送前截货。").

signal(playing,_,_,"追踪阵列已锁定你的信号") :- adventure:device(tracking).
signal(playing,_,Turn,T) :- adventure:jam_until(Until), Left is Until-Turn, Left > 0,
    format(string(T),"下一次扫描受干扰 · 剩余 ~d 回合",[Left]).
signal(_,_,_,"已取得泊位许可") :- adventure:device(clearance).
signal(_,_,_,"已抄录货单") :- adventure:device(manifest_read).
signal(playing,_,_,"截货机会已用") :- adventure:device(override_spent).
signal(playing,_,_,"已系好技师的救援绳") :- adventure:device(crew_tethered).
signal(_,_,_,"货运断电，工程机需要到继电室复电") :- adventure:device(grid_offline).
signal(_,_,_,"货运已恢复，分流熔丝已用尽") :-
    adventure:device(freight_diverted), \+ adventure:device(grid_offline).
signal(_,_,_,"医疗救生舱已供电") :- adventure:device(medical_power).
signal(playing,Room,_,T) :- adventure:rack_side(Room),
    ( \+ adventure:device(rack_full) -> T="共用备用瓶架已空"
    ; adventure:rack_released -> T="舱壁的备用瓶架上有一整瓶氧气"
    ; T="备用瓶架被锁住。干扰器或工程机打开货舱门可解除锁扣" ).

headline(won,"携箱上浮").
headline(oxygen_lost,"潜水服氧气耗尽").
headline(box_lost,"货运滑槽关闭，黑匣子已被投送").
headline(captured,"搬运机已截停潜水员").
report(playing,_,_,[]) :- !.
report(End,P,T,[Title,Where,Resources,Box,Crew|Notes]) :-
    headline(End,Title), room(P,Place,_), adventure:dive(_,O,_,_),
    ( End == won -> format(string(Where),"撤离地点：~s",[Place]) ; format(string(Where),"最后位置：~s",[Place]) ),
    format(string(Resources),"行动 ~d 回合　剩余氧气 ~d / 20",[T,O]),
    custody(End,Box), technician(End,Crew),
    findall(Note,report_note(End,T,Note),Notes).
report_note(won,T,"达成速潜目标：九回合内撤离") :- T =< 9.
report_note(_,_, "供电记录：熔丝用于切断货运，医疗舱本次未获供电。") :- adventure:device(freight_diverted).
report_note(_,_, "供电记录：黑匣子的事故编号已通过验证，医疗舱获得应急电源。") :- adventure:device(medical_power).
report_note(box_lost,_, "复盘：留意取件预报。如果错过取件，可持货单和干扰器在转运站拦货。").
report_note(captured,_, "复盘：追踪启动后，搬运机能截停同舱的潜水员。留意下一步预报，及时移动或干扰扫描。").
report_note(oxygen_lost,_, "复盘：打开勘察可查看入沟潮汐；一瓶氧气最多补回六点，使用也要消耗一回合。").
custody(won,"黑匣子已送达海面。") :- !.
custody(box_lost,"黑匣子已进入深水货线。") :- !.
custody(_,"黑匣子仍在你的背包中。") :- adventure:carried(black_box), !.
custody(_,"黑匣子仍在搬运机上。") :- adventure:device(cargo), !.
custody(_,T) :- adventure:pile(P,black_box,_), room(P,N,_), format(string(T),"黑匣子留在~s。",[N]).
technician(End,T) :-
    ( adventure:device(crew_tethered) ->
      ( End == won -> T="技师随你平安抵达海面。" ; T="技师仍系在救援绳上，未能上浮。" )
    ; T="技师仍在海沟，求救信标持续发射。" ).

% Journal the actual accepted input and the robot step emitted by the engine.
% Inspecting a forecast never adds an execution to this record.
journal(begin(_),_,_,_,["通讯接通。潜艇已对接泊位。"]).
journal(command(C),Before,State,Steps,Lines) :-
    player_event(C,Before,State,Head),
    maplist(step_label,Steps,TeamEvents),
    ( State.phase == pending -> Tail=["规划器连接中断，重试可继续同一回合。"]
    ; State.outcome \== playing -> headline(State.outcome,Ending), Tail=[Ending]
    ; Tail=[] ),
    append([[Head],TeamEvents,Tail],Lines).

player_event("retry",_,_, "重新请求机器人计划。") :- !.
player_event(_,Facts,State,"操作条件不满足，回合没有推进。") :-
    memberchk(dive(T,_,_,_),Facts), State.turn =:= T, State.outcome == playing, !.
player_event(C,_,State,T) :-
    atom_string(Key,C),
    ( direction(Key,_) -> room(State.room,Name,_), format(string(T),"潜水员抵达~s。",[Name])
    ; term_string(Term,C), command_name(Term,Action), format(string(T),"潜水员：~s。",[Action]) ).
