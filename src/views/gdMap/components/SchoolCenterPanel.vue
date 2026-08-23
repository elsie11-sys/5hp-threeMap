<template>
  <div class="scp-wrap">
    <!-- ✅ 标题行:学校名 + 学段标签 + 底部细线分隔(图参样式) -->
    <div class="scp-header">
      <div class="scp-title-bar">
        <span class="scp-title-tick"></span>
        <span class="scp-name">{{ shortSchoolName }}</span>
      </div>
      <span class="scp-tag">{{ schoolType }}</span>
    </div>

    <!-- ✅ 6 个统计卡(4 上 + 2 下)— 默认直接展示,不再 hover 触发 -->
    <div class="scp-body">
      <div class="scp-row scp-row-top">
        <div v-for="item in topItems" :key="item.key" class="scp-stat" :style="{ '--accent': item.color }">
          <div class="scp-stat-icon">
            <img :src="item.icon" :alt="item.label" />
          </div>
          <div class="scp-stat-info">
            <div class="scp-stat-num">
              <span class="num">{{ item.value }}</span>
              <span v-if="item.unit" class="unit">{{ item.unit }}</span>
            </div>
            <div class="scp-stat-label">{{ item.label }}</div>
          </div>
        </div>
      </div>
      <div class="scp-row scp-row-bottom">
        <div v-for="item in bottomItems" :key="item.key" class="scp-stat scp-stat-lg" :style="{ '--accent': item.color }">
          <div class="scp-stat-icon">
            <img :src="item.icon" :alt="item.label" />
          </div>
          <div class="scp-stat-info scp-stat-info-center">
            <div class="scp-stat-label">{{ item.label }}</div>
          </div>
          <div class="scp-stat-tail">
            <span class="num">{{ item.value }}</span>
            <span class="unit">{{ item.unit }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue"
import iconStudents from "@/assets/images/icon-students.svg"
import iconSchool from "@/assets/images/icon-school.svg"
import iconClass from "@/assets/images/icon-school.svg"
import iconMyopia from "@/assets/images/icon-myopia.svg"
import iconTeacher from "@/assets/images/icon-students.svg"
import iconDoctor from "@/assets/images/icon-students.svg"

const props = defineProps({
  school: { type: Object, default: () => ({}) },
  // ✅ 当前 tab 对应的健康指标(用于"近视率"等)
  metric: { type: Object, default: () => ({ value: 0, unit: "%" }) },
})

// ✅ 学段标签
const schoolType = computed(() => {
  const n = props.school?.name || ""
  if (n.includes("小学")) return "小学"
  if (n.includes("初中")) return "初中"
  if (n.includes("九年") || n.includes("一贯制")) return "九年一贯制"
  if (n.includes("高中")) return "高中"
  if (n.includes("中学")) return "中学"
  if (n.includes("大学")) return "大学"
  if (n.includes("幼儿园") || n.includes("学前")) return "幼儿园"
  return "学校"
})

// ✅ 去掉括号后缀的短学校名
const shortSchoolName = computed(() => {
  const n = props.school?.name || "学校"
  return n.replace(/（[^）]*）|\([^)]*\)/g, "").trim() || n
})

// ✅ 基于学校 id 派生稳定数据
const derived = computed(() => {
  const id = props.school?.id || "school"
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 100000
  const r = () => { h = (h * 9301 + 49297) % 233280; return h / 233280 }

  const students = props.school?.students || (800 + Math.floor(r() * 2000))
  const t = schoolType.value
  const grades =
    t === "小学" ? (4 + Math.floor(r() * 3)) :
    t === "初中" ? 3 :
    t === "高中" ? 3 :
    t === "九年一贯制" ? 9 :
    t === "幼儿园" ? (3 + Math.floor(r() * 3)) :
    t === "大学" ? 4 :
    6
  const classesPerGrade = t === "小学" || t === "初中" || t === "高中" ? (2 + Math.floor(r() * 4)) : 1
  const classes = grades * classesPerGrade
  const healthTeachers = Math.max(8, Math.round(students / 60))
  const doctors = t === "小学" ? (1 + Math.floor(r() * 2)) : (2 + Math.floor(r() * 2))
  // ✅ 第 4 张卡的"健康指标率"从外部 metric prop 读(跟着 tab 切换:近视率/龋齿率/心理问题检出率/超重肥胖率/脊柱弯曲异常率)
  const metricRate = props.metric?.value ?? (40 + Math.floor(r() * 20))
  // ✅ 指标的 name 字段(已去掉 regionName 前缀,如"近视率"/"龋齿率")
  const metricName = props.metric?.name ?? "近视率"

  return { students, classes, grades, healthTeachers, doctors, metricRate, metricName }
})

