<template>
  <div class="chart-box">
    <m-card title="调控效果" :width="cardWidth" :height="cardHeight" :fill-parent="fillParent">
      <div class="reg-wrap" v-if="current">
        <!-- 左侧:环形进度 + 学校名 -->
        <div class="reg-left">
          <div class="gauge-wrap">
            <svg class="gauge-svg" viewBox="0 0 120 120">
              <defs>
                <linearGradient id="gaugeGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stop-color="rgba(48,220,255,0.4)" />
                  <stop offset="100%" stop-color="rgba(48,220,255,1)" />
                </linearGradient>
              </defs>
              <!-- 外圈背景 -->
              <circle class="gauge-bg" cx="60" cy="60" r="50" />
              <!-- 进度弧 -->
              <circle
                class="gauge-arc"
                cx="60" cy="60" r="50"
                :stroke-dasharray="circumference"
                :stroke-dashoffset="dashOffset"
              />
              <!-- 中心文字 -->
              <text class="gauge-pct" x="60" y="52" text-anchor="middle">{{ regulatedPct }}</text>
              <text class="gauge-unit" x="60" y="68" text-anchor="middle">%</text>
              <text class="gauge-lbl" x="60" y="82" text-anchor="middle">COMPLETED</text>
            </svg>
          </div>
          <div class="reg-school-name">{{ current.name }}</div>
        </div>

        <!-- 中间:三个关键指标 -->
        <div class="reg-mid">
          <div class="mid-stat">
            <div class="mid-icon">👥</div>
            <div class="mid-body">
              <div class="mid-num">{{ current.students }}</div>
              <div class="mid-lbl">学生总数</div>
            </div>
          </div>
          <div class="mid-stat">
            <div class="mid-icon">🎯</div>
            <div class="mid-body">
              <div class="mid-num">{{ current.regulated }}</div>
              <div class="mid-lbl">调控目标</div>
            </div>
          </div>
          <div class="mid-stat highlight">
            <div class="mid-icon">📉</div>
            <div class="mid-body">
              <div class="mid-num down">{{ improvement }}<span class="mid-unit">%</span></div>
              <div class="mid-lbl">近视率下降</div>
            </div>
          </div>
        </div>

        <!-- 右侧:调控前后对比条 -->
        <div class="reg-right">
          <div class="comp-item">
            <div class="comp-label">
              <span class="comp-dot before"></span>
              <span>调控前</span>
              <span class="comp-val">{{ beforeRate }}%</span>
            </div>
            <div class="comp-bar-bg">
              <div class="comp-bar-fill before" :style="{ width: beforeRate + '%' }"></div>
            </div>
          </div>
          <div class="comp-arrow">
            <span>↓</span>
            <span class="comp-diff">降 {{ improvement }}%</span>
          </div>
          <div class="comp-item">
            <div class="comp-label">
              <span class="comp-dot after"></span>
              <span>调控后</span>
              <span class="comp-val">{{ afterRate }}%</span>
            </div>
            <div class="comp-bar-bg">
              <div class="comp-bar-fill after" :style="{ width: afterRate + '%' }"></div>
            </div>
          </div>
        </div>
      </div>
      <div class="reg-empty" v-else>暂无数据</div>
    </m-card>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from "vue"
import mCard from "@/components/mCard/index.vue"

const props = defineProps({
  tab: { type: String, default: "vision" },
  schools: { type: Array, default: () => [] },
  // ✅ zoom 放大时由 DashboardFrame 通过 scoped slot 传 true
  fillParent: { type: Boolean, default: false },
})

// ✅ fillParent=true 时 width/height 用 100% 撑满
const cardWidth = computed(() => props.fillParent ? "100%" : 440)
const cardHeight = computed(() => props.fillParent ? "100%" : 275)

const idx = ref(0)
let timer = null

const current = computed(() => props.schools?.[idx.value] || null)

const regulatedPct = computed(() => {
  const s = current.value
  if (!s || !s.students) return 0
  return Math.round((s.regulated / s.students) * 100)
})

const circumference = 2 * Math.PI * 50 // r=50

const dashOffset = computed(() => {
  const pct = regulatedPct.value / 100
  return circumference * (1 - pct)
})

const beforeRate = computed(() => {
  const s = current.value
  if (!s) return 0
  return s.beforeMyopia ?? s.myopia ?? 0
})

const afterRate = computed(() => {
  const s = current.value
  if (!s) return 0
  return s.afterMyopia ?? Math.round(beforeRate.value * 0.5)
})

const improvement = computed(() => Math.abs(beforeRate.value - afterRate.value))

onMounted(() => {
  if (props.schools.length > 1) {
    timer = setInterval(() => {
      idx.value = (idx.value + 1) % props.schools.length
    }, 4000)
  }
})
onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})
</script>

<style lang="scss" scoped>
.chart-box { width: 100%; height: 100%; }

.reg-wrap {
  display: flex;
  align-items: stretch;
  gap: 10px;
  height: 100%;   /* ✅ m-card-bd-content 已经 top:36px 让出 header */
  padding: 8px 10px;
  box-sizing: border-box;
}

.reg-empty {
  display: flex; align-items: center; justify-content: center;
  height: 100%;   /* ✅ m-card-bd-content 已经 top:36px 让出 header */
  color: rgba(200, 225, 255, 0.4); font-size: 13px;
}

/* ===== 左侧:环形进度 + 学校名 ===== */
.reg-left {
  flex: 0 0 112px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  padding: 4px 0;
}

.gauge-wrap {
  width: 112px;
  height: 112px;
  position: relative;
  flex-shrink: 0;
}

