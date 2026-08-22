<template>
  <DashboardFrame
    :title="titleText"
    :sub-text="subText"
    :breadcrumb="breadcrumb"
    parent-route="/gdMap"
    parent-label="全国"
    :disable-province="true"
    :initial-filter="initialFilter"
    :base-stats="stats.baseStats"
    :focus-stats="stats.focusStats"
    @filter-change="onFilterChange"
    @search="onSearch"
  >
    <template #map>
      <!-- ✅ 省级看板专用地图组件 provinceMap.vue + World.js -->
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
  getProvinceByCode, GUANGDONG_CITY_NAME_TO_CODE, GUANGDONG_CITIES,
  buildRegionStats, PROVINCES, getProvinceEnShort, getCitiesByProvince,
  getCityEnShort,
} from "@/views/gdMap/map/regionData"
import {
  loadProvinceGeo, buildPlaceholderCollection, loadGeoJson,
  buildProvinceGeoFromChina, isDegenerateGeoJson, generateBoundaries, itemsBbox,
} from "@/views/gdMap/map/geoLoader"
import emitter from "@/utils/emitter"

const route = useRoute()
const router = useRouter()

const provinceCode = computed(() => String(route.params.provinceCode || ""))
const province = computed(() => getProvinceByCode(provinceCode.value))

const mapRef = ref(null)
const stats = ref(buildRegionStats(provinceCode.value, province.value?.name || provinceCode.value || "省级看板"))

const titleText = computed(() => province.value ? `${province.value.name}学生健康监测看板` : "省级看板")
// ✅ 副标题统一为全英文,不带中文名称前缀(避免中英混排)
const subText = computed(() => "Student Health Monitoring Dashboard")

const breadcrumb = computed(() => {
  if (!province.value) return []
  return [{ name: "全国" }, { name: province.value.name }]
})

const initialFilter = computed(() => ({
  province: provinceCode.value,
  city: undefined,
  district: undefined,
  school: undefined,
}))

/**
 * 城市/区县数据 — 用于 World.js 的 createBar() 光柱 + createInfoPoint() 信息点
 * 全部 31 个省级都使用真实市级数据（无占位）
 */
function buildProvinceData() {
  const cities = getCitiesByProvince(provinceCode.value)
  if (!cities.length) return []
  return cities.map((city) => {
    // 稳定随机种子,光柱高度刷新不变
    let h = 0
    for (let i = 0; i < city.name.length; i++) h = (h * 31 + city.name.charCodeAt(i)) | 0
    const rng = () => { h = (h * 9301 + 49297) % 233280; return h / 233280 }
    return {
      name: city.name,
      enName: getCityEnShort(city.name),
      value: 1500 + Math.floor(rng() * 4000),
      centroid: city.centroid || [city.center[0], city.center[1]],
      lng: city.center[0],
      lat: city.center[1],
    }
  })
}

function makeFallbackCode(name) {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 100000
  return "99" + String(h).padStart(4, "0")
}

