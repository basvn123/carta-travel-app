"""The box's code update (D7, I5): code goes to git's version, a wire file the box
made stays unless main changed it too, and an update cut halfway is finished or
stops the run. Everything runs on throwaway repos."""
from __future__ import annotations

import importlib.util
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
CAX11 = ROOT / "infra" / "hetzner" / "cax11"
SCRIPT = CAX11 / "update_code.py"
W = "continent-app/public/"

spec = importlib.util.spec_from_file_location("update_code", SCRIPT)
uc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(uc)


@pytest.fixture(autouse=True)
def plain_git(tmp_path, monkeypatch):
    """No settings of this machine: no autocrlf, no LFS, no hooks."""
    empty = tmp_path / "gitconfig"
    empty.write_text("[user]\n\tname = t\n\temail = t@example.invalid\n[init]\n\tdefaultBranch = main\n"
                     "[gc]\n\tauto = 0\n", encoding="utf-8")
    monkeypatch.setenv("GIT_CONFIG_GLOBAL", str(empty))
    monkeypatch.setenv("GIT_CONFIG_NOSYSTEM", "1")
    for name in [n for n in os.environ if n in ("GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE")]:
        monkeypatch.delenv(name)


def git(repo, *args):
    return subprocess.run(["git", "-C", str(repo), *args], check=True, capture_output=True, text=True).stdout.strip()


def write(repo, files):
    """{path: text}; None deletes the file."""
    for name, text in files.items():
        p = Path(repo, name)
        if text is None:
            p.unlink()
        else:
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(text, encoding="utf-8", newline="\n")


def read(repo, name):
    p = Path(repo, name)
    return p.read_text(encoding="utf-8") if p.exists() else None


START = {
    "run_pipeline.py": "code 1\n", "pipeline/a.py": "a 1\n", "pipeline/gone.py": "x\n", "infra/i.sh": "i 1\n",
    "scripts/guard.py": "g 1\n", "cache/c.json": "c 1\n", ".gitignore": "logs/\n",
    W + "sw.js": "sw 1\n", W + "_headers": "h 1\n", W + "icons/a.svg": "svg 1\n",
    W + "data/app_data.json": "app 1\n", W + "data/dossier/x.json": "x 1\n", W + "data/dossier/y.json": "y 1\n",
    W + "data/dossier/z.json": "z 1\n", W + "data/dossier/café [1].json": "odd 1\n",
}


class World:
    def __init__(self, tmp, *clone_args):
        self.main, self.box = tmp / "main", tmp / "box"
        self.main.mkdir()
        git(self.main, "init", "-q")
        self.push(START)
        subprocess.run(["git", "clone", "-q", *clone_args, self.main.as_uri(), str(self.box)], check=True,
                       capture_output=True)
        self.old = git(self.box, "rev-parse", "HEAD")

    def push(self, files):
        write(self.main, files)
        git(self.main, "add", "-A")
        git(self.main, "commit", "-q", "--allow-empty", "-m", "c")
        return git(self.main, "rev-parse", "HEAD")

    def update(self, *args):
        p = subprocess.run([sys.executable, str(SCRIPT), "--repo", str(self.box), *args], capture_output=True,
                           text=True, encoding="utf-8", env={**os.environ, "PYTHONIOENCODING": "utf-8"})
        self.out = p.stdout + p.stderr
        return p.returncode

    def head(self):
        return git(self.box, "rev-parse", "HEAD")

    def changes(self):
        out = subprocess.run(["git", "-C", str(self.box), "-c", "core.quotepath=off", "status", "--porcelain"],
                             check=True, capture_output=True, encoding="utf-8").stdout
        return sorted(line.strip('"') for line in out.splitlines())


@pytest.fixture(params=["whole", "shallow"])
def world(tmp_path, request):
    return World(tmp_path, *(["--depth", "1"] if request.param == "shallow" else []))


def test_a_wire_file_the_box_changed_stays(world):
    write(world.box, {W + "data/dossier/x.json": "x box\n"})
    new = world.push({"pipeline/a.py": "a 2\n"})
    assert world.update() == 0, world.out
    assert world.head() == new
    assert read(world.box, W + "data/dossier/x.json") == "x box\n"
    assert read(world.box, "pipeline/a.py") == "a 2\n"
    assert world.changes() == [f" M {W}data/dossier/x.json"]
    assert "wire: kept 1 file(s)" in world.out and "data/dossier/x.json" in world.out


