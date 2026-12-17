// Cloudflare module Worker. Bind a KV namespace named IPO_DATA.
const endpoint = 'https://groww.in/ipo'
const key = 'mainboard-groww-v1'
const minute = 60000
const day = date => new Date(date).toLocaleDateString('en-GB', {
  timeZone:'Asia/Kolkata', day:'numeric', month:'short'
})
const positive = n => Number.isFinite(+n) && +n > 0 ? +n : null
const order = ['Open','Upcoming','Closed']

function current(ipos,now) {
  return ipos.filter(x=>now < x.close+7*86400000 && (!x.listing || now<x.listing))
    .map(x=>({...x,status:now<x.open?'Upcoming':now<x.close?'Open':'Closed'}))
    .sort((a,b)=>order.indexOf(a.status)-order.indexOf(b.status) ||
      (a.status==='Closed'?b.close-a.close:a.open-b.open))
}

export function normalize(data,previous,now) {
  const groups=[data.openDataList,data.upcomingDataList,data.closedDataList]
  if(!groups.every(Array.isArray)) throw Error('Missing Groww IPO list')
  const listed=new Set(data.closedDataList.filter(x=>x.isListed || positive(x.listingPrice)).map(x=>x.searchId))
  const list=new Map()
  for(const row of groups.flat()){
    const slug=row.searchId
    if(row.isSme!==false || !row.companyName || !slug || listed.has(slug) || list.has(slug))continue
    const open=positive(row.bidStartTimestamp) || Date.parse(row.openingDate+'T10:00:00+05:30')
    const close=positive(row.bidEndTimestamp) || Date.parse(row.closingDate+'T17:00:00+05:30')
    if(!(open>0 && close>open))continue
    const old=previous.find(x=>x.slug===slug && x.open===open)
    const bid=row.categories?.find(x=>x.category==='IND')
    list.set(slug,{
      slug,name:row.companyName,open,close,listing:positive(row.listingTimestamp) || old?.listing || null,
      dates:day(open)+' – '+day(close),total:positive(row.overallSubscription),
      low:positive(bid?.minPrice) || old?.low || null,
      price:positive(bid?.maxPrice) || old?.price || positive(row.issuePrice),
      lot:positive(bid?.lotSize) || old?.lot || null,size:old?.size ?? null,
      retail:old?.retail ?? null,checked:old?.checked || 0,refreshed:old?.refreshed || 0
    })
  }
  return current([...list.values()],now)
}

async function request(path=''){
  const response=await fetch(endpoint+path,{signal:AbortSignal.timeout(15000),cache:'no-store'})
  if(!response.ok) throw Error('Groww HTTP '+response.status)
  const html=await response.text()
  const script=html.match(/<script\b[^>]*\bid=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i)
  if(!script)throw Error('Missing Groww page data')
  return JSON.parse(script[1]).props.pageProps
}

async function detail(x,now){
  x.checked=now
  try{
    const {ipoData:d}=await request('/'+encodeURIComponent(x.slug))
    if(!d || d.isSme)throw Error('Missing mainboard details')
    x.low=positive(d.minPrice) || x.low
    x.price=positive(d.maxPrice) || x.price
    x.lot=positive(d.lotSize) || x.lot
    if(positive(d.issueSize))x.size=d.issueSize/1e7
    const listing=Date.parse(d.listingDate?.slice(0,10)+'T00:00:00+05:30')
    if(listing>0)x.listing=listing
    const retail=d.subscriptionRates?.find(r=>r.category==='RETAIL')
    const observed=Date.parse(d.subscriptionUpdatedAt+'+05:30') || now
    if(positive(retail?.subscriptionRate) && observed>=x.refreshed){
      x.retail=+Number(retail.subscriptionRate).toPrecision(4)
      x.refreshed=observed
    }
  }catch(error){
    console.error('Detail refresh failed',x.slug,error.message)
  }
}

export async function refresh(kv,now=Date.now()){
  const feed=await kv.get(key,'json') || {ipos:[],updated:0}
  if(now-feed.updated>=6*minute){
    feed.ipos=normalize(await request(),feed.ipos,now)
    feed.updated=now
  }
  // One request per tick per selected issue. Rotate detail calls so a missing figure cannot block other issues.
  feed.ipos=current(feed.ipos,now)
  const due=feed.ipos.filter(x=>!x.checked || (x.status==='Open' && now-x.checked>=6*minute)
    || (x.status==='Closed' && (x.checked<x.close || now-x.checked>=360*minute)))
    .sort((a,b)=>a.checked-b.checked)
  await Promise.all(due.slice(0,2).map(x=>detail(x,now)))
  feed.ipos=current(feed.ipos,now)
  await kv.put(key,JSON.stringify(feed))
}

export default {
  async scheduled(event,env) {
    await refresh(env.IPO_DATA)
  },
  async fetch(request,env) {
    const headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json','Cache-Control':'no-store'}
    if(request.method!=='GET'||new URL(request.url).pathname!=='/')return new Response(null,{status:404,headers})
    const feed=await env.IPO_DATA.get(key,'json')
    if(!feed)return Response.json({error:'Waiting for first scheduled refresh'},{status:503,headers})
    return Response.json({...feed,source:'Groww',ipos:current(feed.ipos,Date.now())},{headers})
  }
}
