'use strict';
{
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const r0=n=>Math.round(+n||0);
const pad=n=>String(n).padStart(2,'0');
const keyOf=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parseKey=k=>{const[a,b,c]=k.split('-').map(Number);return new Date(a,b-1,c)};
const addDays=(k,n)=>{const d=parseKey(k);d.setDate(d.getDate()+n);return keyOf(d)};
const dBetween=(a,b)=>Math.round((parseKey(b)-parseKey(a))/864e5);
const today=()=>keyOf(new Date());
const short=k=>parseKey(k).toLocaleDateString(undefined,{month:'short',day:'numeric'});
const SLOTS=[['breakfast','Breakfast'],['lunch','Lunch'],['dinner','Dinner'],['snack','Snacks']];
const NUT=[['kcal','Cal'],['p','Protein g'],['c','Carbs g'],['f','Fat g'],['fib','Fibre g']];
const LB=2.20462;

// ---------- storage (on this device only) ----------
const LS='plate.v2';
let S=null;
try{S=JSON.parse(localStorage.getItem(LS)||'null')}catch(e){}
try{if(!S){const old=JSON.parse(localStorage.getItem('plate.v1')||'null');if(old&&old.days)S=old}}catch(e){}
S=S||{};S.days=S.days||{};S.products=S.products||{};S.usage=S.usage||{};
const fresh=!S.profile;
let saveT;
const save=()=>{clearTimeout(saveT);saveT=setTimeout(()=>{try{localStorage.setItem(LS,JSON.stringify(S))}catch(e){toast('Storage is full. Download a backup, then delete some old photos.')}},150)};
if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
const day=k=>S.days[k]||(S.days[k]={meals:[],water:0});
let cur=today();

// ---------- evidence-based targets ----------
const AIM_MAP={'-750':'lose1','-500':'lose05','0':'maintain','300':'gain'};
function calc(p){
 const hm=p.h/100,bmi=p.w/(hm*hm);
 const bmr=10*p.w+6.25*p.h-5*p.age+(p.sex==='m'?5:-161);
 const tdee=p.tdee||Math.round(bmr*p.act);
 let aim=p.aim,warn=[];
 const noDeficit=p.age<18||p.preg||bmi<18.5;
 if(aim.startsWith('lose')&&noDeficit){aim='maintain';warn.push(p.age<18?'Under 18, Plate keeps calories at maintenance. Growing bodies need the energy; a doctor can advise on weight.':p.preg?'During pregnancy or breastfeeding, Plate keeps calories at maintenance. Your midwife or doctor can set the right intake.':'Your BMI is under 18.5, so Plate will not set a deficit.')}
 let kcal=tdee,rate=0;
 if(aim==='lose1'){rate=Math.min(1,p.w*.01);kcal=tdee-rate*7700/7}
 else if(aim==='lose05'){rate=p.w*.005;kcal=tdee-rate*7700/7}
 else if(aim==='gain')kcal=tdee*1.10;
 const floor=p.sex==='m'?1500:1200;
 if(kcal<floor){kcal=floor;warn.push(`Calories are held at ${floor}, the usual minimum without medical supervision. Weight will come off more slowly than the plan line shows.`)}
 kcal=Math.round(kcal/10)*10;
 // Protein per kg of goal weight, by training: lifters 2.2 (1 g per lb), endurance 1.8, no weights 1.6.
 // With no goal set, current weight, capped at a BMI of 25 weight so it stays realistic.
 const train=p.train||'lift';
 const protW=p.gw||(bmi>25?25*hm*hm:p.w);
 const gkg=train==='none'?1.6:train==='endur'?1.8:2.2;
 const pr=Math.round(protW*gkg/5)*5;
 // Fat 25 to 30% of calories; endurance and hard training leave more room for carbs.
 const fatPct=train==='endur'||train==='lift4'?.25:.28;
 const fa=Math.round(kcal*fatPct/9);
 const ca=Math.max(0,Math.round((kcal-pr*4-fa*9)/4));
 const fib=Math.max(25,Math.round(kcal*14/1000));
 const water=(p.sex==='m'?10:8)+(p.preg?1:0);
 const str=train==='lift4'?4:train==='lift'||aim==='gain'?3:2;
 const meals=+p.meals||4,perMeal=Math.round(pr/meals/5)*5;
 if(p.gw){const gb=p.gw/(hm*hm);if(gb<18.5)warn.push(`Your goal weight is under a BMI of 18.5 (below ${(18.5*hm*hm*(p.units==='imperial'?LB:1)).toFixed(0)} ${p.units==='imperial'?'lb':'kg'} for your height). Consider a higher goal.`)}
 return{kcal,p:pr,c:ca,f:fa,fib,water,str,tdee,bmi,warn,aimUsed:aim,protW,gkg,perMeal,meals,train,rate};
}
const TK=['kcal','p','c','f','fib','water','str'];
const withTargets=p=>{const t=calc(p);for(const k of TK)p[k]=t[k];return p};
function defaultProfile(){const p={mv:2,train:'lift',meals:4,units:'imperial',sex:'m',age:35,h:177.8,w:180/LB,gw:0,act:1.375,aim:'lose05',preg:false,wday:1};return withTargets(p)}
if(!S.profile)S.profile=defaultProfile();
{const P=S.profile;if(typeof P.aim==='number'||AIM_MAP[String(P.aim)])P.aim=AIM_MAP[String(P.aim)]||'lose05';if(P.fib==null){const t=calc(P);P.fib=t.fib;P.str=t.str}if(P.mv!==2){const t=calc(P);P.p=t.p;P.c=t.c;P.f=t.f;P.kcal=t.kcal;P.mv=2;save()}}

// ---------- helpers ----------
const split=(kcal,p,c,f)=>{const tot=p*4+c*4+f*9||1;return{p:Math.round(p*400/tot),c:Math.round(c*400/tot),f:Math.round(f*900/tot)}};
const wDisp=kg=>S.profile.units==='imperial'?kg*LB:kg;
const unit=()=>S.profile.units==='imperial'?'lb':'kg';
const fmtW=kg=>wDisp(kg).toFixed(1);
function totals(k){const t={kcal:0,p:0,c:0,f:0,fib:0};for(const m of (S.days[k]?.meals||[]))for(const x in t)t[x]+=+m[x]||0;return t}
const logged=k=>(S.days[k]?.meals||[]).length>0;
function streak(){let k=today(),n=0;if(!logged(k))k=addDays(k,-1);while(logged(k)){n++;k=addDays(k,-1)}return n}
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
function slotNow(){const h=new Date().getHours();return h<11?'breakfast':h<16?'lunch':h>=17&&h<22?'dinner':'snack'}
const blank=()=>({name:'',kcal:0,p:0,c:0,f:0,fib:0,q:1});

// ---------- journey ----------
function jinfo(){
 const P=S.profile,wk=Object.keys(S.days).filter(k=>S.days[k].weight).sort();
 const sd=P.sd||wk[0]||today(),sw=P.sw||(wk.length?S.days[wk[0]].weight:P.w);
 const pts=wk.filter(k=>k>=sd).map(k=>[k,S.days[k].weight]);
 const recent=pts.filter(p=>dBetween(p[0],pts.length?pts[pts.length-1][0]:today())<7);
 const curW=recent.length?recent.reduce((a,p)=>a+p[1],0)/recent.length:pts.length?pts[pts.length-1][1]:sw;
 const gw=+P.gw||0,j={sd,sw,curW,gw,pts,wk};
 if(!gw||Math.abs(sw-gw)<.1){j.none=true;return j}
 j.dir=Math.sign(gw-sw);j.pct=Math.max(0,Math.min(100,(curW-sw)/(gw-sw)*100));
 const aim=calc(P).aimUsed;
 j.r=aim==='lose1'?Math.min(.01,1/sw):aim==='lose05'?.005:aim==='gain'?.0025:0;
 const sign=aim.startsWith('lose')?-1:aim==='gain'?1:0;
 j.okDir=sign!==0&&sign===j.dir;
 if(j.okDir){
  const f=1+sign*j.r,weeks=Math.log(gw/sw)/Math.log(f);
  j.gd=addDays(sd,Math.ceil(weeks*7));
  j.planAt=k=>{const w=sw*Math.pow(f,Math.max(0,dBetween(sd,k))/7);return j.dir<0?Math.max(gw,w):Math.min(gw,w)};
 }
 return j;
}
function lastWday(){const wd=S.profile.wday??1;let k=today();for(let i=0;i<7&&parseKey(k).getDay()!==wd;i++)k=addDays(k,-1);return k}

// Smart adjust: real maintenance from logged intake and the weight trend (energy balance)
function smart(){
 const end=today(),start=addDays(end,-20);
 const ks=Array.from({length:21},(_,i)=>addDays(start,i));
 const eat=ks.filter(logged).map(k=>totals(k).kcal).filter(v=>v>600);
 const ws=ks.filter(k=>S.days[k]?.weight).map(k=>[dBetween(start,k),S.days[k].weight]);
 if(eat.length<12||ws.length<3||ws[ws.length-1][0]-ws[0][0]<10)return null;
 const n=ws.length,mx=ws.reduce((a,p)=>a+p[0],0)/n,my=ws.reduce((a,p)=>a+p[1],0)/n;
 const slope=ws.reduce((a,p)=>a+(p[0]-mx)*(p[1]-my),0)/ws.reduce((a,p)=>a+(p[0]-mx)**2,0);
 const intake=eat.reduce((a,b)=>a+b,0)/eat.length;
 const est=Math.round((intake-slope*7700)/10)*10;
 if(!isFinite(est)||est<1000||est>5000)return null;
 return{est,intake:r0(intake),slope,days:eat.length};
}

// ---------- render ----------
function render(){
 const P=S.profile,t=totals(cur),d=S.days[cur]||{meals:[],water:0};
 const tk=today();
 $('dlabel').textContent=cur===tk?'Today':cur===addDays(tk,-1)?'Yesterday':parseKey(cur).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});
 $('next').disabled=cur>=tk;
 const lft=P.kcal-r0(t.kcal);
 $('left').textContent=Math.abs(lft).toLocaleString();
 $('leftlab').textContent=lft>=0?'calories left':'calories over';
 $('rfill').style.strokeDashoffset=553*(1-Math.min(1,t.kcal/P.kcal||0));
 $('rfill').style.stroke=lft<0?'var(--bad)':'var(--acc)';
 $('sGoal').textContent=P.kcal.toLocaleString();
 $('sEat').textContent=r0(t.kcal).toLocaleString();
 $('sStreak').textContent=streak();
 $('macros').innerHTML=[['p','Protein'],['c','Carbs'],['f','Fat'],['fib','Fibre']].map(([k,n])=>`<div class="mac"><div><span>${n}</span><span><b>${r0(t[k])}</b> / ${P[k]} g</span></div><div class="bar"><i style="width:${Math.min(100,t[k]/P[k]*100||0)}%;background:var(--${k})"></i></div></div>`).join('')+(()=>{const sp=split(P.kcal,P.p,P.c,P.f);return `<div class="muted small">Your split: ${sp.p}% protein · ${sp.c}% carbs · ${sp.f}% fat</div>`})();
 const W=P.water||8;
 $('water').innerHTML='<span>Water</span>'+Array.from({length:W},(_,i)=>`<button class="glass" data-g="${i}" aria-label="${i+1} glasses"><svg viewBox="0 0 24 32"><path d="M3 2h18l-2.5 27h-13z" fill="${i<d.water?'#8fcbff':'none'}" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg></button>`).join('')+`<span style="margin-left:4px">${d.water||0}/${W}</span>`;
 $('strB').setAttribute('aria-pressed',d.str?'true':'false');
 $('strB').textContent=d.str?'Strength workout done':'Strength workout today?';
 $('meals').innerHTML=SLOTS.map(([s,n])=>{
  const ms=d.meals.filter(m=>m.slot===s).sort((a,b)=>a.t-b.t);
  const sum=ms.reduce((a,m)=>a+(+m.kcal||0),0);
  const pm=Math.round(P.p/(P.meals||4)/5)*5,ps=ms.reduce((a,m)=>a+(+m.p||0),0);
  return `<div class="slot"><h3>${n}${s!=='snack'&&ms.length?`<em class="${ps>=pm-5?'ok':''}">${r0(ps)} of ${pm} g protein</em>`:''}<span>${sum?r0(sum)+' cal':''}</span></h3>${ms.length?ms.map(m=>`<button class="meal" data-id="${esc(m.id)}">${m.img&&m.img.startsWith('data:image/')?`<img src="${esc(m.img)}" alt="">`:`<span class="ph">${esc((m.name||'?')[0].toUpperCase())}</span>`}<span class="nm"><b>${esc(m.name)}</b><small>P ${r0(m.p)} · C ${r0(m.c)} · F ${r0(m.f)} · Fibre ${r0(m.fib)}</small></span><span class="kc">${r0(m.kcal)}</span></button>`).join(''):`<div class="empty">Nothing logged yet.</div>`}</div>`;
 }).join('');
 renderWeek();renderRecent();renderJourney();renderSmart();renderCheck();
}
function renderWeek(){
 const P=S.profile,ks=Array.from({length:7},(_,i)=>addDays(cur,i-6));
 const vals=ks.map(k=>totals(k).kcal);
 const max=Math.max(P.kcal*1.25,...vals);
 const lg=vals.filter(v=>v>0);
 $('avg').textContent=lg.length?r0(lg.reduce((a,b)=>a+b,0)/lg.length).toLocaleString():'0';
 $('week').innerHTML=ks.map((k,i)=>`<div class="${k===cur?'cur':''}"><i class="${vals[i]?vals[i]>P.kcal?'over':'':'zero'}" style="height:${vals[i]/max*85}%" title="${r0(vals[i])} cal"></i><small>${parseKey(k).toLocaleDateString(undefined,{weekday:'narrow'})}</small></div>`).join('')+`<span class="goalline" style="bottom:calc(${P.kcal/max*85}% * 126 / 150 + 24px)"></span>`;
 const ld=ks.filter(logged),pAvg=ld.length?ld.reduce((a,k)=>a+totals(k).p,0)/ld.length:0,fAvg=ld.length?ld.reduce((a,k)=>a+totals(k).fib,0)/ld.length:0;
 const str=ks.filter(k=>S.days[k]?.str).length;
 $('wkStats').innerHTML=`<div><b>${r0(pAvg)} g</b><span>protein a day (target ${P.p})</span></div><div><b>${r0(fAvg)} g</b><span>fibre a day (target ${P.fib})</span></div><div><b>${str} of ${P.str||2}</b><span>strength sessions</span></div>`;
}
function renderRecent(){
 const seen=new Map();
 for(const k of Object.keys(S.days).sort().reverse())for(const m of [...S.days[k].meals].reverse()){const n=(m.name||'').trim().toLowerCase();if(n&&!seen.has(n))seen.set(n,m)}
 const list=[...seen.values()].slice(0,10);
 $('recent').innerHTML=list.map((m,i)=>`<button data-r="${i}">+ ${esc(m.name)} · ${r0(m.kcal)}</button>`).join('');
 $('recent').onclick=e=>{const b=e.target.closest('[data-r]');if(!b)return;const m=list[+b.dataset.r];const c=JSON.parse(JSON.stringify(m));c.id=uid();c.t=Date.now();c.slot=slotNow();day(cur).meals.push(c);save();render();toast('Added '+m.name,()=>{const d=day(cur);d.meals=d.meals.filter(x=>x.id!==c.id);save();render()})};
}
function renderJourney(){
 const u=unit(),j=jinfo();
 $('wU').textContent=u;
 const w=S.days[cur]?.weight;$('wI').value=w?fmtW(w):'';
 const wd=lastWday(),done=j.wk.some(k=>k>=wd);
 $('jDue').hidden=done||cur!==today();
 if(!done)$('jDueT').textContent=wd===today()?"It's weigh-in day. Step on the scale and log it.":`Your weekly weigh-in is due (since ${parseKey(wd).toLocaleDateString(undefined,{weekday:'long'})}).`;
 $('sPct').textContent=j.none?'None':r0(j.pct)+'%';
 if(j.none){
  $('jPct').textContent='No goal yet';$('jSub').textContent='Set a goal weight in Goals to see your timeline.';
  $('jFig').innerHTML='';$('jBar').style.width='0';$('jMs').innerHTML='';$('wInfo').textContent='';
 }else{
  $('jPct').textContent=r0(j.pct)+'%';
  $('jSub').textContent=`of the way from ${fmtW(j.sw)} to ${fmtW(j.gw)} ${u}`;
  const togo=j.pct>=100?0:Math.abs(j.gw-j.curW);
  $('jFig').innerHTML=[['Start',fmtW(j.sw),short(j.sd)],['Now',fmtW(j.curW),j.pts.length?'7-day average':'no weigh-in yet'],['To go',wDisp(togo).toFixed(1),u],['Goal date',j.gd?short(j.gd):'Not set',j.gd?'projected':'check your aim']].map(([a,b,c])=>`<div><span>${a}</span><b>${esc(b)}</b><small>${esc(c)}</small></div>`).join('');
  $('jBar').style.width=j.pct+'%';
  $('jMs').innerHTML=[25,50,75,100].map(m=>`<div class="${j.pct>=m?'hit':''}"><b>${m}%</b><span>${fmtW(j.sw+(j.gw-j.sw)*m/100)}</span></div>`).join('');
  let info='';
  if(j.pct>=100)info='Goal reached. Set a new goal weight, or switch your aim to Maintain.';
  else if(!j.okDir)info=`Your aim in Goals won't move you toward this goal weight.`;
  else{const d=(j.curW-j.planAt(today()))*j.dir;info=`Pace now: about ${wDisp(j.r*j.curW).toFixed(2)} ${u} a week, easing as you go. `+(j.pts.length<2?'Log weigh-ins to compare with the plan.':Math.abs(d)<.3?'You are on plan.':d>0?`You are ${wDisp(d).toFixed(1)} ${u} ahead of plan.`:`You are ${wDisp(-d).toFixed(1)} ${u} behind plan. Normal day-to-day swings are 1 to 2 kg, so watch the trend.`)}
  $('wInfo').textContent=info;
 }
 drawJourney(j);
 const weeks=Math.max(1,Math.floor(dBetween(j.sd,today())/7)+1),rows=[];let prev=null;
 for(let i=0;i<weeks;i++){const a=addDays(j.sd,i*7),b=addDays(a,6);const ks=j.wk.filter(k=>k>=a&&k<=b);const v=ks.length?ks.reduce((s,k)=>s+S.days[k].weight,0)/ks.length:null;rows.push({i,a,n:ks.length,v,ch:v!=null&&prev!=null?v-prev:null});if(v!=null)prev=v}
 $('jWeeks').innerHTML=rows.reverse().slice(0,8).map(r=>{const good=r.ch!=null&&j.dir&&Math.sign(r.ch)===j.dir;return `<div class="wk"><b>Week ${r.i+1}</b><span class="muted">${short(r.a)}</span><span>${r.v!=null?fmtW(r.v)+' '+u+(r.n>1?` <span class="muted small">(${r.n})</span>`:''):'<span class="muted">No weigh-in</span>'}</span><span class="${good?'good':'muted'}">${r.ch==null?'':(r.ch>0?'+':'')+wDisp(r.ch).toFixed(1)}</span></div>`}).join('');
}
function drawJourney(j){
 const svg=$('wsvg'),W=svg.clientWidth||300,H=170,pl=8,pr=8,pt=18,pb=24;
 svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
 const pts=j.pts.length&&j.pts[0][0]===j.sd?j.pts:[[j.sd,j.sw],...j.pts];
 if(pts.length<2&&j.none){svg.innerHTML='';return}
 const end=[j.gd||today(),today(),pts[pts.length-1][0]].sort().pop();
 const span=Math.max(7,dBetween(j.sd,end));
 const vs=pts.map(p=>p[1]).concat(j.none?[]:[j.gw]);
 const lo=Math.min(...vs)-.5,hi=Math.max(...vs)+.5;
 const x=k=>pl+dBetween(j.sd,k)/span*(W-pl-pr),y=v=>pt+(hi-v)/(hi-lo)*(H-pt-pb);
 let s='';
 if(!j.none)s+=`<line x1="${pl}" x2="${W-pr}" y1="${y(j.gw)}" y2="${y(j.gw)}" stroke="var(--mute)" stroke-dasharray="3 5"/><text x="${pl}" y="${y(j.gw)-6}" font-size="13" fill="var(--mute)">goal ${fmtW(j.gw)}</text>`;
 if(j.gd){const n=24,ps=Array.from({length:n+1},(_,i)=>{const k=addDays(j.sd,Math.round(dBetween(j.sd,j.gd)*i/n));return x(k)+','+y(j.planAt(k))});s+=`<polyline fill="none" points="${ps.join(' ')}" stroke="var(--acc)" stroke-opacity=".45" stroke-width="2" stroke-dasharray="6 5"/>`}
 const tx=x(today());s+=`<line x1="${tx}" x2="${tx}" y1="${pt-6}" y2="${H-pb}" stroke="var(--line)" stroke-width="2"/>`;
 s+=`<polyline fill="none" stroke="var(--acc)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" points="${pts.map(p=>x(p[0])+','+y(p[1])).join(' ')}"/>`+pts.map(p=>`<circle cx="${x(p[0])}" cy="${y(p[1])}" r="3.5" fill="var(--acc)"/>`).join('');
 s+=`<text x="${pl}" y="${H-6}" font-size="13" fill="var(--mute)">${esc(short(j.sd))}</text>`;
 if(tx>70&&tx<W-90)s+=`<text x="${tx}" y="${H-6}" font-size="13" text-anchor="middle" fill="var(--mute)">today</text>`;
 if(j.gd)s+=`<text x="${W-pr}" y="${H-6}" font-size="13" text-anchor="end" fill="var(--mute)">goal ${esc(short(j.gd))}</text>`;
 svg.innerHTML=s;
}
const wro=new ResizeObserver(()=>drawJourney(jinfo()));wro.observe($('wsvg'));
function renderSmart(){
 const sm=smart(),P=S.profile,base=calc({...P,tdee:0}).tdee;
 if(!sm||Math.abs(sm.est-(P.tdee||base))<100){$('smart').hidden=true;return}
 $('smart').hidden=false;
 $('smartT').textContent=`Over the last 3 weeks you averaged ${sm.intake.toLocaleString()} calories on ${sm.days} logged days, and your weight trend moved ${wDisp(sm.slope*7).toFixed(2)} ${unit()} a week. That puts your real maintenance at about ${sm.est.toLocaleString()} calories, versus ${(P.tdee||base).toLocaleString()} from the formula. Use it to set your targets?`;
 $('smartB').onclick=()=>{S.profile=withTargets({...S.profile,tdee:sm.est});save();render();toast('Targets updated from your own data')};
}

