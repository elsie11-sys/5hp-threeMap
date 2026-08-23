<template>
  <DashboardFrame
    :title="titleText"
    :sub-text="subText"
    :breadcrumb="breadcrumb"
    :parent-route="`/city/${provinceCode}/${cityCode}`"
    :parent-label="city ? city.name : '市级'"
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

    <!-- ✅ 县区级:左下"调控效果"按当前县区学校轮番展示 -->
    <template #leftBot="{ fillParent }">
      <RegulationEffectChart :schools="districtSchools" :fill-parent="fillParent" />
    </template>
    <!-- ✅ 县区级:右上"试点学校调控前后对比"按当前县区学校统计 -->
    <template #rightTop="{ fillParent }">
      <RegulationCompareChart :schools="districtSchools" :fill-parent="fillParent" />
    </template>
    <!-- ✅ 县区级:左中"区域近视率"数据同步为当前县区学校 -->
    <template #leftMid="{ fillParent }">
      <RegionalMyopiaRate :data="districtRateData" :title="`${district?.name || '县区'}近视率`" :fill-parent="fillParent" />
    </template>
    <!-- ✅ 县区级:右中"视力数据列表"数据同步为当前县区学生 -->
    <template #rightMid="{ fillParent }">
      <VisionDataList :data="districtStudents" :title="`${district?.name || '县区'}学生视力`" :fill-parent="fillParent" />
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
  getProvinceByCode, getCityByCode, getDistrictByCode, getDistrictsByCity, getSchoolsByDistrict,
  DISTRICT_SCHOOLS, GUANGZHOU_DISTRICTS, GUANGDONG_CITIES, buildRegionStats,
} from "@/views/gdMap/map/regionData"
// ✅ 县区级自定义图表组件
import RegulationEffectChart from "@/views/gdMap/components/RegulationEffectChart.vue"
import RegulationCompareChart from "@/views/gdMap/components/RegulationCompareChart.vue"
import RegionalMyopiaRate from "@/views/gdMap/components/RegionalMyopiaRate.vue"
import VisionDataList from "@/views/gdMap/components/VisionDataList.vue"
import {
  loadProvinceGeo, buildCityGeoFromProvince, buildDistrictGeoFromCity,
  buildPlaceholderCollection, buildPlaceholderGeo, loadGeoJson,
  buildDistrictGeoByCentroid, buildSingleDistrictGeo,
  generateBoundaries, itemsBbox, loadDistrictGeo,
} from "@/views/gdMap/map/geoLoader"
import emitter from "@/utils/emitter"

const route = useRoute()
const router = useRouter()

const provinceCode = computed(() => String(route.params.provinceCode || ""))
const cityCode = computed(() => String(route.params.cityCode || ""))
const districtCode = computed(() => String(route.params.districtCode || ""))
const province = computed(() => getProvinceByCode(provinceCode.value))

const fallbackName = computed(() => String(route.query.name || ""))
const isFallbackDistrict = computed(() => districtCode.value.startsWith("55"))
const realDistrict = computed(() => getDistrictByCode(districtCode.value))
const realCity = computed(() => getCityByCode(cityCode.value))

const city = computed(() => {
  if (realCity.value) return realCity.value
  if (province.value) {
    return {
      code: cityCode.value,
      name: String(route.query.cityName || ""),
      center: province.value.center,
      centroid: province.value.center,
    }
  }
  return null
})

const district = computed(() => {
  if (realDistrict.value) return realDistrict.value
  if (isFallbackDistrict.value && fallbackName.value) {
    const c = city.value?.center || province.value?.center || [114, 22.5]
    return { code: districtCode.value, name: fallbackName.value, center: c, centroid: c }
  }
  return null
})

const mapRef = ref(null)
const stats = ref(buildRegionStats(districtCode.value, district.value?.name || districtCode.value || "县区级看板"))

const titleText = computed(() => district.value ? `${district.value.name}学校健康监测看板` : "县区级看板")
// ✅ 副标题统一为全英文,不带中文名称前缀(避免中英混排)
const subText = computed(() => "Student Health Monitoring Dashboard")

const initialFilter = computed(() => ({
  province: provinceCode.value,
  city: cityCode.value,
  district: districtCode.value,
  school: undefined,
}))

