import { CAPABILITIES, CAPABILITY_STATUSES } from '../../../../lib/utils/adapter/CapabilityVocabulary.js';

describe('CapabilityVocabulary', () => {
  it('lists the 18 capability identifiers', () => {
    expect(CAPABILITIES).toEqual([
      'skill.discovery', 'skill.invocation', 'skill.metadata',
      'subagent.dispatch', 'subagent.parallel',
      'context.handoff', 'context.clear',
      'user.structured_choice', 'tty.prompt',
      'permission.prompt', 'permission.allowlist',
      'unattended.loop', 'unattended.reentry',
      'config.resolve',
      'shell.execute', 'file.read_write', 'git.operations', 'github.operations'
    ]);
  });

  it('lists the three statuses', () => {
    expect(CAPABILITY_STATUSES).toEqual(['native', 'emulated', 'unsupported']);
  });
});
