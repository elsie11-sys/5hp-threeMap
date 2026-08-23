<template>
  <div class="large-screen" :class="{ 'has-bottom-panel': hasBottomPanel }">
    <!-- 背景地图插槽 -->
    <div class="map-slot">
      <slot name="map" />
    </div>

    <div class="large-screen-wrap" id="large-screen-wrap">
      <m-header :title="title" :sub-text="subText">
        <template #right>
          <div class="m-header-time">
            <div class="time-icon">⏱</div>
            <div class="time-info">
              <div class="time-row time-row-1">
                <span class="time-date">{{ currentTime.date }}</span>
                <span class="time-week">{{ currentTime.week }}</span>
              </div>
              <div class="time-row time-row-2">{{ currentTime.clock }}</div>
            </div>
          </div>
        </template>
      </m-header>

      <!-- ✅ 筛选栏：5 个页面统一（省/市/区县/学校）级联下拉 + 搜索/重置 -->
      <!-- ✅ filterStyleMode="light" 时挂浅色样式类：优化筛选条件背景色 -->
      <div class="top-menu filter-bar" :class="{ 'filter-bar--light': filterStyleMode === 'light' }">
        <div class="filter-col">
          <div class="filter-bar-inner">
            <!-- 省份 -->
            <a-select
              v-model:value="localFilters.province"
              placeholder="请选择省份"
              allow-clear
              show-search
              :filter-option="filterSelectOption"
              :loading="loading.province"
              class="filter-select"
              popup-class-name="dark-dropdown-panel"
              :disabled="disableProvince"
              v-select-title="selectedProvinceLabel"
              @change="onProvinceChange"
            >
              <a-select-option v-for="item in options.province" :key="item.code" :value="item.code" :title="item.name">
                {{ item.name }}
              </a-select-option>
            </a-select>

            <!-- 城市 -->
            <a-select
              v-model:value="localFilters.city"
              placeholder="请选择城市"
              allow-clear
              show-search
              :filter-option="filterSelectOption"
              :loading="loading.city"
              :disabled="!localFilters.province"
              class="filter-select"
              popup-class-name="dark-dropdown-panel"
              v-select-title="selectedCityLabel"
              @change="onCityChange"
            >
              <a-select-option v-for="item in options.city" :key="item.code" :value="item.code" :title="item.name">
                {{ item.name }}
              </a-select-option>
            </a-select>

            <!-- 区县 -->
            <a-select
              v-model:value="localFilters.district"
              placeholder="请选择区县"
              allow-clear
              show-search
              :filter-option="filterSelectOption"
              :loading="loading.district"
              :disabled="!localFilters.city"
              class="filter-select"
              popup-class-name="dark-dropdown-panel"
              v-select-title="selectedDistrictLabel"
              @change="onDistrictChange"
            >
              <a-select-option v-for="item in options.district" :key="item.code" :value="item.code" :title="item.name">
                {{ item.name }}
              </a-select-option>
            </a-select>

            <!-- 学校 -->
            <a-select
              v-model:value="localFilters.school"
              placeholder="请选择学校"
              allow-clear
              show-search
              :filter-option="filterSelectOption"
              :loading="loading.school"
              :disabled="!localFilters.district"
              class="filter-select"
              popup-class-name="dark-dropdown-panel"
              v-select-title="selectedSchoolLabel"
            >
              <a-select-option v-for="item in options.school" :key="item.id" :value="item.id" :title="item.name">
                {{ item.name }}
              </a-select-option>
            </a-select>

            <!-- 按钮组 -->
            <div class="filter-actions">
              <a-button type="primary" :loading="searchLoading" @click="handleSearch" class="tech-btn primary">
                搜索
              </a-button>
              <a-button @click="handleReset" class="tech-btn default">
                重置
              </a-button>
            </div>
          </div>

          <!-- 统计卡行 -->
          <div class="count-card-inner">
            <mCountCard
              v-for="(item, index) in currentStats"
              :info="item"
              :key="index + '-' + activeTab"
            ></mCountCard>
          </div>
        </div>
      </div>

      <!-- 左侧 -->
      <div class="left-wrap" :class="{ 'is-short': hasBottomPanel }">
        <div class="left-wrap-3d">
          <div
            v-for="slot in leftSlots"
            :key="slot.key"
            :data-slot="slot.key"
            class="slot-cell"
            :class="{ 'is-hovered': hoveredSlot === slot.key, 'is-dimmed': hoveredSlot && hoveredSlot !== slot.key }"
            @mouseenter="hoveredSlot = slot.key"
          >
            <div v-show="hoveredSlot !== slot.key" class="slot-cell-inner">
              <slot :name="slot.key">
                <component :is="slot.fallback" :tab="activeTab" />
              </slot>
            </div>
          </div>
        </div>
      </div>

      <!-- 右侧 -->
      <div class="right-wrap" :class="{ 'is-short': hasBottomPanel }">
        <div class="right-wrap-3d">
          <div
            v-for="slot in rightSlots"
            :key="slot.key"
            :data-slot="slot.key"
            class="slot-cell"
            :class="{ 'is-hovered': hoveredSlot === slot.key, 'is-dimmed': hoveredSlot && hoveredSlot !== slot.key }"
            @mouseenter="hoveredSlot = slot.key"
          >
            <div v-show="hoveredSlot !== slot.key" class="slot-cell-inner">
              <slot :name="slot.key">
                <component :is="slot.fallback" :tab="activeTab" />
              </slot>
            </div>
          </div>
        </div>
      </div>

      <!-- ✅ Hover-放大浮层：用 Teleport 渲染到 body，避开 autofit scale 的裁剪 -->
      <Teleport to="body">
        <Transition name="zoom">
          <div
            v-if="hoveredSlot"
            class="zoom-overlay"
            @click.self="closeZoomNow"
          >
            <div
              class="zoom-card"
              @click.stop
              @mouseenter="cancelZoomClose"
              @mouseleave="scheduleZoomClose"
            >
              <div class="zoom-card-head">
                <span class="zoom-card-title">{{ hoveredTitle }}</span>
                <span class="zoom-card-hint">移出放大区自动关闭 · 点击空白处立即关闭</span>
              </div>
              <div class="zoom-card-body">
                <!-- ✅ 父组件传了 slot 用父组件的;没传用 fallback(撑满大屏) -->
                <!-- ✅ 通过 scoped slot 把 fillParent 显式以 true 透传给用户自己写的 slot 组件,让它们也能填满大屏 -->
                <slot :name="hoveredSlot" :fill-parent="true">
                  <component
                    :is="hoveredFallback"
                    :tab="activeTab"
                    :fill-parent="true"
                  />
                </slot>
              </div>
            </div>
          </div>
        </Transition>
      </Teleport>

      <!-- ✅ 中央下方全宽槽位(学校看板放年级·班级热力矩阵;其他页面不用就不渲染) -->
      <div v-if="hasBottomPanel" class="bottom-panel">
        <slot name="bottom" />
      </div>

      <div class="bottom-tray">
        <mSvglineAnimation class="bottom-svg-line-left" :width="721" :height="57" color="#30DCFF"
          :strokeWidth="2" :dir="[0, 1]" :length="50"
          path="M1 56.6105C1 31.5123 185.586 10.0503 451.904 1.35519C458.942 1.12543 465.781 4.00883 470.505 9.22964L484.991 25.2383C487.971 28.4775 492.938 30.4201 498.254 30.4201H720.142">
        </mSvglineAnimation>
        <mSvglineAnimation class="bottom-svg-line-left bottom-svg-line-right" :width="721" :height="57"
          color="#30DCFF" :strokeWidth="2" :dir="[0, 1]" :length="50"
          path="M1 56.6105C1 31.5123 185.586 10.0503 451.904 1.35519C458.942 1.12543 465.781 4.00883 470.505 9.22964L484.991 25.2383C487.971 28.4775 492.938 30.4201 498.254 30.4201H720.142">
        </mSvglineAnimation>
        <div class="bottom-tray-arrow">
          <img src="@/assets/images/bottom-menu-arrow-big.svg" alt="" />
          <img src="@/assets/images/bottom-menu-arrow-small.svg" alt="" />
        </div>
        <div class="bottom-menu">
          <div v-for="tab in healthTabs" :key="tab.key" class="bottom-menu-item"
            :class="{ 'is-active': activeTab === tab.key }" @click="handleTabChange(tab.key)">
            <span>{{ tab.label }}</span>
          </div>
        </div>
        <div class="bottom-tray-arrow is-reverse">
          <img src="@/assets/images/bottom-menu-arrow-big.svg" alt="" />
          <img src="@/assets/images/bottom-menu-arrow-small.svg" alt="" />
        </div>
      </div>

      <div v-if="showRadar" class="bottom-radar"><mRadar></mRadar></div>
      <div class="large-screen-left-zsline"></div>
      <div class="large-screen-right-zsline"></div>
    </div>

    <!-- ✅ 左下角返回上级地图按钮（在地图出现后显示） -->
    <button
      v-if="parentRoute"
      class="back-to-parent-map"
      :class="{ 'is-visible': computedShowBackButton }"
      @click="goBackToParent"
      :title="`返回${parentLabel || '上级地图'}`"
    >
      <span class="back-icon">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <!-- 弧形返回箭头：左上角弧形 + 折角 + 尾巴 -->
          <path d="M9 14L4 9L9 4" stroke="#30DCFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
          <path d="M4 9H14C17.866 9 21 12.134 21 16V20" stroke="#30DCFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        </svg>
      </span>
      <span class="back-text">返回上级地图</span>
    </button>

    <!-- loading -->
    <div class="loading" v-show="showLoading">
      <div class="loading-text">
        <span style="--index: 1">L</span><span style="--index: 2">O</span>
        <span style="--index: 3">A</span><span style="--index: 4">D</span>
        <span style="--index: 5">I</span><span style="--index: 6">N</span>
        <span style="--index: 7">G</span>
      </div>
      <div class="loading-progress">
        <span class="value">{{ loadProgress }}</span><span class="unit">%</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount } from "vue"
