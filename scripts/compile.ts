// Build standalone executables (no Node.js needed):
//   bun scripts/compile.ts [target...]     e.g. linux-x64 darwin-arm64 windows-x64
// Output: build/bin/k2ools-<version>-<target>.tar.gz (.zip for Windows), each with a .sha256 file. Each archive
// also holds the executables of the other k2ools for its target, from their newest releases that have one (scripts/tools.ts):
// k2ools runs the tools beside it.
// macOS executables get an ad-hoc signature, without which Apple silicon doesn't run them: Bun adds it when it
// builds on macOS, rcodesign (https://github.com/indygreg/apple-platform-rs) everywhere else.
import { $ } from 'bun';
import { mkdirSync, rmSync } from 'node:fs';
import { define, failOn, noDevtools, realUndici, undiciRewrites, version } from './common.ts';
import { TOOLS, fetchExecutable } from './tools.ts';

const TARGETS = ['linux-x64', 'linux-arm64', 'darwin-x64', 'darwin-arm64', 'windows-x64'];
const targets = process.argv.slice(2);
for (const t of targets) if (!TARGETS.includes(t)) throw new Error(`unknown target ${t}; one of: ${TARGETS.join(' ')}`);
if (!targets.length) throw new Error(`give one or more targets: ${TARGETS.join(' ')}`);

mkdirSync('build/bin', { recursive: true });
for (const target of targets) {
  const name = `k2ools-${version}-${target}`;
  const dir = `build/bin/${name}`;
  const exe = target.startsWith('windows') ? 'k2ools.exe' : 'k2ools';
  rmSync(dir, { recursive: true, force: true });
  failOn(
    await Bun.build({
      entrypoints: ['src/cli.ts'],
      compile: { target: `bun-${target}`, outfile: `${dir}/${exe}` },
      minify: true,
      define,
      plugins: [noDevtools, realUndici],
    }),
  );
  if (target.startsWith('darwin') && process.platform !== 'darwin') {
    await $`rcodesign sign --binary-identifier ${exe} ${dir}/${exe}`.quiet();
  }
  if (target.startsWith('darwin') && process.platform !== 'darwin') await $`rcodesign sign ${dir}/${exe}`.quiet();
  // Without the real undici, connections ignore the kubeconfig's CA and client certificate.
  if (!undiciRewrites.count) throw new Error('no undici import of @kubernetes/client-node was redirected; see realUndici');
  await $`cp LICENSE README.md ${dir}/`;
  for (const tool of TOOLS) {
    const got = await fetchExecutable(tool, target, dir);
    console.log(got ? `  with ${tool} ${got}` : `  without ${tool}: its latest release has no ${target} executable`);
  }
  const archive = target.startsWith('windows') ? `${name}.zip` : `${name}.tar.gz`;
  if (archive.endsWith('.zip')) await $`cd build/bin && zip -qr ${archive} ${name}`;
  else await $`tar -czf build/bin/${archive} -C build/bin ${name}`;
  const sum = new Bun.CryptoHasher('sha256').update(await Bun.file(`build/bin/${archive}`).arrayBuffer()).digest('hex');
  await Bun.write(`build/bin/${archive}.sha256`, `${sum}  ${archive}\n`);
  rmSync(dir, { recursive: true });
  console.log(`built build/bin/${archive}`);
}
