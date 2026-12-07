:- encoding(utf8).
:- module(web_server,[serve/0,serve/1]).
:- use_module(heist_store, []).
:- use_module(library(http/thread_httpd)).
:- use_module(library(http/http_dispatch)).
:- use_module(library(http/http_json)).
:- use_module(library(uuid)).
:- use_module(library(random)).
:- use_module(library(error)).
:- multifile user:file_search_path/2.
:- prolog_load_context(directory,Src), file_directory_name(Src,Root), directory_file_path(Root,web,Web),
   asserta(user:file_search_path(heist_web,Web)).
:- http_handler(root(.),static('heist.html'),[method(get)]).
:- http_handler(root('index.html'),static('heist.html'),[method(get)]).
:- http_handler(root('assets/'),asset,[prefix,method(get)]).
% A potentially expensive external plan and its temporary projection belong
% to a short-lived request thread, instead of the static-file worker pool.
:- http_handler(root(api/state),api(read),[method(get),spawn([])]).
:- http_handler(root(api/start),api(begin),[method(post),spawn([])]).
:- http_handler(root(api/action),api(command),[method(post),spawn([])]).

serve :- serve(8042).
serve(Port) :-
    must_be(between(1,65535),Port), Address='127.0.0.1':Port,
    setup_call_cleanup(http_server(http_dispatch,[port(Address)]),
      (format(user_error,'Abyss Archive / FIELD OPERATIONS  http://127.0.0.1:~d/~n',[Port]),thread_get_message(stop)),
      http_stop_server(Address,[])).

% The Windows MIME registry may not know WebP on a fresh course machine.
static(Name,Request) :-
    (file_name_extension(_,webp,Name) -> Opts=[mime_type('image/webp'),cache(false)]
    ; Opts=[cache(false)]),
    http_reply_file(heist_web(Name),Opts,Request).
asset(Request) :-
    (memberchk(path_info(Name),Request), atom_codes(Name,[First|Rest]),code_type(First,alnum),
     maplist(asset_char,Rest),file_name_extension(_,Ext,Name),asset_bucket(Ext,Bucket),
     atomic_list_concat([assets,Bucket,Name],'/',F),
     absolute_file_name(heist_web(F),_,[access(read),file_errors(fail),file_type(regular)])
     -> static(F,Request)
     ; throw(http_reply(not_found(asset)))).
asset_char(C) :- code_type(C,alnum),!.
asset_char(C) :- memberchk(C,[0'-,0'_,0'.]).

% Keep public URLs stable while serving basenames from these fixed directories.
asset_bucket(js,js).
asset_bucket(css,css).
asset_bucket(woff2,fonts).
asset_bucket(txt,fonts).
asset_bucket(svg,'images/ui').
asset_bucket(webp,'images/rooms').
asset_bucket(webp,'images/story').

% Persistent per-browser identity. Only a server-generated UUID is used as
% a filename. The cookie is restricted to this API and never read by JS.
identity(Request,Key,New) :-
    ( memberchk(cookie(Pairs),Request),memberchk(abyss_ops_v2=Id,Pairs),
      heist_save:valid_id(Id)
    -> New=false
    ; uuid(Id,[version(4)]),New=true ),
    Key=web(Id).
api(Op,Request) :-
    identity(Request,Key,Fresh),
    catch(dispatch(Op,Request,Key,Status,Reply),bad_request(M),(Status=400,Reply=_{error:M})),
    (Fresh==true -> Key=web(Id),
       format('Set-Cookie: abyss_ops_v2=~w; Path=/api; Max-Age=2592000; HttpOnly; SameSite=Strict~n',[Id])
    ; true),
    format('Cache-Control: no-store~n'),
    reply_json_dict(Reply,[status(Status)]).
dispatch(read,_,Key,200,Reply) :- !,heist_store:snapshot(Key,Reply).
dispatch(Op,Request,Key,Status,Reply) :-
    (memberchk(content_length(L),Request),between(1,4096,L)
      -> true ; throw(bad_request("请求体大小无效。"))),
    (catch(http_read_json_dict(Request,Data),_,fail),is_dict(Data),get_dict(revision,Data,N),
     integer(N),N>=0 -> true ; throw(bad_request("缺少有效的进度版本。"))),
    operation(Op,Data,Operation),heist_store:write_run(Key,N,Operation,Status-Reply).
operation(command,D,action(C)) :- get_dict(command,D,C),string(C),string_length(C,N),between(1,96,N),!.
operation(begin,D,Op) :-
    get_dict(seed,D,V),(V==null -> random_between(0,4294967295,Seed);integer(V),between(0,4294967295,V),Seed=V),
    ( get_dict(mode,D,Mode) ->
        (Mode=="story"->Op=begin_story(Seed);Mode=="open",Op=begin(Seed))
    ; Op=begin(Seed) ),!.
operation(_,_,_) :- throw(bad_request("指令或种子无效。")).