import { useRouter } from "vue-router"
import mHeader from "@/components/mHeader/index.vue"
import mCountCard from "@/components/mCountCard/index.vue"
import mRadar from "@/components/mRadar/index.vue"
import mSvglineAnimation from "@/components/mSvglineAnimation/index.vue"
import MyopiaTrendChart from "@/views/gdMap/components/MyopiaTrendChart.vue"
import RegionalMyopiaRate from "@/views/gdMap/components/RegionalMyopiaRate.vue"
import VisionPopulationDist from "@/views/gdMap/components/VisionPopulationDist.vue"
import StageMyopiaRate from "@/views/gdMap/components/StageMyopiaRate.vue"
import VisionDataList from "@/views/gdMap/components/VisionDataList.vue"
import SchoolStyleShowcase from "@/views/gdMap/components/SchoolStyleShowcase.vue"
import {
  PROVINCES, GUANGDONG_CITIES, GUANGZHOU_DISTRICTS, DISTRICT_SCHOOLS,
  PROVINCE_CITIES, CITY_DISTRICTS,
} from "@/views/gdMap/map/regionData"
import { loadDistrictGeo } from "@/views/gdMap/map/geoLoader"
import gsap from "gsap"
import emitter from "@/utils/emitter"
import autofit from "autofit.js"

