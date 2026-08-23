<template>
  <div class="chart-box">
    <m-card :fill-parent="fillParent" title="优秀榜" :width="cardWidth" :height="cardHeight">
      <div class="eb-wrap" v-if="current">
        <!-- 左侧：头像 + 名字·班级 + 进度点（参考图 2） -->
        <div class="eb-left">
          <!-- ✅ 六边形盾形头像 + 两侧滚动线条（参考图） -->
          <div class="eb-shield-row">
            <!-- 左侧滚动线条 -->
            <div class="eb-side-lines eb-side-lines-left" :style="{ '--glow': current.glow }">
              <span class="eb-side-line" v-for="i in 3" :key="`l${i}`" :style="{ animationDelay: `${i * 0.4}s` }"></span>
            </div>

            <!-- 六边形盾形 + 卡通小孩 -->
            <div class="eb-shield" :style="{ '--glow': current.glow }">
              <svg class="eb-shield-svg" viewBox="0 0 100 120" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  <linearGradient :id="`shBg-${uid}`" x1="50" y1="0" x2="50" y2="120" gradientUnits="userSpaceOnUse">
                    <stop offset="0" :stop-color="current.glow" stop-opacity="0.32" />
                    <stop offset="1" stop-color="rgba(8,30,60,0.92)" />
                  </linearGradient>
                </defs>
                <!-- ✅ 六边形盾形(顶部/底部平边,左右尖角) -->
                <path
                  d="M50 4 L96 28 L96 78 L80 116 L20 116 L4 78 L4 28 Z"
                  :fill="`url(#shBg-${uid})`"
                  :stroke="current.glow"
                  stroke-width="1.6"
                  :style="{ filter: `drop-shadow(0 0 6px ${current.glow})` }"
                />
                <!-- ✅ 内部嵌入的卡通小孩 emoji -->
                <text
                  x="50"
                  y="78"
                  text-anchor="middle"
                  font-size="48"
                  :style="{ filter: `drop-shadow(0 0 4px ${current.glow})` }"
                >{{ current.gender === "female" ? "👧" : "👦" }}</text>
              </svg>
            </div>

            <!-- 右侧滚动线条 -->
            <div class="eb-side-lines eb-side-lines-right" :style="{ '--glow': current.glow }">
              <span class="eb-side-line" v-for="i in 3" :key="`r${i}`" :style="{ animationDelay: `${i * 0.4}s` }"></span>
            </div>
          </div>

          <!-- 名字 · 班级 合并到一行（参考图 2） -->
          <div class="eb-name" :style="{ textShadow: `0 0 4px ${current.glow}88` }">
            {{ current.name }}<span class="eb-name-sep">·</span>{{ current.cls }}
          </div>

          <!-- 6 个进度点 -->
          <div class="eb-dots">
            <span
              v-for="(_, i) in list"
              :key="i"
              class="eb-dot"
              :class="{ active: i === currentIndex }"
              :style="i === currentIndex ? { background: current.glow, boxShadow: `0 0 6px ${current.glow}` } : null"
              @click="goTo(i)"
            ></span>
          </div>
        </div>

        <!-- 右侧：3 列指标 × 两次观测（带切换动画，列名随 tab 切换） -->
        <div class="eb-right">
          <div class="eb-table" :key="`${currentIndex}-${tab}`">
            <div class="eb-th">
              <div class="eb-th-cell label"></div>
              <div class="eb-th-cell">{{ colHeaders[0] }}</div>
              <div class="eb-th-cell">{{ colHeaders[1] }}</div>
              <div class="eb-th-cell">{{ colHeaders[2] }}</div>
            </div>
            <div class="eb-tr" v-for="(row, i) in current.records" :key="`${currentIndex}-${i}`">
              <div class="eb-td label">{{ row.label }}</div>
              <div class="eb-td">
                <span class="eb-val" :style="row.improved ? { color: current.glow, textShadow: `0 0 5px ${current.glow}88` } : null">{{ row.l }}</span>
              </div>
              <div class="eb-td">
                <span class="eb-val" :style="row.improved ? { color: current.glow, textShadow: `0 0 5px ${current.glow}88` } : null">{{ row.r }}</span>
              </div>
              <div class="eb-td">
                <span class="eb-val emph" :style="row.improved ? { color: current.glow, textShadow: `0 0 5px ${current.glow}88` } : null">{{ row.both }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </m-card>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, getCurrentInstance } from "vue"
import mCard from "@/components/mCard/index.vue"

const props = defineProps({
  tab: { type: String, default: "vision" },
  school: { type: Object, default: () => ({}) },
  fillParent: { type: Boolean, default: false },
})

// ✅ SVG defs id 唯一化(避免多实例时 id 冲突)
const uid = ref("eb" + (getCurrentInstance()?.uid || Math.floor(Math.random() * 1e6)))

const cardWidth = computed(() => (props.fillParent ? "100%" : 420))
const cardHeight = computed(() => (props.fillParent ? "100%" : 275))

