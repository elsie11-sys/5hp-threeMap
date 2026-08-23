<template>
  <div class="chart-box chart-box-wide">
    <!-- ✅ 匹配 bottom-panel(1000x380),m-card header=36px,内容区=294px -->
    <m-card :title="meta.title" :width="1000" :height="330">
      <div class="hwrap">
        <!-- 顶部图例 -->
        <div class="hm-legend">
          <span class="lg-item"><i class="dot good"></i>{{ meta.legend[0] }}</span>
          <span class="lg-item"><i class="dot low"></i>{{ meta.legend[1] }}</span>
          <span class="lg-item"><i class="dot mid"></i>{{ meta.legend[2] }}</span>
          <span class="lg-item"><i class="dot high"></i>{{ meta.legend[3] }}</span>
          <span class="lg-spacer"></span>
          <span class="lg-meta">单位:{{ meta.unit }} ｜ 共 {{ totalClasses }} 班级 × {{ totalGrades }} 年级</span>
        </div>

        <!-- 热力矩阵:默认视口 3 年级 × 10 班,超出滚动 + 鼠标拖动平移 -->
        <div
          ref="scrollRef"
          class="hm-scroll"
          :class="{ 'is-dragging': isDragging }"
          @mousedown="onPanStart"
        >
          <table class="hm-table">
            <!-- ✅ 方向:列=班级(按 maxClassCount=15 撑满),行=年级(6 行初+高)
                 每个年级用各自的班级数渲染,短的年级右边留空 -->
            <thead>
              <tr>
                <th class="hm-corner">年级\班级</th>
                <th
                  v-for="ci in maxClassCount"
                  :key="`c-${ci}`"
                  class="hm-col-head"
                  :style="{ width: colWidth + 'px' }"
                >{{ ci }}班</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(g, gi) in gradeList" :key="`g-${gi}`">
                <td class="hm-row-head">{{ g.name }}</td>
                <td
                  v-for="(_, ci) in g.count"
                  :key="`${gi}-${ci}`"
                  class="hm-data"
                  :style="[cellStyle(matrix[gi][ci]), { width: colWidth + 'px' }]"
                  :title="`${g.name} ${ci + 1}班:${matrix[gi][ci].toFixed(2)}%`"
                >{{ matrix[gi][ci].toFixed(2) }}%</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- 底部操作提示 -->
        <div class="hm-tip">提示:鼠标按住可拖动 / 滚动条查看更多</div>
      </div>
    </m-card>
  </div>
</template>

<script setup>
import { computed, ref, onMounted, onBeforeUnmount } from "vue"
import mCard from "@/components/mCard/index.vue"

const props = defineProps({
  tab: { type: String, default: "vision" },
  school: { type: Object, default: () => ({}) },
})

// ✅ 年级配置:每个年级独立的班级数
//   初中各 10 班(沿用之前设定),高一/高二各 15 班,高三 13 班
const gradeList = [
  { name: "初一", count: 10 },
  { name: "初二", count: 10 },
  { name: "初三", count: 10 },
  { name: "高一", count: 15 },
  { name: "高二", count: 15 },
  { name: "高三", count: 13 },
]
const totalGrades = gradeList.length
const totalClasses = gradeList.reduce((sum, g) => sum + g.count, 0)
const maxClassCount = Math.max(...gradeList.map(g => g.count))

// ✅ 视口列数:横向默认只显示 7 个班,超出通过横向滚动条查看
const VIEWPORT_COLS = 7

// ✅ 拖动平移:鼠标按住可拖动查看完整内容
const scrollRef = ref(null)
const isDragging = ref(false)
let panX = 0
let panY = 0
let panSL = 0
let panST = 0

// ✅ 列宽自适应:按视口列数(7)撑满容器宽
const colWidth = ref(75)
let ro = null
function recalcColWidth() {
  if (!scrollRef.value) return
  const w = scrollRef.value.clientWidth
  // 容器宽 - 行头 38px - 7 列 border-spacing 2*(7-1)=12px,均分给 7 列
  colWidth.value = Math.max(30, Math.floor((w - 38 - (VIEWPORT_COLS - 1) * 2) / VIEWPORT_COLS))
}

