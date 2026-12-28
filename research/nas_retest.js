const fs=require('fs'),N=require('../public/js/nas-engine.js');
N.SYS=N.SYS.concat(require('./retired-setups.js'));const B=fs.readFileSync('../pipeline/raw/ndx_ohlc.csv','utf8').trim().split('\n').slice(1).map(l=>{const a=l.split(',');return{d:a[0],o:+a[1],h:+a[2],l:+a[3],c:+a[4]}}),X=N.ind(B),n=B.length,C=X.c;
const COST=.0012,FUND=.0003,T=B.map(b=>Date.parse(b.d)),cd=(i,j)=>(T[j]-T[i])/864e5;
let seed=9;const rnd=()=>{seed=(seed*1664525+1013904223)%4294967296;return seed/4294967296};
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length,sd=a=>{const m=mean(a);return Math.sqrt(a.reduce((s,x)=>s+(x-m)**2,0)/(a.length-1))};
// weekly VWAP stand-in: no volume in the daily file, so the average typical price of the week's sessions
const wk=B.map((b,i)=>{let s=0,k=0;for(let j=i;j>=0&&T[i]-T[j]<6*864e5&&new Date(T[j]).getUTCDay()<=new Date(T[i]).getUTCDay();j--){s+=(B[j].h+B[j].l+B[j].c)/3;k++}return s/k});
const fib=(i,f)=>{let lo=i-59;for(let j=i-59;j<=i;j++)if(B[j].l<B[lo].l)lo=j;let hi=lo;for(let j=lo;j<=i;j++)if(B[j].h>B[hi].h)hi=j;return B[hi].h-f*(B[hi].h-B[lo].l)};
const limit=(i,px)=>{if(!(px>0))return null;for(let j=i+1;j<=Math.min(n-1,i+3);j++){if(B[j].o<=px)return{j,p:B[j].o,at:'o'};if(B[j].l<=px)return{j,p:px,at:'l'}}return null};
const ENT={close:i=>({j:i,p:C[i],at:'c'}),'next open':i=>i+1<n?{j:i+1,p:B[i+1].o,at:'o'}:null,'weekly VWAP limit':i=>limit(i,wk[i]),'fib .382':i=>limit(i,fib(i,.382)<C[i]?fib(i,.382):0),'fib .5':i=>limit(i,fib(i,.5)<C[i]?fib(i,.5):0),'fib .618':i=>limit(i,fib(i,.618)<C[i]?fib(i,.618):0),'0.5 ATR lower limit':i=>limit(i,C[i]-.5*X.atr[i])};
const STP=['live','2 ATR','3 ATR','4 ATR'],EXI=['live','1R target','2R target','3 ATR trail','5 sessions'];
function sim(s,en,st,ex,from,to,flt){const out=[];let i=Math.max(200,from);while(i<to){if(!s.sig(X,i,B)||(flt&&!flt(i))){i++;continue}
 const e=ENT[en](i);if(!e){out.push({i,miss:1,r:0,ret:0,d:B[i].d});i++;continue}
 const a=X.atr[i];let stop=st==='live'?e.p*(s.stop(X,B,i)/C[i]):e.p-+st[0]*a;const rk=e.p-stop,onC=s.onClose&&st==='live',tgt=ex[1]==='R'?e.p+ +ex[0]*rk:null;let best=e.p,px=null,j=e.j;
 const first=e.at==='c'?e.j+1:e.j;
 for(j=first;j<n;j++){const b=B[j],entryBar=j===e.j;
  if(onC?b.c<=stop:b.l<=stop){px=onC?b.c:(entryBar?stop:Math.min(b.o,stop));break}
  if(tgt&&b.h>=tgt&&!(entryBar&&e.at==='l')){px=entryBar?tgt:Math.max(b.o,tgt);break}
  if(ex==='live'){if(j>i&&(s.exit(X,B,j)||j-i>=s.days)){px=b.c;break}if(s.trail){best=Math.max(best,b.c);if(st==='live')stop=Math.max(stop,best-s.trail*X.atrc[j]);else stop=Math.max(stop,best-rk)}}
  else if(ex==='3 ATR trail'){best=Math.max(best,b.c);stop=Math.max(stop,best-3*X.atr[j])}
  else if(ex==='5 sessions'){if(j-i>=5){px=b.c;break}}
  else if(j-i>=40){px=b.c;break}}
 if(px==null)break;const ret=px/e.p-1-COST-FUND*cd(e.j,j);out.push({i,j,d:B[i].d,ret,r:ret/(rk/e.p),h:j-e.j});
 const re=ex==='live'&&st==='live'&&en==='close'&&(s.id==='WEAK'||s.id==='DOWN3'||s.id==='MONTH');i=re?j:j+1;}return out}
