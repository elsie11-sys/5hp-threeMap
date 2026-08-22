<template>
  <DashboardFrame
    :title="titleText"
    :sub-text="subText"
    :breadcrumb="breadcrumb"
    :parent-route="`/district/${provinceCode}/${cityCode}/${districtCode}`"
    :parent-label="district ? district.name : '县区'"
    :show-back-button="true"
    :disable-province="true"
    :has-bottom-panel="true"
    :show-radar="false"
    :initial-filter="initialFilter"
    :base-stats="stats.baseStats"
    :focus-stats="stats.focusStats"
    @tab-change="onTabChange"
    @filter-change="onFilterChange"
    @search="onSearch"
  >
    <!-- ✅ 学校看板:中央 3D 校园建筑背景图 -->
    <template #map>
      <div class="school-bg">
        <div class="bg-image"></div>
        <div class="bg-mask"></div>
        <div class="bg-vignette"></div>
      </div>
    </template>

    <!-- ✅ 左上:实验中学数据统计(2 块大数字) -->
    <template #leftTop="{ fillParent }">
      <SchoolStatsCards :school="school" :tab="activeTab" :fill-parent="fillParent" />
    </template>
    <!-- ✅ 左中:一人一档·快速查询(搜索 + 表格) -->
    <template #leftMid="{ fillParent }">
      <StudentQueryChart :school="school" :tab="activeTab" :fill-parent="fillParent" />
    </template>
    <!-- ✅ 左下:视力人群分档(与全国总览一致,m-pie 3D 透视饼图) -->
    <template #leftBot="{ fillParent }">
      <VisionPopulationDist :tab="activeTab" :fill-parent="fillParent" />
    </template>

    <!-- ✅ 右上:性别/年级对比(双 Y 轴柱+折线) -->
    <template #rightTop="{ fillParent }">
      <GenderGradeCompareChart :school="school" :tab="activeTab" :fill-parent="fillParent" />
    </template>
    <!-- ✅ 右中:调控结果评估(柱状对比) -->
    <template #rightMid="{ fillParent }">
      <RegulationResultChart :school="school" :tab="activeTab" :fill-parent="fillParent" />
    </template>
    <!-- ✅ 右下:干预跟踪记录 -->
    <template #rightBot="{ fillParent }">
      <InterventionTrackChart :school="school" :tab="activeTab" :fill-parent="fillParent" />
    </template>

    <!-- ✅ 中央下方:年级·班级热力矩阵(全宽,占据 bottom 槽位) -->
    <template #bottom>
      <GradeClassHeatmap :school="school" :tab="activeTab" />
    </template>
  </DashboardFrame>
</template>

