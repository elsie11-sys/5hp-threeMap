<template>
  <div class="chart-box">
    <m-card :fill-parent="fillParent" :title="current.title" :width="cardWidth" :height="cardHeight">
      <div class="table-container">
        <!-- ✅ 表头：去掉边框和色块，直接用纯文字 -->
        <div class="table-header">
          <div v-if="showIdx" class="col idx">序号</div>
          <div class="col">姓名</div>
          <div class="col">{{ current.headers[0] }}</div>
          <div class="col">{{ current.headers[1] }}</div>
          <div class="col">{{ current.headers[2] }}</div>
          <div class="col wide">所在地</div>
          <div class="col wide">存档日期</div>
        </div>

        <div class="scroll-wrapper" @mouseenter="isScrolling=false" @mouseleave="isScrolling=true">
          <div class="scan-line" v-if="isScrolling"></div>

          <div class="table-body" :class="{ scrolling: isScrolling }">
            <div
              class="table-row"
              v-for="(row, idx) in displayData"
              :key="`${tab}-${idx}`"
              :class="{
                'is-bad': Number(row.m3) < current.threshold,
                'is-good': Number(row.m3) >= current.threshold * 1.6,
                'is-flash': idx === flashIndex,
                'no-idx': !showIdx,
              }"
            >
              <div v-if="showIdx" class="col idx">
                <span class="badge">{{ ((idx % tableData.length) + 1).toString().padStart(2, "0") }}</span>
              </div>
              <div class="col name">
                <span class="name-dot"></span>
                {{ row.name }}
              </div>
              <div class="col">
                <span class="val-block" :class="`val-${getValueLevel(row.m1)}`">{{ formatVal(row.m1) }}</span>
              </div>
              <div class="col">
                <span class="val-block" :class="`val-${getValueLevel(row.m2)}`">{{ formatVal(row.m2) }}</span>
              </div>
              <div class="col">
                <span class="val-block both" :class="`val-${getValueLevel(row.m3)}`">
                  <i class="status-dot" :class="`dot-${getDotClass(row.m3)}`"></i>
                  {{ formatVal(row.m3) }}
                </span>
              </div>
              <div class="col wide">
                <span class="loc-tag">{{ row.location }}</span>
              </div>
              <div class="col wide">
                <span class="date-tag">{{ row.date }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- ✅ 底部图例 -->
        <div class="legend-bar">
          <span class="lg-item"><i class="dot-good"></i>{{ current.legendLabels[0] }}</span>
          <span class="lg-item"><i class="dot-mid"></i>{{ current.legendLabels[1] }}</span>
          <span class="lg-item"><i class="dot-low"></i>{{ current.legendLabels[2] }}</span>
          <span class="lg-item"><i class="dot-bad"></i>{{ current.legendLabels[3] }}</span>
        </div>
      </div>
    </m-card>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from "vue";
import mCard from "@/components/mCard/index.vue";

const props = defineProps({
  tab: { type: String, default: "vision" },
  // ✅ 县区级看板:传入 district 实际学生数据 [{name, m1, m2, m3, location, date}],覆盖默认全国数据
  data: { type: Array, default: null },
  // ✅ 自定义标题
  title: { type: String, default: "" },
  fillParent: { type: Boolean, default: false },
  // ✅ 是否显示序号列(学校页参考设计无序号,默认 true 保持原行为)
  showIdx: { type: Boolean, default: true },
});

const cardWidth = computed(() => props.fillParent ? "100%" : 420)
const cardHeight = computed(() => props.fillParent ? "100%" : 275)

// ✅ 5 个 tab 对应的列表数据（统一字段：name / m1 / m2 / m3 / location / date）
const tabData = {
  vision: {
    title: "视力数据列表",
    headers: ["左眼", "右眼", "双眼"],
    threshold: 0.6,
    legendLabels: ["正常 (≥1.0)", "低度 (0.8~1.0)", "中度 (0.5~0.8)", "高度 (<0.5)"],
    data: [
      { name: "邱明晨", m1: "0.5",  m2: "0.5",  m3: "0.6", location: "坊前中学", date: "2023-12-06" },
      { name: "张翔斌", m1: "0.25", m2: "0.25", m3: "0.5", location: "坊前中学", date: "2023-12-06" },
      { name: "徐仕铭", m1: "1.2",  m2: "1.2",  m3: "1.5", location: "坊前中学", date: "2023-12-06" },
      { name: "张雯杰", m1: "1.5",  m2: "2.0",  m3: "2.0", location: "坊前中学", date: "2023-12-06" },
      { name: "张英琪", m1: "0.25", m2: "0.25", m3: "0.3", location: "坊前中学", date: "2023-12-06" },
      { name: "崔雨欣", m1: "2.0",  m2: "2.0",  m3: "2.0", location: "坊前中学", date: "2023-12-06" },
      { name: "李明远", m1: "0.8",  m2: "0.6",  m3: "0.8", location: "实验中学", date: "2023-12-07" },
      { name: "王思涵", m1: "1.0",  m2: "1.0",  m3: "1.2", location: "育才小学", date: "2023-12-07" },
      { name: "陈思源", m1: "0.4",  m2: "0.4",  m3: "0.5", location: "育才小学", date: "2023-12-07" },
      { name: "刘梓涵", m1: "1.5",  m2: "1.5",  m3: "1.5", location: "实验中学", date: "2023-12-08" },
    ],
  },
  oral: {
    title: "口腔检查数据列表",
    headers: ["龋齿数", "牙周", "口腔综合"],
    threshold: 1,
    legendLabels: ["正常 (0)", "轻度 (1)", "中度 (2)", "重度 (≥3)"],
    data: [
      { name: "陈博文", m1: "0", m2: "0", m3: "0", location: "坊前中学", date: "2023-12-06" },
      { name: "黄子轩", m1: "1", m2: "0", m3: "1", location: "坊前中学", date: "2023-12-06" },
      { name: "刘雨桐", m1: "0", m2: "1", m3: "1", location: "实验中学", date: "2023-12-06" },
      { name: "周子涵", m1: "2", m2: "0", m3: "2", location: "坊前中学", date: "2023-12-06" },
      { name: "王梓萱", m1: "3", m2: "1", m3: "3", location: "育才小学", date: "2023-12-06" },
      { name: "李欣怡", m1: "0", m2: "0", m3: "0", location: "实验中学", date: "2023-12-07" },
      { name: "张梓豪", m1: "1", m2: "0", m3: "1", location: "育才小学", date: "2023-12-07" },
      { name: "徐雨泽", m1: "2", m2: "2", m3: "4", location: "实验中学", date: "2023-12-07" },
      { name: "孙若曦", m1: "0", m2: "0", m3: "0", location: "育才小学", date: "2023-12-08" },
      { name: "马一鸣", m1: "1", m2: "1", m3: "2", location: "坊前中学", date: "2023-12-08" },
    ],
  },
  mental: {
    title: "心理健康数据列表",
    headers: ["焦虑", "抑郁", "综合"],
    threshold: 50,
    legendLabels: ["正常 (<50)", "边缘 (50-60)", "轻度 (60-70)", "中度 (≥70)"],
    data: [
      { name: "高梓涵", m1: "42", m2: "38", m3: "40", location: "坊前中学", date: "2023-12-06" },
      { name: "林雨晴", m1: "65", m2: "58", m3: "62", location: "实验中学", date: "2023-12-06" },
      { name: "韩思远", m1: "48", m2: "52", m3: "50", location: "育才小学", date: "2023-12-06" },
      { name: "冯子墨", m1: "72", m2: "68", m3: "70", location: "坊前中学", date: "2023-12-06" },
      { name: "邓雅琪", m1: "55", m2: "45", m3: "50", location: "实验中学", date: "2023-12-07" },
      { name: "彭宇轩", m1: "38", m2: "42", m3: "40", location: "育才小学", date: "2023-12-07" },
      { name: "蒋欣怡", m1: "68", m2: "72", m3: "70", location: "坊前中学", date: "2023-12-07" },
      { name: "沈一诺", m1: "44", m2: "48", m3: "46", location: "实验中学", date: "2023-12-08" },
      { name: "韦子昂", m1: "58", m2: "62", m3: "60", location: "育才小学", date: "2023-12-08" },
      { name: "许婧仪", m1: "50", m2: "55", m3: "52", location: "坊前中学", date: "2023-12-08" },
    ],
  },
  weight: {
    title: "体重健康数据列表",
    headers: ["身高cm", "体重kg", "BMI"],
    threshold: 24,
    legendLabels: ["正常 (<24)", "超重 (24-28)", "肥胖 (28-32)", "重度 (≥32)"],
    data: [
      { name: "冯梓睿", m1: "152", m2: "45",  m3: "19.5", location: "坊前中学", date: "2023-12-06" },
      { name: "蔡欣怡", m1: "165", m2: "68",  m3: "25.0", location: "实验中学", date: "2023-12-06" },
      { name: "卢子轩", m1: "148", m2: "42",  m3: "19.2", location: "育才小学", date: "2023-12-06" },
      { name: "邱雨桐", m1: "170", m2: "85",  m3: "29.4", location: "坊前中学", date: "2023-12-06" },
      { name: "曾一鸣", m1: "158", m2: "55",  m3: "22.0", location: "实验中学", date: "2023-12-07" },
      { name: "廖雅琪", m1: "145", m2: "60",  m3: "28.5", location: "育才小学", date: "2023-12-07" },
      { name: "姚子昂", m1: "175", m2: "95",  m3: "31.0", location: "坊前中学", date: "2023-12-07" },
      { name: "宋婧仪", m1: "160", m2: "50",  m3: "19.5", location: "实验中学", date: "2023-12-08" },
      { name: "韩若曦", m1: "150", m2: "70",  m3: "31.1", location: "育才小学", date: "2023-12-08" },
      { name: "杨雨泽", m1: "168", m2: "58",  m3: "20.5", location: "坊前中学", date: "2023-12-08" },
    ],
  },
  spine: {
    title: "脊柱健康数据列表",
    headers: ["胸椎", "腰椎", "综合"],
    threshold: 5,
    legendLabels: ["正常 (<5°)", "轻度 (5-10°)", "中度 (10-20°)", "重度 (≥20°)"],
    data: [
      { name: "贾梓豪", m1: "2",  m2: "3",  m3: "3",  location: "坊前中学", date: "2023-12-06" },
      { name: "段欣怡", m1: "4",  m2: "5",  m3: "5",  location: "实验中学", date: "2023-12-06" },
      { name: "雷子轩", m1: "8",  m2: "10", m3: "12", location: "育才小学", date: "2023-12-06" },
      { name: "万雨桐", m1: "15", m2: "18", m3: "20", location: "坊前中学", date: "2023-12-06" },
      { name: "文一鸣", m1: "3",  m2: "4",  m3: "4",  location: "实验中学", date: "2023-12-07" },
      { name: "黎雅琪", m1: "6",  m2: "7",  m3: "8",  location: "育才小学", date: "2023-12-07" },
      { name: "傅子昂", m1: "12", m2: "15", m3: "18", location: "坊前中学", date: "2023-12-07" },
      { name: "苏婧仪", m1: "2",  m2: "2",  m3: "2",  location: "实验中学", date: "2023-12-08" },
      { name: "阙若曦", m1: "10", m2: "8",  m3: "10", location: "育才小学", date: "2023-12-08" },
      { name: "冉雨泽", m1: "5",  m2: "6",  m3: "7",  location: "坊前中学", date: "2023-12-08" },
    ],
  },
};

const current = computed(() => {
  // ✅ 优先使用 prop.data(县区级自定义数据)
  if (props.data && props.data.length) {
    const base = tabData[props.tab] || tabData.vision
    return { ...base, title: props.title || base.title, data: props.data }
  }
  return tabData[props.tab] || tabData.vision
});
const tableData = computed(() => current.value.data);
const displayData = computed(() => [...tableData.value, ...tableData.value]);
const isScrolling = ref(true);
const flashIndex = ref(0);

// 切换 tab 时重置滚动索引
watch(() => props.tab, () => { flashIndex.value = 0 });

// ✅ 通用分级：基于 m3 列（综合值）
function getValueLevel(v) {
  const n = Number(v);
  if (isNaN(n)) return "mid";
  if (n < current.value.threshold * 0.5) return "bad";
  if (n < current.value.threshold)       return "low";
  if (n < current.value.threshold * 1.6) return "mid";
  return "good";
}
function getDotClass(v) { return getValueLevel(v); }

/**
 * ✅ 显示值格式化
 *    - vision tab:视力数值统一保留两位小数(0.5 → 0.50, 0.25 → 0.25, 1.5 → 1.50)
 *    - 其他 tab:原样输出(龋齿数/心理评分/身高体重等)
 */
function formatVal(v) {
  if (v == null || v === "") return ""
  if (props.tab === "vision") {
    const n = Number(v)
    if (isNaN(n)) return String(v)
    return n.toFixed(2)
  }
  return String(v)
}

// ✅ 每 3s 高亮一行
let flashTimer = null;
onMounted(() => {
  flashTimer = setInterval(() => {
    flashIndex.value = (flashIndex.value + 1) % tableData.value.length;
  }, 3000);
});
onBeforeUnmount(() => { if (flashTimer) clearInterval(flashTimer); });
</script>

<style lang="scss" scoped>
.chart-box {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.table-container {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  font-size: 15px;
  padding: 4px 8px 6px;
  box-sizing: border-box;
}

/* ============ 表头：渐变底，纯文字（无边框/无色块） ============ */
.table-header {
  display: flex; flex-shrink: 0;
  padding: 0 4px;             /* 行高由 .col 控制,行本身 0 padding */
  height: 28px;               /* ✅ 固定行高,跟数据行一致 */
  align-items: center;         /* 垂直居中 */
  background: linear-gradient(90deg, rgba(30,90,160,0.75) 0%, rgba(20,60,120,0.45) 70%, rgba(14,40,80,0.25) 100%);
  border-top: 1px solid rgba(90,160,220,0.35);
  border-bottom: 1px solid rgba(90,160,220,0.5);
  letter-spacing: 0.5px;
  color: #d8eeff;
  font-size: 15px;
  font-weight: 600;
  line-height: 1;
  text-shadow: 0 0 4px rgba(80,180,255,0.4);

  .col { display: flex; align-items: center; justify-content: center; line-height: 1; }
}

/* ============ 滚动区 ============ */
.scroll-wrapper {
  position: relative;
  flex: 1; min-height: 0; overflow: hidden;
  margin-top: 2px;
  mask-image: linear-gradient(to bottom, transparent, #000 6%, #000 94%, transparent);
  -webkit-mask-image: linear-gradient(to bottom, transparent, #000 6%, #000 94%, transparent);
}
.scan-line {
  position: absolute; left: 0; right: 0; top: 0;
  height: 24px;
  background: linear-gradient(180deg, transparent, rgba(48, 220, 255, 0.18), transparent);
  z-index: 5;
  pointer-events: none;
  animation: scanMove 3.5s linear infinite;
}
@keyframes scanMove {
  0%   { transform: translateY(-24px); opacity: 0; }
  10%  { opacity: 1; }
  90%  { opacity: 1; }
  100% { transform: translateY(220px); opacity: 0; }
}

.table-body { display: flex; flex-direction: column; }
.scrolling { animation: scrollDown 30s linear infinite; }
@keyframes scrollDown { 0% { transform: translateY(-50%); } 100% { transform: translateY(0); } }

/* ============ 数据行 ============ */
.table-row {
  display: flex; padding: 0 4px;
  height: 28px;               /* ✅ 跟 .table-header 固定行高一致,保证列基线严格对齐 */
  color: rgba(230,244,255,0.82);
  font-size: 15px;
  line-height: 1;
  align-items: center;         /* 垂直居中(列高一致后,中心 = 基线) */
  border-bottom: 1px dashed rgba(120,180,235,0.15);
  transition: background 0.25s, color 0.25s, transform 0.25s, box-shadow 0.25s;
  position: relative;

  &.no-idx {
    .col.name { padding-left: 8px; }
  }

  &:nth-child(even) { background: rgba(48,140,255,0.06); }

  &:hover {
    background: rgba(48,180,255,0.15);
    color: #fff;
    box-shadow: inset 3px 0 0 rgba(48,220,255,0.85), 0 0 12px rgba(48, 220, 255, 0.25);
    transform: translateX(2px);
    z-index: 2;
  }

  &.is-bad::before {
    content: ""; position: absolute;
    left: 0; top: 0; bottom: 0; width: 2px;
    background: linear-gradient(180deg, #ff8c00, #ff4444);
  }
  &.is-good::before {
    content: ""; position: absolute;
    left: 0; top: 0; bottom: 0; width: 2px;
    background: linear-gradient(180deg, #30DCFF, #5BB6FF);
  }

  &.is-flash {
    animation: rowFlash 1.2s ease-out;
  }
}
@keyframes rowFlash {
  0%   { background: rgba(48, 220, 255, 0.5); box-shadow: 0 0 18px rgba(48, 220, 255, 0.7); }
  100% { background: transparent; box-shadow: none; }
}

.col {
  flex: 1; text-align: center; white-space: nowrap;
  overflow: hidden; text-overflow: ellipsis;
  font-family: 'DIN', sans-serif;
  display: flex; align-items: center; justify-content: center;
  line-height: 1;
  height: 100%;               /* 跟 .table-row / .table-header 高度一致,内部居中 */
}
.col.wide { flex: 1.4; font-family: inherit; }
.col.idx { flex: 0 0 36px; }
.col.name {
  font-family: inherit; font-weight: 600; color: #d8eeff;
  justify-content: flex-start; padding-left: 6px;
  /* ✅ 姓名列跟其他列同字号 15px,通过 font-weight 600 加粗突出,避免字号差破坏基线对齐 */
  font-size: 15px;
  flex: 1.6;
  min-width: 86px;
  overflow: visible;
  text-overflow: clip;
  white-space: nowrap;
}
.name-dot {
  display: inline-block;
  width: 5px; height: 5px;
  border-radius: 50%;
  background: #30DCFF;
  box-shadow: 0 0 6px #30DCFF;
  margin-right: 7px;
  flex-shrink: 0;
}

/* ============ 数值色块 ============ */
.val-block {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 32px;
  padding: 0 6px;
  line-height: 1;
  font-family: 'DIN', sans-serif;
  font-weight: bold;
  font-size: 15px;
  border-radius: 3px;
  color: #fff;
  background: rgba(48, 140, 220, 0.18);
  /* ✅ 用 inset box-shadow 模拟边框,不占 box 高度 → 高度 = 15px 跟纯文字一致 */
  box-shadow: inset 0 0 0 1px rgba(126, 200, 255, 0.3);

  &.both { gap: 4px; }
}
.val-good {
  background: rgba(48, 220, 255, 0.25);
  color: #b6f0ff;
  box-shadow: inset 0 0 0 1px rgba(48, 220, 255, 0.55), 0 0 4px rgba(48, 220, 255, 0.3);
}
.val-mid {
  background: rgba(255, 215, 0, 0.2);
  color: #fff3b0;
  box-shadow: inset 0 0 0 1px rgba(255, 215, 0, 0.5);
}
.val-low {
  background: rgba(255, 140, 0, 0.22);
  color: #ffd0a0;
  box-shadow: inset 0 0 0 1px rgba(255, 140, 0, 0.55);
}
.val-bad {
  background: rgba(255, 68, 68, 0.25);
  color: #ffb0b0;
  box-shadow: inset 0 0 0 1px rgba(255, 68, 68, 0.6), 0 0 4px rgba(255, 68, 68, 0.4);
}

.status-dot {
  display: inline-block;
  width: 5px; height: 5px;
  border-radius: 50%;
  flex-shrink: 0;
}
.dot-good { background: #30DCFF; box-shadow: 0 0 5px #30DCFF; }
.dot-mid  { background: #ffd700; box-shadow: 0 0 5px #ffd700; }
.dot-low  { background: #ff8c00; box-shadow: 0 0 5px #ff8c00; }
.dot-bad  { background: #ff4444; box-shadow: 0 0 5px #ff4444; }

/* ============ 所在地 / 日期 小标签 ============ */
.loc-tag, .date-tag {
  display: inline-block;
  padding: 0 5px;
  line-height: 1;
  font-size: 13px;
  border-radius: 2px;
  color: rgba(200, 230, 255, 0.85);
  background: rgba(48, 140, 220, 0.12);
  /* ✅ 同样用 inset box-shadow 替代 border,高度 = 13px 跟纯文字一致 */
  box-shadow: inset 0 0 0 1px rgba(126, 200, 255, 0.2);
  white-space: nowrap;
}
.date-tag { font-family: 'DIN', sans-serif; color: rgba(200, 230, 255, 0.7); }

/* ============ 底部图例 ============ */
.legend-bar {
  display: flex; align-items: center; justify-content: space-around;
  flex-shrink: 0;
  padding: 4px 4px 0;
  border-top: 1px dashed rgba(126, 200, 255, 0.15);
  margin-top: 2px;

  .lg-item {
    display: inline-flex; align-items: center; gap: 3px;
    /* ✅ L5 - 图例(B 方案:12px) */
    font-size: 12px;
    color: rgba(200, 230, 255, 0.7);
    i {
      display: inline-block;
      width: 5px; height: 5px;
      border-radius: 50%;
    }
    .dot-good { background: #30DCFF; box-shadow: 0 0 3px #30DCFF; }
    .dot-mid  { background: #ffd700; box-shadow: 0 0 3px #ffd700; }
    .dot-low  { background: #ff8c00; box-shadow: 0 0 3px #ff8c00; }
    .dot-bad  { background: #ff4444; box-shadow: 0 0 3px #ff4444; }
  }
}
</style>
