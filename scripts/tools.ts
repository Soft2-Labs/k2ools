// The tools k2ools installs with it, fetched from their latest GitHub releases (needs gh; GH_TOKEN in CI).
import { $ } from 'bun';
import { mkdirSync } from 'node:fs';

export const TOOLS = ['unklog', 'kdiag', 'file2pod'] as const;

/** The tag of a tool's latest release, e.g. v0.9.0. */
export const latest = async (tool: string) => (await $`gh release view -R Soft2-Labs/${tool} --json tagName -q .tagName`.text()).trim();

/**
 * Put a tool's executable for a target (e.g. linux-x64) into `dir`, from its latest release's archive,
 * once its checksum matches. Returns the tool's version, or undefined if the release has no archive for the target.
 */
export async function fetchExecutable(tool: string, target: string, dir: string): Promise<string | undefined> {
  const tag = await latest(tool);
  const name = `${tool}-${tag.slice(1)}-${target}`;
  const windows = target.startsWith('windows');
  const archive = `${name}.${windows ? 'zip' : 'tar.gz'}`;
  const tmp = `build/tools/${target}`;
  mkdirSync(tmp, { recursive: true });
  const got = await $`gh release download ${tag} -R Soft2-Labs/${tool} --pattern ${archive} --pattern ${archive + '.sha256'} --dir ${tmp} --clobber`.nothrow().quiet();
  if (got.exitCode) return undefined;
  const want = (await Bun.file(`${tmp}/${archive}.sha256`).text()).split(/\s/)[0];
  const sum = new Bun.CryptoHasher('sha256').update(await Bun.file(`${tmp}/${archive}`).arrayBuffer()).digest('hex');
  if (sum !== want) throw new Error(`${archive}: checksum mismatch`);
  if (windows) await $`unzip -qo ${archive}`.cwd(tmp);
  else await $`tar -xzf ${archive}`.cwd(tmp);
  await $`cp ${tmp}/${name}/${windows ? `${tool}.exe` : tool} ${dir}/`;
  return tag.slice(1);
}