function onPanStart(e) {
  if (e.button !== 0 || !scrollRef.value) return
  isDragging.value = true
  panX = e.clientX
  panY = e.clientY
  panSL = scrollRef.value.scrollLeft
  panST = scrollRef.value.scrollTop
  window.addEventListener("mousemove", onPanMove)
  window.addEventListener("mouseup", onPanEnd)
  // 防止选中文本
  e.preventDefault()
}

function onPanMove(e) {
  if (!isDragging.value || !scrollRef.value) return
  e.preventDefault()
  scrollRef.value.scrollLeft = panSL - (e.clientX - panX)
  scrollRef.value.scrollTop = panST - (e.clientY - panY)
}

function onPanEnd() {
  isDragging.value = false
  window.removeEventListener("mousemove", onPanMove)
  window.removeEventListener("mouseup", onPanEnd)
}

onMounted(() => {
  if (scrollRef.value) {
    recalcColWidth()
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => recalcColWidth())
      ro.observe(scrollRef.value)
    }
  }
})

onBeforeUnmount(() => {
  if (ro) ro.disconnect()
  window.removeEventListener("mousemove", onPanMove)
  window.removeEventListener("mouseup", onPanEnd)
})

const TAB_META = {
  vision: {
    title: "年级·班级视力热力矩阵", unit: "%",
    legend: ["正常视力(≤30)", "低度视力(30-45)", "中度视力(45-60)", "高度视力(>60)"],
    ranges: [[0, 30], [30, 45], [45, 60], [60, 100]],
    colors: ["#19FFC6", "#30DCFF", "#FFD86F", "#FF4D6D"],
    baseRange: [22, 65],
  },
  oral: {
    title: "年级·班级龋齿率热力矩阵", unit: "%",
    legend: ["正常(≤8)", "低度(8-15)", "中度(15-22)", "重度(>22)"],
    ranges: [[0, 8], [8, 15], [15, 22], [22, 50]],
    colors: ["#5FE0A0", "#5BB6FF", "#F5C842", "#E85D5D"],
    baseRange: [8, 30],
  },
  mental: {
    title: "年级·班级心理问题率热力矩阵", unit: "%",
    legend: ["正常(≤5)", "低度(5-10)", "中度(10-18)", "重度(>18)"],
    ranges: [[0, 5], [5, 10], [10, 18], [18, 35]],
    colors: ["#19FFC6", "#30DCFF", "#FFD86F", "#FF4D6D"],
    baseRange: [5, 22],
  },
  weight: {
    title: "年级·班级超重肥胖率热力矩阵", unit: "%",
    legend: ["正常(≤6)", "超重(6-12)", "肥胖(12-18)", "重度(>18)"],
    ranges: [[0, 6], [6, 12], [12, 18], [18, 30]],
    colors: ["#19FFC6", "#30DCFF", "#FFD86F", "#FF4D6D"],
    baseRange: [6, 20],
  },
  spine: {
    title: "年级·班级脊柱弯曲率热力矩阵", unit: "%",
    legend: ["正常(≤2)", "轻度(2-5)", "中度(5-10)", "重度(>10)"],
    ranges: [[0, 2], [2, 5], [5, 10], [10, 25]],
    colors: ["#19FFC6", "#30DCFF", "#FFD86F", "#FF4D6D"],
    baseRange: [2, 14],
  },
}
const meta = computed(() => TAB_META[props.tab] || TAB_META.vision)

const matrix = computed(() => {
  const key = (props.school?.id || "school") + (props.school?.name || "") + props.tab
  let h = 0
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 100000
  const r = () => { h = (h * 9301 + 49297) % 233280; return h / 233280 }
  const cfg = meta.value
  const [lo, hi] = cfg.baseRange
  return gradeList.map((g, gi) =>
    Array.from({ length: g.count }, (_, ci) => {
      const base = lo + ((hi - lo) * (gi / (gradeList.length - 1))) + ((ci % 4) - 1.5) * 1.5
      return Math.max(lo * 0.5, Math.min(hi * 1.15, base + r() * (hi - lo) * 0.2))
    })
  )
})

