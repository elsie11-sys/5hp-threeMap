const path = process.argv[2];
const url = process.argv[3];
const hover = process.argv[4]; // "rightTop" or null
const CDP = require('chrome-remote-interface');

(async () => {
  const client = await CDP({ port: 9222 });
  const { Page, Runtime } = client;
  await Page.enable(); await Runtime.enable();
  await Page.navigate({ url });
  await Page.loadEventFired();
  // wait for the 3D map animation
  console.log('waiting 14s for map animation...');
  await new Promise(r => setTimeout(r, 14000));

  if (hover) {
    console.log('hovering on', hover);
    const r1 = await Runtime.evaluate({
      expression: `(() => {
        const target = document.querySelector('.slot-cell .slot-cell-inner > *');
        // pick the slot that is at the given position
        const cells = Array.from(document.querySelectorAll('.slot-cell'));
        const pickIdx = ${JSON.stringify(hover)} === 'rightTop' ? 0 : (${JSON.stringify(hover)} === 'rightMid' ? 1 : (${JSON.stringify(hover)} === 'rightBot' ? 2 : (${JSON.stringify(hover)} === 'leftTop' ? 3 : (${JSON.stringify(hover)} === 'leftMid' ? 4 : (${JSON.stringify(hover)} === 'leftBot' ? 5 : -1)))));
        // Actually we need to map hover to a specific slot-cell
        // We can use the order in DOM: rightSlots first (rightTop, rightMid, rightBot), then leftSlots (leftTop, leftMid, leftBot)
        const order = ['rightTop', 'rightMid', 'rightBot', 'leftTop', 'leftMid', 'leftBot'];
        const targetHover = ${JSON.stringify(hover)};
        let hit = null;
        cells.forEach(c => {
          // read hoveredSlot by triggering mouseenter and reading v-if .zoom-overlay
        });
        // simpler: trigger mouseenter on each cell and check which .zoom-card-title shows
        // but easier: just trigger on the matching label
        const titleMap = {
          rightTop: '各教育阶段近视率', // fallback default in DashboardFrame (for default 全国总览 page)
          // for district page, rightTop is 试点学校调控前后对比
        };
        // We can read each cell's content title from its m-card-hd-title
        const list = cells.map(c => {
          const t = c.querySelector('.m-card-hd-title');
          return { el: c, title: t ? t.textContent.trim() : '' };
        });
        // find the one whose title contains the hover key or matches expected
        const key = ${JSON.stringify(hover)};
        const map = {
          rightTop: ['试点学校调控前后对比', '各教育阶段近视率'],
          rightMid: ['视力数据列表', '视力'],
          rightBot: ['驻校风采展示'],
          leftTop:  ['各教育阶段近视率对比趋势'],
          leftMid:  ['区域近视率', '近视率'],
          leftBot:  ['视力人群分档', '调控效果'],
        };
        const keys = map[key] || [];
        for (const item of list) {
          if (keys.some(k => item.title.includes(k))) { hit = item.el; break; }
        }
        if (!hit && list.length > 0) hit = list[0].el;
        if (hit) {
          const r = hit.getBoundingClientRect();
          hit.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true, clientX: r.left + r.width/2, clientY: r.top + r.height/2 }));
          return 'hovered: ' + (hit.querySelector('.m-card-hd-title')?.textContent?.trim() || '?');
        }
        return 'no target (cells=' + cells.length + ')';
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
