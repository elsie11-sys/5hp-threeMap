<template>
  <div class="chart-box">
    <m-card :title="meta.cardTitle" :width="cardWidth" :height="cardHeight" :fill-parent="fillParent">
      <div class="gs-wrap">
        <!-- ✅ 顶部两块大数字(参考图2) -->
        <div class="gs-stats">
          <div class="gs-stat gs-stat-male">
            <div class="gs-icon">♂</div>
            <div class="gs-info">
              <div class="gs-label">{{ meta.metrics[0].label }}</div>
              <div class="gs-num">{{ stats.maleAvg }}<span class="gs-unit">%</span></div>
            </div>
          </div>
          <div class="gs-stat gs-stat-female">
            <div class="gs-icon">♀</div>
            <div class="gs-info">
              <div class="gs-label">{{ meta.metrics[1].label }}</div>
              <div class="gs-num">{{ stats.femaleAvg }}<span class="gs-unit">%</span></div>
            </div>
          </div>
        </div>

        <!-- ✅ 左右对称条形图(男生向左,女生向右,中间为 0 轴) -->
        <v-chart ref="vChart" :option="option" :autoresize="true" class="gs-chart" />
      </div>
    </m-card>
  </div>
</template>

<script setup>
import { computed } from "vue"
import mCard from "@/components/mCard/index.vue"
import VChart from "vue-echarts"

const props = defineProps({
  tab: { type: String, default: "vision" },
  school: { type: Object, default: () => ({}) },
  // ✅ zoom 放大时由 DashboardFrame 通过 scoped slot 传 true
  fillParent: { type: Boolean, default: false },
})

// ✅ fillParent=true 时 width/height 用 100% 撑满
const cardWidth = computed(() => props.fillParent ? "100%" : 420)
const cardHeight = computed(() => props.fillParent ? "100%" : 275)

// ✅ 5 个 tab 的元数据(标题/指标名/数值范围/男/女配色)
const TAB_META = {
  vision: {
    cardTitle: "性别/年级近视率对比",
    metrics: [
      { label: "男生近视率", unit: "%" },
      { label: "女生近视率", unit: "%" },
    ],
    maleColor: "#30DCFF",
    femaleColor: "#FF6B9D",
    baseRange: [40, 90],
    diffBase: 8,
  },
  oral: {
    cardTitle: "性别/年级龋齿率对比",
    metrics: [
      { label: "男生龋齿率", unit: "%" },
      { label: "女生龋齿率", unit: "%" },
    ],
    maleColor: "#5BB6FF",
    femaleColor: "#F0883E",
    baseRange: [10, 40],
    diffBase: 4,
  },
  mental: {
    cardTitle: "性别/年级心理问题率对比",
    metrics: [
      { label: "男生心理问题率", unit: "%" },
      { label: "女生心理问题率", unit: "%" },
    ],
    maleColor: "#7B8FF7",
    femaleColor: "#B370FF",
    baseRange: [8, 25],
    diffBase: 3,
  },
  weight: {
    cardTitle: "性别/年级超重肥胖率对比",
    metrics: [
      { label: "男生超重肥胖率", unit: "%" },
      { label: "女生超重肥胖率", unit: "%" },
    ],
    maleColor: "#FFD86F",
    femaleColor: "#FF8A65",
    baseRange: [10, 28],
    diffBase: 4,
  },
  spine: {
    cardTitle: "性别/年级脊柱弯曲异常率对比",
    metrics: [
      { label: "男生脊柱弯曲率", unit: "%" },
      { label: "女生脊柱弯曲率", unit: "%" },
    ],
    maleColor: "#67E0C3",
    femaleColor: "#FF6B9D",
    baseRange: [3, 16],
    diffBase: 2,
  },
}
const meta = computed(() => TAB_META[props.tab] || TAB_META.vision)

// ✅ 基于 school+tab 派生稳定数据
const chartData = computed(() => {
  const key = (props.school?.id || "school") + (props.school?.name || "") + props.tab
  let h = 0
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 100000
  const r = () => { h = (h * 9301 + 49297) % 233280; return h / 233280 }
  const grades = ["初一", "初二", "初三", "初四"]
  const cfg = meta.value
  const baseM = cfg.baseRange[0]
  const spreadM = cfg.baseRange[1] - cfg.baseRange[0]
  const male = grades.map((_, i) => {
    const v = baseM + (spreadM * (i / 3)) + r() * 3
    return +Math.max(2, Math.min(95, v)).toFixed(1)
  })
  const female = male.map((m) => {
    const v = m - cfg.diffBase + r() * 2 // 女生比男生略高(近视率/心理问题)
    return +Math.max(2, Math.min(95, v)).toFixed(1)
  })
  return { grades, male, female }
})

// ✅ 顶部两块大数字(男生/女生平均近视率)
const stats = computed(() => {
  const { male, female } = chartData.value
  const avg = (arr) => +(arr.reduce((s, v) => s + v, 0) / arr.length).toFixed(1)
  return { maleAvg: avg(male), femaleAvg: avg(female) }
})

