<template>
  <div ref="mapRef" class="mini-china-map">
    <div class="mini-map-title">全国位置</div>
    <div class="mini-map-canvas" ref="canvasRef"></div>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, watch, nextTick } from "vue"
import * as echarts from "echarts"

const props = defineProps({
  highlightName: { type: String, default: "" },
  // 多个高亮(比如市级要同时高亮省,县区要同时高亮省+市)
  highlightNames: { type: Array, default: () => [] },
})

const mapRef = ref(null)
const canvasRef = ref(null)
let chart = null
let resizeObserver = null

const BASE = (import.meta.env && import.meta.env.BASE_URL) || "/"

async function loadGeoJson() {
  const resp = await fetch(`${BASE}assets/json/中华人民共和国.json`)
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
  return await resp.json()
}

function getHighlightList() {
  const list = []
  if (props.highlightNames?.length) {
    props.highlightNames.forEach((n) => list.push(n))
  } else if (props.highlightName) {
    list.push(props.highlightName)
  }
  return list.filter(Boolean)
}

function renderChart() {
  if (!chart) return
  const highlights = getHighlightList()
  // 默认所有省灰色描边
  const data = highlights.map((n) => ({
    name: n,
    itemStyle: { areaColor: "#30DCFF", borderColor: "#FFFFFF", borderWidth: 1.5, shadowColor: "rgba(48,220,255,0.6)", shadowBlur: 10 },
    label: { show: true, color: "#FFFFFF", fontWeight: 700, fontSize: 11 },
    emphasis: { itemStyle: { areaColor: "#5BB6FF" } },
  }))
  chart.setOption({
    backgroundColor: "transparent",
    tooltip: { show: false },
    series: [
      {
        type: "map",
        map: "china",
        roam: false,
        zoom: 1.25,
        aspectScale: 0.85,
        layoutCenter: ["50%", "50%"],
        layoutSize: "100%",
        label: { show: false },
        itemStyle: {
          areaColor: "rgba(48, 220, 255, 0.06)",
          borderColor: "rgba(48, 220, 255, 0.45)",
          borderWidth: 0.6,
        },
        emphasis: {
          label: { show: true, color: "#FFFFFF", fontSize: 11, fontWeight: 600 },
          itemStyle: { areaColor: "rgba(91, 182, 255, 0.4)" },
        },
        select: {
          itemStyle: { areaColor: "#30DCFF" },
        },
        data,
      },
    ],
  })
}

onMounted(async () => {
  try {
    const geoData = await loadGeoJson()
    echarts.registerMap("china", geoData)
    await nextTick()
    if (!canvasRef.value) return
    chart = echarts.init(canvasRef.value, null, { renderer: "canvas" })
    renderChart()

    if (typeof ResizeObserver !== "undefined" && mapRef.value) {
      resizeObserver = new ResizeObserver(() => {
        if (chart) chart.resize()
      })
      resizeObserver.observe(mapRef.value)
    }
  } catch (e) {
    console.warn("[MiniChinaMap] 加载 china.json 失败:", e)
  }
})

onBeforeUnmount(() => {
  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  }
  if (chart) {
    chart.dispose()
    chart = null
  }
})

watch(() => [props.highlightName, props.highlightNames], () => {
  if (chart) renderChart()
}, { deep: true })
</script>

<style lang="scss" scoped>
.mini-china-map {
  position: relative;
  width: 280px;
  height: 200px;
  background: linear-gradient(180deg, rgba(8, 30, 65, 0.85), rgba(2, 12, 30, 0.95));
  border: 1px solid rgba(48, 220, 255, 0.45);
  border-radius: 6px;
  padding: 26px 8px 8px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(48, 220, 255, 0.3);
  backdrop-filter: blur(8px);
  user-select: none;
  pointer-events: auto;

  &::before {
    content: '';
    position: absolute;
    top: 0; left: 0; right: 0;
    height: 1px;
    background: linear-gradient(90deg, transparent, rgba(48,220,255,0.6), transparent);
  }
}

.mini-map-title {
  position: absolute;
  top: 6px;
  left: 12px;
  font-size: 12px;
  color: #c8e6ff;
  letter-spacing: 2px;
  font-weight: 500;
  display: flex;
  align-items: center;
  gap: 6px;
  z-index: 1;
  &::before {
    content: '';
    width: 4px; height: 4px; border-radius: 50%;
    background: #30DCFF; box-shadow: 0 0 4px #30DCFF;
  }
}

.mini-map-canvas {
  width: 100%;
  height: 100%;
}
</style>
