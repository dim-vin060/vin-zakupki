"use strict";
const assert = require("node:assert/strict");
const {solve, csv, checkDraft} = require("../optimizer.js");
const example = require("../examples/office.json");

const d = structuredClone(example);
const a = solve(d);
assert.equal(a.best.total,3716000);
assert.deepEqual(a.best.ids,[0,1]);
assert.equal(a.single.total - a.best.total,142500);
assert.deepEqual(a.tips,[{j:2,threshold:82500}]);
d.shops[2].fee = "825";
assert.equal(solve(d).allowed[1].total,3716000);
d.shops[2].fee = "824,99";
assert.equal(solve(d).best.total,3715999);
d.shops[2].fee = "0";
assert.equal(solve(d).best.total,3633500);
assert.deepEqual(solve(d).best.ids,[1,2]);
d.limit=1;
assert.equal(solve(d).best.total,3648500);

d.rows = [{name:"A",qty:"3",prices:["1,01","",""]},{name:"B",qty:"5",prices:["","","0"]}];
assert.throws(()=>solve(d),/лимит/);
d.limit=2;
d.shops[0].fee = "1 000,13";
assert.equal(solve(d).best.total,100316);
assert.equal(solve(d).single,undefined);
d.rows[1].prices[2]="";
assert.throws(()=>solve(d),/нет ни одной цены/);
d.rows[1].prices[2]="0";
for(const bad of ["-1","1,002","1e4","NaN","1000001","12 34","1.2.3"]) {
  d.rows[0].prices[0] = bad;
  assert.throws(()=>solve(d));
}
d.rows[0].prices[0]="1.01";
d.rows[0].name='=2+2;"тест"';
assert.ok(csv(d,solve(d)).includes('"\'=2+2;""тест"""'));
assert.throws(()=>checkDraft({}));
assert.throws(()=>checkDraft({...example,rows:Array(101).fill(example.rows[0])}));
const max = structuredClone(example);
max.rows = Array(100).fill({name:"A",qty:"99999",prices:["1000000","",""]});
assert.equal(solve(max).best.total,999990000090000);
console.log("OK · example, breakeven, validation, CSV and upper bounds");

// Independent oracle. Enumerate all row allocations, then charge delivery once per used shop.
let seed=2027;
function rand(n) {
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return (seed>>>8)%n;
}
for(let t=0;t<500;t++) {
  const x = structuredClone(example);
  x.limit = 1+rand(3);
  x.rows.length=1+rand(6);
  x.shops.forEach(s=>s.fee=String(rand(6)));
  for(const r of x.rows) {
    r.qty=String(1+rand(8));
    r.prices=r.prices.map(()=>rand(4) ? String(rand(12)) : "");
  }
  const exact = new Map();
  function visit(i,used,sum) {
    if(i===x.rows.length) {
      const key=[...used].sort().join();
      const total=100*(sum+[...used].reduce((z,j)=>z+Number(x.shops[j].fee),0));
      exact.set(key,Math.min(exact.get(key)??Infinity,total));
      return;
    }
    const r=x.rows[i];
    r.prices.forEach((v,j)=>{
      if(v==="") return;
      const next=new Set(used).add(j);
      if(next.size<=x.limit)visit(i+1,next,sum+Number(v)*Number(r.qty));
    });
  }
  visit(0,new Set(),0);
  if(!exact.size) {assert.throws(()=>solve(x));continue;}
  const result=solve(x);
  assert.deepEqual(new Map(result.allowed.map(p=>[p.ids.join(),p.total])),exact);
  assert.equal(result.best.total,Math.min(...exact.values()));
  for (const p of result.allowed) {
    assert.deepEqual([...new Set(p.picks)].sort(),p.ids);
    let sum=0;
    p.picks.forEach((j,i)=>{
      const r=x.rows[i];
      assert.notEqual(r.prices[j],"");
      sum+=Number(r.qty)*Number(r.prices[j]);
    });
    assert.equal(sum*100,p.goods);
  }
  for(const tip of result.tips) {
    const y=structuredClone(x);
    y.shops[tip.j].fee=String((tip.threshold-1)/100);
    assert.equal(solve(y).best.total,result.best.total-1);
  }
}
console.log("OK · 500 seeded comparisons with exhaustive enumeration");
