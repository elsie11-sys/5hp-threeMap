<template>
  <div class="chart-box">
    <m-card :title="meta.title" :width="cardWidth" :height="cardHeight" :fill-parent="fillParent">
      <div class="qwrap">
        <!-- 搜索栏 -->
        <div class="qsearch">
          <input
            v-model="keyword"
            class="qinput"
            :placeholder="meta.searchPlaceholder"
            type="text"
          />
          <button class="qbtn" @click="onSearch">查询</button>
        </div>

        <!-- 表格(自动滚动 + 可手动滚) -->
        <div class="qtable">
          <div class="qhead">
            <div class="qcol col-name">姓名</div>
            <div class="qcol col-class">班级</div>
            <div class="qcol col-eye">{{ meta.cols[0] }}</div>
            <div class="qcol col-eye">{{ meta.cols[1] }}</div>
            <div class="qcol col-level">{{ meta.cols[2] }}</div>
            <div class="qcol col-act">操作</div>
          </div>
          <!-- ✅ 自动滚动区:复制一份数据实现无缝循环;鼠标悬停暂停;支持滚轮 -->
          <div
            class="qbody"
            ref="qbodyRef"
            @mouseenter="isHover = true"
            @mouseleave="isHover = false"
            @wheel.prevent="onWheel"
          >
            <div class="qscroll" :class="{ 'is-paused': isHover }">
              <div
                v-for="(row, i) in displayList"
                :key="`a-${tab}-${i}`"
                class="qrow"
                :class="{ 'is-flash': i === flashIndex }"
              >
                <div class="qcol col-name">{{ row.name }}</div>
                <div class="qcol col-class">{{ row.cls }}</div>
                <div class="qcol col-eye" :class="`eye-${row.level}`">{{ row.l }}</div>
                <div class="qcol col-eye" :class="`eye-${row.level}`">{{ row.r }}</div>
                <div class="qcol col-level">
                  <span class="level-dot" :class="`dot-${row.level}`"></span>
                  {{ levelLabel(row.level) }}
                </div>
                <div class="qcol col-act">
                  <span class="more-link">更多</span>
                </div>
              </div>
              <!-- ✅ 复制一份用于无缝循环滚动 -->
              <div
                v-for="(row, i) in displayList"
                :key="`b-${tab}-${i}`"
                class="qrow"
                aria-hidden="true"
              >
                <div class="qcol col-name">{{ row.name }}</div>
                <div class="qcol col-class">{{ row.cls }}</div>
                <div class="qcol col-eye" :class="`eye-${row.level}`">{{ row.l }}</div>
                <div class="qcol col-eye" :class="`eye-${row.level}`">{{ row.r }}</div>
                <div class="qcol col-level">
                  <span class="level-dot" :class="`dot-${row.level}`"></span>
                  {{ levelLabel(row.level) }}
                </div>
                <div class="qcol col-act">
                  <span class="more-link">更多</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </m-card>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from "vue"
import mCard from "@/components/mCard/index.vue"

const props = defineProps({
  tab: { type: String, default: "vision" },
  school: { type: Object, default: () => ({}) },
  // ✅ zoom 放大时由 DashboardFrame 通过 scoped slot 传 true
  fillParent: { type: Boolean, default: false },
})

// ✅ fillParent=true 时 width/height 用 100% 撑满
const cardWidth = computed(() => props.fillParent ? "100%" : 420)
const cardHeight = computed(() => props.fillParent ? "100%" : 275)