const cut=B.findIndex(b=>b.d>='2010-01-01');
const stats=v=>{const f=v.filter(x=>!x.miss),r=f.map(x=>x.r);let e=0,pk=0,dd=0,ls=0,ml=0;f.forEach(x=>{e+=x.r;pk=Math.max(pk,e);dd=Math.max(dd,pk-e);ls=x.r<=0?ls+1:0;ml=Math.max(ml,ls)});return{n:f.length,miss:v.length-f.length,avgR:mean(r),ret:100*mean(f.map(x=>x.ret)),win:100*r.filter(x=>x>0).length/r.length,streak:ml,dd,t:mean(v.map(x=>x.r))/(sd(v.map(x=>x.r))/Math.sqrt(v.length))}};
const boot=v=>{const b={};v.filter(x=>!x.miss).forEach(x=>(b[x.d.slice(0,7)]=b[x.d.slice(0,7)]||[]).push(x.ret));const k=Object.values(b),m=[];for(let q=0;q<2000;q++){let s=0,c=0;for(let z=0;z<k.length;z++){const g=k[Math.floor(rnd()*k.length)];g.forEach(x=>{s+=x;c++})}m.push(s/c)}m.sort((a,b)=>a-b);return[100*m[100],100*m[1900]]};
const random=v=>{let s=0,c=0;v.filter(x=>!x.miss).forEach(x=>{for(let q=0;q<30;q++){const a=200+Math.floor(rnd()*(n-240));s+=C[a+x.h]/C[a]-1-COST-FUND*cd(a,a+x.h);c++}});return 100*s/c};
const yrs=v=>{const o={};v.forEach(x=>{const y=x.d.slice(0,4);o[y]=(o[y]||0)+x.r});return o};
const J={base:{},pick:{},filters:{}};let tried=0;const f2=x=>(x>=0?'+':'')+x.toFixed(2);
console.log('=== BAR 1: live setups');
for(const s of N.SYS){const a=sim(s,'close','live','live',200,cut),b=sim(s,'close','live','live',cut,n),al=a.concat(b),A=stats(a),Z=stats(b),L=stats(al),bo=boot(al),ra=random(al),eng=N.replay(s,B,X).done.length;
 const ok=L.n>=100&&A.avgR>0&&Z.avgR>0&&bo[0]>0&&L.ret>ra;J.base[s.id]={A,Z,L,bo,ra,ok,years:yrs(b)};console.log(s.id,ok?'STAYS':'FAILS',`n ${A.n}/${Z.n} (engine total ${eng}) avgR ${A.avgR.toFixed(3)}/${Z.avgR.toFixed(3)} ret ${f2(A.ret)}/${f2(Z.ret)}% win ${Z.win.toFixed(0)}% streak ${Z.streak} maxDD ${Z.dd.toFixed(1)}R range ${f2(bo[0])}..${f2(bo[1])}% random ${f2(ra)}%`);console.log('   by year R',Object.entries(yrs(b)).map(([y,r])=>y.slice(2)+':'+f2(r)).join(' '))}
console.log('=== BAR 2: entries, stops, exits');
for(const s of N.SYS){let best=null;const tab=[];for(const en in ENT)for(const st of STP)for(const ex of EXI){if(en==='close'&&st==='live'&&ex==='live')continue;tried++;const v=sim(s,en,st,ex,200,cut),q=stats(v);tab.push([en,st,ex,q]);if(q.n>=60&&(!best||q.t>best.q.t))best={en,st,ex,q}}
 const b0=sim(s,'close','live','live',200,cut),b=sim(s,'close','live','live',cut,n),v=sim(s,best.en,best.st,best.ex,cut,n),yb=yrs(b),yv=yrs(v),d=[];for(let y=2010;y<=2026;y++)d.push((yv[y]||0)-(yb[y]||0));let c=0;for(let q=0;q<20000;q++){let z=0;for(let k=0;k<17;k++)z+=d[Math.floor(rnd()*17)];if(z<=0)c++}
 const p=c/20000,V=stats(v),Q=stats(b),g=mean(d);J.pick[s.id]={best:[best.en,best.st,best.ex],before:best.q,baseBefore:stats(b0),after:V,base:Q,gain:g,p};
 console.log(s.id,`pick [${best.en} | ${best.st} stop | ${best.ex} exit] before2010 t ${best.q.t.toFixed(2)} vs live ${stats(b0).t.toFixed(2)} => 2010+: ${V.n} fills ${V.miss} missed avgR ${V.avgR.toFixed(3)} dd ${V.dd.toFixed(1)} streak ${V.streak} R/yr ${(V.avgR*V.n/17).toFixed(2)} vs live ${(Q.avgR*Q.n/17).toFixed(2)} gain ${g.toFixed(2)} p ${p.toFixed(3)} ${g>0&&p<.01?'REPLACES':'keep live rule'}`);
 // entry-only view, both periods, for the report (not used to choose)
 J.pick[s.id].entries={};for(const en in ENT){const u=stats(sim(s,en,'live','live',200,cut)),w=stats(sim(s,en,'live','live',cut,n));J.pick[s.id].entries[en]={u,w};console.log('    ',en.padEnd(20),`before: ${u.n}f ${u.miss}m total ${(u.avgR*u.n).toFixed(1)}R | 2010+: ${w.n}f ${w.miss}m total ${(w.avgR*w.n).toFixed(1)}R avgR ${w.avgR.toFixed(3)}`)}
 J.pick[s.id].stops={};for(const st of STP){const w=stats(sim(s,'close',st,'live',cut,n)),u=stats(sim(s,'close',st,'live',200,cut));J.pick[s.id].stops[st]={u,w}}console.log('     stops 2010+ total R:',STP.map(st=>st+' '+(J.pick[s.id].stops[st].w.avgR*J.pick[s.id].stops[st].w.n).toFixed(1)).join(' | '))}
