// The tools k2ools installs with it, fetched from their GitHub releases (needs gh; GH_TOKEN in CI).
import { $ } from 'bun';
import { mkdirSync } from 'node:fs';

export const TOOLS = ['unklog', 'kdiag', 'file2pod'] as const;

/**
 * Put a tool's executable for a target (e.g. linux-x64) into `dir`, from the newest release that has its archive
 * and checksum (a release being made may not have them yet), once the checksum matches. Returns the tool's
 * version, or undefined if no release has an archive for the target.
 */
export async function fetchExecutable(tool: string, target: string, dir: string): Promise<string | undefined> {
  const windows = target.startsWith('windows');
  const releases: { tag: string; assets: string[] }[] = JSON.parse(
    await $`gh api repos/Soft2-Labs/${tool}/releases -q ${'[.[] | select(.draft | not) | {tag: .tag_name, assets: [.assets[].name]}]'}`.text(),
  );
  const archiveOf = (tag: string) => `${tool}-${tag.slice(1)}-${target}.${windows ? 'zip' : 'tar.gz'}`;
  const release = releases.find((r) => r.assets.includes(archiveOf(r.tag)) && r.assets.includes(`${archiveOf(r.tag)}.sha256`));
  if (!release) return undefined;
  const { tag } = release;
  const name = `${tool}-${tag.slice(1)}-${target}`;
  const archive = archiveOf(tag);
  const tmp = `build/tools/${target}`;
  mkdirSync(tmp, { recursive: true });
  await $`gh release download ${tag} -R Soft2-Labs/${tool} --pattern ${archive} --pattern ${archive + '.sha256'} --dir ${tmp} --clobber`.quiet();
  const want = (await Bun.file(`${tmp}/${archive}.sha256`).text()).split(/\s/)[0];
  const sum = new Bun.CryptoHasher('sha256').update(await Bun.file(`${tmp}/${archive}`).arrayBuffer()).digest('hex');
  if (sum !== want) throw new Error(`${archive}: checksum mismatch`);
  if (windows) await $`unzip -qo ${archive}`.cwd(tmp);
  else await $`tar -xzf ${archive}`.cwd(tmp);
  await $`cp ${tmp}/${name}/${windows ? `${tool}.exe` : tool} ${dir}/`;
  return tag.slice(1);
}
