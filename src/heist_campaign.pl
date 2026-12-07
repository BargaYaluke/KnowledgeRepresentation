:- encoding(utf8).
:- module(heist_campaign, [new/2, new_story/2, command/4, view/2, migrate_checkpoint/2]).
:- use_module(heist_game, []).
:- use_module(library(lists)).

% A campaign is a value. The session adapter commits it only after the whole
% command succeeds. hours is travel time, never time spent deciding in the UI.
new(Seed, C) :-
    integer(Seed), between(0,4294967295,Seed),
    C = campaign{seed:Seed,hours:72,credits:0,battery:0,training:0,sorties:0,
        sites:[intel],roster:[lin,qiao],kits:[kit{id:lin,items:[shock-1]},kit{id:qiao,items:[cell-1]}],
        history:[],mode:hq,board:none,mission:none,fallen:[],impaired:[],scans:[],
        result:playing,reason:"岸上的指挥系统只剩 72 小时电力。林澈和乔安已在母船就位，首站是测绘站。"}.

% Rewind snapshots are complete worlds. Upgrade them alongside the current
% board so rewinding an old checkpoint cannot resurrect the radio penalty.
migrate_checkpoint(C,V) :-
    get_dict(board,C,B),is_dict(B),\+get_dict(layout,B,_),!,
    % No supported representation of this station exists. Expose the title
    % screen only; loading never writes or replaces the checkpoint on disk.
    new_story(C.seed,Fresh),
    V=Fresh.put(_{restartRequired:true,reason:"此存档使用已停止支持的地图。请开始新游戏。"}).
migrate_checkpoint(C,V) :-
    ( del_dict(tracks,C,S,Old) -> Base=Old.put(scans,S) ; Base=C ),
    foldl(migrate_snapshot,[board,roundStart,lastRound],Base,V).
migrate_snapshot(K,C,V) :-
    ( get_dict(K,C,W),is_dict(W) ->
        (get_dict(layout,W,_) -> heist_game:migrate_board(W,New),put_dict(K,C,New,V)
        ; put_dict(K,C,none,V))
    ; V=C ).

% Existing checkpoints are open expeditions. New story runs share the same
% board, equipment, command validator and PDDL planner, but have two sorties.
new_story(Seed,C) :-
    new(Seed,Base),C=Base.put(_{format:story,
        reason:"黑匣子中保存着人类的 DNA 档案。林澈和乔安将前往测绘站，在档案终端舱内取回设施目录。"}).
story(C) :- get_dict(format,C,story).
returned_directory(C) :- member(E,C.history),E.mission==intel,E.result==won,!.
story_destination(C,Dest) :- (returned_directory(C)->Dest=finale;Dest=intel).

site(intel,   "测绘站 · 取回设施目录", 12, 4).
site(archive, "档案站 · 回收事故黑匣子", 18, 8).
site(supply,  "物资站 · 回收物资", 12, 6).
site(detention,"拘留站 · 营救队友", 12, 2).
site(finale,  "主控站 · 上传核心", 0, 0).
deploy("deploy_intel",intel).
deploy("deploy_archive",archive).
deploy("deploy_supply",supply).
deploy("deploy_detention",detention).
deploy("deploy_finale",finale).
site_blurb(intel,"设施目录锁在档案终端舱。破解任务终端，把目录带回母船，即可前往档案站。").
site_blurb(archive,"寻找档案终端，把事故黑匣子带回撤离点。成功回收可获得较高经费。").
site_blurb(supply,"入侵物资终端并把补给带出站点，为下一次行动筹集经费。").
site_blurb(detention,"潜入拘留站，打开扣押舱，让失联队员随队撤离。").
site_blurb(finale,"启动上传后，留一人在核心主机舱结束回合。上传完成后，至少一名队员须乘救生钟撤离。").

price(cell,4). price(training,7).
field_view(B,V) :-
    heist_game:view(B,V0), assignment(B,V0,Steps),
    ( B.outcome==playing, \+terminal_known(B) ->
        ( B.mission==intel -> directory_brief(Summary) ; first_objective(B,Summary) )
    ; Summary=V0.objective ),
    % Quote current prices without disclosing the terminal's room.
    heist_game:resolve_terminal(B,normal,LocalCost), heist_game:resolve_terminal(B,remote,RemoteCost),
    (memberchk(relay,B.drained)->RelaySpent=true;RelaySpent=false),
    PowerInfo=_{capacity:12,local:LocalCost,remote:RemoteCost,terminal:B.shutter,relaySpent:RelaySpent},
    V=V0.put(_{ruleset:expedition,goals:Steps,objective:Summary,powerInfo:PowerInfo}).

