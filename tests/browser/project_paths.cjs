'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..','..'),web=path.join(root,'web');
const campaign=path.join(root,'src','heist_campaign.pl');
const assetRoots=['js','css','fonts','images/rooms','images/story','images/ui'];
// Browser URLs use a flat namespace. Mirroring the public names here lets
// standalone canvas tests exercise the exact assets delivered by the server.
const files=new Map();
function asset(name){
  if(!files.size){
    for(const dir of assetRoots){
      const folder=path.join(web,'assets',dir);
      for(const e of fs.readdirSync(folder,{withFileTypes:true})){
        if(!e.isFile())continue;
        if(files.has(e.name))throw Error('Ambiguous asset: '+e.name);
        files.set(e.name,path.join(folder,e.name));
      }
    }
  }
  if(!files.has(name))throw Error('No such shipped asset: '+name);
  return files.get(name);
}
module.exports={web,campaign,asset};
