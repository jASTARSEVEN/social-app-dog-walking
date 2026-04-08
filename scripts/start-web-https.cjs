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

function assertPortAvailable(port, label) {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();

    server.once('error', () => {
      reject(
        new Error(
          `${label} port ${port} is already in use. Stop the other process or change ${label === 'HTTPS' ? 'WEB_HTTPS_PORT' : 'WEB_PORT'} in your environment.`,
        ),
      );
    });

    server.listen(port, '127.0.0.1', () => {
      server.close(() => resolve(port));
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
  const webPort = Number(process.env.WEB_PORT || process.env.RCT_METRO_PORT || defaultWebPort);
  const httpsPort = Number(process.env.WEB_HTTPS_PORT || defaultHttpsPort);

  if (!(webPort > 0) || !(httpsPort > 0)) {
    throw new Error('WEB_PORT and WEB_HTTPS_PORT must be valid positive numbers.');
  }

  await assertPortAvailable(webPort, 'Web');
  await assertPortAvailable(httpsPort, 'HTTPS');
  ensureTrustedCertificates();
  const secureUrl = `https://localhost:${httpsPort}`;

  const expoEnv = {
    ...process.env,
    BROWSER: 'none',
    RCT_METRO_PORT: String(webPort),
  };

  const proxyArgs = ['--source', String(httpsPort), '--target', String(webPort)];
  proxyArgs.push('--key', httpsKeyPath, '--cert', httpsCertPath);

  const expo = spawn('expo', ['start', '--web', '--port', String(webPort)], {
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