<script setup>
import { ref, computed, onMounted, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import DashboardFrame from "@/views/dashboard/DashboardFrame.vue"
import SchoolStatsCards from "@/views/gdMap/components/SchoolStatsCards.vue"
// ✅ 与全国总览一致:使用 m-pie 3D 透视饼图(标题改为"视力人群分档",数据保持原 4 档)
import VisionPopulationDist from "@/views/gdMap/components/VisionPopulationDist.vue"
import StudentQueryChart from "@/views/gdMap/components/StudentQueryChart.vue"
import GenderGradeCompareChart from "@/views/gdMap/components/GenderGradeCompareChart.vue"
import RegulationResultChart from "@/views/gdMap/components/RegulationResultChart.vue"
import GradeClassHeatmap from "@/views/gdMap/components/GradeClassHeatmap.vue"
import InterventionTrackChart from "@/views/gdMap/components/InterventionTrackChart.vue"
import {
  getProvinceByCode, getCityByCode, getDistrictByCode, getSchoolById,
  buildRegionStats,
} from "@/views/gdMap/map/regionData"

const route = useRoute()
const router = useRouter()

const provinceCode = computed(() => String(route.params.provinceCode || ""))
const cityCode = computed(() => String(route.params.cityCode || ""))
const districtCode = computed(() => String(route.params.districtCode || ""))
const schoolId = computed(() => String(route.params.schoolId || ""))

const province = computed(() => getProvinceByCode(provinceCode.value))
const city = computed(() => getCityByCode(cityCode.value))
const district = computed(() => getDistrictByCode(districtCode.value))

// ✅ 当前 tab(与 DashboardFrame 同步)
const activeTab = ref("vision")

function buildFallbackSchool(id) {
  if (!id) return null
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 100000
  const rng = () => { h = (h * 9301 + 49297) % 233280; return h / 233280 }
  const students = 1200 + Math.floor(rng() * 1800)
  const teachers = 90 + Math.floor(rng() * 120)
  const distName = district.value?.name || "本区"
  const idx = id.slice(-2) || "01"
  const cands = ["实验中学", "第一中学", "示范学校", "外国语学校", "高级中学", "附属中学"]
  const name = `${distName}${cands[(h % cands.length)] || "实验中学"}（${idx}号校区）`
  const c = district.value?.center || city.value?.center || province.value?.center || [114, 22.5]
  return {
    id,
    name,
    lng: c[0] + (rng() - 0.5) * 0.05,
    lat: c[1] + (rng() - 0.5) * 0.05,
    students,
    teachers,
    districtCode: districtCode.value,
  }
}

const school = computed(() => getSchoolById(schoolId.value) || buildFallbackSchool(schoolId.value))

// ✅ 顶部统计卡按"当前学校"计算(切学校时实时刷新);与县区/市级看板的"按最细筛选算"行为一致
const stats = ref(buildRegionStats(schoolId.value, school.value?.name || schoolId.value || "学校"))

// ✅ 标题格式与其他看板统一:XX学生健康监测大屏
const titleText = computed(() => school.value ? `${school.value.name}学生健康监测大屏` : "学校健康监测大屏")
// ✅ 副标题统一为全英文,不带中文名称前缀(避免中英混排)
const subText = computed(() => "Student Health Monitoring Dashboard")

const initialFilter = computed(() => ({
  province: provinceCode.value,
  city: cityCode.value,
  district: districtCode.value,
  school: schoolId.value,
}))

const breadcrumb = computed(() => {
  const segs = [{ name: "全国" }]
  if (province.value) segs.push({ name: province.value.name })
  if (city.value) segs.push({ name: city.value.name })
  if (district.value) segs.push({ name: district.value.name })
  if (school.value) segs.push({ name: school.value.name })
  return segs
})

function buildStats() {
  // ✅ 顶部统计按"当前学校"算 — 切换学校时 stats 实时刷新
  //    注意:这里直接读 route 而非 school computed — 避免 watch 触发时 computed 还未同步
  const id = schoolId.value
  const cur = getSchoolById(id) || buildFallbackSchool(id)
  const name = cur?.name || id || "学校"
  stats.value = buildRegionStats(id, name)
}

watch(schoolId, () => buildStats(), { immediate: false })
onMounted(() => buildStats())

function onTabChange(key) {
  if (activeTab.value !== key) {
    activeTab.value = key
  }
}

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
  if (filters.school && filters.school !== schoolId.value) {
    router.push(`/school/${provinceCode.value}/${cityCode.value}/${districtCode.value}/${filters.school}`)
  }
}
function onSearch(filters) { onFilterChange(filters) }
</script>

<style lang="scss" scoped>
.school-bg {
  position: absolute;
  inset: 0;
  overflow: hidden;
}

.bg-image {
  position: absolute;
  inset: 0;
  background-image: url("/assets/images/campus-bg.jpg");
  background-size: cover;
  background-position: center center;
  background-repeat: no-repeat;
  /* 居中略放大,让校园主体正好填满中央 3D 区域 */
  transform: scale(1.05);
  filter: brightness(0.95) contrast(1.08) saturate(1.0);
  animation: bgFloat 30s ease-in-out infinite alternate;
  z-index: 1;
}

@keyframes bgFloat {
  0%   { transform: scale(1.05) translateY(0); }
  100% { transform: scale(1.08) translateY(-1%); }
}

/* ✅ 整体暗化蒙层减薄,让背景图更清晰;仅左右两列区加深以衬托图表 */
.bg-mask {
  position: absolute;
  inset: 0;
  background:
    /* 左侧加深 */
    linear-gradient(90deg,  rgba(2, 16, 38, 0.55) 0%, rgba(2, 16, 38, 0.15) 22%, rgba(2, 16, 38, 0) 38%, rgba(2, 16, 38, 0) 62%, rgba(2, 16, 38, 0.15) 78%, rgba(2, 16, 38, 0.55) 100%),
    /* 顶部压暗 / 底部压暗用于衬托底部热力矩阵 */
    linear-gradient(180deg, rgba(2, 16, 38, 0.45) 0%, rgba(2, 16, 38, 0.0) 18%, rgba(2, 16, 38, 0.0) 55%, rgba(2, 16, 38, 0.75) 100%);
  z-index: 2;
  pointer-events: none;
}

/* 顶部/底部 vignette,让图表与背景之间过渡更自然 */
.bg-vignette {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse at center, transparent 35%, rgba(2, 16, 38, 0.25) 75%, rgba(2, 16, 38, 0.55) 100%);
  z-index: 3;
  pointer-events: none;
}
</style>
