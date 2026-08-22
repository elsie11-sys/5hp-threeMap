<template>
  <div class="large-screen">
    <mapScene ref="mapSceneRef"></mapScene>
    <div class="large-screen-wrap" id="large-screen">
      <m-header
        title="全国中小学生健康监测大屏"
        sub-text="National Student Health Monitoring Dashboard"
      >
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

      <!-- 筛选栏区域 -->
      <div class="top-menu filter-bar">
        <div class="filter-col">
          <!-- 筛选行 -->
          <div class="filter-bar-inner">
            <!-- 省份 -->
            <a-select
              v-model:value="filters.province"
              placeholder="请选择省份"
              allow-clear
              show-search
              :filter-option="filterSelectOption"
              :loading="loading.province"
              class="filter-select"
              popup-class-name="dark-dropdown-panel"
              v-select-title="selectedProvinceLabel"
              @change="onProvinceChange"
            >
              <a-select-option v-for="item in options.province" :key="item.code" :value="item.code" :title="item.name">
                {{ item.name }}
              </a-select-option>
            </a-select>

            <!-- 城市 -->
            <a-select
              v-model:value="filters.city"
              placeholder="请选择城市"
              allow-clear
              show-search
              :filter-option="filterSelectOption"
              :loading="loading.city"
              :disabled="!filters.province"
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
              v-model:value="filters.district"
              placeholder="请选择区县"
              allow-clear
              show-search
              :filter-option="filterSelectOption"
              :loading="loading.district"
              :disabled="!filters.city"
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
              v-model:value="filters.school"
              placeholder="请选择学校"
              allow-clear
              show-search
              :filter-option="filterSelectOption"
              :loading="loading.school"
              :disabled="!filters.district"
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

          <!-- 统计卡片行（按 tab 切换第 3 张） -->
          <div class="count-card-inner">
            <mCountCard
              v-for="(item, index) in currentStats"
              :info="item"
              :key="index"
            ></mCountCard>
          </div>
        </div>
      </div>

      <!-- ✅ 左侧图表 (3 个，flex 均分) -->
      <div class="left-wrap">
        <div class="left-wrap-3d">
          <div
            v-for="slot in leftSlots"
            :key="slot.key"
            class="slot-cell"
            :class="{ 'is-hovered': hoveredSlot === slot.key, 'is-dimmed': hoveredSlot && hoveredSlot !== slot.key }"
            @mouseenter="hoveredSlot = slot.key"
          >
            <div v-show="hoveredSlot !== slot.key" class="slot-cell-inner">
              <component :is="slot.comp" :tab="activeTab" />
            </div>
          </div>
        </div>
      </div>

      <!-- ✅ 右侧图表 (3 个，flex 均分，与左侧对称) -->
      <div class="right-wrap">
        <div class="right-wrap-3d">
          <div
            v-for="slot in rightSlots"
            :key="slot.key"
            class="slot-cell"
            :class="{ 'is-hovered': hoveredSlot === slot.key, 'is-dimmed': hoveredSlot && hoveredSlot !== slot.key }"
            @mouseenter="hoveredSlot = slot.key"
          >
            <div v-show="hoveredSlot !== slot.key" class="slot-cell-inner">
              <component :is="slot.comp" :tab="activeTab" />
            </div>
          </div>
        </div>
      </div>

      <!-- ✅ Hover-放大浮层：Teleport 到 body，避开 autofit scale 裁剪 -->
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
                <component :is="hoveredComponent" :tab="activeTab" fill-parent />
              </div>
            </div>
          </div>
        </Transition>
      </Teleport>

      <!-- 底部托盘 -->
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

      <div class="bottom-radar"><mRadar></mRadar></div>
      <div class="large-screen-left-zsline"></div>
      <div class="large-screen-right-zsline"></div>
    </div>

    <!-- loading动画 -->
    <div class="loading">
      <div class="loading-text">
        <span style="--index: 1">L</span><span style="--index: 2">O</span>
        <span style="--index: 3">A</span><span style="--index: 4">D</span>
        <span style="--index: 5">I</span><span style="--index: 6">N</span>
        <span style="--index: 7">G</span>
      </div>
      <div class="loading-progress">
        <span class="value">{{ state.progress }}</span><span class="unit">%</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { shallowRef, ref, reactive, computed, onMounted, onBeforeUnmount } from "vue";
import { useRouter } from "vue-router";
// ✅ 导入全国 GeoJSON
import chinaGeoJsonUrl from "@/assets/geo/china.json?url";
import mapScene from "./map.vue";
import mHeader from "@/components/mHeader/index.vue";
import mCountCard from "@/components/mCountCard/index.vue";
import mRadar from "@/components/mRadar/index.vue";
import mSvglineAnimation from "@/components/mSvglineAnimation/index.vue";

// ✅ 复用 regionData 里全国 31 省 / 4 直辖市 / 港澳台 的完整省→市→区→校 4 级数据
import {
  PROVINCES, GUANGDONG_CITIES, PROVINCE_CITIES, CITY_DISTRICTS, DISTRICT_SCHOOLS,
  buildRegionStats, getProvinceByCode,
} from "./map/regionData";