// ✅ 左右对称条形图 ECharts option
const option = computed(() => {
  const { grades, male, female } = chartData.value
  const cfg = meta.value
  // 男生用负数(向左延伸),女生用正数(向右延伸)
  const maleNeg = male.map((v) => -v)
  return {
    grid: { left: 40, right: 40, top: 4, bottom: 4, containLabel: true },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow", shadowStyle: { opacity: 0.1 } },
      backgroundColor: "rgba(0,20,40,0.92)",
      borderColor: "rgba(48, 220, 255, 0.55)",
      borderWidth: 1,
      textStyle: { color: "#ffffff", fontSize: 11 },
      formatter: (params) => {
        const p1 = params.find((p) => p.seriesName === "男生")
        const p2 = params.find((p) => p.seriesName === "女生")
        return `${p1.axisValue}<br/>` +
          `<span style="display:inline-block;width:8px;height:8px;background:${cfg.maleColor};border-radius:50%;margin-right:4px"></span>男生: <b>${Math.abs(p1.value)}%</b><br/>` +
          `<span style="display:inline-block;width:8px;height:8px;background:${cfg.femaleColor};border-radius:50%;margin-right:4px"></span>女生: <b>${p2.value}%</b>`
      },
    },
    xAxis: {
      type: "value",
      min: -100,
      max: 100,
      interval: 25,
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)", type: [3, 3] } },
      axisLabel: {
        color: "rgba(160, 190, 220, 0.55)",
        fontSize: 9,
        fontFamily: "DIN Alternate",
        formatter: (v) => Math.abs(v),
      },
    },
    yAxis: {
      type: "category",
      data: grades,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: "rgba(200, 225, 255, 0.85)",
        fontSize: 11,
        margin: 10,
      },
    },
    series: [
      {
        name: "男生",
        type: "bar",
        stack: "gs",
        barWidth: 10,
        data: maleNeg,
        itemStyle: {
          color: {
            type: "linear", x: 0, y: 0, x2: 1, y2: 0,
            colorStops: [
              { offset: 0, color: cfg.maleColor + "30" },
              { offset: 1, color: cfg.maleColor + "ff" },
            ],
          },
          borderRadius: [0, 4, 4, 0],
        },
        label: {
          show: true,
          position: "end",
          distance: 8,
          color: cfg.maleColor,
          fontSize: 10,
          fontFamily: "DIN Alternate",
          fontWeight: "bold",
          formatter: (p) => Math.abs(p.value) + "%",
          clip: false,
        },
      },
      {
        name: "女生",
        type: "bar",
        stack: "gs",
        barWidth: 10,
        data: female,
        itemStyle: {
          color: {
            type: "linear", x: 0, y: 0, x2: 1, y2: 0,
            colorStops: [
              { offset: 0, color: cfg.femaleColor + "ff" },
              { offset: 1, color: cfg.femaleColor + "30" },
            ],
          },
          borderRadius: [4, 0, 0, 4],
        },
        label: {
          show: true,
          position: "end",
          distance: 8,
          color: cfg.femaleColor,
          fontSize: 10,
          fontFamily: "DIN Alternate",
          fontWeight: "bold",
          formatter: (p) => p.value + "%",
          clip: false,
        },
      },
    ],
  }
})
</script>

<style lang="scss" scoped>
.chart-box {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.gs-wrap {
  display: flex;
  flex-direction: column;
  height: 100%;   /* ✅ m-card-bd-content 已经 top:36px 让出 header */
  padding: 4px 8px 0;
}

/* ✅ 顶部 2 块大数字 */
.gs-stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-bottom: 6px;
  flex-shrink: 0;
}
.gs-stat {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 12px;
  background: linear-gradient(135deg, rgba(20, 60, 110, 0.4) 0%, rgba(8, 26, 56, 0.6) 100%);
  border: 1px solid rgba(48, 220, 255, 0.3);
  border-radius: 4px;
  position: relative;
  overflow: hidden;

  &::before {
    content: "";
    position: absolute;
    top: 0; left: 0;
    width: 100%; height: 100%;
    background: radial-gradient(circle at 0% 50%, currentColor 0%, transparent 50%);
    opacity: 0.06;
    pointer-events: none;
  }
}
.gs-stat-male {
  color: #30DCFF;
  border-color: rgba(48, 220, 255, 0.4);
}
.gs-stat-female {
  color: #FF6B9D;
  border-color: rgba(255, 107, 157, 0.4);
}

.gs-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  font-size: 16px;
  font-weight: 700;
  color: #fff;
  flex-shrink: 0;
  text-shadow: 0 0 6px currentColor;
}
.gs-stat-male .gs-icon {
  background: linear-gradient(135deg, rgba(48, 220, 255, 0.6), rgba(48, 220, 255, 0.25));
  box-shadow: 0 0 12px rgba(48, 220, 255, 0.5), inset 0 0 6px rgba(255,255,255,0.15);
}
.gs-stat-female .gs-icon {
  background: linear-gradient(135deg, rgba(255, 107, 157, 0.6), rgba(255, 107, 157, 0.25));
  box-shadow: 0 0 12px rgba(255, 107, 157, 0.5), inset 0 0 6px rgba(255,255,255,0.15);
}

.gs-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.gs-label {
  font-size: 10px;
  color: rgba(200, 225, 255, 0.78);
  letter-spacing: 0.5px;
  line-height: 1.1;
}
.gs-num {
  font-family: "DIN Alternate", "D-DIN", sans-serif;
  font-size: 22px;
  font-weight: 700;
  color: #ffffff;
  line-height: 1.1;
  text-shadow: 0 0 6px currentColor;
  margin-top: 1px;
}
.gs-unit {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.7);
  font-weight: 400;
  margin-left: 2px;
}

/* ✅ 条形图 */
.gs-chart {
  flex: 1;
  min-height: 0;
  width: 100%;
}
</style>
