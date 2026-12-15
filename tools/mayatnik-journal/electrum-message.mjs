// Electrum 4.8.4 bitcoin.usermessage_magic and verify_usermessage_with_address.
import { secp256k1 } from '@noble/curves/secp256k1.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { ripemd160 } from '@noble/hashes/legacy.js';
import { base64, bech32, createBase58check, hex } from '@scure/base';

const encoder=new TextEncoder();
const base58=createBase58check(sha256);
const hash160=data=>ripemd160(sha256(data));
const magic=encoder.encode('\x18Bitcoin Signed Message:\n');
const actions={
  login:'Sign in to my library',
  backup:'Add this key to a library',
  confirm:'Authorize full library access for a new backup key'
};
export const isElectrum=k=>typeof k==='string'&&/^electrum-(login|backup|confirm)-[0-9a-f]{64}$/.test(k);
export const electrumRequest=k=>{
  const [,purpose,nonce]=k.split('-');
  return {k,prefix:'https://1001100.online | '+actions[purpose]+' | No payment | '+nonce+' | '};
};
export function verifyElectrum(k,address,signature){
  if(!isElectrum(k)||typeof address!=='string'||typeof signature!=='string'||
    !/^(?:[13][1-9A-HJ-NP-Za-km-z]{25,34}|bc1q[a-z0-9]{38})$/.test(address)||
    !/^[A-Za-z0-9+/]{87}=$/.test(signature))return null;
  try{
    const raw=base64.decode(signature),header=raw[0];
    if(raw.length!==65||header<27||header>42)return null;
    const text=encoder.encode(electrumRequest(k).prefix+address);
    // A single-byte CompactSize is sufficient for these fixed-length challenges.
    if(text.length>=253)return null;
    const hash=sha256(sha256(Uint8Array.of(...magic,text.length,...text)));
    const compact=raw.slice(1);
    raw[0]=(header-27)&3;
    const point=secp256k1.Signature.fromBytes(raw,'recovered').recoverPublicKey(hash);
    const key=point.toBytes(true);
    if(!secp256k1.verify(compact,hash,key,{prehash:false,lowS:false,format:'compact'}))return null;
    const h=hash160(point.toBytes(header>=31));
    // Electrum's software keystore also uses 31–34 for compressed SegWit keys.
    // Explicit BIP-137 script headers must match the supplied address class.
    let expected;
    if(address.startsWith('1')&&header<=34){
      expected=base58.encode(Uint8Array.of(0,...h));
    }else if(address.startsWith('3')&&header>=31&&header<=38){
      expected=base58.encode(Uint8Array.of(5,...hash160(Uint8Array.of(0,20,...h))));
    }else if(address.startsWith('bc1q')&&(header>=39||header>=31&&header<=34)){
      expected=bech32.encode('bc',[0,...bech32.toWords(h)]);
    }
    if(address!==expected)return null;
    return 'electrum:'+hex.encode(sha256(key));
  }catch{return null}
}