// ✅ 引入视力健康类图表（左右各 3 个）
import MyopiaTrendChart from "./components/MyopiaTrendChart.vue";
import RegionalMyopiaRate from "./components/RegionalMyopiaRate.vue";
import VisionPopulationDist from "./components/VisionPopulationDist.vue";
import StageMyopiaRate from "./components/StageMyopiaRate.vue";
import VisionDataList from "./components/VisionDataList.vue";
import SchoolStyleShowcase from "./components/SchoolStyleShowcase.vue";

import { Assets } from "./assets.js";
import emitter from "@/utils/emitter";
import gsap from "gsap";
import autofit from "autofit.js";

const assets = shallowRef(null);
const mapSceneRef = ref(null);
const currentTime = ref({ date: "", week: "", clock: "" });
let timeTimer = null;
const router = useRouter();

// ==================== 底部Tab ====================
const healthTabs = [
  { key: "vision", label: "视力" }, { key: "oral", label: "口腔" },
  { key: "mental", label: "心理" }, { key: "weight", label: "体重" },
  { key: "spine", label: "脊柱" },
];
const activeTab = ref("vision");
function handleTabChange(key) {
  if (activeTab.value !== key) {
    activeTab.value = key;
    // 通知地图组件切换监测站数据
    emitter.$emit("map-tab-change", key);
  }
}

// ==================== 统计数据 ====================
// ✅ 5 个 tab 对应的 3 张统计卡：前 2 张为通用基础数据，第 3 张按 tab 切换
const state = reactive({
  progress: 0,
  // ✅ 还原原版数值（整数 + 简化单位），与原参考图一致
  baseStats: [
    {
      icon: "school",
      zh: "全国中小学校总量",
      en: "Total Primary &\nSecondary Schools",
      value: 22,
      unit: "万所",
      decimals: 0,
    },
    {
      icon: "students",
      zh: "全国中小学生人数",
      en: "Total Primary &\nSecondary Students",
      value: 2,
      unit: "亿人",
      decimals: 0,
    },
  ],
  // ✅ 每个 tab 对应的核心指标（图标/名称/数值）
  focusStats: {
    vision: { icon: "myopia", zh: "全国近视率",          en: "National Myopia Rate",            value: 54,   unit: "%", decimals: 0 },
    oral:   { icon: "tooth",  zh: "全国龋齿率",          en: "National Caries Rate",            value: 18,   unit: "%", decimals: 0 },
    mental: { icon: "heart",  zh: "全国心理问题检出率",  en: "National Mental Health Rate",     value: 17,   unit: "%", decimals: 0 },
    weight: { icon: "scale",  zh: "全国超重肥胖率",      en: "National Overweight Rate",        value: 19,   unit: "%", decimals: 0 },
    spine:  { icon: "spine",  zh: "全国脊柱弯曲异常率",  en: "National Spinal Abnormality Rate",value: 9,    unit: "%", decimals: 0 },
  },
});

const currentStats = computed(() => [
  ...state.baseStats,
  state.focusStats[activeTab.value] || state.focusStats.vision,
]);

// ==================== 运行时 fetch 加载 GeoJSON ====================
async function loadChinaGeoJson() {
  try {
    const resp = await fetch(chinaGeoJsonUrl);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    return data?.default || data;
  } catch (e) {
    console.error("[Index] 加载 china.json 失败:", e);
    return null;
  }
}

// ==================== 筛选栏逻辑 ====================
const filters = reactive({ province: undefined, city: undefined, district: undefined, school: undefined });
const options = reactive({ province: [], city: [], district: [], school: [] });
const loading = reactive({ province: false, city: false, district: false, school: false });
const searchLoading = ref(false);

// ✅ 给 v-select-title 用的"当前选中的 option 文字" — 鼠标悬停看完整名
const selectedProvinceLabel = computed(() => findOptionLabel(options.province, filters.province))
const selectedCityLabel     = computed(() => findOptionLabel(options.city, filters.city))
const selectedDistrictLabel = computed(() => findOptionLabel(options.district, filters.district))
const selectedSchoolLabel   = computed(() => findOptionLabel(options.school, filters.school))
function findOptionLabel(list, code) {
  if (!code || !Array.isArray(list)) return ""
  const hit = list.find((x) => x?.code === code || x?.id === code)
  return hit?.name || ""
}