def test_a_wire_file_main_changed_comes_in(world):
    new = world.push({W + "data/dossier/x.json": "x 2\n", W + "data/new/n.json": "n\n"})
    assert world.update() == 0, world.out
    assert world.head() == new and world.changes() == []
    assert read(world.box, W + "data/dossier/x.json") == "x 2\n"
    assert read(world.box, W + "data/new/n.json") == "n\n"
    assert "wire:" not in world.out


def test_main_wins_where_both_changed_and_the_log_names_it(world):
    write(world.box, {W + "data/dossier/x.json": "x box\n", W + "data/dossier/y.json": "y box\n"})
    world.push({W + "data/dossier/x.json": "x 2\n"})
    assert world.update() == 0, world.out
    assert read(world.box, W + "data/dossier/x.json") == "x 2\n"
    assert read(world.box, W + "data/dossier/y.json") == "y box\n"
    assert "took main's version of 1 file(s) the box had changed too: data/dossier/x.json" in world.out
    assert "wire: kept 1 file(s) this box made or removed since: data/dossier/y.json" in world.out


def test_deleted_files(world):
    write(world.box, {W + "data/dossier/x.json": None, W + "data/dossier/y.json": None, W + "data/dossier/z.json": "z box\n"})
    world.push({W + "data/dossier/y.json": "y 2\n", W + "data/dossier/z.json": None, W + "icons/a.svg": None})
    assert world.update() == 0, world.out
    assert read(world.box, W + "data/dossier/x.json") is None      # the box deleted it, main did not touch it
    assert read(world.box, W + "data/dossier/y.json") == "y 2\n"   # main changed it: main wins
    assert read(world.box, W + "data/dossier/z.json") is None      # main deleted it, the box had changed it
    assert read(world.box, W + "icons/a.svg") is None
    assert world.changes() == [f" D {W}data/dossier/x.json"]


def test_both_deleted_the_same_file(world):
    write(world.box, {W + "data/dossier/x.json": None})
    world.push({W + "data/dossier/x.json": None})
    assert world.update() == 0, world.out
    assert world.changes() == []


def test_names_with_odd_letters(world):
    odd = W + "data/dossier/café [1].json"
    world.push({odd: "odd 2\n", W + "data/dossier/café 1.json": "new\n"})
    assert world.update() == 0, world.out
    assert read(world.box, odd) == "odd 2\n" and world.changes() == []


def test_untracked_files_stay_unless_main_adds_that_name(world):
    write(world.box, {W + "data/u.json": "u box\n", W + "data/n.json": "n box\n", "cache/raw.txt": "raw\n",
                      "logs/run.log": "log\n"})
    world.push({W + "data/n.json": "n main\n"})
    assert world.update() == 0, world.out
    assert read(world.box, W + "data/u.json") == "u box\n" and read(world.box, "cache/raw.txt") == "raw\n"
    assert read(world.box, "logs/run.log") == "log\n"
    assert read(world.box, W + "data/n.json") == "n main\n" and "took main's version of 1" in world.out


def test_everything_outside_the_wire_is_gits(world):
    write(world.box, {"pipeline/a.py": "edited here\n", "scripts/guard.py": None, "cache/c.json": "c box\n",
                      "infra/i.sh": "staged\n", "pipeline/left.py": "staged new\n"})
    git(world.box, "add", "infra/i.sh", "pipeline/left.py")
    world.push({"pipeline/b.py": "b\n", "pipeline/gone.py": None})
    assert world.update() == 0, world.out
    assert read(world.box, "pipeline/a.py") == "a 1\n" and read(world.box, "scripts/guard.py") == "g 1\n"
    assert read(world.box, "cache/c.json") == "c 1\n" and read(world.box, "infra/i.sh") == "i 1\n"
    assert read(world.box, "pipeline/b.py") == "b\n" and read(world.box, "pipeline/gone.py") is None
    assert read(world.box, "pipeline/left.py") is None      # as reset --hard does with a staged file
    assert world.changes() == []


