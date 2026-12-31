import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'vite';
import { inside, type CpuProfile } from './callTree.ts';

/** Node without its optimising compilers, which runs the game's code much as Safari on a phone. */
const LIKE_A_PHONE = ['--no-turbofan', '--no-maglev'];
/** How many functions to list. */
const TOP = 25;

/** Bundle the headless profiler, with every function's own name. */
async function bundle(dir: string): Promise<string> {
  await build({
    configFile: false,
    logLevel: 'warn',
    build: {
      ssr: 'src/bench/headless.ts',
      outDir: dir,
      minify: false,
      rolldownOptions: { output: { entryFileNames: 'headless.mjs' } },
    },
    ssr: { noExternal: true },
  });
  return path.join(dir, 'headless.mjs');
}

/**
 * Time the parts of one view in Node, run as a phone runs it and then at this computer's best. With
 * `fn`, also say where the time inside that function goes.
 */
export async function profile(
  view: string,
  fn: string | undefined,
  label: string,
  out: string,
): Promise<void> {
  const dir = path.join(out, 'profile');
  const bundled = await bundle(path.join(dir, 'bundle'));
  const frames = Number(process.env.BENCH_FRAMES) || 120;
  const run = (flags: string[]): string =>
    execFileSync(
      process.execPath,
      [
        ...flags,
        '--input-type=module',
        '-e',
        `import { profileView } from ${JSON.stringify(`file://${bundled}`)};
         console.log(await profileView(${JSON.stringify(view)}, ${frames}));`,
      ],
      { encoding: 'utf8' },
    );
  // One after the other: run together, they would slow each other down.
  const text = [
    `${label}, like a phone (${LIKE_A_PHONE.join(' ')})\n\n${run(LIKE_A_PHONE)}`,
    `${label}, at this computer's best\n\n${run([])}`,
  ];
  if (fn) {
    const made = path.join(dir, 'cpu');
    fs.rmSync(made, { recursive: true, force: true });
    run([...LIKE_A_PHONE, '--cpu-prof', '--cpu-prof-interval=250', `--cpu-prof-dir=${made}`]);
    const file = fs.readdirSync(made)[0] as string;
    const cpu = JSON.parse(fs.readFileSync(path.join(made, file), 'utf8')) as CpuProfile;
    const found = inside(cpu, fn);
    if (found.ms === 0) throw new Error(`bench: ${fn} never ran while ${view} was profiled`);
    const list = (rows: Array<[string, number]>): string =>
      rows
        .slice(0, TOP)
        .map(([n, share]) => `${(share * 100).toFixed(0).padStart(4)}%  ${n}`)
        .join('\n');
    // The whole run is counted, the rewinding between passes too.
    text.push(
      `Inside ${fn}, ${found.ms.toFixed(0)} ms over the whole run\n\n` +
        `With all it calls:\n${list(found.total)}\n\nBy itself:\n${list(found.self)}`,
    );
  }
  const file = path.join(dir, `${label}-${view}.txt`);
  fs.writeFileSync(file, `${text.join('\n\n')}\n`);
  console.log(`\n${text.join('\n\n')}\n\nSaved in ${path.relative('.', file)}`);
}
