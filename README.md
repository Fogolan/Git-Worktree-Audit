# Git Worktree Audit

Find leftover Git worktrees after parallel Claude Code sessions. One command lists the worktrees attached to your current repository and shows which ones contain local changes or commits outside your base branch. It also flags locks and missing checkouts. Use the report to decide which worktrees need a closer look.

## Use in Claude Code

Install Git Worktree Audit from the Claude Directory when its listing is available. Open a local Claude Code session in the Git repository you want to inspect and run `/git-worktree-audit:audit`. Git and Node.js must be available on PATH.

To load a local copy before release, start Claude Code from the target repository with:

```sh
claude --plugin-dir "/path/to/git-worktree-audit"
```

Then run `/git-worktree-audit:audit`. To include disk usage, run `/git-worktree-audit:audit --sizes`.

## Example

This example shows a clean main checkout and a linked checkout that still contains local work.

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

## Run without Claude Code

Run the bundled script with Node.js from a checkout or bare repository.

```sh
node "/path/to/git-worktree-audit/skills/audit/scripts/audit.mjs"
node "/path/to/git-worktree-audit/skills/audit/scripts/audit.mjs" --base main --sizes --json
```

- `--base` accepts an existing local ref or commit. The default is the branch corresponding to `origin/HEAD` (local first), then local `main`, `master`, or `trunk`, then the branch of the main checkout. Commit counts use the Git history available on disk.
- `--sizes` measures the logical byte size of regular files. It includes ignored files such as dependency folders and excludes Git metadata. It skips symbolic links, junctions, and paths on other devices. Logical bytes can differ from the disk space a deletion would recover.
- `--json` returns the report as JSON. The report distinguishes an unavailable check from a clean checkout.

## Data and permissions

The skill runs a bundled JavaScript file with Node.js. It uses local Git commands to inspect worktree registrations, refs, commit counts, and Git status. The optional size check lists directory entries and reads file metadata. Git uses the checkout's configuration with optional locks, filesystem monitoring, and lazy fetching disabled. The plugin has no service endpoints, package installation, or telemetry. When invoked as a Claude Code skill, the report is available in that Claude Code conversation.

The report is a snapshot. A clean status does not establish that a worktree is inactive, and a commit ahead of the base may already be present on another branch. The plugin does not remove worktrees or change Git settings.

## License

MIT. See [LICENSE](LICENSE).
