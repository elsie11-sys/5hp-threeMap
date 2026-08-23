<template>
  <div class="count-card">
    <div class="count-card-left">
      <div class="count-card-icon" :class="'icon-' + info.icon"></div>
      <div class="count-card-title">
        <div class="title-zh">{{ info.zh }}</div>
        <div class="title-en">{{ toUpper(info.en) }}</div>
      </div>
    </div>
    <div class="count-card-right">
      <div class="value">
        <mCountTo
          :startVal="0"
          :endVal="info.value"
          :decimals="info.decimals"
          :duration="2000"
          separator=""
          :autoplay="true"
        ></mCountTo>
      </div>
      <div class="unit">{{ info.unit }}</div>
    </div>
  </div>
</template>

<script setup>
import mCountTo from "@/components/mCountTo/index.js"
defineProps({
  info: {
    type: Object,
    default: () => ({
      icon: "school",
      zh: "全国中小学校总量",
      en: "Total Schools",
      value: 22,
      unit: "万所",
      decimals: 0,
    }),
  },
})
function toUpper(text) {
  return (text || "").toUpperCase()
}
</script>

<style lang="scss">
.count-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  // ✅ 原版简单样式：无背景框
  padding: 4px 6px;
  background: transparent;
  border: none;
  box-shadow: none;
  min-height: 50px;

  &-left {
    display: flex;
    align-items: center;
    min-width: 0;
  }
  &-right {
    display: flex;
    align-items: center;
    padding-left: 8px;
    .value {
      font-family: D-DIN;
      font-weight: bold;
      /* ✅ L3 - 关键数字(5 层级:24px,22-26 范围中位) */
      font-size: 24px;
      color: #ffffff;
      letter-spacing: 1px;
      margin-right: 6px;
      text-shadow: 0 0 10px rgba(255, 255, 255, 0.4);
      white-space: nowrap;
    }
    .unit {
      font-weight: 500;
      /* ✅ L5 - 单位(5 层级:12px) */
      font-size: 12px;
      color: #ffffff;
      padding-top: 8px;
      opacity: 0.6;
      white-space: nowrap;
    }
  }
  // ✅ 小图标（原版风格）
  &-icon {
    width: 32px;
    height: 32px;
    min-width: 32px;
    margin-right: 10px;
    background-repeat: no-repeat;
    background-position: center center;
    background-size: 100%;
    filter: drop-shadow(0 0 3px rgba(48, 220, 255, 0.5));

    &.icon-school   { background-image: url("~@/assets/images/icon-school.svg"); }
    &.icon-students { background-image: url("~@/assets/images/icon-students.svg"); }
    &.icon-myopia   { background-image: url("~@/assets/images/icon-myopia.svg"); }
    &.icon-tooth    { background-image: url("~@/assets/images/icon-tooth.svg"); }
    &.icon-heart    { background-image: url("~@/assets/images/icon-heart.svg"); }
    &.icon-scale    { background-image: url("~@/assets/images/icon-scale.svg"); }
    &.icon-spine    { background-image: url("~@/assets/images/icon-spine.svg"); }
  }
  &-title {
    min-width: 0;
    .title-zh {
      font-weight: bold;
      /* ✅ L4 - 副标题(5 层级:14px) */
      font-size: 14px;
      color: #ffffff;
      white-space: nowrap;
      letter-spacing: 0.5px;
    }
    .title-en {
      font-family: D-DIN, "DIN Alternate", "Helvetica Neue", sans-serif;
      font-weight: 600;
      /* ✅ L5 - 英文小字(5 层级:12px) */
      font-size: 12px;
      color: rgba(200, 230, 255, 0.78);
      padding-top: 3px;
      /* ✅ 允许换行,英文长文本不再被截断 */
      white-space: normal;
      line-height: 1.3;
      letter-spacing: 0.8px;
      text-transform: uppercase;
      word-break: break-word;
    }
  }
}
</style>
