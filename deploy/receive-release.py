#!/usr/bin/python3
"""Receive a static site from the deployment-only SSH key; no sudo or DB access."""
import fcntl
import hashlib
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import signal
import subprocess
import sys
import tarfile
import tempfile

MAX_ARCHIVE = 32 * 1024**2
MAX_EXPANDED = 128 * 1024**2
ROOT = Path("/var/www/quiet-helper")
DOMAIN = "quiet-helper.ru"


def health(revision):
    def get(path):
        return subprocess.check_output(
            ["/usr/bin/curl", "-fsS", "--noproxy", "*", "--connect-timeout", "4",
             "--max-time", "8", "--resolve", f"{DOMAIN}:443:127.0.0.1",
             f"https://{DOMAIN}/{path}"], text=True
        )
    return get("qh-release.txt").strip() == revision and bool(get(""))


def receive(root, check_health, expected=None, source=None):
    if expected is None:
        expected = os.getenv("SSH_ORIGINAL_COMMAND", "")
    match = re.fullmatch(r"([a-f0-9]{40}) ([a-f0-9]{64})", expected)
    if not match:
        raise ValueError("Expected revision and SHA-256.")
    revision, digest = match.groups()
    releases = root / "releases"
    current = root / "current"
    with (root / ".deploy.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if os.path.lexists(current) and not current.is_symlink():
            raise ValueError("current must be a symlink, not an existing directory")
        previous = os.readlink(current) if current.is_symlink() else None
        with tempfile.TemporaryDirectory(prefix=".staging-", dir=releases) as work:
            work = Path(work)
            archive, site = work / "site.tar.gz", work / "site"
            site.mkdir(mode=0o755)
            sha = hashlib.sha256()
            count = 0
            source = sys.stdin.buffer if source is None else source
            with archive.open("wb") as target:
                while chunk := source.read(1024 * 1024):
                    count += len(chunk)
                    if count > MAX_ARCHIVE:
                        raise ValueError("Archive exceeds size limit")
                    sha.update(chunk)
                    target.write(chunk)
            if sha.hexdigest() != digest:
                raise ValueError("Archive checksum mismatch")
            expanded = 0
            with tarfile.open(archive, "r:gz") as tar:
                seen = set()
                for i, member in enumerate(tar):
                    rel = PurePosixPath(member.name)
                    if i >= 4000 or rel.is_absolute() or ".." in rel.parts or rel in seen:
                        raise ValueError("Invalid archive entry")
                    seen.add(rel)
                    dest = site.joinpath(*rel.parts)
                    if member.isdir():
                        dest.mkdir(parents=True, mode=0o755, exist_ok=True)
                    elif member.isfile():
                        expanded += member.size
                        if expanded > MAX_EXPANDED:
                            raise ValueError("Expanded site exceeds size limit")
                        dest.parent.mkdir(parents=True, mode=0o755, exist_ok=True)
                        with tar.extractfile(member) as src, dest.open("xb") as dst:
                            shutil.copyfileobj(src, dst)
                    else:
                        raise ValueError("Only ordinary files and directories are allowed")
            for name in ("index.html", "download/index.html", "native-demo/index.html", "sitemap.xml"):
                if not (site / name).is_file() or not (site / name).stat().st_size:
                    raise ValueError("Incomplete site export")
            if (site / "qh-release.txt").read_text().strip() != revision:
                raise ValueError("Release marker mismatch")
            release = releases / f"{revision}-{work.name.removeprefix('.staging-')}"
            site.rename(release)

            def switch(path):
                (work / "next").symlink_to(path)
                os.replace(work / "next", current)

            switch(release)
            try:
                if not check_health(revision):
                    raise RuntimeError("HTTPS verification failed")
            except BaseException:
                if previous is None:
                    current.unlink()
                else:
                    switch(previous)
                shutil.rmtree(release)
                raise
            # Keep five CI releases and never remove the previous target or manual releases.
            managed = [p for p in releases.iterdir()
                       if re.fullmatch(r"[a-f0-9]{40}-[a-z0-9_]{8}", p.name) and not p.is_symlink() and p.is_dir()]
            managed.sort(key=lambda p: p.stat().st_mtime_ns, reverse=True)
            protected = {release.resolve(), (current.parent / previous).resolve() if previous else None}
            for old in managed[5:]:
                if old.resolve() not in protected:
                    try:
                        shutil.rmtree(old)
                    except OSError as exc:
                        print(f"Retention cleanup warning: {exc}", file=sys.stderr)


if __name__ == "__main__":
    os.umask(0o022)
    def timeout(*_):
        raise TimeoutError("Deployment time limit reached")
    signal.signal(signal.SIGALRM, timeout)
    signal.alarm(120)
    receive(ROOT, health)