// ✅ 5 个 tab 元数据
const TAB_META = {
  vision: {
    title: "一人一档 · 快速查询", searchPlaceholder: "搜索学号/姓名",
    cols: ["左眼", "右眼", "近视等级"],
    levels: ["good", "good", "mid", "mid", "low", "bad"],
    levelLabel: { good: "正常", mid: "轻度", low: "中度", bad: "高度" },
    valueRange: [0.1, 1.5],
    classes: ["初一1班", "初一2班", "初一3班", "初二1班", "初二2班", "初三1班", "初三2班", "初三3班"],
  },
  oral: {
    title: "口腔档案 · 快速查询", searchPlaceholder: "搜索学号/姓名",
    cols: ["龋齿", "牙周", "口腔等级"],
    levels: ["good", "good", "good", "mid", "mid", "low", "bad"],
    levelLabel: { good: "正常", mid: "轻度", low: "中度", bad: "重度" },
    valueRange: [0, 4],
    classes: ["初一1班", "初一2班", "初二1班", "初二2班", "初三1班", "初三2班"],
  },
  mental: {
    title: "心理档案 · 快速查询", searchPlaceholder: "搜索学号/姓名",
    cols: ["焦虑", "抑郁", "综合等级"],
    levels: ["good", "good", "mid", "mid", "low", "bad"],
    levelLabel: { good: "正常", mid: "边缘", low: "轻度", bad: "中度" },
    valueRange: [35, 75],
    classes: ["初一1班", "初一2班", "初二1班", "初三1班", "高三1班"],
  },
  weight: {
    title: "体重档案 · 快速查询", searchPlaceholder: "搜索学号/姓名",
    cols: ["身高cm", "体重kg", "BMI等级"],
    levels: ["good", "good", "mid", "low", "bad", "bad"],
    levelLabel: { good: "正常", mid: "偏瘦", low: "超重", bad: "肥胖" },
    valueRange: [18, 32],
    classes: ["初一1班", "初一2班", "初二1班", "初三1班", "初三2班"],
  },
  spine: {
    title: "脊柱档案 · 快速查询", searchPlaceholder: "搜索学号/姓名",
    cols: ["胸椎°", "腰椎°", "弯曲等级"],
    levels: ["good", "good", "good", "mid", "low", "bad"],
    levelLabel: { good: "正常", mid: "轻度", low: "中度", bad: "重度" },
    valueRange: [2, 20],
    classes: ["初一1班", "初二1班", "初三1班", "初三2班"],
  },
}
const meta = computed(() => TAB_META[props.tab] || TAB_META.vision)

const keyword = ref("")
const isHover = ref(false)
const qbodyRef = ref(null)

// ✅ 稳定的学生数据(按 school+tab 派生)
const fullList = computed(() => {
  const key = (props.school?.id || "school") + (props.school?.name || "") + props.tab
  let h = 0
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 100000
  const r = () => { h = (h * 9301 + 49297) % 233280; return h / 233280 }
  const cfg = meta.value
  const surnames = ["李", "王", "张", "陈", "刘", "杨", "黄", "赵", "周", "吴", "徐", "孙", "马", "朱", "胡"]
  const givens = ["欣", "梓", "一", "雨", "思", "语", "若", "佳", "美", "雪", "子", "可", "心", "泽", "嘉", "俊", "彤", "涵"]
  const total = 12 // 适量数据,允许滚动
  return Array.from({ length: total }, (_, i) => {
    const sIdx = Math.floor(r() * surnames.length)
    const gIdx = Math.floor(r() * givens.length)
    const cIdx = Math.floor(r() * cfg.classes.length)
    const lIdx = Math.floor(r() * cfg.levels.length)
    const lvl = cfg.levels[lIdx]
    const [lo, hi] = cfg.valueRange
    const val1 = +(lo + r() * (hi - lo)).toFixed(1)
    const val2 = +(lo + r() * (hi - lo)).toFixed(1)
    return {
      name: surnames[sIdx] + givens[gIdx] + (i % 2 ? "" : (i % 3 ? "彤" : "涵")),
      cls: cfg.classes[cIdx],
      l: val1.toString(),
      r: val2.toString(),
      level: lvl,
    }
  })
})

const displayList = computed(() => {
  const kw = keyword.value.trim()
  if (!kw) return fullList.value
  return fullList.value.filter((s) => s.name.includes(kw) || s.cls.includes(kw))
})

const flashIndex = ref(0)
let flashTimer = null
onMounted(() => {
  flashTimer = setInterval(() => {
    if (!isHover.value) {
      flashIndex.value = (flashIndex.value + 1) % displayList.value.length
    }
  }, 2500)
})
onBeforeUnmount(() => { if (flashTimer) clearInterval(flashTimer) })

// ✅ 切 tab 时清空搜索 + 重置高亮 + 滚动到顶部
watch(() => props.tab, async () => {
  keyword.value = ""
  flashIndex.value = 0
  await nextTick()
  if (qbodyRef.value) qbodyRef.value.scrollTop = 0
})

function levelLabel(l) {
  return meta.value.levelLabel[l] || "正常"
}
function onSearch() {
  // keyword 已经是响应式,computed 自动刷新
}

// ✅ 鼠标滚轮滚动
function onWheel(e) {
  if (!qbodyRef.value) return
  qbodyRef.value.scrollTop += e.deltaY
}
</script>

<style lang="scss" scoped>
.chart-box { width: 100%; height: 100%; }

.qwrap {
  display: flex;
  flex-direction: column;
  height: 100%;   /* ✅ m-card-bd-content 已经 top:36px 让出 header */
  padding: 4px 6px 0;
}

