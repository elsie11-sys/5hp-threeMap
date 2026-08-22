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
    console.log('hover dispatched');
    await new Promise(r => setTimeout(r, 500));
  }

  // 详细诊断 modal
  const r = await Runtime.evaluate({
    expression: `(() => {
      const out = {};
      out.body = document.querySelectorAll('.zoom-overlay').length;
      out.zoomOverlay = Array.from(document.querySelectorAll('.zoom-overlay')).map(el => ({
        display: getComputedStyle(el).display,
        visibility: getComputedStyle(el).visibility,
        opacity: getComputedStyle(el).opacity,
        zIndex: getComputedStyle(el).zIndex,
        rect: el.getBoundingClientRect(),
        inDOM: el.isConnected,
      }));
      out.zoomCard = Array.from(document.querySelectorAll('.zoom-card')).map(el => ({
        w: el.offsetWidth, h: el.offsetHeight,
        rect: el.getBoundingClientRect(),
        inner: el.innerHTML.substring(0, 200),
      }));
      out.bodyChildren = document.body.children.length;
      out.slotCellCount = document.querySelectorAll('.slot-cell').length;
      out.slotCellInnerDisplay = Array.from(document.querySelectorAll('.slot-cell-inner')).map(el => ({
        title: el.closest('.slot-cell')?.querySelector('.m-card-hd-title')?.textContent?.trim() || '?',
        display: getComputedStyle(el).display,
        vshow: el.style.display === 'none' ? 'hidden-by-vshow' : 'visible',
      }));
      out.consoleErrors = window.__errors || 'not captured';
      return out;
    })()`,
    returnByValue: true,
  });
  console.log('=== modal state ===');
  console.log(JSON.stringify(r.result.value, null, 2));

  const { data } = await Page.captureScreenshot({ format: 'png' });
  require('fs').writeFileSync(path, Buffer.from(data, 'base64'));
  console.log('saved', path);
  await client.close();
})().catch(e => { console.error('ERR', e); process.exit(1); });