.gauge-svg {
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
}

.gauge-bg {
  fill: none;
  stroke: rgba(48, 220, 255, 0.1);
  stroke-width: 8;
}

.gauge-arc {
  fill: none;
  stroke: url(#gaugeGradient);
  stroke-width: 8;
  stroke-linecap: round;
  transition: stroke-dashoffset 1.2s cubic-bezier(0.4, 0, 0.2, 1);
  filter: drop-shadow(0 0 6px rgba(48, 220, 255, 0.7));
}

.gauge-pct {
  font-size: 32px;            /* 22 → 32,环形进度中心数字放大 */
  font-weight: 700;
  font-family: "DIN Alternate", "Orbitron", sans-serif;
  fill: #fff;
  transform: rotate(90deg);
  transform-origin: 60px 60px;
}
.gauge-unit {
  font-size: 16px;            /* 12 → 16,跟数字协调 */
  fill: rgba(48, 220, 255, 0.9);
  transform: rotate(90deg);
  transform-origin: 60px 60px;
}
.gauge-lbl {
  font-size: 9px;             /* 7 → 9 */
  fill: rgba(48, 220, 255, 0.6);
  letter-spacing: 1.5px;
  transform: rotate(90deg);
  transform-origin: 60px 60px;
}

.reg-school-name {
  font-size: 16px;            /* 12 → 16,学校名加大 */
  font-weight: 600;
  color: #fff;
  text-align: center;
  line-height: 1.4;
  text-shadow: 0 0 8px rgba(48, 220, 255, 0.4);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-all;
  width: 100%;
}

/* ===== 中间:三个关键指标 ===== */
.reg-mid {
  flex: 0 0 130px;
  display: flex;
  flex-direction: column;
  justify-content: space-around;
  gap: 6px;
  background: linear-gradient(135deg, rgba(20, 60, 110, 0.4), rgba(8, 26, 56, 0.6));
  border: 1px solid rgba(48, 220, 255, 0.25);
  border-radius: 6px;
  padding: 8px 10px;
  box-shadow: inset 0 1px 0 rgba(48, 220, 255, 0.15);
}

.mid-stat {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 6px;
  background: rgba(48, 220, 255, 0.04);
  border: 1px solid rgba(48, 220, 255, 0.12);
  border-radius: 4px;

  &.highlight {
    background: rgba(25, 255, 198, 0.06);
    border-color: rgba(25, 255, 198, 0.25);
    box-shadow: 0 0 10px rgba(25, 255, 198, 0.1);
  }
}

.mid-icon { font-size: 16px; flex-shrink: 0; }

.mid-body { display: flex; flex-direction: column; }

.mid-num {
  font-size: 24px;            /* 16 → 24,中间指标数字加大 */
  font-weight: 700;
  font-family: "DIN Alternate", sans-serif;
  color: #fff;
  text-shadow: 0 0 6px rgba(48, 220, 255, 0.5);
  line-height: 1.1;

  &.down {
    color: #19FFC6;
    text-shadow: 0 0 6px rgba(25, 255, 198, 0.5);
    font-size: 42px;          /* 40 → 42 */
  }
  .mid-unit { font-size: 20px; margin-left: 1px; }
}

.mid-lbl {
  font-size: 12px;            /* 9 → 12,标签略放大 */
  color: rgba(200, 225, 255, 0.55);
  letter-spacing: 0.5px;
  margin-top: 1px;
}

/* ===== 右侧:调控前后对比条 ===== */
.reg-right {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  justify-content: space-around;
  gap: 4px;
  padding: 4px 0;
}

.comp-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.comp-label {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;            /* 10 → 12 */
  color: rgba(200, 225, 255, 0.65);
}

.comp-dot {
  width: 8px; height: 8px;    /* 7 → 8 */
  border-radius: 50%;
  flex-shrink: 0;
  &.before { background: #5BB6FF; box-shadow: 0 0 5px #5BB6FF; }
  &.after  { background: #19FFC6; box-shadow: 0 0 5px #19FFC6; }
}

.comp-val {
  margin-left: auto;
  font-size: 24px;            /* 22 → 24 */
  font-weight: 700;
  font-family: "DIN Alternate", sans-serif;
  color: #fff;
}

.comp-bar-bg {
  height: 14px;
  background: rgba(48, 220, 255, 0.06);
  border-radius: 7px;
  overflow: hidden;
}

.comp-bar-fill {
  height: 100%;
  border-radius: 7px;
  transition: width 1.2s cubic-bezier(0.4, 0, 0.2, 1);
  display: flex; align-items: center;

  &.before {
    background: linear-gradient(90deg, rgba(91, 182, 255, 0.5), rgba(91, 182, 255, 0.9));
    box-shadow: 0 0 8px rgba(91, 182, 255, 0.4);
  }
  &.after {
    background: linear-gradient(90deg, rgba(25, 255, 198, 0.5), rgba(25, 255, 198, 0.9));
    box-shadow: 0 0 8px rgba(25, 255, 198, 0.4);
  }
}

.comp-arrow {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 0 2px 12px;
  font-size: 38px;            /* 30 → 38,↓ + "降" 字号再放大 */
  color: rgba(25, 255, 198, 0.8);
}

.comp-diff {
  font-size: 36px;            /* 26 → 36,38% 数字跟箭头协调 */
  font-weight: 700;
  color: #19FFC6;
  text-shadow: 0 0 6px rgba(25, 255, 198, 0.5);
  letter-spacing: 0.5px;
}
</style>
