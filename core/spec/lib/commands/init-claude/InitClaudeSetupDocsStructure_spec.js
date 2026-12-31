import { mkdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import InitClaudeSetupDocsStructure from '../../../../lib/commands/init-claude/InitClaudeSetupDocsStructure.js';
import RepoContext from '../../../../lib/context/RepoContext.js';
import {
  initClaudeSetupDocsStructureFixture,
  PATHS,
  SPECS_INDEX,
  SPECS_GITKEEP,
  WARNING,
  SPECS_INDEX_NOTE,
  template,
  listing
} from '../../../support/factories/initClaudeSetupDocsStructureFixture.js';

describe('InitClaudeSetupDocsStructure', () => {
  const world = initClaudeSetupDocsStructureFixture();

  describe('on a fresh repo with AGENTS.md', () => {
    beforeEach(async () => {
      await writeFile(world.repo('AGENTS.md'), '# Agents\n');
    });

    it('creates every file and appends the section, reporting both', async () => {
      await expectAsync(world.command.run()).toBeResolvedTo(
        `Created:\n${listing(PATHS)}AGENTS.md: appended Documentation section\n`
      );
      expect(world.stderr.write).not.toHaveBeenCalled();
    });

    it('writes .gitkeep files as a single newline', async () => {
      await world.command.run();

      expect(await world.read('docs/agents/issues/.gitkeep')).toEqual('\n');
      expect(await world.read('docs/agents/plans/.gitkeep')).toEqual('\n');
      expect(await world.read(SPECS_GITKEEP)).toEqual('\n');
    });

    it('copies the specs index template byte-for-byte', async () => {
      await world.command.run();

      expect(await world.read(SPECS_INDEX)).toEqual(await template('specs.md'));
    });

    it('writes the placeholder contents followed by a newline', async () => {
      await world.command.run();

      expect(await world.read('docs/agents/flow.md')).toEqual(
        '# Flow\n\n## Overview\n\n_Describe the main runtime flow of the application here._\n'
      );
      expect(await world.read('docs/agents/architecture.md')).toMatch(/^# Architecture\n\n## Overview\n/);
      expect(await world.read('docs/agents/architecture.md'))
        .toMatch(/_Describe the directory structure and the role of each module\._\n$/);
      expect(await world.read('docs/agents/issue-enhancement.md'))
        .toMatch(/^# Issue Enhancement\n\nA checklist .*\(tagged `Idea`\/`Writting`\).* — adjust/);
      expect(await world.read('docs/agents/issue-enhancement.md'))
        .toMatch(/anything relevant to load, latency, or attack surface\.\n$/);
      expect(await world.read('docs/agents/arcanum-split-issue.md'))
        .toMatch(/^# Arcanum Split Issue\n\nA checklist .*via `\/arcanum-split-issue`\./);
      expect(await world.read('docs/agents/arcanum-split-issue.md'))
        .toMatch(/each sub-issue is likely to fall to\.\n- \*\*Specs\*\* — /);
      expect(await world.read('docs/agents/arcanum-split-issue.md')).toContain(
        '\n- **Specs** — does any part of this work need a design agreed in `docs/agents/specs/` first, ' +
        'and do existing specs listed in `docs/agents/specs.md` constrain how the sub-issues are shaped? ' +
        'The split always asks which spec flow to use (specs first, specs inline, or none); ' +
        'use this item for guidance on when each fits. To skip the question, set ' +
        '`arcanum-split-issue.ask_spec_flow` to `false` ' +
        '(with `arcanum-split-issue.spec_flow` as the flow to apply).\n'
      );
      expect(await world.read('docs/agents/arcanum-split-issue.md'))
        .toMatch(/\(with `arcanum-split-issue\.spec_flow` as the flow to apply\)\.\n$/);
    });

    it('appends the section starting with a blank line', async () => {
      await world.command.run();

      const contents = await world.read('AGENTS.md');

      expect(contents.startsWith('# Agents\n\n## Documentation\n\nAll project documentation lives under'))
        .toBeTrue();
      expect(contents).toEqual(`# Agents\n\n${await template('agents-documentation-section.md')}`);
      expect(contents).toContain('| [Folder Structure](docs/agents/folder-structure.md) |');
      expect(contents).toContain('| [Specs](docs/agents/specs.md) |');
      expect(contents).toContain('### Specs (`docs/agents/specs/`)');
      expect(contents).toContain('```\ndocs/agents/issues/<issue_id>_<issue_name>.md\n```\n');
    });
  });

  describe('on a re-run', () => {
    it('skips everything and leaves AGENTS.md unchanged', async () => {
      await writeFile(world.repo('AGENTS.md'), '# Agents\n');
      await world.command.run();
      const agents = await world.read('AGENTS.md');

      world.stderr.write.calls.reset();

      await expectAsync(world.command.run()).toBeResolvedTo(
        `Already existed (skipped):\n${listing(PATHS)}` +
        'AGENTS.md: Documentation section already present (skipped)\n'
      );
      expect(await world.read('AGENTS.md')).toEqual(agents);
      expect(world.stderr.write).toHaveBeenCalledOnceWith(SPECS_INDEX_NOTE);
    });
  });

  describe('on a partial setup', () => {
    it('creates the missing paths and skips the present ones, in the fixed order', async () => {
      await writeFile(world.repo('AGENTS.md'), '# Agents\n');
      await mkdir(world.repo('docs/agents/plans'), { recursive: true });
      await writeFile(world.repo('docs/agents/plans/.gitkeep'), '');
      await writeFile(world.repo('docs/agents/flow.md'), 'custom');

      await expectAsync(world.command.run()).toBeResolvedTo(
        'Created:\n' +
        listing([PATHS[0], PATHS[2], PATHS[4], PATHS[5], PATHS[6], PATHS[7]]) +
        'Already existed (skipped):\n' +
        listing([PATHS[1], PATHS[3]]) +
        'AGENTS.md: appended Documentation section\n'
      );
      expect(await world.read('docs/agents/flow.md')).toEqual('custom');
      expect(await world.read('docs/agents/plans/.gitkeep')).toEqual('');
    });
  });

  describe('when a directory exists at a file path', () => {
    it('skips that path', async () => {
      await writeFile(world.repo('AGENTS.md'), '# Agents\n');
      await mkdir(world.repo('docs/agents/architecture.md'), { recursive: true });

      await expectAsync(world.command.run()).toBeResolvedTo(
        `Created:\n${listing(PATHS.filter((file) => file !== PATHS[2]))}` +
        `Already existed (skipped):\n${listing([PATHS[2]])}` +
        'AGENTS.md: appended Documentation section\n'
      );
      expect((await stat(world.repo('docs/agents/architecture.md'))).isDirectory()).toBeTrue();
    });
  });


  describe('with an injected templatePath', () => {
    it('reads both templates through it', async () => {
      const templates = path.join(world.dir, 'templates');

      await mkdir(templates);
      await writeFile(path.join(templates, 'specs.md'), 'fake specs\n');
      await writeFile(path.join(templates, 'agents-documentation-section.md'), '## Documentation\n\nfake\n');
      await writeFile(world.repo('AGENTS.md'), '# Agents\n');

      const templatePath = jasmine.createSpy('templatePath').and.callFake((name) => path.join(templates, name));

      world.command = new InitClaudeSetupDocsStructure(
        new RepoContext({ repoPath: world.dir }), { stderr: world.stderr, templatePath }
      );

      await world.command.run();

      expect(templatePath).toHaveBeenCalledWith('specs.md');
      expect(templatePath).toHaveBeenCalledWith('agents-documentation-section.md');
      expect(await world.read(SPECS_INDEX)).toEqual('fake specs\n');
      expect(await world.read('AGENTS.md')).toEqual('# Agents\n\n## Documentation\n\nfake\n');
    });
  });

  it('defaults to writing the warning to process.stderr', async () => {
    spyOn(process.stderr, 'write');
    world.command = new InitClaudeSetupDocsStructure(new RepoContext({ repoPath: world.dir }));

    await world.command.run();

    expect(process.stderr.write).toHaveBeenCalledWith(WARNING);
  });
});
