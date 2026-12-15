// Same public PBKDF2 verifier as the player's password dialog; no plaintext password.
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
const salt=Uint8Array.from(atob('sco0JKIcdJbyYMWy5ZdWfA=='),c=>c.charCodeAt(0));
const expected=Uint8Array.from(atob('wD/edV2WOyA7x8MbEORG/pt/y6gZwpkCDdGsUvMvFVo='),c=>c.charCodeAt(0));
export async function verifyPlayerPassword(password) {
  if(typeof password!=='string'||password.length>256)return false;
  const bytes=new TextEncoder().encode(password.trim());
  try {
    const actual=await pbkdf2Async(sha256,bytes,salt,{c:600000,dkLen:32,asyncTick:20});
    let difference=0;
    for(let i=0;i<32;i++)difference|=actual[i]^expected[i];
    actual.fill(0);
    return difference===0;
  } finally { bytes.fill(0); }
}