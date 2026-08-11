/**
 * GeoJSON 加载与转换工具
 *  - loadGeoJson(url)               加载远端 JSON
 *  - loadProvinceGeo(name)          按省名加载省级 GeoJSON
 *  - buildCityGeoFromProvince       从省级 GeoJSON 中提取某个市级 feature 并包成新集合
 *  - buildDistrictGeoFromCity       从市级 GeoJSON 中提取某个区级 feature 并包成新集合
 *  - buildPlaceholderGeo(name,center,size)    生成方块形占位 GeoJSON
 *  - buildProvinceGeoFromChina      从全国 GeoJSON 中按 adcode 提取单个省份
 *  - buildPlaceholderCollection     生成围绕中心的占位 GeoJSON 集合
 *  - isDegenerateGeoJson(geoJson)   检测 GeoJSON 是否退化（所有 feature 共享同一 bbox）
 *  - generateBoundaries(items, halfSize)      根据 items 的 centroid 生成非重叠占位区域
 *  - buildDistrictDivisionsFromCity （旧版兼容）拆出每个 polygon 外环作为独立 feature
 *  - buildDistrictGeoByCentroid     ✅ 按区县质心归属拆分 MultiPolygon，得到真实县区块（全量）
 *  - buildSingleDistrictGeo         ✅ 兜底：从市级 MultiPolygon 中提取单个区县的真实形状
 *  - itemsBbox(items)               计算多个 items 的整体 bbox
 */
import { buildPlaceholderRegion } from "./regionData"

export async function loadGeoJson(url) {
  try {
    const resp = await fetch(url)
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
    const data = await resp.json()
    return data?.default || data
  } catch (e) {
    console.warn("[geoLoader] loadGeoJson 失败:", url, e)
    return null
  }
}

const BASE = import.meta.env.BASE_URL || "/"

export async function loadProvinceGeo(provinceName) {
  const fileName = `${provinceName}.json`
  const url = `${BASE}assets/json/${fileName}`
  return await loadGeoJson(url)
}

/**
 * ✅ 加载真实区县级 GeoJSON（阿里云 datav）
 *    ${adcode}_full.json 里每个 feature 就是一个县/区
 *    - 优先本地文件 `assets/json/${adcode}_full.json`
 *    - 兜底远程 `https://geo.datav.aliyun.com/areas_v3/bound/${adcode}_full.json`
 * @param {string} adcode - 6 位 adcode（如 "370700"=潍坊市,返回潍坊市下所有区县）
 * @returns {object|null} FeatureCollection
 */
export async function loadDistrictGeo(adcode) {
  if (!adcode) return null
  // 1) 优先本地文件
  const localUrl = `${BASE}assets/json/${adcode}_full.json`
  let gj = await loadGeoJson(localUrl).catch(() => null)
  // 2) 兜底远程
  if (!gj?.features) {
    gj = await loadGeoJson(`https://geo.datav.aliyun.com/areas_v3/bound/${adcode}_full.json`).catch(() => null)
  }
  return gj?.features ? gj : null
}

/**
 * 省级 GeoJSON（包含多个市级 feature）-> 提取指定市级 -> 包成新集合
 * @param {object} provinceGeo
 * @param {string} cityName
 */
export function buildCityGeoFromProvince(provinceGeo, cityName) {
  if (!provinceGeo?.features) return null
  const feature = provinceGeo.features.find((f) => f.properties?.name === cityName)
  if (!feature) return null
  return {
    type: "FeatureCollection",
    features: [feature],
  }
}

/**
 * 市级 GeoJSON（可能只有一个 feature；若是 FeatureCollection，直接取 features[0]）
 * 在没有真实区级数据时，根据 centroid 围绕生成占位 feature。
 */
export function buildDistrictGeoFromCity(cityGeo, districtNames = []) {
  if (!cityGeo) return null
  // 如果传入的是 FeatureCollection 且 features>1，认为已有区级数据
  if (cityGeo.type === "FeatureCollection" && cityGeo.features?.length > 1) {
    return cityGeo
  }
  // 只有一个 feature（整市），需要按名字生成占位区
  let cityFeature = cityGeo.features?.[0] || cityGeo
  const center = cityFeature.properties?.center || cityFeature.properties?.centroid || [114, 22.5]
  if (!districtNames.length) return null
  // 围绕中心点成环形放置占位矩形
  const n = districtNames.length
  const radius = 0.6
  const features = districtNames.map((name, i) => {
    const angle = (i / n) * Math.PI * 2
    const c = [
      center[0] + Math.cos(angle) * radius,
      center[1] + Math.sin(angle) * radius * 0.7,
    ]
    return buildPlaceholderRegion(name, c, 0.45)
  })
  return {
    type: "FeatureCollection",
    features,
  }
}

