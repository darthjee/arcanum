import SkillDeclaration from '../../../../lib/utils/adapter/SkillDeclaration.js';
import { writeSkill } from '../../../support/factories/capabilityCheck.js';
import { createTempDir, removeTempDir } from '../../../support/utils/tempDir.js';

const skillText = (...lines) => ['---', 'name: demo', 'description: a: b', ...lines, '---', 'requires:', ''].join('\n');

describe('SkillDeclaration', () => {
  const declarations = new SkillDeclaration({ rootDir: '/nowhere' });
  const parse = (...lines) => declarations.parse(skillText(...lines), 'SKILL.md');

  it('reads requires and ordered alternatives, ignoring other keys and the body', () => {
    const { requires, alternatives } = parse(
      'requires:', '  - shell.execute', 'alternatives:', '  user.choice:', '    - tty.prompt',
      '    - user.structured_choice', 'allowed-tools:', '  - Bash'
    );

    expect(requires).toEqual(['shell.execute']);
    expect([...alternatives]).toEqual([['user.choice', ['tty.prompt', 'user.structured_choice']]]);
  });

  it('allows a declaration without alternatives', () => {
    expect(parse('requires:', '  - shell.execute').alternatives.size).toEqual(0);
  });

  const requires = ['requires:', '  - shell.execute'];
  const cases = [
    ['a missing requires', [], 'missing "requires"'],
    ['an inline requires', ['requires: [shell.execute]'], 'must use block style'],
    ['a duplicate key', [...requires, ...requires], 'duplicate "requires"'],
    ['an empty requires', ['requires:'], '"requires" is empty'],
    ['a wrong indentation', ['requires:', '    - shell.execute'], 'malformed "requires" line'],
    ['an unindented item', ['requires:', '- shell.execute'], 'malformed "requires" line'],
    ['an unknown capability', ['requires:', '  - shell.nope'], 'unknown capability "shell.nope"'],
    ['a duplicate capability', [...requires, '  - shell.execute'], 'duplicate capability'],
    ['empty alternatives', [...requires, 'alternatives:'], '"alternatives" is empty'],
    ['an empty alternative', [...requires, 'alternatives:', '  user.choice:'], 'is empty'],
    ['an item without a name', [...requires, 'alternatives:', '    - tty.prompt'], 'malformed "alternatives" line'],
    ['an invalid name', [...requires, 'alternatives:', '  User:', '    - tty.prompt'], 'invalid "alternatives" key'],
    ['a name equal to a capability', [...requires, 'alternatives:', '  tty.prompt:', '    - tty.prompt'],
      'equals a capability id'],
    ['a duplicate name', [...requires, 'alternatives:', '  a:', '    - tty.prompt', '  a:'],
      'duplicate "alternatives" key'],
    ['an unknown alternative capability', [...requires, 'alternatives:', '  a:', '    - nope'],
      'unknown capability "nope"']
  ];

  cases.forEach(([label, lines, message]) => {
    it(`refuses ${label}`, () => {
      expect(() => parse(...lines)).toThrowError(new RegExp(`invalid capability declaration: SKILL.md: .*${message}`));
    });
  });

  it('refuses a file without frontmatter', () => {
    expect(() => declarations.parse('# demo\n', 'SKILL.md')).toThrowError(/missing frontmatter/);
  });

  describe('#load', () => {
    let rootDir;

    beforeEach(async () => {
      rootDir = await createTempDir('arcanum-core-skill-declaration-');
    });

    afterEach(async () => {
      await removeTempDir(rootDir);
    });

    it('reads the skill folder SKILL.md', async () => {
      await writeSkill(rootDir, 'demo', skillText('requires:', '  - shell.execute'));

      expect((await new SkillDeclaration({ rootDir }).load('demo')).requires).toEqual(['shell.execute']);
    });

    it('refuses an unknown skill', async () => {
      await expectAsync(new SkillDeclaration({ rootDir }).load('demo'))
        .toBeRejectedWithError('Error: unknown skill \'demo\'');
    });

    it('refuses a skill name that is not a folder name', async () => {
      for (const name of ['../demo', undefined]) {
        await expectAsync(new SkillDeclaration({ rootDir }).load(name))
          .toBeRejectedWithError(/invalid skill name/);
      }
    });
  });
});
