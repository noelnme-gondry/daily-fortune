import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

test('개발 서버는 쿼리가 붙은 홈을 열어도 프로젝트 밖을 감시하지 않는다', async () => {
  const server = await createServer({ logLevel: 'silent', server: { host: '127.0.0.1', port: 0, hmr: false }, optimizeDeps: { noDiscovery: true } });
  const outside = [], root = server.config.root;
  const add = server.watcher.add.bind(server.watcher);
  server.watcher.add = files => {
    const out = [files].flat().filter(file => !String(file).startsWith(root));
    outside.push(...out);
    return out.length ? server.watcher : add(files);
  };
  try {
    await server.listen();
    const { port } = server.httpServer.address();
    for (const path of ['/?utm_source=test', '/en/?utm_source=test', '/tti/today/ox/?from=home']) {
      const response = await fetch(`http://127.0.0.1:${port}${path}`);
      assert.equal(response.status, 200);
      assert.match(await response.text(), /<\/html>/);
    }
    assert.deepEqual(outside, []);
  } finally {
    await server.close();
  }
});
