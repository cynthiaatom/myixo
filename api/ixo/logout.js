import {BASE,parseCookies,clearSessionCookies} from '../../lib/ixo-client.js';
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
  const c=parseCookies(req);
  if(c.ixo_access) await fetch(BASE+'/auth/logout',{method:'POST',headers:{authorization:'Bearer '+c.ixo_access,'content-type':'application/json'},body:JSON.stringify({refresh_token:c.ixo_refresh||null}),redirect:'error',signal:AbortSignal.timeout(15000)}).catch(()=>{});
  clearSessionCookies(res);
  return res.status(200).json({connected:false});
}
