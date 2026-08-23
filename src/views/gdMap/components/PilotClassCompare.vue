<template>
  <div class="chart-box">
    <m-card :fill-parent="fillParent" title="试点班级调控前后对比" :width="cardWidth" :height="cardHeight">
      <div class="pcc-wrap">
        <!-- 左侧:3 个 KPI 卡(垂直堆叠,带圆形 icon 块) -->
        <div class="pcc-kpi">
          <div class="kpi-item">
            <i class="kpi-corner tl"></i>
            <i class="kpi-corner tr"></i>
            <i class="kpi-corner bl"></i>
            <i class="kpi-corner br"></i>
            <div class="kpi-circle">
              <!-- ✅ 自定义 icon:顶部一横 + 中间方框 + 底部"小"形(参考图特写) -->
              <svg class="kpi-glyph" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
                <!-- 顶部一横(长) -->
                <rect x="2.5" y="4.5" width="27" height="3" rx="0.6" fill="currentColor"/>
                <!-- 中间"口"字方框(空心) -->
                <rect x="7" y="11" width="18" height="9" rx="1" stroke="currentColor" stroke-width="2.2" fill="none"/>
                <!-- 底部"小"形:中间一竖 + 左右两短撇/捺 -->
                <path d="M16 22 L16 28" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
                <path d="M10.5 22.5 L13 28" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
                <path d="M21.5 22.5 L19 28" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
              </svg>
            </div>
            <div class="kpi-body">
              <div class="kpi-val gold">{{ stats.beforeRate.toFixed(2) }}<span class="kpi-unit">%</span></div>
              <div class="kpi-lbl">调控前</div>
            </div>
          </div>
          <div class="kpi-item">
            <i class="kpi-corner tl"></i>
            <i class="kpi-corner tr"></i>
            <i class="kpi-corner bl"></i>
            <i class="kpi-corner br"></i>
            <div class="kpi-circle cyan">
              <svg class="kpi-glyph" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="2.5" y="4.5" width="27" height="3" rx="0.6" fill="currentColor"/>
                <rect x="7" y="11" width="18" height="9" rx="1" stroke="currentColor" stroke-width="2.2" fill="none"/>
                <path d="M16 22 L16 28" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
                <path d="M10.5 22.5 L13 28" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
                <path d="M21.5 22.5 L19 28" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
              </svg>
            </div>
            <div class="kpi-body">
              <div class="kpi-val blue">{{ stats.afterRate.toFixed(2) }}<span class="kpi-unit">%</span></div>
              <div class="kpi-lbl">调控后</div>
            </div>
          </div>
          <div class="kpi-item">
            <i class="kpi-corner tl"></i>
            <i class="kpi-corner tr"></i>
            <i class="kpi-corner bl"></i>
            <i class="kpi-corner br"></i>
            <div class="kpi-circle yellow">
              <!-- bar chart(图内只有柱子,▼ 在数字前) -->
              <svg class="kpi-icon" width="20" height="20" viewBox="0 0 24 24" fill="none">
                <rect x="3"  y="13" width="3.6" height="7"  rx="0.5" fill="currentColor"/>
                <rect x="10" y="8"  width="3.6" height="12" rx="0.5" fill="currentColor"/>
                <rect x="17" y="3"  width="3.6" height="17" rx="0.5" fill="currentColor"/>
              </svg>
            </div>
            <div class="kpi-body">
              <div class="kpi-val gold">
                <span class="arrow">▼</span>
                {{ stats.improvement.toFixed(2) }}<span class="kpi-unit">%</span>
              </div>
              <div class="kpi-lbl">上升/下降</div>
            </div>
          </div>
        </div>

        <!-- 右侧:三角图(占满剩余空间) -->
        <div class="pcc-tri">
          <!-- 头部:标题 + 单位 + 图例 -->
          <div class="tri-header">
            <div class="tri-title">
              <span class="tri-circle-dot"></span>{{ triTitle }}
            </div>
            <span class="tri-unit">单位/%</span>
            <div class="tri-legend">
              <span class="lg-item"><i class="lg-bar bar-male"></i>男生</span>
              <span class="lg-item"><i class="lg-bar bar-female"></i>女生</span>
            </div>
          </div>

          <!-- 三角图主体 -->
          <div class="tri-chart">
            <!-- Y 轴刻度 -->
            <div class="tri-y">
              <span v-for="t in yTicks" :key="t" class="tri-tick" :style="{ bottom: ((t / 100) * 100) + '%' }">{{ t }}</span>
            </div>
            <!-- 4 三角:调控前(男+女)/调控后(男+女) -->
            <div class="tri-area">
              <div class="tri-pair">
                <div class="tri-pair-bars">
                  <div class="tri-bar male"   :style="{ height: stats.maleBefore   + '%' }"></div>
                  <div class="tri-bar female" :style="{ height: stats.femaleBefore + '%' }"></div>
                </div>
                <div class="tri-plabel">调控前</div>
              </div>
              <div class="tri-pair">
                <div class="tri-pair-bars">
                  <div class="tri-bar male"   :style="{ height: stats.maleAfter   + '%' }"></div>
                  <div class="tri-bar female" :style="{ height: stats.femaleAfter + '%' }"></div>
                </div>
                <div class="tri-plabel">调控后</div>
              </div>
            </div>
          </div>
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
  fillParent: { type: Boolean, default: false },
})

