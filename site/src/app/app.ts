import { Component, signal } from '@angular/core';
import pkg from '../../../package.json';

const repo = 'https://github.com/Soft2-Labs/k2ools';
const pages = 'https://k2ools.soft2.ai';

interface Install {
  id: string;
  label: string;
  note: string;
  /** Optional link at the end of the note. */
  link?: { text: string; href: string };
  command: string;
}

@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly version = pkg.version;
  protected readonly description = pkg.description;
  protected readonly repo = repo;

  protected readonly installs: Install[] = [
    {
      id: 'krew',
      label: 'krew',
      note: 'kubectl plugin, with the tools · Linux, macOS, Windows',
      command: ['kubectl krew index add soft2 https://github.com/Soft2-Labs/krew-index.git', 'kubectl krew install soft2/k2ools'].join('\n'),
    },
    { id: 'npm', label: 'npm', note: 'Needs Node.js 22 or newer', command: 'npm install -g k2ools' },
    {
      id: 'apt',
      label: 'apt',
      note: 'Debian, Ubuntu · the tools’ packages come with it',
      command: [
        'sudo install -d -m 0755 /etc/apt/keyrings',
        `curl -fsSL ${pages}/gpg.key | sudo gpg --dearmor -o /etc/apt/keyrings/k2ools.gpg`,
        `echo "deb [signed-by=/etc/apt/keyrings/k2ools.gpg] ${pages}/deb ./" | sudo tee /etc/apt/sources.list.d/k2ools.list`,
        'sudo apt update && sudo apt install k2ools',
      ].join('\n'),
    },
    {
      id: 'dnf',
      label: 'dnf',
      note: 'Fedora, RHEL, Rocky, AlmaLinux · the tools’ packages come with it',
      command: [`sudo curl -fsSLo /etc/yum.repos.d/k2ools.repo ${pages}/k2ools.repo`, 'sudo dnf install k2ools'].join(
        '\n',
      ),
    },
    {
      id: 'download',
      label: 'download',
      note: 'Linux, macOS · k2ools and the tools ·',
      link: { text: 'Windows and all files', href: `${repo}/releases/latest` },
      // Picks the archive for this system: linux or darwin, x64 or arm64.
      command: [
        `v=${pkg.version}; t=$(uname -s | tr A-Z a-z)-$(uname -m | sed 's/x86_64/x64/;s/aarch64/arm64/')`,
        `curl -fsSL ${repo}/releases/download/v$v/k2ools-$v-$t.tar.gz | tar -xz`,
        'sudo install k2ools-$v-$t/k2ools k2ools-$v-$t/unklog k2ools-$v-$t/kdiag k2ools-$v-$t/file2pod /usr/local/bin/',
      ].join('\n'),
    },
  ];

  protected readonly features = [
    { title: 'Three tools, one install', text: 'unklog for logs, kdiag for the network, file2pod for files: npm, krew, apt, dnf or one download.' },
    { title: 'Browse, don’t type', text: 'Namespaces, then deployments, statefulsets and pods, then a workload’s pods, live as they change.' },
    { title: 'Open and come back', text: 'l logs, d network, f files on what is under the cursor; quit the tool and you are where you were.' },
  ];

  protected readonly selected = signal(this.installs[0]);
  protected readonly copied = signal(false);
  private copyTimer?: ReturnType<typeof setTimeout>;

  protected select(install: Install): void {
    this.selected.set(install);
    this.copied.set(false);
  }

  protected async copy(): Promise<void> {
    await navigator.clipboard.writeText(this.selected().command);
    this.copied.set(true);
    clearTimeout(this.copyTimer);
    this.copyTimer = setTimeout(() => this.copied.set(false), 1600);
  }
}
