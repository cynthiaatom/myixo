import {BASE,setSessionCookies} from '../../lib/ixo-client.js';
const json=async r=>r.json().catch(()=>({}));
// Closed until the provider's live email-code abuse controls have been qualified.
const emailCodeApproved=()=>process.env.MYIXO_EMAIL_CODE_APPROVED==='1';
// Match the password endpoint observed in the official browser login. Do not retry
// credentials against other origins on rejection, spoof browser headers or bypass provider controls.
export const PASSWORD_LOGIN_URL='https://app.ixo.chat/api/v1/auth/login';
const request=(path,options={})=>fetch(BASE+path,{...options,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
const passwordRequest=body=>fetch(PASSWORD_LOGIN_URL,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
const post=(path,body)=>request(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
const options=async()=>{const r=await request('/auth/login-options');if(!r.ok)throw Error('options unavailable');return json(r)};
const safeError=(res,r,phase)=>{
  const status=r.status;
  const retry=Number(r.headers.get('retry-after'));
  if(status===429&&Number.isFinite(retry)&&retry>0)res.setHeader('Retry-After',String(Math.ceil(retry)));
  const message=status===429?'Too many attempts. Please wait before trying again.':status>=500?'iXo authentication is temporarily unavailable.':phase==='password'&&status===401?'iXo declined password sign-in. Check your login on the official iXo site. MY iXo could not establish a delegated session.':phase==='confirm'?'iXo could not verify this code. Check it or request a new code.':'iXo could not complete this sign-in request. Check the official iXo site.';
  return res.status(status>=400&&status<600?status:502).json({error:message,auth_status:status});
};
async function complete(res,r,phase){
  if(!r.ok)return safeError(res,r,phase);
  const d=await json(r);
  if(typeof d.access_token!=='string'||!d.access_token||typeof d.refresh_token!=='string'||!d.refresh_token)
    return res.status(502).json({error:'iXo did not return a supported delegated session. Use the official iXo site.'});
  const meR=await request('/auth/me',{headers:{authorization:'Bearer '+d.access_token}});
  if(!meR.ok)return res.status(502).json({error:'iXo signed in but could not verify the account. No session was stored.'});
  const me=await json(meR);
  if(typeof me.email!=='string'||!me.email)return res.status(502).json({error:'iXo did not return a verified account profile.'});
  setSessionCookies(res,d);
  return res.status(200).json({connected:true,user:{email:me.email,full_name:me.full_name,plan:me.plan}});
}
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store, no-cache, must-revalidate');
  try{
    if(req.method==='GET'){
      const d=await options();
      return res.status(200).json({email_code_enabled:emailCodeApproved()&&d.email_code_enabled===true&&!d.turnstile_site_key,google_auth_enabled:d.google_auth_enabled===true,security_check_required:!!d.turnstile_site_key});
    }
    if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
    // Browser requests must originate from this deployment. Provider controls remain authoritative.
    const host=req.headers?.host,origin=req.headers?.origin;
    if(!host||!origin||origin!=='https://'+host)
      return res.status(403).json({error:'Sign in from this My iXo website.'});
    const {email,password,action='password',challenge_id,code}=req.body||{};
    const address=typeof email==='string'?email.trim():'';
    if(action==='request_code'){
      if(!emailCodeApproved())return res.status(403).json({error:'Use password sign-in or the official iXo site.'});
      if(!address||address.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))return res.status(400).json({error:'Enter your iXo email address.'});
      const d=await options();
      if(d.email_code_enabled!==true||d.turnstile_site_key)return res.status(403).json({error:'Email code sign-in requires the official iXo site.'});
      const r=await post('/auth/email-code/request',{email:address});
      if(!r.ok)return safeError(res,r,'request');
      const data=await json(r);
      if(typeof data.challenge_id!=='string'||!data.challenge_id)return res.status(502).json({error:'iXo did not return a sign-in challenge.'});
      return res.status(200).json({challenge_id:data.challenge_id,resend_after:Math.max(30,Number(data.resend_after)||60)});
    }
    if(action==='confirm_code'){
      if(!emailCodeApproved())return res.status(403).json({error:'Use password sign-in or the official iXo site.'});
      if(typeof challenge_id!=='string'||!challenge_id||challenge_id.length>1024||typeof code!=='string'||!/^[0-9]{6}$/.test(code))return res.status(400).json({error:'Enter the six-digit sign-in code.'});
      const d=await options();
      if(d.email_code_enabled!==true||d.turnstile_site_key)return res.status(403).json({error:'Complete the security check on the official iXo site.'});
      return await complete(res,await post('/auth/email-code/confirm',{challenge_id,code}),'confirm');
    }
    if(action!=='password')return res.status(400).json({error:'Unsupported sign-in method.'});
    if(!address||address.length>254||typeof password!=='string'||!password||password.length>4096)return res.status(400).json({error:'Email and password are required.'});
    const body=new URLSearchParams({username:address,password}).toString();
    return await complete(res,await passwordRequest(body),'password');
  }catch{return res.status(502).json({error:'Could not reach iXo authentication securely. Please try later or sign in on the official iXo site.'})}
}