// ---------- toast ----------
let tT,undoFn;
function toast(msg,undo){$('toastT').textContent=msg;undoFn=undo;$('toastB').hidden=!undo;$('toast').hidden=false;clearTimeout(tT);tT=setTimeout(()=>$('toast').hidden=true,5000)}
$('toastB').onclick=()=>{undoFn&&undoFn();$('toast').hidden=true};

// ---------- meal sheet ----------
let draft=null;
const legacy=m=>{const mult=m.mult||1;return (m.items?.length?m.items:[{name:m.name,kcal:m.kcal/mult,p:m.p/mult,c:m.c/mult,f:m.f/mult,fib:(m.fib||0)/mult}]).map(it=>({...it,q:(+it.q||1)*mult}))};
function openSheet(m,opts={}){
 draft=m?JSON.parse(JSON.stringify(m)):{id:uid(),slot:slotNow(),name:'',items:[],img:'',isNew:true};
 draft.items=m?legacy(m):[];draft.needCode=false;
 $('shT').textContent=draft.isNew?'New meal':'Edit meal';
 $('mDel').hidden=!!draft.isNew;
 $('mName').value=draft.name||'';
 $('sI').value=opts.query||'';$('sRes').innerHTML='';
 status(opts.status||'',opts.err);
 drawSheet();
 if(!$('sheet').open)$('sheet').showModal();
 if(opts.query)doSearch(opts.query,true);
}
function status(html,err){const s=$('shS');s.hidden=!html;s.className='status'+(err?' err':'');s.innerHTML=html||''}
const qLabel=it=>it.portion==='100 g'?'Grams ÷ 100':'Servings';
function drawSheet(){
 $('bcRow').hidden=!draft.needCode;
 $('slotSeg').innerHTML=SLOTS.map(([s,n])=>`<button type="button" data-s="${s}" class="${draft.slot===s?'on':''}">${n}</button>`).join('');
 $('items').innerHTML=draft.items.map((it,i)=>{const q=+it.q||1;return `<div class="item" data-i="${i}"><div class="r1"><input data-k="name" value="${esc(it.name)}" placeholder="Food" aria-label="Food name"><button type="button" class="x" data-x="${i}" aria-label="Remove item">&#10005;</button></div>${it.portion?`<div class="muted small" style="margin-top:4px">1 serving = ${esc(it.portion)}</div>`:''}<div class="r2"><label>${qLabel(it)}<input data-k="q" type="number" inputmode="decimal" step="0.25" min="0" value="${q}"></label>${NUT.map(([k,l])=>`<label>${l}<input data-k="${k}" type="number" inputmode="decimal" value="${r0((+it[k]||0)*q)}"></label>`).join('')}</div></div>`}).join('');
 sheetTot();
}
function sheetTot(){
 const t={kcal:0,p:0,c:0,f:0,fib:0};for(const it of draft.items)for(const k in t)t[k]+=(+it[k]||0)*(+it.q||1);
 $('tot').textContent=r0(t.kcal)+' cal';$('totM').textContent=`Protein ${r0(t.p)} g · Carbs ${r0(t.c)} g · Fat ${r0(t.f)} g · Fibre ${r0(t.fib)} g`;return t;
}
$('slotSeg').onclick=e=>{const b=e.target.closest('[data-s]');if(b){draft.slot=b.dataset.s;drawSheet()}};
$('items').oninput=e=>{
 const el=e.target,row=el.closest('[data-i]'),i=+row.dataset.i,k=el.dataset.k,it=draft.items[i];
 if(k==='name')it.name=el.value;
 else if(k==='q'){it.q=Math.max(0,+el.value||0);for(const [n] of NUT){const inp=row.querySelector(`[data-k="${n}"]`);if(inp)inp.value=r0((+it[n]||0)*it.q)}sheetTot()}
 else{it[k]=(+el.value||0)/((+it.q)||1);sheetTot()}
};
$('items').onclick=e=>{const b=e.target.closest('[data-x]');if(b){draft.items.splice(+b.dataset.x,1);drawSheet()}};
$('addItem').onclick=()=>{draft.items.push(blank());drawSheet();const ins=$('items').querySelectorAll('[data-k=name]');ins[ins.length-1]?.focus()};
$('mName').oninput=e=>draft.name=e.target.value;
const closeSheet=()=>{sAbort?.abort();$('sheet').close()};
$('shX').onclick=closeSheet;$('mCancel').onclick=closeSheet;
$('mSave').onclick=()=>{
 const t=sheetTot();
 draft.items=draft.items.filter(it=>it.name||+it.kcal);
 if(!draft.items.length){status('Add at least one food.',true);return}
 const name=(draft.name||'').trim()||draft.items.map(i=>i.name).filter(Boolean).slice(0,3).join(', ')||'Meal';
 const m={id:draft.id,t:draft.t||Date.now(),slot:draft.slot,name,items:draft.items,img:'',code:draft.code||'',kcal:r0(t.kcal),p:r0(t.p),c:r0(t.c),f:r0(t.f),fib:r0(t.fib)};
 const d=day(cur);const i=d.meals.findIndex(x=>x.id===m.id);if(i>=0)d.meals[i]=m;else d.meals.push(m);
 if(draft.code&&draft.items.length){const it=draft.items[0];S.products[draft.code]={code:draft.code,name:it.name||name,portion:it.portion||'',kcal:r0(it.kcal),p:+(+it.p).toFixed(1),c:+(+it.c).toFixed(1),f:+(+it.f).toFixed(1),fib:+(+it.fib||0).toFixed(1)}}
 save();$('sheet').close();render();toast((i>=0?'Updated ':'Logged ')+name);
};
$('mDel').onclick=()=>{const d=day(cur),k=cur;const i=d.meals.findIndex(x=>x.id===draft.id);if(i<0)return;const [m]=d.meals.splice(i,1);save();$('sheet').close();render();toast('Deleted '+m.name,()=>{day(k).meals.splice(i,0,m);save();render()})};
$('meals').onclick=e=>{const b=e.target.closest('.meal');if(!b)return;const m=day(cur).meals.find(x=>x.id===b.dataset.id);if(m)openSheet(m)};
$('manual').onclick=()=>{openSheet(null);draft.items.push(blank());drawSheet()};

