# Patches: the fork as a patch stack on main

## Why

The fork is carried as ~20 `nm/*` branches replayed in order by `restack.py`, with new work landing on `dev` and periodically sorted back into them. The branches already form one linear chain, so they aren't independent units: a conflict low in the stack flows up through everything above it. Each branch also carries its full commit history, so every restack rebases experiments and reverts that no longer matter, and when upstream moves a lot the old commits don't make sense on the new base anyway. What has to survive an upstream move is each feature's shape, not its commits.

So the features become a plain stack of patches (one commit per feature, occasionally a few) on top of the upstream base, and the evolution history lives on `main`, which is never rewritten.

## Shape

```
main (first-parent line = the timeline)

  ──C1──f1──f2──f3──C2────────────R3──f4──...
    │               │             │
    S1              S2            S3
  (stack on U)    (stack on U)  (stack on U')
```

- `S` is the patch stack: upstream base `U` plus the feature patches, nothing else.
- `f1`, `f2`, `f3` are ordinary work on `main`.
- `C2` and `R3` are merge commits with parents `(main, S)` and the tree of `S`, written with `git commit-tree <S>^{tree} -p main -p <S>`. `main` only ever fast-forwards.
- The second parent of the latest compaction or intake is the current stack, the starting point for the next one.

## Three operations

- **Feature work**: regular commits and PRs on `main`, as `dev` is used today. Experiments, fixes and reverts all stay in history.
- **Compaction**, periodically: fold the new commits on `main` into the stack (fixups into their feature's patch, or new patches at the right position), giving a new stack on the same `U`. Its tree must equal `main`'s, so `git diff C^1 C` is empty: a zero diff is what marks a merge as a compaction, and it guarantees compaction changed nothing. Patches below the first one touched keep their SHAs, since rebasing only rewrites from the first change up.
- **Intake** of a new upstream base: compact first, then replay the clean stack with `git rebase --onto U' U S`, and merge it in. `git diff R^1 R` shows exactly what the upstream move did to the fork, like an ordinary upstream merge would, and `git range-diff U..S U'..S'` shows how each patch changed on the new base.

## Conventions

- Each patch's subject starts with its feature prefix, e.g. `cues: ...`, which replaces the branch name as its identity. A feature with a few commits shares the prefix.
- Stack order matters and is the order of the commits; there is no separate list like `REPLAY`.
- For now, a feature's plan changes can live in that feature's patch, which keeps compaction simple. This may change, e.g. to a single plan patch that all plan changes get compacted into.
- `git log --first-parent main` reads as the narrative, and `git blame --first-parent` attributes lines to the original work commits, or to an intake merge for lines that changed in it.

## Migration (done 2026-12-29)

- Each `restack: merge nm/<x>` commit on the last restack's first-parent line already held the stack up to that branch, so `S1` was written with `git commit-tree` from those trees: no rebasing, and old merge resolutions carried over. Prefixes are the branch names.
- The later `dev` commits and the studio branch were folded in with a scripted `rebase -i`: fixups under their features, `fraction`, `remotion` and `studio` as new patches. Studio's engine changes went into `midi` and `linectrl-controls`, which now uses call sites directly instead of the `beginEvaluation`/`endEvaluation` it used to add.
- `claude`, `bank-fix` and `fraction` moved to the bottom. The result was merged into `main` (not `dev`) as the first compaction, `1aeddc997`.
- The `restack:` patch is left holding PLAN.md task lines once `restack.py` is gone; fold them into `claude:` or their features at the next compaction.

## Later

- [PATCHES.md](../PATCHES.md) describes the operations so compaction and intake can be done by hand with an agent; it may become a project skill later.
- A small script for the bookkeeping: write the merge, check the empty diff for compactions, show the range-diff for intakes. Not needed until doing this by hand gets tedious.
- Maybe stamp every patch with the compaction date by rewriting all of them each time. Not doing this for now: the feature prefix is enough identity, and leaving untouched patches alone is simpler.