function cellStyle(value) {
  const cfg = meta.value
  const { ranges, colors } = cfg
  let bg = colors[3] + "55"
  let color = "#ffffff"
  for (let i = ranges.length - 1; i >= 0; i--) {
    const [lo, hi] = ranges[i]
    if (value >= lo && value < hi) {
      bg = colors[i] + (i === 0 ? "55" : i === 1 ? "60" : i === 2 ? "65" : "70")
      color = i === 0 ? "#b8ffea" : i === 1 ? "#b6e6ff" : i === 2 ? "#fff3b0" : "#ffc6d2"
      break
    }
  }
  if (value >= ranges[ranges.length - 1][1]) {
    bg = colors[3] + "75"
    color = "#ffc6d2"
  }
  return { background: bg, color }
}
</script>

<style lang="scss" scoped>
/* ✅ 高度约束链:bottom-panel 380px → chart-box 330px → m-card 内容区 294px → hwrap 294px */
.chart-box,
.chart-box-wide {
  width: 100%;
  height: 330px;
  min-width: 0;
  min-height: 0;
  display: flex;
  justify-content: center;
  align-items: stretch;
}

/* m-card 三层容器:与 chart-box 同高 */
.chart-box-wide :deep(.m-card) {
  width: 1000px !important;
  height: 330px !important;
  max-width: 100% !important;
  max-height: 100% !important;
  min-width: 0 !important;
  min-height: 0 !important;
  overflow: hidden;
  box-sizing: border-box;
}
.chart-box-wide :deep(.m-card-bd) {
  width: 100% !important;
  height: 100% !important;
  min-width: 0 !important;
  min-height: 0 !important;
  overflow: hidden;
  box-sizing: border-box;
}
.chart-box-wide :deep(.m-card-bd-content) {
  width: 100% !important;
  height: 100% !important;
  min-width: 0 !important;
  min-height: 0 !important;
  overflow: hidden;
  box-sizing: border-box;
}

/* ✅ 内容区:撑满 m-card 内容区(zoom 模式下 m-card 整体放大,hwrap 也跟着 100%) */
.hwrap {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;             /* ✅ 之前是固定 294px,zoom 时会显得太小 */
  padding: 2px 8px 4px 8px;
  overflow: hidden;
  box-sizing: border-box;
}

/* ✅ 图例行:固定 20px */
.hm-legend {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 2px 2px 3px;
  font-size: 10px;
  color: rgba(200, 225, 255, 0.78);
  flex: 0 0 20px;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  flex-wrap: nowrap;
  overflow: hidden;
}
.lg-spacer { flex: 1; min-width: 4px; }
.lg-meta {
  font-family: "DIN Alternate", sans-serif;
  font-size: 9px;
  color: rgba(160, 190, 220, 0.55);
  letter-spacing: 0.3px;
  white-space: nowrap;
  flex-shrink: 0;
}
.lg-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 9px;
  white-space: nowrap;
  flex-shrink: 0;
  i {
    display: inline-block;
    width: 8px; height: 8px;
    border-radius: 2px;
    flex-shrink: 0;
  }
  .dot.good { background: rgba(25, 255, 198, 0.6); box-shadow: 0 0 3px rgba(25, 255, 198, 0.4); }
  .dot.low  { background: rgba(48, 220, 255, 0.6); box-shadow: 0 0 3px rgba(48, 220, 255, 0.4); }
  .dot.mid  { background: rgba(255, 215, 111, 0.6); box-shadow: 0 0 3px rgba(255, 215, 111, 0.4); }
  .dot.high { background: rgba(255, 77, 109, 0.6);  box-shadow: 0 0 3px rgba(255, 77, 109, 0.4); }
}

/* ✅ 热力矩阵容器:与原版一致 —— 占满 100% 宽 × 268px 高
   - overflow: auto 让内容超出时自动出滚动条
   - 鼠标拖动平移(逻辑保留) */
