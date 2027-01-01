import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import AdapterManifestValidator from '../../../../lib/utils/adapter/AdapterManifestValidator.js';
import CapabilityResolver from '../../../../lib/utils/adapter/CapabilityResolver.js';
import ProofRecords from '../../../../lib/utils/adapter/ProofRecords.js';
import SkillDeclaration from '../../../../lib/utils/adapter/SkillDeclaration.js';
import { INSTALL_ROOT } from '../../../../lib/utils/file/InstallRoot.js';

const CALL = /capability_check\.sh "\$REPO_PATH" ([a-z0-9-]+)((?: [a-z0-9_.]+)+)$/;

// Every top-level folder holding a SKILL.md, with its markdown files.
const readSkills = async () => {
  const entries = await readdir(INSTALL_ROOT, { withFileTypes: true });
  const skills = [];

  for (const entry of entries.filter((candidate) => candidate.isDirectory())) {
    const dir = path.join(INSTALL_ROOT, entry.name);
    const files = await readdir(dir);

    if (files.includes('SKILL.md')) {
      const markdown = (await readdir(dir, { recursive: true })).filter((file) => file.endsWith('.md'));

      skills.push({ name: entry.name, files: markdown.map((file) => path.join(dir, file)) });
    }
  }

  return skills;
};

describe('checked-in skill declarations', () => {
  const declarations = new SkillDeclaration({ rootDir: INSTALL_ROOT });
  let skills;
  let manifest;
  let proofs;

  beforeAll(async () => {
    skills = await readSkills();
    manifest = await new AdapterManifestValidator({ rootDir: INSTALL_ROOT }).load('claude-code');
    proofs = await new ProofRecords({ rootDir: INSTALL_ROOT }).load('claude-code');
  });

  it('are valid in every SKILL.md', async () => {
    expect(skills.length).toBeGreaterThan(0);

    for (const { name } of skills) {
      await expectAsync(declarations.load(name)).withContext(name).toBeResolved();
    }
  });

  it('block nothing on claude-code, alternatives included', async () => {
    const blocked = [];

    for (const { name: skill } of skills) {
      const declaration = await declarations.load(skill);
      const resolver = new CapabilityResolver({ skill, harness: 'claude-code', declaration, manifest, proofs });

      for (const name of [...declaration.requires, ...declaration.alternatives.keys()]) {
        blocked.push(...resolver.resolve(name).failures.map((failure) => failure.diagnostic));
      }
    }

    expect(blocked).toEqual([]);
  });

  it('cover every capability_check.sh call, under the owning skill', async () => {
    const problems = [];
    let calls = 0;

    for (const { name: skill, files } of skills) {
      const { requires, alternatives } = await declarations.load(skill);

      for (const file of files) {
        const lines = (await readFile(file, 'utf8')).split('\n');

        lines.forEach((line, index) => {
          if (!line.includes('capability_check.sh')) {
            return;
          }

          calls += 1;
          const where = `${path.relative(INSTALL_ROOT, file)}:${index + 1}`;
          const match = CALL.exec(line.trimEnd());

          if (!match) {
            problems.push(`${where}: unrecognized call`);
            return;
          }

          if (match[1] !== skill) {
            problems.push(`${where}: names skill ${match[1]}, not ${skill}`);
          }

          match[2].trim().split(' ')
            .filter((name) => !requires.includes(name) && !alternatives.has(name))
            .forEach((name) => problems.push(`${where}: ${name} is not declared by ${skill}`));
        });
      }
    }

    expect(calls).toBeGreaterThan(0);
    expect(problems).toEqual([]);
  });
});
