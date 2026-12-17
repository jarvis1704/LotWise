import { test } from 'node:test'
import assert from 'node:assert/strict'
import { odds,maxLots } from './docs/model.js'
import worker,{refresh,normalize} from './worker.mjs'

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
const now=Date.parse('2026-12-17T12:00:00+05:30')
const ipo={searchId:'a',companyName:'A',isSme:false,bidStartTimestamp:now-60000,
  bidEndTimestamp:now+60000,overallSubscription:99,
  categories:[{category:'IND',maxPrice:320,lotSize:46}]}
const list={openDataList:[ipo],upcomingDataList:[],closedDataList:[]}

test('requires scheduled dates, excludes SMEs, listed and expired issues',()=>{
  const data={openDataList:[ipo,{...ipo,isSme:true,searchId:'sme'}],
    upcomingDataList:[{searchId:'nse',companyName:'NSE',isSme:false},
      {...ipo,searchId:'old',bidStartTimestamp:now-9*86400000,bidEndTimestamp:now-8*86400000},
      {...ipo,searchId:'listed',listingTimestamp:now}],
    closedDataList:[{...ipo,searchId:'done',isListed:true}]}
  assert.deepEqual(normalize(data,[],now).map(x=>x.slug),['a'])
  assert.throws(()=>normalize({},[],now))
})
test('bid and listing boundaries override provider groups',()=>{
  const status=time=>normalize(list,[],time)[0].status
  assert.equal(status(now-60001),'Upcoming')
  assert.equal(status(now-60000),'Open')
  assert.equal(status(now+60000),'Closed')
  const closed={...list,openDataList:[],closedDataList:[{searchId:'b',companyName:'B',
    isSme:false,openingDate:'2026-12-11',closingDate:'2026-12-15',listingTimestamp:now}]}
  assert.equal(normalize(closed,[],now-1)[0].status,'Closed')
  assert.equal(normalize(closed,[],now).length,0)
})
test('Worker rotates issues, ignores total demand and retains data through outages',async t=>{
  let cache
  const kv={get:async()=>cache && JSON.parse(cache),put:async(k,v)=>cache=v}
  const get=()=>worker.fetch(new Request('https://worker.test/'),{IPO_DATA:kv})
  assert.equal((await get()).status,503)
  const time=Date.now()
  const rows=['a','b','c'].map(searchId=>({...ipo,searchId,bidStartTimestamp:time-60000,bidEndTimestamp:time+3600000}))
  const page=pageProps=>new Response('<script id="__NEXT_DATA__" type="application/json">'+JSON.stringify({props:{pageProps}})+'</script>')
  let down=false
  t.mock.method(globalThis,'fetch',async url=>{
    if(down)return new Response('offline',{status:503})
    if(url.endsWith('/ipo'))return page({...list,openDataList:rows})
    return page({ipoData:{subscriptionRates:[{category:'TOTAL',subscriptionRate:99},
      {category:url.endsWith('/b')?'QIB':'RETAIL',subscriptionRate:5}]}})
  })
  await refresh(kv,time)
  assert.deepEqual(JSON.parse(cache).ipos.map(x=>x.retail),[5,null,null])
  await refresh(kv,time+120000)
  assert.deepEqual(JSON.parse(cache).ipos.map(x=>x.retail),[5,null,5])
  await refresh(kv,time+360000)
  down=true
  await assert.rejects(refresh(kv,time+720000))
  const response=await get()
  assert.equal(response.headers.get('access-control-allow-origin'),'*')
  const feed=await response.json()
  assert.equal(feed.updated,time+360000)
  assert.equal(feed.ipos[0].retail,5)
})
