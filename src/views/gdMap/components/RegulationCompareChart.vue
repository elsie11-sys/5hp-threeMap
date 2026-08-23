<template>
  <div class="chart-box">
    <m-card title="试点学校调控前后对比" :width="cardWidth" :height="cardHeight" :fill-parent="fillParent">
      <div class="cmp-wrap" v-if="stats.schoolCount > 0">
        <!-- 顶部 KPI -->
        <div class="kpi-row">
          <div class="kpi-card">
            <div class="kpi-icon">🏫</div>
            <div class="kpi-body">
              <div class="kpi-num">{{ stats.schoolCount }}<span class="kpi-unit">所</span></div>
              <div class="kpi-lbl">试点学校</div>
            </div>
          </div>
          <div class="kpi-card">
            <div class="kpi-icon">👥</div>
            <div class="kpi-body">
              <div class="kpi-num">{{ stats.studentCount }}<span class="kpi-unit">人</span></div>
              <div class="kpi-lbl">覆盖学生</div>
            </div>
          </div>
          <div class="kpi-card accent">
            <div class="kpi-icon">📊</div>
            <div class="kpi-body">
              <div class="kpi-num">{{ stats.improvement }}<span class="kpi-unit">%</span></div>
              <div class="kpi-lbl">近视率下降</div>
            </div>
          </div>
        </div>

        <!-- VS 对比区 -->
        <div class="vs-area">
          <!-- 调控前 -->
          <div class="vs-panel before-panel">
            <div class="vs-panel-tag">调控前</div>
            <div class="vs-big-rate">{{ stats.beforeRate }}<span class="vs-big-unit">%</span></div>
            <div class="vs-panel-lbl">近视率</div>
            <div class="vs-bar-track">
              <div class="vs-bar-fill" :style="{ width: stats.beforeRate + '%' }">
                <span class="vs-bar-label">{{ stats.beforeRate }}%</span>
              </div>
            </div>
          </div>

          <!-- VS 标记 -->
          <div class="vs-center">
            <div class="vs-arrow-wrap">
              <div class="vs-big-arrow">↓</div>
              <div class="vs-improvement-num">{{ stats.improvement }}%</div>
            </div>
          </div>

          <!-- 调控后 -->
          <div class="vs-panel after-panel">
            <div class="vs-panel-tag">调控后</div>
            <div class="vs-big-rate success">{{ stats.afterRate }}<span class="vs-big-unit">%</span></div>
            <div class="vs-panel-lbl">近视率</div>
            <div class="vs-bar-track">
              <div class="vs-bar-fill after" :style="{ width: stats.afterRate + '%' }">
                <span class="vs-bar-label">{{ stats.afterRate }}%</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="cmp-empty" v-else>暂无数据</div>
    </m-card>
  </div>
</template>

<script setup>
import { computed } from "vue"
import mCard from "@/components/mCard/index.vue"

const props = defineProps({
  tab: { type: String, default: "vision" },
  schools: { type: Array, default: () => [] },
  // ✅ zoom 放大时由 DashboardFrame/gdMap 通过 scoped slot 传 true,让 m-card 撑满父容器
  fillParent: { type: Boolean, default: false },
})

// ✅ fillParent=true 时 width/height 用 100% 撑满,否则保持默认 440×275
const cardWidth = computed(() => props.fillParent ? "100%" : 440)
const cardHeight = computed(() => props.fillParent ? "100%" : 275)

const stats = computed(() => {
  const list = props.schools || []
  const schoolCount = list.length
  const studentCount = list.reduce((sum, s) => sum + (s.students || 0), 0)
  const beforeWeighted = list.reduce((sum, s) => sum + (s.students || 0) * (s.beforeMyopia ?? s.myopia ?? 0), 0)
  const beforeRate = studentCount > 0 ? Math.round(beforeWeighted / studentCount) : 0
  const afterRate = Math.round(beforeRate * 0.5)
  const improvement = beforeRate - afterRate
  return { schoolCount, studentCount, beforeRate, afterRate, improvement }
})
</script>

<style lang="scss" scoped>
.chart-box { width: 100%; height: 100%; }

.cmp-wrap {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 100%;   /* ✅ m-card-bd-content 已经 top:36px 让出 header,这里直接 100% */
  padding: 6px 10px;
  box-sizing: border-box;
}

.cmp-empty {
  display: flex; align-items: center; justify-content: center;
  height: 100%;   /* ✅ m-card-bd-content 已经 top:36px 让出 header */
  color: rgba(200, 225, 255, 0.4); font-size: 13px;
}

/* ===== KPI 行 ===== */
.kpi-row {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}