def test_files_in_public_that_are_not_wire_follow_main(world):
    write(world.box, {W + "data/app_data.json": "app box\n"})
    world.push({W + "sw.js": "sw 2\n", W + "_headers": "h 2\n", W + "icons/a.svg": "svg 2\n"})
    assert world.update() == 0, world.out
    assert [read(world.box, W + n) for n in ("sw.js", "_headers", "icons/a.svg")] == ["sw 2\n", "h 2\n", "svg 2\n"]
    assert world.changes() == [f" M {W}data/app_data.json"]


def test_a_contract_change_brings_mains_wire(world):
    """A new schema comes with new wire files in one commit; the box's old ones give way and are named."""
    write(world.box, {W + "data/app_data.json": "app box\n", W + "data/dossier/x.json": "x box\n"})
    world.push({"pipeline/a.py": "schema 21\n", W + "data/app_data.json": "app 21\n", W + "data/dossier/x.json": "x 21\n",
                W + "data/dossier/y.json": "y 21\n", W + "data/dossier/z.json": "z 21\n"})
    assert world.update() == 0, world.out
    assert world.changes() == [] and "took main's version of 2 file(s)" in world.out


def test_the_start_state_of_the_first_monday(world):
    """HEAD still old, code of a fetched commit checked out by path and staged, wire files of the box."""
    write(world.box, {W + "data/dossier/x.json": "x box\n", W + "data/dossier/y.json": None})
    world.push({"pipeline/a.py": "a 2\n", "pipeline/new.py": "new\n", "scripts/guard.py": "g 2\n", "pipeline/gone.py": None})
    git(world.box, "fetch", "-q", "--depth", "1", "origin", "main")
    git(world.box, "checkout", "FETCH_HEAD", "--", "pipeline", "run_pipeline.py", "infra")
    assert world.head() == world.old and read(world.box, "scripts/guard.py") == "g 1\n"
    assert "M  pipeline/a.py" in world.changes() and "A  pipeline/new.py" in world.changes()
    new = world.push({"infra/i.sh": "i 3\n", W + "sw.js": "sw 3\n"})
    assert world.update() == 0, world.out
    assert world.head() == new
    assert world.changes() == [f" D {W}data/dossier/y.json", f" M {W}data/dossier/x.json"]
    assert read(world.box, "scripts/guard.py") == "g 2\n" and read(world.box, "pipeline/gone.py") is None
    assert read(world.box, "infra/i.sh") == "i 3\n" and read(world.box, W + "sw.js") == "sw 3\n"


def test_the_next_update_keeps_them_again_and_nothing_new_changes_nothing(world):
    write(world.box, {W + "data/dossier/x.json": "x box\n"})
    world.push({"pipeline/a.py": "a 2\n"})
    assert world.update() == 0 and world.update() == 0, world.out
    new = world.push({"pipeline/a.py": "a 3\n", W + "data/dossier/y.json": "y 3\n"})
    assert world.update() == 0, world.out
    assert world.head() == new and world.changes() == [f" M {W}data/dossier/x.json"]
    world.push({W + "data/dossier/x.json": "x 4\n"})
    assert world.update() == 0 and world.changes() == [], world.out


def everything(repo):
    return {str(p.relative_to(repo)): p.read_bytes() for p in Path(repo).rglob("*")
            if p.is_file() and ".git" not in p.relative_to(repo).parts}


def test_a_failed_fetch_touches_nothing(world):
    write(world.box, {W + "data/dossier/x.json": "x box\n", "pipeline/a.py": "edited\n"})
    world.push({"pipeline/a.py": "a 2\n"})
    before = everything(world.box)
    git(world.box, "remote", "set-url", "origin", (world.main.parent / "nowhere").as_uri())
    assert world.update() == 1
    assert "code update FAILED" in world.out and f"running {world.old[:9]} as it is" in world.out
    assert everything(world.box) == before and world.head() == world.old


def test_a_branch_main_does_not_have(world):
    assert world.update("--branch", "nope") == 1 and world.head() == world.old