const topItems = computed(() => [
  { key: "students", label: "学生总数", value: derived.value.students, unit: "", color: "#30DCFF", icon: iconStudents },
  { key: "classes",  label: "班级总数", value: derived.value.classes,  unit: "", color: "#5BB6FF", icon: iconClass },
  { key: "grades",   label: "年级总数", value: derived.value.grades,   unit: "", color: "#19FFC6", icon: iconSchool },
  { key: "metric",   label: derived.value.metricName, value: derived.value.metricRate, unit: "%", color: "#FF6B9D", icon: iconMyopia },
])

const bottomItems = computed(() => [
  { key: "health", label: "健康教师", value: derived.value.healthTeachers, unit: "人", color: "#FFD86F", icon: iconTeacher },
  { key: "doctor", label: "校医",     value: derived.value.doctors,        unit: "人", color: "#B370FF", icon: iconDoctor },
])
</script>

<style lang="scss" scoped>
.scp-wrap {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 18px 24px 20px;
  box-sizing: border-box;
  /* ✅ 卡片背景:深蓝紫渐变 + 半透明,跟其他图表风格统一 */
  background: linear-gradient(180deg,
    rgba(8, 25, 55, 0.55) 0%,
    rgba(15, 35, 75, 0.4) 50%,
    rgba(8, 25, 55, 0.5) 100%);
  /* ✅ 用 inset box-shadow 模拟边框,不占 box 宽度,确保跟 m-card 对齐 */
  border-radius: 6px;
  box-shadow:
    inset 0 0 0 1px rgba(48, 220, 255, 0.28),
    inset 0 1px 0 rgba(48, 220, 255, 0.18),
    0 0 24px rgba(48, 220, 255, 0.08),
    inset 0 0 40px rgba(8, 20, 50, 0.3);
  backdrop-filter: blur(2px);
}
/* ✅ 角部装饰:左上 + 右上(科技感) */
.scp-wrap::before,
.scp-wrap::after {
  content: "";
  position: absolute;
  width: 18px;
  height: 18px;
  border: 2px solid #30DCFF;
  pointer-events: none;
  filter: drop-shadow(0 0 4px rgba(48, 220, 255, 0.6));
  z-index: 2;
}
.scp-wrap::before {
  top: -1px;
  left: -1px;
  border-right: none;
  border-bottom: none;
}
.scp-wrap::after {
  top: -1px;
  right: -1px;
  border-left: none;
  border-bottom: none;
}

