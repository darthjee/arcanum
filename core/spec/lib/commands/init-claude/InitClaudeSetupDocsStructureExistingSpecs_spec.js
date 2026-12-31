import { mkdir, stat, writeFile } from 'node:fs/promises';
import {
  initClaudeSetupDocsStructureFixture,
  PATHS,
  SPECS_INDEX,
  SPECS_GITKEEP,
  SPECS_INDEX_NOTE,
  SPECS_DIR_WARNING,
  listing
} from '../../../support/factories/initClaudeSetupDocsStructureFixture.js';

describe('InitClaudeSetupDocsStructure (existing specs)', () => {
  const world = initClaudeSetupDocsStructureFixture();

  describe('when the specs index already exists', () => {
    it('leaves it untouched, lists it as skipped and writes the note', async () => {
      const custom = '# Specs\n\n| Spec | Summary | Status |\n| --- | --- | --- |\n| [a](specs/a.md) | A | Draft |\n';

      await writeFile(world.repo('AGENTS.md'), '# Agents\n');
      await mkdir(world.repo('docs/agents'), { recursive: true });
      await writeFile(world.repo(SPECS_INDEX), custom);

      await expectAsync(world.command.run()).toBeResolvedTo(
        `Created:\n${listing(PATHS.filter((file) => file !== SPECS_INDEX))}` +
        `Already existed (skipped):\n${listing([SPECS_INDEX])}` +
        'AGENTS.md: appended Documentation section\n'
      );
      expect(await world.read(SPECS_INDEX)).toEqual(custom);
      expect(world.stderr.write).toHaveBeenCalledOnceWith(SPECS_INDEX_NOTE);
    });
  });

  describe('when docs/agents/specs/ holds a spec', () => {
    it('creates no .gitkeep and does not list it, still creating the index', async () => {
      await writeFile(world.repo('AGENTS.md'), '# Agents\n');
      await mkdir(world.repo('docs/agents/specs'), { recursive: true });
      await writeFile(world.repo('docs/agents/specs/auth.md'), '# Auth\n');

      await expectAsync(world.command.run()).toBeResolvedTo(
        `Created:\n${listing(PATHS.filter((file) => file !== SPECS_GITKEEP))}` +
        'AGENTS.md: appended Documentation section\n'
      );
      await expectAsync(stat(world.repo(SPECS_GITKEEP))).toBeRejected();
      expect(world.stderr.write).not.toHaveBeenCalled();
    });

    it('counts hidden entries', async () => {
      await mkdir(world.repo('docs/agents/specs'), { recursive: true });
      await writeFile(world.repo('docs/agents/specs/.hidden'), '');

      const output = await world.command.run();

      expect(output).not.toContain(SPECS_GITKEEP);
      await expectAsync(stat(world.repo(SPECS_GITKEEP))).toBeRejected();
    });
  });

  describe('when docs/agents/specs/ is an empty directory', () => {
    it('creates the .gitkeep', async () => {
      await writeFile(world.repo('AGENTS.md'), '# Agents\n');
      await mkdir(world.repo('docs/agents/specs'), { recursive: true });

      await expectAsync(world.command.run()).toBeResolvedTo(
        `Created:\n${listing(PATHS)}AGENTS.md: appended Documentation section\n`
      );
      expect(await world.read(SPECS_GITKEEP)).toEqual('\n');
    });
  });

  describe('when docs/agents/specs is a file', () => {
    it('leaves it alone, does not list the .gitkeep and warns', async () => {
      await writeFile(world.repo('AGENTS.md'), '# Agents\n');
      await mkdir(world.repo('docs/agents'), { recursive: true });
      await writeFile(world.repo('docs/agents/specs'), 'not a dir\n');

      await expectAsync(world.command.run()).toBeResolvedTo(
        `Created:\n${listing(PATHS.filter((file) => file !== SPECS_GITKEEP))}` +
        'AGENTS.md: appended Documentation section\n'
      );
      expect(await world.read('docs/agents/specs')).toEqual('not a dir\n');
      expect(world.stderr.write).toHaveBeenCalledOnceWith(SPECS_DIR_WARNING);
    });
  });
});
