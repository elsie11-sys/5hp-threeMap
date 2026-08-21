/**
 * 省份健康数据(全国看板用)
 * 每个省份对应 5 个 tab(vision/oral/mental/weight/spine)的指标:
 *   - value: 数值
 *   - unit:  单位
 *   - level: 等级(正常/低度/中度/高度 等)
 *   - color: 等级对应颜色(与视力人群分档一致)
 *
 * 颜色规范(与 视力人群分档 统一):
 *   正常(青)  #30DCFF  - level 1
 *   低度(黄)  #FFD86F  - level 2
 *   中度(橙)  #FF9F4D  - level 3
 *   高度(红)  #FF5E5E  - level 4
 */

const LEVEL_COLORS = {
  正常: "#2BD49B",   // ✅ 用户要求:绿色
  低度: "#FFD86F",   // 黄色
  中度: "#FF9F4D",   // 橙色
  高度: "#FF5E5E",   // 红色
  健康: "#2BD49B",
  轻度: "#FFD86F",
  重度: "#FF5E5E",
}

const LEVEL_THRESHOLDS = {
  vision: [
    { max: 30, level: "正常", color: LEVEL_COLORS.正常 },
    { max: 50, level: "低度", color: LEVEL_COLORS.低度 },
    { max: 70, level: "中度", color: LEVEL_COLORS.中度 },
    { max: 999, level: "高度", color: LEVEL_COLORS.高度 },
  ],
  oral: [
    { max: 20, level: "正常", color: LEVEL_COLORS.正常 },
    { max: 35, level: "低度", color: LEVEL_COLORS.低度 },
    { max: 55, level: "中度", color: LEVEL_COLORS.中度 },
    { max: 999, level: "高度", color: LEVEL_COLORS.高度 },
  ],
  mental: [
    { max: 10, level: "正常", color: LEVEL_COLORS.正常 },
    { max: 18, level: "低度", color: LEVEL_COLORS.低度 },
    { max: 28, level: "中度", color: LEVEL_COLORS.中度 },
    { max: 999, level: "高度", color: LEVEL_COLORS.高度 },
  ],
  weight: [
    { max: 10, level: "正常", color: LEVEL_COLORS.正常 },
    { max: 18, level: "低度", color: LEVEL_COLORS.低度 },
    { max: 28, level: "中度", color: LEVEL_COLORS.中度 },
    { max: 999, level: "高度", color: LEVEL_COLORS.高度 },
  ],
  spine: [
    { max: 5, level: "正常", color: LEVEL_COLORS.正常 },
    { max: 12, level: "低度", color: LEVEL_COLORS.低度 },
    { max: 22, level: "中度", color: LEVEL_COLORS.中度 },
    { max: 999, level: "高度", color: LEVEL_COLORS.高度 },
  ],
}

// 根据数值和 tab 计算等级和颜色
export function getLevelByValue(tab, value) {
  const thresholds = LEVEL_THRESHOLDS[tab] || LEVEL_THRESHOLDS.vision
  for (const t of thresholds) {
    if (value < t.max) {
      return { level: t.level, color: t.color }
    }
  }
  const last = thresholds[thresholds.length - 1]
  return { level: last.level, color: last.color }
}