// ✅ Hover-放大:6 个槽位的元数据(名称 + 组件引用)
const leftSlots = [
  { key: "leftTop",  label: "各教育阶段近视率对比趋势", comp: MyopiaTrendChart },
  { key: "leftMid",  label: "区域近视率",                comp: RegionalMyopiaRate },
  { key: "leftBot",  label: "视力人群分档",              comp: VisionPopulationDist },
]
const rightSlots = [
  { key: "rightTop", label: "各教育阶段近视率",          comp: StageMyopiaRate },
  { key: "rightMid", label: "视力数据列表",              comp: VisionDataList },
  { key: "rightBot", label: "驻校风采展示",              comp: SchoolStyleShowcase },
]
const hoveredSlot = ref(null)
const hoveredComponent = computed(() => {
  if (!hoveredSlot.value) return null
  return [...leftSlots, ...rightSlots].find((s) => s.key === hoveredSlot.value)?.comp || null
})
const hoveredTitle = computed(() => {
  if (!hoveredSlot.value) return ""
  return [...leftSlots, ...rightSlots].find((s) => s.key === hoveredSlot.value)?.label || ""
})

// ✅ 延迟关闭定时器(解决 fixed 浮层抢 pointer 引发的频闪)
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

const ALL_PROVINCES = [
  { code: "110000", name: "北京市" }, { code: "120000", name: "天津市" },
  { code: "130000", name: "河北省" }, { code: "140000", name: "山西省" },
  { code: "150000", name: "内蒙古自治区" }, { code: "210000", name: "辽宁省" },
  { code: "220000", name: "吉林省" }, { code: "230000", name: "黑龙江省" },
  { code: "310000", name: "上海市" }, { code: "320000", name: "江苏省" },
  { code: "330000", name: "浙江省" }, { code: "340000", name: "安徽省" },
  { code: "350000", name: "福建省" }, { code: "360000", name: "江西省" },
  { code: "370000", name: "山东省" }, { code: "410000", name: "河南省" },
  { code: "420000", name: "湖北省" }, { code: "430000", name: "湖南省" },
  { code: "440000", name: "广东省" }, { code: "450000", name: "广西壮族自治区" },
  { code: "460000", name: "海南省" }, { code: "500000", name: "重庆市" },
  { code: "510000", name: "四川省" }, { code: "520000", name: "贵州省" },
  { code: "530000", name: "云南省" }, { code: "540000", name: "西藏自治区" },
  { code: "610000", name: "陕西省" }, { code: "620000", name: "甘肃省" },
  { code: "630000", name: "青海省" }, { code: "640000", name: "宁夏回族自治区" },
  { code: "650000", name: "新疆维吾尔自治区" }, { code: "710000", name: "台湾省" },
  { code: "810000", name: "香港特别行政区" }, { code: "820000", name: "澳门特别行政区" },
];

const PROVINCE_NAME_TO_CODE = Object.fromEntries(
  ALL_PROVINCES.map((p) => [p.name, p.code])
);

async function fetchProvinces() {
  return ALL_PROVINCES.map((p) => ({
    code: p.code,
    name: p.name,
  }))
}

// ✅ 城市下拉：复用 regionData 里的真实数据（全国 31 省 4 直辖市都有市级数据）
async function fetchCities(code) {
  if (!code) return []
  // 1) 广东省 21 市
  if (code === "440000") {
    return GUANGDONG_CITIES.map((c) => ({ code: c.code, name: c.name }))
  }
  // 2) PROVINCE_CITIES(山东/河南/江苏等静态数据)
  const local = PROVINCE_CITIES?.[code]
  if (local?.length) {
    return local.map((c) => ({ code: c.code, name: c.name }))
  }
  // 3) 兜底:用省级 GeoJSON 加载 + 动态提取(理论上 regionData 都已覆盖,这里是最后的保险)
  try {
    const { loadDistrictGeo } = await import("./map/geoLoader")
    const fullGj = await loadDistrictGeo(code)
    if (fullGj?.features?.length) {
      return fullGj.features.map((f) => ({
        code: String(f.properties?.adcode ?? ""),
        name: f.properties?.name ?? "",
      }))
    }
  } catch (e) {
    console.warn("[gdMap] fetchCities fallback 拉取失败:", e?.message)
  }
  return []
}

// ✅ 区县下拉:复用 CITY_DISTRICTS
async function fetchDistricts(code) {
  if (!code) return []
  // 广东省/广州市
  if (code === "440100") {
    const { GUANGZHOU_DISTRICTS } = await import("./map/regionData")
    return GUANGZHOU_DISTRICTS.map((d) => ({ code: d.code, name: d.name }))
  }
  const local = CITY_DISTRICTS?.[code]
  if (local?.length) {
    return local.map((d) => ({ code: d.code, name: d.name }))
  }
  // 兜底:datav
  try {
    const { loadDistrictGeo } = await import("./map/geoLoader")
    const fullGj = await loadDistrictGeo(code)
    if (fullGj?.features?.length) {
      return fullGj.features.map((f) => ({
        code: String(f.properties?.adcode ?? ""),
        name: f.properties?.name ?? "",
      }))
    }
  } catch (e) {
    console.warn("[gdMap] fetchDistricts fallback 拉取失败:", e?.message)
  }
  return []
}

