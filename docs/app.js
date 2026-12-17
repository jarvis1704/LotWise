import { feedURL } from './config.js'
import { odds, maxLots } from './model.js'

const $ = s => document.querySelector(s)
const icons = {
  calc:'M6 2h12q2 0 2 2v16q0 2-2 2H6q-2 0-2-2V4q0-2 2-2ZM8 7h8M8 12h.1m4 0h.1m4 0h.1M8 16h.1m4 0h.1m4 0h.1',
  chart:'M3 3v18h18M8 16v-5m5 5V5m5 11V8',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.2q-2 1-2 2.8m0 3h.01',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4',
  refresh:'M21 4v6h-6M3 20v-6h6M21 10a9 9 0 0 0-17-2M3 14a9 9 0 0 0 17 2',
  sliders:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M7 4h4v4H7zM13 10h4v4h-4zM7 16h4v4H7z',
  edit:'M14 5H5q-2 0-2 2v12q0 2 2 2h12q2 0 2-2v-8M10 11l9-9 3 3-9 9-4 1z',
  down:'M6 9l6 6 6-6', info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.1',
  target:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  reset:'M3 3v6h6M3 9a9 9 0 1 1 0 6',
  bulb:'M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9zM10 21h4'
}
for (const el of document.querySelectorAll('i')) {
  el.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[el.dataset.icon]}"/></svg>`
}
$('#marks').innerHTML = Array.from({length:81},(_,i)=>
  `<path transform="rotate(${i*2.25} 200 188)" d="M22 188h-${i%8?5:10}" stroke="var(--muted)" opacity="${i%8?.42:.85}" stroke-width="1.4"/>`).join('')

