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
      // ✅ 省级地图默认展示更小（目标投影跨度 22 单位）
      autoFitTargetSpan: 22,
      flyLineCenter: province.value.center,
      // ✅ 省级 3D 块体厚度统一为 0.5（与全国/市/县区一致,避免太厚）
      depth: 0.5,
      // ✅ 省级看板：去掉地图上的"健康小点 + 黑色 tips"散点，地图更干净
      hideHealthMarkers: true,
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

onBeforeUnmount(() => {
  emitter.$off("map-city-click", onMapCityClick)
  emitter.$off("mapPlayComplete", onMapPlayComplete)
})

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
function onFilterChange(filters) {
  // 当前已是省级，省份被 disabled，无需处理
  if (filters.city) {
    router.push(`/city/${provinceCode.value}/${filters.city}`)
  }
}
function onSearch(filters) {
  onFilterChange(filters)
}
</script>
