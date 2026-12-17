import { test } from 'node:test'
import assert from 'node:assert/strict'
import { odds,maxLots } from './docs/model.js'
import worker,{refresh} from './worker.mjs'

test('lottery probabilities and demand bounds',()=>{
  assert.equal(odds(5,1).single,.2)
  assert.ok(Math.abs(odds(5,2).chance-.36)<1e-10)
  assert.equal(odds(5,2,2).single,.4)
  assert.equal(odds(.5,2).chance,1)
  assert.equal(odds(null,1),null)
  assert.equal(odds(0,1),null)
  assert.equal(odds(1,1.2),null)
})
test('retail limit includes exactly ₹2 lakh',()=>{
  assert.equal(maxLots({price:100,lot:100}),20)
  assert.equal(maxLots({price:100.01,lot:100}),19)
  assert.equal(maxLots({price:0,lot:100}),0)
})
test('Worker rotates issues, ignores total demand and retains data through outages',async t=>{
  let cache
  const kv={get:async(k,type)=>type==='json'&&cache?JSON.parse(cache):cache,put:async(k,v)=>cache=v}
  const get=()=>worker.fetch(new Request('https://worker.test/'),{IPO_DATA:kv})
  assert.equal((await get()).status,503)
  const now=Date.now()
  const ipo={name:'A',slug:'a',board:'MAINBOARD',status:'OPEN',priceMax:320,lotSize:46,lastSubX:99}
  const responses=[
    {ipos:[ipo,{...ipo,slug:'b'},{...ipo,board:'SME'},{...ipo,status:'LISTED'}],disclaimer:'Example'},
    {ipo:{subs:[{category:'TOTAL',timesSub:99},{category:'Retail',timesSub:5}]}},
    {ipo:{subs:[{category:'QIB',timesSub:77}]}},
    {ipos:[ipo]}
  ]
  t.mock.method(globalThis,'fetch',async()=>Response.json({ok:true,...responses.shift()}))
  await refresh(kv,now)
  assert.deepEqual(JSON.parse(cache).ipos.map(x=>x.retail),[null,null])
  await refresh(kv,now+120000)
  await refresh(kv,now+240000)
  assert.deepEqual(JSON.parse(cache).ipos.map(x=>x.retail),[5,null])
  await refresh(kv,now+1200000)
  await assert.rejects(refresh(kv,now+2400000))
  const response=await get()
  assert.equal(response.headers.get('access-control-allow-origin'),'*')
  assert.equal((await response.json()).ipos[0].retail,5)
})
