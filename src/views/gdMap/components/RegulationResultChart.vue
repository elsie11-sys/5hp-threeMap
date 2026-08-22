<template>
  <div class="chart-box">
    <m-card :title="meta.title" :width="cardWidth" :height="cardHeight" :fill-parent="fillParent">
      <v-chart ref="vChart" :option="option" :autoresize="true" />
    </m-card>
  </div>
</template>

<script setup>
import { computed } from "vue"
import mCard from "@/components/mCard/index.vue"
import VChart from "vue-echarts"
import * as echarts from "echarts"

const props = defineProps({
  tab: { type: String, default: "vision" },
  school: { type: Object, default: () => ({}) },
  // ✅ zoom 放大时由 DashboardFrame 通过 scoped slot 传 true
  fillParent: { type: Boolean, default: false },
})

// ✅ fillParent=true 时 width/height 用 100% 撑满
const cardWidth = computed(() => props.fillParent ? "100%" : 420)
const cardHeight = computed(() => props.fillParent ? "100%" : 275)

// ✅ 5 个 tab 的元数据(单位/标题/颜色/范围)
const TAB_META = {
  vision: { title: "调控结果评估",     unit: "%", yMax: 100, interval: 20, before: "#FFD86F", after: "#19FFC6" },
  oral:   { title: "龋齿调控结果评估", unit: "%", yMax: 60,  interval: 10, before: "#F5A623", after: "#5FE0A0" },
  mental: { title: "心理调控结果评估", unit: "%", yMax: 50,  interval: 10, before: "#B370FF", after: "#67E0C3" },
  weight: { title: "体重调控结果评估", unit: "%", yMax: 40,  interval: 10, before: "#FF8A65", after: "#30DCFF" },
  spine:  { title: "脊柱调控结果评估", unit: "%", yMax: 25,  interval: 5,  before: "#FF6B9D", after: "#5BB6FF" },
}
const meta = computed(() => TAB_META[props.tab] || TAB_META.vision)

// ✅ 基于 school id + tab 派生稳定数据
const chartData = computed(() => {
  const key = (props.school?.id || "school") + (props.school?.name || "") + props.tab
  let h = 0
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 100000
  const r = () => { h = (h * 9301 + 49297) % 233280; return h / 233280 }
  const grades = ["初一", "初二", "初三", "初四"]
  const range = { vision: [50, 75], oral: [22, 42], mental: [15, 32], weight: [14, 28], spine: [4, 14] }[props.tab] || [10, 50]
  const dropRatio = { vision: 0.55, oral: 0.6, mental: 0.45, weight: 0.5, spine: 0.5 }[props.tab] || 0.5
  const before = grades.map((_, i) => {
    const v = range[0] + ((range[1] - range[0]) * (i / 3)) + r() * 4
    return +v.toFixed(1)
  })
  const after = before.map((v) => +(v * dropRatio + r() * 1.5).toFixed(1))
  return { grades, before, after }
})

const option = computed(() => {
  const { grades, before, after } = chartData.value
  const m = meta.value
  return {
    grid: { left: "10%", right: "10%", top: "24%", bottom: "16%" },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow", shadowStyle: { opacity: 0.1 } },
      backgroundColor: "rgba(0,20,40,0.92)",
      borderColor: "rgba(48, 220, 255, 0.55)",
      borderWidth: 1,
      textStyle: { color: "#ffffff", fontSize: 11 },
    },
    legend: {
      data: ["调控前", "调控后"],
      top: 4,
      right: 8,
      itemWidth: 14,
      itemHeight: 8,
      textStyle: { color: "rgba(200, 225, 255, 0.85)", fontSize: 11 },
      itemGap: 14,
    },
    xAxis: {
      type: "category",
      data: grades,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: "rgba(200, 225, 255, 0.78)", fontSize: 10, margin: 6 },
    },
    yAxis: {
      type: "value",
      name: `单位：${m.unit}`,
      nameTextStyle: { color: "rgba(200, 225, 255, 0.5)", fontSize: 9, padding: [0, 0, 4, 0] },
      min: 0,
      max: m.yMax,
      interval: m.interval,
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: "rgba(255,255,255,0.07)", type: [3, 3] } },
      axisLabel: { color: "rgba(160, 190, 220, 0.7)", fontSize: 9 },
    },
    series: [
      {
        name: "调控前",
        type: "bar",
        barWidth: 10,
        data: before,
        itemStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: m.before },
            { offset: 1, color: m.before + "40" },
          ]),
          borderRadius: [2, 2, 0, 0],
        },
        z: 2,
      },
      {
        name: "调控后",
        type: "bar",
        barWidth: 10,
        data: after,
        itemStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: m.after },
            { offset: 1, color: m.after + "40" },
          ]),
          borderRadius: [2, 2, 0, 0],
        },
        z: 2,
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
</style>
