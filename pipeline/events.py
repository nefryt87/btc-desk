# events.py - scheduled macro and market events Nov 30, 2026 - Feb 28, 2027. Times are Central (CT).
# Sources: Fed FOMC calendar (revised Nov 12, 2026), BLS 2026/2027 release calendars, BEA 2027 schedule, NYSE holidays,
# CME expiry rules (monthly options: third Friday; CME Bitcoin futures: last Friday of the month).
import json, sys
CODE = open(__file__).read()
FED = "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm"; NYSE = "https://www.nyse.com/markets/hours-calendars"
CME = "https://www.cmegroup.com/markets/cryptocurrencies/bitcoin/bitcoin.calendar.html"; BEA = "https://www.bea.gov/news/schedule/next-year"
B = lambda y, m: f"https://www.bls.gov/schedule/{y}/{m:02d}_sched_list.htm"
ev = [
 ("2026-11-30", "Monthly close (Nov)", "Market", "https://www.coinglass.com/today"),
 ("2026-12-04", "US jobs report (Nov)", "BLS", B(2026, 12)),
 ("2026-12-09", "FOMC decision 1:00 pm CT + press conference", "Fed", FED),
 ("2026-12-10", "CPI (Nov) 7:30 am CT", "BLS", B(2026, 12)),
 ("2026-12-15", "PPI (Nov) 7:30 am CT", "BLS", B(2026, 12)),
 ("2026-12-18", "Quarterly options and futures expiry (quad witching)", "Market", "https://www.cmegroup.com/trading/equity-index/rolldates.html"),
 ("2026-12-23", "PCE (Nov) 7:30 am CT", "BEA", "https://www.bea.gov/news/schedule"),
 ("2026-12-24", "US half-day session (noon CT close)", "NYSE", NYSE),
 ("2026-12-25", "Christmas, US markets closed; CME BTC futures expiry (Dec)", "NYSE / CME", NYSE),
 ("2026-12-30", "FOMC minutes 1:00 pm CT", "Fed", FED),
 ("2026-12-31", "Monthly, quarterly and yearly close", "Market", "https://www.coinglass.com/today"),
 ("2027-01-01", "New Year holiday, US markets closed", "NYSE", NYSE),
 ("2027-01-08", "US jobs report (Dec) 7:30 am CT", "BLS", B(2027, 1)),
 ("2027-01-13", "CPI (Dec) 7:30 am CT", "BLS", B(2027, 1)),
 ("2027-01-15", "Monthly options expiry", "Market", "https://www.cmegroup.com/trading/equity-index/rolldates.html"),
 ("2027-01-18", "MLK Day, US markets closed", "NYSE", NYSE),
 ("2027-01-27", "FOMC decision 1:00 pm CT + press conference", "Fed", FED),
 ("2027-01-28", "PCE (Dec) + Q4 GDP advance 7:30 am CT", "BEA", BEA),
 ("2027-01-29", "CME BTC futures expiry (Jan)", "CME", CME),
 ("2027-01-31", "Monthly close (Jan)", "Market", "https://www.coinglass.com/today"),
 ("2027-02-05", "US jobs report (Jan) 7:30 am CT", "BLS", B(2027, 2)),
 ("2027-02-11", "CPI (Jan) 7:30 am CT", "BLS", B(2027, 2)),
 ("2027-02-12", "PPI (Jan) 7:30 am CT", "BLS", B(2027, 2)),
 ("2027-02-15", "Presidents Day, US markets closed", "NYSE", NYSE),
 ("2027-02-17", "FOMC minutes (Jan meeting) 1:00 pm CT, expected", "Fed", FED),
 ("2027-02-19", "Monthly options expiry", "Market", "https://www.cmegroup.com/trading/equity-index/rolldates.html"),
 ("2027-02-25", "PCE (Jan) + Q4 GDP second estimate 7:30 am CT", "BEA", BEA),
 ("2027-02-26", "CME BTC futures expiry (Feb)", "CME", CME),
 ("2027-02-28", "Monthly close (Feb)", "Market", "https://www.coinglass.com/today"),
]
rows = [{"date": d, "event": e, "source": s, "link": l} for d, e, s, l in ev]
json.dump({"rows": rows, "meta": [{"label": "events.py", "value": CODE, "type": "code", "lang": "python"},
  {"label": "Checked Dec 16, 2026", "value": "FOMC Jan 26-27 (no February meeting); BLS: jobs Feb 5, CPI Feb 11, PPI Feb 12; BEA: PCE + GDP Jan 28 and Feb 25. FOMC minutes date is the usual three weeks after the decision, not yet posted."}]},
  open(sys.argv[1] + "/events.json", "w"))
print(len(rows))