export function buildPlaceholderGeo(name, center, halfSize = 1.2) {
  return {
    type: "FeatureCollection",
    features: [buildPlaceholderRegion(name, center, halfSize)],
  }
}

/**
 * 从全国 GeoJSON 中按 adcode 提取单个省份的 FeatureCollection
 * 用于"任意省份的省级看板"——避免每个省都单独存一份 JSON。
 * @param {object} chinaGeoJson - 中华人民共和国.json 的 FeatureCollection
 * @param {string} provinceCode - 6 位省级 adcode（如 "370000"）
 * @returns {object|null} 该省的单 feature FeatureCollection
 */
export function buildProvinceGeoFromChina(chinaGeoJson, provinceCode) {
  if (!chinaGeoJson?.features) return null
  const feature = chinaGeoJson.features.find(
    (f) => String(f.properties?.adcode) === String(provinceCode)
  )
  if (!feature) return null
  return {
    type: "FeatureCollection",
    features: [feature],
  }
}

/**
 * 给定区域 GeoJSON + 中心点列表，生成围绕中心的占位 GeoJSON 集合
 * @param {string} regionName
 * @param {[number,number]} center
 * @param {string[]} childNames
 * @param {number} halfSize
 */
export function buildPlaceholderCollection(regionName, center, childNames, halfSize = 0.8) {
  if (!center || !childNames?.length) return null
  const n = childNames.length
  const ringRadius = 0.7
  const features = childNames.map((name, i) => {
    const angle = (i / n) * Math.PI * 2 - Math.PI / 2
    const c = [
      center[0] + Math.cos(angle) * ringRadius,
      center[1] + Math.sin(angle) * ringRadius * 0.7,
    ]
    return buildPlaceholderRegion(name, c, halfSize)
  })
  // 中心放一个
  features.unshift(buildPlaceholderRegion(regionName, center, halfSize * 0.9))
  return {
    type: "FeatureCollection",
    features,
  }
}

/**
 * 计算单个 feature 的 bbox [minLng, minLat, maxLng, maxLat]
 */
function _featureBbox(feature) {
  let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity
  const walk = (coords) => {
    if (!Array.isArray(coords)) return
    if (typeof coords[0] === "number") {
      const lng = coords[0], lat = coords[1]
      if (isFinite(lng) && isFinite(lat)) {
        if (lng < minLng) minLng = lng
        if (lng > maxLng) maxLng = lng
        if (lat < minLat) minLat = lat
        if (lat > maxLat) maxLat = lat
      }
      return
    }
    for (const c of coords) walk(c)
  }
  if (feature?.geometry?.coordinates) walk(feature.geometry.coordinates)
  if (!isFinite(minLng)) return null
  return [minLng, minLat, maxLng, maxLat]
}

/**
 * 检测 GeoJSON 是否退化：
 *  - feature 数量 < 2
 *  - 所有 feature 共享同一 bbox（占位矩形）
 *  - feature 的坐标点数 < 4（不足以构成多边形）
 */
export function isDegenerateGeoJson(geoJson) {
  if (!geoJson?.features?.length) return true
  if (geoJson.features.length < 2) {
    // 单 feature 也可能退化（点数太少）
    const pts = _countPoints(geoJson.features[0])
    return pts < 4
  }
  const bboxes = geoJson.features.map(_featureBbox).filter(Boolean)
  if (bboxes.length < 2) return true
  // 所有 bbox 相同 → 退化
  const first = bboxes[0]
  const allSame = bboxes.every((b) =>
    Math.abs(b[0] - first[0]) < 0.01 &&
    Math.abs(b[1] - first[1]) < 0.01 &&
    Math.abs(b[2] - first[2]) < 0.01 &&
    Math.abs(b[3] - first[3]) < 0.01
  )
  if (allSame) return true
  // 任何 feature 点数 < 4 → 退化
  const tooFew = geoJson.features.some((f) => _countPoints(f) < 4)
  return tooFew
}

function _countPoints(feature) {
  let count = 0
  const walk = (coords) => {
    if (!Array.isArray(coords)) return
    if (typeof coords[0] === "number") { count++; return }
    for (const c of coords) walk(c)
  }
  if (feature?.geometry?.coordinates) walk(feature.geometry.coordinates)
  return count
}

/**
 * 根据 items（含 name + centroid/lng/lat）生成非重叠占位区域集合
 * @param {Array} items - [{ name, centroid: [lng,lat] }] 或 [{ name, lng, lat }]
 * @param {number} halfSize - 每个区域的半边长（经纬度单位）
 * @returns {object} FeatureCollection
 */