% Objectives are a projection of records that already belong to the team.
% A discovery made out of order is credited when its objective is revealed.
% These predicates never control movement, rewards or the mission outcome.
:- meta_predicate goal_met(0,-).
goal_met(Goal,Value) :- (call(Goal)->Value=true;Value=false).
assignment(B,V,Steps) :-
    findall(Entry,(disclosed_goal(B,V,Id,Kind,Label,Done),
        goal_status(B,Id,Kind,Done,Status),
        Base=goal{id:Id,kind:Kind,label:Label,done:Done,status:Status},
        (Id==chip->Entry=Base.put(rewardCredits,3);Entry=Base)),Steps).
terminal_known(B) :- memberchk(B.terminal,B.known).
bell_known(B) :- memberchk(B.exit,B.known).
directory_brief("在档案终端舱内取回设施目录").
first_objective(B,Text) :-
    (B.mission==finale->Text="找到核心主机"
    ;B.mission==intel->Text="找到档案终端舱"
    ;B.mission==detention->Text="找到拘留舱";Text="找到任务终端").
disclosed_goal(B,_,terminal,required,Label,Done) :-
    ( B.mission==intel -> terminal_known(B) ; true ),
    first_objective(B,Label),goal_met(terminal_known(B),Done).
% A briefing may name a room by its function before anyone knows its position.
% Discovery and hacking never count as possession of the directory.
disclosed_goal(B,V,operation,required,Label,Done) :-
    B.mission==intel,
    goal_met((B.delivered==true;member(A,V.agents),member(I,A.inventory),I.id==intel),Done),
    ( Done==true -> Label="拾取设施目录"
    ; \+terminal_known(B) -> directory_brief(Label)
    ; B.shutter==sealed -> Label="破解终端，取出设施目录"
    ; member(at(R,intel,_),B.floor), R\==B.terminal,member(Place,V.rooms),Place.id==R,Place.known==true ->
        format(string(Label),"在~s拾取设施目录",[Place.name])
    ; Label="拾取设施目录" ).
disclosed_goal(B,V,operation,required,Label,Done) :-
    B.mission\==intel,
    terminal_known(B),
    ( B.mission==finale -> Label="上传核心",Done=B.uploaded
    ; B.mission==detention -> Label="解救队友",Done=B.rescued
    ; format(string(Label),"取得~s",[V.targetName]),
      goal_met((B.delivered==true;member(A,V.agents),member(I,A.inventory),I.name==V.targetName),Done) ).
disclosed_goal(B,_,bell,required,"找到救生钟",Done) :-
    terminal_known(B),goal_met(bell_known(B),Done).
disclosed_goal(B,_,extract,required,Label,Done) :-
    terminal_known(B),bell_known(B), B.shutter==unlocked,
    ( B.mission==finale -> Label="小队撤离"
    ; B.delivered==true,B.outcome==playing -> Label="撤出剩余队员"
    ; B.mission==detention -> Label="护送队友撤离"
    ; Label="携目标撤离" ),
    goal_met(B.outcome==won,Done).
disclosed_goal(B,_,chip,optional,"带出回收芯片",Done) :-
    (memberchk(B.safe,B.known) -> true; B.safeOpen==true -> true; B.bonus>0),
    goal_met(B.bonus>0,Done).

goal_status(_,_,_,true,done) :- !.
goal_status(B,_,optional,false,missed) :- B.outcome\==playing,!.
goal_status(B,_,required,false,failed) :- B.outcome\==playing,!.
goal_status(B,extract,required,false,failed) :-
    B.mission==detention,member(A,B.agents),A.id==B.captive,memberchk(A.status,[dead,captured]),!.
goal_status(_,_,_,false,active).
default_value(D,K,Default,V) :- (get_dict(K,D,Value)->V=Value;V=Default).
missing_captive(C,Captive) :- C.roster=[Alive],selectchk(Alive,[lin,qiao],[Captive]),
    default_value(C,fallen,[],Dead),\+memberchk(Captive,Dead).
