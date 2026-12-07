:- encoding(utf8).
:- use_module(heist_rules_tests, []).
:- use_module(compat_v2/compat_rules_tests, []).
:- ensure_loaded(heist_security_tests).
:- ensure_loaded(heist_layout_tests).
:- ensure_loaded(heist_planner_io_tests).
:- use_module(heist_campaign, []).
:- use_module(heist_store, []).
:- use_module(library(http/json)).
:- use_module(library(plunit)).
:- begin_tests(operations_campaign).

:- prolog_load_context(directory,D),directory_file_path(D,'expedition-fixture.json',F),assertz(fixture_file(F)).
fixture(D) :- fixture_file(F), setup_call_cleanup(open(F,read,S,[encoding(utf8)]),json_read_dict(S,D),close(S)).
batch(C,[],C).
batch(C,[Cmd|Tail],N) :-
    heist_campaign:view(C,V),once((member(A,V.actions),A.command==Cmd)),
    (heist_campaign:command(C,Cmd,Next,_) -> batch(Next,Tail,N)
    ;throw(error(failed_campaign_command(Cmd,C.mode,C.mission),_))).

test(hq_is_read_only_and_seeded) :-
    heist_campaign:new(42,C),heist_campaign:view(C,V),V.phase==briefing,
    heist_campaign:view(C,V2),V2.campaign.hours=:=72,length(V.actions,1),
    \+heist_campaign:command(C,"deploy_finale",_,_).
test(recovery_unlocks_stations_and_pays_once) :-
    fixture(F),heist_campaign:new(F.seed,C),batch(C,F.opening,H),H.mode==hq,H.credits=:=4,
    H.roster==[lin,qiao],memberchk(archive,H.sites),H.hours=:=60,
    batch(H,["upgrade_cell"],B),B.credits=:=0,B.battery=:=1,\+heist_campaign:command(B,"upgrade_cell",_,_).
test(retreat_keeps_survivors_without_reward) :-
    fixture(F),heist_campaign:new(F.seed,C),batch(C,F.retreat,H),
    H.mode==hq,H.result==playing,H.credits=:=0,H.history=[E],E.result==retreated,\+memberchk(archive,H.sites).
test(story_chip_occupies_last_cell_until_bell_and_is_redeemed_once) :-
    fixture(F),heist_campaign:new_story(F.seed,C),once(append(Prefix,["extract"],F.opening)),batch(C,Prefix,Ready),
    B=Ready.board,heist_game:active_agent(B,A),memberchk(intel-1,A.bag),
    heist_game:update_agent(B,A.put(bag,[intel-1,chip-1]),Loaded),heist_game:view(Loaded,Public),
    once((member(Carrier,Public.agents),Carrier.id==A.id)),Carrier.load=:=Carrier.capacity,Public.bonusCredits=:=0,
    batch(Ready.put(board,Loaded),["extract"],Home),Home.mode==hq,Home.credits=:=7,
    \+ (member(K,Home.kits),memberchk(chip-_,K.items)),
    batch(Home,["deploy_finale"],Next),Next.credits=:=7,Next.board.bonus=:=0,
    \+ (member(Agent,Next.board.agents),memberchk(chip-_,Agent.bag)).
test(purchased_equipment_reaches_next_deployment) :-
    fixture(F),heist_campaign:new(F.seed,C),batch(C,F.opening,H),batch(H,["buy_qiao_emp","deploy_supply"],S),
    S.credits=:=1,member(B,S.board.agents),B.id==qiao,memberchk(emp-1,B.bag),!.
test(stale_and_illegal_actions_leave_kb_unchanged,[cleanup(heist_store:forget(test))]) :-
    heist_store:snapshot(test,P),heist_store:write_run(test,P.revision,action("deploy_intel"),200-Q),
    heist_store:write_run(test,P.revision,action("deploy_intel"),409-New),New.revision=:=Q.revision,
    heist_store:write_run(test,Q.revision,action("unknown"),422-Rejected),Rejected.revision=:=Q.revision,Rejected.state =@= Q.state.
test(complete_campaign_through_public_actions) :-
    fixture(F),heist_campaign:new(F.seed,C),batch(C,F.opening,H),batch(H,F.ending,Win),
    Win.result==won,heist_campaign:view(Win,D),D.phase==over,D.outcome==won,
    D.actions==[], length(D.campaign.history,2),Win.roster==[lin,qiao].
test(rewind_before_casualty_restores_exact_board_once) :-
    heist_campaign:new(42,C), batch(C,["deploy_intel"],Entry),\+heist_campaign:command(Entry,"rewind_round",_,_),
    batch(Entry,["end_turn","switch:qiao","rewind_round"],Back),Back.board==Entry.board,Back.hours=:=Entry.hours,
    batch(Back,["end_turn"],Next),\+heist_campaign:command(Next,"rewind_round",_,_).