/* 搜索栏 */
.qsearch {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
  flex-shrink: 0;
}
.qinput {
  flex: 1;
  height: 26px;
  padding: 0 10px;
  font-size: 11px;
  color: #d8eeff;
  background: rgba(8, 30, 65, 0.7);
  border: 1px solid rgba(48, 220, 255, 0.35);
  border-radius: 2px;
  outline: none;
  transition: border 0.2s, box-shadow 0.2s;
  &::placeholder { color: rgba(180, 210, 240, 0.45); }
  &:focus {
    border-color: rgba(48, 220, 255, 0.7);
    box-shadow: 0 0 6px rgba(48, 220, 255, 0.3);
  }
}
.qbtn {
  height: 26px;
  padding: 0 16px;
  font-size: 11px;
  color: #ffffff;
  background: linear-gradient(180deg, rgba(48, 220, 255, 0.35), rgba(48, 220, 255, 0.15));
  border: 1px solid rgba(48, 220, 255, 0.6);
  border-radius: 2px;
  cursor: pointer;
  letter-spacing: 1px;
  text-shadow: 0 0 4px rgba(0, 0, 0, 0.6);
  transition: background 0.2s, transform 0.1s;
  &:hover { background: linear-gradient(180deg, rgba(48, 220, 255, 0.5), rgba(48, 220, 255, 0.25)); }
  &:active { transform: scale(0.97); }
}

/* 表格 */
.qtable {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.qhead {
  display: flex;
  padding: 5px 4px;
  background: linear-gradient(90deg, rgba(30, 90, 160, 0.7), rgba(14, 40, 80, 0.4));
  border-top: 1px solid rgba(90, 160, 220, 0.35);
  border-bottom: 1px solid rgba(90, 160, 220, 0.4);
  font-size: 11px;
  font-weight: 600;
  color: #d8eeff;
  letter-spacing: 0.5px;
  text-shadow: 0 0 4px rgba(80, 180, 255, 0.4);
  flex-shrink: 0;
}

/* ✅ 滚动容器:上下两端淡出,看起来更精致 */
.qbody {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  position: relative;
  mask-image: linear-gradient(to bottom, transparent, #000 6%, #000 94%, transparent);
  -webkit-mask-image: linear-gradient(to bottom, transparent, #000 6%, #000 94%, transparent);
}

/* ✅ 自动向上滚动动画(数据复制两份实现无缝循环) */
.qscroll {
  display: flex;
  flex-direction: column;
  animation: scrollUp 24s linear infinite;
  will-change: transform;
}
.qscroll.is-paused {
  animation-play-state: paused;
}
@keyframes scrollUp {
  0%   { transform: translateY(0); }
  100% { transform: translateY(-50%); }
}

/* ✅ 行间距加大,数据更清晰 */
.qrow {
  display: flex;
  align-items: center;
  padding: 8px 6px;       /* 加大行间距 */
  font-size: 12px;
  color: rgba(220, 235, 255, 0.88);
  border-bottom: 1px dashed rgba(120, 180, 235, 0.15);
  transition: background 0.25s, transform 0.25s;
  flex-shrink: 0;
  &:nth-child(even) { background: rgba(48, 140, 255, 0.06); }
  &:hover { background: rgba(48, 180, 255, 0.16); transform: translateX(2px); }
  &.is-flash { animation: rowFlash 1.2s ease-out; }
}
@keyframes rowFlash {
  0% { background: rgba(48, 220, 255, 0.5); box-shadow: 0 0 14px rgba(48, 220, 255, 0.7); }
  100% { background: transparent; box-shadow: none; }
}

.qcol {
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-family: "DIN", sans-serif;
  &.col-name { flex: 0 0 60px; font-family: inherit; font-weight: 500; color: #d8eeff; }
  &.col-class { flex: 0 0 70px; font-family: inherit; font-size: 11px; }
  &.col-eye { flex: 0 0 42px; font-size: 12px; }
  &.col-level { flex: 0 0 60px; font-family: inherit; font-size: 11px; gap: 4px; }
  &.col-act { flex: 0 0 40px; font-family: inherit; }
}

.level-dot {
  display: inline-block;
  width: 5px; height: 5px;
  border-radius: 50%;
  margin-right: 3px;
  &.dot-good { background: #19FFC6; box-shadow: 0 0 4px #19FFC6; }
  &.dot-mid  { background: #FFD86F; box-shadow: 0 0 4px #FFD86F; }
  &.dot-low  { background: #FF8C42; box-shadow: 0 0 4px #FF8C42; }
  &.dot-bad  { background: #FF4D6D; box-shadow: 0 0 4px #FF4D6D; }
}

.eye-good { color: #b6f0ff; }
.eye-mid  { color: #fff3b0; }
.eye-low  { color: #ffd0a0; }
.eye-bad  { color: #ffb0b0; }

.more-link {
  font-size: 10px;
  color: rgba(48, 220, 255, 0.85);
  cursor: pointer;
  &:hover { text-decoration: underline; color: #30DCFF; }
}
</style>
