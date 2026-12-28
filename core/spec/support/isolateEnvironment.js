// Jasmine helper, loaded before every spec file: isolates the test run
// from the developer's global arcanum and git config, so the suite
// gives the same result on every machine. `HOME` and
// `CLAUDE_CONFIG_DIR` point at empty directories of a per-run temp
// dir (removed on exit), and the system/global git config is turned
// off. It runs synchronously at module load because some spec modules
// copy `process.env` at import time. Child processes spawned by
// bin/parity specs inherit it through `process.env`; specs that need a
// particular config keep setting their own. Without that config git
// has no credential helper or URL rewrite, so its terminal prompt is
// turned off too: a git command that wrongly reaches a remote fails
// instead of blocking on a username prompt.
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = mkdtempSync(join(tmpdir(), 'arcanum-core-env-'));
const home = join(root, 'home');

mkdirSync(home);

process.on('exit', () => rmSync(root, { recursive: true, force: true }));

process.env.HOME = home;
process.env.CLAUDE_CONFIG_DIR = join(root, 'claude');
process.env.GIT_CONFIG_NOSYSTEM = '1';
process.env.GIT_TERMINAL_PROMPT = '0';

// Unset rather than pointed at /dev/null, which would override the
// `.gitconfig` of specs that set their own `HOME`.
delete process.env.GIT_CONFIG_GLOBAL;
delete process.env.XDG_CONFIG_HOME;
