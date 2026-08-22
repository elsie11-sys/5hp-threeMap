const fs = require('fs')
const path = require('path')
const fp = path.join(__dirname, '..', 'src', 'components', 'mCard', 'index.vue')
let s = fs.readFileSync(fp, 'utf-8')

// 替换 m-card 内部 SVG 路径/viewBox 中用 ${width} ${height} 当数字用的位置
// 注意:不要替换最外层 <svg :width="width" :height="height"> 的 :width/:height 绑定
// 策略: 在 SVG 内部把 0 0 ${width} 36 / 0 0 ${width} ${height} / `M10 ... H${width} ...` 替换

// 1) viewBox
s = s.replace(/`0 0 \$\{width\} 36`/g, '`0 0 ${numericWidth} 36`')
s = s.replace(/`0 0 \$\{width\} \$\{height\}`/g, '`0 0 ${numericWidth} ${numericHeight}`')

// 2) 路径中 M${width} 10.5 / H${width} 等
s = s.replace(/\$\{width\}(?=[^A-Za-z0-9_])/g, '${numericWidth}')
s = s.replace(/\$\{width\}Z/g, '${numericWidth}Z')
s = s.replace(/\$\{width \+ 1\}/g, '${numericWidth + 1}')
s = s.replace(/\$\{width - 1\}/g, '${numericWidth - 1}')

// 3) 计算属性中 props.height 引用 - 替换为 numericHeight
//    但 calcWidthHeightStyle 已经处理了,所以 viewBox/路径中需要换

fs.writeFileSync(fp, s, 'utf-8')
console.log('done')
