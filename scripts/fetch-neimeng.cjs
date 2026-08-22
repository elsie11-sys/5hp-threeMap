// 拉取内蒙古 12 盟市真实边界 GeoJSON，保存到 public/assets/json
const fs = require('fs')
const path = require('path')
const https = require('https')

const url = 'https://geo.datav.aliyun.com/areas_v3/bound/150000_full.json'
const outDir = path.join(__dirname, '..', 'public', 'assets', 'json')
const outFile = path.join(outDir, '内蒙古自治区.json')

if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true })

function fetchJson(u) {
  return new Promise((resolve, reject) => {
    const req = https.get(u, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      if (res.statusCode !== 200) {
        return reject(new Error('HTTP ' + res.statusCode))
      }
      let chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8')))
        } catch (e) { reject(e) }
      })
    })
    req.on('error', reject)
    req.setTimeout(30000, () => req.destroy(new Error('timeout')))
  })
}

;(async () => {
  console.log('[neimeng] 拉取', url)
  const data = await fetchJson(url)
  if (!data || !data.features || !data.features.length) {
    throw new Error('数据为空')
  }
  console.log('[neimeng] features:', data.features.length)
  // 打印每个 feature 的名字 + adcode，方便核对
  for (const f of data.features) {
    const p = f.properties || {}
    console.log(`  - ${p.name} (adcode=${p.adcode}) center=${JSON.stringify(p.center)} childrenNum=${p.childrenNum}`)
  }
  fs.writeFileSync(outFile, JSON.stringify(data), 'utf-8')
  const size = fs.statSync(outFile).size
  console.log(`[neimeng] 写入 ${outFile} (${(size / 1024).toFixed(1)} KB)`)
})().catch((e) => {
  console.error('[neimeng] 失败:', e.message)
  process.exit(1)
})