export function generateBoundaries(items, halfSize) {
  if (!items?.length) return null
  const features = items.map((item) => {
    const center = item.centroid || (item.lng != null ? [item.lng, item.lat] : [114, 22.5])
    return buildPlaceholderRegion(item.name, center, halfSize)
  })
  return {
    type: "FeatureCollection",
    features,
  }
}

/**
 * 从市级 GeoJSON（一个 feature，MultiPolygon，每个 polygon = 一个区县）中
 * 拆出每个区县的外环作为独立 feature，返回 FeatureCollection。（旧版，保留兼容）
 *
 * @param {object} cityGeoJson - FeatureCollection（通常 features.length === 1）
 * @param {Array<string>} districtNames - 区县名数组（按 polygon 顺序匹配，用于 name 标注）
 * @returns {object|null} FeatureCollection / null（无法拆分时返回 null，调用方应回退到占位）
 */
export function buildDistrictDivisionsFromCity(cityGeoJson, districtNames = []) {
  if (!cityGeoJson?.features?.[0]?.geometry) return null
  const cityFeature = cityGeoJson.features[0]
  const geom = cityFeature.geometry
  const cityName = cityFeature.properties?.name || "city"

  // 收集所有 polygon 的外环（第一个 ring）
  const outerRings = []
  if (geom.type === "MultiPolygon") {
    geom.coordinates.forEach((multiPoly) => {
      if (Array.isArray(multiPoly) && multiPoly.length > 0) {
        outerRings.push(multiPoly[0])
      }
    })
  } else if (geom.type === "Polygon") {
    if (Array.isArray(geom.coordinates) && geom.coordinates.length > 0) {
      outerRings.push(geom.coordinates[0])
    }
  }
  if (outerRings.length < 2) return null  // 不足 2 个区县就不画"分割线"

  const features = outerRings.map((ring, i) => ({
    type: "Feature",
    properties: {
      name: districtNames[i] || `${cityName}_区${i + 1}`,
      idx: i,
    },
    geometry: {
      type: "Polygon",
      coordinates: [ring],
    },
  }))

  return { type: "FeatureCollection", features }
}

/* =========================================================================
 * ✅ 按"polygon 质心归属最近区县 centroid"拆分市级 MultiPolygon
 *    - 同一区县的多个 polygon（飞地/岛屿）会合并成一个 MultiPolygon feature
 *    - 保留每个 polygon 的洞环，边界精确
 *    - 返回的 FeatureCollection 与真实区县一一对应，
 *      World.js 分块渲染后 = 完整市轮廓 + 县区之间的真实分割线 + hover 县区名
 * ========================================================================= */

/** 计算一个 polygon（含洞）外环的质心（面积加权） */
function _ringCentroid(ring) {
  let area = 0, cx = 0, cy = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x0, y0] = ring[j]
    const [x1, y1] = ring[i]
    const f = x0 * y1 - x1 * y0
    area += f
    cx += (x0 + x1) * f
    cy += (y0 + y1) * f
  }
  if (Math.abs(area) < 1e-12) {
    // 退化：取平均
    let sx = 0, sy = 0
    ring.forEach(([x, y]) => { sx += x; sy += y })
    return [sx / ring.length, sy / ring.length]
  }
  area *= 0.5
  return [cx / (6 * area), cy / (6 * area)]
}

/** polygon 面积（绝对值，用于小碎块归属过滤） */
function _polygonArea(polygon) {
  const ring = polygon[0]
  let area = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1]
  }
  return Math.abs(area * 0.5)
}

/**
 * ✅ 核心拆分函数（全量）
 * @param {object} cityGeoJson - 市级 FeatureCollection（单个 MultiPolygon feature）
 * @param {Array} districts - [{ name, centroid|[lng,lat] }] 真实区县列表
 * @returns {object|null} 县区级 FeatureCollection
 */
