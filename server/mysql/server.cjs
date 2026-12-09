#!/usr/bin/env node
'use strict';

const mysql = require('mysql2/promise');
const { createApiServer } = require('./api.cjs');
const { createRepository } = require('./repository.cjs');

async function start() {
  const pool = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    database: process.env.DB_NAME || 'aelmoor',
    user: process.env.DB_USER || 'aelmoor',
    password: process.env.DB_PASSWORD || '',
    connectionLimit: Number(process.env.DB_POOL_SIZE || 10),
    waitForConnections: true,
    queueLimit: 0,
    ...(process.env.DB_SSL === '1' ? { ssl: { rejectUnauthorized: true } } : {
      allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === '1',
    }),
  });
  const repository = createRepository(pool);
  await repository.migrate();

  const app = createApiServer({
    repository,
    realmName: process.env.REALM || 'AELMOOR REALM',
    clientDir: process.env.GBQ_CLIENT_DIR || undefined,
    allowedOrigins: (process.env.ALLOWED_ORIGINS || '').split(',').map(origin => origin.trim()).filter(Boolean),
    // same switches as the Node realm server: trust X-Forwarded-For behind a proxy, and the hosted region
    trustProxy: process.env.GBQ_TRUST_PROXY === '1',
    regionId: process.env.GBQ_REGION_ID || 'north-america',
    worldSecret: process.env.GBQ_WORLD_SECRET || '',
  });
  const port = Number(process.env.PORT || 8787);
  const host = process.env.HOST || '0.0.0.0';
  const address = await app.listen(port, host);
  console.info(`Lanterns of Aelmoor MySQL backend listening on ${typeof address === 'object' ? `${address.address}:${address.port}` : address}`);

  let stopping = false;
  const stop = async signal => {
    if (stopping) return;
    stopping = true;
    console.info(`Stopping MySQL backend (${signal}).`);
    try {
      await app.close();
      process.exitCode = 0;
    } catch (error) {
      console.error('Backend shutdown failed:', error);
      process.exitCode = 1;
    }
  };
  process.once('SIGINT', () => void stop('SIGINT'));
  process.once('SIGTERM', () => void stop('SIGTERM'));
}

if (require.main === module) {
  start().catch(error => {
    console.error('Could not start the MySQL backend:', error);
    process.exitCode = 1;
  });
}

module.exports = { start };
