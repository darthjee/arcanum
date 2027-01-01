import CapabilityCheck from '../../../../lib/commands/shared/CapabilityCheck.js';
import DispatchFailure from '../../../../lib/utils/errors/DispatchFailure.js';
import { buildAdapterManifest, writeAdapterManifest } from '../../../support/factories/adapterManifest.js';
import { writeProofs, writeSkill } from '../../../support/factories/capabilityCheck.js';
import { captureRejection } from '../../../support/utils/captureRejection.js';
import { createTempDir, removeTempDir } from '../../../support/utils/tempDir.js';

const SKILL = [
  '---', 'name: demo', 'requires:', '  - shell.execute', '  - tty.prompt',
  'alternatives:', '  user.choice:', '    - tty.prompt', '    - user.structured_choice', '---', ''
].join('\n');

describe('CapabilityCheck', () => {
  let rootDir;

  const check = (env = { ARCANUM_HARNESS: 'pi' }) => new CapabilityCheck({}, { rootDir, env });

  const writeManifest = async (capabilities = {}, harness = 'pi') => {
    const manifest = buildAdapterManifest({ harness });

    Object.assign(manifest.capabilities, capabilities);
    await writeAdapterManifest(rootDir, manifest, harness);
  };

  const emulated = { status: 'emulated', mechanism: 'scripts', proof: 'pi.tty.prompt' };

  beforeEach(async () => {
    rootDir = await createTempDir('arcanum-core-capability-check-');
    await writeSkill(rootDir, 'demo', SKILL);
    await writeManifest();
  });

  afterEach(async () => {
    await removeTempDir(rootDir);
  });

  it('reports every name in argument order', async () => {
    expect(await check().run('demo', 'user.choice', 'shell.execute')).toEqual([
      'SKILL=demo', 'HARNESS=pi',
      'NAME=user.choice', 'STATUS=available', 'CAPABILITY=tty.prompt',
      'NAME=shell.execute', 'STATUS=available', 'CAPABILITY=shell.execute', ''
    ].join('\n'));
  });

  ['', undefined].forEach((value) => {
    it(`defaults to claude-code when ARCANUM_HARNESS is ${JSON.stringify(value)}`, async () => {
      await writeManifest({}, 'claude-code');

      expect(await check({ ARCANUM_HARNESS: value }).run('demo', 'shell.execute'))
        .toContain('HARNESS=claude-code\n');
    });
  });

  it('accepts an emulation listed in proofs.json', async () => {
    await writeManifest({ 'tty.prompt': emulated });
    await writeProofs(rootDir, ['pi.tty.prompt']);

    expect(await check().run('demo', 'tty.prompt')).toContain('STATUS=available');
  });

  it('falls back to the next alternative', async () => {
    await writeManifest({ 'tty.prompt': emulated });

    expect(await check().run('demo', 'user.choice')).toContain('CAPABILITY=user.structured_choice\n');
  });

  it('exits 3 with every name reported when one is blocked', async () => {
    await writeManifest({ 'tty.prompt': emulated });

    const error = await captureRejection(check().run('demo', 'tty.prompt', 'shell.execute'));

    expect(error).toBeInstanceOf(DispatchFailure);
    expect(error.exitCode).toEqual(3);
    expect(error.stdout).toEqual([
      'SKILL=demo', 'HARNESS=pi',
      'NAME=tty.prompt', 'STATUS=blocked', 'CAPABILITY=tty.prompt', 'REASON=unproven', 'MECHANISM=scripts',
      'DIAGNOSTIC=Skill \'demo\' is blocked on capability \'tty.prompt\' for harness \'pi\': unproven '
      + '(its emulation has no proof record). Mechanism: scripts',
      'NAME=shell.execute', 'STATUS=available', 'CAPABILITY=shell.execute', ''
    ].join('\n'));
  });

  [['demo'], [], ['demo', 'a\nSTATUS=available']].forEach((args) => {
    it(`refuses the arguments ${JSON.stringify(args)}`, async () => {
      await expectAsync(check().run(...args)).toBeRejectedWithError(/^Usage:/);
    });
  });

  const failures = [
    ['an unknown harness', { ARCANUM_HARNESS: 'other' }, null, /manifest not found/],
    ['an invalid harness name', { ARCANUM_HARNESS: '../pi' }, null, /invalid harness name/],
    ['a malformed manifest', undefined, () => writeAdapterManifest(rootDir, 'nope'), /invalid JSON/],
    ['an unknown schema version', undefined,
      () => writeAdapterManifest(rootDir, buildAdapterManifest({ schemaVersion: 2 })), /unknown schema version 2/],
    ['malformed proofs', undefined, () => writeProofs(rootDir, '{}'), /invalid proof records/],
    ['a malformed declaration', undefined, () => writeSkill(rootDir, 'demo', '# demo\n'),
      /invalid capability declaration/]
  ];

  failures.forEach(([label, env, arrange, message]) => {
    it(`fails on ${label}`, async () => {
      await arrange?.();

      await expectAsync(check(env).run('demo', 'shell.execute')).toBeRejectedWithError(message);
    });
  });
});
