import KeyRegistry, { assertRegisteredConfigKey } from '../../lib/config/KeyRegistry.js';

describe('KeyRegistry', () => {
  const ALL = ['global', 'repo', 'local'];

  function registryOf(...keys) {
    return new KeyRegistry({ format_version: 1, keys });
  }

  describe('constructor', () => {
    it('loads the bundled keys.json by default', () => {
      expect(new KeyRegistry().lookup('engine.mode').key).toBe('engine.mode');
    });

    it('refuses a format_version higher than 1', () => {
      expect(() => new KeyRegistry({ format_version: 2, keys: [] })).toThrowError(/format_version 2 is newer/);
    });

    it('refuses a registry with no integer format_version', () => {
      expect(() => new KeyRegistry({ keys: [] })).toThrowError(/no valid format_version/);
    });

    it('refuses a registry with no keys array', () => {
      expect(() => new KeyRegistry({ format_version: 1, keys: {} })).toThrowError(/no keys array/);
    });
  });

  describe('#entries', () => {
    it('returns a copy of the registry entries', () => {
      const registry = registryOf({ key: 'a.b', type: 'string', tiers: ALL, description: 'd' });
      const entries = registry.entries();

      entries.pop();

      expect(registry.entries().length).toBe(1);
    });
  });

  describe('#lookup', () => {
    let registry;

    beforeEach(() => {
      registry = registryOf(
        { key: 'next_step.auto.<skill>', type: 'boolean', tiers: ALL, description: 'wildcard' },
        { key: 'next_step.auto.arcanum-update', type: 'string', tiers: ALL, description: 'literal' },
        { key: 'git.agents.<agent>', type: 'string', tiers: ALL, description: 'agent' },
        { key: 'version', type: 'string', tiers: ['repo'], description: 'top level' }
      );
    });

    it('prefers an exact entry over a matching wildcard entry', () => {
      expect(registry.lookup('next_step.auto.arcanum-update').description).toBe('literal');
    });

    it('matches a wildcard entry for any other well-formed segment', () => {
      expect(registry.lookup('next_step.auto.enhance-issue').description).toBe('wildcard');
    });

    it('accepts dashes, underscores and digits in a concrete segment', () => {
      expect(registry.lookup('git.agents.node_2-x').key).toBe('git.agents.<agent>');
    });

    it('returns null when the segment count does not match', () => {
      expect(registry.lookup('git.agents.foo.bar')).toBeNull();
    });

    it('returns null for a namespace-only key', () => {
      expect(registry.lookup('git')).toBeNull();
    });

    it('returns null for a segment outside the charset', () => {
      expect(registry.lookup('git.agents.foo bar')).toBeNull();
    });

    it('returns null for an empty segment', () => {
      expect(registry.lookup('git..agents')).toBeNull();
    });

    it('does not treat a literal <name> segment as a wildcard', () => {
      expect(registry.lookup('git.agents.<agent>')).toBeNull();
    });

    it('matches a single-segment key', () => {
      expect(registry.lookup('version').key).toBe('version');
    });

    it('returns null for a non-string key', () => {
      expect(registry.lookup(undefined)).toBeNull();
    });

    it('returns null for an unregistered key', () => {
      expect(registry.lookup('git.nope')).toBeNull();
    });
  });

  describe('#lookupPattern', () => {
    let registry;

    beforeEach(() => {
      registry = registryOf(
        { key: 'next_step.auto.<skill>', type: 'boolean', tiers: ALL, description: 'wildcard' },
        { key: 'git.email', type: 'string', tiers: ALL, description: 'email' }
      );
    });

    it('matches a wildcard pattern whatever its label', () => {
      expect(registry.lookupPattern('next_step.auto.<x>').key).toBe('next_step.auto.<skill>');
    });

    it('matches a concrete pattern like lookup', () => {
      expect(registry.lookupPattern('next_step.auto.foo').key).toBe('next_step.auto.<skill>');
    });

    it('does not let a wildcard pattern segment match a literal entry segment', () => {
      expect(registry.lookupPattern('git.<field>')).toBeNull();
    });

    it('returns null when the segment count does not match', () => {
      expect(registry.lookupPattern('next_step.<a>.<b>.<c>')).toBeNull();
    });

    it('returns null for a malformed pattern', () => {
      expect(registry.lookupPattern('next_step.auto.foo_<x>')).toBeNull();
    });

    it('returns null for a non-string pattern', () => {
      expect(registry.lookupPattern(null)).toBeNull();
    });
  });

  describe('#allowsTier', () => {
    let registry;

    beforeEach(() => {
      registry = registryOf(
        { key: 'next_step.auto.<skill>', type: 'boolean', tiers: ['local'], description: 'wildcard' },
        { key: 'next_step.auto.arcanum-update', type: 'boolean', tiers: ['repo'], description: 'literal' }
      );
    });

    it('checks a wildcard match against the wildcard entry', () => {
      expect(registry.allowsTier('next_step.auto.foo', 'local')).toBeTrue();
      expect(registry.allowsTier('next_step.auto.foo', 'repo')).toBeFalse();
    });

    it('checks a literal entry before a matching wildcard one', () => {
      expect(registry.allowsTier('next_step.auto.arcanum-update', 'repo')).toBeTrue();
      expect(registry.allowsTier('next_step.auto.arcanum-update', 'local')).toBeFalse();
    });

    it('returns null for an unregistered key', () => {
      expect(registry.allowsTier('other.key', 'local')).toBeNull();
    });

    it('returns null for a non-leaf key', () => {
      expect(registry.allowsTier('next_step.auto', 'local')).toBeNull();
    });

    it('returns null for a malformed key', () => {
      expect(registry.allowsTier('next_step.auto.foo bar', 'local')).toBeNull();
      expect(registry.allowsTier(null, 'local')).toBeNull();
    });

    describe('with the real registry', () => {
      beforeEach(() => {
        registry = new KeyRegistry();
      });

      it('allows git.safe_branch in the local tier', () => {
        expect(registry.allowsTier('git.safe_branch', 'local')).toBeTrue();
      });

      it('allows git.safe_branch in the global tier', () => {
        expect(registry.allowsTier('git.safe_branch', 'global')).toBeTrue();
      });

      it('disallows git.safe_branch in the repo tier', () => {
        expect(registry.allowsTier('git.safe_branch', 'repo')).toBeFalse();
      });

      it('allows the workflow keys in the global and local tiers, not the repo tier', () => {
        const workflowKeys = [
          'auto-fix-all.clear_context', 'auto-fix-all.finish_on_empty_queue', 'monitor-issues.clear_context'
        ];

        for (const key of workflowKeys) {
          expect(['global', 'repo', 'local'].map((tier) => registry.allowsTier(key, tier)))
            .withContext(key).toEqual([true, false, true]);
        }
      });

      it('allows auto-fix-all.ignored_check_patterns in the repo and local tiers, not the global tier', () => {
        expect(['global', 'repo', 'local'].map((tier) => registry.allowsTier('auto-fix-all.ignored_check_patterns', tier)))
          .toEqual([false, true, true]);
      });

      it('allows migrations.version in the global and local tiers, not the repo tier', () => {
        expect(['global', 'repo', 'local'].map((tier) => registry.allowsTier('migrations.version', tier)))
          .toEqual([true, false, true]);
      });

      it('allows a per-agent email in every tier', () => {
        expect(['global', 'repo', 'local'].map((tier) => registry.allowsTier('git.agents.node', tier)))
          .toEqual([true, true, true]);
      });

      it('allows a wildcard next_step.clear key in every tier', () => {
        expect(registry.allowsTier('next_step.clear.discuss-issue', 'repo')).toBeTrue();
      });

      it('returns null for the git.agents non-leaf', () => {
        expect(registry.allowsTier('git.agents', 'repo')).toBeNull();
      });

      it('returns null for an unknown key', () => {
        expect(registry.allowsTier('nope.nothing', 'repo')).toBeNull();
      });
    });
  });

  describe('#defaultTier', () => {
    let registry;

    beforeEach(() => {
      registry = registryOf(
        { key: 'a.explicit', type: 'string', tiers: ALL, default_tier: 'global', description: 'explicit' },
        { key: 'a.only', type: 'string', tiers: ['repo'], description: 'single tier' },
        { key: 'a.local', type: 'string', tiers: ['global', 'repo', 'local'], description: 'has local' },
        { key: 'a.first', type: 'string', tiers: ['repo', 'global'], description: 'no local' },
        { key: 'a.agents.<agent>', type: 'string', tiers: ALL, default_tier: 'repo', description: 'wildcard' },
        { key: 'a.agents.special', type: 'string', tiers: ['global'], description: 'literal' }
      );
    });

    it('returns the entry\'s default_tier when set', () => {
      expect(registry.defaultTier('a.explicit')).toBe('global');
    });

    it('returns the only tier of a single-tier entry', () => {
      expect(registry.defaultTier('a.only')).toBe('repo');
    });

    it('returns local when the entry allows it', () => {
      expect(registry.defaultTier('a.local')).toBe('local');
    });

    it('returns the first tier otherwise', () => {
      expect(registry.defaultTier('a.first')).toBe('repo');
    });

    it('resolves a concrete key through its wildcard entry', () => {
      expect(registry.defaultTier('a.agents.node')).toBe('repo');
    });

    it('resolves a registry pattern', () => {
      expect(registry.defaultTier('a.agents.<agent>')).toBe('repo');
      expect(registry.defaultTier('a.agents.<name>')).toBe('repo');
    });

    it('prefers a literal entry over a matching wildcard one', () => {
      expect(registry.defaultTier('a.agents.special')).toBe('global');
    });

    it('returns null for an unknown key', () => {
      expect(registry.defaultTier('other.key')).toBeNull();
    });

    it('returns null for a non-leaf or malformed key', () => {
      expect(registry.defaultTier('a.agents')).toBeNull();
      expect(registry.defaultTier('a.foo bar')).toBeNull();
      expect(registry.defaultTier(null)).toBeNull();
    });

    describe('with the real registry', () => {
      beforeEach(() => {
        registry = new KeyRegistry();
      });

      it('defaults the email keys to the global tier', () => {
        expect(registry.defaultTier('git.email')).toBe('global');
        expect(registry.defaultTier('git.agents.node')).toBe('global');
        expect(registry.defaultTier('git.agents.<agent>')).toBe('global');
      });

      it('defaults multi-tier shortcut keys to the local tier', () => {
        expect(registry.defaultTier('engine.mode')).toBe('local');
        expect(registry.defaultTier('git.merge_body_mode')).toBe('local');
        expect(registry.defaultTier('next_step.auto.enhance-issue')).toBe('local');
      });

      it('defaults git.safe_branch to the local tier, the most specific of its tiers', () => {
        expect(registry.defaultTier('git.safe_branch')).toBe('local');
      });

      it('defaults the workflow keys to the local tier', () => {
        expect(registry.defaultTier('auto-fix-all.clear_context')).toBe('local');
        expect(registry.defaultTier('auto-fix-all.finish_on_empty_queue')).toBe('local');
        expect(registry.defaultTier('monitor-issues.clear_context')).toBe('local');
      });

      it('defaults auto-fix-all.ignored_check_patterns to the repo tier through its default_tier', () => {
        expect(registry.defaultTier('auto-fix-all.ignored_check_patterns')).toBe('repo');
      });
    });
  });

  describe('#check', () => {
    let registry;

    beforeEach(() => {
      registry = registryOf(
        { key: 'a.str', type: 'string', tiers: ALL, description: 'd' },
        { key: 'a.loose', type: 'string', allow_empty: true, tiers: ALL, description: 'd' },
        { key: 'a.enum', type: 'enum', values: ['x', 'y'], tiers: ALL, description: 'd' },
        { key: 'a.bool', type: 'boolean', tiers: ['local'], description: 'd' },
        { key: 'a.num', type: 'number', integer: true, min: 0, max: 10, tiers: ALL, description: 'd' },
        { key: 'a.float', type: 'number', tiers: ALL, description: 'd' },
        { key: 'a.list', type: 'array', items: 'string', format: 'regex', tiers: ALL, description: 'd' },
        { key: 'a.pattern', type: 'string', format: 'regex', tiers: ALL, description: 'd' },
        { key: 'a.ro', type: 'string', read_only: true, tiers: ['repo'], description: 'd' }
      );
    });

    it('accepts a valid write', () => {
      expect(registry.check('set', 'a.str', 'repo', 'v')).toEqual({ ok: true });
    });

    it('fails with unknown on an unregistered key', () => {
      expect(registry.check('set', 'a.nope', 'repo', 'v')).toEqual({ ok: false, reason: 'unknown', key: 'a.nope' });
    });

    it('fails with read_only on a read-only key', () => {
      expect(registry.check('set', 'a.ro', 'repo', 'v')).toEqual({ ok: false, reason: 'read_only', key: 'a.ro' });
    });

    it('checks read_only before the tier', () => {
      expect(registry.check('set', 'a.ro', 'global', 'v').reason).toBe('read_only');
    });

    it('fails with tier on a tier the entry does not allow', () => {
      expect(registry.check('set', 'a.bool', 'repo', true)).toEqual({
        ok: false, reason: 'tier', key: 'a.bool', tier: 'repo', allowed: ['local']
      });
    });

    it('checks the tier before the value', () => {
      expect(registry.check('set', 'a.bool', 'repo', 'not a boolean').reason).toBe('tier');
    });

    describe('with unset', () => {
      it('stops after the tier check, ignoring the value', () => {
        expect(registry.check('unset', 'a.bool', 'local')).toEqual({ ok: true });
      });

      it('still fails on the tier', () => {
        expect(registry.check('unset', 'a.bool', 'global').reason).toBe('tier');
      });

      it('still fails on an unknown key', () => {
        expect(registry.check('unset', 'a.nope', 'local').reason).toBe('unknown');
      });

      it('still fails on a read-only key', () => {
        expect(registry.check('unset', 'a.ro', 'repo').reason).toBe('read_only');
      });
    });

    it('throws on an unknown op', () => {
      expect(() => registry.check('get', 'a.str', 'repo')).toThrowError(TypeError, /unknown op/);
    });

    it('fails with null and the unset hint on a null value', () => {
      expect(registry.check('set', 'a.str', 'repo', null)).toEqual({
        ok: false, key: 'a.str', reason: 'null', expected: 'string', got: 'null',
        hint: 'use \'config unset\' to remove it'
      });
    });

    it('fails with type on a scalar type mismatch', () => {
      expect(registry.check('set', 'a.bool', 'local', 'true')).toEqual({
        ok: false, key: 'a.bool', reason: 'type', expected: 'boolean', got: 'string'
      });
    });

    it('fails with type when an array is given for a scalar', () => {
      expect(registry.check('set', 'a.str', 'repo', ['v']).got).toBe('array');
    });

    it('fails with type on a non-array for an array key', () => {
      expect(registry.check('set', 'a.list', 'repo', 'x')).toEqual({
        ok: false, key: 'a.list', reason: 'type', expected: 'array of string', got: 'string'
      });
    });

    it('fails with type and the element index on a wrong array element', () => {
      expect(registry.check('set', 'a.list', 'repo', ['x', 2])).toEqual({
        ok: false, key: 'a.list', reason: 'type', expected: 'array of string', got: 'number', index: 1
      });
    });

    it('fails with type on a non-string enum value', () => {
      expect(registry.check('set', 'a.enum', 'repo', 1).reason).toBe('type');
    });

    it('fails with type on a non-finite number', () => {
      expect(registry.check('set', 'a.float', 'repo', Infinity).reason).toBe('type');
    });

    it('fails with enum on a value outside the allowed values', () => {
      expect(registry.check('set', 'a.enum', 'repo', 'z')).toEqual({
        ok: false, key: 'a.enum', reason: 'enum', values: ['x', 'y'], got: 'z'
      });
    });

    it('accepts an allowed enum value', () => {
      expect(registry.check('set', 'a.enum', 'repo', 'y').ok).toBeTrue();
    });

    it('fails with empty on an empty string', () => {
      expect(registry.check('set', 'a.str', 'repo', '')).toEqual({ ok: false, key: 'a.str', reason: 'empty' });
    });

    it('accepts an empty string when allow_empty is set', () => {
      expect(registry.check('set', 'a.loose', 'repo', '').ok).toBeTrue();
    });

    it('accepts an empty array', () => {
      expect(registry.check('set', 'a.list', 'repo', []).ok).toBeTrue();
    });

    it('fails with integer on a fractional number', () => {
      expect(registry.check('set', 'a.num', 'repo', 1.5)).toEqual({ ok: false, key: 'a.num', reason: 'integer', got: 1.5 });
    });

    it('fails with min below the minimum', () => {
      expect(registry.check('set', 'a.num', 'repo', -1)).toEqual({ ok: false, key: 'a.num', reason: 'min', min: 0, got: -1 });
    });

    it('fails with max above the maximum', () => {
      expect(registry.check('set', 'a.num', 'repo', 11)).toEqual({ ok: false, key: 'a.num', reason: 'max', max: 10, got: 11 });
    });

    it('accepts any finite number when no constraint is set', () => {
      expect(registry.check('set', 'a.float', 'repo', -2.5).ok).toBeTrue();
    });

    it('fails with format, the element index and the compile error on an invalid regex', () => {
      expect(registry.check('set', 'a.list', 'repo', ['ok', 'fine', '(bad'])).toEqual({
        ok: false, key: 'a.list', reason: 'format', format: 'regex', error: 'Unterminated group', index: 2
      });
    });

    it('fails with format and no index on an invalid regex string', () => {
      expect(registry.check('set', 'a.pattern', 'repo', '[')).toEqual({
        ok: false, key: 'a.pattern', reason: 'format', format: 'regex', error: 'Unterminated character class'
      });
    });

    it('accepts valid regexes', () => {
      expect(registry.check('set', 'a.list', 'repo', ['^ci/', 'lint$']).ok).toBeTrue();
    });
  });

  describe('with the real registry', () => {
    let registry;

    beforeEach(() => {
      registry = new KeyRegistry();
    });

    it('refuses git.agents.foo.bar as unknown', () => {
      expect(registry.check('set', 'git.agents.foo.bar', 'repo', 'a@b').reason).toBe('unknown');
    });

    it('refuses a whole namespace as unknown', () => {
      expect(registry.check('set', 'git', 'repo', {}).reason).toBe('unknown');
    });

    it('accepts a per-agent email', () => {
      expect(registry.check('set', 'git.agents.node', 'local', 'node@x.y').ok).toBeTrue();
    });

    it('refuses git.safe_branch in the repo tier', () => {
      expect(registry.check('set', 'git.safe_branch', 'repo', 'origin/main').reason).toBe('tier');
    });

    it('accepts git.safe_branch in the global tier', () => {
      expect(registry.check('set', 'git.safe_branch', 'global', 'origin/main').ok).toBeTrue();
    });

    it('accepts auto-fix-all.ignored_check_patterns in the local tier', () => {
      expect(registry.check('set', 'auto-fix-all.ignored_check_patterns', 'local', ['codacy']).ok).toBeTrue();
    });

    it('refuses auto-fix-all.ignored_check_patterns in the global tier', () => {
      expect(registry.check('set', 'auto-fix-all.ignored_check_patterns', 'global', ['codacy']).reason).toBe('tier');
    });

    describe('auto-fix-all.queue.blocked_policy', () => {
      const key = 'auto-fix-all.queue.blocked_policy';

      it('is an enum of refuse and warn defaulting to refuse', () => {
        const entry = registry.lookup(key);

        expect([entry.type, entry.values, entry.default]).toEqual(['enum', ['refuse', 'warn'], 'refuse']);
      });

      it('allows the global and local tiers, not the repo tier', () => {
        expect(['global', 'repo', 'local'].map((tier) => registry.allowsTier(key, tier)))
          .toEqual([true, false, true]);
      });

      it('defaults to the local tier', () => {
        expect(registry.defaultTier(key)).toBe('local');
      });

      it('accepts warn and refuses an unknown value', () => {
        expect([
          registry.check('set', key, 'local', 'warn').ok,
          registry.check('set', key, 'local', 'ignore').reason
        ]).toEqual([true, 'enum']);
      });
    });

    it('treats migrations.version as read-only in the global and local tiers', () => {
      expect(registry.check('set', 'migrations.version', 'global', '1.0.0').reason).toBe('read_only');
      expect(registry.check('set', 'migrations.version', 'local', '1.0.0').reason).toBe('read_only');
    });

    it('treats version as read-only', () => {
      expect(registry.check('set', 'version', 'repo', '1.0.0').reason).toBe('read_only');
    });
  });

  describe('assertRegisteredConfigKey', () => {
    const STRICT = { ARCANUM_STRICT_CONFIG_KEYS: '1' };

    it('throws on an unregistered key when the guard is on', () => {
      expect(() => assertRegisteredConfigKey('foo.bar', STRICT)).toThrowError(
        'arcanum: config key "foo.bar" is not in shared/lib/config/keys.json (ARCANUM_STRICT_CONFIG_KEYS=1)'
      );
    });

    it('accepts an exactly registered key', () => {
      expect(() => assertRegisteredConfigKey('git.merge_body_mode', STRICT)).not.toThrow();
    });

    it('accepts a key matching a wildcard entry', () => {
      expect(() => assertRegisteredConfigKey('next_step.auto.enhance-issue', STRICT)).not.toThrow();
    });

    it('never throws when the guard is off', () => {
      expect(() => assertRegisteredConfigKey('foo.bar', {})).not.toThrow();
    });

    describe('when defaulting to process.env', () => {
      let original;

      beforeEach(() => {
        original = process.env.ARCANUM_STRICT_CONFIG_KEYS;
      });

      afterEach(() => {
        if (original === undefined) {
          delete process.env.ARCANUM_STRICT_CONFIG_KEYS;
        } else {
          process.env.ARCANUM_STRICT_CONFIG_KEYS = original;
        }
      });

      it('is off, since the shared spec runner does not set the guard', () => {
        expect(process.env.ARCANUM_STRICT_CONFIG_KEYS).toBeUndefined();
        expect(() => assertRegisteredConfigKey('foo.bar')).not.toThrow();
      });

      it('throws on an unregistered key when process.env turns the guard on', () => {
        process.env.ARCANUM_STRICT_CONFIG_KEYS = '1';

        expect(() => assertRegisteredConfigKey('foo.bar')).toThrowError(
          Error,
          'arcanum: config key "foo.bar" is not in shared/lib/config/keys.json (ARCANUM_STRICT_CONFIG_KEYS=1)'
        );
      });
    });
  });
});