const props = defineProps({
  title: { type: String, required: true },
  subText: { type: String, default: "" },
  breadcrumb: { type: Array, default: () => [] },
  // ✅ 上一级地图：用于左下角返回按钮
  parentRoute: { type: String, default: "" },
  parentLabel: { type: String, default: "上级地图" },
  // ✅ 筛选初始值
  initialFilter: {
    type: Object,
    default: () => ({ province: undefined, city: undefined, district: undefined, school: undefined }),
  },
  // ✅ 是否禁用省份下拉（看板级以下禁止更改上级）
  disableProvince: { type: Boolean, default: false },
  // ✅ 是否显示返回按钮（地图出现后再显示）
  showBackButton: { type: Boolean, default: false },
  baseStats: { type: Array, default: () => [] },
  focusStats: { type: Object, default: () => ({}) },
  loading: { type: Boolean, default: false },
  loadProgress: { type: Number, default: 0 },
  // ✅ 是否启用底部全宽槽位(学校看板用,启用时左右两列自动缩短让出空间)
  hasBottomPanel: { type: Boolean, default: false },
  // ✅ 是否显示右下角雷达装饰(学校看板用 false 避免压住干预跟踪表)
  showRadar: { type: Boolean, default: true },
  // ✅ 新增：筛选栏样式模式 dark(默认深色) / light(浅色白底选择器,同设计稿)
  filterStyleMode: { type: String, default: "dark" },
})
const emit = defineEmits(["tabChange", "back", "ready", "filterChange", "search", "reset"])

const router = useRouter()
const currentTime = ref({ date: "", week: "", clock: "" })
let timeTimer = null
const activeTab = ref("vision")
const searchLoading = ref(false)
// ✅ 内部维护返回按钮显示状态（由 mapPlayComplete 事件控制）
const showBackButtonLocal = ref(false)
const computedShowBackButton = computed({
  get: () => props.showBackButton || showBackButtonLocal.value,
  set: (v) => { showBackButtonLocal.value = v },
})

// ✅ Hover-放大:延迟关闭定时器
//    鼠标移出 .zoom-card 时不立即关,给 200ms 缓冲让用户从原 slot-cell 移到浮层
//    (解决 fixed 浮层抢 pointer events 导致原 slot-cell 触发 mouseleave 引发的频闪)
let zoomCloseTimer = null
function scheduleZoomClose() {
  clearTimeout(zoomCloseTimer)
  zoomCloseTimer = setTimeout(() => { hoveredSlot.value = null; zoomCloseTimer = null }, 200)
}
function cancelZoomClose() {
  if (zoomCloseTimer) { clearTimeout(zoomCloseTimer); zoomCloseTimer = null }
}
function closeZoomNow() {
  cancelZoomClose()
  hoveredSlot.value = null
}
// ✅ 内部 loading 状态：默认 false（按需求不再显示加载蒙层；全国总览的 loading 在 gdMap/index.vue 独立实现）
const internalLoading = ref(false)
const showLoading = computed(() => props.loading || internalLoading.value)
// onBeforeUnmount 钩子里需要取消的 emitter 监听器
const onBeforeUnmountRegistrations = []

const healthTabs = [
  { key: "vision", label: "视力" },
  { key: "oral", label: "口腔" },
  { key: "mental", label: "心理" },
  { key: "weight", label: "体重" },
  { key: "spine", label: "脊柱" },
]

// ✅ 4 个下拉的本地状态
const localFilters = reactive({
  province: props.initialFilter.province,
  city: props.initialFilter.city,
  district: props.initialFilter.district,
  school: props.initialFilter.school,
})

// ✅ Hover-放大:6 个槽位的元数据(名称 + 默认 fallback 组件)
const leftSlots = [
  { key: "leftTop", label: "各教育阶段近视率对比趋势", fallback: MyopiaTrendChart },
  { key: "leftMid", label: "区域近视率", fallback: RegionalMyopiaRate },
  { key: "leftBot", label: "视力人群分档", fallback: VisionPopulationDist },
]
const rightSlots = [
  { key: "rightTop", label: "各教育阶段近视率", fallback: StageMyopiaRate },
  { key: "rightMid", label: "视力数据列表", fallback: VisionDataList },
  { key: "rightBot", label: "驻校风采展示", fallback: SchoolStyleShowcase },
]
const allSlots = computed(() => [...leftSlots, ...rightSlots])
const hoveredSlot = ref(null)
// ✅ 标题从实际 hover 的 cell 内 m-card 读(子页面可能用同一个槽位装不同组件,如 school 页 leftBot 装 ExcellentBoard)
//    兜底回落到 allSlots.label(用于没有 m-card-hd-title 的 cell)
const hoveredTitle = ref("")
function refreshHoveredTitle(key) {
  if (!key) { hoveredTitle.value = ""; return }
  // 1) 优先取当前 cell 内的 m-card 标题
  if (typeof document !== "undefined") {
    const cell = document.querySelector(`.slot-cell[data-slot="${key}"]`)
    const t = cell?.querySelector(".m-card-hd-title")
    if (t && t.textContent.trim()) {
      hoveredTitle.value = t.textContent.trim()
      return
    }
  }
  // 2) 兜底:用 slots 数组的默认 label
  hoveredTitle.value = allSlots.value.find((s) => s.key === key)?.label || ""
}
watch(hoveredSlot, (k) => refreshHoveredTitle(k), { immediate: true })
// 子页面切换 tab / 路由后 m-card 可能重渲,刷新一下标题
watch(activeTab, () => { if (hoveredSlot.value) refreshHoveredTitle(hoveredSlot.value) })
const hoveredFallback = computed(() => {
  if (!hoveredSlot.value) return null
  return allSlots.value.find((s) => s.key === hoveredSlot.value)?.fallback || null
})

// ✅ 给 v-select-title 用的"当前选中的 option 文字"
const selectedProvinceLabel = computed(() => findOptionLabel(options.province, localFilters.province))
const selectedCityLabel     = computed(() => findOptionLabel(options.city, localFilters.city))
const selectedDistrictLabel = computed(() => findOptionLabel(options.district, localFilters.district))
const selectedSchoolLabel   = computed(() => findOptionLabel(options.school, localFilters.school))
function findOptionLabel(list, code) {
  if (!code || !Array.isArray(list)) return ""
  const hit = list.find((x) => x?.code === code || x?.id === code)
  return hit?.name || ""
}

const options = reactive({ province: [], city: [], district: [], school: [] })
const loading = reactive({ province: false, city: false, district: false, school: false })