def test_an_old_commit_that_cannot_be_read_stops_the_update(world):
    write(world.box, {W + "data/dossier/x.json": "x box\n"})
    world.push({"pipeline/a.py": "a 2\n"})
    before = everything(world.box)
    git(world.box, "update-ref", "refs/heads/empty", git(world.box, "rev-parse", "HEAD"))
    (world.box / ".git" / "HEAD").write_text("ref: refs/heads/none\n", encoding="utf-8")
    assert world.update() == 1 and "FAILED" in world.out
    assert everything(world.box) == before


def test_a_diff_that_cannot_be_read_stops_the_update(world, monkeypatch, capsys):
    write(world.box, {W + "data/dossier/x.json": "x box\n"})
    world.push({"pipeline/a.py": "a 2\n"})
    before = everything(world.box)
    real = uc.git

    def no_diff(repo, *args, **kw):
        if args[0] == "diff":
            raise uc.GitError("git diff ended as 128: bad object")
        return real(repo, *args, **kw)
    monkeypatch.setattr(uc, "git", no_diff)
    monkeypatch.setattr(sys, "argv", ["update_code.py", "--repo", str(world.box)])
    assert uc.main() == 1 and "no file touched" in capsys.readouterr().out
    assert everything(world.box) == before and world.head() == world.old


STEPS = ["restore code", "restore wire", "read-tree", "update-ref HEAD", "update-ref -d"]


def die_at(monkeypatch, box, step):
    """Run the update in this process and end it right before that git step, as a kill would."""
    real, seen = uc.git, []

    def killed(repo, *args, **kw):
        kind = None
        if "restore" in args:
            kind = "restore wire" if args[0] == "--literal-pathspecs" else "restore code"
        elif args[0] == "read-tree":
            kind = "read-tree"
        elif args[0] == "update-ref" and "HEAD" in args:
            kind = "update-ref HEAD"
        elif args[:2] == ("update-ref", "-d"):
            kind = "update-ref -d"
        if kind == step:
            seen.append(kind)
            raise KeyboardInterrupt
        return real(repo, *args, **kw)
    with monkeypatch.context() as m:
        m.setattr(uc, "git", killed)
        m.setattr(sys, "argv", ["update_code.py", "--repo", str(box)])
        with pytest.raises(KeyboardInterrupt):
            uc.main()
    assert seen == [step]


@pytest.mark.parametrize("then", ["same main", "main moved on", "no network"])
@pytest.mark.parametrize("step", STEPS)
def test_an_update_killed_halfway_is_finished_by_the_next(tmp_path, monkeypatch, step, then):
    world = World(tmp_path, "--depth", "1")
    write(world.box, {W + "data/dossier/x.json": "x box\n", W + "data/dossier/y.json": "y box\n"})
    new = world.push({"pipeline/a.py": "a 2\n", "pipeline/gone.py": None, "pipeline/new.py": "n\n",
                      W + "data/dossier/y.json": "y 2\n", W + "data/dossier/z.json": None, W + "data/n.json": "n 2\n"})
    die_at(monkeypatch, world.box, step)
    if then == "main moved on":         # and takes back a part of the commit in between
        new = world.push({"pipeline/a.py": "a 3\n", W + "data/dossier/y.json": "y 1\n", W + "data/n.json": None})
    if then == "no network":
        git(world.box, "remote", "set-url", "origin", (world.main.parent / "nowhere").as_uri())
    assert world.update() == 0, world.out
    assert world.head() == new
    assert world.changes() == [f" M {W}data/dossier/x.json"]
    assert read(world.box, W + "data/dossier/x.json") == "x box\n"
    assert not git(world.box, "for-each-ref", "refs/carta")


def test_a_step_that_fails_halfway_says_that_nothing_may_run(world, monkeypatch, capsys):
    world.push({"pipeline/a.py": "a 2\n"})
    real = uc.git

    def full_disk(repo, *args, **kw):
        if args[0] == "read-tree":
            raise uc.GitError("git read-tree ended as 128: No space left on device")
        return real(repo, *args, **kw)
    monkeypatch.setattr(uc, "git", full_disk)
    monkeypatch.setattr(sys, "argv", ["update_code.py", "--repo", str(world.box)])
    assert uc.main() == 3 and "STOPPED HALFWAY" in capsys.readouterr().out
    monkeypatch.setattr(uc, "git", real)
    assert world.update() == 0 and world.changes() == [], world.out


