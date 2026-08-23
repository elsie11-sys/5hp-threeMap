<template>
  <div class="chart-box">
    <m-card :fill-parent="fillParent" :title="current.title" :width="cardWidth" :height="cardHeight">
      <div class="pie-chat-wrap">
        <!-- 饼图区域：固定占60% -->
        <div class="pie-chat">
          <m-pie
            ref="pie"
            :data="pieData"
            :delay="3000"
            :colors="pieColor"
            :opacity="0.85"
            class="pieCanvas"
          >
            <template #default="slotProps">
              <div class="pieCanvas-content">
                <div class="pieCanvas-content-value">
                  <mCountTo
                    :startVal="0"
                    :endVal="slotProps.data.value"
                    :decimals="1"
                    :duration="1000"
                    :autoplay="true"
                  />
                  <span class="percent-sign">%</span>
                </div>
                <div class="pieCanvas-content-name">
                  {{ slotProps.data.name }}
                </div>
              </div>
            </template>
          </m-pie>
          <!-- 底部立体底座装饰 -->
          <div class="pie-base"></div>
        </div>

        <!-- 图例区域：自动占剩余40% -->
        <div class="pie-legend">
          <div
            v-for="(item, index) in pieData"
            :key="`${tab}-${index}`"
            class="pie-legend-item"
          >
            <div
              class="icon"
              :style="{ borderColor: pieColor[index] }"
            ></div>
            <div class="name">{{ item.name }}</div>
            <div class="value">
              {{ item.value }}<span class="unit">%</span>
            </div>
          </div>
        </div>
      </div>
    </m-card>
  </div>
</template>

<script setup>
import { ref, computed } from "vue"
import mCard from "@/components/mCard/index.vue"
import mPie from "@/components/mPie/index.vue"
import mCountTo from "@/components/mCountTo/index.js"

const props = defineProps({
  tab: { type: String, default: "vision" },
  fillParent: { type: Boolean, default: false },
})

const cardWidth = computed(() => props.fillParent ? "100%" : 420)
const cardHeight = computed(() => props.fillParent ? "100%" : 275)
const pie = ref(null)

// ✅ 5 个 tab 对应的饼图数据
const tabData = {
  vision: {
    title: "视力人群分档",
    data: [
      { name: "正常视力", value: 46.4 },
      { name: "低度视力", value: 30.8 },
      { name: "中度视力", value: 17.5 },
      { name: "高度视力", value: 5.3 },
    ],
    colors: ["#5FE0A0", "#F5C842", "#F0883E", "#E85D5D"],
  },
  oral: {
    title: "龋齿严重程度分档",
    data: [
      { name: "正常", value: 42.8 },
      { name: "轻度", value: 28.4 },
      { name: "中度", value: 18.6 },
      { name: "重度", value: 10.2 },
    ],
    colors: ["#5FE0A0", "#F5C842", "#F0883E", "#E85D5D"],
  },
  mental: {
    title: "心理问题严重度分档",
    data: [
      { name: "正常", value: 62.4 },
      { name: "轻度", value: 22.8 },
      { name: "中度", value: 10.5 },
      { name: "重度", value: 4.3 },
    ],
    colors: ["#5FE0A0", "#F5C842", "#F0883E", "#E85D5D"],
  },
  weight: {
    title: "BMI 分档",
    data: [
      { name: "正常", value: 68.5 },
      { name: "偏瘦", value: 16.8 },
      { name: "超重", value: 10.2 },
      { name: "肥胖", value: 4.5 },
    ],
    colors: ["#5FE0A0", "#5BB6FF", "#F0883E", "#E85D5D"],
  },
  spine: {
    title: "脊柱弯曲程度分档",
    data: [
      { name: "正常", value: 82.6 },
      { name: "轻度", value: 11.4 },
      { name: "中度", value: 4.5 },
      { name: "重度", value: 1.5 },
    ],
    colors: ["#5FE0A0", "#F5C842", "#F0883E", "#E85D5D"],
  },
}

const current = computed(() => tabData[props.tab] || tabData.vision)
const pieData = computed(() => current.value.data)
const pieColor = computed(() => current.value.colors)
</script>

<style lang="scss" scoped>
.chart-box {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.pie-chat-wrap {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
}

// ========== 饼图区域：精确占60% ==========
.pie-chat {
  pointer-events: all;
  position: relative;
  width: 60%;
  height: 100%;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;

  .pieCanvas {
    width: 90%;
    height: 80%;
    pointer-events: all;
    transform: perspective(600px) rotateX(18deg);
  }

  // 底部椭圆光晕底座
  .pie-base {
    position: absolute;
    bottom: 10%;
    left: 50%;
    transform: translateX(-50%);
    width: 70%;
    height: 16px;
    border-radius: 50%;
    background: radial-gradient(
      ellipse at center,
      rgba(100, 180, 255, 0.3) 0%,
      rgba(100, 180, 255, 0.1) 50%,
      transparent 70%
    );
    box-shadow: 0 0 15px rgba(100, 180, 255, 0.2);
    pointer-events: none;
  }

  .pieCanvas-content {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    color: #fff;
    // 反向补偿透视，保持文字平整可读
    transform: perspective(600px) rotateX(-18deg);

    &-value {
      font-size: 27px;
      font-weight: bold;
      font-family: D-DIN, DIN, sans-serif;
      color: #ffffff;
      line-height: 1.2;
      // 纯白文字阴影，无彩色光晕
      text-shadow: 0 0 6px rgba(255, 255, 255, 0.3);

      .percent-sign {
        font-size: 15px;
        font-weight: 400;
        opacity: 0.8;
        margin-left: 1px;
      }
    }

    &-name {
      margin-top: 2px;
      font-size: 15px;
      color: rgba(230, 247, 255, 0.85);
      text-align: center;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 85%;
    }
  }
}

// ========== 图例区域：自动占剩余40% ==========
.pie-legend {
  flex: 1;
  min-width: 0;
  height: 65%;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 0 20px 0 4px;

  &-item {
    display: flex;
    align-items: center;
    gap: 10px;

    // 空心圆环图标（颜色跟随数据）
    .icon {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      border: 2px solid #17e6c3;
      box-sizing: border-box;
      flex-shrink: 0;
    }

    .name {
      font-weight: 400;
      font-size: 12px;            /* 名字稍小 */
      color: rgba(230, 247, 255, 0.9);
      /* ✅ 按内容宽度,不被 flex 压缩 → 字体完整显示 */
      flex: 0 0 auto;
      white-space: nowrap;
      overflow: visible;
    }

    .value {
      display: flex;
      align-items: baseline;
      font-weight: bold;
      color: #ffffff;
      font-family: D-DIN, DIN, sans-serif;
      font-size: 26px;            /* 数字字号加大，参考图风格 */
      letter-spacing: 0.3px;
      min-width: 64px;            /* 同步放大,避免数字被挤 */
      text-align: right;
      justify-content: flex-end;
      flex: 0 0 auto;             /* ✅ 按内容宽度,不被压缩 → 数字完整显示 */

      .unit {
        font-family: D-DIN, DIN, sans-serif;
        font-weight: 400;
        font-size: 13px;
        color: rgba(255, 255, 255, 0.4);
        margin-left: 2px;
      }
    }
  }
}
</style>