test(casualty_disables_rewind_and_cannot_be_rescued) :-
    heist_campaign:new(0,C),batch(C,["deploy_intel","move:control","move:gallery","move:walkway"],N),
    heist_campaign:view(N,V),once((member(A,V.agents),A.status==dead,A.id==lin)),
    \+heist_campaign:command(N,"rewind_round",_,_),
    \+heist_campaign:can_deploy(C.put(_{roster:[qiao],fallen:[lin]}),detention).
test(evacuated_wounds_and_only_unspent_scan_rounds_carry_into_next_sortie) :-
    heist_campaign:new(0,C),batch(C,["deploy_intel","move:control","move:gallery","move:walkway"],N),
    batch(N,["end_turn"],Later),B=Later.board,heist_game:agent(B,qiao,P),
    heist_game:update_agent(B,P.put(room,B.exit),AtBell),batch(Later.put(board,AtBell),["extract"],Home),
    batch(Home,["deploy_intel"],Next),Next.board.agents=[Survivor],
    Survivor.id==qiao,Survivor.cap=:=1,Survivor.sightRounds=:=2,Survivor.stance==covered,Home.fallen==[lin],!.

old_counter(A,Old) :- del_dict(sightRounds,A,N,B),Old=B.put(tracked,N).
test(v16_checkpoint_converts_remaining_broadcasts_including_rewinds_and_log) :-
    heist_campaign:new_story(42,C),batch(C,["deploy_intel"],Now),
    B=Now.board,B.agents=[Lin,Qiao],Q=Qiao.put(_{sightRounds:2,cap:1}),maplist(old_counter,[Lin,Q],Older),
    Sec=B.sec.put(_{reported:dock,agenda:cache([checked(dock)],steps([])),mode:investigate}),
    Old=B.put(_{agents:Older,sec:Sec}),del_dict(scans,Now,_,H),
    Campaign=H.put(_{board:Old,roundStart:Old,lastRound:Old,tracks:[qiao-2]}),
    (getenv('ABYSS_SAVE_DIR',Previous)->Before=some(Previous);Before=none),
    tmp_file(sight_checkpoint,Dir),Key=web('00000000-0000-4000-8000-000000000017'),
    setup_call_cleanup((make_directory(Dir),setenv('ABYSS_SAVE_DIR',Dir)),
      (heist_save:checkpoint(Key,9,Campaign,["乔安每轮最多 1 点行动力。接下来 3 次安保行动将收到其位置。"]),
       heist_save:restore(Key,9,Updated,[Note]),once(sub_string(Note,_,_,_,"舱图")),
       Updated.scans==[qiao-2],\+get_dict(tracks,Updated,_),
       forall(member(Board,[Updated.board,Updated.roundStart,Updated.lastRound]),
         (Board.sec.reported==none,Board.sec.agenda==none,
          heist_game:agent(Board,qiao,Agent),Agent.sightRounds=:=2,\+get_dict(tracked,Agent,_))),
       heist_campaign:view(Updated,V),length(V.radarContacts,2),
       heist_campaign:migrate_checkpoint(Updated,Updated)),
      (Key=web(Id),heist_save:file_for(Id,_,File),(exists_file(File)->delete_file(File);true),
       delete_directory(Dir),(Before=some(Prev)->setenv('ABYSS_SAVE_DIR',Prev);unsetenv('ABYSS_SAVE_DIR')))).
test(old_mid_sortie_checkpoint_keeps_old_map_and_commands) :-
    heist_campaign:new(42,C),compat_game:initial(42,Board),
    Old=C.put(_{mode:field,board:Board,mission:archive,roundStart:Board,lastRound:none,rewinds:1}),
    heist_campaign:view(Old,V),V.ruleset==classic,V.apMax=:=4,
    batch(Old,["peek:hub"],N),heist_campaign:view(N,After),After.ruleset==classic.
done_goal(V,Key,Done) :- once((member(G,V.goals),G.id==Key,Done=G.done)).
test(mission_checklist_does_not_mark_early_evacuation_as_final_victory) :-
    fixture(F),heist_campaign:new(F.seed,C),batch(C,F.opening,H),
    append(Setup,["install_core","end_turn"|_],F.ending),!,batch(H,Setup,B),
    batch(B,["install_core"],Installing),heist_campaign:view(Installing,I),
    done_goal(I,operation,false),done_goal(I,extract,false),
    batch(Installing,["end_turn"],Uploaded),heist_campaign:view(Uploaded,U),
    done_goal(U,operation,true),done_goal(U,extract,false),
    batch(H,F.ending,Won),heist_campaign:view(Won,W),
    forall((member(G,W.goals),G.kind==required),G.done==true).

