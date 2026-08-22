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

        <!-- 热力矩阵 table:固定单元格尺寸,参照图效果 -->
        <div class="hm-scroll">
          <table class="hm-table">
            <!-- 列头行 -->
            <thead>
              <tr>
                <th class="hm-corner">年级\班级</th>
                <th v-for="(cls, i) in classes" :key="`c-${i}`" class="hm-col-head">{{ cls }}班</th>
              </tr>
            </thead>
            <!-- 数据行 -->
            <tbody>
              <tr v-for="(grade, gi) in grades" :key="`g-${gi}`">
                <td class="hm-row-head">{{ grade }}</td>
                <td
                  v-for="(cls, ci) in classes"
                  :key="`${gi}-${ci}`"
                  class="hm-data"
                  :style="cellStyle(matrix[gi][ci])"
                  :title="`${grade} ${cls}班:${matrix[gi][ci].toFixed(2)}%`"
                >{{ matrix[gi][ci].toFixed(2) }}%</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </m-card>
  </div>
</template>

<script setup>
import { computed } from "vue"
import mCard from "@/components/mCard/index.vue"

const props = defineProps({
  tab: { type: String, default: "vision" },
  school: { type: Object, default: () => ({}) },
})

const grades = ["初一", "初二", "初三", "初四"]
const classes = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11"]
const totalGrades = grades.length
const totalClasses = classes.length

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
    colors: ["#7B8FF7", "#B370FF", "#F0883E", "#E85D5D"],
    baseRange: [5, 22],
  },
  weight: {
    title: "年级·班级超重肥胖率热力矩阵", unit: "%",
    legend: ["正常(≤6)", "超重(6-12)", "肥胖(12-18)", "重度(>18)"],
    ranges: [[0, 6], [6, 12], [12, 18], [18, 30]],
    colors: ["#67E0C3", "#FFD86F", "#FF8A65", "#E85D5D"],
    baseRange: [6, 20],
  },
  spine: {
    title: "年级·班级脊柱弯曲率热力矩阵", unit: "%",
    legend: ["正常(≤2)", "轻度(2-5)", "中度(5-10)", "重度(>10)"],
    ranges: [[0, 2], [2, 5], [5, 10], [10, 25]],
    colors: ["#67E0C3", "#5BB6FF", "#FFD86F", "#E85D5D"],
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
  return grades.map((_, gi) =>
    classes.map((__, ci) => {
      const base = lo + ((hi - lo) * (gi / 3)) + ((ci % 4) - 1.5) * 1.5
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

/* ✅ 热力矩阵容器:294-20-2(top)-4(bot) = 268px */
.hm-scroll {
  flex: 0 0 268px;
  width: 100%;
  overflow: hidden;
  box-sizing: border-box;
}

/* ✅ 表格:参照图效果
   - 表头行:24px 高
   - 数据行:54px 高(参照图表头窄数据行高)
   - 年级列:38px 宽
   - 班级列:75px 宽
   - 总高:24 + 54×4 + 2×4(border-spacing) = 248px < 268px(容器),完整显示 */
.hm-table {
  width: 100%;
  height: 268px;
  border-collapse: separate;
  border-spacing: 2px;
  table-layout: fixed;
  box-sizing: border-box;

  th, td {
    width: 75px;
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

  /* 年级列:38px 宽 */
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
