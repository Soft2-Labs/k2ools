import { useEffect, useRef, useState } from 'react';
import { Box, type Key, Text, useApp, useInput, useWindowSize } from 'ink';
import type { V1Namespace } from '@kubernetes/client-node';
import { type Kube, age } from 'k2ools-commons';
import { useWatch } from 'k2ools-commons/ui';
import { type Cluster, type Path, type Row, kindOf, nameOf, rowsAt, subjectOf } from '../model.ts';
import { watchNamespaces } from '../namespaces.ts';
import { TOOLS, type Tool, findTool, installHint } from '../tools.ts';

/** Where the menu is, and the row under the cursor: kept while a tool runs, to come back to. */
export interface Spot {
  path: Path;
  focus?: string;
}

export interface Notice {
  text: string;
  color: string;
}

interface Props {
  kube: Kube;
  spot: Spot;
  notice?: Notice;
  /** Leave the menu to run a tool; k2ools comes back to `spot` when it quits. */
  onRun: (tool: Tool, subject: { namespace: string; query?: string }, spot: Spot) => void;
}

/** The menu's state: where it is, the row under the cursor, the filter. */
interface Nav {
  path: Path;
  /** The key of the row under the cursor; if it is gone, the cursor stays at `cursor`. */
  focus?: string;
  cursor: number;
  filter: string;
  filtering: boolean;
}

/** The rows shown, and the one under the cursor. */
function view(nav: Nav, cluster: Cluster) {
  const all = rowsAt(nav.path, cluster);
  const shown = nav.filter ? all.filter((r) => r.name.includes(nav.filter)) : all;
  const at = nav.focus === undefined ? -1 : shown.findIndex((r) => r.key === nav.focus);
  const current = at >= 0 ? at : Math.max(0, Math.min(nav.cursor, shown.length - 1));
  return { shown, current, row: shown[current] as Row | undefined };
}

/** A tool's key, from what it does: l logs, d network (diagnose), f files. */
const KEYS: Record<string, Tool> = { l: 'unklog', d: 'kdiag', f: 'file2pod' };
const KEY_OF = Object.fromEntries(Object.entries(KEYS).map(([k, t]) => [t, k])) as Record<Tool, string>;

const LABEL: Record<string, string> = { namespace: 'namespace', deployment: 'deploy', statefulset: 'sts', pod: 'pod' };
const crumb = (key: string) => (kindOf(key) === 'namespace' ? key : `${LABEL[kindOf(key)]}/${nameOf(key)}`);

function useNamespaces(kube: Kube) {
  const [state, setState] = useState<{ items: V1Namespace[]; error?: string; loaded: boolean }>({ items: [], loaded: false });
  useEffect(() => watchNamespaces(kube, (items, error) => setState({ items, error, loaded: true })), [kube]);
  return state;
}