goal_ids(V,Kind,IDs) :- findall(I,(member(G,V.goals),G.kind==Kind,I=G.id),IDs).
goal_state(V,ID,Status) :- once((member(G,V.goals),G.id==ID,G.status==Status)).
test(unexplored_survey_briefs_the_directory_without_revealing_its_location) :-
    heist_campaign:new(2576,C),batch(C,["deploy_intel"],F),heist_campaign:view(F,V),
    goal_ids(V,required,[operation]),goal_ids(V,optional,[]),goal_state(V,operation,active),
    V.goals=[G],G.label=="在档案终端舱内取回设施目录",V.objective==G.label,
    \+ (member(R,V.rooms),R.kind==terminal),\+sub_string(V.objective,_,_,_,"救生钟").
test(survey_directory_updates_after_cracking_pickup_and_dropping) :-
    fixture(F),append(Before,["hack","take:intel"|_],F.opening),!,
    heist_campaign:new_story(F.seed,C),batch(C,Before,Locked),heist_campaign:view(Locked,L),
    goal_state(L,terminal,done),once((member(LG,L.goals),LG.id==operation)),
    LG.label=="破解终端，取出设施目录",LG.done==false,
    batch(Locked,["hack"],Open),heist_campaign:view(Open,O),
    once((member(OG,O.goals),OG.id==operation)),OG.label=="拾取设施目录",OG.done==false,
    batch(Open,["take:intel"],Taken),heist_campaign:view(Taken,T),goal_state(T,operation,done),
    batch(Taken,["end_turn","move:locker","drop:intel"],Dropped),heist_campaign:view(Dropped,D),
    once((member(DG,D.goals),DG.id==operation)),once((member(Room,D.rooms),Room.id==locker)),
    format(string(Expected),"在~s拾取设施目录",[Room.name]),DG.label==Expected,DG.done==false.
test(early_bell_discovery_is_counted_when_terminal_is_found) :-
    heist_campaign:new(2576,C),fixture(F),batch(C,F.opening,H),
    append(ToBell,["move:mess"|AfterBell],F.ending),!,batch(H,ToBell,B),batch(B,["move:mess"],Bell),
    heist_campaign:view(Bell,Early),member(Room,Early.rooms),Room.kind==exit,Room.known==true,!,
    goal_ids(Early,required,[terminal]),
    append(BeforeTerminal,["move:berth"|_],AfterBell),!,batch(Bell,BeforeTerminal,Near),
    batch(Near,["move:berth"],At),heist_campaign:view(At,Mapped),
    goal_ids(Mapped,required,[terminal,operation,bell]),goal_state(Mapped,bell,done),goal_state(Mapped,operation,active).
test(known_safe_is_optional_and_its_reward_requires_actual_delivery) :-
    heist_campaign:new(42,C),batch(C,["deploy_intel"],F),
    B=F.board,A=B.safe,heist_campaign:field_view(B.put(known,[dock,A]),Survey),
    goal_ids(Survey,optional,[chip]),goal_state(Survey,chip,active),
    heist_campaign:field_view(B.put(_{known:[dock,A],safeOpen:true}),Open),goal_state(Open,chip,active),
    heist_campaign:field_view(B.put(_{known:[dock,A],safeOpen:true,bonus:3}),Paid),goal_state(Paid,chip,done),
    heist_campaign:field_view(B.put(_{known:[dock,A],safeOpen:true,outcome:retreated}),Left),goal_state(Left,chip,missed),
    heist_campaign:field_view(B.put(outcome,retreated),Unseen),goal_ids(Unseen,optional,[]).
test(retreat_before_finding_terminal_preserves_only_discovered_objectives) :-
    fixture(F),heist_campaign:new(F.seed,C),batch(C,F.retreat,H),H.history=[Sortie],
    goal_ids(Sortie,required,[operation]),goal_state(Sortie,operation,failed),H.credits==0.
test(rewind_hides_previously_disclosed_options) :-
    heist_campaign:new(2576,C),batch(C,["deploy_intel"],F),
    B=F.board,Changed=B.put(known,[dock,B.terminal,B.safe,B.exit]),
    N=F.put(_{board:Changed,lastRound:B}),heist_campaign:view(N,V),
    goal_state(V,chip,active),goal_state(V,bell,done),
    batch(N,["rewind_round"],Back),heist_campaign:view(Back,Round),
    goal_ids(Round,required,[operation]),goal_ids(Round,optional,[]).