def test_a_full_disk_that_holds_the_log_too(world):
    """The log line fails as well: the update still says 3, and an update that did its work still says 0."""
    if not os.path.exists("/dev/full"):
        pytest.skip("needs /dev/full")
    world.push({"pipeline/a.py": "a 2\n"})
    stop = ("import importlib.util, sys\n"
            f"s = importlib.util.spec_from_file_location('uc', {str(SCRIPT)!r})\n"
            "uc = importlib.util.module_from_spec(s); s.loader.exec_module(uc)\n"
            "real = uc.git\n"
            "def full(repo, *a, **k):\n"
            "    if a[0] == 'read-tree': raise uc.GitError('No space left on device')\n"
            "    return real(repo, *a, **k)\n"
            "uc.git = full\nsys.exit(uc.main())\n")
    with open("/dev/full", "w") as full:
        assert subprocess.run([sys.executable, "-c", stop, "--repo", str(world.box)], stdout=full).returncode == 3
        assert git(world.box, "for-each-ref", "refs/carta")
        assert subprocess.run([sys.executable, str(SCRIPT), "--repo", str(world.box)], stdout=full).returncode == 0
    assert world.changes() == []


def test_a_log_that_cannot_be_written_changes_nothing(world, monkeypatch):
    class Full:
        def write(self, _):
            raise OSError(28, "No space left on device")

        def flush(self):
            raise OSError(28, "No space left on device")
    new = world.push({"pipeline/a.py": "a 2\n"})
    monkeypatch.setattr(sys, "stdout", Full())
    monkeypatch.setattr(sys, "argv", ["update_code.py", "--repo", str(world.box)])
    assert uc.main() == 0
    assert world.head() == new and world.changes() == []


@pytest.mark.parametrize("trouble", ["the plan fails", "another git at work"])
def test_an_earlier_half_update_that_cannot_be_finished_still_stops_the_run(tmp_path, monkeypatch, capsys, trouble):
    world = World(tmp_path)
    world.push({"pipeline/a.py": "a 2\n"})
    die_at(monkeypatch, world.box, "read-tree")
    real = uc.git

    def no_diff(repo, *args, **kw):
        if args[0] == "diff":
            raise uc.GitError("git diff ended as 128: bad object")
        return real(repo, *args, **kw)
    if trouble == "the plan fails":
        monkeypatch.setattr(uc, "git", no_diff)
    else:
        (world.box / ".git" / "index.lock").write_text("", encoding="utf-8")
    monkeypatch.setattr(sys, "argv", ["update_code.py", "--repo", str(world.box)])
    assert uc.main() == 3 and "an earlier one stopped halfway" in capsys.readouterr().out
    assert git(world.box, "for-each-ref", "refs/carta")


@pytest.mark.parametrize("server", ["gives them", "refuses"])
def test_the_lfs_files_come_before_anything_is_touched(world, monkeypatch, capsys, server):
    git(world.box, "config", "filter.lfs.process", "none")
    write(world.box, {W + "data/dossier/x.json": "x box\n"})
    new = world.push({"pipeline/a.py": "a 2\n"})
    before, real, asked = everything(world.box), uc.git, []

    def no_lfs_here(repo, *args, **kw):
        if args[0] == "lfs":
            asked.append(args)
            assert everything(world.box) == before
            if server == "refuses":
                raise uc.GitError("git lfs ended as 2: batch response")
            return b""
        return real(repo, *args, **kw)
    monkeypatch.setattr(uc, "git", no_lfs_here)
    monkeypatch.setattr(sys, "argv", ["update_code.py", "--repo", str(world.box)])
    assert uc.main() == (1 if server == "refuses" else 0)
    assert asked == [("lfs", "fetch", "origin", new)]
    if server == "refuses":
        assert "no file touched" in capsys.readouterr().out
        assert everything(world.box) == before and not git(world.box, "for-each-ref", "refs/carta")


