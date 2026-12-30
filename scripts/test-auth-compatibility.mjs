import assert from 'node:assert/strict';
import test from 'node:test';
import login,{PASSWORD_LOGIN_URL} from '../api/ixo/login.js';
import logout from '../api/ixo/logout.js';
import {BASE} from '../lib/ixo-client.js';
process.env.MYIXO_EMAIL_CODE_APPROVED='1';
const host='myixo.vercel.app',headers={host,origin:'https://'+host};
const options={email_code_enabled:true,google_auth_enabled:true,turnstile_site_key:null};
function response(){return {headers:{},statusCode:0,body:null,setHeader(k,v){this.headers[k]=v},getHeader(k){return this.headers[k]},status(n){this.statusCode=n;return this},json(d){this.body=d;return this}}}
const j=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers});
async function run(fn,req,steps){const old=globalThis.fetch;let n=0;globalThis.fetch=async (url,opts={})=>{const step=steps[n++];assert.ok(step,'Unexpected call '+url);assert.equal(url,step.path==='/auth/login'?PASSWORD_LOGIN_URL:BASE+step.path);assert.equal(opts.redirect,'error');if(step.inspect)step.inspect(opts);if(step.error)throw Error('network');return step.result};try{const res=response();await fn({headers,...req},res);assert.equal(n,steps.length);return res}finally{globalThis.fetch=old}}
const user={email:'test@example.invalid',full_name:'Synthetic',plan:'free'};
const tokens={access_token:'SYNTHETIC_ACCESS',refresh_token:'SYNTHETIC_REFRESH'};
const me={path:'/auth/me',result:j(user),inspect:o=>assert.equal(o.headers.authorization,'Bearer SYNTHETIC_ACCESS')};
test('pinned official password route and canonical data base',()=>{assert.equal(BASE,'https://api.ixo.chat/api/v1');assert.equal(PASSWORD_LOGIN_URL,'https://app.ixo.chat/api/v1/auth/login')});
test('discover methods without exposing provider security configuration',async()=>{const r=await run(login,{method:'GET'},[{path:'/auth/login-options',result:j(options)}]);assert.equal(r.statusCode,200);assert.deepEqual(r.body,{email_code_enabled:true,google_auth_enabled:true,security_check_required:false});assert.match(r.headers['Cache-Control'],/no-store/)});
test('password contract preserves case and password whitespace',async()=>{const r=await run(login,{method:'POST',body:{email:' Case@Example.invalid ',password:' pass +& '}},[{path:'/auth/login',result:j(tokens),inspect:o=>{assert.equal(o.method,'POST');assert.equal(o.headers['content-type'],'application/x-www-form-urlencoded');assert.deepEqual([...new URLSearchParams(o.body)],[['username','Case@Example.invalid'],['password',' pass +& ']])}},me]);assert.equal(r.statusCode,200);assert.deepEqual(r.body,{connected:true,user});assert.equal(JSON.stringify(r.body).includes('SYNTHETIC'),false);assert.equal(r.headers['Set-Cookie'].length,2);assert.ok(r.headers['Set-Cookie'].every(c=>c.includes('HttpOnly')&&c.includes('SameSite=Strict')))});
test('401 does not claim wrong password or leak upstream detail',async()=>{const r=await run(login,{method:'POST',body:{email:user.email,password:'synthetic'}},[{path:'/auth/login',result:j({detail:'PRIVATE'},401)}]);assert.equal(r.statusCode,401);assert.match(r.body.error,/declined/);assert.doesNotMatch(JSON.stringify(r.body),/PRIVATE/);assert.equal(r.headers['Set-Cookie'],undefined)});
test('request code uses login-only body, explicit action',async()=>{const r=await run(login,{method:'POST',body:{action:'request_code',email:user.email}},[{path:'/auth/login-options',result:j(options)},{path:'/auth/email-code/request',result:j({challenge_id:'SYNTHETIC_CHALLENGE',resend_after:60}),inspect:o=>assert.deepEqual(JSON.parse(o.body),{email:user.email})}]);assert.equal(r.statusCode,200);assert.deepEqual(r.body,{challenge_id:'SYNTHETIC_CHALLENGE',resend_after:60});assert.equal(r.headers['Set-Cookie'],undefined)});
test('code confirmation follows official contract and verifies account',async()=>{const r=await run(login,{method:'POST',body:{action:'confirm_code',challenge_id:'SYNTHETIC_CHALLENGE',code:'123456'}},[{path:'/auth/login-options',result:j(options)},{path:'/auth/email-code/confirm',result:j(tokens),inspect:o=>assert.deepEqual(JSON.parse(o.body),{challenge_id:'SYNTHETIC_CHALLENGE',code:'123456'})},{...me,result:j(user)}]);assert.equal(r.statusCode,200);assert.deepEqual(r.body,{connected:true,user})});
test('provider captcha cannot be bypassed',async()=>{const r=await run(login,{method:'POST',body:{action:'request_code',email:user.email}},[{path:'/auth/login-options',result:j({...options,turnstile_site_key:'PUBLIC_CAPTCHA_SITE_KEY'})}]);assert.equal(r.statusCode,403)});
test('provider email code disabled',async()=>{const r=await run(login,{method:'POST',body:{action:'request_code',email:user.email}},[{path:'/auth/login-options',result:j({...options,email_code_enabled:false})}]);assert.equal(r.statusCode,403)});
test('invalid input and cross-origin fail before upstream calls',async()=>{for(const req of [{method:'POST',headers:{host,origin:'https://other.invalid'},body:{email:user.email,password:'synthetic'}},{method:'POST',headers:{host},body:{action:'request_code',email:user.email}},{method:'POST',body:{action:'confirm_code',challenge_id:'c',code:'bad'}},{method:'POST',body:{action:'request_code',email:'not-email'}}]){const r=await run(login,req,[]);assert.ok([400,403].includes(r.statusCode))}});
test('reject incomplete token pair without cookies',async()=>{const r=await run(login,{method:'POST',body:{email:user.email,password:'synthetic'}},[{path:'/auth/login',result:j({access_token:'SYNTHETIC_ACCESS'})}]);assert.equal(r.statusCode,502);assert.equal(r.headers['Set-Cookie'],undefined)});
test('profile verification failure does not set cookies',async()=>{const r=await run(login,{method:'POST',body:{email:user.email,password:'synthetic'}},[{path:'/auth/login',result:j(tokens)},{path:'/auth/me',result:j({},401)}]);assert.equal(r.statusCode,502);assert.equal(r.headers['Set-Cookie'],undefined)});
test('upstream rate limit honored and safe error returned',async()=>{const r=await run(login,{method:'POST',body:{email:user.email,password:'synthetic'}},[{path:'/auth/login',result:j({detail:'PRIVATE'},429,{'retry-after':'90'})}]);assert.equal(r.statusCode,429);assert.equal(r.headers['Retry-After'],'90');assert.doesNotMatch(JSON.stringify(r.body),/PRIVATE/)});
test('network failure is sanitized',async()=>{const r=await run(login,{method:'POST',body:{email:user.email,password:'synthetic'}},[{path:'/auth/login',error:true}]);assert.equal(r.statusCode,502);assert.equal(r.headers['Set-Cookie'],undefined)});
test('logout uses canonical base and clears all historical cookie paths',async()=>{const r=await run(logout,{method:'POST',headers:{...headers,cookie:'ixo_access=SYNTHETIC_ACCESS; ixo_refresh=SYNTHETIC_REFRESH'}},[{path:'/auth/logout',result:j({ok:true}),inspect:o=>assert.deepEqual(JSON.parse(o.body),{refresh_token:'SYNTHETIC_REFRESH'})}]);assert.equal(r.statusCode,200);assert.equal(r.headers['Set-Cookie'].length,3);assert.ok(r.headers['Set-Cookie'].every(c=>c.includes('Max-Age=0')))});

test('email-code approval gate defaults closed',async()=>{
  delete process.env.MYIXO_EMAIL_CODE_APPROVED;
  try{
    const opt=await run(login,{method:'GET'},[{path:'/auth/login-options',result:j(options)}]);
    assert.equal(opt.body.email_code_enabled,false);
    for(const action of ['request_code','confirm_code']){
      const r=await run(login,{method:'POST',body:{action}},[]);
      assert.equal(r.statusCode,403);
    }
  }finally{process.env.MYIXO_EMAIL_CODE_APPROVED='1'}
});

test('official-route rejection is not retried on another host',async()=>{const r=await run(login,{method:'POST',body:{email:user.email,password:'synthetic'}},[{path:'/auth/login',result:j({},403)}]);assert.equal(r.statusCode,403);assert.equal(r.headers['Set-Cookie'],undefined)});
test('official-route cookie-only or unsupported session fails closed',async()=>{const r=await run(login,{method:'POST',body:{email:user.email,password:'synthetic'}},[{path:'/auth/login',result:j({ok:true})}]);assert.equal(r.statusCode,502);assert.equal(r.headers['Set-Cookie'],undefined)});
