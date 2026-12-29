'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, 'bit-split.html'), 'utf8');
const source = html.match(/<script\b[^>]*\bid=["']solver["'][^>]*>([\s\S]*?)<\/script\s*>/i);
assert.ok(source, 'HTML must contain script#solver');
const context = vm.createContext({});
vm.runInContext(source[1], context);
const solve = vm.runInContext('solve', context);

const ones = s => [...s].filter(c => c === '1').length;
const fits = (s, r, mirror) => s.length === r.length &&
  (r.ones === null || ones(s) === r.ones) &&
  (!mirror || s === [...s].reverse().join(''));

// Independent oracle: enumerate every cut mask, then assign the pieces to
// individual rule slots. No solver pruning or permutation algorithm is reused.
function oracle(bits, rules, { ring, reorder, mirror, needle, whole }) {
  const slots = rules.flatMap(r => Array.from({ length: r.count }, () => r));
  const found = new Set();
  for (let start = 0; start < (ring ? bits.length : 1); start++) {
    const rotated = bits.slice(start) + bits.slice(0, start);
    for (let mask = 0; mask < 2 ** (bits.length - 1); mask++) {
      const parts = [];
      let from = 0;
      for (let i = 1; i <= bits.length; i++) {
        if (i === bits.length || (mask & (1 << (i - 1)))) {
          parts.push(rotated.slice(from, i));
          from = i;
        }
      }
      if (parts.length !== slots.length) continue;
      if (needle && !parts.some(s => whole ? s === needle : s.includes(needle))) continue;
      function assign(i, used) {
        if (i === parts.length) return true;
        for (let j = 0; j < slots.length; j++) {
          if ((!reorder && j !== i) || used.has(j) || !fits(parts[i], slots[j], mirror)) continue;
          used.add(j);
          if (assign(i + 1, used)) return true;
          used.delete(j);
        }
        return false;
      }
      if (assign(0, new Set())) found.add(parts.join('|'));
    }
  }
  return [...found].sort();
}

function actual(bits, rules, options) {
  const found = [];
  let ticks = 0;
  for (const result of solve(bits, rules, options)) {
    assert.ok(++ticks < 1000000, 'generator must terminate on small inputs');
    if (result === null) continue;
    assert.ok(Number.isInteger(result.start));
    assert.ok(result.start >= 0 && result.start < bits.length);
    if (!options.ring) assert.equal(result.start, 0);
    const lengths = Array.from(result.lengths);
    assert.ok(lengths.every(n => Number.isInteger(n) && n > 0));
    assert.equal(lengths.reduce((a, b) => a + b, 0), bits.length);
    const rotated = bits.slice(result.start) + bits.slice(0, result.start);
    let offset = 0;
    found.push(lengths.map(n => {
      const part = rotated.slice(offset, offset + n);
      offset += n;
      return part;
    }).join('|'));
  }
  assert.equal(new Set(found).size, found.length, 'duplicate decompositions');
  return found.sort();
}

function check(bits, rules, options) {
  assert.deepEqual(actual(bits, rules, options), oracle(bits, rules, options),
    JSON.stringify({ bits, rules, options }));
}

test('1001100: circular palindrome example 010|0110', () => {
  const rules = [{ length: 3, count: 1, ones: 1 }, { length: 4, count: 1, ones: 2 }];
  const options = { ring: true, reorder: false, mirror: true };
  assert.ok(actual('1001100', rules, options).includes('010|0110'));
  check('1001100', rules, options);
});

test('all bit strings up to six bits against independent exhaustive cuts', () => {
  for (let n = 1; n <= 6; n++) {
    const schemes = [
      [{ length: n, count: 1, ones: null }],
      [{ length: 1, count: n, ones: null }],
    ];
    if (n >= 2) {
      schemes.push([{ length: 1, count: 1, ones: 1 }, { length: n - 1, count: 1, ones: null }]);
      // Overlapping conditions of the same length must not duplicate results.
      schemes.push([{ length: 1, count: n - 1, ones: null }, { length: 1, count: 1, ones: 0 }]);
    }
    if (n >= 4) schemes.push([{ length: 1, count: n - 2, ones: null }, { length: 2, count: 1, ones: 1 }]);
    for (let value = 0; value < 2 ** n; value++) {
      const bits = value.toString(2).padStart(n, '0');
      for (const rules of schemes) {
        for (const ring of [false, true]) for (const reorder of [false, true]) for (const mirror of [false, true]) {
          check(bits, rules, { ring, reorder, mirror });
        }
      }
    }
  }
});

test('repeated lengths may interleave when reordered', () => {
  const rules = [{ length: 1, count: 2, ones: 1 }, { length: 2, count: 2, ones: 0 }];
  assert.deepEqual(actual('100100', rules, { reorder: true }), ['1|00|1|00']);
  assert.deepEqual(actual('100100', rules, {}), []);
  check('010101', [{ length: 2, count: 3, ones: 1 }], { ring: true });
});

test('automatic lengths use all bits and put the extra bits last', () => {
  const evenRows = vm.runInContext('evenRows', context);
  const sizes = (n,k) => Array.from(evenRows(n,k), ([size,count]) => Array(count).fill(size)).flat();
  assert.deepEqual(sizes(7,2), [3,4]);
  assert.deepEqual(sizes(8,2), [4,4]);
  assert.deepEqual(sizes(8,3), [2,3,3]);
  assert.deepEqual(sizes(3,4), []);
  for (let n=1; n<=100; n++) for (let k=1; k<=n; k++) {
    const split = sizes(n,k);
    assert.equal(split.length,k);
    assert.equal(split.reduce((a,b) => a+b,0),n);
    assert.ok(Math.min(...split)>0 && Math.max(...split)-Math.min(...split)<=1);
  }
});

test('a fragment belongs to a single part, with optional exact match', () => {
  const halves = [{length:4, count:2, ones:null}];
  assert.deepEqual(actual('01010000', halves, {needle:'101'}), ['0101|0000']);
  assert.deepEqual(actual('01010000', halves, {needle:'101',whole:true}), []);
  assert.deepEqual(actual('00101000', halves, {needle:'101'}), []);
  const rules = [1,2,3].map(length => ({length, count:1, ones:null}));
  for (let i=0; i<64; i++) for (const whole of [false,true]) {
    for (const needle of ['0','01','101']) {
      check(i.toString(2).padStart(6,'0'),rules,{ring:true,reorder:true,needle,whole});
    }
  }
});

const assemble = vm.runInContext('assemble', context);
function assemblies(parts, n, opts) {
  const rows = [];
  for (const result of assemble(parts,n,opts)) {
    if (!result) continue;
    const joined = result.parts.join('');
    assert.equal(joined.length,n);
    rows.push(opts.differentCuts ? result.parts.join('|') : joined);
  }
  return rows.sort();
}
test('assembly respects leading zeros, inventory, repetitions and ambiguous cuts', () => {
  assert.deepEqual(assemblies(['010','0110'],7,{}), ['0100110','0110010']);
  assert.deepEqual(assemblies(['010','0110'],6,{}), ['010010']);
  assert.deepEqual(assemblies(['010','0110'],6,{repeat:false}), []);
  assert.deepEqual(assemblies(['0','00'],2,{}), ['00']);
  assert.deepEqual(assemblies(['0','00'],2,{differentCuts:true}), ['00','0|0']);
  assert.deepEqual(assemblies(['0','0','1'],3,{requireAll:true}), ['001','010','100']);
});
test('assembly versus independent exhaustive enumeration', () => {
  for (const parts of [['0','1'],['0','00','10'],['01','01','1'],['10','010','1','0']]) {
    for (let n=1;n<=8;n++) for (const repeat of [true,false])
      for (const requireAll of [true,false]) for (const differentCuts of [true,false]) {
        const found = new Set();
        function visit(path,remaining) {
          const word = path.join('');
          if (word.length > n) return;
          if (word.length === n) {
            if (!requireAll || !remaining.length) found.add(differentCuts ? path.join('|') : word);
            return;
          }
          for (const part of repeat ? parts : remaining) {
            const tail = remaining.slice(), i = tail.indexOf(part);
            if (i >= 0) tail.splice(i,1);
            visit(path.concat(part),tail);
          }
        }
        visit([],parts);
        assert.deepEqual(assemblies(parts,n,{repeat,requireAll,differentCuts}),[...found].sort());
      }
  }
});

test('0111 from 0011 and 010 uses contiguous fragments of both sources', () => {
  const pool = ['0011','010'];
  for (const repeat of [true,false]) {
    const options = {fragments:true, repeat, requireAll:!repeat};
    const rows = Array.from(assemble(pool,4,options)).filter(Boolean);
    const row = rows.find(a => a.parts.join('')==='0111');
    assert.deepEqual(Array.from(row.parts), ['011','1']);
    assert.deepEqual(Array.from(row.origins), [0,1]);
  }
  assert.ok(!assemblies(pool,4,{fragments:false}).includes('0111'));
  assert.deepEqual(assemblies(['010'],2,{fragments:true,repeat:false}),['01','10']);
});

test('fragment sets and origins agree with all contiguous intervals for small inputs', () => {
  for (const pool of [['00'],['01','10'],['0','0','1'],['001','10']]) {
    for (let n=1;n<=5;n++) for (const repeat of [true,false])
      for (const requireAll of [true,false]) for (const differentCuts of [true,false]) {
        const found = new Set(), actual = [];
        const key = path => path.join(differentCuts ? '|' : '');
        function visit(path, left, used) {
          if (!left) {
            if (!requireAll || used.size === pool.length) found.add(key(path));
            return;
          }
          pool.forEach((p,i) => {
            if (!repeat && used.has(i)) return;
            for (let a=0; a<p.length; a++) for (let b=a+1;b<=p.length && b-a<=left;b++)
              visit(path.concat(p.slice(a,b)),left-(b-a),new Set([...used,i]));
          });
        }
        visit([],n,new Set());
        for (const row of assemble(pool,n,{repeat,requireAll,differentCuts,fragments:true})) {
          if (!row) continue;
          const distinct = new Set(row.origins);
          if (!repeat) assert.equal(distinct.size,row.parts.length);
          if (requireAll) assert.equal(distinct.size,pool.length);
          row.parts.forEach((s,i)=>assert.ok(s.length && pool[row.origins[i]].includes(s)));
          actual.push(key(row.parts));
        }
        assert.deepEqual(actual.sort(),[...found].sort());
      }
  }
});

test('unspecified lengths versus all positive length compositions', () => {
  const solveOpen = vm.runInContext('solveOpen',context);
  for (const slots of [
    [{length:null,zeros:2},{length:null,zeros:1}],
    [{length:null,zeros:null},{length:2,zeros:1},{length:null,zeros:0}],
    [{length:null,zeros:null},{length:null,zeros:1},{length:null,zeros:null}]
  ]) for(let x=0;x<32;x++) for(const reorder of [true,false]) {
    const bits=x.toString(2).padStart(5,'0');
    const opts={ring:true,reorder,mirror:x%3===0,needle:x%2?'01':''};
    const expected=new Set(), result=[];
    function visit(rules,left) {
      if (rules.length === slots.length) {
        if (!left) for (const s of oracle(bits,rules,opts)) expected.add(s);
        return;
      }
      const slot = slots[rules.length];
      for (let length=1;length<=left;length++) {
        if ((slot.length && slot.length!==length) || slot.zeros>length) continue;
        visit(rules.concat({length,count:1,ones:slot.zeros===null?null:length-slot.zeros}),left-length);
      }
    }
    visit([],5);
    for(const row of solveOpen(bits,slots,opts)) {
      if(!row)continue;
      let pos=row.start;
      result.push(row.lengths.map(n=>(bits+bits).slice(pos,pos+=n)).join('|'));
    }
    assert.deepEqual(result.sort(),[...expected].sort());
  }
});

const fromEarlier = vm.runInContext('fromEarlier',context);
test('previous lines: compare with independent rotations and substring enumeration', () => {
  const pools = [['001','10'],['11','01','11'],['0','010'],['0011','010']];
  for (const pool of pools) for (const rotate of [false,true]) for (const fragments of [false,true]) {
    const choices = pool.map(s => {
      const words = new Set();
      for (let i=0; i<(rotate?s.length:1); i++) {
        const turned=s.slice(i)+s.slice(0,i);
        if (fragments) {
          for (let a=0;a<s.length;a++) for(let b=a+1;b<=s.length;b++) words.add(turned.slice(a,b));
        } else words.add(turned);
      }
      return words;
    });
    for (const repeat of [false,true]) for (let value=0;value<16;value++) {
      const target=value.toString(2).padStart(4,'0'), minimumTwo = value%3===0;
      const rows=pool.concat(target,target).map((bits,i)=>({bits,no:i+1}));
      const expected=[],actual=[];
      function visit(tail,used,path) {
        if (!tail && (!minimumTwo || path.length>=2)) expected.push(path.join('|'));
        choices.forEach((words,i)=>{
          if (!repeat && used.has(i)) return;
          for (const word of words) if (tail.startsWith(word)) {
            visit(tail.slice(word.length),new Set([...used,i]),path.concat((i+1)+'/'+word));
          }
        });
      }
      visit(target,new Set(),[]);
      let previous=0;
      for (const route of fromEarlier(rows,pool.length,{rotate,fragments,repeat,minimumTwo})) {
        if (!route) continue;
        assert.ok(route.length>=previous);
        previous=route.length;
        for (const {source,shift,offset,value} of route) {
          assert.ok(source.no<=pool.length);
          if (!rotate) assert.equal(shift,0);
          const turned=source.bits.slice(shift)+source.bits.slice(0,shift);
          assert.equal(turned.slice(offset,offset+value.length),value);
        }
        actual.push(route.map(e=>e.source.no+'/'+e.value).join('|'));
      }
      assert.deepEqual(actual.sort(),expected.sort());
    }
  }
});