const breadcrumb = computed(() => {
  const segs = [{ name: "全国" }]
  if (province.value) segs.push({ name: province.value.name })
  if (city.value) segs.push({ name: city.value.name })
  if (district.value) segs.push({ name: district.value.name })
  return segs
})

// ================================================================
// ✅ 县区级图表数据:从学校光柱数据派生(共享同一个数据源)
// ================================================================

/** 当前县区所有学校(用于轮番/对比图) */
const districtSchools = computed(() => {
  if (!district.value) return []
  const schools = getSchoolsByDistrict(districtCode.value)
  // 为每所学校补全调控数据(基于 students + 随机种子生成稳定的演示数据)
  return schools.map((s, i) => {
    const students = s.students || 1500
    const beforeMyopia = 50 + ((i * 7 + s.name.length * 3) % 30) // 50-80% 之间稳定分布
    const regulated = Math.round(students * (0.1 + (i % 3) * 0.08)) // 10%-26% 已调控
    const afterMyopia = Math.round(beforeMyopia * 0.5) // 调控后近视率约 50% 下降
    return {
      id: s.id,
      name: s.name,
      students,
      beforeMyopia,
      afterMyopia,
      myopia: beforeMyopia, // 别名,兼容旧字段
      regulated,
      lng: s.lng,
      lat: s.lat,
    }
  })
})

/** 区域近视率(基于当前县区学校)— 喂给 RegionalMyopiaRate */
const districtRateData = computed(() => {
  return districtSchools.value.map((s) => ({ name: s.name, value: s.beforeMyopia }))
})

/** 学生视力数据(基于当前县区学校生成)— 喂给 VisionDataList */
const districtStudents = computed(() => {
  if (!district.value) return []
  const list = districtSchools.value
  // 从每所学校采样 2-3 个学生,凑 8-10 条
  const out = []
  const surnames = ["刘", "王", "张", "李", "陈", "杨", "黄", "赵", "吴", "周", "徐", "孙", "马", "朱", "胡"]
  const givens = ["美池", "艺霏", "梓桐", "一涵", "雪琦", "梓涵", "欣怡", "若曦", "思源", "语桐", "佳怡", "雨彤"]
  list.forEach((s, i) => {
    for (let k = 0; k < 2; k++) {
      const seed = (i * 31 + k * 17) % surnames.length
      const seed2 = (i * 23 + k * 11) % givens.length
      const m1 = +(0.4 + (seed % 5) * 0.2).toFixed(2) // 0.4-1.4
      const m2 = +(0.4 + (seed2 % 5) * 0.2).toFixed(2)
      const m3 = +(Math.max(m1, m2) * 1.5).toFixed(2) // 双眼 ≥ 单眼
      out.push({
        name: surnames[seed] + givens[seed2],
        m1, m2, m3,
        location: s.name.replace(/中学|小学|学校/g, "").slice(0, 4) || s.name.slice(0, 4),
        date: "2023-04-29",
      })
    }
  })
  return out
})

/** 学校光柱数据 */
function buildDistrictData() {
  if (!district.value) return []
  const schools = getSchoolsByDistrict(districtCode.value)
  if (schools.length > 0) {
    return schools.map((s) => ({
      name: s.name,
      value: s.students || 1500,
      centroid: [s.lng, s.lat],
      lng: s.lng,
      lat: s.lat,
    }))
  }
  const [cx, cy] = district.value.center
  const data = []
  // ✅ radius 从 0.2 缩小到 0.08 — 占位学校集中在 district 中心附近,
  //    避免超出 district polygon bbox(配合 World.js clampToBbox 兜底)
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 - Math.PI / 2
    const radius = 0.08
    data.push({
      name: `${district.value.name}学校${String.fromCharCode(65 + i)}`,
      value: 1500 + Math.floor(Math.random() * 2000),
      centroid: [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius * 0.7],
      lng: cx + Math.cos(angle) * radius,
      lat: cy + Math.sin(angle) * radius * 0.7,
    })
  }
  return data
}

