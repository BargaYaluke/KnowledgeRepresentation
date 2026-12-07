// Build a pre-story expedition in an isolated browser identity. This API
// fixture only establishes the starting state; all later gameplay uses the
// actual UI, including the same Continue button used by a returning player.
'use strict';
async function seededStart(p,seed){
  const url=kind=>new URL('/api/'+kind,p.url()).href;
  const current=await (await p.request.get(url('state'))).json();
  const response=await p.request.post(url('start'),{data:{revision:current.revision,seed,mode:'open'}});
  if(!response.ok())throw Error('open expedition fixture '+response.status());
  const snapshot=await response.json();
  if(snapshot.state.campaign.format!=='open'||snapshot.state.campaign.seed!==seed)throw Error('unexpected open expedition');
  // Simulate a new tab for this same test identity. Clear transient UI state
  // only, otherwise a previously visited chapter or room may be restored.
  await p.evaluate(()=>{for(const k of Object.keys(sessionStorage))if(k.startsWith('heist.'))sessionStorage.removeItem(k)});
  await p.reload({waitUntil:'domcontentloaded',timeout:30000});await p.locator('#start:visible:enabled').click();
  await p.locator('#hq:visible').waitFor();return snapshot;
}
module.exports={seededStart};
