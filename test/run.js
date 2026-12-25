// Runs react-input-mask's own test suite (MIT, (c) Nikita Lobachev) against this package.
const path = require('path');
const esbuild = require('esbuild');
const { spawnSync } = require('child_process');

const here = (file) => path.join(__dirname, file);

const adapt = {
  name: 'adapt',
  setup(build) {
    const to = (filter, file) => build.onResolve({ filter }, () => ({ path: file, namespace: 'shim' }));
    to(/^react-dom\/test-utils$/, 'utils');
    build.onResolve({ filter: /^react-dom$/ }, (args) =>
      args.importer.endsWith('original.js') ? { path: 'dom', namespace: 'shim' } : undefined
    );
    to(/src\/utils\/defer$/, 'defer');
    to(/src\/utils\/helpers$/, 'helpers');
    build.onResolve({ filter: /^\.\.\/\.\.\/src$/ }, () => ({ path: here('../dist/index.js') }));
    build.onLoad({ filter: /.*/, namespace: 'shim' }, ({ path: name }) => ({
      resolveDir: __dirname,
      contents: {
        dom: "export default require('./legacy-dom').ReactDOM;",
        utils: "export default require('./legacy-dom').TestUtils;",
        defer: 'export const defer = (fn) => window.requestAnimationFrame(fn);',
        helpers: 'export const isDOMElement = (e) => e instanceof window.HTMLElement;',
      }[name],
    }));
  },
};

const setup = `
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true });
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node']) {
    Object.defineProperty(globalThis, key, { value: dom.window[key] || dom.window, configurable: true });
  }
  const { describe, it, after } = require('node:test');
  Object.assign(globalThis, { describe, it });
  after(() => dom.window.close());
`;

esbuild
  .build({
    stdin: { contents: "import './original.js';", resolveDir: __dirname },
    bundle: true,
    ignoreAnnotations: true, // package.json says sideEffects: false
    platform: 'node',
    outfile: here('.out/suite.js'),
    banner: { js: setup },
    external: ['jsdom', 'react', 'react-dom'],
    loader: { '.js': 'jsx' },
    plugins: [adapt],
    logLevel: 'warning',
  })
  .then(() => {
    const run = spawnSync(process.execPath, ['--test-reporter=spec', here('.out/suite.js')], {
      stdio: 'inherit',
    });
    process.exit(run.status);
  });
