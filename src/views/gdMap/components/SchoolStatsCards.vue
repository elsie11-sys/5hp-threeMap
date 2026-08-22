<template>
  <div class="chart-box">
    <m-card :title="cardTitle" :width="cardWidth" :height="cardHeight" :fill-parent="fillParent">
      <div class="ssc-body">
        <!-- ✅ 左卡:率值 → 环形仪表 + 同比 -->
        <div class="ssc-card">
          <div class="ssc-card-head">
            <span class="ssc-label">{{ meta.metrics[0].label }}</span>
            <span class="ssc-delta" :class="stats.m1DeltaCls">
              <i class="arrow">{{ stats.m1DeltaCls === "up" ? "▲" : "▼" }}</i>
              {{ Math.abs(parseFloat(stats.m1Delta)).toFixed(1) }}{{ meta.metrics[0].unit }}
              <em>同比{{ stats.m1DeltaCls === "up" ? "上升" : "下降" }}</em>
            </span>
          </div>

          <div class="gauge-wrap">
            <svg class="gauge" viewBox="0 0 120 120">
              <circle class="gauge-bg" cx="60" cy="60" r="50" />
              <circle class="gauge-tick" cx="60" cy="60" r="41" />
              <circle
                class="gauge-fg"
                cx="60" cy="60" r="50"
                :style="{ strokeDasharray: `${(gaugePct * 314) / 100} 314`, stroke: meta.color }"
              />
            </svg>
            <div class="gauge-center">
              <div class="gauge-value">
                <span class="num">{{ displayM1 }}</span>
                <span class="unit">{{ meta.metrics[0].unit }}</span>
              </div>
              <div class="gauge-sub">全校占比</div>
            </div>
          </div>
        </div>

        <!-- ✅ 右卡:新增 → 大数字滚动 + sparkline + 环比 -->
        <div class="ssc-card">
          <div class="ssc-card-head">
            <span class="ssc-label">{{ meta.metrics[1].label }}</span>
            <span class="ssc-delta" :class="stats.m2DeltaCls">
              <i class="arrow">{{ stats.m2DeltaCls === "up" ? "▲" : "▼" }}</i>
              {{ Math.abs(parseInt(stats.m2Delta, 10)) }}{{ meta.metrics[1].unit }}
              <em>环比{{ stats.m2DeltaCls === "up" ? "上升" : "下降" }}</em>
            </span>
          </div>

          <div class="add-wrap">
            <div class="add-value">
              <span class="num">{{ displayM2 }}</span>
              <span class="unit">{{ meta.metrics[1].unit }}</span>
            </div>
            <svg class="spark" viewBox="0 0 120 40" preserveAspectRatio="none">
              <polygon class="spark-area" :points="sparkArea" />
              <polyline class="spark-line" :points="sparkLine" :style="{ stroke: meta.color }" />
              <circle class="spark-dot" :cx="sparkLast.x" :cy="sparkLast.y" r="2.5" :style="{ fill: meta.color }" />
            </svg>
          </div>
        </div>

        <!-- ✅ 底部:近 30 天新增分布条形图 -->
        <div class="ssc-bars">
          <div class="bars-head">
            <span>近30天新增分布</span>
            <span class="bars-max">峰值 {{ maxBar }} {{ meta.metrics[1].unit }}/天</span>
          </div>
          <div class="bars">
            <div
              v-for="(b, i) in stats.days"
              :key="i"
              class="bar"
              :style="{ height: `${Math.max(6, (b / maxBar) * 100)}%`, background: barColor(b) }"
              :title="`${i + 1}日:${b} ${meta.metrics[1].unit}`"
            ></div>
          </div>
        </div>
      </div>
    </m-card>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from "vue"
import mCard from "@/components/mCard/index.vue"

const props = defineProps({
  tab: { type: String, default: "vision" },
  school: { type: Object, default: () => ({}) },
  // ✅ zoom 放大时由 DashboardFrame 通过 scoped slot 传 true
  fillParent: { type: Boolean, default: false },
})

// ✅ fillParent=true 时 width/height 用 100% 撑满
const cardWidth = computed(() => props.fillParent ? "100%" : 420)
const cardHeight = computed(() => props.fillParent ? "100%" : 310)

