// The public packages are usable as checked in. Only Studio needs a compiled, single-message guide.
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../skills/', import.meta.url));

export async function writeStudioSkills(output) {
  const catalogue = JSON.parse(await readFile(new URL('../../../plugins/catalogue.json', import.meta.url), 'utf8'));
  const missing = new Set(catalogue.required.filter((key) => key.startsWith('skill/')));
  for (const folder of await readdir(root, { withFileTypes: true })) {
    if (!folder.isDirectory()) continue;
    const read = (file) => readFile(join(root, folder.name, file), 'utf8').then((s) => s.replaceAll('\r\n', '\n'));
    const manifest = JSON.parse(await read('oms.json'));
    const name = manifest.id === 'film' ? 'oms' : 'oms-' + manifest.id;
    const source = await read('SKILL.md');
    if (name !== folder.name || !source.startsWith(`---\nname: ${name}\ndescription: `) ||
        manifest.file !== 'SKILL.md') {
      throw new Error('Check skill name, manifest and catalogue for ' + folder.name);
    }
    // The three reference commands are statically imported by builtin-guides.ts.
    // Story Shorts is distributed through the web catalog. Only Film is a runtime plugin.
    if (!missing.delete('skill/' + manifest.id)) {
      if (manifest.activation !== 'command' || name === 'oms') throw new Error('Unexpected package ' + name);
      continue;
    }
    const adapter = await read('references/studio.md');
    if (!adapter.includes('<!-- film-format -->')) throw new Error('Missing film-format slot');
    const format = await read('film-format.md');
    const guide = adapter.replace('<!-- film-format -->', () => format.trimEnd());
    const dest = join(output, 'skill', manifest.id);
    await mkdir(dest, { recursive: true });
    if (name === 'oms') {
      await cp(join(root, name, 'blender'), join(dest, 'blender'), { recursive: true });
      const creative = await read('references/creative.md');
      if (!creative.startsWith('# Film Creative\n') || creative.includes('\uFFFD') || !creative.slice(16).trim())
        throw new Error('Missing or invalid Film Creative instructions');
      await writeFile(join(dest, 'creative.md'), creative);
    }
    await writeFile(join(dest, 'oms.json'), await read('oms.json'));
    await writeFile(join(dest, 'SKILL.md'), guide);
  }
  if (missing.size) throw new Error('Missing skills: ' + [...missing].join(', '));
}
