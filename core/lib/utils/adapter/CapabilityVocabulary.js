// The stable capability vocabulary of the adapter manifest contract.
// Identifiers are contract values, not harness API names: renaming or
// removing one is a breaking change.
const CAPABILITIES = Object.freeze([
  'skill.discovery',
  'skill.invocation',
  'skill.metadata',
  'subagent.dispatch',
  'subagent.parallel',
  'context.handoff',
  'context.clear',
  'user.structured_choice',
  'tty.prompt',
  'permission.prompt',
  'permission.allowlist',
  'unattended.loop',
  'unattended.reentry',
  'config.resolve',
  'shell.execute',
  'file.read_write',
  'git.operations',
  'github.operations'
]);

const CAPABILITY_STATUSES = Object.freeze(['native', 'emulated', 'unsupported']);

export { CAPABILITIES, CAPABILITY_STATUSES };
