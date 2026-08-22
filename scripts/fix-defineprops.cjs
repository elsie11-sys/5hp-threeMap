const fs = require('fs')
const path = require('path')
const FILES = ['MyopiaTrendChart.vue','RegionalMyopiaRate.vue','VisionPopulationDist.vue','StageMyopiaRate.vue','VisionDataList.vue','SchoolStyleShowcase.vue']
const BASE = path.join(__dirname,'..','src','views','gdMap','components')

for (const f of FILES) {
  const fp = path.join(BASE, f)
  let s = fs.readFileSync(fp, 'utf-8')

  // 1) 修复 defineProps 的 "}" 后面漏掉 ")" 的情况:
  //    "... fillParent: { type: Boolean, default: false },\n}\nconst cardWidth"
  //    改为 "... fillParent: { type: Boolean, default: false },\n})"
  s = s.replace(
    /(fillParent:\s*\{\s*type:\s*Boolean,\s*default:\s*false\s*\},?\s*)\n(\s*)\n(\s*const\s+(cardWidth|current|stats|data|ref|props))/,
    '$1\n$2})\n\n$3'
  )
  // 兜底: 紧贴的 "\n}\nconst" 改成 "\n})\nconst"
  s = s.replace(
    /(fillParent:\s*\{\s*type:\s*Boolean,\s*default:\s*false\s*\})\s*\n\s*\}\s*\n(\s*const)/,
    '$1\n})\n\n$2'
  )

  // 2) 如果 defineProps 用了 defineProps({...}) 完整结构没破坏,就跳过
  fs.writeFileSync(fp, s, 'utf-8')
  console.log('ok', f)
}
