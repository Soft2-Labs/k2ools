import type { V1Deployment, V1Namespace, V1Pod, V1StatefulSet } from '@kubernetes/client-node';
import { podHealthy, podStatus } from 'k2ools-commons';
import { TOOLS, type Tool } from './tools.ts';

/**
 * Where the menu is: the keys of the rows opened, from the top. [] lists namespaces; [ns] a
 * namespace's deployments, statefulsets and other pods; [ns, 'deploy/web'] its pods; a pod
 * ([ns, 'pod/x'] or [ns, 'deploy/web', 'pod/x']) what to open it with.
 */
export type Path = string[];

export type RowKind = 'namespace' | 'deployment' | 'statefulset' | 'pod' | 'tool';

export interface Row {
  /** Namespace name; deploy/<name>, sts/<name>, pod/<name> (the tools' queries); tool/<tool>. */
  key: string;
  kind: RowKind;
  name: string;
  status: string;
  healthy: boolean;
  created?: Date;
}

export interface Cluster {
  namespaces: V1Namespace[];
  deployments: V1Deployment[];
  statefulsets: V1StatefulSet[];
  pods: V1Pod[];
}

const KIND_OF: Record<string, RowKind> = { deploy: 'deployment', sts: 'statefulset', pod: 'pod', tool: 'tool' };
export const kindOf = (key: string): RowKind => KIND_OF[key.slice(0, key.indexOf('/'))] ?? 'namespace';
export const nameOf = (key: string): string => key.slice(key.indexOf('/') + 1);

/** The workload a pod belongs to: its StatefulSet, or the Deployment of its ReplicaSet (named <deployment>-<pod-template-hash>). */
export function ownerKey(pod: V1Pod): string | undefined {
  const hash = pod.metadata?.labels?.['pod-template-hash'];
  for (const ref of pod.metadata?.ownerReferences ?? []) {
    if (ref.kind === 'StatefulSet') return `sts/${ref.name}`;
    if (ref.kind === 'ReplicaSet' && hash && ref.name.endsWith(`-${hash}`)) return `deploy/${ref.name.slice(0, -hash.length - 1)}`;
  }
  return undefined;
}

const byName = (a: Row, b: Row) => a.name.localeCompare(b.name);

function workloadRow(kind: 'deploy' | 'sts', w: V1Deployment | V1StatefulSet): Row {
  const ready = w.status?.readyReplicas ?? 0;
  const want = w.spec?.replicas ?? 1;
  return {
    key: `${kind}/${w.metadata!.name}`,
    kind: kind === 'deploy' ? 'deployment' : 'statefulset',
    name: w.metadata!.name!,
    status: `${ready}/${want} ready`,
    healthy: ready >= want,
    created: w.metadata?.creationTimestamp,
  };
}

const podRow = (pod: V1Pod): Row => ({
  key: `pod/${pod.metadata!.name}`,
  kind: 'pod',
  name: pod.metadata!.name!,
  status: podStatus(pod),
  healthy: podHealthy(pod),
  created: pod.metadata?.creationTimestamp,
});

/** The rows shown at a path. */
export function rowsAt(path: Path, c: Cluster): Row[] {
  const last = path.at(-1);
  if (!last) {
    return c.namespaces
      .map((n) => {
        const status = n.metadata?.deletionTimestamp ? 'Terminating' : (n.status?.phase ?? 'Active');
        return { key: n.metadata!.name!, kind: 'namespace' as const, name: n.metadata!.name!, status, healthy: status === 'Active', created: n.metadata?.creationTimestamp };
      })
      .sort(byName);
  }
  if (kindOf(last) === 'pod') {
    return (Object.keys(TOOLS) as Tool[]).map((tool) => ({ key: `tool/${tool}`, kind: 'tool', name: tool, status: TOOLS[tool].about, healthy: true }));
  }
  if (path.length === 1) {
    const workloads = [...c.deployments.map((d) => workloadRow('deploy', d)), ...c.statefulsets.map((s) => workloadRow('sts', s))];
    const keys = new Set(workloads.map((w) => w.key));
    const others = c.pods.filter((p) => !keys.has(ownerKey(p) ?? '')).map(podRow);
    return [...workloads.filter((w) => w.kind === 'deployment').sort(byName), ...workloads.filter((w) => w.kind === 'statefulset').sort(byName), ...others.sort(byName)];
  }
  return c.pods.filter((p) => ownerKey(p) === last).map(podRow).sort(byName);
}

/** What a tool would open for the row under the cursor: its namespace and query (none for a namespace). */
export function subjectOf(path: Path, row: Row | undefined): { namespace: string; query?: string } | undefined {
  if (!path.length) return row && { namespace: row.key };
  // On an empty list, the workload or pod that is open; nothing for a namespace.
  const query = row && row.kind !== 'tool' ? row.key : path.length > 1 ? path.at(-1) : undefined;
  return { namespace: path[0]!, query };
}
