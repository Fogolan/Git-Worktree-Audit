import { spawnSync } from 'node:child_process';
import { lstatSync, readdirSync, realpathSync } from 'node:fs';
import { join, relative } from 'node:path';

const HELP = [
  'Git Worktree Audit',
  '',
  'Run from a Git repository:',
  '  node audit.mjs [--base <git-ref>] [--sizes] [--json]',
  '',
  '--base <git-ref>  Compare against this local ref or commit.',
  '--sizes          Count logical file bytes under each checkout.',
  '--json           Return a machine-readable report.',
  '--help           Show this help.',
].join('\n');

const gitEnv = {
  ...process.env,
  GIT_OPTIONAL_LOCKS: '0',
  GIT_NO_LAZY_FETCH: '1',
  GIT_TERMINAL_PROMPT: '0',
};

// Each process must discover the repository and index for its own checkout.
for (const name of [
  'GIT_DIR', 'GIT_WORK_TREE', 'GIT_COMMON_DIR', 'GIT_INDEX_FILE', 'GIT_PREFIX',
  'GIT_NAMESPACE', 'GIT_IMPLICIT_WORK_TREE', 'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_QUARANTINE_PATH',
]) {
  delete gitEnv[name];
}

function git(cwd, ...args) {
  const result = spawnSync('git', [
    '--no-pager', '-c', 'core.fsmonitor=false', '-C', cwd, ...args,
  ], {
    env: gitEnv,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    timeout: 15_000,
    windowsHide: true,
  });

  return {
    ok: result.status === 0 && !result.error,
    output: result.stdout ?? '',
    error: result.error?.code === 'ENOENT'
      ? 'Git was not found on PATH.'
      : result.error?.message ?? result.stderr?.trim() ?? 'Git did not return an error message.',
  };
}

function gitLine(cwd, ...args) {
  const result = git(cwd, ...args);
  if (!result.ok) throw new Error(result.error || 'Git exited without an error message.');
  return result.output.replace(/\n$/, '');
}

function optionsFrom(args) {
  const options = { base: null, sizes: false, json: false, help: false };
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    switch (argument) {
      case '--base':
        options.base = args[++index];
        if (!options.base || options.base.startsWith('-')) {
          throw new Error('--base requires a Git ref or commit.');
        }
        break;
      case '--sizes':
        options.sizes = true;
        break;
      case '--json':
        options.json = true;
        break;
      case '--help':
        options.help = true;
        break;
      default:
        throw new Error('Unknown argument ' + JSON.stringify(argument) + '. See --help.');
    }
  }
  return options;
}

function parseWorktrees(output) {
  return output.split('\0\0').filter(Boolean).map((record, index) => {
    const worktree = {
      main: index === 0,
      path: '',
      head: null,
      branch: null,
      bare: false,
      detached: false,
      locked: null,
      prunable: null,
    };

    for (const field of record.split('\0')) {
      const space = field.indexOf(' ');
      const key = space === -1 ? field : field.slice(0, space);
      const value = space === -1 ? '' : field.slice(space + 1);
      switch (key) {
        case 'worktree':
          worktree.path = value;
          break;
        case 'HEAD':
          if (/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(value) && !/^0+$/.test(value)) {
            worktree.head = value;
          }
          break;
        case 'branch':
          worktree.branch = value.replace(/^refs\/heads\//, '');
          break;
        case 'bare':
        case 'detached':
          worktree[key] = true;
          break;
        case 'locked':
        case 'prunable':
          worktree[key] = value;
          break;
      }
    }
    if (!worktree.path) throw new Error('Git returned a worktree without a path.');
    return worktree;
  });
}

function comparisonBase(cwd, explicitRef, main) {
  const resolve = (ref) => {
    const result = git(cwd, 'rev-parse', '--verify', '--end-of-options', ref + '^{commit}');
    return result.ok ? { ref, oid: result.output.trim() } : null;
  };

  if (explicitRef) {
    const base = resolve(explicitRef);
    if (!base) throw new Error('Cannot resolve base ' + JSON.stringify(explicitRef) + ' to a commit.');
    return base;
  }

  const originHead = git(cwd, 'symbolic-ref', '--quiet', 'refs/remotes/origin/HEAD');
  const target = originHead.output.trim();
  const originPrefix = 'refs/remotes/origin/';
  const candidates = originHead.ok && target.startsWith(originPrefix)
    ? ['refs/heads/' + target.slice(originPrefix.length), target]
    : [];
  candidates.push('refs/heads/main', 'refs/heads/master', 'refs/heads/trunk');
  if (main?.branch) candidates.push('refs/heads/' + main.branch);

  for (const ref of new Set(candidates)) {
    const base = resolve(ref);
    if (base) return base;
  }
  return null;
}

function localChanges(cwd) {
  const output = gitLine(cwd, 'status', '--porcelain=v1', '-z',
    '--untracked-files=normal', '--ignore-submodules=none');
  const entries = output.split('\0');
  const status = { total: 0, staged: 0, unstaged: 0, untracked: 0, conflicts: 0, sample: [] };

  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    if (!entry) continue;
    const code = entry.slice(0, 2);
    status.total += 1;
    if (status.sample.length < 8) status.sample.push({ code, path: entry.slice(3) });

    if (code === '??') {
      status.untracked += 1;
    } else if (/^(DD|AU|UD|UA|DU|AA|UU)$/.test(code)) {
      status.conflicts += 1;
    } else {
      if (code[0] !== ' ') status.staged += 1;
      if (code[1] !== ' ') status.unstaged += 1;
      if (/[RC]/.test(code)) index += 1; // -z puts a rename's old path in the next field.
    }
  }
  return status;
}

