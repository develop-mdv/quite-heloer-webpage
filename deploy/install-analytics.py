#!/usr/bin/env python3
"""Stage anonymous analytics on the existing Quiet Helper HTTPS server."""
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import tempfile

SOURCE = Path(__file__).resolve().parent
SITE = Path("/etc/nginx/sites-available/quiet-helper")
INCLUDE = "/etc/nginx/snippets/qh-analytics.conf"
# Quoted strings and comments are opaque; keep source offsets for surgical insertion.
TOKEN = re.compile(r'''#[^\n]*|"(?:(?:\\.)|[^"\\])*"|'(?:(?:\\.)|[^'\\])*'|[{};]|[^\s{};#]+''')

def insert_include(source):
    tokens = [(m.group(0), m.start(), m.end()) for m in TOKEN.finditer(source)
              if not m.group(0).startswith("#")]
    depth = 0
    candidate = None
    blocks = []
    words = []
    for token, start, end in tokens:
        if token == "{":
            if depth == 0:
                candidate = {"start": end, "directives": []} if words == ["server"] else None
            depth += 1
            words = []
        elif token == "}":
            depth -= 1
            if depth < 0:
                raise ValueError("Unbalanced Nginx braces")
            if depth == 0 and candidate:
                blocks.append(candidate)
                candidate = None
            words = []
        elif token == ";":
            if depth == 1 and candidate:
                candidate["directives"].append(words)
            words = []
        else:
            words.append(token)
    if depth or words:
        raise ValueError("Unbalanced Nginx syntax")
    matching = []
    include_count = 0
    for block in blocks:
        directives = block["directives"]
        include_count += sum(d == ["include", INCLUDE] for d in directives)
        if (["server_name", "quiet-helper.ru"] in directives
                and ["root", "/var/www/quiet-helper/current"] in directives
                and any(d[:1] == ["listen"] and d[1:2] in (["443"], ["[::]:443"], ["0.0.0.0:443"])
                        and "ssl" in d for d in directives)):
            matching.append(block)
    if len(matching) != 1:
        raise ValueError("Expected one exact quiet-helper.ru HTTPS server block; no change made. Use manual steps.")
    match = matching[0]
    already_present = ["include", INCLUDE] in match["directives"]
    # Refuse ambiguity, including nested or quoted copies.
    if len([t for t,_,_ in tokens if t.strip("'\"") == INCLUDE]) != int(already_present) or include_count != int(already_present):
        raise ValueError("Analytics include exists outside the expected block; no change made.")
    if already_present:
        return source
    pos = match["start"]
    return source[:pos] + "\n    include " + INCLUDE + ";" + source[pos:]

def run(*args):
    subprocess.run(args, check=True)

def atomic_write(path, data, mode, owner):
    fd, filename = tempfile.mkstemp(prefix=".qh-analytics-", dir=path.parent)
    try:
        with os.fdopen(fd,"wb") as stream:
            os.fchmod(stream.fileno(),mode)
            os.fchown(stream.fileno(),*owner)
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(filename,path)
    finally:
        if os.path.exists(filename):
            os.unlink(filename)

def main():
    if os.geteuid() != 0:
        raise SystemExit("Run: sudo python3 deploy/install-analytics.py")
    if SITE.is_symlink() or not SITE.is_file():
        raise SystemExit("Expected regular existing site config; use manual install.")
    saved = SITE.read_bytes()
    target = insert_include(saved.decode("utf-8")).encode("utf-8")
    info = SITE.stat()
    mode = stat.S_IMODE(info.st_mode)
    owner = (info.st_uid, info.st_gid)
    artifacts = [
        ("analytics.http.conf","/etc/nginx/conf.d/qh-analytics.conf",0o644),
        ("analytics.server.conf",INCLUDE,0o644),
        ("analytics.logrotate","/etc/logrotate.d/qh-analytics",0o644),
        ("analytics-report.py","/usr/local/bin/qh-analytics",0o755)]
    install = []
    for src,dst,permissions in artifacts:
        path = Path(dst)
        data = (SOURCE/src).read_bytes()
        if path.is_symlink() or (path.exists() and (not path.is_file() or path.read_bytes()!=data)):
            raise SystemExit("Refusing to overwrite customized file: "+dst)
        if not path.exists():
            install.append((path,data,permissions))
    run("nginx","-t")
    run("install","-d","-o","www-data","-g","adm","-m","0750","/var/log/quiet-helper-counts")
    created = []
    changed = False
    backup = None
    try:
        for path,data,permission in install:
            atomic_write(path,data,permission,(0,0))
            created.append(path)
        if target != saved:
            fd, backup = tempfile.mkstemp(prefix="quiet-helper-nginx-",suffix=".conf",dir="/var/backups")
            with os.fdopen(fd,"wb") as stream:
                stream.write(saved)
                stream.flush()
                os.fsync(stream.fileno())
            if SITE.read_bytes()!=saved:
                raise RuntimeError("Nginx site changed during staging; refusing replacement")
            atomic_write(SITE,target,mode,owner)
            changed = True
        run("nginx","-t")
        run("systemctl","reload","nginx")
    except Exception:
        if changed:
            atomic_write(SITE,saved,mode,owner)
        for path in created:
            path.unlink(missing_ok=True)
        run("nginx","-t")
        run("systemctl","reload","nginx")
        raise
    print("Analytics staged. No website collection enabled; verify endpoint and then set Actions variable.")
    if backup:
        print("Previous Nginx config saved:",backup)

if __name__ == "__main__":
    main()
