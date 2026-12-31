import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import type { BuildContext } from 'esbuild';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BuildResult, FilmReview } from '../../../shared/api';
import type { FilmInfo } from '../../../shared/preview';
import { watchFilm } from '../film';
import { type BuiltFilm, type VerifyHost, LOOP_TOLERANCE, currentVerification, isLive3d, loopSeam, readVerified, verifiedFile, verifyFilm } from '../verify';

vi.mock('electron', () => ({}));

/** An RGB PNG of `width`×`height` in `colour`, with an optional square of `patch` at its top left. */
function png(width: number, height: number, colour: [number, number, number], patch?: { side: number; colour: [number, number, number] }): Buffer {
  const rows: Buffer[] = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 3);
    for (let x = 0; x < width; x++) {
      const c = patch && x < patch.side && y < patch.side ? patch.colour : colour;
      row.set(c, 1 + x * 3);
    }
    rows.push(row);
  }
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    return Buffer.concat([length, Buffer.from(type, 'latin1'), data, Buffer.alloc(4)]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]);
}

const FILM: FilmInfo = { seconds: 2, width: 64, height: 64, fps: 30, scenes: [], layers: [], sounds: [], captions: false, voice: null, narration: [], speech: {} };
const ENGINE = '0.1.0-test';

let root: string;
let watcher: BuildContext | undefined;
let latest: BuiltFilm | undefined;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'oms-verify-'));
  await writeFile(join(root, 'film.tsx'), "import { title } from './parts/title';\nexport default function Main() { return title; }\n");
  await mkdir(join(root, 'parts'));
  await writeFile(join(root, 'parts', 'title.ts'), "export const title = 'One';\n");
});

afterEach(async () => {
  await watcher?.dispose();
  watcher = undefined;
  latest = undefined;
  await rm(root, { recursive: true, force: true });
});

/** The film built by the Studio's own bundler, as the open project builds it: each rebuild's result and inputs. */
async function build(): Promise<BuiltFilm> {
  watcher ??= await watchFilm(root, (result, inputs) => (latest = { result, inputs }));
  // A build that fails rejects, once the reporter has heard its errors.
  await watcher.rebuild().catch(() => {});
  return latest!;
}

/** A host on the real bundler; the review, stages and export are the test's. */
function host(over: Partial<VerifyHost> = {}): VerifyHost {
  return {
    dir: root,
    engine: ENGINE,
    build,
    review: async (result: BuildResult): Promise<FilmReview> => ({ version: result.version, checkedFrames: 4, issues: [], film: FILM }),
    open: async () => ({ film: FILM, png: async () => png(64, 64, [10, 20, 30]), inspect: vi.fn(), close: () => {} }),
    exportSmoke: async (_version, file) => writeFile(file, 'mp4'),
    served: () => [],
    ...over,
  };
}

describe('the content revision', () => {
  it('is what the bundler imported: the film and the files it imports', async () => {
    const { inputs } = await build();
    expect(inputs).toEqual(expect.arrayContaining(['film.tsx', 'parts/title.ts']));
    expect(isLive3d(inputs)).toBe(false);
    expect(isLive3d([...inputs, 'parts/scene.glb'])).toBe(true);
  });
});