function checkoutBytes(root) {
  const device = lstatSync(root).dev;
  const pending = [root];
  let bytes = 0;
  let skipped = 0;

  while (pending.length) {
    const path = pending.pop();
    try {
      const info = lstatSync(path);
      if (info.isSymbolicLink() || info.dev !== device) {
        skipped += 1;
      } else if (info.isDirectory()) {
        for (const name of readdirSync(path)) {
          if (name.toLowerCase() !== '.git') pending.push(join(path, name));
        }
      } else if (info.isFile()) {
        bytes += info.size;
      }
    } catch {
      skipped += 1;
    }
  }
  return { bytes, skipped };
}

function inspectCheckout(tree, commonDir, sizes) {
  const checkout = { state: 'unavailable', status: null, size: null, error: null, sizeError: null };
  if (tree.bare) return { ...checkout, state: 'bare' };

  let root;
  try {
    root = realpathSync.native(tree.path);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') checkout.state = 'missing';
    else checkout.error = error.message;
    return checkout;
  }

  try {
    const repoRoot = realpathSync.native(gitLine(root, 'rev-parse', '--show-toplevel'));
    const repoCommonDir = realpathSync.native(gitLine(root, 'rev-parse',
      '--path-format=absolute', '--git-common-dir'));
    if (relative(root, repoRoot) || relative(commonDir, repoCommonDir)) {
      throw new Error('The path is not a checkout of this repository.');
    }
    checkout.status = localChanges(root);
    checkout.state = 'available';
  } catch (error) {
    checkout.error = error.message;
    return checkout;
  }

  if (sizes) {
    try {
      checkout.size = checkoutBytes(root);
    } catch (error) {
      checkout.sizeError = error.message;
    }
  }
  return checkout;
}

function audit(cwd, options) {
  const listing = parseWorktrees(gitLine(cwd, 'worktree', 'list', '--porcelain', '-z'));
  const commonDir = realpathSync.native(gitLine(cwd, 'rev-parse',
    '--path-format=absolute', '--git-common-dir'));
  const base = comparisonBase(cwd, options.base, listing[0]);
  const shallow = gitLine(cwd, 'rev-parse', '--is-shallow-repository') === 'true';

  const worktrees = listing.map((tree) => {
    let commits = null;
    let commitError = null;
    if (!tree.bare && base && tree.head) {
      try {
        const counts = gitLine(cwd, 'rev-list', '--left-right', '--count',
          base.oid + '...' + tree.head, '--');
        const match = /^(\d+)\s+(\d+)$/.exec(counts.trim());
        if (!match) throw new Error('Git returned invalid commit counts.');
        commits = { ahead: Number(match[2]), behind: Number(match[1]) };
      } catch (error) {
        commitError = error.message;
      }
    }
    return { ...tree, ...inspectCheckout(tree, commonDir, options.sizes), commits, commitError };
  });

  return { base, shallow, worktrees };
}

function render(report) {
  const lines = [
    'Git Worktree Audit',
    'Base: ' + (report.base
      ? JSON.stringify(report.base.ref) + ' (' + report.base.oid.slice(0, 12) + ')'
      : 'unavailable. Use --base with an existing ref to compare commits.'),
    'Worktrees: ' + report.worktrees.length,
  ];
  if (report.shallow) lines.push('Shallow repository: commit counts use locally available history.');

  for (const tree of report.worktrees) {
    const branch = tree.branch ?? (tree.detached ? 'detached HEAD' : 'no branch');
    lines.push('', JSON.stringify(tree.path) + (tree.main ? ' [main worktree]' : ''),
      '  Ref: ' + JSON.stringify(branch) + ' (' + (tree.head?.slice(0, 12) ?? 'no commit') + ')');
    if (tree.locked !== null) lines.push('  Locked' + (tree.locked ? ': ' + JSON.stringify(tree.locked) : ''));
    if (tree.prunable !== null) lines.push('  Git marks this registration prunable.');

    if (tree.status) {
      const { staged, unstaged, untracked, conflicts, sample, total } = tree.status;
      lines.push(total === 0 ? '  Local changes: clean'
        : '  Local changes: ' + staged + ' staged, ' + unstaged + ' unstaged, '
          + untracked + ' untracked entries, ' + conflicts + ' conflicts');
      for (const entry of sample) lines.push('    ' + entry.code + ' ' + JSON.stringify(entry.path));
      if (total > sample.length) lines.push('    +' + (total - sample.length) + ' more entries');
    } else {
      lines.push('  Checkout: ' + tree.state
        + (tree.error ? ' (' + JSON.stringify(tree.error) + ')' : ''));
    }

    if (tree.commits) {
      lines.push('  Commits vs base: ' + tree.commits.ahead + ' ahead, ' + tree.commits.behind + ' behind');
    } else if (!tree.bare) {
      lines.push('  Commits vs base: unavailable'
        + (tree.commitError ? ' (' + JSON.stringify(tree.commitError) + ')' : ''));
    }
    if (tree.size) {
      const sizeMiB = (tree.size.bytes / (1024 * 1024)).toFixed(2);
      lines.push('  Logical size: ' + sizeMiB + ' MiB (' + tree.size.bytes + ' bytes)'
        + (tree.size.skipped ? ', ' + tree.size.skipped + ' entries skipped' : ''));
    } else if (tree.sizeError) {
      lines.push('  Logical size: unavailable (' + JSON.stringify(tree.sizeError) + ')');
    }
  }
  return lines.join('\n');
}

try {
  const options = optionsFrom(process.argv.slice(2));
  if (options.help) {
    console.log(HELP);
  } else {
    const report = audit(process.cwd(), options);
    console.log(options.json ? JSON.stringify(report, null, 2) : render(report));
  }
} catch (error) {
  console.error('Git Worktree Audit: ' + JSON.stringify(error.message));
  process.exitCode = 1;
}
