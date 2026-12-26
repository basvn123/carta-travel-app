#!/usr/bin/env python3
"""Bring the box's clone to the newest main, and keep the wire files the box made (D7, I5).

weekly.sh calls this under the run lock, before every run. Until 2026-12-26 it
did `git reset --hard`, which also put every wire file in git back. A file that
only a monthly task writes then lasted until the next weekly start: on
2026-12-25 the box held 3,867 place pages of its own, and the next run would
have published git's older ones.

  outside WIRE   git's version, always: code is never edited on the box
  inside WIRE    a tracked file the box changed or deleted stays as the box has
                 it, unless main changed that same file since the box's last
                 commit; then main's version wins and the log names it
  untracked      stays, unless main now has a file of that name

HEAD moves last. An update that was killed halfway is finished by the next one,
without network if need be: HEAD still names the old commit, and TRYING the
commit it was on its way to.

Exit codes:
  0  updated, or nothing new
  1  not updated and no file touched (no network, or the two commits cannot be
     compared): the run goes on with the code as it is
  3  stopped halfway: the code is part old, part new, so nothing may run on it

Usage: python3 update_code.py --repo ~/carta [--branch main]
Standard library only: it runs on the system Python, before the venv exists.
"""
import argparse
import os
import subprocess
import sys
import time
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

try:
    import fcntl
except ImportError:             # Windows, where only the tests run
    fcntl = None

WIRE = "continent-app/public"
TRYING = "refs/carta/updating"
FETCH_SECONDS = 1800
STALE_LOCK_SECONDS = 3600


class GitError(Exception):
    pass


def say(text):
    """One line for the log. A log on a full disk must not change how the update ends."""
    try:
        print(f"{datetime.now().astimezone().isoformat(timespec='seconds')} {text}", flush=True)
    except OSError:
        sys.stdout = open(os.devnull, "w", encoding="utf-8")   # else Python fails on it again as it exits


def git(repo, *args, stdin=None, timeout=None):
    try:
        p = subprocess.run(["git", "-C", str(repo), *args], input=stdin, capture_output=True, timeout=timeout)
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise GitError(f"git {args[0]}: {type(exc).__name__}") from exc
    if p.returncode != 0:
        why = p.stderr.decode("utf-8", "replace").strip().splitlines()
        raise GitError(f"git {args[0]} ended as {p.returncode}: {why[-1] if why else 'no message'}")
    return p.stdout


def commit(repo, name):
    return git(repo, "rev-parse", "--verify", "--quiet", f"{name}^{{commit}}").decode().strip()


def changed(repo, *between):
    """{path: status letter} inside WIRE; a rename counts as a delete and an add."""
    out = git(repo, "diff", "--name-status", "--no-renames", "-z", *between, "--", WIRE).split(b"\0")
    return {out[i + 1]: out[i].decode() for i in range(0, len(out) - 1, 2)}


def cut_off(repo):
    """The commit an earlier update was on its way to when it stopped, or None."""
    try:
        return commit(repo, TRYING)
    except GitError:
        return None


def fetch(repo, branch):
    git(repo, "fetch", "-q", "--depth", "1", "origin", branch, timeout=FETCH_SECONDS)
    new = commit(repo, "FETCH_HEAD")
    try:
        git(repo, "config", "filter.lfs.process")
    except GitError:
        return new              # no LFS here
    # The LFS files too, now: one that cannot be had would stop the checkout halfway.
    git(repo, "lfs", "fetch", "origin", new, timeout=FETCH_SECONDS)
    return new


@contextmanager
def one_at_a_time(repo):
    """Wait until no other update works on this clone. A lock on its git folder; it goes with the process."""
    if not fcntl:
        yield
        return
    home = os.open(Path(repo, git(repo, "rev-parse", "--git-dir").decode().strip()), os.O_RDONLY)
    try:
        fcntl.flock(home, fcntl.LOCK_EX)
        yield
    finally:
        os.close(home)


def check_locks(repo):
    """A git that was killed leaves its lock, and every later update would fail on it."""
    home = Path(repo, git(repo, "rev-parse", "--git-dir").decode().strip())
    for lock in [*home.glob("*.lock"), *(home / "refs").rglob("*.lock")]:
        if time.time() - lock.stat().st_mtime <= STALE_LOCK_SECONDS:
            raise GitError(f"{lock.name} is there: another git is at work")
        lock.unlink()
        say(f"code update: removed {lock.name}, left by a git that was stopped over an hour ago")