can_deploy(C, M) :-
    C.mode == hq, C.result == playing,
    ( story(C) -> story_destination(C,M)
    ; M == finale -> C.hours =:= 0
    ; ( M==detention -> missing_captive(C,_) ; memberchk(M,C.sites) ),
      site(M,_,Cost,_), C.hours >= Cost, C.hours > 0 ).

command(C, Cmd, Out, Lines) :-
    \+ get_dict(restartRequired,C,true), C.result == playing, string(Cmd),
    ( C.mode == hq -> headquarters(C,Cmd,Out,Lines)
    ; C.mode == field, Cmd=="rewind_round" -> 
      rewind_available(C), Saved=C.lastRound,
      Out=C.put(_{board:Saved,roundStart:none,lastRound:none,rewinds:0}),
      format(string(Line),"已回到第 ~d 回合开始时。此后的行动、装备消耗和敌方部署均已撤回。本次出勤的回溯已用尽。",[Saved.turn]),Lines=[Line]
    ; C.mode == field,
      heist_game:perform(C.board,Cmd,B,Events),
      ( B.outcome == playing -> remember_round(C,B,Out), Lines=Events
      ; field_view(B,V),finish_mission(C.put(board,B),V,Out,Report),append(Events,[Report],Lines) )
    ), !.

% Keep at most the start of this round and one completed round. Cross-site
% travel, income and finalized extraction can never be duplicated by rewind.
rewind_available(C) :- get_dict(rewinds,C,1),is_dict(C.lastRound),C.board.phase==player.
remember_round(C,B,Out) :-
    ( member(D,B.agents),D.status==dead,member(P,C.board.agents),P.id==D.id,P.status\==dead ->
       Out=C.put(_{board:B,rewinds:0,roundStart:none,lastRound:none})
    ; get_dict(rewinds,C,1),B.turn>C.board.turn ->
       Out=C.put(_{board:B,lastRound:C.roundStart,roundStart:B})
    ; Out=C.put(board,B)).

