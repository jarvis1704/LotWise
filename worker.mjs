// Cloudflare module Worker. Bind a KV namespace named IPO_DATA.
const endpoint = 'https://www.xflot.com/api/public/market/ipos'
const minute = 60000
const key = 'mainboard-v1'
const statuses = {OPEN:'Open', UPCOMING:'Upcoming', CLOSED:'Closed'}
const positive = n => Number.isFinite(+n) && +n > 0 ? +n : null
const day = date => new Date(date).toLocaleDateString('en-GB', {
  timeZone:'Asia/Kolkata', day:'numeric', month:'short'
})

export function normalize(rows, previous, now) {
  const list = []
  for (const row of rows) {
    if (row.board !== 'MAINBOARD' || !Object.hasOwn(statuses,row.status)) continue
    if (!row.name || !row.slug) continue
    const close = Date.parse(row.closeDate)
    if (row.status==='CLOSED' && !(now-close < 7*86400000)) continue
    const old = previous.find(x=>x.slug===row.slug)
    list.push({
      slug:row.slug, name:row.name, status:statuses[row.status],
      size:positive(row.issueSizeCr), total:positive(row.lastSubX),
      low:positive(row.priceMin), price:positive(row.priceMax), lot:positive(row.lotSize),
      dates:row.openDate && row.closeDate ? day(row.openDate)+' – '+day(row.closeDate) : '—',
      close:close||null, retail:old?.retail??null, checked:old?.checked||0,
      refreshed:old?.refreshed||0
    })
  }
  const order=Object.values(statuses)
  return list.sort((a,b)=>order.indexOf(a.status)-order.indexOf(b.status) ||
    (a.status==='Closed'?b.close-a.close:a.close-b.close))
}

async function request(path) {
  const response = await fetch(endpoint+path,{signal:AbortSignal.timeout(15000)})
  if(!response.ok) throw Error('Xflot HTTP '+response.status)
  const data = await response.json()
  if(!data.ok) throw Error('Xflot returned an error')
  return data
}

export async function refresh(kv, now=Date.now()) {
  const feed = await kv.get(key,'json') || {ipos:[],updated:0}
  // One request per tick. Rotate detail calls so a missing figure cannot block other issues.
  if(now-feed.updated >= 20*minute) {
    const data=await request('?board=MAINBOARD&limit=200')
    if(!Array.isArray(data.ipos)) throw Error('Missing IPO list')
    feed.ipos=normalize(data.ipos,feed.ipos,now)
    feed.updated=now
    feed.disclaimer=data.disclaimer||''
  } else {
    const next=feed.ipos.filter(x=>x.status==='Open' ? now-x.checked>=6*minute :
      x.status==='Closed' && now-x.checked>=6*60*minute)
      .sort((a,b)=>a.checked-b.checked)[0]
    if(!next)return
    next.checked=now
    try {
      const data=await request('/'+encodeURIComponent(next.slug))
      const subs=data.ipo?.subs
      if(!Array.isArray(subs))throw Error('Missing subscription breakdown')
      const retail=subs.filter(x=>/^(retail( individual investors?)?|rii|riis)$/i.test(x.category?.trim()))
        .sort((a,b)=>Date.parse(b.observedAt)-Date.parse(a.observedAt))[0]
      if(positive(retail?.timesSub)){
        next.retail=positive(retail.timesSub)
        next.refreshed=now
      }
      if(data.disclaimer && !feed.disclaimer.includes(data.disclaimer))feed.disclaimer+=' '+data.disclaimer
    } catch(error) {
      console.error('Detail refresh failed',next.slug,error.message)
    }
  }
  await kv.put(key,JSON.stringify(feed))
}

export default {
  async scheduled(event,env) {
    await refresh(env.IPO_DATA)
  },
  async fetch(request,env) {
    const headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json','Cache-Control':'public, max-age=60'}
    if(request.method!=='GET'||new URL(request.url).pathname!=='/')return new Response(null,{status:404,headers})
    const data=await env.IPO_DATA.get(key)
    return new Response(data||'{"error":"Waiting for first scheduled refresh"}',{status:data?200:503,headers})
  }
}
