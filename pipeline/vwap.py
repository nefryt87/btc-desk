import json, urllib.request, time, sys
URL="https://api.hyperliquid.xyz/info"
def post(b): return json.load(urllib.request.urlopen(urllib.request.Request(URL,data=json.dumps(b).encode(),headers={"Content-Type":"application/json"}),timeout=20))
now=int(time.time()*1000)
for coin,anchors in (("BTC",[("crash low Dec 5","2026-12-05"),("week (Mon Dec 14)","2026-12-14"),("Dec 16 UTC day","2026-12-16")]),("xyz:XYZ100",[("Dec 10 drop","2026-12-10"),("week (Mon Dec 14)","2026-12-14"),("today's low (Dec 16)","2026-12-16")])):
    k=post({"type":"candleSnapshot","req":{"coin":coin,"interval":"1h","startTime":now-14*86400000,"endTime":now}})
    m=post({"type":"metaAndAssetCtxs","dex":"xyz" if coin.startswith("xyz") else ""})
    for lab,a in anchors:
        t0=int(time.mktime(time.strptime(a,"%Y-%m-%d"))*1000)
        s=[x for x in k if x["t"]>=t0]; pv=sum((float(x["h"])+float(x["l"])+float(x["c"]))/3*float(x["v"]) for x in s); v=sum(float(x["v"]) for x in s)
        print(coin,lab,round(pv/v) if v else None)
