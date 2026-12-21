"""Where new source meshes live: outside git, in one folder beside the main checkout that every worktree shares.

  python tools/kit/sources.py          print the folder (and make it)

Meshy's models go to <sources>/kit-src/<place>/ (meshy.py does it for an out-dir under the repo's kit-src, whose
picture and ledger stay committed), fit.py writes to <sources>/kit-full/. No source model is in git: those committed before were taken out of the
history on 2026-12-21 and copied here. Models left in the repo's folders are gitignored, and lookups try the shared
folder first, then the repo.
`WIZARD_SOURCES` overrides the folder.
why: code/2026-12-16-source-meshes-outside-git, code/2026-12-21-source-meshes-out-of-history
"""
import functools, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
REPO_MESHY = os.path.join(ROOT, 'game', 'content', 'generated', 'meshy')


@functools.cache
def main_checkout():
    """The main checkout: the first entry of `git worktree list`, whichever worktree this runs from."""
    try:
        out = subprocess.run(['git', 'worktree', 'list', '--porcelain'], cwd=HERE, capture_output=True, text=True, check=True).stdout
    except (OSError, subprocess.CalledProcessError) as e:
        sys.exit(f'sources.py: git could not list the worktrees ({e}); set WIZARD_SOURCES')
    return os.path.normpath(out.split('\n', 1)[0][len('worktree '):])


def sources():
    if os.environ.get('WIZARD_SOURCES'): return os.environ['WIZARD_SOURCES']
    main = main_checkout()
    return os.path.join(os.path.dirname(main), os.path.basename(main) + '-sources', 'meshy')


def dirs(kind):
    """The folders holding `kind` ('kit-src' or 'kit-full'): the shared one first, then the repo's."""
    return [os.path.join(sources(), kind), os.path.join(REPO_MESHY, kind)]


def find(kind, rel):
    """The first existing <dir>/<rel> over dirs(kind), or None."""
    for d in dirs(kind):
        p = os.path.join(d, rel)
        if os.path.exists(p): return p
    return None


if __name__ == '__main__':
    s = sources()
    for k in ('kit-src', 'kit-full'): os.makedirs(os.path.join(s, k), exist_ok=True)
    print(s)