function onMapCityClick(data) {
  console.log("[district] onMapCityClick:", data?.name, "districtCode:", districtCode.value)
  if (!data?.name) return
  const matched = getSchoolsByDistrict(districtCode.value).find((s) => s.name === data.name)
  if (matched) {
    console.log("[district] 匹配到学校:", matched.name, "id:", matched.id, "→ 跳转 /school/")
    router.push(`/school/${provinceCode.value}/${cityCode.value}/${districtCode.value}/${matched.id}`)
    return
  }
  const allDistricts = getDistrictsByCity(cityCode.value)
  const distMatch = allDistricts.find((d) => d.name === data.name)
  if (distMatch?.code) {
    router.push(`/district/${provinceCode.value}/${cityCode.value}/${distMatch.code}`)
    return
  }
  if (data.name === district.value?.name) {
    console.log("[district] 点击的是 district 自身,忽略")
    return
  }
  const fallbackId = makeFallbackCode(data.name, `${districtCode.value.slice(0, 2)}`)
  console.log("[district] 未匹配学校,走 fallback, id:", fallbackId)
  router.push(`/school/${provinceCode.value}/${cityCode.value}/${districtCode.value}/${fallbackId}?name=${encodeURIComponent(data.name)}`)
}

function makeFallbackCode(name, prefix) {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 10000
  return prefix + String(h).padStart(4, "0")
}

