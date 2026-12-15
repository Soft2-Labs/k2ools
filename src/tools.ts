import { spawnSync } from 'node:child_process';
import { accessSync, constants, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { delimiter, dirname, join } from 'node:path';

/** The tools k2ools opens, with the npm package that installs each one. */
export const TOOLS = {
  unklog: { npm: 'unklog', does: 'logs', about: 'every container log, restarts, events and what went wrong' },
  kdiag: { npm: '@soft2labs/kdiag', does: 'network', about: 'what the pod can reach on the network, and why not' },
  file2pod: { npm: '@soft2labs/file2pod', does: 'files', about: "the pod's files beside yours: copy, move, view, edit" },
} as const;
export type Tool = keyof typeof TOOLS;

/** How to start a tool: a program and the arguments that come before the tool's own. */
export interface Command {
  file: string;
  args: string[];
}

/** Where tools are looked for; the defaults are this process's. */
export interface Places {
  /** The directory of the running executable (through krew's link): the k2ools archives ship the tools beside it. */
  beside?: string;
  path?: string;
  /** Look in k2ools' own npm dependencies (only under Node.js, where they are installed with it). */
  packages?: boolean;
}

const EXTENSIONS = process.platform === 'win32' ? ['.exe', '.cmd'] : [''];

function executable(dir: string, name: string): string | undefined {
  for (const ext of EXTENSIONS) {
    try {
      accessSync(join(dir, name + ext), constants.X_OK);
      return join(dir, name + ext);
    } catch {}
  }
  return undefined;
}

/** The tool's script in k2ools' npm dependencies, run with this Node.js. */
function fromPackage(tool: Tool): Command | undefined {
  try {
    const pkgFile = createRequire(import.meta.url).resolve(`${TOOLS[tool].npm}/package.json`);
    const bin = JSON.parse(readFileSync(pkgFile, 'utf8')).bin?.[tool];
    return bin ? { file: process.execPath, args: [join(dirname(pkgFile), bin)] } : undefined;
  } catch {
    return undefined;
  }
}

/** Find a tool: beside k2ools, then in its npm dependencies, then on the PATH (the command, or its krew plugin). */
export function findTool(tool: Tool, places: Places = {}): Command | undefined {
  const { beside = dirname(realpathSync(process.execPath)), path = process.env.PATH ?? '', packages = !process.versions.bun } = places;
  const near = executable(beside, tool);
  if (near) return { file: near, args: [] };
  const pkg = packages ? fromPackage(tool) : undefined;
  if (pkg) return pkg;
  for (const name of [tool, `kubectl-${tool}`]) {
    for (const dir of path.split(delimiter).filter(Boolean)) {
      const file = executable(dir, name);
      if (file) return { file, args: [] };
    }
  }
  return undefined;
}

export const installHint = (tool: Tool) =>
  `${tool} isn't installed: npm install -g ${TOOLS[tool].npm}, or kubectl krew install soft2/${tool} (${tool}.soft2.ai)`;

/** What a tool opens, and on which cluster. */
export interface Subject {
  namespace: string;
  /** A pod name, or deploy/<name>, sts/<name>; none for a namespace (only kdiag opens one). */
  query?: string;
  context: string;
  kubeconfig?: string;
}

export const toolArgs = (s: Subject): string[] => [
  '-n', s.namespace,
  '--context', s.context,
  ...(s.kubeconfig ? ['--kubeconfig', s.kubeconfig] : []),
  ...(s.query ? [s.query] : []),
];

/** Run a tool in this terminal until it quits; what went wrong, if it failed. */
export function runTool(command: Command, args: string[]): string | undefined {
  // stderr is kept for the error message: the tools draw their screens on stdout.
  const result = spawnSync(command.file, [...command.args, ...args], {
    stdio: ['inherit', 'inherit', 'pipe'],
    encoding: 'utf8',
    shell: process.platform === 'win32' && command.file.endsWith('.cmd'),
  });
  if (result.error) return `it didn't start: ${result.error.message}`;
  if (!result.status) return undefined;
  return firstLine(result.stderr) ?? `it exited with status ${result.status}`;
}

/** The first line of a tool's error output, without terminal escapes: the error itself, before any advice. */
export function firstLine(text: string): string | undefined {
  return text
    .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')
    .split(/[\r\n]+/)
    .map((l) => l.trim())
    .find(Boolean);
}
