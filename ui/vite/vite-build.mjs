import path from 'node:path';
import { build } from 'vite';
import { createViteConfig, getThemeGroups } from './vite.config.mjs';
import { mkdir, rm } from 'node:fs/promises';

/**
 * Whether the build runner should rebuild entries when source files change.
 *
 * @type {boolean}
 */
const watch = process.argv.includes('--watch');

/**
 * Position of the optional build mode argument.
 *
 * @type {number}
 */
const modeArgument = process.argv.indexOf('--mode');

/**
 * Vite build mode selected from the command line.
 *
 * @type {string}
 */
const mode = modeArgument === -1 ? 'production' : process.argv[modeArgument + 1];

/**
 * Theme entry points grouped by their owning UI roots.
 *
 * @type {{uiRoot: string, entries: Record<string, string>}[]}
 */
const themeGroups = getThemeGroups();

/**
 * Entry point names paired with their source files.
 *
 * @type {[string, string][]}
 */
const entryBuilds = themeGroups.flatMap(({ uiRoot, entries }) =>
  Object.entries(entries).map(([entryName, entryFile]) => ({ uiRoot, entryName, entryFile }))
);

if (!['development', 'production'].includes(mode)) {
  throw new Error(`Unsupported build mode: ${ mode }.`);
}

if (entryBuilds.length === 0) {
  throw new Error('No JavaScript entry files were found.');
}

for (const { uiRoot } of themeGroups) {
  const dist = path.resolve(uiRoot, 'dist');
  await rm(dist, { recursive: true, force: true });
  await mkdir(dist, { recursive: true });
}

const buildOptions = entryBuilds.map(({ uiRoot, entryName, entryFile }, index) => ({
  configFile: false,
  ...createViteConfig({
    uiRoot,
    entries: { [entryName]: entryFile },
    mode,
    watch,
    // Images are per theme, not per entry: a production build emits them once,
    // with the theme's first entry. Watch mode keeps them on every rebuild.
    images: watch || entryBuilds[index - 1]?.uiRoot !== uiRoot,
  }),
}));

if (watch) {
  const watchers = await Promise.all(buildOptions.map((options) => build(options)));

  process.once('SIGINT', () => {
    watchers.forEach((watcher) => watcher.close());
  });
}
else {
  for (const options of buildOptions) {
    await build(options);
  }
}