/* ===== 标题行:学校名 + 学段标签(图参样式) ===== */
.scp-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  /* ✅ 去掉左右内边距,让标题行跟 scp-stat 卡片左右边界严格对齐热力矩阵 */
  padding: 4px 0 10px;
  flex: 0 0 auto;
  border-bottom: 1px solid rgba(48, 220, 255, 0.2);
  margin-bottom: 16px;
}
.scp-title-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.scp-title-tick {
  display: inline-block;
  width: 3px;
  height: 16px;
  background: linear-gradient(180deg, #30DCFF 0%, rgba(48, 220, 255, 0.2) 100%);
  border-radius: 1.5px;
  box-shadow: 0 0 6px rgba(48, 220, 255, 0.6);
  flex-shrink: 0;
}
.scp-name {
  font-size: 17px;
  font-weight: 700;
  color: #fff;
  letter-spacing: 1px;
  text-shadow: 0 0 6px rgba(48, 220, 255, 0.5);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.scp-tag {
  display: inline-block;
  padding: 2px 10px;
  font-size: 12px;
  color: rgba(48, 220, 255, 1);
  border: 1px solid rgba(48, 220, 255, 0.6);
  border-radius: 3px;
  background: rgba(48, 220, 255, 0.08);
  letter-spacing: 1px;
  flex-shrink: 0;
}

/* ===== 解锁后 6 个统计卡 ===== */
.scp-body {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 4px;
  box-sizing: border-box;
}
.scp-row {
  display: flex;
  gap: 8px;
  min-height: 0;
}
.scp-row-top {
  flex: 1 1 0;   /* 4 卡均分容器高度上半部分 */
}
.scp-row-bottom {
  flex: 1 1 0;   /* 2 卡均分容器高度下半部分 */
}

.scp-stat {
  position: relative;
  flex: 1 1 0;  /* 行内均分宽度 */
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: linear-gradient(135deg, rgba(20, 60, 110, 0.45) 0%, rgba(8, 26, 56, 0.7) 100%);
  border: 1px solid rgba(48, 220, 255, 0.25);
  border-radius: 4px;
  box-shadow: inset 0 1px 0 rgba(48, 220, 255, 0.12), 0 0 10px rgba(48, 220, 255, 0.05);
  overflow: hidden;
  min-width: 0;

  &::before {
    content: "";
    position: absolute;
    left: 0; top: 0;
    width: 3px; height: 100%;
    background: linear-gradient(180deg, var(--accent, #30DCFF) 0%, rgba(48, 220, 255, 0.1) 100%);
    border-radius: 2px 0 0 2px;
  }
}
.scp-stat-icon {
  flex: 0 0 32px;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(48, 220, 255, 0.08);
  border: 1px solid rgba(48, 220, 255, 0.3);
  border-radius: 4px;
  img {
    width: 20px;
    height: 20px;
    object-fit: contain;
  }
}
.scp-stat-info {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.scp-stat-num {
  display: flex;
  align-items: baseline;
  gap: 2px;
  font-family: "D-DIN", "DIN Alternate", sans-serif;
  color: #fff;
  text-shadow: 0 0 8px var(--accent, rgba(48, 220, 255, 0.5));
  white-space: nowrap;
  overflow: hidden;
  .num { font-size: 22px; font-weight: 700; letter-spacing: 0.3px; line-height: 1.1; }
  .unit { font-size: 11px; opacity: 0.85; color: var(--accent, rgba(48, 220, 255, 0.95)); }
}
.scp-stat-label {
  font-size: 11px;
  color: rgba(200, 225, 255, 0.72);
  letter-spacing: 0.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.scp-stat-lg {
  .scp-stat-info-center {
    flex: 1 1 auto;
    align-items: flex-start;
    justify-content: center;
  }
  .scp-stat-tail {
    display: flex;
    align-items: baseline;
    gap: 2px;
    font-family: "D-DIN", "DIN Alternate", sans-serif;
    color: #fff;
    text-shadow: 0 0 8px var(--accent, rgba(48, 220, 255, 0.5));
    flex-shrink: 0;
    margin-left: auto;
    .num { font-size: 26px; font-weight: 700; letter-spacing: 0.5px; }
    .unit { font-size: 14px; opacity: 0.85; color: var(--accent, rgba(48, 220, 255, 0.95)); margin-left: 2px; }
  }
}

/* ===== 锁定态:中央"悬停查看学校详细数据"提示卡(图参默认态) ===== */
.scp-locked {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 20px;
}
.scp-locked-card {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 12px 28px;
  background: linear-gradient(135deg, rgba(20, 60, 110, 0.35) 0%, rgba(8, 26, 56, 0.55) 100%);
  border: 1px dashed rgba(48, 220, 255, 0.5);
  border-radius: 4px;
  box-shadow: 0 0 14px rgba(48, 220, 255, 0.15);
  animation: scpHintFloat 3s ease-in-out infinite;
  cursor: pointer;
  user-select: none;
  transition: all 0.25s ease;
  &:hover {
    background: linear-gradient(135deg, rgba(30, 80, 140, 0.5) 0%, rgba(10, 35, 70, 0.7) 100%);
    border-color: rgba(48, 220, 255, 0.8);
    box-shadow: 0 0 22px rgba(48, 220, 255, 0.35);
  }
}
@keyframes scpHintFloat {
  0%, 100% { box-shadow: 0 0 14px rgba(48, 220, 255, 0.15); transform: translateY(0); }
  50%      { box-shadow: 0 0 22px rgba(48, 220, 255, 0.35); transform: translateY(-2px); }
}
.scp-locked-icon {
  width: 26px;
  height: 26px;
  display: flex;
  align-items: center;
  justify-content: center;
  svg { width: 26px; height: 26px; }
}
.scp-locked-text {
  font-size: 16px;
  color: rgba(220, 240, 255, 0.95);
  letter-spacing: 2px;
  text-shadow: 0 0 6px rgba(48, 220, 255, 0.5);
}

/* ===== 过渡 ===== */
.scp-fade-enter-active, .scp-fade-leave-active {
  transition: opacity 0.3s ease, transform 0.3s ease;
}
.scp-fade-enter-from, .scp-fade-leave-to {
  opacity: 0;
  transform: translateY(6px);
}
</style>
