// The dev server and `vite preview` must both proxy the realm API, or online accounts cannot work.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

test('vite dev and preview servers proxy /api and /ws to the realm server', async () => {
  const { default: factory } = await import(pathToFileURL(path.join(__dirname, '..', 'vite.config.js')).href);
  const config = factory({ mode: 'test' });
  for (const section of [ config.server, config.preview ]) {
    assert.ok(section.proxy['/api'], 'missing /api proxy');
    assert.equal(section.proxy['/ws'].ws, true);
  }
});