// ---------- food search: built-in common foods + Open Food Facts ----------
const OFF='https://world.openfoodfacts.org',OFF_CA='https://ca.openfoodfacts.org';
const OFF_FIELDS='code,product_name,brands,serving_size,serving_quantity,nutriments';
const FOODS=(window.PLATE_FOODS||[]).map(([name,portion,kcal,p,c,f,fib])=>({name,portion,kcal,p,c,f,fib}));
const num=v=>typeof v==='number'&&isFinite(v)?v:typeof v==='string'&&v.trim()!==''&&isFinite(+v)?+v:null;
function offItem(p){
 const n=p.nutriments||{},kj=v=>v==null?null:v/4.184,sv=k=>num(n[k+'_serving']),hd=k=>num(n[k+'_100g']);
 const name=[p.product_name,String(p.brands||'').split(',')[0]].filter(x=>x&&String(x).trim()).join(', ').slice(0,120)||'Unnamed product';
 const kS=sv('energy-kcal')??kj(sv('energy')),k100=hd('energy-kcal')??kj(hd('energy')),sq=num(p.serving_quantity);
 if(kS>0)return{name,portion:String(p.serving_size||'1 serving'),kcal:kS,p:sv('proteins')??0,c:sv('carbohydrates')??0,f:sv('fat')??0,fib:sv('fiber')??0};
 if(k100>0&&sq){const m=sq/100;return{name,portion:String(p.serving_size||sq+' g'),kcal:k100*m,p:(hd('proteins')??0)*m,c:(hd('carbohydrates')??0)*m,f:(hd('fat')??0)*m,fib:(hd('fiber')??0)*m}}
 if(k100>0)return{name,portion:'100 g',kcal:k100,p:hd('proteins')??0,c:hd('carbohydrates')??0,f:hd('fat')??0,fib:hd('fiber')??0};
 return null;
}
function localMatches(q){
 const words=q.toLowerCase().split(/\s+/).filter(Boolean);if(!words.length)return[];
 const mine=Object.values(S.products).map(p=>({...p,mine:true}));
 return [...mine,...FOODS].map(f=>{const n=f.name.toLowerCase();if(!words.every(w=>n.includes(w)))return null;return{f,score:(n.startsWith(words[0])?0:1)+(f.mine?-0.5:0)}}).filter(Boolean).sort((a,b)=>a.score-b.score).slice(0,8).map(x=>x.f);
}
let sAbort=null,sTimer=0,sCache=new Map(),sShown=[];
function resBtn(f,i){return `<button type="button" class="res" data-r="${i}"><span><b>${esc(f.name)}</b><small>${esc(f.portion||'')}${f.mine?' · your product':''}</small></span><span>${r0(f.kcal)}</span></button>`}
function showResults(local,remote,state){
 sShown=[...local,...(remote||[])];
 let h=local.length?local.map((f,i)=>resBtn(f,i)).join(''):'';
 if(state==='loading')h+='<h4><span class="spin"></span>Searching packaged foods...</h4>';
 else if(state==='error')h+=`<h4>${navigator.onLine?'Packaged food search is busy. Try again in a moment.':'Offline: showing common foods only.'}</h4>`;
 else if(remote&&remote.length)h+='<h4>Packaged foods (Open Food Facts)</h4>'+remote.map((f,i)=>resBtn(f,local.length+i)).join('');
 else if(remote&&!local.length)h+='<h4>No matches. Try fewer words, or add it by hand.</h4>';
 $('sRes').innerHTML=h;
}
async function doSearch(q,now){
 q=q.trim();clearTimeout(sTimer);sAbort?.abort();
 if(!q){$('sRes').innerHTML='';return}
 const local=localMatches(q);
 if(q.length<3){showResults(local,null);return}
 const key=q.toLowerCase();
 if(sCache.has(key)){showResults(local,sCache.get(key));return}
 showResults(local,null,'loading');
 sTimer=setTimeout(async()=>{
  sAbort=new AbortController();const ctl=sAbort;
  try{
   const qs=new URLSearchParams({search_terms:q,search_simple:'1',action:'process',json:'1',page_size:'24',sort_by:'unique_scans_n',fields:OFF_FIELDS});
   const get=async host=>{const r=await fetch(`${host}/cgi/search.pl?${qs}`,{signal:ctl.signal});if(!r.ok)throw 0;const d=await r.json();return (d.products||[]).map(p=>{const it=offItem(p);return it&&{...it,code:String(p.code||'')}}).filter(Boolean).slice(0,12)};
   // Canadian products first, then the worldwide database
   let items=[];try{items=await get(OFF_CA)}catch(e){if(e?.name==='AbortError')throw e}
   if(!items.length)items=await get(OFF);
   sCache.set(key,items);if(ctl===sAbort)showResults(localMatches($('sI').value.trim()),items);
  }catch(e){if(e?.name!=='AbortError'&&ctl===sAbort)showResults(local,null,'error')}
 },now?0:450);
}
$('sI').oninput=e=>doSearch(e.target.value);
$('sI').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();doSearch(e.target.value,true)}};
$('sRes').onclick=e=>{
 const b=e.target.closest('[data-r]');if(!b)return;const f=sShown[+b.dataset.r];if(!f)return;
 draft.items.push({name:f.name,portion:f.portion||'',kcal:+f.kcal||0,p:+f.p||0,c:+f.c||0,f:+f.f||0,fib:+f.fib||0,q:1});
 $('sI').value='';$('sRes').innerHTML='';drawSheet();
 toast('Added '+f.name+'. Adjust servings if needed.');
};
$('descF').onsubmit=e=>{e.preventDefault();const t=$('descI').value.trim();$('descI').value='';openSheet(null,{query:t});if(!t)$('sI').focus()};