const cardWidth = computed(() => props.fillParent ? "100%" : 420)
const cardHeight = computed(() => props.fillParent ? "100%" : 275)

// ✅ 各 tab 的三角图标题(随 tab 切换,避免"近视比例"长期占位)
const TAB_TRI_TITLE = {
  vision: "男女近视比例",
  oral:   "男女龋齿比例",
  mental: "男女心理异常比例",
  weight: "男女超重肥胖比例",
  spine:  "男女脊柱异常比例",
}
const triTitle = computed(() => TAB_TRI_TITLE[props.tab] || TAB_TRI_TITLE.vision)

// ✅ 派生稳定数据
const stats = computed(() => {
  const seed = (props.school?.id || "school") + props.tab
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 100000
  const r = () => { h = (h * 9301 + 49297) % 233280; return h / 233280 }
  const range = {
    vision: [60, 95], oral: [8, 30], mental: [10, 30], weight: [15, 40], spine: [3, 18],
  }[props.tab] || [60, 95]
  const beforeRate = +(range[0] + r() * (range[1] - range[0])).toFixed(2)
  const afterRate  = +Math.max(2, beforeRate * (0.4 + r() * 0.3)).toFixed(2)
  const improvement = +(beforeRate - afterRate).toFixed(2)
  const maleBefore   = Math.round(50 + r() * 45)
  const femaleBefore = Math.round(50 + r() * 45)
  const maleAfter    = Math.round(20 + r() * 30)
  const femaleAfter  = Math.round(20 + r() * 30)
  return { beforeRate, afterRate, improvement, maleBefore, maleAfter, femaleBefore, femaleAfter }
})

const yTicks = [0, 20, 40, 60, 80, 100]
</script>

<style lang="scss" scoped>
.chart-box {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.pcc-wrap {
  display: flex;
  gap: 14px;
  height: 100%;
  padding: 10px 12px;
  box-sizing: border-box;
  min-width: 0;
}

/* ===== 左侧:KPI 3 个 ===== */
.pcc-kpi {
  flex: 0 0 140px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  justify-content: center;
}
.kpi-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 4px;
  background: linear-gradient(135deg, rgba(20, 60, 110, 0.45), rgba(8, 26, 56, 0.65));
  /* ✅ 参考图特写:实线边框 + 实线 4 角尖角 */
  border: 1px solid rgba(91, 182, 255, 0.5);
  position: relative;
  overflow: visible;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
}

