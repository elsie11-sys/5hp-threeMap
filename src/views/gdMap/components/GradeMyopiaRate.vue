<template>
  <div class="chart-box">
    <m-card :fill-parent="fillParent" :title="cardTitle" :width="cardWidth" :height="cardHeight">
      <div class="gmr-wrap">
        <!-- 顶部图例 + 单位 -->
        <div class="gmr-legend">
          <span class="lg-item">
            <i class="lg-bar bar-near"></i>{{ legendLabels[0] }}
          </span>
          <span class="lg-item">
            <i class="lg-bar bar-total"></i>{{ legendLabels[1] }}
          </span>
        </div>

        <!-- 横向条形图列表 -->
        <div class="gmr-list">
          <div v-for="row in gradeData" :key="row.grade" class="gmr-row">
            <div class="gmr-name">{{ row.grade }}</div>
            <div class="gmr-bar-wrap">
              <div class="gmr-bar">
                <div class="gmr-bar-near" :style="{ width: row.nearPct + '%' }">
                  <span class="gmr-bar-num">{{ row.near }}</span>
                </div>
                <div class="gmr-bar-total" :style="{ width: (100 - row.nearPct) + '%' }">
                  <span class="gmr-bar-num total">{{ row.total }}</span>
                </div>
              </div>
              <div class="gmr-rate">{{ row.rate.toFixed(2) }}%</div>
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

// ✅ 各 tab 的标题/图例(随 tab 切换,避免视力/口腔数据错位)
const TAB_META = {
  vision: { title: "各年级近视率",   legend: ["近视人数",     "总人数"] },
  oral:   { title: "各年级龋齿率",   legend: ["龋齿人数",     "总人数"] },
  mental: { title: "各年级心理异常率", legend: ["异常人数",     "总人数"] },
  weight: { title: "各年级超重肥胖率", legend: ["超重肥胖人数", "总人数"] },
  spine:  { title: "各年级脊柱异常率", legend: ["异常人数",     "总人数"] },
}
const cardTitle = computed(() => (TAB_META[props.tab] || TAB_META.vision).title)
const legendLabels = computed(() => (TAB_META[props.tab] || TAB_META.vision).legend)

// ✅ 各年级近视率数据(基于 school + tab 派生稳定数据)
const gradeData = computed(() => {
  const seed = (props.school?.id || "school") + props.tab
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 100000
  const r = () => { h = (h * 9301 + 49297) % 233280; return h / 233280 }
  const grades = ["七年级", "八年级", "九年级", "高一", "高二", "高三"]
  // 各 tab 近视率基线 + 范围
  const range = {
    vision: [40, 85], oral: [5, 25], mental: [8, 30], weight: [12, 35], spine: [3, 18],
  }[props.tab] || [40, 85]
  return grades.map((g) => {
    const total = 40 + Math.floor(r() * 30)
    const rate = +(range[0] + r() * (range[1] - range[0])).toFixed(2)
    const near = Math.round((total * rate) / 100)
    return { grade: g, near, total, rate, nearPct: Math.min(100, (near / total) * 100) }
  })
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

.gmr-wrap {
  display: flex;
  flex-direction: column;
  height: 100%;   /* ✅ m-card-bd-content 已经 top:36px 让出 header */
  padding: 6px 12px 8px;
  box-sizing: border-box;
  gap: 6px;
}

/* ===== 顶部图例 ===== */
.gmr-legend {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 14px;
  font-size: 10px;
  color: rgba(200, 230, 255, 0.7);
  flex-shrink: 0;
  padding: 0 2px;

  .lg-item { display: inline-flex; align-items: center; gap: 5px; }
  .lg-bar {
    display: inline-block;
    width: 18px; height: 8px;
    border-radius: 2px;
  }
  .bar-near {
    background: linear-gradient(90deg, rgba(48, 180, 255, 0.85), rgba(48, 220, 255, 1));
    box-shadow: 0 0 6px rgba(48, 220, 255, 0.5);
  }
  .bar-total {
    background: linear-gradient(90deg, rgba(20, 60, 130, 0.85), rgba(40, 100, 200, 1));
    box-shadow: 0 0 4px rgba(40, 100, 200, 0.4);
  }
}

/* ===== 行列表 ===== */
.gmr-list {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-around;
  gap: 4px;
}

.gmr-row {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 22px;
}

.gmr-name {
  flex: 0 0 50px;
  font-size: 12px;
  color: rgba(220, 240, 255, 0.85);
  text-align: right;
  letter-spacing: 0.5px;
  font-family: "PingFangSc", "Microsoft YaHei", sans-serif;
}

.gmr-bar-wrap {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.gmr-bar {
  flex: 1;
  display: flex;
  height: 14px;
  border-radius: 7px;
  overflow: hidden;
  background: rgba(20, 40, 80, 0.4);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.3);
  min-width: 0;
}

.gmr-bar-near {
  height: 100%;
  background: linear-gradient(90deg, rgba(48, 180, 255, 0.6), rgba(48, 220, 255, 0.95));
  box-shadow: 0 0 8px rgba(48, 220, 255, 0.45);
  display: flex;
  align-items: center;
  justify-content: flex-end;
  padding-right: 4px;
  transition: width 1.2s cubic-bezier(0.4, 0, 0.2, 1);
  position: relative;

  &::after {
    content: "";
    position: absolute;
    right: -1px; top: -2px; bottom: -2px;
    width: 2px;
    background: #b6f0ff;
    box-shadow: 0 0 6px #b6f0ff;
    border-radius: 1px;
  }
}

.gmr-bar-total {
  height: 100%;
  background: linear-gradient(90deg, rgba(20, 60, 130, 0.7), rgba(40, 100, 200, 0.9));
  display: flex;
  align-items: center;
  justify-content: flex-start;
  padding-left: 4px;
}

.gmr-bar-num {
  font-size: 9px;
  font-weight: 700;
  font-family: "DIN Alternate", "D-DIN", sans-serif;
  color: #fff;
  text-shadow: 0 0 3px rgba(0, 0, 0, 0.6);
  line-height: 1;
  white-space: nowrap;

  &.total { color: rgba(220, 230, 255, 0.9); }
}

.gmr-rate {
  flex: 0 0 auto;
  min-width: 48px;
  font-size: 12px;
  font-weight: 700;
  font-family: "DIN Alternate", "D-DIN", sans-serif;
  color: #5BB6FF;
  text-align: left;
  text-shadow: 0 0 4px rgba(91, 182, 255, 0.5);
}
</style>