describe('verifyFilm', () => {
  const lines = [{ id: 'intro', text: 'Hello', start: 0, end: 1 }];
  const script = { ...FILM, scenes: [{ id: 'a', start: 0, duration: 2, layers: [], lines }] };
  const verify = (film: FilmInfo) => verifyFilm(host({
    review: async ({ version }) => ({ version, checkedFrames: 1, issues: [], film }),
  }), false);

  it('rejects flattened auditions and removed voices while allowing intentional non-AI films', async () => {
    const sounds = [{ src: 'media/audio/skydive-audition.mp3', at: 0, until: 2, dur: null, trim: 0, volume: 0, loop: false, fadeIn: 0, fadeOut: 0 }];
    expect((await verify({ ...script, sounds })).passed).toBe(false);
    expect((await verify({ ...script, narrationMode: 'ai' })).passed).toBe(false);
    expect((await verify({ ...script, sounds: [{ ...sounds[0]!, src: 'media/music.mp3' }] })).passed).toBe(true);
    await mkdir(join(root, 'voice'));
    await writeFile(join(root, 'voice/lines.json'), '{}');
    expect((await verify(script)).passed).toBe(false);
    for (const narrationMode of ['original', 'external', 'captions'] as const)
      expect((await verify({ ...script, narrationMode, sounds })).passed).toBe(true);
  });

  it('checks the individual audio file as well as the preview speech mapping and timing', async () => {
    const line = { ...lines[0]!, voiced: true as const, words: [] };
    const film = {
      ...script, voice: 'openai:nova', scenes: [{ ...script.scenes[0]!, lines: [line] }],
      narration: [{ line: 'intro', src: 'voice/intro.mp3', at: 0, until: 1 }],
      speech: { intro: { seconds: 1, words: [] } },
    };
    expect((await verify(film)).passed).toBe(false);
    await mkdir(join(root, 'voice'));
    await writeFile(join(root, 'voice/intro.mp3'), 'take');
    expect((await verify(film)).passed).toBe(true);
    expect((await verify({ ...film, speech: {} })).passed).toBe(false);
    expect((await verify({ ...film, scenes: [{ ...script.scenes[0]!, lines: [{ ...line, over: 0.5 }] }] })).passed).toBe(false);
  });

  it('distinguishes a successful frame review from complete narration', async () => {
    const result = await verify({ ...script, voice: 'openai:nova' });
    expect(result.verification).toBe('unverified');
    expect(result.checks[0]?.ok).toBe(true);
    expect(result.checks.find(c => c.name === 'narration')?.text).toContain('Narration incomplete: 1 of 1');
  });

  it('stays verified when the project is opened again', async () => {
    const result = await verifyFilm(host(), false);
    expect(result).toMatchObject({ verification: 'verified', passed: true, exported: false, live3d: false });
    // Reopened: a new bundler, its build numbers from 1 again, the same files.
    await watcher!.dispose();
    watcher = undefined;
    const reopened = await build();
    expect(reopened.result.version).toBe(1);
    expect(await currentVerification(root, reopened.inputs, ENGINE)).toBe('verified');
    expect((await readVerified(root))?.revision).toBe(result.revision);
  });

  it('is stale after an edit to a file the film imports', async () => {
    await verifyFilm(host(), false);
    await writeFile(join(root, 'parts', 'title.ts'), "export const title = 'Two';\n");
    expect(await currentVerification(root, (await build()).inputs, ENGINE)).toBe('stale');
  });

  it('is stale when a file changes while it is verified, and stays stale once that file is put back', async () => {
    const result = await verifyFilm(
      host({
        review: async (built) => {
          await writeFile(join(root, 'parts', 'title.ts'), "export const title = 'Edited meanwhile';\n");
          return { version: built.version, checkedFrames: 4, issues: [], film: FILM };
        },
      }),
      false,
    );
    expect(result.verification).toBe('stale');
    expect(result.checks).toContainEqual(expect.objectContaining({ name: 'unchanged during verification', ok: false }));
    await writeFile(join(root, 'parts', 'title.ts'), "export const title = 'One';\n");
    expect(await currentVerification(root, (await build()).inputs, ENGINE)).toBe('stale');
  });

  it('fails a loop whose end does not come back to its start, saying by how much and where', async () => {
    const result = await verifyFilm(
      host({
        open: async () => ({
          film: FILM,
          png: async (t) => (t === 0 ? png(64, 64, [10, 20, 30]) : png(64, 64, [10, 20, 30], { side: 16, colour: [200, 20, 30] })),
          inspect: vi.fn(),
          close: () => {},
        }),
      }),
      true,
    );
    expect(result.verification).toBe('unverified');
    const seam = result.checks.find((check) => check.name === 'loop boundary')!;
    expect(seam.ok).toBe(false);
    expect(seam.text).toContain('the frame at 2 s');
    expect(seam.text).toContain('in 1 of 16 squares');
    expect(seam.text).toContain('190 of 255 (around x 8, y 8)');
    expect(seam.text).toContain(`the tolerance is ${LOOP_TOLERANCE}`);
  });

  it('passes a loop whose ends match within the tolerance', () => {
    const check = loopSeam(png(64, 64, [10, 20, 30]), png(64, 64, [10, 20, 30 + LOOP_TOLERANCE]), 2);
    expect(check).toMatchObject({ ok: true });
  });

  it('does not call a live 3D film export-verified without its export smoke test', async () => {
    await writeFile(join(root, 'scene.glb'), 'glTF');
    await writeFile(join(root, 'film.tsx'), "import model from './scene.glb';\nexport default function Main() { return model; }\n");
    const result = await verifyFilm(host({ exportSmoke: async () => Promise.reject(new Error('ffmpeg exited 1')) }), false);
    expect(result).toMatchObject({ live3d: true, exported: false, passed: false, verification: 'unverified' });
    expect(result.checks).toContainEqual(expect.objectContaining({ name: 'export smoke test', ok: false }));
    expect(result.checks).toContainEqual(expect.objectContaining({ name: 'asset readiness', ok: null }));
    // A model is part of the revision as its bytes.
    const smoked = await verifyFilm(host(), false);
    expect(smoked).toMatchObject({ live3d: true, exported: true, verification: 'verified' });
    await writeFile(join(root, 'scene.glb'), 'glTF, exported again');
    expect(await currentVerification(root, (await build()).inputs, ENGINE)).toBe('stale');
  });

  it('fails a live 3D film whose model does not load, naming it, and passes one each frame waited for', async () => {
    await writeFile(join(root, 'scene.glb'), 'glTF');
    await writeFile(join(root, 'film.tsx'), "import model from './scene.glb';\nexport default function Main() { return model; }\n");
    const failed = 'Error: assets/scene.glb did not load: Unexpected token in JSON\n    at film.tsx:4:9';
    const broken = await verifyFilm(
      host({
        review: async (result) => ({ version: result.version, checkedFrames: 1, film: FILM, issues: [{ id: 'drawing', kind: 'runtime', severity: 'error', text: failed }] }),
        exportSmoke: async () => Promise.reject(new Error('assets/scene.glb did not load: Unexpected token in JSON')),
      }),
      false,
    );
    expect(broken).toMatchObject({ passed: false, verification: 'unverified' });
    expect(broken.checks).toContainEqual({ name: 'asset readiness', ok: false, text: 'What the film loads did not arrive: assets/scene.glb did not load: Unexpected token in JSON' });
    const late = await verifyFilm(host({ exportSmoke: async () => Promise.reject(new Error('still loading after 45 s: assets/scene.glb')) }), false);
    expect(late.checks).toContainEqual(expect.objectContaining({ name: 'asset readiness', ok: false, text: expect.stringContaining('still loading after 45 s: assets/scene.glb') }));
    const waited = await verifyFilm(
      host({ review: async (result) => ({ version: result.version, checkedFrames: 4, issues: [], film: FILM, assets: ['assets/scene.glb'] }) }),
      false,
    );
    expect(waited).toMatchObject({ passed: true, verification: 'verified' });
    expect(waited.checks).toContainEqual({ name: 'asset readiness', ok: true, text: 'Each frame waited for what it loads: assets/scene.glb.' });
  });

  it('counts what the film fetched from the project as it ran: a model re-exported after a pass makes it stale', async () => {
    // Loaded at run time (useAsset with a loader's URL), not imported: the bundler never reads it.
    await mkdir(join(root, 'assets'));
    await writeFile(join(root, 'assets', 'robot.glb'), 'glTF');
    await writeFile(join(root, 'assets', 'colours.json'), '{}');
    // The review's pages fetched the model; the loop's page, after it, a JSON file the review's frames never asked for.
    const fetched: string[] = [];
    const result = await verifyFilm(
      host({
        review: async (result) => {
          fetched.push('assets/robot.glb');
          return { version: result.version, checkedFrames: 4, issues: [], film: FILM };
        },
        open: async () => {
          fetched.push('assets/colours.json');
          return { film: FILM, png: async () => png(64, 64, [10, 20, 30]), inspect: vi.fn(), close: () => {} };
        },
        served: () => [...fetched],
      }),
      true,
    );
    expect(result).toMatchObject({ passed: true, verification: 'verified', files: ['assets/colours.json', 'assets/robot.glb'] });
    expect((await readVerified(root))?.files).toEqual(['assets/colours.json', 'assets/robot.glb']);
    expect(await currentVerification(root, (await build()).inputs, ENGINE)).toBe('verified');
    await writeFile(join(root, 'assets', 'robot.glb'), 'glTF, exported again from Blender');
    expect(await currentVerification(root, (await build()).inputs, ENGINE)).toBe('stale');
  });

  it('keeps its result in .oms/verified.json and fails a film that does not build', async () => {
    await writeFile(join(root, 'film.tsx'), 'export default function Main( {');
    const result = await verifyFilm(host(), false);
    expect(result).toMatchObject({ passed: false, verification: 'unverified' });
    expect(JSON.parse(await readFile(verifiedFile(root), 'utf8'))).toMatchObject({ passed: false, checks: [expect.objectContaining({ name: 'build', ok: false })] });
  });
});
