/**
 * 给 6 个图表组件加 fillParent 支持
 * 1. 在 defineProps 中加 fillParent: { type: Boolean, default: false }
 * 2. 把 const cardWidth = 420 / const cardHeight = 275
 *    改成 const cardWidth = computed(() => props.fillParent ? "100%" : 420)
 * 3. 同时 import computed
 */
const fs = require("fs")
const path = require("path")

const FILES = [
  "MyopiaTrendChart.vue",
  "RegionalMyopiaRate.vue",
  "VisionPopulationDist.vue",
  "StageMyopiaRate.vue",
  "VisionDataList.vue",
  "SchoolStyleShowcase.vue",
]

const BASE = path.join(__dirname, "..", "src", "views", "gdMap", "components")

for (const f of FILES) {
  const fp = path.join(BASE, f)
  let s = fs.readFileSync(fp, "utf-8")
  const before = s

  // 1) 加 computed import（如果还没 import { ref, computed }）
  if (!/from "vue"[^;]*\bcomputed\b/.test(s)) {
    // 在 from "vue" 这行加入 computed
    s = s.replace(
      /(import\s*\{[^}]*?)\b(ref|reactive)\b([^}]*?)\}\s*from\s*"vue"/,
      (m, a, b, c) => {
        if (/computed/.test(a + c)) return m
        return `import { ${[a, b, c].join("").replace(/^\s*,|,\s*$/g, "").trim()}, computed } from "vue"`
      }
    )
    // 兜底:若没匹配到 from "vue"，插入一条新的
    if (!/from "vue"[^;]*\bcomputed\b/.test(s)) {
      s = s.replace(
        /import\s*\{\s*ref\s*\}\s*from\s*"vue"/,
        'import { ref, computed } from "vue"'
      )
    }
  }

  // 2) 在 defineProps 里加 fillParent
  if (!/fillParent/.test(s)) {
    s = s.replace(
      /(defineProps\s*\(\s*\{[\s\S]*?)\}\s*\)/,
      (m, body) => {
        // 找最后一个 prop
        return m.replace(/(\s*)\}\s*\)/, `$1  fillParent: { type: Boolean, default: false },
}`)
      }
    )
  }

  // 3) 替换 const cardWidth = 420 / cardHeight = 275 → computed
  s = s.replace(
    /const\s+cardWidth\s*=\s*(\d+)\s*;?/,
    `const cardWidth = computed(() => props.fillParent ? "100%" : $1)`
  )
  s = s.replace(
    /const\s+cardHeight\s*=\s*(\d+)\s*;?/,
    `const cardHeight = computed(() => props.fillParent ? "100%" : $1)`
  )

  // 4) 确保 m-card 接受 fillParent
  s = s.replace(
    /<m-card(\s+:[^>]*?)?(\s+:[^>]*?)?\s*>/,
    (m) => {
      if (/<m-card[^>]*fill-parent/i.test(m)) return m
      return m.replace(/<m-card/, '<m-card :fill-parent="fillParent"')
    }
  )

  if (s !== before) {
    fs.writeFileSync(fp, s, "utf-8")
    console.log("[ok]", f)
  } else {
    console.log("[skip]", f)
  }
}
console.log("done")
