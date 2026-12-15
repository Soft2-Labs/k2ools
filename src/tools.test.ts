import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { findTool, firstLine, toolArgs } from './tools.ts';

const dir = () => mkdtempSync(join(tmpdir(), 'k2ools-'));
const exe = (d: string, name: string) => {
  writeFileSync(join(d, name), '');
  chmodSync(join(d, name), 0o755);
  return join(d, name);
};

test('findTool: beside k2ools, then its npm dependencies, then the PATH (command, then krew plugin)', { skip: process.platform === 'win32' }, () => {
  const [beside, a, b] = [dir(), dir(), dir()];
  const none = { beside, path: '', packages: false };
  assert.equal(findTool('kdiag', none), undefined);
  writeFileSync(join(b, 'kdiag'), '');
  assert.equal(findTool('kdiag', { ...none, path: b }), undefined, 'not executable');
  const plugin = exe(a, 'kubectl-kdiag');
  assert.deepEqual(findTool('kdiag', { ...none, path: [a, b].join(delimiter) }), { file: plugin, args: [] });
  const command = exe(b, 'kdiag');
  assert.deepEqual(findTool('kdiag', { ...none, path: [a, b].join(delimiter) }), { file: command, args: [] });
  const pkg = findTool('kdiag', { beside, path: b, packages: true });
  assert.equal(pkg?.file, process.execPath);
  assert.match(pkg?.args[0] ?? '', /node_modules.@soft2labs.kdiag/);
  const near = exe(beside, 'kdiag');
  assert.deepEqual(findTool('kdiag', { beside, path: b, packages: true }), { file: near, args: [] });
});

test('toolArgs: the namespace and query, on the same cluster', () => {
  assert.deepEqual(toolArgs({ namespace: 'prod', query: 'deploy/web', context: 'c1' }), ['-n', 'prod', '--context', 'c1', 'deploy/web']);
  assert.deepEqual(toolArgs({ namespace: 'prod', context: 'c1', kubeconfig: '/k' }), ['-n', 'prod', '--context', 'c1', '--kubeconfig', '/k']);
});

test('firstLine: the error, without colours or the advice after it', () => {
  assert.equal(firstLine("\x1b[2K\r\nunklog: can't connect\n\n  context  c1\n"), "unklog: can't connect");
  assert.equal(firstLine(''), undefined);
});