// ✅ 学校下拉:复用 DISTRICT_SCHOOLS
async function fetchSchools(code) {
  if (!code) return []
  const local = DISTRICT_SCHOOLS?.[code]
  if (local?.length) {
    return local.map((s) => ({ id: s.id, name: s.name }))
  }
  // 占位:基于 districtCode 生成稳定 id
  return [
    { id: `${code}01`, name: `${code}第一中学` },
    { id: `${code}02`, name: `${code}实验小学` },
    { id: `${code}03`, name: `${code}外国语学校` },
  ]
}

async function loadProvinces() {
  loading.province = true;
  try { options.province = await fetchProvinces(); } finally { loading.province = false; }
}

async function onProvinceChange(val) {
  filters.city = undefined; filters.district = undefined; filters.school = undefined;
  options.city = []; options.district = []; options.school = [];
  if (val) {
    loading.city = true;
    try { options.city = await fetchCities(val); } finally { loading.city = false; }
  }
  emitter.$emit("mapFocusProvince", val);
}

async function onCityChange(val) {
  filters.district = undefined; filters.school = undefined; options.district = []; options.school = [];
  if (val) { loading.district = true; try { options.district = await fetchDistricts(val); } finally { loading.district = false; } }
}

async function onDistrictChange(val) {
  filters.school = undefined; options.school = [];
  if (val) { loading.school = true; try { options.school = await fetchSchools(val); } finally { loading.school = false; } }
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

async function handleSearch() {
  searchLoading.value = true;
  try {
    // ✅ 1) 把筛选条件广播给地图 + 图表组件
    emitter.$emit("mapFocusProvince", filters.province || null);
    emitter.$emit("dashboard-filter-apply", { ...filters });

    // ✅ 2) 按筛选更新统计卡(前 2 张基础 + 第 3 张按 tab 切)
    //    优先级: school > district > city > province > 全国
    const focusRegion = resolveFocusRegion();
    if (focusRegion) {
      const built = buildRegionStats(focusRegion.code, focusRegion.name);
      state.baseStats = built.baseStats;
      state.focusStats = built.focusStats;
    } else {
      // 恢复全国默认
      state.baseStats = [
        { icon: "school",  zh: "全国中小学校总量",     en: "Total Primary &\nSecondary Schools",   value: 22, unit: "万所", decimals: 0 },
        { icon: "students", zh: "全国中小学生人数",     en: "Total Primary &\nSecondary Students", value: 2,  unit: "亿人", decimals: 0 },
      ];
      state.focusStats = {
        vision: { icon: "myopia", zh: "全国近视率",            en: "National Myopia Rate",             value: 54, unit: "%", decimals: 0 },
        oral:   { icon: "tooth",  zh: "全国龋齿率",            en: "National Caries Rate",             value: 18, unit: "%", decimals: 0 },
        mental: { icon: "heart",  zh: "全国心理问题检出率",     en: "National Mental Health Rate",      value: 17, unit: "%", decimals: 0 },
        weight: { icon: "scale",  zh: "全国超重肥胖率",         en: "National Overweight Rate",         value: 19, unit: "%", decimals: 0 },
        spine:  { icon: "spine",  zh: "全国脊柱弯曲异常率",     en: "National Spinal Abnormality Rate", value: 9,  unit: "%", decimals: 0 },
      };
    }

    // ✅ 3) 选到 city / district / school 时,下钻到对应看板(和 DashboardFrame 行为一致)
    if (filters.school) {
      router.push(`/school/${filters.province}/${filters.city}/${filters.district}/${filters.school}`)
      return
    }
    if (filters.district) {
      router.push(`/district/${filters.province}/${filters.city}/${filters.district}`)
      return
    }
    if (filters.city) {
      router.push(`/city/${filters.province}/${filters.city}`)
      return
    }
    // ✅ 只选了省份(没下钻):保留在全国,统计卡已按省份更新,地图通过 mapFocusProvince 聚焦
  } finally {
    searchLoading.value = false;
  }
}

/**
 * ✅ 把当前筛选值解析成 buildRegionStats 用的 (code, name)
 *    优先级: school > district > city > province
 *    school 时按学校名生成稳定 code(因 DISTRICT_SCHOOLS 已含 id,这里返回 districtCode + schoolName)
 */
function resolveFocusRegion() {
  const { province, city, district, school } = filters
  if (school) {
    const d = (CITY_DISTRICTS?.[city] || []).find((x) => x.code === district)
    return { code: `${district}-${school}`, name: school || d?.name || "学校" }
  }
  if (district) {
    const d = (CITY_DISTRICTS?.[city] || []).find((x) => x.code === district)
    return { code: district, name: d?.name || district }
  }
  if (city) {
    // 城市名:从 GUANGDONG_CITIES / PROVINCE_CITIES / CITY_DISTRICTS 父类查
    const g = GUANGDONG_CITIES.find((x) => x.code === city)
    if (g) return { code: city, name: g.name }
    for (const list of Object.values(PROVINCE_CITIES || {})) {
      const hit = list.find((x) => x.code === city)
      if (hit) return { code: city, name: hit.name }
    }
    if (CITY_DISTRICTS?.[city]) {
      return { code: city, name: `${city.slice(0, 4)}市` }
    }
    return { code: city, name: city }
  }
  if (province) {
    const p = getProvinceByCode(province)
    return { code: province, name: p?.name || province }
  }
  return null
}

function handleReset() {
  Object.assign(filters, { province: undefined, city: undefined, district: undefined, school: undefined });
  options.city = []; options.district = []; options.school = [];
  emitter.$emit("mapFocusProvince", null);
  handleSearch();
}

function handleMapProvinceClick(data) {
  const provinceName = data?.province;
  if (!provinceName) return;
  const code = PROVINCE_NAME_TO_CODE[provinceName];
  if (code) {
    // 逐级下钻：跳转到省级看板
    router.push(`/province/${code}`);
  }
}

// ==================== 生命周期 ====================
onMounted(() => {
  emitter.$on("mapPlayComplete", handleMapPlayComplete);
  emitter.$on("map-province-click", handleMapProvinceClick);

  // ✅ 时间格式：日期 / 周几 / 时分秒，分三段展示
  const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
  const updateTime = () => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    const hh = String(now.getHours()).padStart(2, "0");
    const mi = String(now.getMinutes()).padStart(2, "0");
    const ss = String(now.getSeconds()).padStart(2, "0");
    currentTime.value = {
      date: `${yyyy}-${mm}-${dd}`,
      week: `周${weekdays[now.getDay()]}`,
      clock: `${hh}:${mi}:${ss}`,
    };
  };
  updateTime();
  timeTimer = setInterval(updateTime, 1000);

  assets.value = autofit.init({ dh: 1080, dw: 1920, el: "#large-screen", resize: true });
  initAssets(async () => {
    const geoData = await loadChinaGeoJson();
    console.log("[Index] 传递的 GeoJSON features 数量:", geoData?.features?.length);
    emitter.$emit("loadMap", {
      assets: assets.value,
      geoJson: geoData,
      // ✅ 飞线中心：山东省地理中心(centroid,泰安一带) — 从山东省向周边省发射光线
      //    不用 [117.000923, 36.675807](济南)是因为它在山东省西北角,视觉上离北京/天津很近,容易误判
      flyLineCenter: [118.187759, 36.376092],
    });
    await hideLoading();
    mapSceneRef.value?.play();
  });
  loadProvinces();
});

