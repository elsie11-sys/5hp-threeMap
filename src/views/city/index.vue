<template>
  <DashboardFrame
    :title="titleText"
    :sub-text="subText"
    :breadcrumb="breadcrumb"
    :parent-route="`/province/${provinceCode}`"
    :parent-label="province ? province.name : '省级'"
    :disable-province="true"
    :initial-filter="initialFilter"
    :base-stats="stats.baseStats"
    :focus-stats="stats.focusStats"
    @filter-change="onFilterChange"
    @search="onSearch"
  >
    <template #map>
      <mapScene ref="mapRef" />
    </template>
  </DashboardFrame>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import DashboardFrame from "@/views/dashboard/DashboardFrame.vue"
import mapScene from "@/views/gdMap/provinceMap.vue"
import { Assets } from "@/views/gdMap/assets.js"
import {
  getProvinceByCode, getCityByCode, getDistrictsByCity, getSchoolsByDistrict,
  GUANGDONG_CITY_NAME_TO_CODE, GUANGDONG_CITIES, GUANGZHOU_DISTRICTS,
  buildRegionStats, getProvinceEnShort, getCityEnShort,
} from "@/views/gdMap/map/regionData"
import {
  loadProvinceGeo, buildCityGeoFromProvince, buildPlaceholderCollection, loadGeoJson,
  isDegenerateGeoJson, generateBoundaries, itemsBbox, buildDistrictDivisionsFromCity,
  loadDistrictGeo,
} from "@/views/gdMap/map/geoLoader"
import emitter from "@/utils/emitter"

const route = useRoute()
const router = useRouter()

const provinceCode = computed(() => String(route.params.provinceCode || ""))
const cityCode = computed(() => String(route.params.cityCode || ""))
const province = computed(() => getProvinceByCode(provinceCode.value))

const fallbackName = computed(() => String(route.query.name || ""))
const isFallback = computed(() => cityCode.value.startsWith("99"))
const realCity = computed(() => getCityByCode(cityCode.value))
const city = computed(() => {
  if (realCity.value) return realCity.value
  if (isFallback.value && fallbackName.value && province.value) {
    return {
      code: cityCode.value,
      name: fallbackName.value,
      center: province.value.center,
      centroid: province.value.center,
    }
  }
  return null
})

const mapRef = ref(null)
const stats = ref(buildRegionStats(cityCode.value, city.value?.name || cityCode.value || "市级看板"))

const titleText = computed(() => city.value ? `${city.value.name}学生健康监测看板` : "市级看板")
// ✅ 副标题统一为全英文,不带中文名称前缀(避免中英混排)
const subText = computed(() => "Student Health Monitoring Dashboard")

const initialFilter = computed(() => ({
  province: provinceCode.value,
  city: cityCode.value,
  district: undefined,
  school: undefined,
}))

const breadcrumb = computed(() => {
  const segs = [{ name: "全国" }]
  if (province.value) segs.push({ name: province.value.name })
  if (city.value) segs.push({ name: city.value.name })
  return segs
})

/* =========================================================================
 * ✅ 加载真实区县级 GeoJSON（阿里云 datav）已迁移到 @/views/gdMap/map/geoLoader
 *    370700_full.json 里每个 feature 就是一个县区（寒亭区、寿光市…）
 * ========================================================================= */

function buildCityData() {
  const districts = getDistrictsByCity(cityCode.value)
  if (districts.length > 0) {
    return districts.map((d) => ({
      name: d.name,
      value: 800 + Math.floor(seededRandomForName(d.name)() * 4000),
      centroid: d.centroid || d.center,
      lng: d.center[0],
      lat: d.center[1],
    }))
  }
  if (!city.value) return []
  const [cx, cy] = city.value.center
  const baseName = city.value.name.replace(/[市]$/, "")
  const data = []
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 - Math.PI / 2
    const radius = 0.5
    data.push({
      name: `${baseName}区${String.fromCharCode(65 + i)}`,
      value: 800 + Math.floor(Math.random() * 3000),
      centroid: [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius * 0.7],
      lng: cx + Math.cos(angle) * radius,
      lat: cy + Math.sin(angle) * radius * 0.7,
    })
  }
  return data
}