.hm-scroll {
  flex: 0 0 268px;
  width: 100%;
  overflow: auto;
  cursor: grab;
  user-select: none;
  box-sizing: border-box;
}
.hm-scroll.is-dragging {
  cursor: grabbing;
  scroll-behavior: auto;
}
.hm-scroll.is-dragging * { cursor: grabbing !important; }

/* ✅ 底部操作提示 */
.hm-tip {
  flex: 0 0 16px;
  width: 100%;
  text-align: center;
  font-size: 9px;
  color: rgba(160, 190, 220, 0.45);
  letter-spacing: 0.5px;
  line-height: 16px;
  font-family: "PingFangSC", "Microsoft YaHei", sans-serif;
  white-space: nowrap;
}

/* ✅ 自定义滚动条(深色 UI 风格,出现时生效) */
.hm-scroll::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}
.hm-scroll::-webkit-scrollbar-track {
  background: rgba(8, 25, 50, 0.35);
  border-radius: 3px;
}
.hm-scroll::-webkit-scrollbar-thumb {
  background: linear-gradient(180deg, rgba(80, 150, 220, 0.55), rgba(60, 120, 200, 0.55));
  border-radius: 3px;
}
.hm-scroll::-webkit-scrollbar-thumb:hover {
  background: linear-gradient(180deg, rgba(100, 180, 240, 0.85), rgba(80, 140, 220, 0.85));
}
.hm-scroll::-webkit-scrollbar-corner {
  background: rgba(8, 25, 50, 0.35);
}

/* ✅ 表格:横向按视口 7 列撑满,数据渲染 maxClassCount=15 列
   - 7 列宽 = (容器宽 - 行头 38 - 6×2) / 7 ≈ 134px
   - 表格总宽 = 38 + 15×134 + 14×2 ≈ 2080px > 1000(容器) → 横向滚动 1080px
   - 高度:24(表头) + 6×54(6 行年级) + 5×2(border-spacing) = 358 > 268(容器) → 纵向滚动
   - table-layout: fixed 模式下列宽由第一行 th 决定,所有行同步 */
.hm-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 2px;
  table-layout: fixed;
  box-sizing: border-box;

  th, td {
    height: 54px;
    text-align: center;
    vertical-align: middle;
    padding: 0;
    margin: 0;
    border: none;
    font-family: "DIN Alternate", "PingFangSC", sans-serif;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    box-sizing: border-box;
  }

  /* 行头(班级号)列:38px 宽 固定 */
  th:first-child, td:first-child {
    width: 38px;
  }
}

/* 表头行:24px 高 */
.hm-table thead tr th {
  height: 24px;
}

/* 角头 */
.hm-corner {
  background: rgba(8, 25, 50, 0.4) !important;
  color: rgba(180, 210, 240, 0.45) !important;
  font-size: 7px !important;
  font-weight: 500 !important;
}

/* 列头 */
.hm-col-head {
  background: linear-gradient(135deg, rgba(20, 65, 120, 0.8), rgba(8, 30, 65, 0.5)) !important;
  color: #d8eeff !important;
  font-size: 9px !important;
  font-weight: 500 !important;
  text-shadow: 0 0 2px rgba(80, 180, 255, 0.4);
}

/* 行头 */
.hm-row-head {
  background: linear-gradient(135deg, rgba(20, 65, 120, 0.8), rgba(8, 30, 65, 0.5)) !important;
  color: #d8eeff !important;
  font-size: 9px !important;
  font-weight: 500 !important;
  text-shadow: 0 0 2px rgba(80, 180, 255, 0.4);
}

/* 数据格 */
.hm-data {
  cursor: default;
  font-size: 10px;
  font-weight: 600;
  transition: filter 0.12s;
  text-shadow: 0 0 3px rgba(0, 0, 0, 0.7);
  letter-spacing: 0.3px;

  &:hover {
    filter: brightness(1.15);
    z-index: 1;
  }
}
</style>