def on_disk(repo, path):
    return Path(repo, os.fsdecode(path))


def in_the_way(repo, path):
    """What the box has where main adds a file: that file, the files in a folder of that name, or a file
    where the new file's own folder must come."""
    here = on_disk(repo, path)
    if here.is_dir() and not here.is_symlink():
        found = [p for p in here.rglob("*") if p.is_symlink() or not p.is_dir()]
    else:
        found = [p for p in (here, *here.parents) if p.is_relative_to(Path(repo, WIRE)) and (p.is_symlink() or p.is_file())]
    return {os.fsencode(p.relative_to(repo).as_posix()) for p in found}


def plan(repo, old, new, tried=None):
    """(what main changed, what the box changed, the paths both did) inside WIRE."""
    main = changed(repo, old, new)
    if tried:                   # it may have written files of that commit already
        for path in changed(repo, old, tried):
            main.setdefault(path, "M")
    box = changed(repo, old)
    both = {p for p in main if p in box}
    for path in (p for p in main if main[p] == "A"):
        both |= {p for p in in_the_way(repo, path) if p in box or main.get(p) in (None, "A")}
    return main, box, both


def apply(repo, new, main):
    in_new = set(git(repo, "ls-tree", "-r", "-z", "--name-only", new, "--", WIRE).split(b"\0"))
    git(repo, "update-ref", TRYING, new)
    git(repo, "restore", f"--source={new}", "--staged", "--worktree", "--", ".", f":(exclude){WIRE}")
    take = sorted(p for p in main if p in in_new)
    if take:
        git(repo, "--literal-pathspecs", "restore", f"--source={new}", "--worktree",
            "--pathspec-from-file=-", "--pathspec-file-nul", stdin=b"\0".join(take))
    for path in main:
        here = on_disk(repo, path)
        if path not in in_new and (here.is_symlink() or here.is_file()):   # it may be a folder in main now
            here.unlink()
    git(repo, "read-tree", "--reset", new)      # the index only: what the box made stays on disk
    git(repo, "update-ref", "-m", "update_code.py", "HEAD", new)
    git(repo, "update-ref", "-d", TRYING)


def names(paths):
    first = ", ".join(sorted(p.decode("utf-8", "replace").removeprefix(WIRE + "/") for p in paths)[:10])
    return first + (f" and {len(paths) - 10} more" if len(paths) > 10 else "")


def update(repo, branch):
    old, tried = "?", None
    try:
        old = commit(repo, "HEAD")
        tried = cut_off(repo)
        check_locks(repo)
        try:
            new = fetch(repo, branch)
        except GitError as exc:
            if not tried:
                raise
            new = tried
            say(f"code update: no newer main ({exc}); finishing the update that was stopped halfway")
        theirs, ours, both = plan(repo, old, new, tried)
    except Exception as exc:
        if tried:
            say(f"code update FAILED ({exc}), and an earlier one stopped halfway from {old[:9]} to {tried[:9]}")
            return 3
        say(f"code update FAILED ({exc}); no file touched, running {old[:9]} as it is")
        return 1
    try:
        apply(repo, new, theirs)
    except Exception as exc:
        say(f"code update STOPPED HALFWAY from {old[:9]} to {new[:9]} ({exc}): the code is part old, part new")
        return 3
    say(f"code update: {old[:9]} -> {new[:9]} (origin/{branch})")
    kept = [p for p in ours if p not in both]
    if kept:
        say(f"wire: kept {len(kept)} file(s) this box made or removed since: {names(kept)}")
    if both:
        say(f"wire: took main's version of {len(both)} file(s) the box had changed too: {names(both)}")
    return 0


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--repo", required=True)
    ap.add_argument("--branch", default="main")
    args = ap.parse_args()
    try:
        with one_at_a_time(args.repo):
            return update(args.repo, args.branch)
    except (GitError, OSError) as exc:
        say(f"code update FAILED ({exc}); no file touched, running the code as it is")
        return 1


if __name__ == "__main__":
    sys.exit(main())
