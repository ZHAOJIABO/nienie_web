#!/usr/bin/env python3
"""Host-side online backup for the existing Aliyun nienie-web container."""
import datetime
import fcntl
import hashlib
import os
from pathlib import Path
import re
import stat
import subprocess
import tempfile

ROOT = Path('/opt/nienie-backups')
KEEP = 14
DOCKER = ['docker', 'exec', '-i', 'nienie-web', 'node', '/app/deploy/sqlite.mjs']
NAME = re.compile(r'nienie-\d{8}T\d{12}Z')


def checksum(path):
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def sync_dir(path):
    fd = os.open(str(path), os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def rotate(root, newest):
    # Only prune complete directories owned by this naming scheme. Never follow links.
    snapshots = []
    for folder in root.iterdir():
        if not NAME.fullmatch(folder.name) or folder.is_symlink() or not folder.is_dir():
            continue
        entries = list(folder.iterdir())
        if {p.name for p in entries} != {'app.db', 'SHA256SUMS'}:
            continue
        if all(stat.S_ISREG(p.lstat().st_mode) for p in entries):
            snapshots.append(folder)
    for folder in sorted(snapshots, reverse=True)[KEEP:]:
        if folder == newest:
            continue  # clock rolled back
        (folder / 'SHA256SUMS').unlink()
        (folder / 'app.db').unlink()
        folder.rmdir()


def run(root, docker):
    os.umask(0o077)
    root.mkdir(mode=0o700, exist_ok=True)
    meta = root.lstat()
    if not stat.S_ISDIR(meta.st_mode) or meta.st_uid != os.geteuid() or meta.st_mode & 0o077:
        raise RuntimeError('Backup directory must be a private directory owned by the caller (0700)')
    with (root / '.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        name = datetime.datetime.now(datetime.timezone.utc).strftime('nienie-%Y%m%dT%H%M%S%fZ')
        final = root / name
        with tempfile.TemporaryDirectory(prefix='.pending-', dir=str(root)) as temp:
            pending = Path(temp)
            db = pending / 'app.db'
            with db.open('xb') as out:
                subprocess.run(docker + ['backup'], stdin=subprocess.DEVNULL, stdout=out, check=True)
                out.flush()
                os.fsync(out.fileno())
            if not db.stat().st_size:
                raise RuntimeError('Empty SQLite snapshot')
            with db.open('rb') as stream:
                subprocess.run(docker + ['verify'], stdin=stream, check=True)
            with (pending / 'SHA256SUMS').open('x') as out:
                out.write(checksum(db) + '  app.db\n')
                out.flush()
                os.fsync(out.fileno())
            sync_dir(pending)
            pending.rename(final)
            sync_dir(root)
        print('Verified snapshot:', final, flush=True)
        rotate(root, final)
        sync_dir(root)
        return final


if __name__ == '__main__':
    if os.geteuid() != 0:
        raise SystemExit('Run on the host as root')
    run(ROOT, DOCKER)