/** Browse namespaces → deployments, statefulsets, pods → pods → the tools, and open a tool on what is chosen. */
export function App({ kube, spot, notice: initialNotice, onRun }: Props) {
  const { exit } = useApp();
  const { rows: height, columns } = useWindowSize();
  const [notice, setNotice] = useState<Notice | undefined>(initialNotice);
  // Keys can come faster than the screen redraws: each one reads and moves the latest state, kept in a ref.
  const [nav, setNav] = useState<Nav>({ path: spot.path, focus: spot.focus, cursor: 0, filter: '', filtering: false });
  const latest = useRef(nav);
  latest.current = nav;
  const update = (change: Partial<Nav>) => {
    latest.current = { ...latest.current, ...change };
    setNav(latest.current);
  };

  const namespace = nav.path[0];
  const ns = useNamespaces(kube);
  const deployments = useWatch(kube, namespace ? 'deployments' : undefined, namespace ?? '');
  const statefulsets = useWatch(kube, namespace ? 'statefulsets' : undefined, namespace ?? '');
  const pods = useWatch(kube, namespace ? 'pods' : undefined, namespace ?? '');
  const cluster: Cluster = { namespaces: ns.items, deployments: deployments.items, statefulsets: statefulsets.items, pods: pods.items };
  const sources = namespace ? [deployments, statefulsets, pods] : [ns];
  const loaded = sources.every((s) => s.loaded);
  const error = sources.find((s) => s.error)?.error;

  const { shown, current, row } = view(nav, cluster);
  const { path, filter, filtering } = nav;

  const moveTo = (i: number) => {
    const { shown } = view(latest.current, cluster);
    const cursor = Math.max(0, Math.min(shown.length - 1, i));
    update({ cursor, focus: shown[cursor]?.key });
  };
  const go = (next: Path, focus?: string) => update({ path: next, focus, cursor: 0, filter: '', filtering: false });
  const open = () => {
    const { path } = latest.current;
    const { row } = view(latest.current, cluster);
    if (!row) return;
    if (row.kind === 'tool') return run(nameOf(row.key) as Tool);
    go([...path, row.key]);
  };
  const back = () => {
    const { path } = latest.current;
    if (path.length) go(path.slice(0, -1), path.at(-1));
  };

  /** Hand the terminal to a tool for the row under the cursor (or what is open), or say why not. */
  const run = (tool: Tool) => {
    const { path } = latest.current;
    const { row } = view(latest.current, cluster);
    const subject = subjectOf(path, row);
    if (!subject) return;
    if (!subject.query && tool !== 'kdiag') {
      return setNotice({ text: `${tool} opens a pod or workload: choose one in the namespace`, color: 'yellow' });
    }
    if (!findTool(tool)) return setNotice({ text: installHint(tool), color: 'red' });
    onRun(tool, subject, { path, focus: row?.key });
    exit();
  };

  // Rows left for the list: padding (2), boxed top bar + gap (4), column header + rule (2), gap + rule + notice + keys (4), slack (1).
  const page = Math.max(1, height - 13);

  const onKey = (input: string, key: Key) => {
    const { filter, filtering } = latest.current;
    const at = view(latest.current, cluster).current;
    if (filtering) {
      // enter opens the row under the cursor, the arrows move: both end the filter's editing.
      if (key.return || key.downArrow || key.upArrow) update({ filtering: false });
      else if (key.escape) update({ filter: '', filtering: false });
      else if (key.backspace || key.delete) update({ filter: filter.slice(0, -1) });
      else if (input && !key.ctrl && !key.meta) update({ filter: filter + input });
      if (!key.return && !key.upArrow && !key.downArrow) return;
    }
    setNotice(undefined);
    if (input === 'q' || (key.ctrl && input === 'c')) exit();
    else if (key.upArrow || input === 'k') moveTo(at - 1);
    else if (key.downArrow || input === 'j') moveTo(at + 1);
    else if (key.pageUp) moveTo(at - page);
    else if (key.pageDown) moveTo(at + page);
    else if (key.home || input === 'g') moveTo(0);
    else if (key.end || input === 'G') moveTo(Number.MAX_SAFE_INTEGER);
    else if (key.return || key.rightArrow) open();
    else if (key.leftArrow || key.backspace || key.delete) back();
    else if (key.escape) filter ? update({ filter: '' }) : back();
    // Typed fast (or pasted), "/" and the filter arrive together.
    else if (input.startsWith('/')) update({ filter: input.slice(1), filtering: true });
    else if (KEYS[input]) run(KEYS[input]);
  };
  useInput(onKey);

  const start = Math.max(0, Math.min(current - Math.floor(page / 2), shown.length - page));
  const rule = <Text dimColor>{'─'.repeat(Math.max(0, columns - 2))}</Text>;
  const width = (pick: (r: Row) => string, title: string) => Math.max(title.length, ...shown.map((r) => pick(r).length)) + 2;
  const kindText = (r: Row) => (r.kind === 'tool' ? `${KEY_OF[nameOf(r.key) as Tool]} ${TOOLS[nameOf(r.key) as Tool].does}` : LABEL[r.kind]!);
  const isTools = row?.kind === 'tool' || kindOf(path.at(-1) ?? '') === 'pod';
  const [kindW, nameW] = [width(kindText, 'KIND'), width((r) => r.name, 'NAME')];

  const level = !path.length ? 'namespaces' : isTools ? 'open with' : !loaded ? 'loading…' : path.length === 1 ? `${shown.length} workloads and pods` : `${shown.length} pod${shown.length === 1 ? '' : 's'}`;
  const empty = !loaded ? 'loading…' : error ? '' : filter ? `nothing matches "${filter}"` : path.length ? 'nothing here' : 'no namespaces';
  const hints: [string, string][] = [
    ['↑ ↓', 'move'],
    ['enter →', isTools ? 'run' : 'open'],
    ...(path.length ? ([['← esc', 'back']] as [string, string][]) : []),
    ['/', 'filter'],
    ...(Object.entries(KEYS).map(([k, t]) => [k, `${TOOLS[t].does} (${t})`]) as [string, string][]),
    ['q', 'quit'],
  ];

  return (
    <Box flexDirection="column" paddingX={1} paddingY={1}>
      <Box marginBottom={1} borderStyle="round" borderColor="cyanBright" paddingX={1}>
        <Text wrap="truncate-end">
          <Text bold inverse color="cyanBright"> k2ools </Text> ctx {kube.context}
          {path.map((p) => (
            <Text key={p}>
              {' › '}
              <Text bold>{crumb(p)}</Text>
            </Text>
          ))}
          <Text dimColor> · {level}</Text>
          {(filtering || filter) && (
            <Text>
              {' · filter: '}
              <Text color="yellow">
                {filter}
                {filtering ? '█' : ''}
              </Text>
            </Text>
          )}
        </Text>
      </Box>
      <Text bold color="cyanBright">
        {'  '}
        {(isTools ? 'KEY' : 'KIND').padEnd(kindW)}
        {(isTools ? 'TOOL' : 'NAME').padEnd(nameW)}
        {isTools ? 'WHAT IT SHOWS' : 'STATUS'.padEnd(16) + 'AGE'}
      </Text>
      {rule}
      {!shown.length && <Text dimColor>  {empty}</Text>}
      {shown.slice(start, start + page).map((r, i) => {
        const active = start + i === current;
        return (
          <Text key={r.key} inverse={active} wrap="truncate-end">
            {active ? '▸ ' : '  '}
            <Text color={r.kind === 'tool' ? 'yellowBright' : undefined}>{kindText(r).padEnd(kindW)}</Text>
            {r.name.padEnd(nameW)}
            {r.kind === 'tool' ? (
              <Text dimColor={!active}>{r.status}</Text>
            ) : (
              <>
                <Text color={r.healthy ? 'green' : 'red'}>● {r.status.padEnd(14)}</Text>
                {age(r.created)}
              </>
            )}
          </Text>
        );
      })}
      <Box flexDirection="column" marginTop={1}>
        {rule}
        <Text color={notice?.color ?? 'red'} wrap="truncate-end">
          {' '}
          {notice?.text ?? error ?? ''}
        </Text>
        <Text wrap="truncate-end">
          {' '}
          {hints.map(([k, what]) => (
            <Text key={k}>
              <Text bold color="yellowBright">{k}</Text> {what}{'  '}
            </Text>
          ))}
        </Text>
      </Box>
    </Box>
  );
}