function seededRandomForName(name) {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0
  return () => { h = (h * 9301 + 49297) % 233280; return h / 233280 }
}

function onMapCityClick(data) {
  if (!data?.name) return
  const districts = getDistrictsByCity(cityCode.value)
  const matched = districts.find((d) => d.name === data.name)
  if (matched?.code) {
    router.push(`/district/${provinceCode.value}/${cityCode.value}/${matched.code}`)
    return
  }
  const gzMatch = GUANGZHOU_DISTRICTS.find((d) => d.name === data.name)
  if (gzMatch?.code) {
    router.push(`/district/${provinceCode.value}/${cityCode.value}/${gzMatch.code}`)
    return
  }
  const fallbackCode = makeFallbackCode(data.name, "55")
  router.push(`/district/${provinceCode.value}/${cityCode.value}/${fallbackCode}?name=${encodeURIComponent(data.name)}`)
}

function makeFallbackCode(name, prefix) {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 10000
  return prefix + String(h).padStart(4, "0")
}

async function loadRegion() {
  if (!city.value) {
    console.warn("[city] 无效的 cityCode:", cityCode.value)
    return
  }

  const assets = new Assets()
  await new Promise((resolve) => {
    assets.instance.on("onLoad", resolve)
  })

  // 1) 省级 GeoJSON — 画"其他城市"轮廓
  let provinceGj = null
  if (province.value?.geoFile) {
    provinceGj = await loadProvinceGeo(province.value.geoFile)
  }
  if (!provinceGj?.features) {
    const chinaData = await loadGeoJson(`${import.meta.env.BASE_URL || "/"}assets/json/中华人民共和国.json`)
    if (chinaData?.features) provinceGj = chinaData
  }

  // 2) ✅✅ 真实区县级 GeoJSON（每个 feature = 一个县区）
  //    这就是山东省看板里"各市独立块+亮边+hover名称"的同构数据
  let districtGeo = await loadDistrictGeo(cityCode.value)

  // 3) 市级整体轮廓：优先用区县文件合并（边界完全吻合），否则省级提取
  let cityGj = null
  if (districtGeo?.features) {
    cityGj = districtGeo // World.js 多 feature 渲染时自然拼成完整市形状
  }
  if (!cityGj && provinceGj?.features) {
    cityGj = buildCityGeoFromProvince(provinceGj, city.value.name)
  }
  if (!cityGj?.features) {
    cityGj = buildPlaceholderCollection(city.value.name, city.value.center,
      getDistrictsByCity(cityCode.value).map((d) => d.name), 0.5)
  }

  console.log("[city] 区县feature数:", districtGeo?.features?.length || 0)

  stats.value = buildRegionStats(cityCode.value, city.value.name)

  const enShort = getCityEnShort(city.value.name)
  const mapName = city.value.name
  const mapEnName = `${enShort} CITY`

  // ✅ 飞线起点：找离 city.value.center(市政府所在地) 最近的县区
  //    这样飞线从"市中心的县区"向周边县区发射,而不是从市几何中心发出
  //    例:潍坊 city.center(奎文区附近)→ 找到奎文区作为飞线起点
  const districts = getDistrictsByCity(cityCode.value)
  let centerDistrict = null
  let minDist = Infinity
  for (const d of districts) {
    const c = d.centroid || d.center
    if (!c) continue
    const dx = c[0] - city.value.center[0]
    const dy = c[1] - city.value.center[1]
    const dist = dx * dx + dy * dy
    if (dist < minDist) {
      minDist = dist
      centerDistrict = d
    }
  }
  const flyLineStartCoord = centerDistrict
    ? (centerDistrict.centroid || centerDistrict.center)
    : (city.value.centroid || city.value.center)

  const mapNameCN = city.value.name
  // ✅ 市名坐标：与省级看板一致,中心 Y 往下偏移 1.5
  //    标题由 World.js labelStyle02 的 TITLE_Y_OFFSET=-6.5 放到地图下方
  const mapCenterCoord = [city.value.center[0], city.value.center[1] - 1.5]

  emitter.$emit("loadMap", {
    assets,
    // ✅ 主地图 = 真实区县集合：
    //    World.js 会把每个县区挤成独立块，块边界亮线=分割线，hover 显示县区名
    //    所有块拼起来 = 完整潍坊市轮廓（同山东省图效果）
    mapGeoJson: districtGeo || cityGj,
    districtDivisions: districtGeo || null,
    parentGeoJson: provinceGj,
    mapName,
    mapNameCN,
    mapEnName,
    mapCenterCoord,
    mapCfg: {
      autoFit: true,
      // ✅ 不隐藏分块
      hideDistrictDivisions: false,
      // ✅ 启用区县健康小点(彩色小坐标 + hover 黑色 tip)
      //    同全国地图: 4 色(青绿/黄/橙/红)对应正常/低度/中度/高度
      //    跟 createBar 的光柱叠加:小坐标在光柱基部,hover 弹出黑色 tip 显示 区名+近视率+等级
      hideHealthMarkers: false,
      // ✅ 市级看板：外边界 mapLine 用暗色（与内部区县分割线 0x30dcff 区分），
      //    避免两条亮色线条重叠重复。流光效果留给省级
      brightTopLine: false,
      // ✅ 市级地图大小（参照图片:地图居中,占据中央区域,仰角 35-40°）
      autoFitTargetSpan: 32,
      // ✅ 飞线起点改为"市中心的县区"(上方已查最近县区)
      //    例:潍坊市 → 奎文区;广州市 → 越秀区/天河区
      flyLineCenter: flyLineStartCoord,
      depth: 0.5,
      // ✅ 市级看板统一优化模式：去掉轮播监测站 tips + 旧散点 + 光柱顶部"数值+县区名+排名"标签
      //    改为统一的彩色小坐标 + hover 黑色 tips(同省地图中的一致)
      //    只影响 World.js 市级路径,全国走 map.js,省级走 provinceMapMode,互不影响
      cityMapMode: true,
      cameraStart: [-13.767695123014105, 12.990152163077308, 39.28228164159694],
      // ✅ 更站立角度:增大 y(俯视角) + 缩小 z(拉近距离),地图更平展
      cameraEnd: [-0.17427287762525134, 14.0, 16.0],
      backgroundColor: 0x102736,
      fogColor: 0x102736,
    },
    provinceData: buildCityData(),
  })

  setTimeout(() => {
    mapRef.value?.play()
  }, 200)
}

