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
  console.log('waiting 14s...');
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

  const r = await Runtime.evaluate({
    expression: `(() => {
      const out = {};
      const zc = document.querySelector('.zoom-card');
      out.zoomCard = zc ? { w: zc.offsetWidth, h: zc.offsetHeight } : null;
      const zcb = document.querySelector('.zoom-card-body');
      out.zoomCardBody = zcb ? { w: zcb.offsetWidth, h: zcb.offsetHeight } : null;
      const cb = document.querySelector('.zoom-card-body .chart-box');
      out.chartBox = cb ? { w: cb.offsetWidth, h: cb.offsetHeight, display: getComputedStyle(cb).display, height: getComputedStyle(cb).height } : null;
      const mc = cb && cb.querySelector('.m-card');
      out.mcard = mc ? { w: mc.offsetWidth, h: mc.offsetHeight, inline: mc.getAttribute('style') } : null;
      const bd = mc && mc.querySelector('.m-card-bd');
      out.mcardBd = bd ? { w: bd.offsetWidth, h: bd.offsetHeight, inline: bd.getAttribute('style') } : null;
      const bdc = mc && mc.querySelector('.m-card-bd-content');
      out.mcardBdContent = bdc ? { w: bdc.offsetWidth, h: bdc.offsetHeight, child: bdc.firstElementChild?.className, childRect: bdc.firstElementChild?.getBoundingClientRect() } : null;
      const eb = bdc && bdc.querySelector('.eb-wrap');
      out.ebWrap = eb ? { w: eb.offsetWidth, h: eb.offsetHeight, display: getComputedStyle(eb).display, height: getComputedStyle(eb).height } : null;
      const ebl = eb && eb.querySelector('.eb-left');
      out.ebLeft = ebl ? { w: ebl.offsetWidth, h: ebl.offsetHeight, height: getComputedStyle(ebl).height } : null;
      const ebr = eb && eb.querySelector('.eb-right');
      out.ebRight = ebr ? { w: ebr.offsetWidth, h: ebr.offsetHeight } : null;
      return out;
    })()`,
    returnByValue: true,
  });
  console.log('=== DOM state ===');
  console.log(JSON.stringify(r.result.value, null, 2));

  const { data } = await Page.captureScreenshot({ format: 'png' });
  require('fs').writeFileSync(path, Buffer.from(data, 'base64'));
  console.log('saved', path);
  await client.close();
})().catch(e => { console.error('ERR', e); process.exit(1); });
