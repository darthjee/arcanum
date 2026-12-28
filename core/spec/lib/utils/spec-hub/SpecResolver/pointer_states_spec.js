import SpecResolver from '../../../../../lib/utils/spec-hub/SpecResolver.js';
import { FLAT_HUB, hubWith, specResolverWorld } from '../../../../support/factories/specResolverWorld.js';
import { pointer } from '../../../../support/factories/specHubPointer.js';
import { HUB, TOPIC } from '../../../../support/factories/specTopic.js';

describe('SpecResolver #resolve with no pointer', () => {
  const world = specResolverWorld();

  it('is none, with the empty stable shape', async () => {
    expect(await world.resolver.resolve('## Context\n')).toEqual({
      state: 'none',
      hub: null,
      parts: [],
      missing_parts: [],
      reason: null,
      source_line: null,
      warnings: [],
      evidence: {}
    });
  });

  it('does not touch the file system', async () => {
    const unusable = new SpecResolver({ repoPath: '\u0000' });

    expect((await unusable.resolve('nothing')).state).toEqual('none');
  });

  it('ignores a pointer inside a fenced code block', async () => {
    for (const fence of ['```', '~~~']) {
      const result = await world.resolver.resolve(`${fence}\n${pointer(HUB)}\n${fence}\n`);

      expect(result.state).toEqual('none');
    }
  });
});

describe('SpecResolver #resolve with a ready spec', () => {
  const world = specResolverWorld();
  const { write } = world;

  beforeEach(async () => {
    await write(HUB, hubWith('b.md', './a.md', 'sub/c.md', 'b.md'));
    await write(`${TOPIC}/a.md`);
    await write(`${TOPIC}/b.md`);
    await write(`${TOPIC}/sub/c.md`);
  });

  it('lists the parts in hub order, deduplicated, ignoring links outside ## Parts', async () => {
    expect(await world.resolver.resolve(pointer(HUB))).toEqual({
      state: 'ready',
      hub: HUB,
      parts: [`${TOPIC}/b.md`, `${TOPIC}/a.md`, `${TOPIC}/sub/c.md`],
      missing_parts: [],
      reason: null,
      source_line: pointer(HUB),
      warnings: [],
      evidence: {}
    });
  });

  it('warns about a second pointer and honours the first', async () => {
    const result = await world.resolver.resolve(`${pointer(HUB)}\n\n${pointer(FLAT_HUB)}\n`);

    expect(result.state).toEqual('ready');
    expect(result.hub).toEqual(HUB);
    expect(result.warnings)
      .toEqual([`an extra spec hub pointer on line 3 is ignored: ${pointer(FLAT_HUB)}`]);
  });

  it('warns about a pointer away from the canonical spot', async () => {
    const result = await world.resolver.resolve(`## Context\r\n\r\n${pointer(HUB)}\r\n`);

    expect(result.state).toEqual('ready');
    expect(result.warnings)
      .toEqual(['the spec hub pointer on line 3 is not at the canonical spot']);
  });
});

describe('SpecResolver #resolve with a hub without parts', () => {
  const world = specResolverWorld();
  const { write } = world;

  it('is ready for a single-file hub', async () => {
    await write(FLAT_HUB, '# Spec\n\n[other](my-topic/specs.md)\n');

    const result = await world.resolver.resolve(pointer(FLAT_HUB));

    expect(result.state).toEqual('ready');
    expect(result.parts).toEqual([]);
  });

  it('is ready for a directory hub with no ## Parts heading', async () => {
    await write(HUB, '# Spec\n\n```\n## Parts\n- [x](x.md)\n```\n');

    const result = await world.resolver.resolve(pointer(HUB));

    expect(result.state).toEqual('ready');
    expect(result.parts).toEqual([]);
  });

  it('ignores links in a fenced block under ## Parts', async () => {
    await write(HUB, '## Parts\n\n~~~\n[x](x.md)\n~~~\n');

    expect((await world.resolver.resolve(pointer(HUB))).state).toEqual('ready');
  });
});

describe('SpecResolver #resolve with an invalid pointer', () => {
  const cases = {
    'a text/target mismatch': `**Spec hub:** [${HUB}](${FLAT_HUB})`,
    'a non-canonical path': pointer(`./${HUB}`),
    'a non-hub shape': pointer(`${TOPIC}/flows.md`),
    'trailing text': `${pointer(HUB)} and more`
  };

  Object.entries(cases).forEach(([name, line]) => {
    it(`is invalid for ${name}, without reading anything`, async () => {
      const unusable = new SpecResolver({ repoPath: '\u0000' });

      expect(await unusable.resolve(line)).toEqual(jasmine.objectContaining({
        state: 'not_ready', reason: 'invalid', hub: null, source_line: line
      }));
    });
  });
});
