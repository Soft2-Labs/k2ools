// Write the Krew plugin manifest for a release, for the Soft2-Labs/krew-index custom index:
//   node scripts/krew.ts <tag> <dir>     e.g. node scripts/krew.ts v1.2.3 build/bin > plugins/k2ools.yaml
// <dir> holds the release's .sha256 files (see compile.ts); every archive found there becomes a platform.
import { existsSync, readFileSync } from 'node:fs';

const [tag, dir] = process.argv.slice(2);
if (!/^v\d/.test(tag ?? '') || !dir) throw new Error('usage: node scripts/krew.ts <tag> <dir>');
const version = tag.slice(1);

const PLATFORMS: Record<string, { os: string; arch: string }> = {
  'linux-x64': { os: 'linux', arch: 'amd64' },
  'linux-arm64': { os: 'linux', arch: 'arm64' },
  'darwin-x64': { os: 'darwin', arch: 'amd64' },
  'darwin-arm64': { os: 'darwin', arch: 'arm64' },
  'windows-x64': { os: 'windows', arch: 'amd64' },
};

const platforms = Object.entries(PLATFORMS).flatMap(([target, { os, arch }]) => {
  const name = `k2ools-${version}-${target}`;
  const archive = `${name}.${os === 'windows' ? 'zip' : 'tar.gz'}`;
  const sumFile = `${dir}/${archive}.sha256`;
  if (!existsSync(sumFile)) return [];
  const sha256 = readFileSync(sumFile, 'utf8').split(/\s/)[0];
  const exe = os === 'windows' ? 'k2ools.exe' : 'k2ools';
  return [
    `  - selector:
      matchLabels:
        os: ${os}
        arch: ${arch}
    uri: https://github.com/Soft2-Labs/k2ools/releases/download/${tag}/${archive}
    sha256: ${sha256}
    files: # k2ools and the tools in its archive: k2ools runs them from beside it
    - from: ${name}/*
      to: .
    bin: ${exe}`,
  ];
});
if (!platforms.length) throw new Error(`no k2ools-${version}-*.sha256 files in ${dir}`);

console.log(`apiVersion: krew.googlecontainertools.github.com/v1alpha2
kind: Plugin
metadata:
  name: k2ools
spec:
  version: ${tag}
  homepage: https://k2ools.soft2.ai
  shortDescription: Browse workloads and open them with unklog, kdiag, file2pod
  description: |
    k2ools installs the k2ools tools (unklog for logs, kdiag for network
    diagnostics, file2pod for file copies) and opens them from one menu:
    browse namespaces, then their deployments, statefulsets and pods,
    and open the one under the cursor with a tool. k2ools comes back
    when the tool quits.
  platforms:
${platforms.join('\n')}`);
