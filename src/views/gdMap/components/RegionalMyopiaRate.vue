<template>
  <div class="chart-box">
    <m-card :fill-parent="fillParent" :title="current.title" :width="cardWidth" :height="cardHeight">
      <v-chart ref="vChart" :option="option" :autoresize="true" />
    </m-card>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from "vue"
import * as echarts from "echarts"
import mCard from "@/components/mCard/index.vue"
import VChart from "vue-echarts"

const props = defineProps({
  tab: { type: String, default: "vision" },
  // ✅ 县区级看板:传入 district 实际学校数据 [{name, value}],覆盖默认全国数据
  data: { type: Array, default: null },
  // ✅ 自定义标题(默认按 tab 取)
  title: { type: String, default: "" },
  fillParent: { type: Boolean, default: false },
})

const cardWidth = computed(() => props.fillParent ? "100%" : 420)
const cardHeight = computed(() => props.fillParent ? "100%" : 275)// ✅ 5 个 tab 对应的数据（区域 X 率）
const tabData = {
  vision: {
    title: "区域近视率",
    data: [
      { name: "广东省",     value: 49.5 },
      { name: "山东省",     value: 50.8 },
      { name: "辽宁省",     value: 51.2 },
      { name: "内蒙古自治区", value: 51.3 },
      { name: "江西省",     value: 51.5 },
      { name: "吉林省",     value: 51.9 },
      { name: "江苏省",     value: 51.9 },
      { name: "福建省",     value: 52.4 },
      { name: "西藏自治区",   value: 52.4 },
      { name: "台湾省",     value: 52.6 },
      { name: "浙江省",     value: 52.8 },
    ],
  },
  oral: {
    title: "区域龋齿率",
    data: [
      { name: "北京市",     value: 12.4 },
      { name: "上海市",     value: 13.5 },
      { name: "广东省",     value: 15.6 },
      { name: "山东省",     value: 16.8 },
      { name: "江苏省",     value: 17.2 },
      { name: "浙江省",     value: 17.9 },
      { name: "四川省",     value: 18.4 },
      { name: "湖北省",     value: 19.1 },
      { name: "福建省",     value: 19.8 },
      { name: "湖南省",     value: 20.5 },
      { name: "河北省",     value: 21.2 },
    ],
  },
  mental: {
    title: "区域心理问题检出率",
    data: [
      { name: "北京市",     value: 11.5 },
      { name: "上海市",     value: 12.8 },
      { name: "天津市",     value: 14.2 },
      { name: "广东省",     value: 15.6 },
      { name: "江苏省",     value: 16.4 },
      { name: "浙江省",     value: 17.2 },
      { name: "山东省",     value: 18.5 },
      { name: "四川省",     value: 19.6 },
      { name: "湖北省",     value: 20.3 },
      { name: "陕西省",     value: 21.5 },
      { name: "河北省",     value: 22.8 },
    ],
  },
  weight: {
    title: "区域超重肥胖率",
    data: [
      { name: "北京市",     value: 24.6 },
      { name: "上海市",     value: 23.2 },
      { name: "天津市",     value: 22.5 },
      { name: "山东省",     value: 21.8 },
      { name: "辽宁省",     value: 21.2 },
      { name: "江苏省",     value: 20.5 },
      { name: "河北省",     value: 19.6 },
      { name: "广东省",     value: 18.4 },
      { name: "浙江省",     value: 17.8 },
      { name: "四川省",     value: 16.5 },
      { name: "云南省",     value: 15.2 },
    ],
  },
  spine: {
    title: "区域脊柱弯曲异常率",
    data: [
      { name: "北京市",     value: 5.4 },
      { name: "上海市",     value: 6.2 },
      { name: "广东省",     value: 7.5 },
      { name: "江苏省",     value: 8.1 },
      { name: "浙江省",     value: 8.6 },
      { name: "山东省",     value: 9.2 },
      { name: "四川省",     value: 9.8 },
      { name: "湖北省",     value: 10.5 },
      { name: "陕西省",     value: 11.2 },
      { name: "河南省",     value: 12.4 },
      { name: "河北省",     value: 13.6 },
    ],
  },
}

