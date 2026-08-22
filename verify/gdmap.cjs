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
  console.log('waiting 16s for map animation...');
  await new Promise(r => setTimeout(r, 16000));

  if (titleMatch) {
    const r0 = await Runtime.evaluate({
      expression: `(() => {
        const cells = document.querySelectorAll('.slot-cell');
        const target = ${JSON.stringify(titleMatch)};
        const titles = Array.from(cells).map(c => c.querySelector('.m-card-hd-title')?.textContent?.trim());
        let hit = null;
        for (const c of cells) {
          const t = c.querySelector('.m-card-hd-title');
          if (t && t.textContent.trim() === target) { hit = c; break; }
        }
        if (!hit) return { titles, hit: null };
        const r = hit.getBoundingClientRect();
        hit.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true, clientX: r.left + r.width/2, clientY: r.top + r.height/2 }));
        return { titles, hit: target };
      })()`,
      returnByValue: true,
    });
    console.log('hover:', JSON.stringify(r0.result.value));
    await new Promise(r => setTimeout(r, 2000));
  }

  const r1 = await Runtime.evaluate({
    expression: `(() => {
      const out = {};
      // 每个 slot 的 m-card 大小 + 是否有 canvas
      document.querySelectorAll('.slot-cell').forEach(c => {
        const t = c.querySelector('.m-card-hd-title')?.textContent?.trim() || '?';
        const m = c.querySelector('.m-card');
        const inner = c.querySelector('.m-card-bd-content > *');
        const canvas = c.querySelector('canvas');
        out[t] = {
          mcard: m ? { w: m.offsetWidth, h: m.offsetHeight, inline: m.getAttribute('style') } : null,
          bdContent: (() => { const b = c.querySelector('.m-card-bd-content'); return b ? { w: b.offsetWidth, h: b.offsetHeight, child: b.firstElementChild?.tagName, childSize: b.firstElementClientRect || null } : null; })(),
          hasCanvas: !!canvas,
          canvasSize: canvas ? { w: canvas.width, h: canvas.height, cssW: canvas.offsetWidth, cssH: canvas.offsetHeight } : null,
        };
      });
      return out;
    })()`,
    returnByValue: true,
  });
  console.log('=== state ===');
  console.log(JSON.stringify(r1.result.value, null, 2));

  const { data } = await Page.captureScreenshot({ format: 'png' });
  require('fs').writeFileSync(path, Buffer.from(data, 'base64'));
  console.log('saved', path);
  await client.close();
})().catch(e => { console.error('ERR', e); process.exit(1); });
