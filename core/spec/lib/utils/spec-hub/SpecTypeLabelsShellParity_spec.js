import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { DEFAULT_LABEL_PAIRS } from '../../../../lib/services/LabelConfig.js';
import SpecTypeLabels from '../../../../lib/utils/spec-hub/SpecTypeLabels.js';
import { REPO_ROOT } from '../../../support/utils/runCommand.js';

// Parity between the Node registry (SpecTypeLabels.js) and its bash twin
// (arcanum/_lib/spec_type_labels.sh), plus the init-claude default lists
// that seed the same five labels (issue #965).

const execFileAsync = promisify(execFile);

const SPEC_TYPE_LABELS_SH = path.join(REPO_ROOT, 'arcanum', '_lib', 'spec_type_labels.sh');
const LABEL_CONFIG_SH = path.join(REPO_ROOT, 'init-claude', 'scripts', 'lib', 'label_config.sh');

const EXPECTED_PAIRS = SpecTypeLabels.TYPES.map(({ name, color }) => `${name}:${color}`);

/**
 * Run a bash snippet that has sourced `spec_type_labels.sh`.
 * @param {string} snippet - the bash code to run after sourcing.
 * @returns {Promise<{stdout: string, code: number}>} the result.
 */
async function runBash(snippet) {
  try {
    const { stdout } = await execFileAsync('bash', ['-c', `source "${SPEC_TYPE_LABELS_SH}"; ${snippet}`]);

    return { stdout, code: 0 };
  } catch (error) {
    return { stdout: error.stdout || '', code: error.code ?? 1 };
  }
}

/**
 * Run `_is_spec_type_label <name>` in bash.
 * @param {string} name - the label name to test.
 * @returns {Promise<{stdout: string, code: number}>} the result.
 */
function isTypeLabelInBash(name) {
  return execFileAsync('bash', ['-c', `source "${SPEC_TYPE_LABELS_SH}"; _is_spec_type_label "$1"`, 'bash', name])
    .then(({ stdout }) => ({ stdout, code: 0 }))
    .catch((error) => ({ stdout: error.stdout || '', code: error.code ?? 1 }));
}

describe('SpecTypeLabels bash parity', () => {
  it('SPEC_TYPE_LABEL_PAIRS equals the Node table, in order', async () => {
    const { stdout, code } = await runBash('printf "%s\\n" "${SPEC_TYPE_LABEL_PAIRS[@]}"');

    expect(code).toEqual(0);
    expect(stdout.split('\n').filter(Boolean)).toEqual(EXPECTED_PAIRS);
  });

  describe('_is_spec_type_label', () => {
    SpecTypeLabels.TYPES.forEach(({ name }) => {
      it(`exits 0 for "${name}" and its upper-cased form, printing nothing`, async () => {
        const exact = await isTypeLabelInBash(name);
        const upper = await isTypeLabelInBash(name.toUpperCase());

        expect(exact).toEqual({ stdout: '', code: 0 });
        expect(upper).toEqual({ stdout: '', code: 0 });
      });
    });

    ['Split', 'enhancement', 'Epic'].forEach((name) => {
      it(`exits 1 for "${name}"`, async () => {
        expect(await isTypeLabelInBash(name)).toEqual({ stdout: '', code: 1 });
      });
    });

    it('agrees with SpecTypeLabels.isTypeLabel on mixed names', async () => {
      const names = ['Spec Fold', 'spec split', 'Split', 'Epic', 'SPEC GENERATION', 'Spec'];

      for (const name of names) {
        const { code } = await isTypeLabelInBash(name);

        expect(code === 0).toEqual(SpecTypeLabels.isTypeLabel(name));
      }
    });
  });

  describe('init-claude default label lists', () => {
    it('label_config.sh DEFAULT_LABEL_PAIRS holds every pair', async () => {
      const script = `source "${LABEL_CONFIG_SH}"; printf "%s\\n" "\${DEFAULT_LABEL_PAIRS[@]}"`;
      const { stdout } = await execFileAsync('bash', ['-c', script]);
      const pairs = stdout.split('\n').filter(Boolean);

      EXPECTED_PAIRS.forEach((pair) => expect(pairs).toContain(pair));
    });

    it('the native DEFAULT_LABEL_PAIRS holds every pair and matches the shell list', async () => {
      const script = `source "${LABEL_CONFIG_SH}"; printf "%s\\n" "\${DEFAULT_LABEL_PAIRS[@]}"`;
      const { stdout } = await execFileAsync('bash', ['-c', script]);

      EXPECTED_PAIRS.forEach((pair) => expect(DEFAULT_LABEL_PAIRS).toContain(pair));
      expect([...DEFAULT_LABEL_PAIRS]).toEqual(stdout.split('\n').filter(Boolean));
    });
  });
});
