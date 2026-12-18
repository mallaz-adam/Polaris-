import { spawn } from 'node:child_process';
import electron from 'electron';
import { createServer } from 'vite';

const server = await createServer();

try {
  await server.listen();
  server.printUrls();

  const desktop = spawn(electron, ['.'], {
    stdio: 'inherit',
    env: { ...process.env, POLARIS_DEV: '1' },
  });

  const stop = () => desktop.kill();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);

  try {
    process.exitCode = await new Promise((resolve, reject) => {
      desktop.once('error', reject);
      desktop.once('close', (code) => resolve(code ?? 1));
    });
  } finally {
    process.removeListener('SIGINT', stop);
    process.removeListener('SIGTERM', stop);
  }
} finally {
  await server.close();
}
