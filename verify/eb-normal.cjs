const path = process.argv[2];
const url = process.argv[3];
const port = parseInt(process.argv[4] || '9222', 10);
const CDP = require('chrome-remote-interface');

(async () => {
  const client = await CDP({ port });
  const { Page, Runtime } = client;
  await Page.enable(); await Runtime.enable();
  await Page.navigate({ url });
  await Page.loadEventFired();
  await new Promise(r => setTimeout(r, 12000));
  // 等待动态切换一次（3000ms）
  await new Promise(r => setTimeout(r, 4000));
  const { data } = await Page.captureScreenshot({ format: 'png' });
  require('fs').writeFileSync(path, Buffer.from(data, 'base64'));
  console.log('saved', path);
  await client.close();
})().catch(e => { console.error('ERR', e); process.exit(1); });