console.log('=== BAR 3: filters');
const vix={};JSON.parse(fs.readFileSync(process.argv[2])).forEach(([t,c])=>vix[new Date(t*1000).toISOString().slice(0,10)]=c);const V=i=>vix[B[i].d],tsc={},TS=i=>tsc[i]??(tsc[i]=(()=>{const k=B.slice(Math.max(0,i-520),i+1);return N.tech(k,N.ind(k),V(i)||null).trend})());
const md={};B.forEach((b,i)=>{if(i)(md[b.d.slice(5)]=md[b.d.slice(5)]||[]).push([b.d,C[i]>C[i-1]?1:0])});const lean=i=>{let s=0,k=0,t=T[i];for(let q=0,ds=t;q<5;){ds+=864e5;const w=new Date(ds).getUTCDay();if(w%6===0)continue;q++;(md[new Date(ds).toISOString().slice(5,10)]||[]).forEach(z=>{if(z[0]<B[i].d.slice(0,4)){s+=z[1];k++}})}return k>30?s/k:null};
const F={'season next 5 days leans up':i=>lean(i)==null?null:lean(i)>=.55,'trend score above 10':i=>i<520?null:TS(i)>10,'trend score below -10':i=>i<520?null:TS(i)<-10,'VIX over 20':i=>V(i)==null?null:V(i)>20,'VIX over 30':i=>V(i)==null?null:V(i)>30,'VIX under 15':i=>V(i)==null?null:V(i)<15};
for(const s of N.SYS){const al=sim(s,'close','live','live',200,n).filter(x=>!x.miss),gap=(v,f)=>{const a=v.filter(x=>f(x.i)===true).map(x=>x.r),b=v.filter(x=>f(x.i)===false).map(x=>x.r);if(a.length<10||b.length<10)return null;return{a:a.length,b:b.length,ma:mean(a),mb:mean(b),g:mean(a)-mean(b),t:(mean(a)-mean(b))/Math.sqrt(sd(a)**2/a.length+sd(b)**2/b.length)}};let best=null;for(const k in F){tried++;const q=gap(al.filter(x=>x.d<'2010'),F[k]);if(q&&(!best||q.t>best.q.t))best={k,q}}
 const h=gap(al.filter(x=>x.d>='2010'),F[best.k]),pv=h?1-0.5*(1+Math.sign(h.t)*Math.sqrt(1-Math.exp(-2*h.t*h.t/Math.PI))):null;J.filters[s.id]={k:best.k,before:best.q,after:h,p:pv};console.log(s.id,best.k,`before kept ${best.q.a} ${best.q.ma.toFixed(3)} skipped ${best.q.b} ${best.q.mb.toFixed(3)} t ${best.q.t.toFixed(2)} => 2010+ `,h?`kept ${h.a} ${h.ma.toFixed(3)} skipped ${h.b} ${h.mb.toFixed(3)} p ${pv.toFixed(3)} ${h.g>0&&pv<.01&&h.a>=30&&h.b>=30?'USE':'no'}`:'too few')}
// one Nasdaq position at a time: how the five overlap
const all=N.SYS.flatMap(s=>sim(s,'close','live','live',cut,n).filter(x=>!x.miss).map(x=>({...x,id:s.id,k:s.risk}))).sort((a,b)=>a.i-b.i||b.k-a.k);let busy=-1;const one=[];all.forEach(x=>{if(x.i>=busy){one.push(x);busy=x.j}});let e=0,pk=0,dd=0;const y={};one.forEach(x=>{const g=x.r*x.k;e+=g;pk=Math.max(pk,e);dd=Math.max(dd,pk-e);y[x.d.slice(0,4)]=(y[x.d.slice(0,4)]||0)+g});
J.port={n:one.length,perYear:e/17,dd,years:y,tried};console.log('=== ALL FIVE, one position at a time, live risk sizes, 2010+:',one.length,'trades',(e/17).toFixed(2)+'% of account a year, max drawdown',dd.toFixed(1)+'%',JSON.stringify(Object.fromEntries(Object.entries(y).map(([a,b])=>[a,+b.toFixed(1)]))));console.log('variations tried',tried);
fs.writeFileSync('nas_retest.json',JSON.stringify(J));