// ---------- barcode scanner ----------
let stream=null,scanTimer=0,zx=null,detector=null,scanBusy=false,zxReader=null;
const normCode=c=>{c=String(c||'').replace(/\D/g,'');return c.length===12?'0'+c:c};
const validCode=c=>/^(\d{8}|\d{13}|\d{14})$/.test(c);
async function openCam(){
 $('reticle').classList.remove('ok');
 if(!navigator.mediaDevices?.getUserMedia){pickPhoto();return}
 try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false})}
 catch(e){toast('Camera blocked. Allow camera access for this site in your browser settings, or type the number.');openSheet(null);noCode(true);return}
 $('vid').srcObject=stream;$('cam').showModal();
 try{await $('vid').play()}catch(e){}
 startScan();
}
function pickPhoto(){const i=document.createElement('input');i.type='file';i.accept='image/*';i.capture='environment';i.onchange=()=>i.files[0]&&fromPhoto(i.files[0]);i.click()}
function closeCam(){clearTimeout(scanTimer);scanTimer=0;stream?.getTracks().forEach(t=>t.stop());stream=null;$('vid').srcObject=null;if($('cam').open)$('cam').close()}
$('camX').onclick=closeCam;
$('cam').addEventListener('cancel',e=>{e.preventDefault();closeCam()});
$('scanB').onclick=openCam;
$('camType').onclick=()=>{closeCam();openSheet(null);noCode(true)};
$('camFile').onchange=e=>{const f=e.target.files[0];e.target.value='';if(!f)return;closeCam();fromPhoto(f)};
function shrinkFile(file,max){return new Promise((res,rej)=>{const u=URL.createObjectURL(file),im=new Image();im.onload=()=>{const s=Math.min(1,max/Math.max(im.naturalWidth,im.naturalHeight)),cv=document.createElement('canvas');cv.width=Math.round(im.naturalWidth*s);cv.height=Math.round(im.naturalHeight*s);cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);URL.revokeObjectURL(u);res(cv)};im.onerror=()=>{URL.revokeObjectURL(u);rej()};im.src=u})}
async function fromPhoto(f){
 openSheet(null,{status:'<span class="spin"></span>Reading the barcode...'});const my=draft;
 let code='';try{code=await decodeCanvas(await shrinkFile(f,1600))}catch(e){}
 if(draft!==my)return;code?lookup(code):noCode();
}
async function getDetector(){
 if(detector!==null)return detector;detector=false;
 if('BarcodeDetector' in window){try{const f=await BarcodeDetector.getSupportedFormats();if(f.includes('ean_13'))detector=new BarcodeDetector({formats:['ean_13','ean_8','upc_a','upc_e'].filter(x=>f.includes(x))})}catch(e){}}
 return detector;
}
function loadZX(){return zx||(zx=new Promise((res,rej)=>{if(window.ZXing)return res(window.ZXing);const s=document.createElement('script');s.src='vendor/zxing.min.js';s.onload=()=>window.ZXing?res(window.ZXing):rej();s.onerror=()=>{zx=null;rej()};document.head.appendChild(s)}))}
async function decodeCanvas(cv){
 const d=await getDetector();
 if(d){try{const r=await d.detect(cv);const c=normCode(r[0]?.rawValue);if(validCode(c))return c}catch(e){}}
 try{
  const Z=await loadZX();
  if(!zxReader){zxReader=new Z.MultiFormatReader();const h=new Map();h.set(Z.DecodeHintType.POSSIBLE_FORMATS,[Z.BarcodeFormat.EAN_13,Z.BarcodeFormat.EAN_8,Z.BarcodeFormat.UPC_A,Z.BarcodeFormat.UPC_E]);h.set(Z.DecodeHintType.TRY_HARDER,true);zxReader.setHints(h)}
  const c=normCode(zxReader.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(cv)))).getText());if(validCode(c))return c;
 }catch(e){}
 return '';
}
function startScan(){
 const v=$('vid');
 const tick=async()=>{
  if(!stream)return;
  if(v.videoWidth&&!scanBusy){
   scanBusy=true;
   try{
    const w=v.videoWidth,h=v.videoHeight,cw=Math.round(w*.8),ch=Math.round(h*.4),cv=document.createElement('canvas');
    const s=Math.min(1,1000/cw);cv.width=Math.round(cw*s);cv.height=Math.round(ch*s);
    cv.getContext('2d').drawImage(v,(w-cw)/2,(h-ch)/2,cw,ch,0,0,cv.width,cv.height);
    const code=await decodeCanvas(cv);
    if(code&&stream){$('reticle').classList.add('ok');navigator.vibrate?.(60);closeCam();openSheet(null);lookup(code);scanBusy=false;return}
   }catch(e){}
   scanBusy=false;
  }
  scanTimer=setTimeout(tick,180);
 };
 tick();
}
function noCode(typed){draft.needCode=true;draft.items=[];status(typed?'Type the number under the barcode.':'Could not read that barcode. Try again with the bars filling the frame, or type the number.',!typed);drawSheet();$('bcI').focus()}
async function lookup(code){
 code=normCode(code);draft.code=code;draft.needCode=false;
 const mine=S.products[code];
 const fill=(it,msg)=>{draft.name=it.name;$('mName').value=it.name;draft.items=[{name:it.name,portion:it.portion||'',kcal:+it.kcal||0,p:+it.p||0,c:+it.c||0,f:+it.f||0,fib:+it.fib||0,q:1}];status(msg);drawSheet()};
 if(mine){fill(mine,`Found <b>${esc(mine.name)}</b> in your products. Set servings, then save.`);return}
 status('<span class="spin"></span>Looking it up...');drawSheet();
 const my=draft;
 try{
  const r=await fetch(`${OFF}/api/v2/product/${code}.json?fields=${OFF_FIELDS}`);const d=await r.json().catch(()=>({}));
  if(draft!==my)return;
  const it=d.status===1&&d.product?offItem(d.product):null;
  if(it){fill(it,`Found <b>${esc(it.name)}</b> in Open Food Facts. Check it against the package, set servings, then save.`);return}
  const nm=d.product?.product_name?String(d.product.product_name):'';
  if(!draft.items.length)draft.items.push({...blank(),name:nm,q:1});
  if(nm){draft.name=nm;$('mName').value=nm}
  status(`${nm?`Found <b>${esc(nm)}</b>, but without nutrition numbers.`:`Barcode ${esc(code)} isn't in the free database yet.`} Type the numbers from the label below. Plate remembers it for next time.`);
  drawSheet();
 }catch(e){
  if(draft!==my)return;
  if(!draft.items.length)draft.items.push({...blank(),q:1});
  status(navigator.onLine?'Lookup failed. Type the numbers from the label below.':'You are offline. Type the numbers from the label below.',true);drawSheet();
 }
}
$('bcGo').onclick=()=>{const c=normCode($('bcI').value);if(!validCode(c)){status('Barcodes are 8, 12 or 13 digits. Check the number and try again.',true);return}$('bcI').value='';lookup(c)};
$('bcI').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('bcGo').click()}};

