:- encoding(utf8).
:- module(heist_save,[restore/4,checkpoint/4]).
:- use_module(library(filesex)).
:- use_module(library(uuid)).
:- use_module(heist_campaign, []).

% Only the server writes these files. The browser may supply a UUID, never a
% file path or a Prolog term. Tests can use an isolated ABYSS_SAVE_DIR.
valid_id(Id) :-
    atom(Id),atom_codes(Id,Cs),length(Cs,36),
    forall(member(C,Cs),(between(0'0,0'9,C);between(0'a,0'f,C);C=:=0'-)).
save_folder(Dir) :-
    (getenv('ABYSS_SAVE_DIR',Custom) -> Dir=Custom
    ;getenv('LOCALAPPDATA',Base) -> directory_file_path(Base,'AbyssArchive/field-saves-v2',Dir)
    ;expand_file_name('~/.local/share/abyss-archive/field-saves-v2',[Dir])).
file_for(Id,Dir,File) :-
    valid_id(Id),save_folder(Dir),atom_concat(Id,'.run',Name),directory_file_path(Dir,Name,File).
restore(web(Id),Rev,World,J) :-
    file_for(Id,_,File),exists_file(File),
    setup_call_cleanup(open(File,read,S,[encoding(utf8)]),read_term(S,T,[syntax_errors(error)]),close(S)),
    T=abyss_checkpoint(2,Rev,Saved,Log),integer(Rev),is_dict(Saved,campaign),is_list(Log),
    heist_campaign:migrate_checkpoint(Saved,World),maplist(upgrade_notice,Log,J).
upgrade_notice(Line,New) :-
    ( string(Line),string_concat(Prefix,"接下来 3 次安保行动将收到其位置。",Line) ->
        string_concat(Prefix,"接下来 3 轮，舱图会标出所有机器人的位置。",New)
    ; New=Line ).
checkpoint(web(Id),Rev,World,J) :- !,
    file_for(Id,Dir,File),make_directory_path(Dir),uuid(TempId,[version(4)]),
    atomic_list_concat([File,TempId,tmp],'.',Temp),
    setup_call_cleanup(true,
        ( setup_call_cleanup(open(Temp,write,S,[encoding(utf8)]),
              write_term(S,abyss_checkpoint(2,Rev,World,J),
                 [quoted(true),ignore_ops(true),fullstop(true),nl(true)]),close(S)),
          rename_file(Temp,File) ),
        (exists_file(Temp)->delete_file(Temp);true)).
checkpoint(_,_,_,_).
