<template>
  <div class="chart-box">
    <m-card :fill-parent="fillParent" :title="current.title" :width="cardWidth" :height="cardHeight">
      <v-chart ref="vChart" :option="option" :autoresize="true" class="echart" />
    </m-card>
  </div>
</template>

<script setup>
import { ref, computed } from "vue";
import * as echarts from "echarts";
import mCard from "@/components/mCard/index.vue";
import VChart from "vue-echarts";

const props = defineProps({
  tab: { type: String, default: "vision" },
  fillParent: { type: Boolean, default: false },
});

const cardWidth = computed(() => props.fillParent ? "100%" : 420)
const cardHeight = computed(() => props.fillParent ? "100%" : 275)

const stages = ["小学", "初中", "高中"];

// ✅ 5 个 tab 对应的标题和年份数据
const tabData = {
  vision: {
    title: "各教育阶段近视率",
    yearData: {
      2019: { values: [28.3, 52.6, 68.4], color: "#5BB6FF", rgba: "rgba(91, 182, 255," },
      2025: { values: [46.8, 78.3, 92.1], color: "#19FFC6", rgba: "rgba(25, 255, 198," },
    },
  },
  oral: {
    title: "各教育阶段龋齿率",
    yearData: {
      2019: { values: [15.2, 28.4, 38.5], color: "#5BB6FF", rgba: "rgba(91, 182, 255," },
      2025: { values: [22.6, 36.8, 50.2], color: "#19FFC6", rgba: "rgba(25, 255, 198," },
    },
  },
  mental: {
    title: "各教育阶段心理问题检出率",
    yearData: {
      2019: { values: [10.2, 15.6, 20.5], color: "#5BB6FF", rgba: "rgba(91, 182, 255," },
      2025: { values: [16.8, 24.6, 32.1], color: "#19FFC6", rgba: "rgba(25, 255, 198," },
    },
  },
  weight: {
    title: "各教育阶段超重肥胖率",
    yearData: {
      2019: { values: [12.5, 15.6, 19.8], color: "#5BB6FF", rgba: "rgba(91, 182, 255," },
      2025: { values: [19.4, 22.5, 28.6], color: "#19FFC6", rgba: "rgba(25, 255, 198," },
    },
  },
  spine: {
    title: "各教育阶段脊柱弯曲异常率",
    yearData: {
      2019: { values: [3.2, 6.5, 9.8],   color: "#5BB6FF", rgba: "rgba(91, 182, 255," },
      2025: { values: [5.8, 10.5, 15.2], color: "#19FFC6", rgba: "rgba(25, 255, 198," },
    },
  },
};
const current = computed(() => tabData[props.tab] || tabData.vision);

function buildBarGradient(rgba) {
  return new echarts.graphic.LinearGradient(0, 0, 0, 1, [
    { offset: 0, color: rgba + " 0.95)" },
    { offset: 1, color: rgba + " 0.35)" },
  ]);
}

const option = computed(() => ({
  // ✅ y 轴上方显示"单位/%"，与"各教育阶段近视率对比趋势"完全一致
  title: {
    text: "单位/%",
    left: "5%",
    top: "8%",
    textStyle: {
      color: "#D3F8F2",
      fontSize: 12,
    },
  },
  tooltip: {
    trigger: "axis",
    axisPointer: {
      type: "shadow",
      shadowStyle: { color: "rgba(48, 220, 255, 0.08)" },
    },
    backgroundColor: "rgba(8, 24, 50, 0.95)",
    borderColor: "#30DCFF",
    borderWidth: 1,
    textStyle: { color: "#fff", fontSize: 16 },
    formatter: (params) => {
      const lines = params
        .map((p) => {
          const dot = `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${p.color};margin-right:6px;vertical-align:middle"></span>`;
          return `<div style="line-height:1.8">${dot}${p.seriesName}：<b style="color:#30DCFF;font-size:19px">${p.value}%</b></div>`;
        })
        .join("");
      return `<div style="font-weight:bold;margin-bottom:4px;color:#7EC8FF;border-bottom:1px solid rgba(48,220,255,0.2);padding-bottom:4px">${params[0].axisValue}</div>${lines}`;
    },
  },
  // ✅ 去掉单位旁的图标，色系与"各教育阶段近视率对比趋势"一致
  legend: {
    data: Object.keys(current.value.yearData).map((y) => `${y}年`),
    right: 10,
    top: 8,
    textStyle: { color: "#7EC8FF", fontSize: 16 },
    itemWidth: 12,
    itemHeight: 8,
    itemGap: 10,
  },
  grid: {
    left: "12%",
    right: "6%",
    top: "25%",
    bottom: "10%",
    containLabel: true,
  },
  xAxis: {
    type: "category",
    data: stages,
    axisLine: { show: false, lineStyle: { color: "#435459" } },
    axisTick: { show: false },
    axisLabel: { color: "#ffffff", fontSize: 16, margin: 8 },
  },
  yAxis: {
    type: "value",
    min: 0,
    max: 100,
    interval: 20,
    axisLine: { show: false },
    axisTick: { show: false },
    // ✅ 与"对比趋势"一致的虚线 + y 轴文字色（#8B9EA4 灰青色）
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
    axisLabel: { color: "#8B9EA4", fontSize: 14 },
  },
  series: Object.entries(current.value.yearData).map(([year, info]) => ({
    name: `${year}年`,
    type: "bar",
    // ✅ 色条进一步变细：百分比降至 10%，最大宽度限制为 12px
    barWidth: "10%",
    barMaxWidth: 12,
    barGap: "40%",           // 间距同步拉大，避免两根细柱贴在一起
    data: info.values,
    itemStyle: {
      color: buildBarGradient(info.rgba),
      borderRadius: [3, 3, 0, 0],   // 极细柱体搭配更小圆角
      shadowBlur: 6,
      shadowColor: info.rgba + " 0.45)",
    },
    label: { show: false },
    emphasis: {
      itemStyle: {
        shadowBlur: 15,
        shadowColor: info.rgba + " 0.7)",
      },
    },
    z: 3,
  })),
}));
</script>

<style lang="scss" scoped>
.chart-box {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}
.echart {
  width: 100%;
  height: 100%;
}
</style>