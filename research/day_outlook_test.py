# usage: python3 -I research/day_outlook_test.py <raw_dir>
import csv,json,math,random,statistics as st,sys
from datetime import date,timedelta as T
RAW=sys.argv[1];D=date.fromisoformat;random.seed(3)
B=[(D(r[0]),*map(float,r[1:5])) for r in json.load(open(RAW+'/btc_bitstamp_1d.json'))];B=[r for r in sorted(B) if r[0]>=date(2014,8,20)][:-1]
N=[(D(r[0]),*map(float,r[1:5])) for r in csv.reader(open(RAW+'/ndx_ohlc.csv')) if r[0][:1].isdigit()]
lo=lambda p:math.log(p/(1-p));inv=lambda z:1/(1+math.exp(-z));W=['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
def q(a,p):a=sorted(a);i=p*(len(a)-1);k=int(i);return a[k]+(a[min(k+1,len(a)-1)]-a[k])*(i-k)
for name,R,split in(('BTC',B,2020),('NAS',N,2006)):
    X=[]
    for i in range(21,len(R)):
        d,o,h,l,c=R[i];p=R[i-1][4];tr=[max(R[j][2],R[j-1][4])/R[j-1][4]-min(R[j][3],R[j-1][4])/R[j-1][4] for j in range(i-20,i)];a=sum(tr)/20
        X.append((d,c>p,max(h/p-1,0),max(1-l/p,0),a,(c/p-1)))
    print('\n',name,len(X),X[0][0],X[-1][0],'up',round(100*sum(x[1] for x in X)/len(X),1))
    for w in range(7):
        v=[x for x in X if x[0].weekday()==w]
        if v:
            f=lambda s:round(100*sum(x[1] for x in s)/len(s),1);print('  ',W[w],len(v),'up',f(v),'early',f([x for x in v if x[0].year<split]),'late',f([x for x in v if x[0].year>=split]),'avg %.2f%%'%(100*st.mean(x[5] for x in v)),'med up/down /ATR %.2f %.2f'%(st.median(x[2]/x[4] for x in v),st.median(x[3]/x[4] for x in v)))
    def preds(kw,kd,years):
        out=[]
        for y in years:
            H=[x for x in X if x[0].year<y]
            if len(H)<500:continue
            b=sum(x[1] for x in H)/len(H);wd={};md={}
            for x in H:
                z=wd.setdefault(x[0].weekday(),[0,0]);z[0]+=x[1];z[1]+=1
                for s in range(-2,3):
                    e=x[0]+T(s);z=md.setdefault((e.month,e.day),[0,0]);z[0]+=x[1];z[1]+=1
            for x in X:
                if x[0].year!=y:continue
                a,m=wd[x[0].weekday()];u,n=md.get((x[0].month,x[0].day),(0,0));z=lo(b)
                if kw is not None:z+=lo((a+kw*b)/(m+kw))-lo(b)
                if kd is not None:z+=lo((u+kd*b)/(n+kd))-lo(b)
                out.append((x[0],inv(z),x[1],b))
        return out
    ys=range(X[0][0].year+2,split);best=None
    for kw in(None,100,300,1000,3000):
        for kd in(None,30,100,300,1000):
            P=preds(kw,kd,ys);s=st.mean((p-u)**2 for _,p,u,_ in P)
            if best is None or s<best[0]:best=(s,kw,kd)
    base=st.mean((b-u)**2 for _,p,u,b in preds(None,None,ys));print('  chosen',best,'older-data base',base)
    for lab,kw,kd in(('chosen',best[1],best[2]),('fixed 300/100',300,100)):
        P=preds(kw,kd,range(split,2027));g=[((b-u)**2-(p-u)**2,d) for d,p,u,b in P];m={}
        for v,d in g:m.setdefault((d.year,d.month),[]).append(v)
        k=list(m.values());bs=[]
        for _ in range(2000):
            z=[random.choice(k) for _ in k];bs.append(sum(map(sum,z))/sum(map(len,z)))
        bs.sort();print('  ',lab,'newer: gain x1e4 %.2f range %.2f..%.2f'%(1e4*st.mean(v for v,_ in g),1e4*bs[100],1e4*bs[1900]))
        for t0,t1 in((0,.47),(.47,.5),(.5,.53),(.53,.56),(.56,.6),(.6,1)):
            v=[u for _,p,u,_ in P if t0<=p<t1]
            if v:print('     said %.0f-%.0f%%: %d days, green %.1f%%'%(100*t0,100*t1,len(v),100*sum(v)/len(v)))
        c=[(p>=.5)==bool(u) for _,p,u,_ in P];print('     call right %.1f%%, always green right %.1f%%'%(100*st.mean(c),100*st.mean(u for _,_,u,_ in P)))
    hit={}
    for y in range(split,2027):
        H=[x for x in X if x[0].year<y];Q={}
        for w in range(7):
            v=[x for x in H if x[0].weekday()==w]
            if v:Q[w]=[q([x[k]/x[4] for x in v],p) for k in(2,3) for p in(.5,.9)]
        for x in X:
            if x[0].year==y:
                for i,(k,p) in enumerate(((2,.5),(2,.9),(3,.5),(3,.9))):hit.setdefault(i,[]).append(x[k]/x[4]>Q[x[0].weekday()][i])
    print('  range, newer data: past usual top %.1f%%, wide top %.1f%%, usual bottom %.1f%%, wide bottom %.1f%%'%tuple(100*st.mean(hit[i]) for i in(0,1,2,3)))