// ✅ 5 个 tab 的元数据(保留原配置,新增主题色)
const TAB_META = {
  vision: {
    title: "实验中学数据统计", color: "#30DCFF",
    metrics: [
      { label: "全校近视率", unit: "%" },
      { label: "本月新增近视", unit: "例" },
    ],
  },
  oral: {
    title: "实验中学口腔数据统计", color: "#5FE0A0",
    metrics: [
      { label: "全校龋齿率", unit: "%" },
      { label: "本月新增患龋", unit: "例" },
    ],
  },
  mental: {
    title: "实验中学心理健康数据", color: "#B370FF",
    metrics: [
      { label: "心理问题检出率", unit: "%" },
      { label: "本月新增异常", unit: "人" },
    ],
  },
  weight: {
    title: "实验中学体重健康数据", color: "#FFD86F",
    metrics: [
      { label: "超重肥胖率", unit: "%" },
      { label: "本月新增异常", unit: "人" },
    ],
  },
  spine: {
    title: "实验中学脊柱健康数据", color: "#FF8A65",
    metrics: [
      { label: "脊柱弯曲异常率", unit: "%" },
      { label: "本月新增异常", unit: "人" },
    ],
  },
}
const meta = computed(() => TAB_META[props.tab] || TAB_META.vision)

// ✅ 标题:用当前学校名替换写死的"实验中学" — 切学校时标题实时更新
const cardTitle = computed(() => {
  const name = props.school?.name || "本校"
  // 去掉后缀让标题更顺口(例:"寒亭区实验小学(主校区)" → "寒亭区实验小学")
  const short = name.replace(/（[^）]*）|\([^)]*\)/g, "").trim() || name
  // TAB_META.title 形如 "实验中学数据统计" / "实验中学心理健康数据"
  //    把"实验中学"替换为当前学校短名
  return meta.value.title.replace(/实验中学/g, short)
})

// ✅ 基于 school id + tab 派生稳定数据(保留原逻辑,追加 30 天序列)
const stats = computed(() => {
  const key = (props.school?.id || "school") + (props.school?.name || "") + props.tab
  let h = 0
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 100000
  const r = () => { h = (h * 9301 + 49297) % 233280; return h / 233280 }

  const rangeMap = {
    vision: { m1: [55, 75], m1d: [1, 3],   m2: [30, 80], m2d: [-10, 30] },
    oral:   { m1: [12, 28], m1d: [0.5, 2], m2: [10, 50], m2d: [-5, 15] },
    mental: { m1: [8, 22],  m1d: [0.5, 2], m2: [5, 30],  m2d: [-5, 12] },
    weight: { m1: [10, 25], m1d: [0.3, 1.5], m2: [8, 40], m2d: [-5, 15] },
    spine:  { m1: [3, 12],  m1d: [0.2, 1],   m2: [3, 20],  m2d: [-3, 8] },
  }
  const cfg = rangeMap[props.tab] || rangeMap.vision
  const m1 = +(cfg.m1[0] + r() * (cfg.m1[1] - cfg.m1[0])).toFixed(1)
  const m1Delta = +(cfg.m1d[0] + r() * (cfg.m1d[1] - cfg.m1d[0])).toFixed(1)
  const m2 = Math.floor(cfg.m2[0] + r() * (cfg.m2[1] - cfg.m2[0]))
  const m2Delta = Math.floor(cfg.m2d[0] + r() * (cfg.m2d[1] - cfg.m2d[0]))

  // 近 30 天新增分布(围绕 m2/30 波动,总量近似 m2)
  const avg = Math.max(1, m2 / 30)
  const days = Array.from({ length: 30 }, () => Math.max(0, Math.round(avg * (0.3 + r() * 1.7))))

  return {
    m1,
    m1Delta: m1Delta.toFixed(1),
    m1DeltaCls: m1Delta >= 0 ? "up" : "down",
    m2,
    m2Delta: m2Delta > 0 ? `+${m2Delta}` : `${m2Delta}`,
    m2DeltaCls: m2Delta >= 0 ? "up" : "down",
    days,
  }
})

