const path = process.argv[2];
const url = process.argv[3];
const titleMatch = process.argv[4];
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
        return { titles, hit: target, rect: r };
      })()`,
      returnByValue: true,
    });
    console.log('hover attempt:', JSON.stringify(r0.result.value));
    await new Promise(r => setTimeout(r, 2000));
  }

  // 诊断:打印 .zoom-card-body 内直接子元素、.m-card 的实际尺寸和 inline style
  const r1 = await Runtime.evaluate({
    expression: `(() => {
      const out = [];
      const body = document.querySelector('.zoom-card-body');
      if (!body) return { error: 'no .zoom-card-body' };
      const cs = getComputedStyle(body);
      out.push({ tag: 'body', w: body.offsetWidth, h: body.offsetHeight, display: cs.display, flex: cs.flex, rect: body.getBoundingClientRect() });
      // children
      const kids = Array.from(body.children);
      for (const k of kids) {
        const csk = getComputedStyle(k);
        out.push({ tag: 'kid', className: k.className, w: k.offsetWidth, h: k.offsetHeight, display: csk.display, inline: k.getAttribute('style'), rect: k.getBoundingClientRect() });
        // m-card 内部
        const mCard = k.classList.contains('m-card') ? k : k.querySelector('.m-card');
        if (mCard) {
          const csm = getComputedStyle(mCard);
          out.push({ tag: 'm-card', w: mCard.offsetWidth, h: mCard.offsetHeight, display: csm.display, position: csm.position, inline: mCard.getAttribute('style'), rect: mCard.getBoundingClientRect() });
          // m-card-bd
          const bd = mCard.querySelector('.m-card-bd');
          if (bd) {
            const csb = getComputedStyle(bd);
            out.push({ tag: 'm-card-bd', w: bd.offsetWidth, h: bd.offsetHeight, position: csb.position, inset: csb.inset, inline: bd.getAttribute('style'), rect: bd.getBoundingClientRect() });
          }
          // m-card-bd-content
          const bdc = mCard.querySelector('.m-card-bd-content');
          if (bdc) {
            const csbc = getComputedStyle(bdc);
            out.push({ tag: 'm-card-bd-content', w: bdc.offsetWidth, h: bdc.offsetHeight, position: csbc.position, top: csbc.top, rect: bdc.getBoundingClientRect() });
          }
        }
      }
      return out;
    })()`,
    returnByValue: true,
  });
  console.log('=== DOM DIAG ===');
  console.log(JSON.stringify(r1.result.value, null, 2));

  const { data } = await Page.captureScreenshot({ format: 'png' });
  require('fs').writeFileSync(path, Buffer.from(data, 'base64'));
  console.log('saved', path, 'size=', require('fs').statSync(path).size);
  await client.close();
})().catch(e => { console.error('ERR', e); process.exit(1); });
