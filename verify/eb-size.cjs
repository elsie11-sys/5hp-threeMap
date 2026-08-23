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

  const r = await Runtime.evaluate({
    expression: `(() => {
      const out = {};
      // 先排查 zoom 弹窗是否存在
      const zo = document.querySelector('.zoom-overlay');
      out.zoomOverlay = zo ? { w: zo.offsetWidth, h: zo.offsetHeight, display: getComputedStyle(zo).display } : null;
      const zc = document.querySelector('.zoom-card');
      out.zoomCard2 = zc ? { w: zc.offsetWidth, h: zc.offsetHeight } : null;
      out.hoveredSlot = document.querySelectorAll('.slot-cell.is-hovered').length;
      out.ebWrapCount = document.querySelectorAll('.eb-wrap').length;
      const allEb = document.querySelectorAll('.eb-wrap');
      out.allEbInfo = Array.from(allEb).map((e, i) => ({ i, w: e.offsetWidth, h: e.offsetHeight, parent: e.closest('.zoom-card') ? 'zoom' : (e.closest('.slot-cell') ? 'cell' : 'other') }));
      const eb = document.querySelector('.zoom-card .eb-wrap') || document.querySelector('.eb-wrap');
      out.ebWrap = eb ? { w: eb.offsetWidth, h: eb.offsetHeight, parent: eb.closest('.zoom-card') ? 'zoom' : 'cell' } : null;
      const ebl = eb && eb.querySelector('.eb-left');
      out.ebLeft = ebl ? { w: ebl.offsetWidth, h: ebl.offsetHeight, cs: { padding: getComputedStyle(ebl).padding, gap: getComputedStyle(ebl).gap, display: getComputedStyle(ebl).display } } : null;
      const eba = ebl && ebl.querySelector('.eb-avatar');
      out.ebAvatar = eba ? { w: eba.offsetWidth, h: eba.offsetHeight, cs: { flex: getComputedStyle(eba).flex, display: getComputedStyle(eba).display, justifyContent: getComputedStyle(eba).justifyContent } } : null;
      const ebs = eba && eba.querySelector('.eb-avatar-shield');
      out.ebShield = ebs ? { w: ebs.offsetWidth, h: ebs.offsetHeight, cs: { width: getComputedStyle(ebs).width, height: getComputedStyle(ebs).height, aspectRatio: getComputedStyle(ebs).aspectRatio, maxWidth: getComputedStyle(ebs).maxWidth, clipPath: getComputedStyle(ebs).clipPath } } : null;
      const ebf = ebs && ebs.querySelector('.eb-avatar-face');
      out.ebFace = ebf ? { w: ebf.offsetWidth, h: ebf.offsetHeight, cs: { width: getComputedStyle(ebf).width, height: getComputedStyle(ebf).height } } : null;
      const svg = ebf && ebf.querySelector('svg');
      out.ebSvg = svg ? { w: svg.getBoundingClientRect().width, h: svg.getBoundingClientRect().height, vb: svg.getAttribute('viewBox') } : null;
      const ebr = eba && eba.querySelector('.eb-avatar-ring');
      out.ebRing = ebr ? { w: ebr.offsetWidth, h: ebr.offsetHeight } : null;
      const ebi = ebl && ebl.querySelector('.eb-info');
      out.ebInfo = ebi ? { h: ebi.offsetHeight } : null;
      const ebd = ebl && ebl.querySelector('.eb-dots');
      out.ebDots = ebd ? { h: ebd.offsetHeight } : null;
      return out;
    })()`,
    returnByValue: true,
  });
  console.log('=== eb sizes ===');
  console.log(JSON.stringify(r.result.value, null, 2));

  const { data } = await Page.captureScreenshot({ format: 'png' });
  require('fs').writeFileSync(path, Buffer.from(data, 'base64'));
  console.log('saved', path);
  await client.close();
})().catch(e => { console.error('ERR', e); process.exit(1); });
