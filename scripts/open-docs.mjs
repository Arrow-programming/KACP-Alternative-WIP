import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const file = resolve('docs-api', 'index.html');
const [command, args] =
  process.platform === 'win32' ? ['cmd', ['/c', 'start', '', file]]
  : process.platform === 'darwin' ? ['open', [file]]
  : ['xdg-open', [file]];

spawn(command, args, { stdio: 'ignore' })
  .on('error', () => console.log(`Open this file in your browser: ${file}`));