// ✅ 各 tab 的 3 列指标(随 tab 切换,保持各模块语义清晰)
const TAB_COLS = {
  vision: ["左眼",   "右眼",   "双眼"],
  oral:   ["龋齿数", "牙周",   "口腔综合"],
  mental: ["焦虑",   "抑郁",   "综合"],
  weight: ["身高cm", "体重kg", "BMI"],
  spine:  ["胸椎",   "腰椎",   "综合"],
}
const colHeaders = computed(() => TAB_COLS[props.tab] || TAB_COLS.vision)

// ✅ 基于 school+tab 派生 6 个优秀学生(每次切换展示一个)
const list = computed(() => {
  const seed = (props.school?.id || "school") + props.tab
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 100000
  const r = () => {
    h = (h * 9301 + 49297) % 233280
    return h / 233280
  }
  const surnames = ["林", "阙", "陈", "黄", "李", "王", "张", "吴", "徐", "杨", "赵", "周", "孙", "朱"]
  const givensF = ["琳", "清", "梓", "若", "雨", "欣", "佳", "思", "雅", "婧", "彤", "涵"]
  const givensM = ["俊", "豪", "泽", "宇", "轩", "辰", "睿", "哲", "博", "晨", "昊", "霖"]
  const classes = [
    "一年级一班", "一年级二班", "一年级三班",
    "二年级一班", "二年级二班", "二年级三班",
    "三年级一班", "三年级二班", "三年级三班",
    "四年级一班", "四年级二班", "四年级三班",
    "五年级一班", "五年级二班", "五年级三班",
    "六年级一班", "六年级二班", "六年级三班",
  ]
  const colors = ["#30DCFF", "#19FFC6", "#FFD86F", "#FF6B9D", "#5BB6FF", "#B370FF"]

  // 各 tab 的"两次观测"基线(第二个值普遍好于第一个 → 突出进步)
  const baseCfg = {
    vision: [[1.0, 1.0, 1.0], [1.5, 1.5, 1.5]], // 视力 1.0→1.5 进步
    oral: [[2, 1, 3], [0, 0, 0]], // 龋齿 3→0 改善
    mental: [[45, 48, 46], [30, 32, 31]], // 焦虑 45→30 改善
    weight: [[24, 26, 25], [21, 22, 21.5]], // BMI 24→21
    spine: [[6, 7, 7], [3, 3, 3]], // 角度 6°→3°
  }[props.tab] || [[1.0, 1.0, 1.0], [1.5, 1.5, 1.5]]

  const fmt = (v) => (Number.isInteger(v) ? v : +v.toFixed(2))

  // 生成 6 个学生
  return Array.from({ length: 6 }, (_, idx) => {
    const isFemale = r() < 0.5
    const surname = surnames[Math.floor(r() * surnames.length)]
    const given = isFemale
      ? givensF[Math.floor(r() * givensF.length)]
      : givensM[Math.floor(r() * givensM.length)]
    const cls = classes[Math.floor(r() * classes.length)]
    const color = colors[idx % colors.length]

    // 在基线附近小幅随机
    const jitter = (v) => v * (0.85 + r() * 0.3)
    const b0 = baseCfg[0].map(jitter)
    const b1 = baseCfg[1].map(jitter)

    return {
      name: surname + given,
      gender: isFemale ? "female" : "male",
      cls,
      glow: color,
      records: [
        { label: "第一次", l: fmt(b0[0]), r: fmt(b0[1]), both: fmt(b0[2]), improved: false },
        { label: "第二次", l: fmt(b1[0]), r: fmt(b1[1]), both: fmt(b1[2]), improved: true },
      ],
    }
  })
})

// ✅ 当前展示的学生索引
const currentIndex = ref(0)
const current = computed(() => list.value[currentIndex.value])

// ✅ 定时切换 + 手动点击
let timer = null
function startAuto() {
  stopAuto()
  timer = setInterval(() => {
    currentIndex.value = (currentIndex.value + 1) % list.value.length
  }, 3000) // 3 秒切换一次
}
function stopAuto() {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}
function goTo(i) {
  currentIndex.value = i
  // 手动点击后重启定时器,避免立即被自动跳走
  startAuto()
}

onMounted(startAuto)
onBeforeUnmount(stopAuto)

