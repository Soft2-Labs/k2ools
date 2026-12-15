// Bundle k2ools and its dependencies into one file for the Linux packages: bun scripts/bundle.ts
// Output: build/k2ools.mjs, run by the Node.js runtime shipped inside the .deb/.rpm.
import { define, failOn, noDevtools, version } from './common.ts';

failOn(
  await Bun.build({
    entrypoints: ['src/cli.ts'],
    target: 'node',
    format: 'esm',
    outdir: 'build',
    naming: 'k2ools.mjs',
    minify: true,
    define,
    plugins: [noDevtools],
  }),
);
console.log(`bundled build/k2ools.mjs (k2ools ${version})`);