onBeforeUnmount(() => {
  emitter.$off("mapPlayComplete", handleMapPlayComplete);
  emitter.$off("map-province-click", handleMapProvinceClick);
  if (timeTimer) clearInterval(timeTimer);
  if (zoomCloseTimer) clearTimeout(zoomCloseTimer);
});

function initAssets(onLoadCallback) {
  assets.value = new Assets();
  let params = { progress: 0 };
  assets.value.instance.on("onProgress", (path, loaded, total) => {
    gsap.to(params, { progress: Math.floor((loaded / total) * 100), onUpdate: () => { state.progress = Math.floor(params.progress); } });
  });
  assets.value.instance.on("onLoad", () => onLoadCallback?.());
}

async function hideLoading() {
  return new Promise((resolve) => {
    const tl = gsap.timeline();
    tl.to(".loading-text span", { y: "200%", opacity: 0, ease: "power4.inOut", duration: 2, stagger: 0.2 });
    tl.to(".loading-progress", { opacity: 0, ease: "power4.inOut", duration: 2 }, "<");
    tl.to(".loading", { opacity: 0, ease: "power4.inOut", onComplete: resolve }, "-=1");
  });
}

// ✅ 入场动画：改用 > * 选择器，不再依赖组件根节点类名
function handleMapPlayComplete() {
  const tl = gsap.timeline({ paused: false });
  tl.addLabel("start", 0.5).addLabel("card", 1);
  tl.to(".m-header", { y: 0, opacity: 1, duration: 1.5, ease: "power4.out" }, "start");
  tl.to(".bottom-tray", { y: 0, opacity: 1, duration: 1.5, ease: "power4.out" }, "start");
  tl.to(".top-menu", { y: 0, opacity: 1, duration: 1.5, ease: "power4.out" }, "-=1");
  tl.to(".bottom-radar", { y: 0, opacity: 1, duration: 1.5, ease: "power4.out" }, "-=2");
  tl.to(".left-wrap-3d > *", { x: 0, opacity: 1, stagger: 0.2, duration: 1.5, ease: "power4.out" }, "card");
  tl.to(".right-wrap-3d > *", { x: 0, opacity: 1, stagger: 0.2, duration: 1.5, ease: "power4.out" }, "card");
  tl.to(".count-card", { y: 0, opacity: 1, stagger: 0.2, duration: 1.5, ease: "power4.out" }, "card");
}
</script>

<style lang="scss">
@import "~@/assets/style/home.scss";

/* ==========================================
   🎨 全局主题变量（统一到 #30DCFF 主色，与页面其他卡片同色系）
   ========================================== */