emitter.$on("map-city-click", onMapCityClick)
emitter.$on("map-tab-change", onTabChange)
watch(cityCode, () => { loadRegion() }, { immediate: false })
onMounted(() => { loadRegion() })
onBeforeUnmount(() => {
  emitter.$off("map-city-click", onMapCityClick)
  emitter.$off("map-tab-change", onTabChange)
})

function onTabChange(tab) {
  const world = mapRef.value?.getWorld?.()
  if (world && world.updateDistrictHealthMarkers) {
    world.updateDistrictHealthMarkers(tab)
  }
}

function onFilterChange(filters) {
  // ✅ 优先级: school > district > city > province
  //    DashboardFrame 已通过 :disabled 保证 district 必须先选 city,school 必须先选 district
  if (filters.school) {
    // 一定存在 city 和 district(DashboardFrame 级联锁定)
    const c = filters.city || cityCode.value
    const d = filters.district
    router.push(`/school/${provinceCode.value}/${c}/${d}/${filters.school}`)
    return
  }
  if (filters.district) {
    router.push(`/district/${provinceCode.value}/${cityCode.value}/${filters.district}`)
    return
  }
  if (filters.city && filters.city !== cityCode.value) {
    router.push(`/city/${provinceCode.value}/${filters.city}`)
    return
  }
  if (filters.province && filters.province !== provinceCode.value) {
    router.push(`/province/${filters.province}`)
  }
}
function onSearch(filters) { onFilterChange(filters) }
</script>
