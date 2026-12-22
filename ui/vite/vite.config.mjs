import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { globSync } from 'glob';
import { defineConfig } from 'vite';
import autoprefixer from 'autoprefixer';
import postcssScss from 'postcss-scss';
import { ViteImageOptimizer } from 'vite-plugin-image-optimizer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const baseUiRoot = path.resolve(__dirname, '..');

/**
 * Creates Vite entry names from matching JavaScript source files.
 *
 * @param {string} uiRoot Theme UI root.
 * @param {string[]} [files] Optional source files already found by a glob.
 * @returns {Record<string, string>} Entry names mapped to absolute source paths.
 */
function getEntries(uiRoot, files = globSync(path.resolve(uiRoot, 'src/**/!(_*|*.stories|*.component|*.min|*.test).js'), { absolute: true })) {
  const entries = {};

  for (const file of files) {
    let filePath = path.relative(path.resolve(uiRoot, 'src'), file);
    const templateIndex = filePath.split(path.sep).indexOf('templates');

    if (templateIndex !== -1) {
      filePath = filePath.split(path.sep).slice(templateIndex + 1).join(path.sep);
    }

    filePath = filePath.split(`${path.sep}component${path.sep}`).join(path.sep);

    entries[filePath.replace(/\.js$/, '')] = file;
  }

  return entries;
}

/**
 * Gets all JavaScript theme entry points.
 *
 * @returns {Record<string, string>} Entry names mapped to absolute source paths.
 */
export function getThemeEntries() {
  return getEntries(baseUiRoot);
}

/**
 * Gets entry points grouped by the UI root that owns their source and assets.
 *
 * @returns {{name: string, uiRoot: string, entries: Record<string, string>}[]}
 */
export function getThemeGroups() {
  return [
    { name: 's360_base_theme', uiRoot: baseUiRoot, entries: getThemeEntries() },
    ...getSubThemeEntries()
  ];
}

/**
 * Gets named entry descriptors for explicitly registered subthemes.
 *
 * @returns {{name: string, uiRoot: string, entries: Record<string, string>}[]} Descriptors for registered subthemes.
 */
export function getSubThemeEntries() {
  const SUBTHEMES = [{
    name: '',
    uiRoot: '' // path.resolve(baseUiRoot, '../themes/[path_to_subtheme]')
  }];

  return SUBTHEMES
    .filter(({ name, uiRoot }) => name && uiRoot)
    .map((subtheme) => ({
      ...subtheme,
      entries: getEntries(subtheme.uiRoot)
    }));
}

/**
 * Prevents Vite from processing image URLs in stylesheet source files.
 *
 * @returns {import('vite').Plugin} Vite plugin.
 */
