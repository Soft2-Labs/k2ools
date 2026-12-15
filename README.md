# k2ools

[![npm version](https://img.shields.io/npm/v/k2ools)](https://www.npmjs.com/package/k2ools)
[![CI](https://github.com/Soft2-Labs/k2ools/actions/workflows/ci.yml/badge.svg)](https://github.com/Soft2-Labs/k2ools/actions/workflows/ci.yml)
[![License: Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](LICENSE)

**All the k2ools Kubernetes tools in one install, and one menu to reach them.** Installing k2ools
installs [unklog](https://github.com/Soft2-Labs/unklog) (logs),
[kdiag](https://github.com/Soft2-Labs/kdiag) (network diagnostics) and
[file2pod](https://github.com/Soft2-Labs/file2pod) (file copies). Run `k2ools` to browse your cluster,
namespaces first, then their deployments, statefulsets and pods, then a workload's pods, and open
the one under the cursor with a tool. When the tool quits, you are back where you were.

```
 ╭──────────────────────────────────────────────────────────────────────────────────────╮
 │  k2ools  ctx unklog-test › k2ools-demo · 3 workloads and pods                        │
 ╰──────────────────────────────────────────────────────────────────────────────────────╯

   KIND    NAME  STATUS          AGE
 ────────────────────────────────────────────────────────────────────────────────────────
 ▸ deploy  web   ● 2/2 ready     5m
   sts     db    ● 1/2 ready     5m
   pod     lone  ● Running       5m

 ────────────────────────────────────────────────────────────────────────────────────────

  ↑ ↓ move  enter → open  ← esc back  / filter  l logs (unklog)  d network (kdiag)  f files (file2pod)  q quit
```

## Install

Each way installs k2ools and the three tools, which also run on their own.

With [Krew](https://krew.sigs.k8s.io) (the tools come in the plugin, beside k2ools):

```sh
kubectl krew index add soft2 https://github.com/Soft2-Labs/krew-index.git
kubectl krew install soft2/k2ools
kubectl k2ools
```

With npm (Node.js 22 or later):

```sh
npm install -g k2ools
```

This adds the `k2ools`, `unklog` (and `unk`), `kdiag` and `file2pod` commands. If you installed a tool
with npm on its own before, remove it first (`npm uninstall -g unklog @soft2labs/kdiag @soft2labs/file2pod`):
npm doesn't replace another package's command.

On Debian and Ubuntu (the repository carries the tools' packages too):

```sh
sudo install -d /etc/apt/keyrings
curl -fsSL https://k2ools.soft2.ai/gpg.key | sudo gpg --dearmor -o /etc/apt/keyrings/k2ools.gpg
echo "deb [signed-by=/etc/apt/keyrings/k2ools.gpg] https://k2ools.soft2.ai/deb ./" | sudo tee /etc/apt/sources.list.d/k2ools.list
sudo apt update && sudo apt install k2ools
```

On Fedora, RHEL and openSUSE:

```sh
sudo curl -fsSLo /etc/yum.repos.d/k2ools.repo https://k2ools.soft2.ai/k2ools.repo
sudo dnf install k2ools
```

Or download the archive for Linux, macOS or Windows from the
[latest release](https://github.com/Soft2-Labs/k2ools/releases/latest): it holds `k2ools` and the
tools' executables; unpack it and put them on your `PATH` (or run `k2ools` from where they are).

## Use

```sh
k2ools                        # the menu, on your kubeconfig's current context
k2ools --context staging      # another context
```

k2ools takes no query: everything is chosen in the menu. It uses your kubeconfig like kubectl
(`--context`, `--kubeconfig`, `$KUBECONFIG`) and hands the same connection to the tools.

| Level | Lists | `enter` opens |
| --- | --- | --- |
| cluster | namespaces | the namespace |
| namespace | deployments, statefulsets, then the pods neither owns | the workload, or the pod |
| workload | its pods | the pod |
| pod | the tools | the tool on the pod |

| Key | |
| --- | --- |
| `↑` `↓` `pgup` `pgdn` `home` `end` | move |
| `enter`, `→` | open |
| `←`, `esc`, `backspace` | back |
| `/` | filter by name; `enter` opens the row, `esc` clears |
| `l` | logs: [unklog](https://github.com/Soft2-Labs/unklog) on the pod or workload under the cursor |
| `d` | network: [kdiag](https://github.com/Soft2-Labs/kdiag) on the pod or workload, or, on a namespace, from a temporary pod in it |
| `f` | files: [file2pod](https://github.com/Soft2-Labs/file2pod), your files beside the pod's (a workload's: one of its pods) |
| `q` | quit |

The lists stay live: statuses, ready counts and new pods show up as they change.

## How the tools are found

k2ools runs each tool from the first of:

1. the directory of the `k2ools` executable (the release archives and the krew plugin put them there),
2. k2ools' own npm dependencies (`npm install -g k2ools`, which also adds their commands),
3. the `PATH`: `unklog`, `kdiag`, `file2pod`, or their krew plugins `kubectl-unklog`, …
   (the .deb and .rpm packages install them in `/usr/bin`).

A tool that isn't found gets a line saying how to install it.

The archives and the package repositories take the tools from their latest releases when k2ools is
released. Running the CI workflow by hand with *refresh* rebuilds them for the tools' newest releases
without a new k2ools version.

## Permissions

| | RBAC |
| --- | --- |
| the namespaces list | `list` and `watch` namespaces (optional: without it, k2ools shows your context's namespace) |
| a namespace | `list` and `watch` deployments, statefulsets and pods |

The tools need their own permissions; see their READMEs.

## Development

```sh
npm install
npm test
npm run build && node dist/cli.js
```

k2ools shares its Kubernetes connection and live lists with the tools through
[k2ools-commons](https://github.com/Soft2-Labs/k2ools-commons). Commit messages follow
[Conventional Commits](https://www.conventionalcommits.org); releases are made by release-please.

## License

Apache-2.0
