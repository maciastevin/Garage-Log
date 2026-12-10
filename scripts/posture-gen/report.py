"""Summarise analyze.ts output: the app on MediaPipe's points against the same engine on the true points.

python3 report.py <batch>/an.json
"""
import collections, json, statistics as st, sys

rows = json.load(open(sys.argv[1]))
print(f"{len(rows)} pictures, person found in {sum(r['detected'] for r in rows)}")
err = collections.defaultdict(list)
for r in rows:
    if not r["app"]:
        continue
    for k, t in r["truth"].items():
        if k in r["app"]:
            err[(r["view"], k)].append((r["app"][k] - t, r["id"]))
print("\nview  measure             n   bias  meanAbs  maxAbs  worst")
for (v, k), e in sorted(err.items()):
    d = [x for x, _ in e]
    w = max(e, key=lambda q: abs(q[0]))
    print(f"{v:5} {k:18} {len(d):3} {st.mean(d):6.2f} {st.mean(abs(x) for x in d):7.2f} {abs(w[0]):7.2f}  {w[1]}")

# Grades: false alarms (true OK, app flags) and misses (true off, app OK).
R = {"ok": 0, "mild": 1, "notable": 2}
c = collections.Counter()
for r in rows:
    if not r["app"]:
        continue
    for k, ts in r["truthSev"].items():
        if k not in r["appSev"]:
            continue
        a, t = R[r["appSev"][k]], R[ts]
        c["graded"] += 1
        c["false notable" if t == 0 and a == 2 else "false mild" if t == 0 and a == 1 else "missed" if t > 0 and a == 0 else "caught" if t > 0 else "agree ok"] += 1
print("\ngrades:", dict(c))

found = [(r["appRoll"] - r["trueRoll"]) for r in rows if r["appRoll"] is not None]
print(f"\nphone roll found in {len(found)}/{len(rows)}" + (f"; error mean {st.mean(abs(x) for x in found):.2f}°, max {max(abs(x) for x in found):.2f}°" if found else ""))
ne = [r["neckErr"] for r in rows if r.get("neckErr")]
for k in ("tragusDx", "tragusDy", "c7Dx", "c7Dy"):
    if ne:
        d = [n[k] for n in ne]
        print(f"{k:9} bias {st.mean(d):6.1f}px  meanAbs {st.mean(abs(x) for x in d):5.1f}px")
