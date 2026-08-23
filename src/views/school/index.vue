<template>
  <DashboardFrame
    :title="titleText"
    :sub-text="subText"
    :breadcrumb="breadcrumb"
    :parent-route="''"
    :parent-label="''"
    :show-back-button="false"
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
    <!-- ✅ 学校看板:中央 3D 校园建筑背景图 + 学校信息面板(默认锁定) -->
    <template #map>
      <div class="school-bg">
        <div class="bg-image"></div>
        <!-- ✅ 深蓝紫色调遮罩(用 mix-blend-mode: multiply 进一步压暗校园图亮色) -->
        <div class="bg-tint"></div>
        <div class="bg-mask"></div>
        <div class="bg-vignette"></div>
        <!-- ✅ 中央学校信息面板:默认锁定,点击解锁按钮后展示 6 项关键数据
             同步 autofit 缩放(transform: scale(autofitScale)),跟 .bottom-panel 严格宽度对齐 -->
        <div
          class="school-center-overlay"
          :style="{ transform: `scale(${autofitScale})`, transformOrigin: 'top left' }"
        >
          <SchoolCenterPanel :school="school" :metric="centerMetric" />
        </div>
      </div>
    </template>

    <!-- ✅ 左上:各年级近视率(横向条形图:近视人数/总人数) -->
    <template #leftTop="{ fillParent }">
      <GradeMyopiaRate :school="school" :tab="activeTab" :fill-parent="fillParent" />
    </template>
    <!-- ✅ 左中:视力人群分档(4 档柱状图,调控前/调控后) -->
    <template #leftMid="{ fillParent }">
      <VisionDistBar :school="school" :tab="activeTab" :fill-parent="fillParent" />
    </template>
    <!-- ✅ 左下:优秀榜(头像 + 两次观测表格) -->
    <template #leftBot="{ fillParent }">
      <ExcellentBoard :school="school" :tab="activeTab" :fill-parent="fillParent" />
    </template>

    <!-- ✅ 右上:试点班级调控前后对比(3 KPI + 男女近视三角图) -->
    <template #rightTop="{ fillParent }">
      <PilotClassCompare :school="school" :tab="activeTab" :fill-parent="fillParent" />
    </template>
    <!-- ✅ 右中:视力数据列表(无序号列,与参考设计一致) -->
    <template #rightMid="{ fillParent }">
      <VisionDataList :school="school" :tab="activeTab" :fill-parent="fillParent" :show-idx="false" />
    </template>
    <!-- ✅ 右下:驻校风采展示(视频播放器) -->
    <template #rightBot="{ fillParent }">
      <SchoolStyleShowcase :school="school" :tab="activeTab" :fill-parent="fillParent" />
    </template>

    <!-- ✅ 中央下方:年级·班级热力矩阵(全宽,占据 bottom 槽位) -->
    <template #bottom>
      <div class="bottom-heatmap-wrap">
        <GradeClassHeatmap :school="school" :tab="activeTab" />
        <!-- ✅ "返回上级地图"按钮:放在热力矩阵的左下角(从 DashboardFrame 移植到此处) -->
        <button
          class="bottom-back-btn"
          :title="`返回${district ? district.name : '上级'}地图`"
          @click="onBottomBack"
          type="button"
        >
          <span class="bottom-back-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <!-- 弧形返回箭头:左上角弧形 + 折角 + 尾巴 -->
              <path d="M9 14L4 9L9 4" stroke="#30DCFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
              <path d="M4 9H14C17.866 9 21 12.134 21 16V20" stroke="#30DCFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
            </svg>
          </span>
          <span class="bottom-back-text">返回上级地图</span>
        </button>
      </div>
    </template>
  </DashboardFrame>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import DashboardFrame from "@/views/dashboard/DashboardFrame.vue"
import GradeMyopiaRate from "@/views/gdMap/components/GradeMyopiaRate.vue"
import VisionDistBar from "@/views/gdMap/components/VisionDistBar.vue"
import ExcellentBoard from "@/views/gdMap/components/ExcellentBoard.vue"
import PilotClassCompare from "@/views/gdMap/components/PilotClassCompare.vue"
import VisionDataList from "@/views/gdMap/components/VisionDataList.vue"
import SchoolStyleShowcase from "@/views/gdMap/components/SchoolStyleShowcase.vue"
import GradeClassHeatmap from "@/views/gdMap/components/GradeClassHeatmap.vue"
import SchoolCenterPanel from "@/views/gdMap/components/SchoolCenterPanel.vue"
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

