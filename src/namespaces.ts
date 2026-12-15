import { ADD, DELETE, ERROR, ListWatch, UPDATE, type V1Namespace } from '@kubernetes/client-node';
import { type Kube, errorMessage, isForbidden } from 'k2ools-commons';

const RETRY_MS = 3000;

/** A namespace the user names but may not be allowed to list. */
const assumed = (name: string): V1Namespace => ({ metadata: { name }, status: { phase: 'Active' } });

/**
 * Keep a live list of the cluster's namespaces. Without the right to list them, report the
 * context's namespace (or default) alone. Returns a stop function.
 */
export function watchNamespaces(kube: Kube, onChange: (items: V1Namespace[], error?: string) => void): () => void {
  const informer = new ListWatch('/api/v1/namespaces', kube.watch, () => kube.core.listNamespace(), false);
  let stopped = false;
  let timer: NodeJS.Timeout | undefined;

  const emit = () => onChange([...informer.list()]);
  const retry = (err: unknown) => {
    if (isForbidden(err)) {
      void informer.stop();
      return onChange([assumed(kube.defaultNamespace ?? 'default')]);
    }
    onChange([...informer.list()], errorMessage(err));
    if (!stopped) timer = setTimeout(start, RETRY_MS);
  };
  const start = () => void informer.start().then(emit, retry);

  for (const verb of [ADD, UPDATE, DELETE] as const) informer.on(verb, emit);
  informer.on(ERROR, retry);
  start();
  return () => {
    stopped = true;
    clearTimeout(timer);
    void informer.stop();
  };
}