// 各省份 5 个 tab 的健康数据(value/level/color)
// ✅ 等级分布更分散,覆盖四档:
//   正常(< 30)  低度(30-50)  中度(50-70)  高度(>= 70)
export const PROVINCE_HEALTH = {
  // 正常(< 30%)
  "西藏自治区":       { vision: 24.8, oral: 18.5, mental:  8.7, weight:  6.8, spine:  2.6 },
  "青海省":           { vision: 27.5, oral: 20.8, mental:  9.4, weight:  7.6, spine:  3.1 },
  "贵州省":           { vision: 28.6, oral: 21.7, mental: 10.5, weight:  8.4, spine:  3.8 },

  // 低度(30-50%)
  "甘肃省":           { vision: 32.5, oral: 22.6, mental: 10.8, weight:  9.2, spine:  4.7 },
  "云南省":           { vision: 35.2, oral: 24.4, mental: 11.8, weight:  9.8, spine:  5.4 },
  "新疆维吾尔自治区": { vision: 38.8, oral: 26.5, mental: 12.6, weight: 10.7, spine:  5.3 },
  "黑龙江省":         { vision: 41.5, oral: 27.8, mental: 13.4, weight: 12.7, spine:  6.8 },
  "广西壮族自治区":   { vision: 42.7, oral: 28.2, mental: 13.9, weight: 12.5, spine:  7.1 },
  "内蒙古自治区":     { vision: 44.3, oral: 30.7, mental: 14.6, weight: 16.2, spine:  8.8 },
  "江西省":           { vision: 44.3, oral: 31.6, mental: 11.2, weight: 12.8, spine:  7.4 },
  "海南省":           { vision: 45.7, oral: 32.1, mental: 12.7, weight: 11.9, spine:  6.2 },
  "宁夏回族自治区":   { vision: 46.4, oral: 30.8, mental: 13.2, weight: 14.5, spine:  7.4 },
  "湖南省":           { vision: 47.9, oral: 29.7, mental: 14.1, weight: 11.5, spine:  7.2 },
  "湖北省":           { vision: 48.6, oral: 30.5, mental: 12.9, weight: 13.4, spine:  7.8 },
  "吉林省":           { vision: 49.8, oral: 31.2, mental: 13.1, weight: 17.4, spine:  8.5 },

  // 中度(50-70%)
  "四川省":           { vision: 51.6, oral: 33.2, mental: 16.4, weight: 13.8, spine:  9.5 },
  "福建省":           { vision: 52.2, oral: 32.4, mental: 14.7, weight: 13.6, spine:  7.9 },
  "山西省":           { vision: 53.4, oral: 29.8, mental: 12.4, weight: 16.8, spine:  8.9 },
  "辽宁省":           { vision: 53.7, oral: 29.3, mental: 13.4, weight: 16.5, spine:  8.6 },
  "重庆市":           { vision: 54.2, oral: 28.4, mental: 14.3, weight: 13.7, spine:  8.1 },
  "天津市":           { vision: 54.3, oral: 26.4, mental: 13.8, weight: 15.3, spine:  7.6 },
  "河北省":           { vision: 55.7, oral: 31.4, mental: 12.8, weight: 18.3, spine:  9.1 },
  "安徽省":           { vision: 56.5, oral: 32.8, mental: 13.5, weight: 14.2, spine:  8.7 },
  "陕西省":           { vision: 57.8, oral: 28.5, mental: 12.6, weight: 15.1, spine:  8.3 },
  "河南省":           { vision: 58.8, oral: 28.9, mental: 12.3, weight: 15.7, spine:  8.2 },
  "山东省":           { vision: 59.3, oral: 30.1, mental: 13.7, weight: 17.2, spine:  7.6 },
  "广东省":           { vision: 61.2, oral: 32.5, mental: 14.6, weight: 12.4, spine:  6.8 },

  // 高度(>= 70%)
  "北京市":           { vision: 71.8, oral: 23.7, mental: 14.9, weight: 12.8, spine:  4.9 },
  "上海市":           { vision: 73.6, oral: 24.3, mental: 16.2, weight: 11.6, spine:  5.4 },
  "江苏省":           { vision: 75.4, oral: 27.5, mental: 15.2, weight: 14.6, spine:  8.4 },
  "浙江省":           { vision: 76.1, oral: 26.8, mental: 15.8, weight: 12.1, spine:  6.5 },
  "台湾省":           { vision: 65.4, oral: 28.7, mental: 14.8, weight: 15.4, spine:  7.2 },
}

/**
 * 根据省份名 + tab 提取完整指标 { value, unit, level, color }
 */
export function getProvinceTabData(provinceName, tab) {
  const data = PROVINCE_HEALTH[provinceName]
  if (!data) return { value: 0, unit: "%", level: "正常", color: LEVEL_COLORS.正常 }
  const value = data[tab] ?? 0
  const { level, color } = getLevelByValue(tab, value)
  return { value, unit: "%", level, color }
}

/**
 * 计算省份散点的颜色(全国看板固定按 vision 算)
 */
export function getProvinceScatterColor(provinceName) {
  const data = getProvinceTabData(provinceName, "vision")
  return data.color
}
