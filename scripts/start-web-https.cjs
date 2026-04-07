#!/usr/bin/env node

const fs = require('fs');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');
const mkcert = require('@mkcert/node');

const projectRoot = path.resolve(__dirname, '..');
const defaultWebPort = 8081;
const defaultHttpsPort = 8443;
const httpsDir = path.join(projectRoot, '.web-https');
const httpsCertPath = path.join(httpsDir, 'localhost.pem');
const httpsKeyPath = path.join(httpsDir, 'localhost-key.pem');

function waitForFreePort(preferredPort) {
  return new Promise((resolve, reject) => {
    const port = preferredPort > 0 ? preferredPort : 0;
    const server = net.createServer();
    server.unref();

    server.once('error', () => {
      if (port === 0) {
        reject(new Error('Unable to reserve a free port'));
        return;
      }

      const fallbackServer = net.createServer();
      fallbackServer.unref();
      fallbackServer.listen(0, '127.0.0.1', () => {
        const address = fallbackServer.address();
        const freePort = typeof address === 'object' && address ? address.port : 0;
        fallbackServer.close(() => resolve(freePort));
      });
    });

    server.listen(port, '127.0.0.1', () => {
      const address = server.address();
      const freePort = typeof address === 'object' && address ? address.port : port;
      server.close(() => resolve(freePort));
    });
  });
}

function ensureTrustedCertificates() {
  if (fs.existsSync(httpsCertPath) && fs.existsSync(httpsKeyPath)) {
    return;
  }

  fs.mkdirSync(httpsDir, { recursive: true });

  console.log('Generating trusted localhost certificates...');
  mkcert.generateSync({
    hosts: ['localhost', '127.0.0.1', '::1'],
    certFile: httpsCertPath,
    keyFile: httpsKeyPath,
    trustStores: ['nss'],
    install: false,
  });
}

async function main() {
  const webPort = await waitForFreePort(
    Number(process.env.WEB_PORT || process.env.RCT_METRO_PORT || defaultWebPort),
  );
  const httpsPort = await waitForFreePort(Number(process.env.WEB_HTTPS_PORT || defaultHttpsPort));
  ensureTrustedCertificates();
  const secureUrl = `https://localhost:${httpsPort}`;

  const expoEnv = {
    ...process.env,
    BROWSER: 'none',
    RCT_METRO_PORT: String(webPort),
  };

  const proxyArgs = ['--source', String(httpsPort), '--target', String(webPort)];
  proxyArgs.push('--key', httpsKeyPath, '--cert', httpsCertPath);

  const expo = spawn('expo', ['start', '--web'], {
    cwd: projectRoot,
    env: expoEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const proxy = spawn('local-ssl-proxy', proxyArgs, {
    cwd: projectRoot,
    env: process.env,
    stdio: ['ignore', 'ignore', 'inherit'],
  });

  let shuttingDown = false;
  const stop = (code = 0) => {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    expo.kill('SIGINT');
    proxy.kill('SIGINT');

    if (code !== 0) {
      process.exitCode = code;
    }
  };

  expo.on('exit', (code, signal) => {
    if (signal || code !== 0) {
      stop(typeof code === 'number' ? code : 1);
    } else {
      stop(0);
    }
  });

  proxy.on('exit', (code, signal) => {
    if (signal || code !== 0) {
      stop(typeof code === 'number' ? code : 1);
    }
  });

  const rewriteExpoOutput = (chunk) =>
    chunk
      .toString()
      .replace(
        new RegExp(`Web:\\s+http://(?:localhost|127\\.0\\.0\\.1):${webPort}`, 'g'),
        `Web: ${secureUrl}`,
      )
      .replace(
        new RegExp(`http://(?:localhost|127\\.0\\.0\\.1):${webPort}`, 'g'),
        secureUrl,
      );

  expo.stdout.setEncoding('utf8');
  expo.stderr.setEncoding('utf8');
  expo.stdout.on('data', (chunk) => {
    process.stdout.write(rewriteExpoOutput(chunk));
  });
  expo.stderr.on('data', (chunk) => {
    process.stderr.write(rewriteExpoOutput(chunk));
  });

  process.on('SIGINT', () => stop(0));
  process.on('SIGTERM', () => stop(0));

  console.log('');
  console.log(`Open ${secureUrl} for the secure web session.`);
  console.log('Expo is running in the background with browser auto-open disabled.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
