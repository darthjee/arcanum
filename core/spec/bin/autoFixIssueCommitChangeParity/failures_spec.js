import path from 'node:path';
import { ID, MODEL_EMAIL, MODEL_NAME, stageChange } from '../../support/factories/commitParitySetup.js';
import {
  itFailsOnMissingArgumentIdentically, itRefusesDetachedHeadIdentically
} from '../../support/sharedExamples/commitParitySharedExamples.js';
import { REPO_ROOT } from '../../support/utils/runCommand.js';

// Hard failure parity for the "auto-fix-issue-commit-change" migrated
// entrypoint — see `support/factories/commitParitySetup.js`.

const SHELL_SCRIPT = path.join(REPO_ROOT, 'auto-fix-issue', 'scripts', 'commit_change_shell.sh');
const COMMAND = 'auto-fix-issue-commit-change';
const TITLE = 'auto-fix-issue-commit-change parity (shell vs. native)';

const AGENT = 'backend';
const ARGS = ['fix', 'core', ID, 'fix the thing', AGENT, MODEL_NAME, MODEL_EMAIL];

itRefusesDetachedHeadIdentically({
  title: TITLE,
  shellScript: SHELL_SCRIPT,
  command: COMMAND,
  seed: stageChange,
  args: () => ARGS,
  indexName: 'the staged index'
});

itFailsOnMissingArgumentIdentically({
  title: TITLE,
  shellScript: SHELL_SCRIPT,
  command: COMMAND,
  args: [...ARGS.slice(0, -1), ''],
  tempPrefix: 'arcanum-core-afcc-parity-'
});