// ✅ 同步 initialFilter prop 变化 → 本地（并补加载级联 options,保证回显正常）
watch(() => props.initialFilter, (val) => {
  localFilters.province = val.province
  localFilters.city = val.city
  localFilters.district = val.district
  localFilters.school = val.school
  initFilter()
}, { deep: true })

const ALL_PROVINCES = Object.entries(PROVINCES).map(([code, p]) => ({ code, name: p.name }))

const currentStats = computed(() => {
  const items = []
  if (Array.isArray(props.baseStats)) items.push(...props.baseStats.filter(Boolean))
  const focus = props.focusStats?.[activeTab.value] || props.focusStats?.vision
  if (focus) items.push(focus)
  return items
})

function handleTabChange(key) {
  if (activeTab.value !== key) {
    activeTab.value = key
    emit("tabChange", key)
    emitter.$emit("map-tab-change", key)
  }
}

function goBackToParent() {
  if (!props.parentRoute) return
  emit("back")
  router.push(props.parentRoute)
}

// ✅ 通用下拉模糊过滤 — 同时支持纯文字 children 和 VNode 数组 children
//    匹配规则: input 命中 option 标题(name/拼音首字母/中文)
function filterSelectOption(input, option) {
  if (!input) return true
  const needle = String(input).toLowerCase().trim()
  if (!needle) return true
  // 1) 优先用 title 属性(我们给每个 option 都加了 :title)
  if (option.title) {
    return String(option.title).toLowerCase().includes(needle)
  }
  // 2) 兜底:从 children VNode 树里抠文字
  try {
    const collect = (node) => {
      if (node == null || node === false) return ""
      if (typeof node === "string" || typeof node === "number") return String(node)
      if (Array.isArray(node)) return node.map(collect).join("")
      if (typeof node === "object") {
        if (typeof node.children === "string") return node.children
        if (node.children) return collect(node.children)
      }
      return ""
    }
    const text = collect(option.children)
    return text.toLowerCase().includes(needle)
  } catch (e) {
    return true
  }
}

// ✅ 加载省份列表
async function loadProvinces() {
  loading.province = true
  try {
    options.province = ALL_PROVINCES
  } finally {
    loading.province = false
  }
}

// ✅ 加载城市列表（按省份）— 优先级: 1)本地真实 2) datav 远程 3) 占位
async function loadCities(provinceCode) {
  loading.city = true
  try {
    // 1) 广东省完整 21 市
    if (provinceCode === "440000") {
      options.city = GUANGDONG_CITIES.map((c) => ({ code: c.code, name: c.name }))
      return
    }
    // 2) PROVINCE_CITIES 静态数据(山东 10 市、河南 18 市等,看 regionData.js)
    const localCities = PROVINCE_CITIES?.[provinceCode]
    if (localCities?.length) {
      options.city = localCities.map((c) => ({ code: c.code, name: c.name }))
      return
    }
    // 3) datav 远程拉取(本地 ${code}_full.json,兜底 https://geo.datav.aliyun.com/.../${code}_full.json)
    try {
      const fullGj = await loadDistrictGeo(provinceCode)
      if (fullGj?.features?.length) {
        options.city = fullGj.features.map((f) => ({
          code: String(f.properties?.adcode ?? ""),
          name: f.properties?.name ?? "",
        }))
        return
      }
    } catch (e) {
      console.warn("[DashboardFrame] loadCities datav 拉取失败:", e?.message)
    }
    // 4) 占位(完全没有数据时)
    options.city = [
      { code: `${provinceCode}0001`, name: `${getProvinceName(provinceCode)}市辖区1` },
      { code: `${provinceCode}0002`, name: `${getProvinceName(provinceCode)}市辖区2` },
      { code: `${provinceCode}0003`, name: `${getProvinceName(provinceCode)}市辖区3` },
      { code: `${provinceCode}0004`, name: `${getProvinceName(provinceCode)}市辖区4` },
      { code: `${provinceCode}0005`, name: `${getProvinceName(provinceCode)}市辖区5` },
    ]
  } finally {
    loading.city = false
  }
}

// ✅ 加载区县列表（按城市）— 优先级: 1)本地真实 2) datav 远程 3) 占位
async function loadDistricts(provinceCode, cityCode) {
  loading.district = true
  try {
    // 1) 广州市完整 11 区
    if (provinceCode === "440000" && cityCode === "440100") {
      options.district = GUANGZHOU_DISTRICTS.map((d) => ({ code: d.code, name: d.name }))
      return
    }
    // 2) CITY_DISTRICTS 静态数据(山东省 10 市 + 4 直辖市 + 8 核心市 + 8 其他市)
    const localDistricts = CITY_DISTRICTS?.[cityCode]
    if (localDistricts?.length) {
      options.district = localDistricts.map((d) => ({ code: d.code, name: d.name }))
      return
    }
    // 3) datav 远程拉取
    try {
      const fullGj = await loadDistrictGeo(cityCode)
      if (fullGj?.features?.length) {
        options.district = fullGj.features.map((f) => ({
          code: String(f.properties?.adcode ?? ""),
          name: f.properties?.name ?? "",
        }))
        return
      }
    } catch (e) {
      console.warn("[DashboardFrame] loadDistricts datav 拉取失败:", e?.message)
    }
    // 4) 占位
    options.district = [
      { code: `${cityCode}01`, name: `${getCityName(provinceCode, cityCode)}区A` },
      { code: `${cityCode}02`, name: `${getCityName(provinceCode, cityCode)}区B` },
      { code: `${cityCode}03`, name: `${getCityName(provinceCode, cityCode)}区C` },
      { code: `${cityCode}04`, name: `${getCityName(provinceCode, cityCode)}区D` },
    ]
  } finally {
    loading.district = false
  }
}