// ---------- water, strength, dates, weight ----------
$('water').onclick=e=>{const b=e.target.closest('[data-g]');if(!b)return;const d=day(cur),i=+b.dataset.g;d.water=d.water===i+1?i:i+1;save();render()};
$('strB').onclick=()=>{const d=day(cur);d.str=!d.str;save();render();if(d.str)toast('Nice. Strength training protects muscle while you change weight.')};
$('prev').onclick=()=>{cur=addDays(cur,-1);render()};
$('next').onclick=()=>{if(cur<today()){cur=addDays(cur,1);render()}};
$('wF').onsubmit=e=>{e.preventDefault();const v=+$('wI').value;const d=day(cur);if(v>0)d.weight=S.profile.units==='imperial'?v/LB:v;else delete d.weight;save();render();toast(v>0?'Weigh-in saved':'Weigh-in removed')};
$('jDueB').onclick=()=>{cur=today();render();$('wI').scrollIntoView({block:'center'});$('wI').focus()};

// ---------- daily check (rules, no AI) ----------
function bestFor(k,maxKcal,n){
 return FOODS.filter(f=>f.kcal>0&&f.kcal<=Math.max(maxKcal,150)&&f[k]>=(k==='p'?8:3)).sort((a,b)=>b[k]/b.kcal-a[k]/a.kcal).slice(0,n);
}
function renderCheck(){
 const P=S.profile,d=S.days[cur]||{meals:[],water:0},t=totals(cur),isToday=cur===today(),out=[];
 if(!d.meals.length){$('check').innerHTML=`<li>${isToday?'Nothing logged yet today. Scan a barcode or search a food to start.':'Nothing was logged this day.'}</li>`;return}
 const left=P.kcal-r0(t.kcal);
 out.push(left>=0?`${left.toLocaleString()} calories left${isToday?' today':''}.`:`${Math.abs(left).toLocaleString()} calories over target. One day doesn't change the trend; your weekly average matters more.`);
 const pg=r0(P.p-t.p);
 if(pg>15){const s=bestFor('p',Math.max(left,0),2);out.push(`Protein is ${pg} g short.`+(s.length?` Good fits: ${s.map(f=>`${f.name.toLowerCase()} (${r0(f.p)} g for ${f.kcal} cal)`).join(', or ')}.`:''))}
 else out.push({ok:`Protein is on target (${r0(t.p)} g).`});
 const fg=r0(P.fib-t.fib);
 if(fg>5){const s=bestFor('fib',Math.max(left,0),2);out.push(`Fibre is ${fg} g short.`+(s.length?` Try ${s.map(f=>`${f.name.toLowerCase()} (${r0(f.fib)} g)`).join(' or ')}.`:''))}
 else out.push({ok:`Fibre is on target (${r0(t.fib)} g).`});
 const wl=(P.water||8)-(d.water||0);if(wl>0)out.push(`${wl} more glass${wl>1?'es':''} of water to go.`);
 const ks=Array.from({length:7},(_,i)=>addDays(cur,i-6)),str=ks.filter(k=>S.days[k]?.str).length,need=P.str||2;
 if(str<need)out.push(`${str} of ${need} strength sessions in the last 7 days.${d.str?'':' A workout today would help keep muscle.'}`);
 else out.push({ok:`${str} strength sessions in the last 7 days. Nice.`});
 $('check').innerHTML=out.map(x=>typeof x==='string'?`<li>${esc(x)}</li>`:`<li class="ok">${esc(x.ok)}</li>`).join('');
}