// tab 切换时重置索引并重启定时器
watch(() => props.tab, () => {
  currentIndex.value = 0
  startAuto()
})
// school 切换时也重启
watch(() => props.school?.id, () => {
  currentIndex.value = 0
  startAuto()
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

.eb-wrap {
  display: flex;
  align-items: stretch;
  gap: 10px;
  height: 100%;
  padding: 8px 10px;
  box-sizing: border-box;
}

/* ===== 左侧:头像 + 名字·班级 + 进度点(参考图 2 的竖向布局) ===== */
.eb-left {
  flex: 0 0 150px;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 10px 4px 8px;
  gap: 8px;
  position: relative;
  background: linear-gradient(180deg, rgba(8, 30, 60, 0.4), rgba(4, 16, 32, 0.6));
  border: 1px solid rgba(48, 220, 255, 0.25);
  border-radius: 6px;
  box-shadow: 0 0 14px rgba(48, 220, 255, 0.12), inset 0 0 12px rgba(48, 220, 255, 0.08);
  overflow: hidden;
  justify-content: center;
}

/* ✅ 头像行：左线条 + 盾形 + 右线条(水平居中) */
.eb-shield-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  flex-shrink: 0;
}

/* 六边形盾形 */
.eb-shield {
  width: 60px;
  height: 70px;
  position: relative;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  filter: drop-shadow(0 0 6px var(--glow, #30DCFF));
}
.eb-shield-svg {
  width: 100%;
  height: 100%;
  display: block;
  transition: filter 0.6s ease;
}

/* ✅ 两侧滚动线条:水平排列的短横线,带循环滚动动画 */
.eb-side-lines {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 5px;
  width: 18px;
  flex-shrink: 0;
  overflow: hidden;
}
.eb-side-line {
  display: block;
  width: 100%;
  height: 2px;
  background: linear-gradient(90deg, transparent, var(--glow, #30DCFF) 50%, transparent);
  box-shadow: 0 0 4px var(--glow, #30DCFF);
  border-radius: 2px;
  animation: ebLineScroll 1.6s linear infinite;
  transform-origin: center;
}
.eb-side-lines-left .eb-side-line {
  animation-name: ebLineScrollLeft;
}
.eb-side-lines-right .eb-side-line {
  animation-name: ebLineScrollRight;
}

/* ✅ 滚动动画:从中心向两端"流出"再回来 */
@keyframes ebLineScrollLeft {
  0%   { transform: scaleX(0.2); opacity: 0.2; }
  50%  { transform: scaleX(1);   opacity: 1; }
  100% { transform: scaleX(0.2); opacity: 0.2; }
}
@keyframes ebLineScrollRight {
  0%   { transform: scaleX(0.2); opacity: 0.2; }
  50%  { transform: scaleX(1);   opacity: 1; }
  100% { transform: scaleX(0.2); opacity: 0.2; }
}

/* ✅ 名字 · 班级：合并到一行(参考图 2 "王欣怡·四年级三班") */
.eb-name {
  font-size: 15px;
  font-weight: 700;
  color: #fff;
  letter-spacing: 0.5px;
  line-height: 1.3;
  white-space: nowrap;
  text-align: center;
  transition: text-shadow 0.6s ease;
  .eb-name-sep {
    margin: 0 4px;
    color: rgba(200, 230, 255, 0.65);
    font-weight: 500;
  }
}

/* 进度点(参考图 2 底部 6 个圆点) */
.eb-dots {
  display: flex;
  gap: 5px;
  flex-shrink: 0;
  z-index: 2;
}
.eb-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgba(120, 180, 235, 0.3);
  cursor: pointer;
  transition: background 0.3s ease, box-shadow 0.3s ease, transform 0.3s ease;
  &:hover { transform: scale(1.3); }
  &.active { background: #30DCFF; box-shadow: 0 0 6px #30DCFF; }
}

/* ===== 右侧:表格 ===== */
.eb-right {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  padding: 4px;
}
.eb-table {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 6px;
  animation: ebSlideIn 0.5s cubic-bezier(0.2, 0.9, 0.3, 1.2);
}
@keyframes ebSlideIn {
  from { opacity: 0; transform: translateX(12px) scale(0.96); }
  to   { opacity: 1; transform: translateX(0)    scale(1); }
}
.eb-th, .eb-tr {
  display: grid;
  grid-template-columns: 0.9fr 1fr 1fr 1fr;
  align-items: center;
  gap: 4px;
  animation: ebFadeIn 0.5s ease;
}
.eb-th {
  font-size: 14px;
  color: rgba(200, 230, 255, 0.7);
  letter-spacing: 1px;
  padding-bottom: 2px;
  border-bottom: 1px solid rgba(120, 180, 235, 0.2);
  .eb-th-cell { text-align: center; }
  .eb-th-cell.label { visibility: hidden; }
}
.eb-tr {
  padding: 6px 4px;
  background: linear-gradient(90deg, rgba(8, 30, 60, 0.55), rgba(4, 16, 32, 0.4));
  border: 1px solid rgba(48, 220, 255, 0.15);
  border-radius: 4px;
  position: relative;
  animation-delay: 0.05s;
}
@keyframes ebFadeIn {
  from { opacity: 0; transform: translateY(4px); }
  to   { opacity: 1; transform: translateY(0); }
}
.eb-td {
  text-align: center;
  font-family: "DIN Alternate", "D-DIN", sans-serif;
  font-size: 13px;
  font-weight: 700;
  color: #fff;
  text-shadow: 0 0 4px rgba(48, 220, 255, 0.4);
  transition: color 0.4s ease, text-shadow 0.4s ease;

  &.label {
    color: rgba(200, 230, 255, 0.85);
    font-size: 13px;
    font-weight: 500;
    font-family: "PingFangSc", "Microsoft YaHei", sans-serif;
    text-shadow: none;
  }
  .eb-val.emph { color: #5BB6FF; text-shadow: 0 0 5px rgba(91, 182, 255, 0.5); }
}
</style>