async function loadSchools(provinceCode, cityCode, districtCode) {
  loading.school = true
  try {
    if (DISTRICT_SCHOOLS[districtCode]) {
      options.school = DISTRICT_SCHOOLS[districtCode].map((s) => ({ id: s.id, name: s.name }))
    } else {
      // 占位：基于 districtCode 生成稳定 id
      options.school = [
        { id: `${districtCode}01`, name: `${getDistrictName(provinceCode, cityCode, districtCode)}示范学校` },
        { id: `${districtCode}02`, name: `${getDistrictName(provinceCode, cityCode, districtCode)}第一中学` },
        { id: `${districtCode}03`, name: `${getDistrictName(provinceCode, cityCode, districtCode)}实验小学` },
        { id: `${districtCode}04`, name: `${getDistrictName(provinceCode, cityCode, districtCode)}外国语学校` },
      ]
    }
  } finally {
    loading.school = false
  }
}

function getProvinceName(code) {
  return PROVINCES[code]?.name || "本省"
}
function getCityName(provinceCode, cityCode) {
  if (provinceCode === "440000") {
    return GUANGDONG_CITIES.find((c) => c.code === cityCode)?.name || "本市"
  }
  return "本市"
}
function getDistrictName(provinceCode, cityCode, districtCode) {
  if (provinceCode === "440000" && cityCode === "440100") {
    return GUANGZHOU_DISTRICTS.find((d) => d.code === districtCode)?.name || "本区"
  }
  return "本区"
}

async function onProvinceChange(val) {
  localFilters.city = undefined
  localFilters.district = undefined
  localFilters.school = undefined
  options.city = []
  options.district = []
  options.school = []
  if (val) {
    await loadCities(val)
  }
  emit("filterChange", { ...localFilters })
}

async function onCityChange(val) {
  localFilters.district = undefined
  localFilters.school = undefined
  options.district = []
  options.school = []
  if (val && localFilters.province) {
    await loadDistricts(localFilters.province, val)
  }
  emit("filterChange", { ...localFilters })
}

async function onDistrictChange(val) {
  localFilters.school = undefined
  options.school = []
  if (val && localFilters.province && localFilters.city) {
    await loadSchools(localFilters.province, localFilters.city, val)
  }
  emit("filterChange", { ...localFilters })
}

async function handleSearch() {
  searchLoading.value = true
  try {
    emit("search", { ...localFilters })
  } finally {
    searchLoading.value = false
  }
}

function handleReset() {
  localFilters.province = undefined
  localFilters.city = undefined
  localFilters.district = undefined
  localFilters.school = undefined
  options.city = []
  options.district = []
  options.school = []
  emit("reset")
  emit("filterChange", { ...localFilters })
}

// ✅ 初始化：加载省份 + 当前已选项的级联数据
// ✅ 修复省份不显示：严格按 省→市→区→校 顺序 await 加载,
//    确保 a-select 的 options 先于/同步于 value 就绪,回显正常
async function initFilter() {
  await loadProvinces()
  if (localFilters.province) {
    await loadCities(localFilters.province)
    if (localFilters.city) {
      await loadDistricts(localFilters.province, localFilters.city)
      if (localFilters.district) {
        await loadSchools(localFilters.province, localFilters.city, localFilters.district)
      }
    }
  }
}

watch(activeTab, () => {
  // 触发计数卡重新计算
})

onMounted(() => {
  const weekdays = ["日", "一", "二", "三", "四", "五", "六"]
  const updateTime = () => {
    const now = new Date()
    const yyyy = now.getFullYear()
    const mm = String(now.getMonth() + 1).padStart(2, "0")
    const dd = String(now.getDate()).padStart(2, "0")
    const hh = String(now.getHours()).padStart(2, "0")
    const mi = String(now.getMinutes()).padStart(2, "0")
    const ss = String(now.getSeconds()).padStart(2, "0")
    currentTime.value = {
      date: `${yyyy}-${mm}-${dd}`,
      week: `周${weekdays[now.getDay()]}`,
      clock: `${hh}:${mi}:${ss}`,
    }
  }
  updateTime()
  timeTimer = setInterval(updateTime, 1000)

  try {
    autofit.init({ dh: 1080, dw: 1920, el: "#large-screen-wrap", resize: true })
  } catch (e) {
    console.warn("[DashboardFrame] autofit 初始化失败", e)
  }

  // 初始化筛选数据
  initFilter()

  // ✅ 监听地图入场完成事件：World.js / regionMap.js 播放完后才显示返回按钮
  const onMapReady = () => {
    showBackButtonLocal.value = true
    internalLoading.value = false
  }
  emitter.$on("mapPlayComplete", onMapReady)
  emitter.$on("regionMapPlayComplete", onMapReady)
  onBeforeUnmountRegistrations.push(() => {
    emitter.$off("mapPlayComplete", onMapReady)
    emitter.$off("regionMapPlayComplete", onMapReady)
  })

  // 入场动画
  const tl = gsap.timeline({ paused: false })
  tl.addLabel("start", 0.5).addLabel("card", 1)
  tl.to(".m-header", { y: 0, opacity: 1, duration: 1.5, ease: "power4.out" }, "start")
  tl.to(".bottom-tray", { y: 0, opacity: 1, duration: 1.5, ease: "power4.out" }, "start")
  tl.to(".top-menu", { y: 0, opacity: 1, duration: 1.5, ease: "power4.out" }, "-=1")
  tl.to(".bottom-radar", { y: 0, opacity: 1, duration: 1.5, ease: "power4.out" }, "-=2")
  tl.to(".left-wrap-3d > *", { x: 0, opacity: 1, stagger: 0.2, duration: 1.5, ease: "power4.out" }, "card")
  tl.to(".right-wrap-3d > *", { x: 0, opacity: 1, stagger: 0.2, duration: 1.5, ease: "power4.out" }, "card")
  tl.to(".count-card", { y: 0, opacity: 1, stagger: 0.2, duration: 1.5, ease: "power4.out" }, "card")

  emit("ready")
})

onBeforeUnmount(() => {
  if (timeTimer) clearInterval(timeTimer)
  if (zoomCloseTimer) clearTimeout(zoomCloseTimer)
  onBeforeUnmountRegistrations.forEach((fn) => { try { fn() } catch (e) {} })
})