// ---------- goals ----------
const G=$;
G('gWday').innerHTML=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map((d,i)=>`<option value="${i}">${d}</option>`).join('');
function heightCm(imp){if(!imp)return +G('gH').value||168;const ft=+G('gH').value,inch=+G('gHin').value;return ft||inch?(ft*12+inch)*2.54:168}
function setHeight(cm,imp){
 G('gHL').textContent=imp?'Height (ft, in)':'Height (cm)';G('gHin').hidden=!imp;G('gH').placeholder=imp?'ft':'';G('gH').setAttribute('aria-label',imp?'Height, feet':'Height, centimetres');
 if(imp){const t=Math.round(cm/2.54);G('gH').value=Math.floor(t/12);G('gHin').value=t%12}else G('gH').value=Math.round(cm);
}
let gTdee=0;
function fillGoals(){
 const P=S.profile;gTdee=P.tdee||0;const imp=P.units==='imperial',j=jinfo();
 G('gUnits').value=P.units;G('gSex').value=P.sex;G('gAge').value=P.age;
 G('gWL').textContent=imp?'Weight (lb)':'Weight (kg)';G('gSWL').textContent=imp?'Start weight (lb)':'Start weight (kg)';
 setHeight(P.h,imp);G('gW').value=(imp?P.w*LB:P.w).toFixed(1);G('gGW').value=P.gw?(imp?P.gw*LB:P.gw).toFixed(1):'';
 G('gAct').value=String(P.act);G('gTrain').value=P.train||'lift';G('gMeals').value=String(P.meals||4);G('gTune').open=false;G('gAim').value=P.aim;G('gPreg').checked=!!P.preg;G('gWday').value=String(P.wday??1);
 G('gSD').value=j.sd;G('gSW').value=(imp?j.sw*LB:j.sw).toFixed(1);syncStart();
 for(const [id,k] of [['tK','kcal'],['tP','p'],['tC','c'],['tF','f'],['tFib','fib'],['tW','water'],['tS','str']])G(id).value=P[k]??'';
 showWhy(calc(readGoals()));
}
function readGoals(){
 const imp=G('gUnits').value==='imperial',kg=v=>imp?v/LB:v;
 return{units:G('gUnits').value,sex:G('gSex').value,age:+G('gAge').value||30,h:heightCm(imp),w:kg(+G('gW').value)||70,gw:+G('gGW').value?kg(+G('gGW').value):0,act:+G('gAct').value,aim:G('gAim').value,train:G('gTrain').value,meals:+G('gMeals').value,preg:G('gPreg').checked,wday:+G('gWday').value,
  sd:/^\d{4}-\d\d-\d\d$/.test(G('gSD').value)?G('gSD').value:jinfo().sd,sw:+G('gSW').value?kg(+G('gSW').value):jinfo().sw,tdee:gTdee};
}
function showWhy(t){
 G('gWarn').hidden=!t.warn.length;G('gWarn').textContent=t.warn.join(' ');
 const imp=G('gUnits').value==='imperial',U=imp?LB:1,u=imp?'lb':'kg',pw=Math.round(t.protW*U);
 const rateTxt=t.rate?`${(t.rate*U).toFixed(1)} ${u} a week`:t.aimUsed==='gain'?'slow gain':'hold steady';
 const box=(v,l,w)=>`<div${w?' class="wide"':''}><b>${v}</b><small>${l}</small></div>`;
 G('gPlan').innerHTML=box((+G('tK').value||t.kcal).toLocaleString(),'calories a day')+box((+G('tP').value||t.p)+' g','protein')+box((+G('tC').value||t.c)+' g','carbs')+box((+G('tF').value||t.f)+' g','fat')
  +box(t.fib+' g','fibre')+box(t.water+' glasses','water')+box(t.str+' a week','strength sessions')+box(Math.round((+G('tP').value||t.p)/t.meals/5)*5+' g','protein per meal ('+t.meals+' meals)')
  +box(rateTxt,'expected pace')+(t.tdee?box(t.tdee.toLocaleString(),'maintenance calories'+(gTdee?' (measured)':'')):'');
 G('gWhy').textContent=`How this was built: maintenance from your size, age and activity${gTdee?' (corrected by Smart adjust)':''}, then ${t.aimUsed==='maintain'?'kept at maintenance':t.aimUsed==='gain'?'10% above it for muscle':'a deficit for your pace'}. Protein is ${imp?(t.gkg/2.2).toFixed(2).replace(/0$/,'')+' g per lb':t.gkg+' g per kg'} of ${G('gGW').value?'your goal weight':'a healthy weight for your height'} (${pw} ${u}), set for your training. Fat is ${t.train==='endur'||t.train==='lift4'?25:28}% of calories and carbs fill the rest. Everything updates as you type.`;
 showSplit();
}
function showSplit(){if(!showSplit.busy){showSplit.busy=1;try{showWhy(calc(readGoals()))}finally{showSplit.busy=0}return}const k=+G('tK').value||0,p=+G('tP').value||0,c=+G('tC').value||0,f=+G('tF').value||0,sp=split(k,p,c,f),sum=p*4+c*4+f*9;
 G('gSplit').textContent=`${sp.p}% protein · ${sp.c}% carbs · ${sp.f}% fat${Math.abs(sum-k)>15?` (adds up to ${Math.round(sum).toLocaleString()} calories)`:''}`}