$theme-bg-dark: rgba(6, 24, 50, 0.95);
$theme-border-color: rgba(48, 220, 255, 0.45);
$theme-border-strong: rgba(48, 220, 255, 0.7);
$theme-text-main: #e6f7ff;
$theme-text-sub: rgba(200, 225, 255, 0.7);
$theme-highlight: #30DCFF;
$theme-highlight-soft: #5BB6FF;
$theme-hover-bg: rgba(48, 220, 255, 0.18);

/* ========== Header 样式微调 ========== */
.m-header-subtitle,
.m-header .sub-text,
.m-header [class*="sub"] {
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  max-width: 100% !important;
  font-size: clamp(10px, 1.2vw, 16px) !important;
  letter-spacing: 0.5px;
  color: $theme-text-sub;
}

/* ==========================================
   📦 筛选栏布局与容器
   ========================================== */
.top-menu {
  position: absolute;
  left: 0; right: 0; top: 96px;
  z-index: 10;
  display: flex;
  justify-content: center;
  pointer-events: none;
}

.filter-col {
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 16px;
  // ✅ 居中布局：筛选条 + 3 张卡都在页面正中央，两侧与图表留出对称间距
  width: 940px;
  max-width: calc(100vw - 940px);
  margin: 0 auto;
}

.filter-bar-inner {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 24px;
  border-radius: 8px;
  background: linear-gradient(180deg, rgba(8, 30, 65, 0.92), rgba(4, 16, 40, 0.96));
  // ✅ 去除外围边框
  border: none;
  // ✅ 隐藏阴影
  box-shadow: none;
  backdrop-filter: blur(12px);
}

.count-card-inner {
  width: 100%;
  display: flex;
  justify-content: space-between;
  // ✅ 间距收紧，与筛选条视觉一致
  gap: 14px;
  // ✅ 再左移一点：-30 → -45，左边距更紧
  transform: translateX(-45px);
}