def test_a_wire_file_that_becomes_a_folder(world):
    write(world.box, {W + "data/dossier/y.json": "y box\n", W + "data/loose": "loose box\n"})
    world.push({W + "data/dossier/x.json": None, W + "data/dossier/y.json": None})
    new = world.push({W + "data/dossier/x.json/a.json": "a\n", W + "data/dossier/y.json/a.json": "a\n",
                      W + "data/loose/a.json": "a\n"})
    assert world.update() == 0, world.out
    assert world.head() == new and world.changes() == []
    assert read(world.box, W + "data/dossier/x.json/a.json") == "a\n"
    assert "took main's version of 2 file(s) the box had changed too: data/dossier/y.json, data/loose" in world.out


def test_a_wire_folder_that_becomes_a_file(world):
    write(world.box, {W + "data/dossier/own.json": "own\n", W + "data/dossier/x.json": "x box\n"})
    names = [n for n in START if n.startswith(W + "data/dossier/")]
    world.push(dict.fromkeys(names))
    shutil.rmtree(world.main / W / "data/dossier", ignore_errors=True)
    new = world.push({W + "data/dossier": "one file\n"})
    assert world.update() == 0, world.out
    assert world.head() == new and world.changes() == [] and read(world.box, W + "data/dossier") == "one file\n"
    assert "took main's version of 2 file(s) the box had changed too: data/dossier/own.json, data/dossier/x.json" in world.out


def test_a_full_disk_while_files_are_written(world, monkeypatch, capsys):
    """git itself fails after it wrote a part of the files; the next update ends it and loses nothing."""
    write(world.box, {W + "data/dossier/x.json": "x box\n", W + "data/dossier/y.json": "y box\n"})
    world.push({"pipeline/a.py": "a 2\n", "infra/i.sh": "i 2\n", W + "data/dossier/y.json": "y 2\n", W + "data/n.json": "n\n"})
    real = uc.git

    def full_disk(repo, *args, **kw):
        if "restore" in args and args[0] != "--literal-pathspecs":
            write(world.box, {"infra/i.sh": "i 2\n", "pipeline/a.py": ""})
            raise uc.GitError("git restore ended as 128: No space left on device")
        return real(repo, *args, **kw)
    monkeypatch.setattr(uc, "git", full_disk)
    monkeypatch.setattr(sys, "argv", ["update_code.py", "--repo", str(world.box)])
    assert uc.main() == 3 and "No space left" in capsys.readouterr().out
    assert world.head() == world.old and read(world.box, W + "data/dossier/x.json") == "x box\n"
    monkeypatch.setattr(uc, "git", real)
    assert world.update() == 0, world.out
    assert read(world.box, "pipeline/a.py") == "a 2\n" and world.changes() == [f" M {W}data/dossier/x.json"]


def test_a_second_update_waits_for_the_first(world):
    fcntl = pytest.importorskip("fcntl")
    new = world.push({"pipeline/a.py": "a 2\n"})
    first = os.open(world.box / ".git", os.O_RDONLY)
    fcntl.flock(first, fcntl.LOCK_EX)
    second = subprocess.Popen([sys.executable, str(SCRIPT), "--repo", str(world.box)], stdout=subprocess.DEVNULL)
    time.sleep(2)
    assert second.poll() is None and world.head() == world.old and read(world.box, "pipeline/a.py") == "a 1\n"
    os.close(first)
    assert second.wait(60) == 0 and world.head() == new


def test_only_a_lock_that_is_old_is_removed(world):
    locks = [world.box / ".git" / n for n in ("index.lock", "HEAD.lock", "refs/heads/main.lock")]
    for lock in locks:
        lock.write_text("", encoding="utf-8")
    world.push({"pipeline/a.py": "a 2\n"})
    assert world.update() == 1 and "another git is at work" in world.out
    assert all(lock.exists() for lock in locks) and read(world.box, "pipeline/a.py") == "a 1\n"
    old = time.time() - uc.STALE_LOCK_SECONDS - 60
    for lock in locks:
        os.utime(lock, (old, old))
    assert world.update() == 0 and "removed index.lock" in world.out, world.out
    assert world.changes() == [] and not any(lock.exists() for lock in locks)


STUB = """#!/usr/bin/env bash
echo "ran $(cat "$(dirname "$0")/../../../pipeline/a.py")" >> "$CARTA_LOG_DIR/ran.txt"
exit 0
"""


