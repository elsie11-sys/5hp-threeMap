<template>
  <div class="chart-box">
    <m-card :title="meta.title" :width="cardWidth" :height="cardHeight" :fill-parent="fillParent">
      <div class="itwrap">
        <div class="it-table">
          <div class="it-row it-row-head">
            <div class="itc col-name">姓名</div>
            <div class="itc col-class">班级</div>
            <div class="itc col-eye">{{ meta.cols[0] }}</div>
            <div class="itc col-eye">{{ meta.cols[1] }}</div>
            <div class="itc col-eye">干预后{{ meta.cols[0] }}</div>
            <div class="itc col-eye">干预后{{ meta.cols[1] }}</div>
          </div>
          <!-- ✅ 自动向上滚动(数据复制两份无缝循环) -->
          <div
            class="it-body"
            ref="itbodyRef"
            @mouseenter="isHover = true"
            @mouseleave="isHover = false"
          >
            <div class="it-scroll" :class="{ 'is-paused': isHover }">
              <div
                v-for="(row, i) in displayList"
                :key="`a-${i}`"
                class="it-row"
                :class="{ 'is-flash': i === flashIndex }"
              >
                <div class="itc col-name">{{ row.name }}</div>
                <div class="itc col-class">{{ row.cls }}</div>
                <div class="itc col-eye">{{ row.l }}</div>
                <div class="itc col-eye">{{ row.r }}</div>
                <div class="itc col-eye" :class="row.lAfter < row.l ? 'eye-good' : 'eye-bad'">{{ row.lAfter }}</div>
                <div class="itc col-eye" :class="row.rAfter < row.r ? 'eye-good' : 'eye-bad'">{{ row.rAfter }}</div>
              </div>
              <!-- ✅ 复制一份用于无缝循环 -->
              <div
                v-for="(row, i) in displayList"
                :key="`b-${i}`"
                class="it-row"
                aria-hidden="true"
              >
                <div class="itc col-name">{{ row.name }}</div>
                <div class="itc col-class">{{ row.cls }}</div>
                <div class="itc col-eye">{{ row.l }}</div>
                <div class="itc col-eye">{{ row.r }}</div>
                <div class="itc col-eye" :class="row.lAfter < row.l ? 'eye-good' : 'eye-bad'">{{ row.lAfter }}</div>
                <div class="itc col-eye" :class="row.rAfter < row.r ? 'eye-good' : 'eye-bad'">{{ row.rAfter }}</div>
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

// ✅ 5 个 tab 的元数据
const TAB_META = {
  vision: { title: "干预跟踪记录",   cols: ["左眼", "右眼"], range: [0.3, 0.7], dropRange: [0.1, 0.3] },
  oral:   { title: "口腔干预跟踪",   cols: ["龋齿", "牙周"], range: [2, 4],    dropRange: [1, 2] },
  mental: { title: "心理干预跟踪",   cols: ["焦虑", "抑郁"], range: [55, 70],  dropRange: [10, 20] },
  weight: { title: "体重干预跟踪",   cols: ["身高cm", "体重kg"], range: [50, 80], dropRange: [2, 5] },
  spine:  { title: "脊柱干预跟踪",   cols: ["胸椎°", "腰椎°"], range: [8, 18],  dropRange: [2, 5] },
}
const meta = computed(() => TAB_META[props.tab] || TAB_META.vision)

const isHover = ref(false)
const itbodyRef = ref(null)