// ✅ 中央学校信息面板用的"当前 tab 关键指标"(默认视力 = 近视率)
//   name 字段去掉 regionName 前缀(如 "寒亭区近视率" → "近视率"),
//   SchoolCenterPanel 第 4 张卡用此 name 作为 label
const centerMetric = computed(() => {
  const focus = stats.value?.focusStats?.[activeTab.value] || stats.value?.focusStats?.vision
  if (!focus) return { value: 0, unit: "%", name: "近视率" }
  // focus.zh 格式 "XX区近视率/龋齿率/心理问题检出率/超重肥胖率/脊柱弯曲异常率",
  // 去掉前缀(到最后一个 区/市/县/省/镇/乡/州)
  const name = focus.zh.replace(/^.*?(?:市|区|县|省|镇|乡|州)/, "") || focus.zh
  return { ...focus, name }
})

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
// ✅ 中央学校信息面板返回上级(SchoolCenterPanel @back)
function onSchoolBack() { /* 跳转由 SchoolCenterPanel 内部 router.push 完成 */ }

// ✅ 底部"返回上级地图"按钮:跳转到当前学校所属县区
function onBottomBack() {
  router.push(`/district/${provinceCode.value}/${cityCode.value}/${districtCode.value}`)
}

// ✅ 同步 autofit 缩放:监听 #large-screen-wrap 实际尺寸算出缩放比,
//   让 .school-center-overlay 跟 .bottom-panel 同步缩放,确保两者宽度严格对齐
const autofitScale = ref(1)
let autofitRo = null
function updateAutofitScale() {
  const wrap = document.getElementById("large-screen-wrap")
  if (wrap && wrap.offsetWidth > 0) {
    autofitScale.value = wrap.offsetWidth / 1920
  }
}
onMounted(() => {
  updateAutofitScale()
  // ✅ 监听 #large-screen-wrap 尺寸变化(autofit 触发时 wrap.offsetWidth 会变)
  const wrap = document.getElementById("large-screen-wrap")
  if (wrap && typeof ResizeObserver !== "undefined") {
    autofitRo = new ResizeObserver(() => updateAutofitScale())
    autofitRo.observe(wrap)
  } else {
    // 兜底:监听 window resize
    window.addEventListener("resize", updateAutofitScale)
  }
})
onBeforeUnmount(() => {
  if (autofitRo) autofitRo.disconnect()
  window.removeEventListener("resize", updateAutofitScale)
})
</script>

<style lang="scss" scoped>
.school-bg {
  position: absolute;
  inset: 0;
  overflow: hidden;
  /* ✅ 参考县区级 #102736 深蓝调,学校级底色用同色系径向渐变并整体再压暗一档,
     避免校园图过亮抢走前景内容 */
  background:
    radial-gradient(ellipse 90% 80% at center 50%,
      #0d2238 0%,
      #08192c 40%,
      #05121e 70%,
      #020a12 100%
    );
}

/* ✅ 科技感网格:细微的网格线叠加,跟县区看板统一 */
.school-bg::before {
  content: "";
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(80, 160, 240, 0.05) 1px, transparent 1px),
    linear-gradient(90deg, rgba(80, 160, 240, 0.05) 1px, transparent 1px);
  background-size: 40px 40px;
  z-index: 0.5;
  pointer-events: none;
}

.bg-image {
  position: absolute;
  inset: 0;
  background-image: url("/assets/images/campus-bg.jpg");
  background-size: cover;
  background-position: center center;
  background-repeat: no-repeat;
  transform: scale(1.1);
  /* ✅ 校园图微压暗 + 弱化紫色:遮罩接近透明后继续提亮;
     hue-rotate 200→180 更偏青冷少紫,saturate 0.4→0.22 整体更中性 */
  filter: brightness(0.6) contrast(1.2) saturate(0.22) hue-rotate(180deg);
  opacity: 0.85;
  animation: bgFloat 30s ease-in-out infinite alternate;
  z-index: 1;
}

@keyframes bgFloat {
  0%   { transform: scale(1.1) translateY(0); }
  100% { transform: scale(1.13) translateY(-1%); }
}

/* ✅ 深蓝色调遮罩:multiply 让深蓝与校园图相乘,统一色调(alpha 再砍一半,接近无色) */
.bg-tint {
  position: absolute;
  inset: 0;
  z-index: 1.5;
  pointer-events: none;
  mix-blend-mode: multiply;
  background:
    radial-gradient(ellipse 80% 70% at center 50%,
      rgba(16, 39, 54, 0.05) 0%,
      rgba(8, 20, 32, 0.08) 50%,
      rgba(2, 6, 14, 0.18) 100%
    );
}