/* ✅ 4 个角的尖角装饰(L 形,实线,亮色) */
.kpi-corner {
  position: absolute;
  width: 8px;
  height: 8px;
  pointer-events: none;
  &.tl { top: -2px;    left: -2px;    border-top: 1.5px solid #5BB6FF;    border-left: 1.5px solid #5BB6FF;    }
  &.tr { top: -2px;    right: -2px;   border-top: 1.5px solid #5BB6FF;    border-right: 1.5px solid #5BB6FF;   }
  &.bl { bottom: -2px; left: -2px;    border-bottom: 1.5px solid #5BB6FF; border-left: 1.5px solid #5BB6FF;    }
  &.br { bottom: -2px; right: -2px;   border-bottom: 1.5px solid #5BB6FF; border-right: 1.5px solid #5BB6FF;   }
}
.kpi-item:nth-child(2) .kpi-corner { border-color: #19FFC6; }
.kpi-item:nth-child(3) .kpi-corner { border-color: #FFD86F; }

.kpi-circle {
  flex-shrink: 0;
  width: 34px; height: 34px;
  border-radius: 50%;
  background:
    radial-gradient(circle at 50% 30%, #2a5a8a 0%, #103251 55%, #061a30 100%);
  border: 1.5px solid rgba(120, 200, 255, 0.85);
  display: flex; align-items: center; justify-content: center;
  position: relative;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.18),
    0 0 10px rgba(91, 182, 255, 0.4),
    0 0 20px rgba(91, 182, 255, 0.12);

  // 顶部弧形高光(参考图圆环顶部的浅色弧线)
  &::before {
    content: "";
    position: absolute;
    top: 2px; left: 50%;
    transform: translateX(-50%);
    width: 65%; height: 38%;
    border-radius: 50% 50% 50% 50% / 100% 100% 0 0;
    background: linear-gradient(180deg, rgba(150, 210, 255, 0.5) 0%, transparent 100%);
    pointer-events: none;
  }

  .kpi-glyph {
    width: 22px;
    height: 22px;
    color: #fff;  /* ✅ 白色 + 继承 currentColor 给 SVG path 用 */
    filter: drop-shadow(0 0 5px rgba(91, 182, 255, 0.55));
    z-index: 1;
    display: block;
  }
  .kpi-icon {
    color: #FFD86F;
    filter: drop-shadow(0 0 4px rgba(255, 216, 111, 0.55));
    z-index: 1;
  }
}

/* 调控后:青色描边 + 青色高光 */
.kpi-circle.cyan {
  border-color: rgba(110, 240, 200, 0.85);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.2),
    0 0 10px rgba(25, 255, 198, 0.42),
    0 0 20px rgba(25, 255, 198, 0.14);
  &::before {
    background: linear-gradient(180deg, rgba(140, 240, 215, 0.5) 0%, transparent 100%);
  }
}

/* 上升/下降:黄色描边 + 黄色高光 */
.kpi-circle.yellow {
  border-color: rgba(255, 220, 130, 0.85);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.2),
    0 0 10px rgba(255, 216, 111, 0.42),
    0 0 20px rgba(255, 216, 111, 0.14);
  &::before {
    background: linear-gradient(180deg, rgba(255, 230, 150, 0.5) 0%, transparent 100%);
  }
}

.kpi-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  line-height: 1.05;
  min-width: 0;
}
.kpi-val {
  /* ✅ L3 - 关键数字(5 层级:22px,22-26 范围下界) */
  font-size: 22px;
  font-weight: 800;
  font-family: "DIN Alternate", "D-DIN", sans-serif;
  white-space: nowrap;
  display: inline-flex; align-items: baseline; gap: 1px;
  /* ✅ 三个 KPI 数字颜色:金黄 / 亮蓝 / 金黄 */
  &.gold  { color: #FFD86F; text-shadow: 0 0 6px rgba(255, 216, 111, 0.55); }
  &.blue  { color: #5BB6FF; text-shadow: 0 0 6px rgba(91, 182, 255, 0.55); }
  .arrow { font-size: 16px; margin-right: 1px; }
}
.kpi-unit {
  /* ✅ L5 - 单位(5 层级:12px) */
  font-size: 12px;
  font-weight: 400;
  opacity: 0.85;
  margin-left: 1px;
}
.kpi-lbl {
  /* ✅ L4 - 标签(5 层级:14px) */
  font-size: 14px;
  color: rgba(200, 230, 255, 0.7);
  letter-spacing: 0.5px;
  margin-top: 2px;
}

/* ===== 右侧:三角图 ===== */
.pcc-tri {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

/* 头部:标题 + 单位 + 图例 */
.tri-header {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-shrink: 0;
  padding: 0 4px 4px;
}
.tri-title {
  display: flex; align-items: center; gap: 6px;
  /* ✅ L4 - 三角图小标题(5 层级:14px) */
  font-size: 14px;
  color: rgba(220, 230, 255, 0.85);
  letter-spacing: 0.5px;
  font-weight: 500;
}
.tri-circle-dot {
  display: inline-block;
  width: 12px; height: 12px;
  border-radius: 50%;
  background: radial-gradient(circle at 30% 30%, rgba(91, 182, 255, 0.5), rgba(20, 60, 110, 0.7));
  border: 1px solid rgba(91, 182, 255, 0.7);
  box-shadow: 0 0 6px rgba(91, 182, 255, 0.5);
}
.tri-unit {
  /* ✅ L5 - 单位(5 层级:12px) */
  font-size: 12px;
  color: rgba(200, 230, 255, 0.5);
  letter-spacing: 0.5px;
}
.tri-legend {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 14px;
  /* ✅ L4 - 图例(5 层级:14px) */
  font-size: 14px;
  color: rgba(200, 230, 255, 0.75);

  .lg-item { display: inline-flex; align-items: center; gap: 5px; }
  .lg-bar {
    display: inline-block;
    width: 18px; height: 8px;
    border-radius: 2px;
  }
  .bar-male   { background: linear-gradient(90deg, rgba(40, 90, 200, 0.6), rgba(70, 130, 230, 1)); box-shadow: 0 0 4px rgba(70, 130, 230, 0.5); }
  .bar-female { background: linear-gradient(90deg, rgba(25, 180, 130, 0.55), rgba(80, 230, 200, 1)); box-shadow: 0 0 4px rgba(80, 230, 200, 0.5); }
}

/* 三角图区 */
.tri-chart {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 24px 1fr;
  grid-template-rows: 1fr auto;
  gap: 0 2px;
}

/* Y 轴 */
.tri-y {
  position: relative;
  grid-row: 1;
  grid-column: 1;
  /* ✅ L5 - Y轴刻度(B 方案:12px) */
  font-size: 12px;
  color: rgba(200, 230, 255, 0.5);
  font-family: "DIN Alternate", "D-DIN", sans-serif;
  border-right: 1px solid rgba(120, 180, 235, 0.25);

  .tri-tick {
    position: absolute;
    right: 4px;
    transform: translateY(50%);
    line-height: 1;
  }
}

/* 三角图主体 */
.tri-area {
  position: relative;
  grid-row: 1;
  grid-column: 2;
  display: flex;
  align-items: flex-end;
  justify-content: space-around;
  gap: 20px;
  padding: 0 12px 6px;

  &::before {
    content: "";
    position: absolute;
    left: 0; right: 0; top: 0; bottom: 0;
    background-image: linear-gradient(rgba(120, 180, 235, 0.08) 1px, transparent 1px);
    background-size: 100% 20%;
    pointer-events: none;
  }
}
.tri-pair {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 0;
  position: relative;
  z-index: 1;
  height: 100%;
}
.tri-pair-bars {
  flex: 1;
  width: 100%;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 8px;
  padding-bottom: 4px;
}
.tri-bar {
  width: 28px;
  min-height: 2px;
  border-radius: 0;
  transition: height 1.1s cubic-bezier(0.4, 0, 0.2, 1);
  position: relative;

  /* 真正的等腰三角形:从中间三角点开始向两侧到底部 */
  clip-path: polygon(50% 0, 100% 100%, 0 100%);
  filter: drop-shadow(0 0 6px currentColor);
}
.tri-bar.male {
  background: linear-gradient(180deg, rgba(40, 90, 200, 0.25), rgba(70, 130, 230, 1));
  color: rgba(70, 130, 230, 0.6);
}
.tri-bar.female {
  background: linear-gradient(180deg, rgba(25, 180, 130, 0.25), rgba(80, 230, 200, 1));
  color: rgba(80, 230, 200, 0.6);
}

/* X 轴底部组标签 */
.tri-plabel {
  flex-shrink: 0;
  margin-top: 6px;
  /* ✅ L4 - X轴组标签(5 层级:14px) */
  font-size: 14px;
  color: rgba(220, 230, 255, 0.85);
  letter-spacing: 0.5px;
  text-align: center;
  width: 100%;
}
</style>