@pytest.fixture
def weekly(tmp_path):
    """The real weekly.sh in the box's clone, with a stub for the pipeline behind it."""
    bash = shutil.which("bash")
    if os.name == "nt" or not bash or not shutil.which("flock"):
        pytest.skip("needs bash and flock (the box and CI are Linux)")
    world = World(tmp_path)
    world.push({"infra/hetzner/cax11/" + n: (CAX11 / n).read_text(encoding="utf-8")
                for n in ("weekly.sh", "load-env.sh", "update_code.py")} | {"infra/hetzner/cax11/run_pipeline.sh": STUB})
    assert world.update() == 0, world.out
    logs = tmp_path / "logs"
    env = {"PATH": os.environ["PATH"], "HOME": str(tmp_path), "CARTA_LOG_DIR": str(logs), "CARTA_PIPELINE_ENABLED": "1",
           "CARTA_ENV_FILE": str(tmp_path / "none"), "GIT_CONFIG_GLOBAL": os.environ["GIT_CONFIG_GLOBAL"],
           "GIT_CONFIG_NOSYSTEM": "1"}

    def start(**extra):
        p = subprocess.run([bash, str(world.box / "infra/hetzner/cax11/weekly.sh")], env={**env, **extra},
                           capture_output=True, text=True, timeout=120)
        return p.returncode, (logs / "weekly.log").read_text(encoding="utf-8") + p.stdout + p.stderr
    world.start, world.ran = start, lambda: read(logs, "ran.txt")
    return world


def test_weekly_runs_the_new_code_on_the_boxs_wire(weekly):
    write(weekly.box, {W + "data/dossier/x.json": "x box\n"})
    weekly.push({"pipeline/a.py": "a 2\n"})
    rc, log = weekly.start()
    assert rc == 0 and weekly.ran() == "ran a 2\n", log
    assert "code update:" in log and "wire: kept 1 file(s)" in log
    assert read(weekly.box, W + "data/dossier/x.json") == "x box\n"


def test_weekly_runs_the_old_code_after_a_failed_fetch(weekly):
    weekly.push({"pipeline/a.py": "a 2\n"})
    git(weekly.box, "remote", "set-url", "origin", (weekly.main.parent / "nowhere").as_uri())
    rc, log = weekly.start()
    assert rc == 0 and weekly.ran() == "ran a 1\n" and "code update FAILED" in log, log


@pytest.mark.parametrize("ending", ["sys.exit(3)", "os.kill(os.getpid(), 9)"])
def test_weekly_starts_nothing_on_half_an_update(weekly, ending):
    write(weekly.box, {"infra/hetzner/cax11/update_code.py": f"import os, sys\n{ending}\n"})
    rc, log = weekly.start(CARTA_HEARTBEAT_URL="http://127.0.0.1:9/none")
    assert rc == 2 and weekly.ran() is None and "run NOT started: the code update stopped halfway" in log, log
    assert "heartbeat /fail" in log


@pytest.mark.parametrize("ending", ["sys.exit(0)", "sys.exit(1)", "sys.exit(2)", "", "not python", "switched off"])
def test_weekly_reads_the_mark_of_a_half_update_whatever_the_updater_says(weekly, ending):
    git(weekly.box, "update-ref", "refs/carta/updating", "HEAD")
    if ending != "switched off":
        write(weekly.box, {"infra/hetzner/cax11/update_code.py": f"import sys\n{ending}\n"})
    rc, log = weekly.start(CARTA_AUTO_UPDATE="0" if ending == "switched off" else "1")
    assert rc == 2 and weekly.ran() is None and "run NOT started" in log, log
    write(weekly.box, {"infra/hetzner/cax11/update_code.py": SCRIPT.read_text(encoding="utf-8")})
    rc, log = weekly.start()
    assert rc == 0 and weekly.ran() == "ran a 1\n", log


def test_weekly_leaves_a_checkout_alone_when_told(weekly):
    weekly.push({"pipeline/a.py": "a 2\n"})
    rc, log = weekly.start(CARTA_AUTO_UPDATE="0")
    assert rc == 0 and weekly.ran() == "ran a 1\n" and "code update" not in log, log
