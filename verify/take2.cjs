const path = process.argv[2];
const url = process.argv[3];
const titleMatch = process.argv[4]; // exact substring match against m-card-hd-title
const CDP = require('chrome-remote-interface');

(async () => {
  const port = parseInt(process.argv[5] || '9222', 10);
  const client = await CDP({ port });
  const { Page, Runtime } = client;
  await Page.enable(); await Runtime.enable();
  await Page.navigate({ url });
  await Page.loadEventFired();
  console.log('waiting 14s for map animation...');
  await new Promise(r => setTimeout(r, 14000));

  if (titleMatch) {
    const r1 = await Runtime.evaluate({
      expression: `(() => {
        const cells = document.querySelectorAll('.slot-cell');
        const target = ${JSON.stringify(titleMatch)};
        let hit = null;
        for (const c of cells) {
          const t = c.querySelector('.m-card-hd-title');
          if (t && t.textContent.trim() === target) { hit = c; break; }
        }
        if (!hit) return 'NOT FOUND: ' + target + ' in [' + Array.from(cells).map(c => c.querySelector('.m-card-hd-title')?.textContent?.trim()).join(' | ') + ']';
        const r = hit.getBoundingClientRect();
        hit.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true, clientX: r.left + r.width/2, clientY: r.top + r.height/2 }));
        return 'hovered: ' + target;
      })()`,
      returnByValue: true,
    });
    console.log('hover result:', r1.result.value);
    await new Promise(r => setTimeout(r, 2000));
  }

  const { data } = await Page.captureScreenshot({ format: 'png' });
  require('fs').writeFileSync(path, Buffer.from(data, 'base64'));
  console.log('saved', path, 'size=', require('fs').statSync(path).size);
  await client.close();
})().catch(e => { console.error('ERR', e); process.exit(1); });