export function buildDistrictGeoByCentroid(cityGeoJson, districts = []) {
  if (!cityGeoJson?.features?.[0]?.geometry || !districts?.length) return null
  const geom = cityGeoJson.features[0].geometry

  // 1) 收集所有 polygon（保留洞环）
  let polygons = []
  if (geom.type === "MultiPolygon") polygons = geom.coordinates
  else if (geom.type === "Polygon") polygons = [geom.coordinates]
  if (polygons.length < 2) return null

  // 2) 区县参考点
  const refs = districts.map((d) => ({
    name: d.name,
    pt: d.centroid || [d.lng, d.lat],
  })).filter((r) => r.pt)

  if (!refs.length) return null

  // 3) 每个 polygon 归属"最近参考点"（经纬度平面距离，纬度做 0.8 压缩近似）
  const groups = new Map() // name -> [polygon,...]
  polygons.forEach((poly) => {
    const c = _ringCentroid(poly[0])
    let bestName = null
    let bestDist = Infinity
    refs.forEach((r) => {
      const dx = (c[0] - r.pt[0])
      const dy = (c[1] - r.pt[1]) * 0.8
      const dist = dx * dx + dy * dy
      if (dist < bestDist) {
        bestDist = dist
        bestName = r.name
      }
    })
    if (!groups.has(bestName)) groups.set(bestName, [])
    groups.get(bestName).push(poly)
  })

  // 4) 组装 FeatureCollection：一个区县 = 一个 feature（MultiPolygon）
  const features = []
  groups.forEach((polys, name) => {
    features.push({
      type: "Feature",
      properties: { name },
      geometry: {
        type: "MultiPolygon",
        coordinates: polys,
      },
    })
  })

  if (features.length < 2) return null

  // 5) 退化检测：若拆出来的块 bbox 全部相同（说明数据本身有问题），返回 null 让调用方降级
  const gj = { type: "FeatureCollection", features }
  if (isDegenerateGeoJson(gj)) return null
  return gj
}

/* =========================================================================
 * ✅ 兜底单区县拆分：从市级 MultiPolygon 中提取"质心离该区县中心最近"的
 *    若干 polygon 组成当前区县的真实形状。
 *    用于全量拆分（buildDistrictGeoByCentroid）失败时的降级。
 *
 * ⚠️ 若市级只由 1 个 polygon 构成（山东省.json 这种整市 = 单 polygon），
 *    无法按区县拆分——返回 null，让 district/index.vue 走 buildPlaceholderGeo
 *    生成围绕区县中心的 6 边形占位（"小恐龙"形状）。
 *    之前的"polygons.length === 1 时直接返回整市"是个 bug：
 *    整市作为区县 3D 挤出时，视觉上跟"市级看板"完全一样，失去了"区级"语义。
 * ========================================================================= */

/**
 * @param {object} cityGeoJson - 市级 FeatureCollection（单个 MultiPolygon/Polygon feature）
 * @param {object} district    - { name, center|centroid }
 * @returns {object|null} 含单个区县 feature 的 FeatureCollection;无法拆分时返回 null
 */
export function buildSingleDistrictGeo(cityGeoJson, district) {
  if (!cityGeoJson?.features?.[0]?.geometry || !district) return null
  const target = district.centroid || district.center
  if (!target) return null

  const geom = cityGeoJson.features[0].geometry
  let polygons = []
  if (geom.type === "MultiPolygon") polygons = geom.coordinates
  else if (geom.type === "Polygon") polygons = [geom.coordinates]
  if (polygons.length < 2) return null  // 整市 = 1 个 polygon 时无法按区县拆分,返回 null 走占位

  // 每个 polygon 质心与目标点距离（纬度 0.8 压缩近似）
  const withDist = polygons.map((poly) => {
    const c = _ringCentroid(poly[0])
    const dx = c[0] - target[0]
    const dy = (c[1] - target[1]) * 0.8
    return { poly, dist: Math.sqrt(dx * dx + dy * dy) }
  })
  withDist.sort((a, b) => a.dist - b.dist)

  const nearest = withDist[0]
  // 取距离最近、且不超过最近 1.2 倍 + 0.02 度的 polygon（合并同一区县的多个飞地）
  const picked = withDist.filter((w) => w.dist <= nearest.dist * 1.2 + 0.02).map((w) => w.poly)

  if (!picked.length) return null

  return {
    type: "FeatureCollection",
    features: [{
      type: "Feature",
      properties: { name: district.name },
      geometry: { type: "MultiPolygon", coordinates: picked },
    }],
  }
}

/**
 * 计算多个 items 的整体 bbox（用于自适应 halfSize）
 * @param {Array} items - [{ centroid: [lng,lat] }] 或 [{ lng, lat }]
 * @returns {[number,number,number,number]|null} [minLng, minLat, maxLng, maxLat]
 */
export function itemsBbox(items) {
  if (!items?.length) return null
  let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity
  for (const item of items) {
    const c = item.centroid || (item.lng != null ? [item.lng, item.lat] : null)
    if (!c) continue
    if (c[0] < minLng) minLng = c[0]
    if (c[0] > maxLng) maxLng = c[0]
    if (c[1] < minLat) minLat = c[1]
    if (c[1] > maxLat) maxLat = c[1]
  }
  if (!isFinite(minLng)) return null
  return [minLng, minLat, maxLng, maxLat]
}
