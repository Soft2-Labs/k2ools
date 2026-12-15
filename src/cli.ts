#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { type Where, connect, connectionHelp, errorMessage, expandHome, isForbidden, kubeconfigSource, spin } from 'k2ools-commons';
import { TOOLS, type Tool, findTool, runTool, toolArgs } from './tools.ts';
import type { Notice, Spot } from './ui/App.tsx';

/** Set when bundled for the Linux packages and executables, which have no package.json. */
declare const K2OOLS_VERSION: string | undefined;

const USAGE = `k2ools: the k2ools Kubernetes tools, from one menu

Usage
  k2ools [flags]

  Browse namespaces, then their deployments, statefulsets and pods, then a workload's pods, and
  open the one under the cursor with a tool; k2ools comes back when the tool quits:
    l  logs      unklog: ${TOOLS.unklog.about}
    d  network   kdiag: ${TOOLS.kdiag.about}
    f  files     file2pod: ${TOOLS.file2pod.about}

  Installing k2ools installs these tools too; they also run on their own.

Flags
      --context <name>     kubeconfig context to use
      --kubeconfig <path>  kubeconfig file (default: $KUBECONFIG, then ~/.kube/config)
  -h, --help               show this help
  -v, --version            show the version`;

function version(): string {
  if (typeof K2OOLS_VERSION === 'string') return K2OOLS_VERSION;
  return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
}

/** Connection details, filled in as they become known, for error messages. */
const where: Where = {};

async function main() {
  const { values } = parseArgs({
    options: {
      context: { type: 'string' },
      kubeconfig: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  });
  if (values.version) return console.log(version());
  if (values.help) return console.log(USAGE);

  const kubeconfig = values.kubeconfig && expandHome(values.kubeconfig);
  Object.assign(where, { source: kubeconfigSource(kubeconfig), context: values.context });
  const kube = connect({ kubeconfig, context: values.context });
  Object.assign(where, { context: kube.context, server: kube.server });
  // Reach the cluster before drawing, so a connection problem gets its help text; listing
  // namespaces may be forbidden (the menu then shows the context's namespace).
  await spin(`connecting to ${kube.context}`, kube.core.listNamespace({ limit: 1 }).catch((err) => {
    if (!isForbidden(err)) throw err;
  }));

  // Load the UI only now, after choosing React's production build (much faster than development).
  process.env.NODE_ENV ??= 'production';
  const [{ createElement }, { render }, { App }] = await Promise.all([import('react'), import('ink'), import('./ui/App.tsx')]);
  // Running a tool leaves the menu; when the tool quits, the menu comes back where it was.
  let spot: Spot = { path: [] };
  let notice: Notice | undefined;
  for (;;) {
    let chosen: { tool: Tool; subject: { namespace: string; query?: string } } | undefined;
    const onRun = (tool: Tool, subject: { namespace: string; query?: string }, at: Spot) => {
      chosen = { tool, subject };
      spot = at;
    };
    const app = render(createElement(App, { kube, spot, notice, onRun }), { alternateScreen: true, exitOnCtrlC: false });
    await app.waitUntilExit();
    if (!chosen) break;
    const { tool, subject } = chosen;
    const failed = runTool(findTool(tool)!, toolArgs({ ...subject, context: kube.context, kubeconfig }));
    notice = failed ? { text: `${tool}: ${failed.replace(new RegExp(`^${tool}: `), '')}`, color: 'red' } : undefined;
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(connectionHelp(err, where, 'k2ools') ?? `k2ools: ${errorMessage(err)}`);
  process.exit(1);
});
