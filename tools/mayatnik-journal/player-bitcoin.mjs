// LNURL-auth credentials are scoped to the callback host, including its subdomain.
import { secp256k1 } from '@noble/curves/secp256k1.js';
import { bech32, hex } from '@scure/base';
import qrcode from 'qrcode-generator';

const endpoint='https://media.1001100.online/mayatnik-api/checkpoints/bitcoin';
const encoder=new TextEncoder();
const random=()=>hex.encode(crypto.getRandomValues(new Uint8Array(32)));
export const digest=async value=>hex.encode(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value))));
const COOKIE='__Host-zerkalius-bitcoin', PENDING='__Host-zerkalius-pending';
const cookie=(name,value,ttl)=>name+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+ttl;
const TOKEN=/^[a-f0-9]{64}$/;
const lifetime=30*86400;
function read(request,name){
  const value=(request.headers.get('Cookie')||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(name+'='))?.slice(name.length+1);
  return TOKEN.test(value)?value:'';
}
const reply=(data,status=200,headers={})=>Response.json(data,{status,headers});
const expired=()=>reply({error:'Срок QR-кода истёк. Откройте новый код.'},410);
const denied=()=>reply({error:'Войдите через Bitcoin.'},401);
function encodeQR(k1,action){
  const url=endpoint+'/callback?tag=login&k1='+k1+'&action='+action;
  const lnurl=bech32.encode('lnurl',bech32.toWords(encoder.encode(url)),false).toUpperCase();
  const qr=qrcode(0,'M');
  qr.addData(lnurl,'Alphanumeric');
  qr.make();
  const size=qr.getModuleCount();
  const rows=Array.from({length:size},(_,y)=>Array.from({length:size},(_,x)=>qr.isDark(y,x)?'1':'0').join(''));
  return {lnurl,rows};
}
// All operations below run synchronously in a dedicated SQLite Durable Object.
// A signature authorizes one challenge. Only its originating browser can redeem it.
export function walletStore(storage,op,args){
  const sql=storage.sql, now=Date.now();
  const run=(statement,...values)=>sql.exec(statement,...values);
  const one=(...args)=>run(...args).toArray()[0];
  return storage.transactionSync(()=>{
    if(op==='init'){
      run('CREATE TABLE IF NOT EXISTS wallet_keys (pub TEXT PRIMARY KEY, owner TEXT NOT NULL)');
      run('CREATE INDEX IF NOT EXISTS wallet_owner ON wallet_keys(owner)');
      run('CREATE TABLE IF NOT EXISTS logins (token TEXT PRIMARY KEY, owner TEXT, pub TEXT, expires INTEGER)');
      run('CREATE INDEX IF NOT EXISTS login_expiration ON logins(expires)');
      run('CREATE TABLE IF NOT EXISTS challenges (k TEXT PRIMARY KEY, browser TEXT, expires INTEGER, pub TEXT, purpose TEXT, session TEXT, backup TEXT)');
      run('CREATE INDEX IF NOT EXISTS challenge_expiration ON challenges(expires)');
      run('CREATE TABLE IF NOT EXISTS works (id TEXT PRIMARY KEY, owner TEXT, created INTEGER, bytes INTEGER, complete INTEGER)');
      run('CREATE INDEX IF NOT EXISTS work_list ON works(owner,complete,created)');
      return true;
    }
    const {session,k,browser,pub,id}=args;
    if(op==='expired'){
      run('DELETE FROM challenges WHERE expires<=?',now);
      run('DELETE FROM logins WHERE expires<=?',now);
      return run('SELECT id FROM works WHERE complete=0 AND created<=? LIMIT 12',now-5*3600000).toArray();
    }
    if(op==='discard')return run('DELETE FROM works WHERE id=? AND complete=0',id).rowsWritten;
    if(op==='logout'){run('DELETE FROM logins WHERE token=?',session);return true}
    if(op==='sign'){
      return run('UPDATE challenges SET pub=? WHERE k=? AND pub IS NULL AND expires>?',pub,k,now).rowsWritten===1;
    }
    const user=session&&one('SELECT owner,pub FROM logins WHERE token=? AND expires>?',session,now);
    if(op==='start'){
      run('DELETE FROM challenges WHERE expires<=?',now);
      run('DELETE FROM logins WHERE expires<=?',now);
      if(args.link&&!user)return false;
      run('INSERT INTO challenges VALUES(?,?,?,NULL,?,?,NULL)',k,browser,now+120000,args.link?'backup':'login',args.link?session:'');
      return true;
    }
    if(op==='poll'){
      const challenge=one('SELECT * FROM challenges WHERE k=? AND browser=? AND expires>?',k,browser,now);
      if(!challenge||challenge.session&&(!user||challenge.session!==session))return null;
      if(!challenge.pub)return {pending:true};
      run('DELETE FROM challenges WHERE k=?',k);
      const key=challenge.pub;
      const existing=one('SELECT owner FROM wallet_keys WHERE pub=?',key);
      if(challenge.purpose==='backup'){
        if(existing)return {error:'Этот кошелёк уже связан с библиотекой. Выберите новый кошелёк.'};
        run("INSERT INTO challenges VALUES(?,?,?,NULL,'confirm',?,?)",args.next,browser,now+120000,session,key);
        return {confirm:true};
      }
      if(challenge.purpose==='confirm'){
        if(user.pub!==key||one('SELECT 1 FROM wallet_keys WHERE pub=?',challenge.backup))
          return {error:'Нужен тот же кошелёк, с которым вы вошли. Привязка отменена.'};
        // Retain the freshly confirmed key and replace any previous spare.
        run('DELETE FROM wallet_keys WHERE owner=? AND pub<>?',user.owner,key);
        run('DELETE FROM logins WHERE owner=? AND token<>?',user.owner,session);
        run('INSERT INTO wallet_keys VALUES(?,?)',challenge.backup,user.owner);
        return {linked:true};
      }
      const owner=existing?.owner||random();
      if(!existing)run('INSERT INTO wallet_keys VALUES(?,?)',key,owner);
      run('DELETE FROM logins WHERE token=?',session);
      run('INSERT INTO logins VALUES(?,?,?,?)',args.fresh,owner,key,now+lifetime*1000);
      return {ok:true};
    }
    if(!user)return null;
    const owner=user.owner;
    if(op==='session')return {owner,linked:!!one('SELECT 1 FROM wallet_keys WHERE owner=? AND pub<>?',owner,user.pub)};
    if(op==='reserve'){
      const usage=one('SELECT count(*) AS n,coalesce(sum(bytes),0) AS used FROM works WHERE owner=?',owner);
      if(usage.n>=128||usage.used+args.bytes>512*1024*1024)return false;
      run('INSERT INTO works VALUES(?,?,?,?,0)',id,owner,now,args.bytes);
      return true;
    }
    if(op==='mine'){
      return run('SELECT id FROM works WHERE owner=? AND complete=1 ORDER BY created DESC,id DESC LIMIT 25 OFFSET ?',owner,args.offset).toArray();
    }
    if(op==='owns')return !!one('SELECT 1 FROM works WHERE id=? AND owner=?',id,owner);
    if(op==='draft')return !!one('SELECT 1 FROM works WHERE id=? AND owner=? AND complete=0',id,owner);
    if(op==='finish')return run('UPDATE works SET complete=1 WHERE id=? AND owner=?',id,owner).rowsWritten===1;
    if(op==='remove')return run('DELETE FROM works WHERE id=? AND owner=?',id,owner).rowsWritten===1;
    throw Error('Unknown library operation');
  });
}