// 暴露给父组件：让父组件能直接更新筛选值（比如地图点击省份时同步下拉）
defineExpose({
  setFilterValue(filters) {
    Object.assign(localFilters, filters)
    if (filters.province) loadCities(filters.province).then(() => {
      if (filters.city) loadDistricts(filters.province, filters.city).then(() => {
        if (filters.district) loadSchools(filters.province, filters.city, filters.district)
      })
    })
  },
})
</script>

<style lang="scss" scoped>
@import "~@/assets/style/home.scss";

$theme-bg-dark: rgba(6, 24, 50, 0.95);
$theme-border-color: rgba(48, 220, 255, 0.45);
$theme-border-strong: rgba(48, 220, 255, 0.7);
$theme-text-main: #e6f7ff;
$theme-text-sub: rgba(200, 225, 255, 0.7);
$theme-highlight: #30DCFF;
$theme-highlight-soft: #5BB6FF;
$theme-hover-bg: rgba(48, 220, 255, 0.18);

.large-screen {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}
.map-slot { position: absolute; inset: 0; z-index: 1; }

/* ✅ 左下角返回上级地图按钮（位置：视力tab 左上方、不与左侧图表重叠；地图出现后显示） */
.back-to-parent-map {
  position: absolute;
  left: 460px;        /* 左侧图表 right=440 + 间距 20 */
  bottom: 130px;      /* 视力tab 上方 30px */
  z-index: 50;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  background: transparent;
  border: none;
  color: $theme-highlight;
  font-family: D-DIN, "Microsoft YaHei", sans-serif;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 2px;
  cursor: pointer;
  user-select: none;
  /* 入场前隐藏：透明 + 向下偏移 */
  opacity: 0;
  transform: translateY(20px);
  pointer-events: none;
  transition: opacity 0.8s ease-out, transform 0.8s ease-out;
  text-shadow:
    0 0 6px rgba(48, 220, 255, 0.9),
    0 0 14px rgba(48, 220, 255, 0.7),
    0 0 24px rgba(48, 220, 255, 0.4);

  /* 出现状态：地图入场动画完成后由父组件设置 showBackButton=true */
  &.is-visible {
    opacity: 1;
    transform: translateY(0);
    pointer-events: auto;
  }

  &:hover {
    .back-text {
      text-shadow:
        0 0 10px rgba(48, 220, 255, 1),
        0 0 18px rgba(48, 220, 255, 0.85),
        0 0 32px rgba(48, 220, 255, 0.6);
    }
    .back-icon svg {
      filter: drop-shadow(0 0 6px rgba(48, 220, 255, 1))
              drop-shadow(0 0 14px rgba(48, 220, 255, 0.8));
      transform: translateX(-3px);
    }
  }
  .back-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    svg {
      width: 18px;
      height: 18px;
      filter: drop-shadow(0 0 3px rgba(48, 220, 255, 0.85))
              drop-shadow(0 0 8px rgba(48, 220, 255, 0.6));
      transition: transform 0.3s ease;
    }
  }
  .back-text {
    transition: text-shadow 0.3s ease;
  }
}

.large-screen-wrap {
  position: relative;
  z-index: 5;
  width: 100%;
  height: 100%;
}

.m-header-subtitle, .m-header .sub-text, .m-header [class*="sub"] {
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  max-width: 100% !important;
  font-size: clamp(10px, 1.2vw, 16px) !important;
  letter-spacing: 0.5px;
  color: $theme-text-sub;
}

.top-menu {
  position: absolute; left: 0; right: 0; top: 96px; z-index: 10;
  display: flex; justify-content: center; pointer-events: none;
}
.filter-col {
  pointer-events: auto;
  display: flex; flex-direction: column; align-items: stretch; gap: 16px;
  width: 940px;
  max-width: calc(100vw - 940px);
  margin: 0 auto;
}
.count-card-inner {
  width: 100%;
  display: flex;
  justify-content: space-between;
  gap: 14px;
  /* ✅ 去掉之前的 -45px 左移,与上方筛选框左右边框严格对齐 */
  transform: none;
}
:deep(.m-count-card) {
  flex: 1 1 0;
  min-width: 0;
  max-width: calc((940px - 28px) / 3);
}
.filter-bar-inner {
  display: flex; align-items: center; gap: 12px; padding: 12px 24px;
  border-radius: 6px;
  background: linear-gradient(180deg, rgba(20, 55, 100, 0.42), rgba(10, 30, 60, 0.55));
  border: 1px solid rgba(48, 220, 255, 0.32);
  box-shadow:
    inset 0 0 24px rgba(48, 220, 255, 0.06),
    inset 0 1px 0 rgba(48, 220, 255, 0.15),
    0 0 20px rgba(0, 0, 0, 0.25);
  backdrop-filter: blur(10px);
  position: relative;
  overflow: hidden;
}
.filter-bar-inner::before,
.filter-bar-inner::after {
  content: "";
  position: absolute;
  width: 14px; height: 14px;
  border: 1px solid rgba(48, 220, 255, 0.55);
  pointer-events: none;
}
.filter-bar-inner::before {
  top: -1px; left: -1px;
  border-right: none; border-bottom: none;
}
.filter-bar-inner::after {
  bottom: -1px; right: -1px;
  border-left: none; border-top: none;
}