async function loadRegion() {
  if (!district.value) {
    console.warn("[district] 无效的 districtCode:", districtCode.value)
    return
  }

  const assets = new Assets()
  await new Promise((resolve) => {
    assets.instance.on("onLoad", resolve)
  })

  /* ============ 1) 市级 GeoJSON（多源保障） ============ */
  let cityGj = null

  // a. 省级文件提取
  let provinceGj = null
  if (province.value?.geoFile) {
    provinceGj = await loadProvinceGeo(province.value.geoFile)
  }
  if (!provinceGj?.features) {
    provinceGj = await loadGeoJson(`${import.meta.env.BASE_URL || "/"}assets/json/中华人民共和国.json`)
  }
  if (city.value?.name && provinceGj?.features) {
    cityGj = buildCityGeoFromProvince(provinceGj, city.value.name)
  }

  // b. ✅ 直接按 adcode 加载市级文件（山东省.json 里没有区县时，市文件兜底）
  if (!cityGj?.features) {
    cityGj = await loadGeoJson(`${import.meta.env.BASE_URL || "/"}assets/json/${cityCode.value}.json`)
  }

  console.log("[district] cityGj features:", cityGj?.features?.length,
    "| geometry:", cityGj?.features?.[0]?.geometry?.type)

  /* ============ 2) ✅ 拆出当前县区真实形状 ============ */
  const allDistricts = getDistrictsByCity(cityCode.value)
  let districtGj = null
  let parentGj = null

  // ✅ 优先：阿里云 datav ${cityCode}_full.json（每个 feature = 一个县区,真实边界）
  //    适用于山东省.json 没按区/县切分（polygons.length === 1）的场景
  try {
    const fullGj = await loadDistrictGeo(cityCode.value)
    if (fullGj?.features?.length) {
      // 找当前 districtCode 对应的 feature（按 adcode 匹配最准,其次按 name）
      const cur = fullGj.features.find(
        (f) => String(f.properties?.adcode) === String(districtCode.value)
      ) || fullGj.features.find(
        (f) => f.properties?.name === district.value.name
      )
      if (cur) {
        districtGj = { type: "FeatureCollection", features: [cur] }
        parentGj = {
          type: "FeatureCollection",
          features: fullGj.features.filter((f) => f !== cur),
        }
        console.log(`[district] ✅ datav 真实边界: ${cur.properties?.name || district.value.name}, 背景块: ${parentGj.features.length}`)
      }
    }
  } catch (e) {
    console.warn("[district] loadDistrictGeo 失败,降级到本地拆分:", e?.message)
  }

  if (cityGj?.features?.[0]?.geometry && !districtGj) {
    const distItems = (allDistricts.length
      ? allDistricts.map((d) => ({ name: d.name, centroid: d.centroid || d.center }))
      : [{ name: district.value.name, centroid: district.value.center }])

    // ✅ 全量拆分（一次拆出所有县区，当前取高亮块、其余做背景）
    const splitGj = buildDistrictGeoByCentroid(cityGj, distItems)
    if (splitGj?.features?.length) {
      const cur = splitGj.features.find((f) => f.properties?.name === district.value.name)
      if (cur) {
        districtGj = { type: "FeatureCollection", features: [cur] }
        parentGj = {
          type: "FeatureCollection",
          features: splitGj.features.filter((f) => f.properties?.name !== district.value.name),
        }
        console.log(`[district] ✅ 真实拆分成功: ${district.value.name}, 背景块: ${parentGj.features.length}`)
      }
    }

    // ✅ 单块兜底拆分（只拆当前区县，其余不显示）
    if (!districtGj) {
      districtGj = buildSingleDistrictGeo(cityGj, district.value)
      if (districtGj) console.log(`[district] ✅ 单块拆分成功: ${district.value.name}`)
    }
  }

  /* ============ 3) 终极兜底：占位 ============ */
  if (!districtGj?.features?.length) {
    districtGj = buildPlaceholderGeo(district.value.name, district.value.center, 0.3)
    console.warn("[district] ⚠ 使用占位矩形:", district.value.name)
  }
  if (!parentGj?.features?.length && allDistricts.length > 1) {
    const others = allDistricts
      .filter((d) => d.name !== district.value.name)
      .map((d) => ({ name: d.name, centroid: d.centroid || d.center }))
    if (others.length) parentGj = generateBoundaries(others, 0.15)
  }

  stats.value = buildRegionStats(districtCode.value, district.value.name)

  const enShort = getDistrictEnShort(district.value.name)
  const mapName = district.value.name
  const mapNameCN = district.value.name
  const mapEnName = `${enShort} DISTRICT`
  const mapCenterCoord = [district.value.center[0], district.value.center[1] - 0.1]

  emitter.$emit("loadMap", {
    assets,
    // ✅ 当前县区真实形状（3D 挤出高亮，同省/市看板主块效果）
    mapGeoJson: districtGj,
    districtDivisions: null, // 单块，无内部分割
    // ✅ 其余县区真实形状 → 灰色扁平背景（同市级看板"其他城市"效果）
    parentGeoJson: parentGj,
    mapName,
    mapNameCN,
    mapEnName,
    mapCenterCoord,
    mapCfg: {
      autoFit: true,
      hideDistrictDivisions: true,
      // ✅ 县区级看板：去掉光柱和黑色信息点，改用学校标记点展示
      hideBars: true,
      hideTips: true,
      // ✅ 县区级看板：隐藏"区域名标签"(createRegionLabels),
      //    避免 createRegionLabels 给 districtGj 单 feature 创建的"寒亭区"小黑色 tip
      //    (红圈主标题 .map-label 由 hideMapLabel 控制,不冲突)
      hideRegionLabels: true,
      // ✅ 县区级看板：地图中央主标题("寒亭区")等地图动画完成后再显示
      hideMapLabel: true,
      // ✅ 聚焦当前县区：目标跨度更小，块更大（省22 / 市20 / 区县16）
      autoFitTargetSpan: 16,
      // ✅ 用 centroid(几何中心)而不是 center(区政府),保证焦点/飞线落在县区版图正中央
      flyLineCenter: district.value.centroid || district.value.center,
      depth: 0.5,
      cameraStart: [-13.767695123014105, 12.990152163077308, 39.28228164159694],
      cameraEnd: [-0.17427287762525134, 13.678992786206543, 20.688611202093714],
      backgroundColor: 0x102736,
      fogColor: 0x102736,
    },
    provinceData: buildDistrictData(),
  })

  setTimeout(() => {
    mapRef.value?.play()
  }, 200)
}

function getDistrictEnShort(name) {
  return String(name || "").replace(/[区县市]$/, "").toUpperCase()
}

emitter.$on("map-city-click", onMapCityClick)
watch(districtCode, () => { loadRegion() }, { immediate: false })
onMounted(() => { loadRegion() })
onBeforeUnmount(() => {
  emitter.$off("map-city-click", onMapCityClick)
})

function onFilterChange(filters) {
  if (filters.province && filters.province !== provinceCode.value) {
    router.push(`/province/${filters.province}`)
    return
  }
  if (filters.city && filters.city !== cityCode.value) {
    router.push(`/city/${provinceCode.value}/${filters.city}`)
    return
  }
  if (filters.district && filters.district !== districtCode.value) {
    router.push(`/district/${provinceCode.value}/${cityCode.value}/${filters.district}`)
    return
  }
  if (filters.school) {
    router.push(`/school/${provinceCode.value}/${cityCode.value}/${districtCode.value}/${filters.school}`)
  }
}
function onSearch(filters) { onFilterChange(filters) }
</script>