.m-count-card {
  // ✅ 固定 1/3 宽，与筛选条左右对齐，不随内容伸缩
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

/* ==========================================
   📊 左右侧图表：3 个一组 flex 均分（左右完全对称）
   ========================================== */
.left-wrap,
.right-wrap {
  position: absolute;
  top: 120px;               // 左右同一上边界
  bottom: 90px;             // 左右同一下边界
  z-index: 5;
  display: flex;
  flex-direction: column;
  pointer-events: auto;
}
.left-wrap  { left: 20px;  width: 420px; }
.right-wrap { right: 20px; width: 420px; }   // 与左侧同宽

.left-wrap-3d,
.right-wrap-3d {
  flex: 1;
  min-height: 0;
  display: flex !important;
  flex-direction: column !important;
  gap: 20px;                // 左右同一间距

  > * {
    flex: 1;                                  // 三个面板均分高度
    min-height: 0;                            // 防 echarts/视频撑破
    height: auto !important;                  // 覆盖组件内写死的固定高度
    margin-bottom: 0 !important;              // 间距统一交给 gap
  }
}

/* ==========================================
   🎛️ 筛选控件样式
   ========================================== */
.filter-select {
  width: 180px;

  .ant-select-selector {
    background: rgba(0, 15, 40, 0.6) !important;
    border: 1px solid $theme-border-color !important;
    color: $theme-text-main !important;
    height: 36px !important;
    border-radius: 4px !important;
    transition: all 0.3s;

    &:hover {
      border-color: $theme-highlight !important;
      box-shadow: 0 0 8px rgba(0, 212, 255, 0.3);
    }
  }

  .ant-select-selection-item {
    line-height: 34px !important;
    color: $theme-highlight !important;
    font-weight: 500;
    /* ✅ 选中文字过长时单行省略 + 浏览器原生 title 提示全名 */
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ant-select-selection-placeholder {
    line-height: 34px !important;
    color: $theme-text-sub !important;
  }

  .ant-select-arrow { color: $theme-highlight; }

  .ant-select-clear {
    background: transparent;
    color: $theme-text-sub;
    &:hover { color: #fff; }
  }

  &.ant-select-disabled .ant-select-selector {
    opacity: 0.4;
    cursor: not-allowed;
    background: rgba(0, 0, 0, 0.2) !important;
  }
}

/* ==========================================
   📂 下拉菜单面板 (深色)
   ========================================== */
html body .dark-dropdown-panel.ant-select-dropdown {
  background: $theme-bg-dark !important;
  backdrop-filter: blur(16px);
  border: 1px solid $theme-border-color !important;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.8) !important;
  border-radius: 6px !important;
  padding: 4px !important;
  z-index: 1050 !important;
}

html body .dark-dropdown-panel .ant-select-item {
  color: $theme-text-sub !important;
  background: transparent !important;
  /* ✅ 下拉项文字过长时单行省略 + 浏览器原生 title 提示全名 */
  .ant-select-item-option-content {
    display: inline-block;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    vertical-align: bottom;
  }
  border-radius: 4px !important;
  padding: 8px 12px !important;
  font-size: 14px !important;
  transition: all 0.2s;
  margin-bottom: 2px;
}

html body .dark-dropdown-panel .ant-select-item-option-active:not(.ant-select-item-option-disabled) {
  background: $theme-hover-bg !important;
  color: #fff !important;
}

html body .dark-dropdown-panel .ant-select-item-option-selected:not(.ant-select-item-option-disabled) {
  background: linear-gradient(90deg, rgba(0, 140, 220, 0.5), rgba(0, 180, 255, 0.2)) !important;
  color: $theme-highlight !important;
  font-weight: 600;
  position: relative;

  &::before {
    content: '';
    position: absolute;
    left: 0; top: 20%; bottom: 20%;
    width: 3px;
    background: $theme-highlight;
    border-radius: 0 2px 2px 0;
    box-shadow: 0 0 8px $theme-highlight;
  }
}

html body .dark-dropdown-panel .rc-virtual-list-holder::-webkit-scrollbar { width: 6px; }
html body .dark-dropdown-panel .rc-virtual-list-holder::-webkit-scrollbar-thumb {
  background: rgba(0, 180, 255, 0.3);
  border-radius: 3px;
  &:hover { background: rgba(0, 180, 255, 0.5); }
}
html body .dark-dropdown-panel .rc-virtual-list-holder::-webkit-scrollbar-track { background: rgba(0, 0, 0, 0.2); }

/* ==========================================
   🔘 按钮样式
   ========================================== */
.filter-actions {
  display: flex;
  gap: 12px;
  margin-left: 8px;
}

.tech-btn {
  height: 36px;
  padding: 0 24px;
  font-size: 14px;
  border-radius: 4px;
  letter-spacing: 2px;
  transition: all 0.3s;
  border: 1px solid transparent;

  &.primary {
    background: linear-gradient(135deg, rgba(0, 140, 220, 0.9), rgba(48, 220, 255, 0.9)) !important;
    border-color: $theme-border-strong !important;
    color: #fff !important;
    box-shadow: 0 0 12px rgba(48, 220, 255, 0.5), inset 0 0 8px rgba(255, 255, 255, 0.12);
    text-shadow: 0 0 4px rgba(255, 255, 255, 0.5);
    font-weight: 600;
    letter-spacing: 4px;

    &:hover {
      background: linear-gradient(135deg, rgba(0, 163, 224, 1), rgba(48, 220, 255, 1)) !important;
      box-shadow: 0 0 18px rgba(48, 220, 255, 0.7), inset 0 0 10px rgba(255, 255, 255, 0.18);
      transform: translateY(-1px);
    }
  }

  &.default {
    background: rgba(8, 28, 58, 0.7) !important;
    border: 1px solid $theme-border-color !important;
    color: $theme-text-main !important;
    letter-spacing: 4px;

    &:hover {
      border-color: $theme-highlight !important;
      color: $theme-highlight !important;
      background: rgba(48, 220, 255, 0.12) !important;
      box-shadow: 0 0 10px rgba(48, 220, 255, 0.3);
    }
  }
}

/* ==========================================
   🔽 底部菜单与其他
   ========================================== */
.bottom-menu {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 40px; height: 48px;
}
.bottom-menu-item {
  flex: 1; display: flex; align-items: center; justify-content: center; height: 100%; cursor: pointer;
  border-radius: 4px; transition: all 0.3s;
  background: rgba(255,255,255,0.05);
  color: rgba(255,255,255,0.6);
  font-size: 16px; letter-spacing: 2px; user-select: none;
  border: 1px solid transparent;

  &:hover {
    background: rgba(0,180,255,0.1);
    color: #fff;
    border-color: rgba(0,180,255,0.3);
  }

  &.is-active {
    background: linear-gradient(135deg, rgba(0,163,224,0.8), rgba(0,212,255,0.6));
    color: #fff; font-weight: bold;
    box-shadow: 0 0 15px rgba(0,180,255,0.4);
    text-shadow: 0 0 8px rgba(255,255,255,0.8);
    border-color: rgba(255,255,255,0.2);
  }
}

.bottom-radar { position: absolute; right: 500px; bottom: 100px; z-index: 3; }
.bottom-svg-line-left, .bottom-svg-line-right { position: absolute; right: 50%; width: 721px; height: 57px; margin-right: -5px; bottom: -21px; }
.bottom-svg-line-right { transform: scaleX(-1); left: 50%; right: inherit; margin-right: inherit; margin-left: -5px; }
.m-header-weather, .m-header-date span { padding-right: 10px; color: #c4f3fe; font-size: 14px; }

/* ==========================================
   🎬 初始化动画（初始隐藏态）
   说明：左右面板改用 > * 选择器，与组件根节点类名解耦
   ========================================== */
.m-header { transform: translateY(-100%); opacity: 0; }
.top-menu { transform: translateY(-250%); opacity: 0; }
.count-card { transform: translateY(150%); opacity: 0; }
.left-wrap-3d > * { transform: translateX(-150%); opacity: 0; }
.right-wrap-3d > * { transform: translateX(150%); opacity: 0; }
.bottom-tray { transform: translateY(100%); opacity: 0; }
.bottom-radar { transform: translateY(100%); opacity: 0; }

/* ==========================================
   ⏱ 右上角时间显示（无边框，字体更大）
   ========================================== */
.m-header-time {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0;
  background: transparent;
  border: none;
  box-shadow: none;
  backdrop-filter: none;

  .time-icon {
    font-size: 26px;
    color: $theme-highlight;
    text-shadow: 0 0 10px $theme-highlight;
    line-height: 1;
    animation: timePulse 2s ease-in-out infinite;
    margin-right: 4px;
  }

  .time-info {
    display: flex;
    flex-direction: column;
    line-height: 1.05;
    text-align: right;
  }

  .time-row {
    display: flex;
    align-items: center;
    gap: 8px;
    justify-content: flex-end;
  }

  .time-row-1 {
    font-size: 16px;
    color: #c8e6ff;
    letter-spacing: 1.5px;
  }

  .time-date {
    color: #c8e6ff;
    font-family: D-DIN, sans-serif;
    font-weight: 500;
  }

  .time-week {
    display: inline-block;
    padding: 1px 8px;
    font-size: 12px;
    font-weight: 600;
    color: $theme-highlight;
    background: rgba(48, 220, 255, 0.15);
    border: 1px solid rgba(48, 220, 255, 0.45);
    border-radius: 2px;
    text-shadow: 0 0 4px rgba(48, 220, 255, 0.6);
    letter-spacing: 1px;
  }

  .time-row-2 {
    font-family: D-DIN, sans-serif;
    font-size: 28px;
    font-weight: bold;
    color: $theme-highlight;
    letter-spacing: 3px;
    text-shadow: 0 0 10px rgba(48, 220, 255, 0.7);
    margin-top: 2px;
  }
}
@keyframes timePulse {
  0%, 100% { text-shadow: 0 0 10px $theme-highlight; }
  50%      { text-shadow: 0 0 18px $theme-highlight, 0 0 24px rgba(48, 220, 255, 0.55); }
}

/* ==========================================
   🎨 筛选条 Select 控件：背景更通透
   ========================================== */
.filter-select {
  .ant-select-selector {
    background: linear-gradient(180deg, rgba(4, 22, 50, 0.85), rgba(2, 12, 30, 0.95)) !important;
    box-shadow: inset 0 0 6px rgba(48, 220, 255, 0.05);
  }

  &:not(.ant-select-disabled):hover .ant-select-selector {
    background: linear-gradient(180deg, rgba(8, 30, 65, 0.9), rgba(4, 18, 45, 0.95)) !important;
    box-shadow: 0 0 8px rgba(48, 220, 255, 0.3), inset 0 0 6px rgba(48, 220, 255, 0.08);
  }
}

/* ==========================================
   📂 下拉面板：玻璃质感 + 顶边高亮
   ========================================== */
html body .dark-dropdown-panel.ant-select-dropdown {
  background:
    linear-gradient(180deg, rgba(8, 30, 65, 0.95), rgba(4, 18, 45, 0.98)) !important;
  backdrop-filter: blur(16px);
  border: 1px solid $theme-border-color !important;
  box-shadow:
    0 8px 32px rgba(0, 0, 0, 0.8),
    inset 0 1px 0 rgba(48, 220, 255, 0.3) !important;  /* 顶部细高亮线 */
  border-radius: 6px !important;
  padding: 6px !important;
  z-index: 1050 !important;

  &::before {
    content: '';
    position: absolute;
    left: 8px; right: 8px; top: 2px;
    height: 1px;
    background: linear-gradient(90deg, transparent, $theme-highlight, transparent);
    opacity: 0.5;
  }
}

/* ==========================================
   🔍 Hover-放大浮层样式（Teleport to body,需全局作用域）
   ========================================== */
.zoom-overlay {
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
.zoom-card {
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
.zoom-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 20px;
  border-bottom: 1px solid rgba(48, 220, 255, 0.25);
  background: linear-gradient(90deg, rgba(48, 220, 255, 0.08), transparent);
  flex-shrink: 0;
}
.zoom-card-title {
  font-size: 16px;
  font-weight: 600;
  color: #e6f7ff;
  letter-spacing: 1.5px;
  text-shadow: 0 0 6px rgba(48, 220, 255, 0.6);
}
.zoom-card-hint {
  font-size: 12px;
  color: rgba(200, 225, 255, 0.55);
  letter-spacing: 0.5px;
}
.zoom-card-body {
  flex: 1 1 auto;
  min-height: 0;
  padding: 12px 18px 16px;
  overflow: hidden;
  /* ✅ 不再 display:flex — 让 m-card 走文档流,height:100% 才能正常撑满 */
}
.zoom-card-body > * {
  width: 100%;
  height: 100%;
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