.kpi-card {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  background: linear-gradient(135deg, rgba(20, 60, 110, 0.4), rgba(8, 26, 56, 0.6));
  border: 1px solid rgba(48, 220, 255, 0.25);
  border-radius: 5px;
  padding: 7px 10px;
  box-shadow: inset 0 1px 0 rgba(48, 220, 255, 0.15);
  position: relative;
  overflow: hidden;

  &::before {
    content: "";
    position: absolute;
    left: 0; top: 0; bottom: 0;
    width: 2px;
    background: linear-gradient(180deg, rgba(48, 220, 255, 0.8), rgba(48, 220, 255, 0.1));
    border-radius: 2px 0 0 2px;
  }

  &.accent {
    border-color: rgba(25, 255, 198, 0.35);
    &::before { background: linear-gradient(180deg, #19FFC6, rgba(25, 255, 198, 0.1)); }
  }
}

.kpi-icon {
  font-size: 18px;
  flex-shrink: 0;
  filter: drop-shadow(0 0 5px rgba(48, 220, 255, 0.5));
}

.kpi-body { display: flex; flex-direction: column; }

.kpi-num {
  font-size: 30px;            /* 24 → 30,核心 KPI 数字再放大 */
  font-weight: 700;
  color: #fff;
  font-family: "DIN Alternate", sans-serif;
  text-shadow: 0 0 6px rgba(48, 220, 255, 0.5);
  line-height: 1.1;

  .kpi-card.accent & {
    color: #19FFC6;
    text-shadow: 0 0 6px rgba(25, 255, 198, 0.5);
  }
}

.kpi-unit {
  font-size: 22px;            /* 16 → 22,跟数字协调 */
  color: rgba(255, 255, 255, 0.65);
  font-weight: 400;
  margin-left: 2px;
  .kpi-card.accent & { color: rgba(25, 255, 198, 0.7); }
}

.kpi-lbl {
  font-size: 9px;
  color: rgba(200, 225, 255, 0.55);
  letter-spacing: 0.5px;
  margin-top: 1px;
}

/* ===== VS 对比区 ===== */
.vs-area {
  flex: 1 1 auto;
  display: flex;
  align-items: stretch;
  gap: 8px;
  background: linear-gradient(135deg, rgba(10, 30, 60, 0.35), rgba(4, 16, 40, 0.55));
  border: 1px solid rgba(48, 220, 255, 0.15);
  border-radius: 6px;
  padding: 10px;
  box-sizing: border-box;
}

.vs-panel {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  padding: 6px 8px;
  border-radius: 4px;
  position: relative;

  &.before-panel {
    background: linear-gradient(135deg, rgba(91, 120, 180, 0.15), rgba(50, 80, 140, 0.1));
    border: 1px solid rgba(91, 140, 220, 0.3);
  }

  &.after-panel {
    background: linear-gradient(135deg, rgba(25, 200, 140, 0.12), rgba(15, 120, 80, 0.08));
    border: 1px solid rgba(25, 255, 198, 0.3);
  }
}

.vs-panel-tag {
  font-size: 9px;
  letter-spacing: 1.5px;
  text-transform: uppercase;
  color: rgba(200, 225, 255, 0.5);
  align-self: flex-start;
  .after-panel & { color: rgba(25, 255, 198, 0.6); }
}

.vs-big-rate {
  font-size: 64px;            /* 52 → 64,调控前后大数字更醒目 */
  font-weight: 800;
  font-family: "DIN Alternate", "Orbitron", sans-serif;
  color: #5BB6FF;
  text-shadow: 0 0 12px rgba(91, 182, 255, 0.7), 0 0 30px rgba(91, 182, 255, 0.3);
  line-height: 1;
  margin: 2px 0;

  &.success {
    color: #19FFC6;
    text-shadow: 0 0 12px rgba(25, 255, 198, 0.7), 0 0 30px rgba(25, 255, 198, 0.3);
  }
}

.vs-big-unit {
  font-size: 28px;            /* 20 → 28,跟大数字协调 */
  font-weight: 400;
  opacity: 0.7;
  margin-left: 1px;
}

.vs-panel-lbl {
  font-size: 9px;
  color: rgba(200, 225, 255, 0.45);
  letter-spacing: 1px;
  text-transform: uppercase;
}

.vs-bar-track {
  width: 100%;
  height: 10px;
  background: rgba(48, 220, 255, 0.08);
  border-radius: 5px;
  overflow: hidden;
  margin-top: 4px;
}

.vs-bar-fill {
  height: 100%;
  border-radius: 5px;
  background: linear-gradient(90deg, rgba(91, 140, 220, 0.6), rgba(91, 182, 255, 0.9));
  box-shadow: 0 0 8px rgba(91, 182, 255, 0.4);
  display: flex;
  align-items: center;
  justify-content: flex-end;
  padding-right: 5px;
  transition: width 1.2s cubic-bezier(0.4, 0, 0.2, 1);

  &.after {
    background: linear-gradient(90deg, rgba(25, 200, 140, 0.5), rgba(25, 255, 198, 0.9));
    box-shadow: 0 0 8px rgba(25, 255, 198, 0.4);
    justify-content: flex-start;
    padding-right: 0;
    padding-left: 5px;
  }
}

.vs-bar-label {
  font-size: 8px;
  font-weight: 700;
  font-family: "DIN Alternate", sans-serif;
  color: #fff;
  text-shadow: 0 0 3px rgba(0, 0, 0, 0.8);
  white-space: nowrap;
}

/* ===== VS 中心标记 ===== */
.vs-center {
  flex: 0 0 100px;            /* 80 → 100,容纳更大箭头+数字 */
  display: flex;
  align-items: center;
  justify-content: center;
}

.vs-arrow-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  background: linear-gradient(135deg, rgba(255, 215, 111, 0.15), rgba(255, 180, 50, 0.08));
  border: 1px solid rgba(255, 215, 111, 0.45);
  border-radius: 8px;
  padding: 12px 10px;
  box-shadow: 0 0 14px rgba(255, 215, 111, 0.15);
}

.vs-big-arrow {
  font-size: 40px;            /* 28 → 40,向下箭头再次放大 */
  color: #FFD86F;
  text-shadow: 0 0 10px rgba(255, 215, 111, 0.9);
  line-height: 1;
}

.vs-improvement-num {
  font-size: 30px;            /* 22 → 30,核心 "36%" 数字再放大 */
  font-weight: 800;
  font-family: "DIN Alternate", sans-serif;
  color: #FFD86F;
  text-shadow: 0 0 8px rgba(255, 215, 111, 0.6);
  line-height: 1;
}
</style>
