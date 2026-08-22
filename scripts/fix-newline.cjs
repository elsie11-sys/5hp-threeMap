const fs = require('fs')
const path = require('path')
const FILES = ['MyopiaTrendChart.vue','RegionalMyopiaRate.vue','VisionPopulationDist.vue','StageMyopiaRate.vue','VisionDataList.vue','SchoolStyleShowcase.vue']
const BASE = path.join(__dirname,'..','src','views','gdMap','components')
for (const f of FILES) {
  const fp = path.join(BASE, f)
  let s = fs.readFileSync(fp, 'utf-8')
  // 修复被合并的两行: 420)const cardHeight
  s = s.replace(/(\"100%\" : \d+)\)(const cardHeight)/g, '$1)\n$2')
  fs.writeFileSync(fp, s, 'utf-8')
  console.log('ok', f)
}
