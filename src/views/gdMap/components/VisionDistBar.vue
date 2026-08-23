<template>
  <div class="chart-box">
    <m-card :fill-parent="fillParent" :title="cardTitle" :width="cardWidth" :height="cardHeight">
      <div class="vdb-wrap">
        <!-- 顶部:单位 + 图例 -->
        <div class="vdb-top">
          <span class="vdb-unit">单位/人</span>
          <div class="vdb-legend">
            <span class="lg-item">
              <i class="lg-bar bar-before"></i>调控前
            </span>
            <span class="lg-item">
              <i class="lg-bar bar-after"></i>调控后
            </span>
          </div>
        </div>

        <!-- 柱状图区 -->
        <div class="vdb-chart">
          <!-- Y 轴刻度(0/5/10/15/20/25) -->
          <div class="vdb-yaxis">
            <span v-for="(t, i) in yTicks" :key="i" class="vdb-tick" :style="{ bottom: ((t / yMax) * 100) + '%' }">{{ t }}</span>
            <div class="vdb-yline"></div>
          </div>

          <!-- 柱子 -->
          <div class="vdb-bars">
            <div v-for="(g, gi) in groups" :key="g.name" class="vdb-col">
              <div class="vdb-col-bars">
                <div class="vdb-bar bar-before" :style="{ height: ((g.before / yMax) * 100) + '%' }"></div>
                <div class="vdb-bar bar-after"  :style="{ height: ((g.after  / yMax) * 100) + '%' }"></div>
              </div>
              <div class="vdb-col-label">{{ g.name }}</div>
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

// ✅ 各 tab 标题(随 tab 切换,数据 labels 已按 tab 切,只补标题)
const TAB_TITLE = {
  vision: "视力人群分档",
  oral:   "口腔问题分档",
  mental: "心理问题分档",
  weight: "体重分档",
  spine:  "脊柱问题分档",
}
const cardTitle = computed(() => TAB_TITLE[props.tab] || TAB_TITLE.vision)

// ✅ 各档调控前后人数(基于 school + tab 派生稳定数据)
const groups = computed(() => {
  const seed = (props.school?.id || "school") + props.tab
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 100000
  const r = () => { h = (h * 9301 + 49297) % 233280; return h / 233280 }
  // 各 tab 的"4 档"语义(视力/口腔/心理/体重/脊柱 各对应 4 个分级)
  const cfg = {
    vision: { labels: ["正常视力", "低度近视", "中度近视", "高度近视"], before: [4, 21, 18, 2], after: [11, 16, 6, 1] },
    oral:   { labels: ["正常", "轻度", "中度", "重度"],              before: [22, 12, 7, 3], after: [28, 9, 5, 1] },
    mental: { labels: ["正常", "边缘", "轻度", "中度"],              before: [5, 15, 18, 8], after: [12, 14, 10, 4] },
    weight: { labels: ["正常", "超重", "肥胖", "重度肥胖"],          before: [18, 14, 9, 3], after: [24, 12, 6, 2] },
    spine:  { labels: ["正常", "轻度", "中度", "重度"],              before: [25, 8, 4, 1],  after: [32, 5, 2, 0] },
  }[props.tab] || { labels: ["正常视力", "低度近视", "中度近视", "高度近视"], before: [4, 21, 18, 2], after: [11, 16, 6, 1] }

  return cfg.labels.map((name, i) => {
    // 在基线上小幅随机,但保证整体形态与图例一致
    const jitter = (k) => Math.max(0, Math.round(cfg.before[i] * (0.8 + r() * 0.4) + (i === 0 ? 0 : 0)))
    const jitterAfter = (k) => Math.max(0, Math.round(cfg.after[i] * (0.8 + r() * 0.4)))
    return { name, before: jitter(), after: jitterAfter() }
  })
})

// Y 轴:0~25,刻度 5
const yMax = 25
const yTicks = [0, 5, 10, 15, 20, 25]
</script>

<style lang="scss" scoped>
.chart-box {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.vdb-wrap {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 6px 12px 8px;
  box-sizing: border-box;
}

/* ===== 顶部:单位 + 图例 ===== */
.vdb-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
  margin-bottom: 4px;
}
.vdb-unit {
  font-size: 10px;
  color: rgba(200, 230, 255, 0.5);
  letter-spacing: 0.5px;
}
.vdb-legend {
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: 10px;
  color: rgba(200, 230, 255, 0.7);

  .lg-item { display: inline-flex; align-items: center; gap: 5px; }
  .lg-bar {
    display: inline-block;
    width: 18px; height: 8px;
    border-radius: 2px;
  }
  .bar-before {
    background: linear-gradient(180deg, rgba(91, 182, 255, 0.6), rgba(91, 182, 255, 1));
    box-shadow: 0 0 5px rgba(91, 182, 255, 0.45);
  }
  .bar-after {
    background: linear-gradient(180deg, rgba(25, 200, 140, 0.55), rgba(25, 255, 198, 1));
    box-shadow: 0 0 5px rgba(25, 255, 198, 0.5);
  }
}

/* ===== 柱状图区 ===== */
.vdb-chart {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: stretch;
  gap: 0;
}

/* Y 轴刻度 */
.vdb-yaxis {
  position: relative;
  width: 22px;
  flex-shrink: 0;
  font-size: 9px;
  color: rgba(200, 230, 255, 0.45);
  font-family: "DIN Alternate", "D-DIN", sans-serif;

  .vdb-tick {
    position: absolute;
    right: 0;
    transform: translateY(50%);
    line-height: 1;
  }
  .vdb-yline {
    position: absolute;
    right: 18px; top: 0; bottom: 0;
    width: 1px;
    background: linear-gradient(180deg, transparent, rgba(120, 180, 235, 0.3), rgba(120, 180, 235, 0.3), transparent);
  }
}

/* 柱子 */
.vdb-bars {
  flex: 1;
  display: flex;
  align-items: flex-end;
  justify-content: space-around;
  gap: 8px;
  padding: 0 6px 22px;   /* 底部留出 label 空间 */
  border-bottom: 1px solid rgba(120, 180, 235, 0.3);
  position: relative;
}

.vdb-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  height: 100%;
  min-width: 0;
}

.vdb-col-bars {
  flex: 1;
  width: 100%;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 3px;
  padding-bottom: 2px;
}

.vdb-bar {
  width: 12px;
  min-height: 2px;
  border-radius: 2px 2px 0 0;
  transition: height 1s cubic-bezier(0.4, 0, 0.2, 1);
  position: relative;
  &::after {
    content: "";
    position: absolute;
    left: 0; right: 0; top: 0;
    height: 1px;
    background: rgba(255, 255, 255, 0.5);
    box-shadow: 0 0 4px currentColor;
  }
}
.bar-before {
  background: linear-gradient(180deg, rgba(91, 182, 255, 0.4), rgba(91, 182, 255, 1));
  color: rgba(91, 182, 255, 0.8);
  box-shadow: 0 0 8px rgba(91, 182, 255, 0.4);
}
.bar-after {
  background: linear-gradient(180deg, rgba(25, 200, 140, 0.4), rgba(25, 255, 198, 1));
  color: rgba(25, 255, 198, 0.8);
  box-shadow: 0 0 8px rgba(25, 255, 198, 0.45);
}

.vdb-col-label {
  position: absolute;
  bottom: 0;
  font-size: 10px;
  color: rgba(220, 240, 255, 0.7);
  letter-spacing: 0.3px;
  white-space: nowrap;
  font-family: "PingFangSc", "Microsoft YaHei", sans-serif;
}
</style>