function cssUrlFilterPlugin() {
  return {
    name: 'css-url-filter',
    enforce: 'pre',
    transform(code, id) {
      if (!id.match(/\.s?css$/)) return null;
      const out = code.replace(
        /url\((['"]?)([^'")]+\.(?:gif|png|jpe?g|svg))\1\)/gi,
        'url($1$2$1)'
      );
      return { code: out, map: null };
    }
  };
}

/**
 * Inlines woff/woff2 font url() references in stylesheets as base64 data URIs.
 *
 * @returns {import('vite').Plugin} Vite plugin.
 */
function inlineFontsPlugin() {
  const FONT_EXTENSION_PATTERN = /\.(woff2?)(\?\S*)?$/i;
  const FONT_PATH_PATTERN = /(^|\/)(web)?fonts?\//i;
  const FONT_MIME_TYPES = { woff: 'font/woff', woff2: 'font/woff2' };

  return {
    name: 'inline-fonts',
    enforce: 'pre',
    transform(code, id) {
      if (!id.match(/\.s?css$/)) return null;

      const out = code.replace(
        /url\((['"]?)([^'")]+\.woff2?(?:\?\S*)?)\1\)/gi,
        (match, quote, url) => {
          if (!FONT_EXTENSION_PATTERN.test(url) || !FONT_PATH_PATTERN.test(url)) {
            return match;
          }

          const resolvedPath = path.resolve(path.dirname(id), url.split('?')[0]);
          const extension = path.extname(resolvedPath).slice(1).toLowerCase();
          const mime = FONT_MIME_TYPES[extension];

          if (!mime) return match;

          const base64 = readFileSync(resolvedPath).toString('base64');
          return `url("data:${mime};base64,${base64}")`;
        }
      );

      return { code: out, map: null };
    }
  };
}

/**
 * Renames emitted entry CSS assets to match their JavaScript entry name.
 *
 * @returns {import('vite').Plugin} Vite plugin.
 */
function cssOutputPathPlugin() {
  return {
    name: 'css-output-path',
    enforce: 'post',
    generateBundle(_, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk' || !chunk.isEntry) {
          continue;
        }

        const importedCss = chunk.viteMetadata?.importedCss;

        if (!importedCss) {
          continue;
        }

        for (const cssFile of importedCss) {
          const cssAsset = bundle[cssFile];

          if (!cssAsset || cssAsset.type !== 'asset') {
            continue;
          }

          cssAsset.fileName = `${chunk.name}.css`;
        }
      }
    }
  };
}

/**
 * Wraps each script in a self-executing function, as webpack did.
 *
 * Drupal loads these files as classic scripts, so an unwrapped top-level name
 * becomes a global shared with every other script on the page. Two built-in
 * options don't work here: format 'iife' moves the CSS into the JavaScript, and
 * output.banner/footer is added before terser, which can unwrap it again.
 *
 * @returns {import('vite').Plugin} Vite plugin.
 */
function wrapScriptsPlugin() {
  return {
    name: 'wrap-scripts',
    enforce: 'post',
    generateBundle(_, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type === 'chunk' && chunk.code.trim()) {
          chunk.code = `(() => {\n${chunk.code}\n})();\n`;
        }
      }
    }
  };
}

/**
 * Includes all theme images in the Vite build.
 *
 * This replaces Webpack's require.context() behavior so that
 * images which aren't explicitly imported by JavaScript/CSS are
 * still emitted to dist/images.
 *
 * @returns {import('vite').Plugin} Vite plugin.
 */
function copyThemeImagesPlugin(uiRoot) {
  const imagesRoot = path.resolve(uiRoot, 'src/images');

  return {
    name: 'copy-theme-images',

    generateBundle() {
      const images = globSync(
        path.resolve(imagesRoot, '**/*.{gif,png,jpg,jpeg,svg}'),
        {
          ignore: [path.resolve(imagesRoot, 'icons/**/*.svg')],
        }
      );

      for (const image of images) {
        const relativePath = path.relative(imagesRoot, image);

        this.emitFile({
          type: 'asset',
          fileName: `images/${relativePath}`,
          source: readFileSync(image),
        });
      }
    },
  };
}

function svgSpritePlugin(uiRoot) {
  const iconsDir = path.resolve(uiRoot, 'src/images/icons');

  return {
    name: 'svg-sprite',
    generateBundle() {
      const icons = globSync(
        path.join(iconsDir, '*.svg')
      );

      const symbols = icons.map((file) => {
        const name = path.basename(file, '.svg');
        let svg = readFileSync(file, 'utf8');

        // Remove XML declaration.
        svg = svg.replace(/<\?xml[^>]*\?>\s*/i, '');

        // Extract the contents of the SVG element.
        const match = svg.match(/<svg\b[^>]*>([\s\S]*?)<\/svg>/i);

        if (!match) {
          return '';
        }

        const contents = match[1];

        // Preserve the viewBox if one exists.
        const viewBox = svg.match(/\bviewBox=["']([^"']+)["']/i);
        const viewBoxAttribute = viewBox
          ? ` viewBox="${viewBox[1]}"`
          : '';

        return `<symbol id="icon-${name}"${viewBoxAttribute}>${contents}</symbol>`;
      }).filter(Boolean);

      if (symbols.length === 0) {
        return;
      }

      const sprite = [
        '<svg xmlns="http://www.w3.org/2000/svg">',
        '<defs>',
        symbols.join('\n'),
        '</defs>',
        '</svg>',
      ].join('\n');

      this.emitFile({
        type: 'asset',
        fileName: 'images/sprite.svg',
        source: sprite,
      });
    },
  };
}

/**
 * Creates the Vite configuration for one or more theme entry points.
 *
 * @param {object} options Build configuration overrides.
 * @param {string} [options.uiRoot=baseUiRoot] Theme UI root.
 * @param {Record<string, string>} [options.entries] Entry names mapped to source paths.
 * @param {'development'|'production'} [options.mode='production'] Build mode.
 * @param {boolean} [options.watch=false] Whether to enable Rollup watch mode.
 * @param {boolean} [options.images=true] Whether this build also emits src/images and the icon sprite.
 * @returns {import('vite').UserConfig} Vite configuration object.
 */
export function createViteConfig({
  uiRoot = baseUiRoot,
  entries = getEntries(uiRoot),
  mode = 'production',
  watch = false,
  images = true
} = {}) {
  const isProduction = mode === 'production';
  const aliases = {
    SRC_IMAGES: path.resolve(uiRoot, 'src/images'),
    vendors: path.resolve(uiRoot, 'vendors'),
    utils: path.resolve(uiRoot, 'utils')
  };

  return {
    mode,
    root: uiRoot,
    resolve: {
      alias: {
        ...aliases,
      },
      extensions: ['.js', '.ts', '.css', '.scss']
    },

    css: {
      postcss: {
        parser: postcssScss,
        plugins: [autoprefixer({ grid: true })]
      },
      preprocessorOptions: {
        scss: {
          quietDeps: true
        }
      }
    },

    plugins: [
      cssUrlFilterPlugin(),
      inlineFontsPlugin(),
      ...(images ? [copyThemeImagesPlugin(uiRoot), svgSpritePlugin(uiRoot)] : []),
      ViteImageOptimizer({
        exclude: /sprite\.svg$/,
        // Option names are the file extensions; the default quality is 100.
        jpg: { quality: 75, mozjpeg: true },
        jpeg: { quality: 75, mozjpeg: true },
        png: { quality: 80 }
      }),
      cssOutputPathPlugin(),
      wrapScriptsPlugin(),
    ],

    build: {
      outDir: path.resolve(uiRoot, 'dist'),
      emptyOutDir: false,
      sourcemap: false,
      cssMinify: isProduction,
      minify: isProduction ? 'terser' : false,
      terserOptions: {
        format: { comments: false },
        mangle: false
      },
      rollupOptions: {
        preserveEntrySignatures: false,
        input: entries,
        output: {
          entryFileNames: '[name].js',
          chunkFileNames: '[name].js',
          // codeSplitting: Object.keys(entries).length !== 1,
          assetFileNames: (assetInfo) => {
            const n = assetInfo.name || '';
            if (/\.(gif|png|jpe?g|svg)$/i.test(n)) return 'images/[name][extname]';
            if (/\.(woff2?)$/i.test(n)) return 'fonts/[name][extname]';
            if (/\.css$/i.test(n)) return '[name][extname]';
            return 'assets/[name][extname]';
          },
        }
      },
      watch: watch ? {} : null,
    }
  }
}

export default defineConfig(createViteConfig());