// ✅ 仪表百分比:按各 tab 率值量程归一化到 0~100
const RATE_MAX = { vision: 100, oral: 40, mental: 30, weight: 35, spine: 20 }
const gaugePct = computed(() => {
  const max = RATE_MAX[props.tab] || 100
  return Math.min(100, (stats.value.m1 / max) * 100)
})

// ✅ sparkline 坐标
const maxBar = computed(() => Math.max(...stats.value.days, 1))
const spark = computed(() => {
  const arr = stats.value.days
  const max = maxBar.value
  if (!arr || arr.length === 0) return [{ x: 0, y: 38 }]
  return arr.map((v, i) => ({
    x: +((i / (arr.length - 1)) * 120).toFixed(2),
    y: +(38 - (v / max) * 34).toFixed(2),
  }))
})
const sparkLine = computed(() => spark.value.map(p => `${p.x},${p.y}`).join(" "))
const sparkArea = computed(() => `0,40 ${sparkLine.value} 120,40`)
const sparkLast = computed(() => spark.value[spark.value.length - 1] || { x: 120, y: 38 })

function barColor(v) {
  const t = v / maxBar.value
  return t > 0.75
    ? "linear-gradient(180deg, #FF4D6D, rgba(255,77,109,0.25))"
    : t > 0.45
      ? "linear-gradient(180deg, #FFD86F, rgba(255,216,111,0.25))"
      : "linear-gradient(180deg, #30DCFF, rgba(48,220,255,0.25))"
}

// ✅ 数字滚动动画
const displayM1 = ref("0.0")
const displayM2 = ref("0")
let raf1 = null
let raf2 = null

function animateNum(target, setter, decimals, duration = 900) {
  const start = performance.now()
  const loop = (now) => {
    const p = Math.min(1, (now - start) / duration)
    const eased = 1 - Math.pow(1 - p, 3)
    setter((target * eased).toFixed(decimals))
    if (p < 1) raf1 = requestAnimationFrame(loop)
  }
  raf1 = requestAnimationFrame(loop)
}

function runAnimations() {
  if (raf1) cancelAnimationFrame(raf1)
  if (raf2) cancelAnimationFrame(raf2)
  animateNum(stats.value.m1, v => (displayM1.value = v), 1)
  animateNum(stats.value.m2, v => (displayM2.value = v), 0)
}

watch(() => [props.tab, props.school?.id], runAnimations)
onMounted(runAnimations)
onBeforeUnmount(() => {
  if (raf1) cancelAnimationFrame(raf1)
  if (raf2) cancelAnimationFrame(raf2)
})
</script>

<style lang="scss" scoped>
.chart-box {
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  display: flex;        /* ✅ 让 chart-box 填满 m-card 绝对高度,内容自适应 */
  flex-direction: column;
}

/* ✅ 主体:上排两卡 + 底部条形图 */
.ssc-body {
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr auto;
  gap: 10px;
  padding: 8px 10px 10px;   /* 适度增加 padding,视觉更舒展 */
  height: 100%;             /* ✅ m-card-bd-content 已经 top:36px 让出 header,撑满内容区 */
  min-height: 0;
  box-sizing: border-box;
}

.ssc-card {
  position: relative;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: linear-gradient(135deg, rgba(20, 60, 110, 0.5) 0%, rgba(8, 26, 56, 0.7) 100%);
  border: 1px solid rgba(48, 220, 255, 0.32);
  border-radius: 4px;
  padding: 10px 12px 8px;
  display: flex;
  flex-direction: column;
  box-shadow: inset 0 1px 0 rgba(48, 220, 255, 0.18), 0 0 14px rgba(48, 220, 255, 0.05);

  &::before {
    content: "";
    position: absolute;
    top: 0; left: 0;
    width: 3px; height: 100%;
    background: linear-gradient(180deg, #30DCFF 0%, rgba(48, 220, 255, 0.2) 100%);
    border-radius: 2px 0 0 2px;
  }
}

.ssc-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 6px;
  flex: 0 0 auto;
  min-width: 0;
}
.ssc-label {
  font-size: 12px;
  color: rgba(200, 225, 255, 0.78);
  letter-spacing: 1px;
  white-space: nowrap;
}

