#!/usr/bin/env python3
"""Read private anonymous logs as root; publish only aggregates atomically."""
import datetime as dt
import grp
import importlib.util
import json
import os
from pathlib import Path
import signal
import tempfile

ROOT=Path("/var/lib/quiet-helper-analytics-cache")
TARGET=ROOT/"summary.json"
SOURCE=Path(__file__).with_name("analytics-report.py")
LOGS="/var/log/quiet-helper-counts"

def stamp():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")

def previous_github(target):
    try:
        if target.stat().st_size>128*1024:
            return None
        obj=json.loads(target.read_text(encoding="utf-8")).get("github")
        if isinstance(obj,dict) and isinstance(obj.get("installers"),list) and isinstance(obj.get("asOf"),str):
            return {**obj,"stale":True}
    except (OSError,ValueError,TypeError):
        pass
    return None

def refresh(report,target,now=stamp,today=dt.date.today,logs=LOGS):
    result={"site":None,"github":None}
    try:
        result["site"]={"asOf":now(),"data":report.counts(logs,30,today())}
    except (OSError,ValueError):
        pass
    try:
        rows=report.github_downloads()
        result["github"]={"asOf":now(),"installers":rows,"stale":False}
    except (OSError,ValueError,KeyError,RuntimeError,TimeoutError):
        result["github"]=previous_github(target)
    return result

def publish(target,data,gid):
    payload=(json.dumps(data,ensure_ascii=False,allow_nan=False)+"\n").encode()
    if len(payload)>128*1024:
        raise ValueError("Aggregate snapshot too large")
    fd,tmp=tempfile.mkstemp(prefix=".summary-",dir=target.parent)
    try:
        with os.fdopen(fd,"wb") as stream:
            os.fchmod(stream.fileno(),0o640)
            os.fchown(stream.fileno(),0,gid)
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(tmp,target)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)

def main():
    if os.geteuid()!=0 or ROOT.is_symlink() or not ROOT.is_dir():
        raise SystemExit("Expected root and dedicated analytics cache directory")
    spec=importlib.util.spec_from_file_location("analytics",SOURCE)
    report=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(report)
    # Bound total upstream work; preserve local result even on GitHub timeout.
    real_downloads=report.github_downloads
    def bounded():
        def timeout(*_):
            raise TimeoutError("GitHub report timed out")
        original=signal.signal(signal.SIGALRM,timeout)
        signal.alarm(12)
        try:
            return real_downloads()
        finally:
            signal.alarm(0)
            signal.signal(signal.SIGALRM,original)
    report.github_downloads=bounded
    publish(TARGET,refresh(report,TARGET),grp.getgrnam("qh-cloud-test").gr_gid)

if __name__=="__main__":
    main()