// keep calories and macros in step: calories, protein or fat change the carbs; carbs change the calories
const carbFill=()=>{G('tC').value=Math.max(0,Math.round(((+G('tK').value||0)-(+G('tP').value||0)*4-(+G('tF').value||0)*9)/4));showSplit()};
G('tK').addEventListener('input',carbFill);G('tP').addEventListener('input',carbFill);G('tF').addEventListener('input',carbFill);
G('tC').addEventListener('input',()=>{G('tK').value=Math.round((+G('tP').value||0)*4+(+G('tC').value||0)*4+(+G('tF').value||0)*9);showSplit()});
G('gCalc').onclick=()=>{const t=calc(readGoals());for(const [id,k] of [['tK','kcal'],['tP','p'],['tC','c'],['tF','f'],['tFib','fib'],['tW','water'],['tS','str']])G(id).value=t[k];showWhy(t)};
G('gUnits').onchange=()=>{const n=G('gUnits').value==='imperial',imp=!n,kg=v=>imp?v/LB:v,h=heightCm(imp),w=kg(+G('gW').value),gw=+G('gGW').value?kg(+G('gGW').value):0,sw=+G('gSW').value?kg(+G('gSW').value):0,show=v=>v?(n?v*LB:v).toFixed(1):'';
 G('gWL').textContent=n?'Weight (lb)':'Weight (kg)';G('gSWL').textContent=n?'Start weight (lb)':'Start weight (kg)';setHeight(h,n);G('gW').value=show(w);G('gGW').value=show(gw);G('gSW').value=show(sw)};