const fullList = computed(() => {
  const key = (props.school?.id || "school") + (props.school?.name || "") + props.tab
  let h = 0
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 100000
  const r = () => { h = (h * 9301 + 49297) % 233280; return h / 233280 }
  const cfg = meta.value

  const surnames = ["李", "王", "张", "陈", "刘", "杨", "黄", "赵", "周", "吴"]
  const givens = ["欣", "梓", "一", "雨", "思", "语", "若", "佳", "彤", "涵"]
  const classes = ["初一3班", "初一4班", "初二1班", "初二2班", "初三2班", "初三3班"]

  return Array.from({ length: 10 }, (_, i) => {
    const l = +(cfg.range[0] + r() * (cfg.range[1] - cfg.range[0])).toFixed(1)
    const rr = +(cfg.range[0] + r() * (cfg.range[1] - cfg.range[0])).toFixed(1)
    const lDrop = +(cfg.dropRange[0] + r() * (cfg.dropRange[1] - cfg.dropRange[0])).toFixed(1)
    const rDrop = +(cfg.dropRange[0] + r() * (cfg.dropRange[1] - cfg.dropRange[0])).toFixed(1)
    return {
      name: surnames[Math.floor(r() * surnames.length)] + givens[Math.floor(r() * givens.length)] + (i % 2 ? "彤" : "涵"),
      cls: classes[Math.floor(r() * classes.length)],
      l: l.toFixed(1),
      r: rr.toFixed(1),
      lAfter: +(l - lDrop).toFixed(1),
      rAfter: +(rr - rDrop).toFixed(1),
    }
  })
})

const displayList = computed(() => fullList.value)
const flashIndex = ref(0)
let timer = null
onMounted(() => {
  timer = setInterval(() => {
    if (!isHover.value) {
      flashIndex.value = (flashIndex.value + 1) % displayList.value.length
    }
  }, 2500)
})
onBeforeUnmount(() => { if (timer) clearInterval(timer) })

// ✅ 切 tab 时滚动到顶部
watch(() => props.tab, async () => {
  flashIndex.value = 0
  await nextTick()
  if (itbodyRef.value) itbodyRef.value.scrollTop = 0
})

function onWheel(e) {
  if (!itbodyRef.value) return
  itbodyRef.value.scrollTop += e.deltaY
}
</script>

<style lang="scss" scoped>
.itwrap {
  display: flex;
  flex-direction: column;
  height: 100%;   /* ✅ m-card-bd-content 已经 top:36px 让出 header */
  min-height: 0;
  padding: 4px 6px 0;
}
.it-table {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  font-size: 10px;
}
.it-row {
  display: flex;
  padding: 8px 4px;     /* ✅ 加大行间距 */
  align-items: center;
  border-bottom: 1px dashed rgba(120, 180, 235, 0.13);
  color: rgba(220, 235, 255, 0.88);
  font-size: 11px;
  flex-shrink: 0;
  transition: background 0.25s;
  &.it-row-head {
    background: linear-gradient(90deg, rgba(30, 90, 160, 0.7), rgba(14, 40, 80, 0.4));
    border-top: 1px solid rgba(90, 160, 220, 0.3);
    border-bottom: 1px solid rgba(90, 160, 220, 0.4);
    color: #d8eeff;
    font-weight: 600;
    letter-spacing: 0.3px;
    text-shadow: 0 0 3px rgba(80, 180, 255, 0.4);
    padding: 6px 4px;
    flex-shrink: 0;
  }
  &:hover:not(.it-row-head) {
    background: rgba(48, 180, 255, 0.13);
  }
  &.is-flash { animation: rowFlash 1.2s ease-out; }
}
@keyframes rowFlash {
  0% { background: rgba(48, 220, 255, 0.5); box-shadow: 0 0 12px rgba(48, 220, 255, 0.6); }
  100% { background: transparent; box-shadow: none; }
}

/* ✅ 滚动容器(上下淡出) */
.it-body {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  position: relative;
  mask-image: linear-gradient(to bottom, transparent, #000 6%, #000 94%, transparent);
  -webkit-mask-image: linear-gradient(to bottom, transparent, #000 6%, #000 94%, transparent);
}

/* ✅ 自动向上滚动动画(数据复制两份无缝循环) */
.it-scroll {
  display: flex;
  flex-direction: column;
  animation: scrollUp2 22s linear infinite;
  will-change: transform;
}
.it-scroll.is-paused {
  animation-play-state: paused;
}
@keyframes scrollUp2 {
  0%   { transform: translateY(0); }
  100% { transform: translateY(-50%); }
}

.itc {
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-family: "DIN", sans-serif;
  &.col-name  { flex: 0 0 50px; font-family: inherit; color: #d8eeff; }
  &.col-class { flex: 0 0 60px; font-family: inherit; }
  &.col-eye   { flex: 1; min-width: 0; }
}
.eye-bad  { color: #ffb0b0; }
.eye-good { color: #b6f0ff; }
</style>
