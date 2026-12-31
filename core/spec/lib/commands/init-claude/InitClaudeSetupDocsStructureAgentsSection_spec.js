import { mkdir, stat, writeFile } from 'node:fs/promises';
import {
  initClaudeSetupDocsStructureFixture,
  PATHS,
  SPECS_INDEX,
  WARNING,
  SPECS_INDEX_NOTE,
  SPECS_DIR_WARNING,
  MISSING_SPECS_LINK_WARNING,
  listing
} from '../../../support/factories/initClaudeSetupDocsStructureFixture.js';

describe('InitClaudeSetupDocsStructure (AGENTS.md section)', () => {
  const world = initClaudeSetupDocsStructureFixture();

  describe('when AGENTS.md is missing', () => {
    it('warns on stderr, prints no AGENTS.md line and does not create it', async () => {
      await expectAsync(world.command.run()).toBeResolvedTo(`Created:\n${listing(PATHS)}`);

      expect(world.stderr.write).toHaveBeenCalledOnceWith(WARNING);
      await expectAsync(stat(world.repo('AGENTS.md'))).toBeRejected();
    });

    it('treats a directory named AGENTS.md as missing', async () => {
      await mkdir(world.repo('AGENTS.md'));

      const output = await world.command.run();

      expect(output).not.toContain('AGENTS.md:');
      expect(world.stderr.write).toHaveBeenCalledOnceWith(WARNING);
    });
  });

  describe('when AGENTS.md has a heading starting with ## Documentation', () => {
    it('treats the section as present', async () => {
      const agents = '# Agents\n\n## Documentation Guide\n\nStuff\n';

      await writeFile(world.repo('AGENTS.md'), agents);

      const output = await world.command.run();

      expect(output.endsWith('AGENTS.md: Documentation section already present (skipped)\n')).toBeTrue();
      expect(await world.read('AGENTS.md')).toEqual(agents);
    });
  });

  describe('when AGENTS.md has a Documentation section', () => {
    it('warns when it has no link to the specs index, leaving it unchanged', async () => {
      const agents = '# Agents\n\n## Documentation\n\n| [Issues](docs/agents/issues/) | x |\n';

      await writeFile(world.repo('AGENTS.md'), agents);

      const output = await world.command.run();

      expect(output.endsWith('AGENTS.md: Documentation section already present (skipped)\n')).toBeTrue();
      expect(await world.read('AGENTS.md')).toEqual(agents);
      expect(world.stderr.write).toHaveBeenCalledOnceWith(MISSING_SPECS_LINK_WARNING);
    });

    it('does not warn when it links the specs index', async () => {
      const agents = '# Agents\n\n## Documentation\n\n| [Specs](docs/agents/specs.md) | x |\n';

      await writeFile(world.repo('AGENTS.md'), agents);

      await world.command.run();

      expect(await world.read('AGENTS.md')).toEqual(agents);
      expect(world.stderr.write).not.toHaveBeenCalled();
    });

    it('writes the warning after the per-file messages', async () => {
      await writeFile(world.repo('AGENTS.md'), '# Agents\n\n## Documentation\n');
      await mkdir(world.repo('docs/agents'), { recursive: true });
      await writeFile(world.repo(SPECS_INDEX), 'custom\n');
      await writeFile(world.repo('docs/agents/specs'), 'not a dir\n');

      await world.command.run();

      expect(world.stderr.write.calls.allArgs()).toEqual([
        [SPECS_INDEX_NOTE],
        [SPECS_DIR_WARNING],
        [MISSING_SPECS_LINK_WARNING]
      ]);
    });
  });
});