export async function walletContext(request,env){
  const store=env.EDITOR.get(env.EDITOR.idFromName('player-wallet-v1'));
  const token=read(request,COOKIE);
  const session=token?await digest('wallet:'+token):'';
  const call=(op,args={})=>store.wallet(op,{session,...args});
  return {session,call};
}
export async function bitcoinRoute(request,env,url,path){
  const action=path.join('/');
  if(url.origin!==new URL(endpoint).origin)return reply({error:'Используйте media.1001100.online.'},403);
  const {call}=await walletContext(request,env);
  if(action==='bitcoin/callback'&&request.method==='GET'){
    const fail=()=>reply({status:'ERROR',reason:'Invalid or expired login. Request a new QR code.'});
    const q=url.searchParams,k=q.get('k1'),key=q.get('key'),sig=q.get('sig');
    if(q.get('tag')!=='login'||!TOKEN.test(k)||!/^0[23][a-f0-9]{64}$/i.test(key)||!/^(?:[a-f0-9]{2}){8,72}$/i.test(sig))return fail();
    try{
      // LUD-04 signs 32 raw bytes. DER signatures may use either S value.
      const valid=secp256k1.verify(hex.decode(sig),hex.decode(k),hex.decode(key),{format:'der',prehash:false,lowS:false});
      if(valid&&await call('sign',{k,pub:await digest('link:'+key.toLowerCase())}))return reply({status:'OK'});
    }catch{}
    return fail();
  }
  if(request.method!=='POST'||request.headers.get('Origin')!=='https://1001100.online')return reply({},403);
  if(action==='logout'){
    await call('logout');
    return reply({ok:true},200,{'Set-Cookie':cookie(COOKIE,'',0)});
  }
  if(action==='session'){
    const user=await call('session');
    return user?reply({ok:true,linked:user.linked,account:user.owner.slice(0,10)}):denied();
  }
  if(action==='bitcoin/start'||action==='bitcoin/link'){
    const ip=request.headers.get('CF-Connecting-IP');
    if(!ip)return reply({},403);
    const delay=await env.LIMITS.get(env.LIMITS.idFromName('wallet:'+ip)).reserve();
    if(delay)return reply({error:'Новый QR-код будет доступен через '+delay+' с.'},429);
    const link=action==='bitcoin/link',k=random(),secret=random(),browser=await digest(secret);
    if(!await call('start',{k,browser,link}))return denied();
    return reply({k,...encodeQR(k,link?'link':'login')},200,{'Set-Cookie':cookie(PENDING,secret,300)});
  }
  if(action==='bitcoin/poll'){
    const secret=read(request,PENDING);
    if(!secret||!request.body||Number(request.headers.get('Content-Length'))>64)return expired();
    const input=request.body.getReader();
    let k='';
    for(;;){
      const {value,done}=await input.read();if(done)break;
      if(k.length+value.length>64){await input.cancel();return expired()}
      k+=new TextDecoder().decode(value);
    }
    if(!TOKEN.test(k))return expired();
    const next=random(),token=random();
    const result=await call('poll',{k,browser:await digest(secret),next,fresh:await digest('wallet:'+token)});
    if(!result)return expired();
    if(result.error)return reply(result,409);
    if(result.confirm)return reply({confirm:true,k:next,...encodeQR(next,'auth')});
    if(!result.ok)return reply(result);
    return reply(result,200,{'Set-Cookie':cookie(COOKIE,token,lifetime)});
  }
  return reply({},404);
}
