const path = process.argv[2];
const url = process.argv[3];
const port = parseInt(process.argv[4] || '9222', 10);
const titleMatch = process.argv[5];
const CDP = require('chrome-remote-interface');

(async () => {
  const client = await CDP({ port });
  const { Page, Runtime } = client;
  await Page.enable(); await Runtime.enable();
  await Page.navigate({ url });
  await Page.loadEventFired();
  await new Promise(r => setTimeout(r, 14000));

  if (titleMatch) {
    await Runtime.evaluate({
      expression: `(() => {
        const cells = document.querySelectorAll('.slot-cell');
        const target = ${JSON.stringify(titleMatch)};
        for (const c of cells) {
          const t = c.querySelector('.m-card-hd-title');
          if (t && t.textContent.trim() === target) {
            const r = c.getBoundingClientRect();
            c.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true, clientX: r.left + r.width/2, clientY: r.top + r.height/2 }));
            return 'triggered';
          }
        }
        return 'not found';
      })()`,
      returnByValue: true,
    });
    await new Promise(r => setTimeout(r, 2000));
  }

  const { data } = await Page.captureScreenshot({ format: 'png' });
  require('fs').writeFileSync(path, Buffer.from(data, 'base64'));
  console.log('saved', path);
  await client.close();
})().catch(e => { console.error('ERR', e); process.exit(1); });
