:- encoding(utf8).
:- module(security_demo,[demo/0]).
:- use_module('../src/heist_security').
:- use_module('../src/heist_game',[]).

% The first phase runs in a real generated mission. Independent sighting/
% cover examples then use the same four-room geometry to make causality
% reproducible. They exercise the production external planner and executor.
demo :-
    writeln('ABYSS ARCHIVE / EXTERNAL PLANNER TRACE'),
    heist_game:initial(42,W),
    heist_game:perform(W,"end_turn",Played,_),must(Played.phase==player),
    show('1. Real 15-room seed 42: executed first phase',Played.sec.steps),
    Spec=spec([dock-hub,hub-pump,pump-gallery],[dock,hub,pump],[pump,gallery]),
    security_initial(42,Spec,S),
    Open=[contact(qiao,pump,open)],Covered=[contact(qiao,pump,covered)],
    security_preview(Spec,S,Open,0,Mode,steps(Plan)),
    must(Mode==investigate),must(memberchk(transmit(drone,pump),Plan)),
    must(memberchk(inspect(guard,pump),Plan)),
    show('2. Four-room training station: joint plan for an exposed diver at pump',Plan),
    security_phase(Spec,S,Open,0,First,Dead,_),
    show('Executed live: intercept immediately after second paid response',First.steps),
    must(Dead==[qiao]),must(memberchk(intercept(guard,pump),First.steps)),
    security_phase(Spec,S,Covered,0,Hidden,Survived,_),
    must(Survived==[]),must(\+memberchk(intercept(_,_),Hidden.steps)),
    show('3. Same start, already behind cover: no optical report and no lethal contact',Hidden.steps),
    security_report(S,qiao,pump,Reported),
    security_phase(Spec,Reported,[contact(qiao,gallery,covered)],0,R1,[],_),
    security_phase(Spec,R1,[contact(qiao,gallery,covered)],0,R2,[],_),
    must(memberchk(inspect(guard,pump),R2.steps)),
    show('4. Diver left a previously reported room: investigate without inventing a capture',R2.steps),
    writeln('PASS. Separate AP budgets, cooperative response, cover and stale evidence verified.').
show(Title,X) :- nl,writeln(Title),format('  ~q~n',[X]).
:- meta_predicate must(0).
must(G) :- (once(G)->true;throw(error(demonstration_failed(G),security_demo:demo/0))).

