<template>
  <div class="chart-box">
    <m-card :fill-parent="fillParent" :title="current.title" :width="cardWidth" :height="cardHeight">
      <v-chart ref="vChart" :option="option" :autoresize="true" />
    </m-card>
  </div>
</template>

<script setup>
import { computed } from "vue"
import * as echarts from "echarts"
import mCard from "@/components/mCard/index.vue"
import VChart from "vue-echarts"

const props = defineProps({
  tab: { type: String, default: "vision" },
  fillParent: { type: Boolean, default: false },
})

const cardWidth = computed(() => props.fillParent ? "100%" : 420)
const cardHeight = computed(() => props.fillParent ? "100%" : 275)// ✅ 5 个 tab 对应的图表数据
const tabData = {
  vision: { title: "各教育阶段近视率对比趋势",     data: [35.5, 71.1, 81.5] },
  oral:   { title: "各教育阶段龋齿率对比趋势",     data: [18.2, 32.5, 45.8] },
  mental: { title: "各教育阶段心理问题率对比趋势", data: [12.5, 18.6, 24.3] },
  weight: { title: "各教育阶段超重肥胖率对比趋势", data: [15.2, 18.4, 22.6] },
  spine:  { title: "各教育阶段脊柱弯曲率对比趋势", data: [4.5,  8.6,  12.4] },
}
const current = computed(() => tabData[props.tab] || tabData.vision)

const option = computed(() => ({
  title: {
    text: "单位/%",
    left: "5%",
    top: "8%",
    textStyle: {
      color: "#D3F8F2",
      fontSize: 14,
    },
  },
  grid: {
    left: "12%",
    top: "25%",
    width: "82%",
    height: "55%",
  },
  tooltip: {
    trigger: "axis",
    axisPointer: {
      type: "shadow",
      shadowStyle: { opacity: 0 },
    },
    backgroundColor: "rgba(0,0,0,1)",
    borderWidth: 1,
    borderColor: "#ffffff",
    textStyle: {
      color: "#ffffff",
      fontSize: 14,
    },
  },
  xAxis: [
    {
      type: "category",
      interval: 0,
      axisLine: { show: false, lineStyle: { color: "#435459" } },
      axisTick: { show: false },
      splitLine: { show: false },
      axisLabel: {
        color: "#ffffff",
        fontSize: 14,
        interval: 0,
        padding: [0, 0, 0, 0],
      },
      data: ["小学", "初中", "高中"],
    },
    {
      axisLine: { show: false, lineStyle: { color: "rgba(0,0,0,0)" } },
      data: [],
    },
  ],
  yAxis: {
    type: "value",
    min: 0,
    max: 100,
    interval: 20, // ✅ 关键：确保刻度为 0,20,40,60,80,100
    axisLine: { show: false },
    axisTick: { show: false },
    splitLine: {
      show: true,
      lineStyle: {
        type: [2, 2],
        dashOffset: 5,
        color: ["rgba(255, 255, 255, 1)"],
        opacity: 1,
        width: 0.3,
      },
    },
    axisLabel: {
      color: "#8B9EA4",
      fontSize: 14,
    },
  },
  series: [
    {
      name: "",
      data: current.value.data,
      type: "bar",
      barWidth: 4,
      stack: "b",
      z: 3,
      yAxisIndex: 0,
      showBackground: false,
      backgroundStyle: { color: "rgba(180, 180, 180, 0.2)" },
      label: {
        show: true,
        position: "top",
        distance: 15,
        color: "#ffffff",
        fontSize: 18,            /* 柱顶数值（35.5/71.1/81.5）放大,跟参考图一致 */
      },
      itemStyle: {
        borderRadius: 2,
        color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: "#19FFC6" },
          { offset: 1, color: "#33AAFF" },
        ]),
      },
    },
    {
      type: "custom",
      renderItem: (params, api) => {
        const categoryIndex = api.value(0)
        const categoryData = api.value(1)
        const basicsCoord = api.coord([categoryIndex, categoryData])
        const topBasicsYAxis = basicsCoord[1]
        const basicsXAxis = basicsCoord[0]

        return {
          type: "image",
          style: {
            x: basicsXAxis - 4.5,
            y: topBasicsYAxis - 9,
            width: 10,
            height: 10,
            image:
              "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAA4AAAAOCAYAAAAfSC3RAAAAAXNSR0IArs4c6QAAAL1JREFUOE9j/P///38GMgAjSKOMdxRJWp9sXcYA18giJMLw99MHhv9//mA1hJGZhYGZX4Dhz7s3DCgaGVlYGDjVtBi+37rO8P/PbxTNjCysDJyqWgzfb18Dy6FoBKmEKfh17wZcM0iMTUkDrgmkDkMjSJCFnZ3hwbr5KDYqBCUy/Pn5Ey6GVSMzMxPDw01LUDTK+8Uw/P37j0YayXIqWYGDHuTInsQbHeAE8PEDw/+/JCYAUtIcPDpI0QRTCwDhurXXJ/EmUwAAAABJRU5ErkJggg==",
          },
        }
      },
      xAxisIndex: 1,
      data: current.value.data,
    },
    {
      type: "bar",
      barWidth: 32,
      xAxisIndex: 1,
      barGap: "-220%",
      data: [100, 100, 100], // ✅ 背景柱高度改为100以匹配新Y轴范围
      emphasis: {
        focus: "none",
        itemStyle: { color: "rgba(255,255,255,0.8)" },
      },
      itemStyle: {
        color: "rgba(122,140,153,0.6)",
        opacity: 0.1,
      },
      z: 0,
    },
    // ✅ 连接三个柱顶的直线（非曲线），带圆形节点
    {
      name: "趋势连线",
      type: "line",
      yAxisIndex: 0,
      data: current.value.data,
      smooth: false,
      symbol: "circle",
      symbolSize: 7,
      symbolKeepAspect: false,
      lineStyle: {
        color: "#30DCFF",
        width: 1.5,
        shadowBlur: 6,
        shadowColor: "rgba(48, 220, 255, 0.6)",
      },
      itemStyle: {
        color: "#30DCFF",
        borderColor: "#ffffff",
        borderWidth: 1.2,
        shadowBlur: 8,
        shadowColor: "rgba(48, 220, 255, 0.7)",
      },
      label: { show: false },
      z: 4,
    },
  ],
}))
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
