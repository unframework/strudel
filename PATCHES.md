# Patches: working with the fork's patch stack

## Model

- **`main`**: the ordinary work trunk, with commits and PR merges, never rebased or rewritten.
- **Stack `S`**: upstream base `U` plus one commit per feature (occasionally a few), each subject starting with the feature prefix, e.g. `cues: ...`. The patches are coarse squashed commits, optimized for clean rebasing onto a newer upstream.
- **Stack update merge**: parents `(main, S)` with the tree of `S`, so `git diff M^1 M` is empty. It just pins the latest stack into `main`'s history.
- **Intake merge**: the same shape, with `S` replayed onto a new upstream base.

Finding things, with the `upstream` remote set to `https://codeberg.org/uzu/strudel.git`:

```bash
M=$(git log --first-parent --merges -1 --format=%H --grep='^\(Patch stack update\|Compact\|Intake\)' main)  # latest stack merge
S=$M^2                                       # current stack
U=$(git merge-base $S upstream/main)          # its upstream base
git log --reverse --format='%h %s' $U..$S     # the patches, bottom first
```

## Feature work

Commit on `main` as on any other project. Experiments, fixes and reverts all stay in history; a new feature gets its prefix when it becomes a patch.

## Compaction

Absorb newer work from `main` into an updated stack that arrives at the same result, but with coarse rebase-friendly squashed commits. Build it as `stack-wip` from `S` plus `main`'s commits since `M`, in a scratch worktree:

1. Fix up existing stack patches with the new work where possible. Make new patch commits for genuinely new features, or where hoisting a fixup would introduce non-trivial conflicts later in the stack.
2. Keep the `claude:` patch first in the stack. Keep isolated standalone bugfixes to upstream code right after it, or as early as possible.
3. Ensure `git diff stack-wip main` is empty.

Then create a merge commit on `main` that links the updated stack into the trunk history, with message "Patch stack update". Its diff against the previous `main` commit must be empty too. Push it to origin `main`:

```bash
M=$(git commit-tree stack-wip^{tree} -p main -p stack-wip -m "Patch stack update")
git diff --quiet $M^1 $M && git merge --ff-only $M && git push origin main
```

## Intake of a new upstream base

1. Compact first, so the stack holds everything on `main`.
2. Replay onto the new base: `git rebase --onto $U2 $U stack-wip` with `U2` the chosen `upstream/main` commit.
3. Check lockfiles: `pnpm install --lockfile-only --fix-lockfile` should leave a clean diff. `--frozen-lockfile` misses importer blocks copied over with old resolved versions.
4. Run `pnpm i`, `pnpm test`, `pnpm lint` and `pnpm build` on the new stack, and review `git range-diff $U..$S $U2..stack-wip` for how each patch changed.
5. Merge into `main` the same way, with message "Intake upstream <short U2>". Here the merge's diff is non-empty and shows exactly what the upstream move did to the fork.
