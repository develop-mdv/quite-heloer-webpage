#!/usr/bin/env python3
"""Read only anonymous local event logs and public GitHub release counts."""
import argparse
import collections
import datetime as dt
import gzip
import json
from pathlib import Path
import re
import urllib.request

EVENT = re.compile(r"^(\d{4}-\d{2}-\d{2}) /__qh_metrics/(page|stable|beta)$")
INSTALLER = re.compile(r"^Quiet-Helper-Setup-.*-x64\.exe$", re.I)

def counts(directory, days, today):
    first = today - dt.timedelta(days=days-1)
    result = collections.Counter()
    by_day = collections.defaultdict(collections.Counter)
    files = sorted(Path(directory).glob("events.log*"))
    if not files:
        raise FileNotFoundError("No metrics log yet: " + str(directory))
    for file in files:
        if not file.is_file() or file.is_symlink():
            continue
        if file.name != "events.log" and not re.fullmatch(r"events\.log\.\d+(?:\.gz)?", file.name):
            continue
        opener = gzip.open if file.suffix == ".gz" else open
        with opener(file, "rt", encoding="utf-8", errors="replace") as stream:
            for line in stream:
                match = EVENT.fullmatch(line.strip())
                if not match:
                    continue
                try:
                    date = dt.date.fromisoformat(match[1])
                except ValueError:
                    continue
                if first <= date <= today:
                    result[match[2]] += 1
                    by_day[str(date)][match[2]] += 1
    return {"period": {"from": str(first), "through": str(today)},
            "events": {k:result[k] for k in ("page","stable","beta")},
            "byDay": {d: {k:c[k] for k in ("page","stable","beta")}
                      for d,c in sorted(by_day.items())}}

def github_downloads():
    rows = []
    for page in range(1, 21):
        req = urllib.request.Request(
            f"https://api.github.com/repos/develop-mdv/Quiet-Helper/releases?per_page=100&page={page}",
            headers={"Accept":"application/vnd.github+json","User-Agent":"quiet-helper-operator-report"})
        with urllib.request.urlopen(req, timeout=10) as response:
            releases = json.load(response)
        for release in releases:
            for a in release.get("assets", []):
                if INSTALLER.fullmatch(a.get("name","")):
                    rows.append({"tag":release["tag_name"],"asset":a["name"],
                                 "download_count":a["download_count"]})
        if len(releases) < 100:
            return rows
    raise RuntimeError("Too many releases; pagination incomplete")

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory",default="/var/log/quiet-helper-counts")
    parser.add_argument("--days",type=int,choices=range(1,31),default=30)
    parser.add_argument("--local-only",action="store_true")
    args = parser.parse_args()
    output = {"note":"Event requests are approximate; GitHub counts all asset downloads. Neither is unique visitors or installs."}
    try:
        output["site"] = counts(args.directory,args.days,dt.date.today())
    except (OSError,ValueError) as error:
        output["siteError"] = str(error)
    if not args.local_only:
        try:
            rows = github_downloads()
            output["github"] = {"installers":rows,"total":sum(r["download_count"] for r in rows)}
        except (OSError,ValueError,KeyError,RuntimeError) as error:
            output["githubError"] = str(error)
    print(json.dumps(output,indent=2,ensure_ascii=False))

if __name__ == "__main__":
    main()