const syncStart=()=>{const wk=Object.keys(S.days).filter(k=>S.days[k].weight&&k<today());if(wk.length)return;if(+G('gW').value){G('gSW').value=G('gW').value;G('gSD').value=today()}};
G('gW').addEventListener('input',syncStart);G('gW').addEventListener('change',syncStart);
G('gRestart').onclick=()=>{const imp=G('gUnits').value==='imperial',w=jinfo().curW;G('gSD').value=today();G('gSW').value=(imp?w*LB:w).toFixed(1)};
['gSex','gAge','gH','gHin','gW','gGW','gAct','gAim','gPreg','gTrain','gMeals'].forEach(id=>{const f=()=>{if(['gW','gAct','gSex','gAge','gH','gHin'].includes(id))gTdee=0;G('gCalc').click()};G(id).addEventListener('change',f);if(G(id).tagName==='INPUT'&&G(id).type!=='checkbox')G(id).addEventListener('input',f)});
$('gear').onclick=()=>{fillGoals();$('goals').showModal()};
G('gX').onclick=()=>$('goals').close();
G('gF').onsubmit=e=>{e.preventDefault();const p=readGoals(),t=calc(p);Object.assign(p,{perMeal:0,kcal:+G('tK').value||t.kcal,p:+G('tP').value||t.p,c:+G('tC').value||t.c,f:+G('tF').value||t.f,fib:+G('tFib').value||t.fib,water:+G('tW').value||t.water,str:+G('tS').value||t.str});S.profile=p;{const d=day(today());if(!d.weight)d.weight=p.w}save();$('goals').close();render();toast('Goals saved')};
G('gF').addEventListener('submit',()=>{S.profile.mv=2;save()});

// ---------- backup ----------
$('exportB').onclick=()=>{const b=new Blob([JSON.stringify(S)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=`plate-backup-${today()}.json`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000)};
$('importI').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const d=JSON.parse(await f.text());if(!d||typeof d!=='object'||!d.days||!d.profile)throw 0;const prev=S;S=d;S.products=S.products||{};S.usage=prev.usage;save();render();toast('Backup restored',()=>{S=prev;save();render()})}catch(err){toast('That file is not a Plate backup.')}};

// ---------- install ----------
let deferred=null;
const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
const isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
let dismissed=false;try{dismissed=localStorage.getItem('plate.noInstall')===today()}catch(e){}
addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;if(!dismissed){$('install').hidden=false;$('installB').hidden=false}});
if(isIOS&&!standalone&&!dismissed){$('install').hidden=false;$('installB').hidden=true;$('installT').textContent='Install Plate: tap the Share button, then Add to Home Screen.'}
$('installB').onclick=async()=>{if(!deferred)return;deferred.prompt();await deferred.userChoice.catch(()=>{});deferred=null;$('install').hidden=true};
$('installX').onclick=()=>{$('install').hidden=true;try{localStorage.setItem('plate.noInstall',today())}catch(e){}};
if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));

// ---------- start ----------
setInterval(()=>{const t=today();if(t!==render.last){if(render.last&&cur===render.last)cur=t;render.last=t;render()}},60000);render.last=today();
render();
if(fresh)setTimeout(()=>{fillGoals();$('goals').showModal()},400);
}