headquarters(C,Cmd,Out,[Text]) :-
    deploy(Cmd,M), can_deploy(C,M),
    site(M,Name,Cost,_), Left is max(0,C.hours-Cost), N is C.sorties+1,
    ( N =:= 1 -> SiteSeed=C.seed
    ; SiteSeed is (C.seed+2654435761*(N-1)+Cost) mod 4294967296 ),
    % The scientists supply a charged upload core for the final story sortie.
    % In the open campaign this cost remains part of expedition preparation.
    (story(C),M==finale->Supply=5;Supply=3), P is Supply+C.battery*2,
    (M==finale->Alert=8;Alert is min(7,(72-C.hours)//8)),
    default_value(C,impaired,[],Impaired),default_value(C,scans,[],Scans),
    prepare_gear(C.training,C.kits,Kits),
    Base = config{mission:M,power:P,apMax:3,roster:C.roster,kits:Kits,startAlarm:Alert,impaired:Impaired,scans:Scans},
    ( M==detention -> member(Captive,[lin,qiao]), \+memberchk(Captive,C.roster),
                        Cfg=Base.put(captiveId,Captive) ; Cfg=Base ),
    heist_game:initial(SiteSeed,Cfg,Board),
    (story(C)->format(string(Text),"已抵达~s。",[Name])
    ;format(string(Text),"已抵达~s。队员就位，余下航程 ~d 小时。",[Name,Left])),
    Out=C.put(_{board:Board,mission:M,mode:field,hours:Left,sorties:N,reason:Text,
                roundStart:Board,lastRound:none,rewinds:1}).
headquarters(C,"upgrade_cell",Out,["已扩充电池。往后每次出勤的初始电力增加 2。"]) :-
    C.battery < 2, price(cell,Price), C.credits >= Price, Bal is C.credits-Price,
    Tier is C.battery+1, Out=C.put(_{battery:Tier,credits:Bal}).
headquarters(C,"upgrade_training",Out,["脉冲器补给已登记。每次出勤可为一名有空位且未携带脉冲器的队员补一枚。"]) :-
    C.training =:= 0, price(training,Price), C.credits >= Price, Bal is C.credits-Price,
    Out=C.put(_{training:1,credits:Bal}).
headquarters(C,"advance_window",Out,["已放弃剩余准备时间。主控站上行窗口现已开放。"]) :-
    \+story(C), C.sorties>0, C.hours>0, Out=C.put(_{hours:0,reason:"主控站上行窗口已开放。仍可使用经费整备，随后开始最终行动。"}).
headquarters(C,Cmd,Out,[Text]) :-
    shop(C,Cmd,Id,I,Cost,Text),add_kit(C.kits,Id,I,Kits),Bal is C.credits-Cost,
    Out=C.put(_{kits:Kits,credits:Bal,reason:Text}).

kit_item(cell,"便携电芯",2). kit_item(emp,"脉冲器",3). kit_item(shock,"电击枪",3).
call_sign(lin,"林澈"). call_sign(qiao,"乔安").
prepare_gear(1,Kits,Out) :-
    member(K,Kits),\+memberchk(emp-_,K.items),findall(Q,member(_-Q,K.items),Qs),sum_list(Qs,N),N<4,!,
    add_kit(Kits,K.id,emp,Out).
prepare_gear(_,Kits,Kits).
shop(C,Cmd,Id,I,Cost,Text) :-
    member(K,C.kits),Id=K.id,findall(Q,member(_-Q,K.items),Qs),sum_list(Qs,Used),Used<4,
    kit_item(I,N,Cost),C.credits>=Cost,call_sign(Id,Who),
    format(string(Cmd),"buy_~w_~w",[Id,I]),format(string(Text),"为~s补充~s · ~d 经费",[Who,N,Cost]).
add_kit(Kits,Id,I,New) :-
    select(K,Kits,Rest),K.id==Id,!,
    (selectchk(I-Q,K.items,Other)->N is Q+1;Other=K.items,N=1),
    New=[K.put(items,[I-N|Other])|Rest].
pack_home(V,Kits) :-
    findall(kit{id:Id,items:Items},(member(A,V.agents),A.status==escaped,Id=A.id,
        findall(I-Q,(member(S,A.inventory),I=S.id,kit_item(I,_,_),Q=S.qty),Items)),Kits).

evacuated(V,Ids) :-
    findall(Id,(member(A,V.agents),memberchk(A.status,[escaped,extracted,evacuated]),Id=A.id),Ids).
finish_mission(C,V,Out,Report) :-
    site(C.mission,Name,_,Reward), evacuated(V,Escaped),
    (get_dict(bonusCredits,V,Bonus)->true;Bonus=0),
    ( V.outcome == won -> Earn is Reward+Bonus ; Earn=Bonus ), Money is C.credits+Earn,
    length(Escaped,Count),
    ( story(C),C.mission==finale,V.outcome==won -> Summary="机器人中枢已摧毁，生还队员已返回母船。"
    ; story(C),C.mission==intel,V.outcome==won -> Summary="设施目录已交给母船上的科学组。"
    ; Summary=V.reason ),
    format(string(Report),"~s　~s　撤出 ~d 人，回收经费 ~d。",[Name,Summary,Count,Earn]),
    Event=_{mission:C.mission,result:V.outcome,report:Report,goals:V.goals},
    History=[Event|C.history],
    pack_home(V,Kits),
    default_value(C,fallen,[],Past),findall(Id,(member(A,V.agents),A.status==dead,Id=A.id),Now),append(Past,Now,Both),sort(Both,Dead),
    findall(Id,(member(A,V.agents),A.status==escaped,get_dict(apMax,A,1),Id=A.id),Impaired),
    findall(Id-N,(member(A,V.agents),A.status==escaped,get_dict(sightRounds,A,N),N>0,Id=A.id),Scans),
    Common=C.put(_{roster:Escaped,kits:Kits,history:History,credits:Money,reason:Report,fallen:Dead,impaired:Impaired,scans:Scans,
                   roundStart:none,lastRound:none,rewinds:0}),
    ( (V.outcome == lost ; Escaped == []) -> Out=Common.put(_{result:lost,mode:done})
    ; finish_survivors(C,V,Common,Out) ).

finish_survivors(C,V,Common,Out) :-
    ( C.mission == finale ->
        ( V.outcome == won -> End=won ; End=lost ),
        Out=Common.put(_{result:End,mode:done})
    ; story(C) -> story_destination(Common,Next), Out=Common.put(_{mode:hq,mission:none,board:none,sites:[Next]})
    ; accessible_sites(C,V,Sites), Out=Common.put(_{mode:hq,mission:none,board:none,sites:Sites}) ).

accessible_sites(C,V,Sites) :-
    ( C.mission == intel, V.outcome == won -> Sites=[archive,supply,intel]
    ; sort([supply,intel|C.sites],Sites) ).

story_progress(C,Beat) :-
    ( C.result\==playing -> Beat=C.result
    ; C.mode==hq -> (returned_directory(C)->Beat=debrief; C.history==[]->Beat=prologue;Beat=retry_intel)
    ; C.mission==intel -> (get_dict(directoryTaken,C.board,true)->Beat=return_intel;Beat=retrieve)
    ; C.board.uploaded==true -> Beat=escape
    ; Beat=upload ).

campaign_info(C,D) :-
    default_value(C,fallen,[],Fallen),default_value(C,impaired,[],Impaired),
    (story(C)->Format=story,story_progress(C,Beat);Format=open,Beat=none),
    D=_{format:Format,storyBeat:Beat,hours:C.hours,credits:C.credits,stage:C.sorties,battery:C.battery,training:C.training,
        roster:C.roster,history:C.history,mission:C.mission,summary:C.reason,seed:C.seed,fallen:Fallen,impaired:Impaired}.
view(C,V) :-
    del_dict(restartRequired,C,true,Fresh),!,view(Fresh,V0),
    V=V0.put(_{restartRequired:true,actions:[]}).
view(C,V) :-
    campaign_info(C,H),
    ( C.mode == hq -> findall(A,hq_action(C,A),Acts),
      (story(C)->(returned_directory(C)->Objective="前往主控站上传核心。";directory_brief(Objective))
      ;Objective="选择出勤目标，给最后的核心上传做准备。"),
      V=_{version:2,ruleset:expedition,seed:C.seed,turn:0,alarm:0,level:1,power:0,apMax:3,active:lin,
        phase:briefing,outcome:playing,reason:C.reason,objective:Objective,
        agents:[],rooms:[],links:[],enemies:[],radarContacts:[],actions:Acts,campaign:H}
    ; field_view(C.board,BV),
      ( C.mode == done -> V=BV.put(_{phase:over,outcome:C.result,reason:C.reason,campaign:H,actions:[]})
      ; (rewind_available(C)->
          append(BV.actions,[_{command:"rewind_round",group:support,ap:0,cost:0,
                 label:"回溯上一轮",detail:"返回上一回合开始时的位置、警戒与装备。每次出勤限一次。阵亡或结算后不能回溯。"}],Actions)
        ; Actions=BV.actions), V=BV.put(_{campaign:H,actions:Actions}) ) ).

hq_action(C,A) :-
    deploy(Cmd,M),can_deploy(C,M),site(M,Title,Cost,Reward),
    ( story(C) -> (M==intel -> Description="在档案终端舱内取回设施目录，再从救生钟船坞返回母船。"
                   ; Description="在核心主机舱上传核心。上传确认后全站警戒升至三级，从本站的救生钟船坞撤离。")
    ; site_blurb(M,B),format(string(Description),"~s　航程 ~d 小时 · 任务经费 ~d",[B,Cost,Reward]) ),
    A=_{command:Cmd,group:mission,target:M,label:Title,detail:Description}.
hq_action(C,_{command:"upgrade_cell",group:upgrade,label:"扩充电池 · 4 经费",detail:"每次入站时多带 2 电力，最多升级两次。"}) :-
    C.battery<2, price(cell,P), C.credits>=P.
hq_action(C,_{command:"upgrade_training",group:upgrade,label:"脉冲器补给 · 7 经费",detail:"之后每次出勤，给一名有空位且未带脉冲器的队员配发一枚。原有行动训练自动折算为此补给。"}) :-
    C.training=:=0, price(training,P), C.credits>=P.
hq_action(C,_{command:"advance_window",group:strategic,label:"放弃剩余航程，进入最终行动准备",detail:"不会再有准备任务。已获得的经费仍可用于整备。"}) :-
    \+story(C),C.sorties>0,C.hours>0.
hq_action(C,_{command:Cmd,group:upgrade,label:Text,detail:"装入指定队员的背包。用过的装备不会在下个站点自动补满。"}) :-
    shop(C,Cmd,_,_,_,Text).
