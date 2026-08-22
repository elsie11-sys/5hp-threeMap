const fs = require('fs')
const path = require('path')
const FILES = ['StageMyopiaRate.vue','VisionDataList.vue','SchoolStyleShowcase.vue']
const BASE = path.join(__dirname,'..','src','views','gdMap','components')

for (const f of FILES) {
  const fp = path.join(BASE, f)
  let s = fs.readFileSync(fp, 'utf-8')
  const before = s

  // 模式: "fillParent: { type: Boolean, default: false },\n  };\n\nconst"
  //   期望: "fillParent: { type: Boolean, default: false },\n  });\n\nconst"
  s = s.replace(
    /(fillParent:\s*\{\s*type:\s*Boolean,\s*default:\s*false\s*\}),\s*\n(\s*)\};\s*\n(\s*const)/,
    '$1,\n$2});\n\n$3'
  )

  if (s !== before) {
    fs.writeFileSync(fp, s, 'utf-8')
    console.log('ok', f)
  } else {
    console.log('skip', f)
  }
}
