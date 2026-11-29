# Git Worktree Audit

Find leftover Git worktrees after parallel Claude Code sessions. The audit shows which checkouts have local changes, locks, or commits outside your base branch.

## Use in Claude Code

The [Claude Directory bundle](plugin/) contains the Git Worktree Audit skill. Open a local Claude Code session in the Git repository you want to inspect and run `/git-worktree-audit:audit`. The skill uses Git to build the report.

To try the bundle from a local copy, start Claude Code from the target repository with:

```sh
claude --plugin-dir "/path/to/Git-Worktree-Audit/plugin"
```

Then run `/git-worktree-audit:audit`. The optional `--sizes` argument uses `du` to estimate disk usage when it is available.

For Claude Directory submission, set **Plugin path** to `plugin`.

## Standalone script

Run the standalone tool with Node.js from a checkout or bare repository. It produces a fixed report format and supports JSON output:

```sh
node "/path/to/Git-Worktree-Audit/standalone/audit.mjs"
node "/path/to/Git-Worktree-Audit/standalone/audit.mjs" --base main --sizes --json
```

- `--base` accepts an existing local ref or commit. The default is the branch corresponding to `origin/HEAD` (local first), then local `main`, `master`, or `trunk`, then the branch of the main checkout. Commit counts use the Git history available on disk.
- `--sizes` measures the logical byte size of regular files. It includes ignored files such as dependency folders and excludes Git metadata. It skips symbolic links, junctions, and paths on other devices.
- `--json` returns the report as JSON. The report distinguishes an unavailable check from a clean checkout.

This example shows the standalone tool's text output for a clean main checkout and a linked checkout that still contains local work.

```text
Git Worktree Audit
Base: "refs/heads/main" (2653d86b19d4)
Worktrees: 2

"/projects/sample" [main worktree]
  Ref: "main" (2653d86b19d4)
  Local changes: clean
  Commits vs base: 0 ahead, 0 behind

"/projects/sample/.claude/worktrees/feature"
  Ref: "worktree-feature" (c8169c264c37)
  Locked: "review in progress"
  Local changes: 0 staged, 1 unstaged, 1 untracked entries, 0 conflicts
     M "src/report.js"
    ?? "notes.md"
  Commits vs base: 1 ahead, 0 behind
```

## Data and permissions

Both editions use local Git commands with optional locks, filesystem monitoring, and lazy fetching disabled. The skill report appears in the current Claude Code session. The standalone tool writes its report to the terminal.

The report is a snapshot. A clean status does not establish that a worktree is inactive, and a commit ahead of the base may already be present on another branch. The plugin does not remove worktrees or change Git settings.

## License

MIT. See [LICENSE](LICENSE).