let items=[], selected, filter='All', animation, current=0, custom
const timestamp = value => new Date(value).toLocaleString('en-IN',{
  timeZone:'Asia/Kolkata', day:'numeric', month:'short', hour:'numeric', minute:'2-digit'
})+' IST'
const money = n => '₹'+Number(n.toFixed(2)).toLocaleString('en-IN')
const band = x => x.price ? (x.low && x.low!==x.price ? money(x.low)+' – ' : '')+money(x.price) : '—'
const sub = x => x.retail == null ? '—' : x.retail+'×'
const percent = p => p>0 && p<.0001 ? '<0.01%' : p<1 && p>.9999 ? '>99.99%' : (p*100).toFixed(2)+'%'
function logo(x) {
  const el=document.createElement('span')
  el.className='logo'
  if(x.name==='Helio Energy'){
    el.innerHTML='<svg width="29" height="29" viewBox="0 0 32 32"><circle cx="16" cy="16" r="10" stroke="currentColor" stroke-width="10" stroke-dasharray="2 1.927" fill="none"/></svg>'
  }else{
    el.textContent=x.name[0].toUpperCase()
    el.style.background=['#535ee3','#1367cd','#10856b','#b84989'][x.name.charCodeAt(0)%4]
    el.style.color='white'
  }
  return el
}
for(const [id,label,note,value] of [['lots','Lots per PAN','Lots applied for by each person',1],['pans','Number of PANs','Distinct retail applicants',2]]){
  $('#steps').insertAdjacentHTML('beforeend',`<div class="step"><label for="${id}">${label}<small>${note}</small></label><div class="counter"><button aria-label="Decrease ${label}">−</button><input id="${id}" type="number" min="1" max="999" value="${value}" required><button aria-label="Increase ${label}">+</button></div></div>`)
  const input=$('#'+id)
  input.previousElementSibling.onclick=()=>{input.stepDown();update()}
  input.nextElementSibling.onclick=()=>{input.stepUp();update()}
  input.oninput=()=>update()
}
function draw(value,replay){
  cancelAnimationFrame(animation)
  const start=performance.now(), base=replay?0:current
  const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?0:replay?850:330
  function frame(time){
    const t=duration?Math.min(1,Math.max(0,(time-start)/duration)):1
    current=t===1?value:base+(value-base)*(1-(1-t)**4)
    $('#progress').style.strokeDasharray=current*100+' 101'
    $('#dot').setAttribute('cx',200-162*Math.cos(Math.PI*current))
    $('#dot').setAttribute('cy',188-162*Math.sin(Math.PI*current))
    $('#chance').textContent=value==null?'—':percent(current)
    if(t<1) animation=requestAnimationFrame(frame)
  }
  frame(start)
}
function update(replay=false){
  if(!selected)return
  const limit=maxLots(selected)
  $('#lots').max=limit||999
  let invalid=''
  for(const input of [$('#lots'),$('#pans')]){
    input.previousElementSibling.disabled=+input.value<=1
    input.nextElementSibling.disabled=+input.value>=+input.max
    if(!input.validity.valid)invalid='Enter a whole number from 1 to '+input.max+' for '+(input.id==='lots'?'lots per PAN.':'distinct PANs.')
  }
  const count=+$('#pans').value
  const result=limit&&!invalid?odds(selected.retail,count,selected.average):null
  $('#investment').textContent=limit&&!invalid?money(selected.price*selected.lot*count*$('#lots').value):'—'
  $('#single').textContent=result?percent(result.single):'—'
  $('#none').textContent=result?percent(result.none):'—'
  $('#tip').textContent=invalid||(!result?'Missing retail demand or eligible lot details. Use manual entry to complete the figures.':
    (selected.apps?'Using applications per available lot.':'Assumes '+(selected.average||1)+' lot'+(selected.average>1?'s':'')+' per retail applicant on average.')+' Extra lots on one PAN don’t improve lottery odds.')
  draw(result?.chance??null,replay)
}
function choose(x){
  selected=x
  $('#select').value=items.indexOf(x)
  $('#logo').replaceChildren(logo(x))
  $('#company').textContent=x.name+(x===custom?' (manual)':'')
  $('#band').textContent=band(x)
  $('#shares').textContent=x.lot?x.lot+' shares':'—'
  $('#sub').parentElement.firstChild.textContent=x.apps?'Apps per lot':'Retail subscription'
  $('#sub').textContent=sub(x)
  $('#asof').hidden=!x.refreshed
  if(x.refreshed){
    const stale=x.status==='Open' && Date.now()-x.refreshed>3600000
    $('#asof').textContent=(stale?'Stale · ':'')+'Retail demand as of '+timestamp(x.refreshed)
  }
  $('#lots').value=1
  update(true)
}
function options(){
  $('#select').replaceChildren(...items.map((x,i)=>new Option(x.name+' · '+x.status,i)))
}
$('#select').onchange=e=>choose(items[e.target.value])
$('#reset').onclick=()=>{$('#lots').value=$('#pans').value=1;update(true)}
$('#calculate').onclick=()=>{
  if(!$('#lots').reportValidity()||!$('#pans').reportValidity())return
  if(!selected?.retail||!maxLots(selected))return manual()
  update(true)
  if(innerWidth<=790)$('#result').scrollIntoView({block:'center'})
}
function table(){
  const body=$('tbody')
  body.replaceChildren()
  for(const x of items.filter(x=>x!==custom&&(filter==='All'||x.status===filter))){
    const row=body.insertRow()
    const name=document.createElement('button')
    name.className='company'
    name.append(logo(x),x.name)
    row.insertCell().append(name)
    const badge=document.createElement('span')
    badge.className='badge '+x.status
    badge.textContent=x.status
    row.insertCell().append(badge)
    for(const value of [band(x),x.lot||'—',sub(x),x.dates,x.size?money(x.size)+' cr':'—',x.total?x.total+'×':'—','↗'])row.insertCell().textContent=value
    row.onclick=()=>{choose(x);location.hash='calculator';scrollTo(0,0)}
  }
  $('#empty').hidden=!!body.rows.length
}
for(const btn of document.querySelectorAll('.filters button'))btn.onclick=()=>{
  $('.filters .active').classList.remove('active')
  btn.classList.add('active')
  filter=btn.textContent
  table()
}
function nav(){
  for(const link of document.querySelectorAll('nav a'))link.classList.toggle('active',link.hash===(location.hash||'#calculator'))
}
window.addEventListener('hashchange',nav)
nav()
$('#theme').onclick=()=>document.documentElement.classList.toggle('light')
const form=$('#manual'), fields=form.elements
function modal(edit){
  form.hidden=!edit
  $('#guide').hidden=edit
  $('#modal').showModal()
}
$('#close').onclick=()=>$('#modal').close()
$('#help').onclick=$('#info').onclick=()=>modal(false)
fields.measure.onchange=()=>{fields.average.disabled=$('#avg').hidden=fields.measure.value==='apps'}
function manual(){
  const x=selected||{}
  for(const [key,value] of Object.entries({name:x.name,price:x.price,lot:x.lot,demand:x.retail,average:x.average||1,measure:x.apps?'apps':'shares'}))fields[key].value=value??''
  fields.measure.onchange()
  $('#error').textContent=''
  modal(true)
}
$('#custom').onclick=manual
form.onsubmit=e=>{
  e.preventDefault()
  const f=Object.fromEntries(new FormData(form))
  const x={name:f.name.trim(),price:+f.price,lot:+f.lot,retail:+f.demand,average:+f.average||1,apps:f.measure==='apps',status:'Manual'}
  if(x.average>maxLots(x)){
    $('#error').textContent='One lot and the average application must each fit within ₹2,00,000.'
    return
  }
  items=items.filter(item=>item!==custom)
  items.unshift(custom=x)
  options()
  choose(x)
  $('#modal').close()
}
async function load(){
  if($('#refresh').disabled)return
  $('#refresh').disabled=true
  $('#refresh').classList.add('busy')
  try{
    const response=await fetch(feedURL||'./data.json',{cache:'no-store',signal:AbortSignal.timeout(10000)})
    const data=await response.json()
    if(!response.ok||!Array.isArray(data.ipos))throw Error('Feed unavailable')
    const date=new Date(data.updated)
    const stale=Date.now()-date>3600000
    $('#status').classList.toggle('fresh',!stale&&!data.sample)
    $('#status').textContent=data.sample?'Sample data':(stale?'Stale · ':'Fetched ')+timestamp(date)
    $('#source').replaceChildren()
    if(data.sample)$('#source').textContent='Fictional examples. Use manual entry for actual IPO figures.'
    else{
      const link=document.createElement('a')
      link.href=data.source==='Groww'?'https://groww.in/ipo':'https://www.xflot.com/api-docs'
      link.textContent=data.source==='Groww'?'Groww':'Xflot'
      $('#source').append('Data from ',link,'. ',data.disclaimer||'')
    }
    items=custom?[custom,...data.ipos]:data.ipos
    const previous=selected
    const next=items.find(x=>x===previous||(x.slug&&x.slug===previous?.slug)||(data.sample&&x.name===previous?.name))
      ||items.find(x=>x.status==='Open'&&x.retail)||items[0]
    options()
    table()
    const lots=$('#lots').value
    choose(next||{name:'No issues · use manual entry'})
    if(previous&&previous.name===next?.name){$('#lots').value=lots;update()}
  }catch{
    $('#status').classList.remove('fresh')
    $('#status').textContent=items.length?'Refresh failed · previous data':'Feed offline · use manual entry'
    if(!selected)choose({name:'No data · use manual entry'})
  }finally{
    $('#refresh').disabled=false
    $('#refresh').classList.remove('busy')
  }
}
$('#refresh').onclick=load
load()
if(feedURL){
  setInterval(()=>{if(!document.hidden)load()},120000)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()})
}