const current = computed(() => {
  // ✅ 优先使用 prop.data(县区级自定义数据)
  if (props.data && props.data.length) {
    return { title: props.title || tabData[props.tab]?.title || "区域近视率", data: props.data }
  }
  return tabData[props.tab] || tabData.vision
})
// 按值升序排序（每条数据）
const sortedData = computed(() => [...current.value.data].sort((a, b) => a.value - b.value))

const SHOW_COUNT = 5
const startIndex = ref(0)

// 切换 tab 时重置滚动位置
watch(() => props.tab, () => { startIndex.value = 0 })

function getBarColor() {
  return new echarts.graphic.LinearGradient(0, 0, 1, 0, [
    { offset: 0,    color: "rgba(74, 168, 255, 1)" },
    { offset: 0.45, color: "rgba(82, 230, 224, 1)" },
    { offset: 1,    color: "rgba(125, 255, 179, 1)" },
  ])
}

const option = computed(() => {
  const list = []
  for (let i = 0; i < SHOW_COUNT; i++) {
    list.push(sortedData.value[(startIndex.value + i) % sortedData.value.length])
  }
  return {
    grid: { left: "4%", right: "16%", top: "18%", bottom: "6%" },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow", shadowStyle: { opacity: 0.2 } },
      backgroundColor: "rgba(0,0,0,0.85)",
      borderWidth: 1,
      borderColor: "#999999",
      textStyle: { color: "#ffffff", fontSize: 10 },
      formatter: (params) => {
        const p = params[0]
        return `${p.name}：${p.value}%`
      },
    },
    xAxis: [
      {
        type: "value",
        max: 100,
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { show: false },
      },
    ],
    yAxis: [
      {
        type: "category",
        inverse: true,
        axisLabel: { show: false },
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
        data: list.map((i) => i.name),
      },
      {
        inverse: true,
        axisLine: { show: false },
        axisLabel: { show: false },
        data: [],
      },
    ],
    series: [
      {
        type: "bar",
        barWidth: 6,
        yAxisIndex: 0,
        z: 2,
        data: list.map((item) => ({
          value: item.value,
          itemStyle: {
            color: getBarColor(),
            borderRadius: 3,
            shadowBlur: 8,
            shadowColor: "rgba(80, 170, 230, 0.35)",
          },
        })),
        label: {
          show: true,
          position: ["0%", "-100%"],
          distance: 4,
          formatter: (params) => {
            const item = list[params.dataIndex]
            const rank = sortedData.value.indexOf(item) + 1
            return `{title|${rank}、${item.name}}`
          },
          rich: {
            title: { color: "#FFFFFF", fontSize: 12, align: "left" },
          },
        },
      },
      {
        name: "背景",
        type: "bar",
        yAxisIndex: 1,
        barGap: "-100%",
        data: new Array(SHOW_COUNT).fill(100),
        barWidth: 6,
        z: 0,
        itemStyle: {
          color: "rgba(90, 130, 170, 0.25)",
          borderRadius: 3,
        },
        label: {
          show: true,
          position: "right",
          distance: 8,
          formatter: (params) => {
            const item = list[params.dataIndex]
            return `{value|${item.value}%}`
          },
          rich: {
            value: { color: "#30DCFF", fontSize: 13, fontWeight: "bold", fontFamily: "DIN" },
          },
        },
      },
      {
        type: "scatter",
        yAxisIndex: 0,
        z: 3,
        symbolSize: 9,
        data: list.map((item) => [item.value, item.name]),
        itemStyle: {
          color: "#30DCFF",
          borderColor: "#ffffff",
          borderWidth: 2,
          shadowBlur: 8,
          shadowColor: "rgba(48, 220, 255, 0.6)",
        },
        tooltip: { show: false },
        silent: true,
      },
    ],
  }
})

// 定时向下滚动
let timer = null
onMounted(() => {
  timer = setInterval(() => {
    startIndex.value = (startIndex.value + 1) % sortedData.value.length
  }, 3000)
})
onBeforeUnmount(() => clearInterval(timer))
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