/* 涨跌标签 */
.ssc-delta {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 6px;
  border-radius: 2px;
  font-size: 10px;
  white-space: nowrap;
  flex-shrink: 0;

  &.up {
    color: #ff8a8a;
    background: rgba(255, 100, 100, 0.12);
    border: 1px solid rgba(255, 100, 100, 0.35);
  }
  &.down {
    color: #8affc6;
    background: rgba(100, 255, 180, 0.12);
    border: 1px solid rgba(100, 255, 180, 0.35);
  }
  .arrow { font-style: normal; font-size: 9px; line-height: 1; }
  em { font-style: normal; opacity: 0.85; margin-left: 2px; }
}

/* ✅ 环形仪表 */
.gauge-wrap {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px 0;
}
.gauge {
  width: auto;
  height: 100%;
  max-height: 130px;   /* 适度放大,仪表更有存在感 */
  min-height: 70px;
  transform: rotate(-90deg);

  .gauge-bg {
    fill: none;
    stroke: rgba(48, 220, 255, 0.12);
    stroke-width: 9;
  }
  .gauge-tick {
    fill: none;
    stroke: rgba(48, 220, 255, 0.25);
    stroke-width: 1;
    stroke-dasharray: 2 4;
  }
  .gauge-fg {
    fill: none;
    stroke-width: 9;
    stroke-linecap: round;
    transition: stroke-dasharray 0.6s ease, stroke 0.3s ease;
  }
}
.gauge-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}
.gauge-value {
  display: flex;
  align-items: baseline;
  gap: 2px;
  font-family: D-DIN, "DIN Alternate", sans-serif;
  color: #fff;
  text-shadow: 0 0 8px rgba(48, 220, 255, 0.5);
  .num { font-size: clamp(20px, 3.5vw, 28px); font-weight: 700; letter-spacing: 1px; }  /* 略大一号更清晰 */
  .unit { font-size: 11px; opacity: 0.85; margin-left: 1px; }
}
.gauge-sub {
  margin-top: 3px;
  font-size: 10px;
  color: rgba(200, 225, 255, 0.55);
  letter-spacing: 1px;
}

/* ✅ 右卡:大数字 + sparkline */
.add-wrap {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 4px 0 2px;
}
.add-value {
  display: flex;
  align-items: baseline;
  gap: 3px;
  font-family: D-DIN, "DIN Alternate", sans-serif;
  color: #fff;
  text-shadow: 0 0 8px rgba(48, 220, 255, 0.5);
  .num { font-size: clamp(20px, 3.5vw, 30px); font-weight: 700; letter-spacing: 1px; }
  .unit { font-size: 12px; opacity: 0.85; }
}
.spark {
  width: 100%;
  height: 48px;       /* 从 36px 增加到 48px,折线图更舒展 */
  display: block;
  .spark-area {
    fill: rgba(48, 220, 255, 0.12);
    stroke: none;
  }
  .spark-line {
    fill: none;
    stroke-width: 1.5;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .spark-dot { stroke: rgba(8, 30, 60, 0.8); stroke-width: 1; }
}

/* ✅ 底部条形图(近 30 天) */
.ssc-bars {
  grid-column: 1 / span 2;
  background: linear-gradient(180deg, rgba(10, 30, 60, 0.4), rgba(4, 16, 40, 0.6));
  border: 1px solid rgba(48, 220, 255, 0.18);
  border-radius: 4px;
  padding: 6px 10px 5px;
  min-height: 55px;   /* 降低下限,保证条形图有足够高度 */
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.bars-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 10px;
  color: rgba(200, 225, 255, 0.6);
  margin-bottom: 4px;
  letter-spacing: 0.5px;
  .bars-max { font-family: D-DIN, sans-serif; color: rgba(48, 220, 255, 0.75); }
}
.bars {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  align-items: flex-end;
  gap: 2px;
  overflow: hidden;
  .bar {
    flex: 1 1 0;
    min-width: 2px;
    border-radius: 1px 1px 0 0;
    transition: height 0.4s ease, background 0.3s;
  }
}
</style>
