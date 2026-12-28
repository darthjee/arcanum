import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { FLAT_HUB, hubWith, specResolverWorld } from '../../../../support/factories/specResolverWorld.js';
import { pointer } from '../../../../support/factories/specHubPointer.js';
import { HUB, TOPIC } from '../../../../support/factories/specTopic.js';

describe('SpecResolver #resolve with a disallowed part link', () => {
  const world = specResolverWorld();
  const { write } = world;

  const targets = {
    'a parent segment': '../other/x.md',
    'an absolute target': '/etc/x.md',
    'another topic': 'sub/../../other/x.md',
    'a URL': 'https://example.com/x.md',
    'a fragment': 'a.md#x',
    'a query': 'a.md?x=1',
    'a non-Markdown file': 'a.txt',
    'a trailing slash': 'a.md/',
    'a link title': 'a.md "A"',
    'an angle-bracket target': '<a.md>'
  };

  Object.entries(targets).forEach(([name, target]) => {
    it(`is invalid for ${name}`, async () => {
      await write(HUB, hubWith('a.md', target));
      await write(`${TOPIC}/a.md`);

      expect(await world.resolver.resolve(pointer(HUB))).toEqual(jasmine.objectContaining({
        state: 'not_ready', reason: 'invalid', hub: HUB, parts: [], missing_parts: []
      }));
    });
  });

  it('is invalid for a single-file hub that lists a part', async () => {
    await write(FLAT_HUB, hubWith('flat.md'));

    expect((await world.resolver.resolve(pointer(FLAT_HUB))).reason).toEqual('invalid');
  });

  it('is invalid for a part that is a directory', async () => {
    await write(HUB, hubWith('dir.md'));
    await mkdir(path.join(world.repoPath, TOPIC, 'dir.md'));

    expect((await world.resolver.resolve(pointer(HUB))).reason).toEqual('invalid');
  });

  it('is invalid, not partial, when another part is also missing', async () => {
    await write(HUB, hubWith('gone.md', 'dir.md'));
    await mkdir(path.join(world.repoPath, TOPIC, 'dir.md'));

    expect((await world.resolver.resolve(pointer(HUB))).reason).toEqual('invalid');
  });
});

describe('SpecResolver #resolve with a hub that is a directory', () => {
  const world = specResolverWorld();

  it('is invalid', async () => {
    await mkdir(path.join(world.repoPath, FLAT_HUB), { recursive: true });

    expect(await world.resolver.resolve(pointer(FLAT_HUB)))
      .toEqual(jasmine.objectContaining({ state: 'not_ready', reason: 'invalid', hub: FLAT_HUB }));
  });
});

describe('SpecResolver #resolve with symlinks', () => {
  const world = specResolverWorld();
  const { write, link } = world;

  it('rejects a symlinked hub, even one resolving inside the spec root', async () => {
    await write(`${TOPIC}/real.md`);
    await link(`${TOPIC}/real.md`, HUB);

    expect((await world.resolver.resolve(pointer(HUB))).reason).toEqual('invalid');
  });

  it('rejects a symlinked part', async () => {
    await write(HUB, hubWith('a.md'));
    await write(`${TOPIC}/real.md`);
    await link(`${TOPIC}/real.md`, `${TOPIC}/a.md`);

    expect((await world.resolver.resolve(pointer(HUB))).reason).toEqual('invalid');
  });

  it('rejects a symlinked topic directory', async () => {
    await write('elsewhere/specs.md');
    await link('elsewhere', TOPIC);

    expect((await world.resolver.resolve(pointer(HUB))).reason).toEqual('invalid');
  });

  it('rejects a symlinked folder between the topic directory and a part', async () => {
    await write(HUB, hubWith('sub/a.md'));
    await write('elsewhere/a.md');
    await link('elsewhere', `${TOPIC}/sub`);

    expect((await world.resolver.resolve(pointer(HUB))).reason).toEqual('invalid');
  });
});
