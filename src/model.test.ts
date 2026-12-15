import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { V1Deployment, V1Pod, V1StatefulSet } from '@kubernetes/client-node';
import { type Cluster, ownerKey, rowsAt, subjectOf } from './model.ts';

const running = { phase: 'Running', containerStatuses: [{ name: 'c', ready: true, restartCount: 0, image: 'i', imageID: '' }] };
const pod = (name: string, owner?: { kind: string; name: string }, hash?: string): V1Pod => ({
  metadata: {
    name,
    namespace: 'prod',
    labels: hash ? { 'pod-template-hash': hash } : {},
    ownerReferences: owner ? [{ ...owner, apiVersion: 'apps/v1', uid: name }] : [],
  },
  status: running,
});
const deploy = (name: string, ready: number, replicas: number): V1Deployment => ({ metadata: { name }, spec: { replicas, selector: {}, template: {} }, status: { readyReplicas: ready } });
const sts = (name: string): V1StatefulSet => ({ metadata: { name }, spec: { replicas: 1, selector: {}, template: {}, serviceName: name }, status: { replicas: 1, readyReplicas: 1 } });

const cluster: Cluster = {
  namespaces: [{ metadata: { name: 'prod' }, status: { phase: 'Active' } }, { metadata: { name: 'dev' }, status: { phase: 'Terminating' } }],
  deployments: [deploy('web', 1, 2)],
  statefulsets: [sts('db')],
  pods: [
    pod('web-7d9f-abcde', { kind: 'ReplicaSet', name: 'web-7d9f' }, '7d9f'),
    pod('db-0', { kind: 'StatefulSet', name: 'db' }),
    pod('job-x', { kind: 'Job', name: 'job' }),
    pod('lone'),
    pod('old-5c-xyz', { kind: 'ReplicaSet', name: 'old-5c' }, '5c'),
  ],
};

test('ownerKey: the statefulset, or the deployment of the replicaset', () => {
  assert.equal(ownerKey(cluster.pods[0]!), 'deploy/web');
  assert.equal(ownerKey(cluster.pods[1]!), 'sts/db');
  assert.equal(ownerKey(cluster.pods[2]!), undefined);
  assert.equal(ownerKey(pod('x', { kind: 'ReplicaSet', name: 'rs' })), undefined, 'a replicaset without pod-template-hash');
});

test('rowsAt: namespaces, sorted, with their phase', () => {
  assert.deepEqual(rowsAt([], cluster).map((r) => [r.key, r.status, r.healthy]), [['dev', 'Terminating', false], ['prod', 'Active', true]]);
});

test('rowsAt: a namespace lists deployments, statefulsets, then pods no workload shown owns', () => {
  const rows = rowsAt(['prod'], cluster);
  assert.deepEqual(rows.map((r) => r.key), ['deploy/web', 'sts/db', 'pod/job-x', 'pod/lone', 'pod/old-5c-xyz']);
  assert.deepEqual([rows[0]!.status, rows[0]!.healthy], ['1/2 ready', false]);
});

test("rowsAt: a workload lists its pods; a pod, the tools", () => {
  assert.deepEqual(rowsAt(['prod', 'deploy/web'], cluster).map((r) => r.key), ['pod/web-7d9f-abcde']);
  assert.deepEqual(rowsAt(['prod', 'sts/db', 'pod/db-0'], cluster).map((r) => r.key), ['tool/unklog', 'tool/kdiag', 'tool/file2pod']);
});

test('subjectOf: the row under the cursor, else what is open', () => {
  const row = (key: string) => rowsAt(['prod'], cluster).find((r) => r.key === key);
  assert.deepEqual(subjectOf([], rowsAt([], cluster)[1]), { namespace: 'prod' });
  assert.deepEqual(subjectOf(['prod'], row('sts/db')), { namespace: 'prod', query: 'sts/db' });
  assert.deepEqual(subjectOf(['prod'], undefined), { namespace: 'prod', query: undefined });
  assert.deepEqual(subjectOf(['prod', 'deploy/web'], undefined), { namespace: 'prod', query: 'deploy/web' });
  const tool = rowsAt(['prod', 'pod/lone'], cluster)[0];
  assert.deepEqual(subjectOf(['prod', 'pod/lone'], tool), { namespace: 'prod', query: 'pod/lone' });
});
