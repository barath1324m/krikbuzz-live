"""Convert the 2026 Cricsheet IPL download into Krikbuzz scorecards.
Download https://cricsheet.org/downloads/ipl_json.zip to target/ipl.zip first.
"""
import json, zipfile, uuid
from pathlib import Path

out = Path("public/ipl")
out.mkdir(exist_ok=True)
archive = zipfile.ZipFile("target/ipl.zip")
(out/"LICENSE.txt").write_bytes(b"\n".join(line.rstrip() for line in archive.read("LICENSE.txt").splitlines()).rstrip()+b"\n")
games = []


def overs(n):
    return f"{n//6}.{n%6}"


for filename in archive.namelist():
    if not filename.endswith(".json"):
        continue
    source = json.loads(archive.read(filename))
    info = source["info"]
    date = info["dates"][0]
    if not date.startswith("2026"):
        continue
    fixture = str(uuid.uuid5(uuid.NAMESPACE_URL, "https://cricsheet.org/ipl/"+filename))
    outcome = info["outcome"]
    status = outcome.get("result", "")
    if "winner" in outcome:
        status = outcome["winner"] + " won" + "".join(
            f" by {v} {k}" for k,v in outcome.get("by",{}).items())
    title = info["event"].get("stage") or "Match "+str(info["event"].get("match_number",""))
    game = dict(id=fixture,source="Cricsheet",date=date,title=title,
                series="IPL 2026 · Indian Premier League · "+title,format="T20",
                venue=info.get("venue",""),finished=True,status=status,teams=[])
    card = dict(source="Cricsheet",fixture=fixture,status=status,finished=True,
                toss=info["toss"]["winner"],player=info.get("player_of_match",[None])[0],
                innings=[],recent=[],squads=[dict(team=t,players=[[p,""] for p in ps])
                for t,ps in info["players"].items()])
    for num, inn in enumerate(source["innings"],1):
        team = inn["team"]
        target = inn.get("target",{})
        line = dict(team=team,number=num,perOver=6,limit=6*target.get("overs",info["overs"]),
                    target=target.get("runs"),oversLog=[],falls=[],partnerships=[])
        runs = balls = wkts = extras = 0
        bat, bowl = {}, {}
        stand = None
        def batter(name):
            return bat.setdefault(name,[name,0,0,0,0,0,"Not out"])
        for o in inn["overs"]:
            start, lost, before = runs, wkts, balls
            charged = 0
            for d in o["deliveries"]:
                x, r = d.get("extras",{}), d["runs"]
                a, b, p = d["batter"],d["non_striker"],d["bowler"]
                if not stand or set(stand[:2]) != {a,b}:
                    stand = [a,b,0,0]
                    line["partnerships"].append(stand)
                legal = int(not ("wides" in x or "noballs" in x))
                runs += r["total"]
                extras += r["extras"]
                balls += legal
                stand[2] += r["total"]
                stand[3] += legal
                row = batter(a)
                batter(b)
                row[1] += r["batter"]
                row[2] += int("wides" not in x)
                if not r.get("non_boundary") and r["batter"] in (4,6):
                    row[3 if r["batter"]==4 else 4] += 1
                bow = bowl.setdefault(p,[p,0,0,0,0,0])
                bow[1] += legal
                debit = r["batter"] + x.get("wides",0) + x.get("noballs",0)
                charged += debit
                bow[3] += debit
                for w in d.get("wickets",[]):
                    kind = w["kind"]
                    credit = kind not in ("run out","retired hurt","retired out","obstructing the field","timed out")
                    batter(w["player_out"])[6] = kind + (" b "+p if credit else "")
                    bow[4] += int(credit)
                    if kind != "retired hurt":
                        wkts += 1
                        line["falls"].append([w["player_out"],runs,wkts,overs(balls)])
                    stand = None
                card["recent"].append(dict(id=len(card["recent"])+1,innings=num,batter=a,bowler=p,
                    over=d.get("actual_delivery",overs(balls)),runs=r["total"],extra=next(iter(x),None),
                    wicket=any(w["kind"]!="retired hurt" for w in d.get("wickets",[])),
                    score=runs,wickets=wkts,legal=balls,
                    **({"boundary":r["batter"]} if r["batter"] in (4,6) and not r.get("non_boundary") else {}),
                    **({"milestone":row[1]//50*50} if row[1]//50>(row[1]-r["batter"])//50 else {})))
            if charged==0 and balls-before==6 and len({d["bowler"] for d in o["deliveries"]})==1:
                bow[2]+=1
            line["oversLog"].append([o["over"]+1,runs-start,wkts-lost,runs,wkts,balls-before==6])
        for v in bat.values():
            v[5]=round(100*v[1]/v[2],2) if v[2] else None
        for v in bowl.values():
            v[5]=round(6*v[3]/v[1],2) if v[1] else None
            v[1]=overs(v[1])
        for name in info["players"][team]:
            if name not in bat:
                bat[name]=[name,None,None,None,None,None,"DNB"]
        assert runs == sum(v[1] or 0 for v in bat.values())+extras
        line.update(bat=list(bat.values()),bowl=list(bowl.values()),runs=runs,wickets=wkts,
                    balls=balls,overs=overs(balls),extras=extras)
        card["innings"].append(line)
    card["recent"].reverse()
    for t in info["teams"]:
        score=" & ".join(f"{i['runs']}/{i['wickets']} ({i['overs']} ov)" for i in card["innings"] if i["team"]==t)
        game["teams"].append(dict(name=t,short="".join(s[0] for s in t.split()),score=score))
    (out/(fixture+".json")).write_text(json.dumps(card,separators=(",",":")))
    games.append(game)
(out/"index.json").write_text(json.dumps(sorted(games,key=lambda m:m["date"],reverse=True)))
print(len(games),"IPL matches")