/* ✅ 全局统一下拉选择器样式（所有页面统一,不分 light/dark） */
:deep(.filter-select) {
  min-width: 120px;

  /* ✅ 统一样式:白色背景,深色文字,足够 padding */
  .ant-select-selector {
    background: #ffffff !important;
    border: 1px solid rgba(48, 220, 255, 0.45) !important;
    border-radius: 4px;
    height: 34px !important;
    padding: 0 12px !important;
    box-shadow: 0 0 6px rgba(48, 220, 255, 0.1);
    transition: border-color 0.2s, box-shadow 0.2s;
  }

  /* ✅ 选中文字:深色加粗,清晰可见 */
  .ant-select-selection-item {
    color: #0a1f3d !important;
    font-weight: 600;
    font-size: 13px;
    line-height: 32px;
    padding-right: 18px;
    /* ✅ 选中文字过长时单行省略 + 浏览器原生 title 提示全名 */
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* ✅ 下拉弹层里的 option 文字单行省略 + title 鼠标悬停看全名 */
  :global(.dark-dropdown-panel) .ant-select-item-option-content {
    display: inline-block;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    vertical-align: bottom;
  }

  /* ✅ placeholder:中等灰度 */
  .ant-select-selection-placeholder {
    color: #5a6c8f !important;
    font-size: 13px;
    line-height: 32px;
  }

  .ant-select-arrow, .ant-select-clear { color: #3a4a6f; }

  &:hover .ant-select-selector {
    border-color: rgba(48, 220, 255, 0.85) !important;
    box-shadow: 0 0 10px rgba(48, 220, 255, 0.25);
  }

  &.ant-select-focused .ant-select-selector {
    border-color: #30DCFF !important;
    box-shadow: 0 0 12px rgba(48, 220, 255, 0.4) !important;
  }

  /* ✅ 禁用但有选中值:保持白底,只降低文字亮度 */
  &.ant-select-disabled .ant-select-selector {
    background: #f0f4fa !important;
    border-color: rgba(48, 220, 255, 0.25) !important;
    .ant-select-selection-item { color: #6a7a95 !important; font-weight: 500; }
  }
}

/* ✅ 新增：浅色筛选栏样式（优化筛选条件背景色,与设计稿一致） */
.filter-bar--light {
  .filter-bar-inner {
    background: rgba(7, 20, 48, 0.9);
    border: 1px solid rgba(90, 160, 255, 0.35);
    box-shadow: 0 4px 18px rgba(0, 0, 0, 0.35);
  }

  /* 按钮样式对齐设计稿 */
  :deep(.tech-btn.primary) {
    background: linear-gradient(180deg, #3d7bff, #2456e0);
    border: none;
    box-shadow: 0 0 10px rgba(61, 123, 255, 0.5);
  }
  :deep(.tech-btn.default) {
    background: #f5f8ff;
    border: 1px solid #c8d4ee;
    color: #33415e;
  }
}

/* ✅ 浅色模式下拉弹层(全局 popup,通过 popup-class-name 覆盖) */
:global(.dark-dropdown-panel) {
  .ant-select-item {
    color: #e6f7ff;
  }
}
.filter-bar--light :deep(.ant-select-dropdown) {
  /* 弹层挂在 body,此处仅作兜底;实际样式见全局 dark-dropdown-panel */
}

.count-card-inner {
  width: 100%;
  display: flex;
  justify-content: space-between;
  gap: 14px;
  transform: translateX(-45px);
}
:deep(.m-count-card) {
  flex: 1 1 0;
  min-width: 0;
  max-width: calc((940px - 28px) / 3);
}
:deep(.m-count-card .en-text),
:deep(.m-count-card .sub-title),
:deep(.m-count-card [class*="en"]) {
  white-space: pre-line !important;
  line-height: 1.3 !important;
  font-size: 12px !important;
  opacity: 0.7;
  margin-top: 4px;
  word-break: break-word;
  color: $theme-text-sub;
}

.current-location {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 8px;
  font-size: 13px;
  color: $theme-text-sub;
  letter-spacing: 1px;
}

.filter-actions { display: flex; gap: 12px; margin-left: 8px; }

.left-wrap, .right-wrap {
  position: absolute;
  top: 120px;
  bottom: 90px;
  z-index: 5;
  display: flex;
  flex-direction: column;
  pointer-events: auto;
}
.left-wrap  { left: 20px;  width: 420px; }
.right-wrap { right: 20px; width: 420px; }

/* ✅ hasBottomPanel 时,左右两列高度保持不变(全高),底部槽位放在两列中间 */
.left-wrap.is-short, .right-wrap.is-short {
  /* 不缩短,让两列保持全高,热力矩阵放在中间 */
}
/* ✅ 有底部热力矩阵时,返回按钮放在中间热力矩阵上方 15px */
.has-bottom-panel .back-to-parent-map {
  bottom: 455px;
}
.bottom-panel {
  position: absolute;
  /* ✅ 左右各让 20px 对称间距:左 460 + 右 460 = 920 间隙 + 1000 卡片 = 1920 总宽 */
  left: 460px;
  right: 460px;
  /* ✅ 距离底部 60px(tab tray 占 90px,留 30px 间距,给初四行更多空间) */
  bottom: 60px;
  height: 380px;
  z-index: 6;
  pointer-events: auto;
  /* ✅ 防止 m-card 溢出 */
  overflow: hidden;
  /* 入场动画 */
  transform: translateY(40px);
  opacity: 0;
  animation: bottomIn 1.2s 0.6s ease-out forwards;

  /* ✅ 新增:严格约束子组件(热力矩阵)尺寸,防止内容撑破面板边框 */
  > * {
    display: block;
    width: 100%;
    height: 100%;
    max-width: 100%;
    min-width: 0;   /* 关键:允许子组件收缩,不再被内容撑大 */
    min-height: 0;
    box-sizing: border-box;
    overflow: hidden;
  }
}

@keyframes bottomIn {
  0%   { transform: translateY(40px); opacity: 0; }
  100% { transform: translateY(0);    opacity: 1; }
}

.left-wrap-3d, .right-wrap-3d {
  flex: 1;
  min-height: 0;
  display: flex !important;
  flex-direction: column !important;
  gap: 20px;
  > * {
    flex: 1;
    min-height: 0;
    height: auto !important;
    margin-bottom: 0 !important;
  }
}

.bottom-svg-line-left, .bottom-svg-line-right {
  position: absolute; right: 50%; width: 721px; height: 57px; margin-right: -5px; bottom: -21px;
}
.bottom-svg-line-right { transform: scaleX(-1); left: 50%; right: inherit; margin-right: inherit; margin-left: -5px; }
/* ✅ 雷达挪到右下角,不挡热力图;放 tab tray 之上 */
.bottom-radar { position: absolute; right: 30px; bottom: 100px; z-index: 3; opacity: 0.85; }

.m-header { transform: translateY(-100%); opacity: 0; }
.top-menu { transform: translateY(-250%); opacity: 0; }
.count-card { transform: translateY(150%); opacity: 0; }
.left-wrap-3d > * { transform: translateX(-150%); opacity: 0; }
.right-wrap-3d > * { transform: translateX(150%); opacity: 0; }
.bottom-tray { transform: translateY(100%); opacity: 0; }
.bottom-radar { transform: translateY(100%); opacity: 0; }

.m-header-time {
  display: flex; align-items: center; gap: 12px; padding: 0;
  background: transparent; border: none; box-shadow: none; backdrop-filter: none;
  .time-icon { font-size: 26px; color: $theme-highlight; text-shadow: 0 0 10px $theme-highlight; line-height: 1; animation: timePulse 2s ease-in-out infinite; margin-right: 4px; }
  .time-info { display: flex; flex-direction: column; line-height: 1.05; text-align: right; }
  .time-row { display: flex; align-items: center; gap: 8px; justify-content: flex-end; }
  .time-row-1 { font-size: 16px; color: #c8e6ff; letter-spacing: 1.5px; }
  .time-date { color: #c8e6ff; font-family: D-DIN, sans-serif; font-weight: 500; }
  .time-week { display: inline-block; padding: 1px 8px; font-size: 12px; font-weight: 600; color: $theme-highlight; background: rgba(48, 220, 255, 0.15); border: 1px solid rgba(48, 220, 255, 0.45); border-radius: 2px; text-shadow: 0 0 4px rgba(48, 220, 255, 0.6); letter-spacing: 1px; }
  .time-row-2 { font-family: D-DIN, sans-serif; /* ✅ L3 - 时钟大字(5 层级:26px,22-26 范围上界) */ font-size: 26px; font-weight: bold; color: $theme-highlight; letter-spacing: 3px; text-shadow: 0 0 10px rgba(48, 220, 255, 0.7); margin-top: 2px; }
}
@keyframes timePulse {
  0%, 100% { text-shadow: 0 0 10px $theme-highlight; }
  50%      { text-shadow: 0 0 18px $theme-highlight, 0 0 24px rgba(48, 220, 255, 0.55); }
}

.loading {
  position: absolute; inset: 0; z-index: 999;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  background: #050f33;
  &-text {
    display: flex; gap: 6px;
    span {
      font-family: D-DIN, sans-serif;
      font-size: 56px; font-weight: bold; color: $theme-highlight;
      letter-spacing: 4px; opacity: 0; transform: translateY(0);
      animation: loadIn 1.5s ease-out forwards;
      animation-delay: calc(var(--index) * 0.15s);
    }
  }
  &-progress {
    margin-top: 24px; color: $theme-highlight;
    .value { font-family: D-DIN, sans-serif; font-size: 28px; font-weight: bold; }
    .unit { font-size: 18px; margin-left: 4px; }
  }
}
@keyframes loadIn {
  0% { opacity: 0; transform: translateY(40px); }
  100% { opacity: 1; transform: translateY(0); }
}

/* ==========================================
   🔍 Hover-放大浮层样式（Teleport to body,需全局作用域）
   ========================================== */
:global(.zoom-overlay) {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(2, 10, 30, 0.55);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  animation: zoomFadeIn 0.25s ease-out;
}
:global(.zoom-card) {
  width: min(1200px, 78vw);
  height: min(720px, 78vh);
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, rgba(8, 30, 60, 0.92), rgba(4, 16, 40, 0.96));
  border: 1px solid rgba(48, 220, 255, 0.45);
  border-radius: 8px;
  box-shadow:
    0 0 40px rgba(48, 220, 255, 0.35),
    inset 0 0 30px rgba(48, 220, 255, 0.08);
  overflow: hidden;
  animation: zoomScaleIn 0.32s cubic-bezier(0.2, 0.9, 0.3, 1.2);
}
:global(.zoom-card-head) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 20px;
  border-bottom: 1px solid rgba(48, 220, 255, 0.25);
  background: linear-gradient(90deg, rgba(48, 220, 255, 0.08), transparent);
  flex-shrink: 0;
}
:global(.zoom-card-title) {
  /* ✅ L2 - zoom弹窗标题(5 层级:18px) */
  font-size: 18px;
  font-weight: 600;
  color: #e6f7ff;
  letter-spacing: 1.5px;
  text-shadow: 0 0 6px rgba(48, 220, 255, 0.6);
}
:global(.zoom-card-hint) {
  font-size: 12px;
  color: rgba(200, 225, 255, 0.55);
  letter-spacing: 0.5px;
}
:global(.zoom-card-body) {
  flex: 1 1 auto;
  min-height: 0;
  padding: 12px 18px 16px;
  overflow: hidden;
  /* ✅ 不再 display:flex — 让 m-card 走文档流,height:100% 才能正常撑满
     (绝对定位子元素 m-card-bd 用 inset:36px 0 0 0 需要父级有明确 height) */
}
:global(.zoom-card-body > *) {
  width: 100%;
  height: 100%;
  /* 移除 m-card 默认固定宽高,让内部 m-card-bd 用 absolute 撑满 */
  max-width: 100% !important;
  max-height: 100% !important;
}
@keyframes zoomFadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes zoomScaleIn {
  from { opacity: 0; transform: scale(0.86); }
  to { opacity: 1; transform: scale(1); }
}
.zoom-enter-active, .zoom-leave-active { transition: opacity 0.25s ease; }
.zoom-enter-from, .zoom-leave-to { opacity: 0; }

/* ✅ hover 状态:被选中的框保留原位但不暗,其他 5 个框暗化 */
.slot-cell {
  position: relative;
  transition: opacity 0.3s ease, filter 0.3s ease, transform 0.3s ease;
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.slot-cell.is-dimmed {
  opacity: 0.18;
  filter: blur(1px);
  pointer-events: none;
}
.slot-cell.is-hovered {
  z-index: 5;
  box-shadow: 0 0 24px rgba(48, 220, 255, 0.45);
  border-radius: 4px;
}
</style>
