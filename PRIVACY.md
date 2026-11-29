# Git Worktree Audit Privacy Policy

This policy covers the Git Worktree Audit plugin for Claude Code.

## Data the plugin reads

When you run the audit, the skill uses local Git commands to inspect the repository open in your Claude Code session. It reads worktree paths, branch and commit identifiers, lock details, file names and change statuses, and commit counts relative to the base branch. Paths, names, and lock details may contain personal information. If you request size estimates, the skill also uses disk usage totals when the local `du` command is available.

## How the data is used and shared

The skill uses this information to show which worktrees need attention before cleanup. Claude Code processes the command output and displays the audit report in the active session. The plugin has no backend or telemetry and sends no audit data to the project maintainers or a separate service.

## Retention

The plugin does not write audit logs or keep a separate copy of the report. Command output and the report can appear in the Claude Code session transcript. Claude Code session storage and model processing follow your settings and your provider's data policies. See [Claude Code data usage](https://code.claude.com/docs/en/data-usage) for details.

## Contact

For privacy questions about the plugin, contact the maintainers through [GitHub Issues](https://github.com/Fogolan/Git-Worktree-Audit/issues).