async function loadRegion() {
  if (!province.value) {
    console.warn("[province] 无效的 provinceCode:", provinceCode.value)
    return
  }

  const assets = new Assets()
  await new Promise((resolve) => {
    assets.instance.on("onLoad", resolve)
  })

  // 1) 加载全国 GeoJSON（用于"其他省份"填充 + 单省 feature 提取）
  const chinaGeoJson = await loadGeoJson(`${import.meta.env.BASE_URL || "/"}assets/json/中华人民共和国.json`)

  // 2) 优先用真实省级 GeoJSON（包含所有市 features）
  let gj = null
  if (province.value.geoFile) {
    gj = await loadProvinceGeo(province.value.geoFile)
  }
  // 3) 兜底 1：从全国 GeoJSON 提取对应省份 feature（单 feature）
  if (!gj?.features && chinaGeoJson) {
    gj = buildProvinceGeoFromChina(chinaGeoJson, provinceCode.value)
  }
  // 4) 兜底 2：占位 GeoJSON
  if (!gj?.features) {
    const childNames = provinceCode.value === "440000"
      ? GUANGDONG_CITIES.map((c) => c.name)
      : ["区域A", "区域B", "区域C", "区域D", "区域E", "区域F"]
    gj = buildPlaceholderCollection(province.value.name, province.value.center, childNames, 0.9)
  }

  // ✅ 检测退化 GeoJSON（所有 feature 共享同一 bbox → 占位矩形,非真实市级边界）
  //    用真实城市中心坐标生成非重叠占位区域,使每个城市可独立点击下钻
  if (isDegenerateGeoJson(gj)) {
    const cities = getCitiesByProvince(provinceCode.value)
    if (cities.length > 1) {
      const cityItems = cities.map((c) => ({
        name: c.name,
        centroid: c.centroid || c.center,
        lng: c.center[0],
        lat: c.center[1],
      }))
      const bbox = itemsBbox(cityItems)
      const span = bbox ? Math.max(bbox[2] - bbox[0], bbox[3] - bbox[1]) : 5
      const halfSize = Math.max(0.4, Math.min(2.0, span / Math.sqrt(cities.length) / 1.8))
      gj = generateBoundaries(cityItems, halfSize)
      console.log(`[province] GeoJSON 退化,已生成 ${cities.length} 个城市占位区域, halfSize=${halfSize.toFixed(2)}`)
    }
  }

  stats.value = buildRegionStats(provinceCode.value, province.value.name)

  // ✅ 大字省名显示中文（"广东省"），下面小字显示英文全拼（"GUANGDONG PROVINCE"）
  const mapName = province.value.name
  const mapEnName = `${getProvinceEnShort(province.value.name)} PROVINCE`
  const mapCenterCoord = [
    province.value.center[0],
    province.value.center[1] - 1.5,
  ]

  emitter.$emit("loadMap", {
    assets,
    mapGeoJson: gj,
    chinaGeoJson,    // ✅ 传给 World.js 用于"其他省份描边"
    mapName,                  // 拼音大写（显示用）
    mapNameCN: province.value.name,  // 中文名（过滤 GeoJSON 用）
    mapEnName,
    mapCenterCoord,
    mapCfg: {
      // ✅ 启用 autoFit 自动居中、自适应缩放，与市/县区级保持一致
      autoFit: true,
      // ✅ 省级地图目标投影跨度 18 单位 — 比之前 22 更小
      //    保证山东/广东这种横向跨度大的省份默认完整居中展示,不与左右两侧图表重叠
      autoFitTargetSpan: 18,
      // ✅ 飞线中心改为省会城市（province.center）:用户要求"以省会城市为中心向周边市发射飞线"
      //    焦点环 createFocus 也直接用这个坐标,会落在省会位置上
      flyLineCenter: province.value.center,
      // ✅ 省级看板统一优化模式：去掉轮播监测站 tips + 旧散点 + 光柱顶部"数值+市名+排名"标签
      //    改为统一的彩色小坐标 + hover 黑色 tips（同全国地图中的一致）
      //    只影响 World.js 路径,全国看板走 map.js 不受影响
      provinceMapMode: true,
      // ✅ 省级 3D 块体厚度统一为 0.5（与全国/市/县区一致,避免太厚）
      depth: 0.5,
      // ✅ 省级看板：每个城市显示彩色小坐标 + 黑色 tips(同全国地图中散点风格一致)
      //    之前设为 true 是为了干净,但用户要求"各市去内显示彩色小坐标图标,鼠标指向时显示黑色 tips"
      //    createDistrictHealthMarkers 会用 provinceData 的每个城市位置生成 marker + hover 黑色 tip
      hideHealthMarkers: false,
      // ✅ 省级看板：最上层描线用亮色 + 动态加载（流光扫过）
      brightTopLine: true,
      cameraStart: [-13.767695123014105, 12.990152163077308, 39.28228164159694],
      cameraEnd: [-0.17427287762525134, 13.678992786206543, 20.688611202093714],
      backgroundColor: 0x102736,
      fogColor: 0x102736,
    },
    provinceData: buildProvinceData(),
  })

  mapRef.value?.play()
}

watch(provinceCode, () => { loadRegion() }, { immediate: false })
onMounted(() => { loadRegion() })

// ✅ 监听 World.js 发送的城市点击下钻事件
emitter.$on("map-city-click", onMapCityClick)
emitter.$on("mapPlayComplete", onMapPlayComplete)
// ✅ 监听 tab 切换(视力/龋齿/...):刷新散点颜色 + hover tip 内容
emitter.$on("map-tab-change", onMapTabChange)

onBeforeUnmount(() => {
  emitter.$off("map-city-click", onMapCityClick)
  emitter.$off("mapPlayComplete", onMapPlayComplete)
  emitter.$off("map-tab-change", onMapTabChange)
})

/**
 * ✅ tab 切换时同步刷新 World.js 里的散点等级颜色 + 黑色 tip 内容
 *    (同 city/index.vue 的 onTabChange 一致,只针对省级看板生效)
 */
function onMapTabChange(tab) {
  const world = mapRef.value?.getWorld?.()
  if (world && world.updateDistrictHealthMarkers) {
    world.updateDistrictHealthMarkers(tab)
  }
}

function onMapCityClick(data) {
  if (!data?.name) return
  // ✅ 优先用真实市级数据查找 code
  const cities = getCitiesByProvince(provinceCode.value)
  const matched = cities.find((c) => c.name === data.name)
  if (matched?.code) {
    router.push(`/city/${provinceCode.value}/${matched.code}`)
    return
  }
  // 占位：生成稳定 code
  const fallbackCode = makeFallbackCode(data.name)
  router.push(`/city/${provinceCode.value}/${fallbackCode}?name=${encodeURIComponent(data.name)}`)
}

function onMapPlayComplete() {
  console.log("[province] World 地图动画播放完成")
}

// ✅ 筛选条件变化：按新值跳转到对应页面
//    优先级: school > district > city > province
//    DashboardFrame 已通过 :disabled 保证 district 必须先选 city,school 必须先选 district
function onFilterChange(filters) {
  if (filters.school) {
    // 一定存在 city 和 district(DashboardFrame 级联锁定)
    router.push(`/school/${provinceCode.value}/${filters.city}/${filters.district}/${filters.school}`)
    return
  }
  if (filters.district) {
    router.push(`/district/${provinceCode.value}/${filters.city}/${filters.district}`)
    return
  }
  if (filters.city) {
    router.push(`/city/${provinceCode.value}/${filters.city}`)
    return
  }
  if (filters.province && filters.province !== provinceCode.value) {
    // 省份下拉在省级看板默认 disabled,这里做兜底
    router.push(`/province/${filters.province}`)
  }
}
function onSearch(filters) {
  onFilterChange(filters)
}
</script>