test(detention_extraction_fails_if_freed_prisoner_is_lost) :-
    heist_game:initial(42,config{mission:detention,roster:[lin],captiveId:qiao},B),
    B.agents=[L],Q=L.put(_{id:qiao,status:dead}),
    W=B.put(_{agents:[L,Q],rescued:true,shutter:unlocked,known:[dock,B.terminal,B.exit]}),
    heist_campaign:field_view(W,V),goal_state(V,operation,done),goal_state(V,extract,failed),
    goal_state(V,bell,done).
:- end_tests(operations_campaign).

:- begin_tests(story_campaign).
:- prolog_load_context(directory,D),directory_file_path(D,'story-fixture.json',F),assertz(story_fixture_file(F)).
story_fixture(F) :- story_fixture_file(Path),setup_call_cleanup(open(Path,read,S,[encoding(utf8)]),json_read_dict(S,F),close(S)).
follow(C,Commands,N) :- plunit_operations_campaign:batch(C,Commands,N).
beat(C,Expected) :- heist_campaign:view(C,V),V.campaign.format==story,V.campaign.storyBeat==Expected.
missions(C,Keys) :- heist_campaign:view(C,V),findall(K,(member(A,V.actions),A.group==mission,K=A.command),Keys).

test(four_acts_follow_real_pickup_return_and_confirmation,[nondet]) :-
    story_fixture(F),heist_campaign:new_story(F.seed,C),beat(C,prologue),
    append(BeforeItem,["take:intel"|BringHome],F.opening),
    follow(C,BeforeItem,Before),beat(Before,retrieve),
    follow(Before,["take:intel"],Held),beat(Held,return_intel),
    follow(Held,BringHome,Home),beat(Home,debrief),missions(Home,["deploy_finale"]),
    \+heist_campaign:command(Home,"advance_window",_,_),
    \+heist_campaign:command(Home,"deploy_intel",_,_),
    append(BeforeConfirm,["install_core","end_turn"|Escape],F.ending),
    follow(Home,BeforeConfirm,Unlocked),beat(Unlocked,upload),
    follow(Unlocked,["install_core"],Installing),beat(Installing,upload),Installing.board.alarm<14,
    follow(Installing,["end_turn"],Confirmed),beat(Confirmed,escape),
    heist_campaign:view(Confirmed,V),V.alarm==V.alarmMax,V.level==3,V.coreStatus==confirmed,
    follow(Confirmed,Escape,Finished),beat(Finished,won),Finished.result==won.
test(empty_retreat_never_unlocks_finale_or_other_stations,[nondet]) :-
    story_fixture(F),heist_campaign:new_story(F.seed,C),follow(C,F.retreat,Back),
    beat(Back,retry_intel),missions(Back,["deploy_intel"]),
    forall(member(Cmd,["advance_window","deploy_archive","deploy_supply","deploy_detention","deploy_finale"]),
           \+heist_campaign:command(Back,Cmd,_,_)),
    % Story progression is earned by recovery, never by exhausting travel time.
    follow(Back.put(hours,0),["deploy_intel"],Retry),beat(Retry,retrieve).
test(dropped_directory_keeps_act_two_but_does_not_count_as_delivered,[nondet]) :-
    story_fixture(F),heist_campaign:new_story(F.seed,C),
    append(Before,["take:intel"|_],F.opening),follow(C,Before,Camp),follow(Camp,["take:intel","end_turn","drop:intel"],Dropped),
    beat(Dropped,return_intel),Dropped.board.delivered==false,memberchk(at(_,intel,1),Dropped.board.floor).
test(confirmed_upload_raises_even_level_one_and_reserve_enters_only_a_vacant_room,[nondet]) :-
    heist_game:initial(42,_{mission:finale},Base),
    W=Base.put(_{installed:true,alarm:0}),heist_game:settle_upload(W,Paused,_),
    Paused.uploaded==false,Paused.alarm==0,\+get_dict(reserve,Paused.sec,_),
    heist_game:patch_agent(W,_{room:W.terminal,stance:covered},Ready),heist_game:settle_upload(Ready,Max,_),
    Max.alarm==14,Max.uploaded==true,get_dict(reserve,Max.sec,R),
    \+heist_game:active_at(Max,R.at,_),heist_game:settle_upload(Max,Same,[]),Same==Max.
test(all_divers_dead_after_failed_extraction_is_not_a_story_victory,[nondet]) :-
    heist_campaign:new_story(42,C),follow(C,["deploy_intel"],Field),heist_campaign:view(Field,V),
    maplist(dead_crew,V.agents,Dead),heist_campaign:finish_mission(Field,V.put(_{agents:Dead,outcome:lost}),Done,_),
    beat(Done,lost),Done.roster==[].
dead_crew(A,D) :- D=A.put(status,dead).
:- end_tests(story_campaign).