/* ✅ 整体暗化蒙层:四周压暗衬托图表(alpha 再砍一半,接近无色) */
.bg-mask {
  position: absolute;
  inset: 0;
  background:
    /* 左右稍加深(alpha 0.1→0.05,中间 0.03→0.02) */
    linear-gradient(90deg,  rgba(2, 8, 22, 0.05) 0%, rgba(2, 8, 22, 0.02) 22%, rgba(2, 8, 22, 0) 38%, rgba(2, 8, 22, 0) 62%, rgba(2, 8, 22, 0.02) 78%, rgba(2, 8, 22, 0.05) 100%),
    /* 顶部/底部稍压暗(顶 0.06→0.03,底 0.14→0.08) */
    linear-gradient(180deg, rgba(2, 8, 22, 0.03) 0%, rgba(2, 8, 22, 0.0) 18%, rgba(2, 8, 22, 0.0) 50%, rgba(2, 8, 22, 0.08) 100%);
  z-index: 2;
  pointer-events: none;
}

/* 边缘暗角(alpha 再砍一半,接近无色) */
.bg-vignette {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse 70% 60% at center 50%,
      transparent 0%,
      transparent 45%,
      rgba(2, 8, 22, 0.02) 80%,
      rgba(2, 8, 22, 0.06) 100%
    );
  z-index: 3;
  pointer-events: none;
}

/* ✅ 中央学校信息面板:与底部"年级班级视力热力矩阵"严格对齐(1000×380)
   容器位置 left:460 right:460 top:240 bottom:460 → 范围 240-620(视口 1080),
   bottom-panel 范围 640-1020,两者高度相等 380px,中间留 20px 间隙,
   不盖住左右图表(0-460)、顶部 header+统计卡(0-240)、底部 heatmap(640-1020) */
.school-center-overlay {
  position: absolute;
  left: 460px;
  right: 460px;
  top: 240px;
  bottom: 460px;
  z-index: 5;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  pointer-events: none;
  background: transparent;
  border: none;
  box-shadow: none;
  backdrop-filter: none;
  & > * { pointer-events: auto; }
}

/* ✅ 底部"返回上级地图"按钮容器:相对定位让按钮能绝对定位 */
.bottom-heatmap-wrap {
  position: relative;
  width: 100%;
  height: 100%;
}

/* ✅ "返回上级地图"按钮:绝对定位在热力矩阵的左下角(图参样式:大字体 + 强发光 + 蓝紫渐变) */
.bottom-back-btn {
  position: absolute;
  left: 10px;
  bottom: 10px;
  z-index: 10;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 18px;
  font-size: 16px;
  letter-spacing: 2px;
  font-weight: 700;
  color: #fff;
  /* ✅ 深蓝紫色调渐变背景,比之前更紫一些(图参效果) */
  background: linear-gradient(135deg,
    rgba(35, 30, 100, 0.6) 0%,
    rgba(20, 20, 80, 0.75) 50%,
    rgba(10, 10, 50, 0.85) 100%
  );
  border: 1px solid rgba(80, 130, 255, 0.55);
  border-radius: 4px;
  cursor: pointer;
  user-select: none;
  transition: all 0.25s ease;
  font-family: "PingFangSc", "Microsoft YaHei", sans-serif;
  /* ✅ 强烈的多层蓝色发光 */
  text-shadow:
    0 0 6px rgba(120, 200, 255, 0.9),
    0 0 12px rgba(48, 180, 255, 0.7),
    0 0 24px rgba(48, 180, 255, 0.5);
  box-shadow:
    0 0 10px rgba(80, 130, 255, 0.35),
    0 0 22px rgba(48, 180, 255, 0.2),
    inset 0 1px 0 rgba(120, 200, 255, 0.15);
  &:hover {
    background: linear-gradient(135deg,
      rgba(45, 40, 130, 0.7) 0%,
      rgba(28, 28, 100, 0.85) 50%,
      rgba(15, 15, 70, 0.95) 100%
    );
    border-color: rgba(120, 180, 255, 0.9);
    box-shadow:
      0 0 14px rgba(120, 180, 255, 0.55),
      0 0 32px rgba(48, 180, 255, 0.35),
      inset 0 1px 0 rgba(120, 200, 255, 0.25);
    text-shadow:
      0 0 8px rgba(160, 220, 255, 1),
      0 0 16px rgba(80, 200, 255, 0.8),
      0 0 32px rgba(80, 200, 255, 0.6);
  }
  &:active { transform: translateY(1px); }
}
.bottom-back-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  flex-shrink: 0;
  /* ✅ 图标也带蓝色发光 */
  filter: drop-shadow(0 0 4px rgba(120, 200, 255, 0.9))
          drop-shadow(0 0 10px rgba(48, 180, 255, 0.6));
}
.bottom-back-text {
  white-space: nowrap;
  font-weight: 700;
}
</style>
