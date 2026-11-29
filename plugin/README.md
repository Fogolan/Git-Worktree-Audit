# Git Worktree Audit

Find leftover Git worktrees after parallel Claude Code sessions. One command lists the worktrees attached to your current repository and shows which ones contain local changes or commits outside your base branch. It also flags locks and missing checkouts, so you can decide which worktrees need a closer look.

## Use in Claude Code

Open a local Claude Code session in the Git repository you want to inspect and run `/git-worktree-audit:audit`. For estimated disk usage, run `/git-worktree-audit:audit --sizes`. The size option uses `du` when it is available.

For a local preview, start Claude Code in the repository to inspect and pass the path to this plugin folder:

```sh
claude --plugin-dir "/path/to/Git-Worktree-Audit/plugin"
```

## Example report

With `main` as the comparison base, an audit might show:

| Worktree | Branch | Changes | Ahead | Behind |
| --- | --- | --- | ---: | ---: |
| `.` | `main` | Clean | 0 | 0 |
| `../app-fix-login` | `fix/login` | 1 staged file, 1 untracked file | 0 | 0 |
| `../app-refactor` | `refactor/app` | Clean | 2 | 0 |

## Data and permissions

The skill asks Claude Code to run local Git commands under the current shell permissions. It uses Git's worktree list, local refs, status, and commit counts. The optional size check uses the local `du` command. The report appears in the current Claude Code session. The package contains a manifest, documentation, an icon, and the Markdown skill. It performs a read-only audit.

The report is a snapshot. A clean status does not establish that a worktree is inactive, and a commit ahead of the comparison base may already be present on another branch.

See the [Privacy Policy](https://github.com/Fogolan/Git-Worktree-Audit/blob/main/PRIVACY.md) for details about audit data and retention.

## License

MIT. See [LICENSE](LICENSE).
