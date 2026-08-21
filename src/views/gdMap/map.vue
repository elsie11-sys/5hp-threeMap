<template>
  <div class="map">
    <canvas id="canvasMap"></canvas>
  </div>
</template>

<script setup>
import { onMounted, shallowRef, onBeforeUnmount } from "vue";
import { World } from "./map.js";
import emitter from "@/utils/emitter";

const canvasMap = shallowRef(null);

onMounted(() => {
  emitter.$on("loadMap", loadMap);
});

onBeforeUnmount(() => {
  canvasMap.value && canvasMap.value.destroy();
  emitter.$off("loadMap", loadMap);
});

function loadMap(assets) {
  try {
    canvasMap.value = new World(document.getElementById("canvasMap"), assets);
    canvasMap.value.time.pause();
  } catch (e) {
    console.error("[map.vue] loadMap 构造 World 失败:", e);
    canvasMap.value = null;
  }
}

async function play() {
  if (!canvasMap.value) {
    console.warn("[map.vue] play() 被调用但 canvasMap.value 为 null（loadMap 可能未完成或失败）");
    return;
  }
  canvasMap.value.time.resume();
  canvasMap.value.animateTl.timeScale(1);
  canvasMap.value.animateTl.play();
}

defineExpose({
  loadMap,
  play,
  canvasMap,
});
</script>

<style lang="scss">
/* ✅ 光柱顶部"数字 + 排名"标签 — 顶层作用域,确保 Label3D 插入的元素能命中 */
.bar-value-label {
  .bar-value-wrap {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px 4px 12px;
    background: rgba(0, 18, 40, 0.78);
    border: 1px solid rgba(48, 220, 255, 0.55);
    border-radius: 12px;
    box-shadow: 0 0 8px rgba(48, 220, 255, 0.4);
    white-space: nowrap;
    user-select: none;
    pointer-events: none;
    transform: translate(-50%, -100%);
  }
  .bar-value-text {
    color: #ffffff;
    font-size: 14px;
    font-weight: 700;
    font-family: "AlibabaPuHuiTi", sans-serif;
    text-shadow: 0 0 4px rgba(48, 220, 255, 0.5);
  }
  .bar-value-rank {
    display: flex;
    align-items: center;
    gap: 3px;
    padding: 1px 6px;
    background: rgba(48, 220, 255, 0.18);
    border-radius: 6px;
    border: 1px solid rgba(48, 220, 255, 0.4);
    .rank-name {
      color: rgba(255, 255, 255, 0.85);
      font-size: 10px;
      font-weight: 500;
    }
    .rank-num {
      color: #30dcff;
      font-size: 12px;
      font-weight: 700;
      text-shadow: 0 0 4px rgba(48, 220, 255, 0.6);
    }
  }
}

.map {
  position: absolute;
  z-index: 1;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  /* 全国总览恢复 world-dark.png 背景，canvas 透明让背景透出 */
  background: url("@/assets/texture/world-dark.png") center / cover no-repeat;
  background-color: #060e26;

  .info-point {
    background: rgba(0, 0, 0, 0.5);
    color: #a3dcde;
    font-size: 14px;
    width: 200px;        // ✅ 加宽 170→200,"宁夏回族自治区"等长名不再与百分比重叠
    min-width: 200px;    // 防止被内容撑开
    height: 106px;
    padding: 16px 12px 0;
    margin-bottom: 30px;
    will-change: transform;
    &-wrap {
      &:after,
      &:before {
        display: block;
        content: "";
        position: absolute;
        top: 0;
        width: 15px;
        height: 15px;
        border-top: 1px solid #4b87a6;
      }
      &:before {
        left: 0;
        border-left: 1px solid #4b87a6;
      }
      &:after {
        right: 0;
        border-right: 1px solid #4b87a6;
      }
      &-inner {
        &:after,
        &:before {
          display: block;
          content: "";
          position: absolute;
          bottom: 0;
          width: 15px;
          height: 15px;
          border-bottom: 1px solid #4b87a6;
        }
        &:before {
          left: 0;
          border-left: 1px solid #4b87a6;
        }
        &:after {
          right: 0;
          border-right: 1px solid #4b87a6;
        }
      }
    }

    &-line {
      position: absolute;
      top: 7px;
      right: 12px;
      display: flex;

      .line {
        width: 5px;
        height: 2px;
        margin-right: 5px;
        background: #17e5c3;
      }
    }

    &-content {
      .content-item {
        display: flex;
        height: 28px;
        line-height: 28px;
        background: rgba(35, 47, 58, 0.6);
        margin-bottom: 5px;

        .label {
          width: 60px;
          padding-left: 10px;
          flex-shrink: 0;     // ✅ 防止 label 被压缩
        }
        .value {
          color: #ffffff;
          flex: 1;            // ✅ value 占据剩余空间,长名也不会顶出右边界
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          text-align: right;
          padding-right: 8px;
        }
      }
    }
  }

  .provinces-label {
    &-wrap {
      transform: translate(50%, 200%);
      opacity: 0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0 18px;
      width: 200px;
      height: 53px;
      border-radius: 30px 30px 30px 0px;
      background: rgba(0, 0, 0, 0.4);
    }

    .number {
      color: #fff;
      font-size: 30px;
      font-weight: 700;

      .unit {
        color: #fff;
        font-size: 12px;
        font-weight: 400;
        opacity: 0.5;
        padding-left: 5px;
      }
    }

    .name {
      color: #fff;
      font-size: 16px;
      font-weight: 700;

      span {
        display: block;
      }
      .en {
        color: #fff;
        font-size: 10px;
        opacity: 0.5;
        font-weight: 700;
      }
    }

    .no {
      color: #7efbf6;
      text-shadow: 0 0 5px #7efbf6, 0 0 10px #7efbf6;
      font-size: 30px;
      font-weight: 700;
    }

    .yellow {
      .no {
        color: #fef99e !important;
        text-shadow: 0 0 5px #fef99e, 0 0 10px #fef99e !important;
      }
    }
  }

  .province-name-label,
  .region-name-label {
    .province-name-text,
    .region-name-text {
      color: #ffffff;
      font-size: 10px;
      font-weight: 400;
      letter-spacing: 0.3px;
      text-align: center;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9), 0 0 4px rgba(48, 220, 255, 0.3);
      white-space: nowrap;
      user-select: none;
    }
    .region-name-wrap {
      padding: 1px 6px;
      background: rgba(0, 30, 60, 0.3);
      border: 1px solid rgba(48, 220, 255, 0.2);
      border-radius: 2px;
      backdrop-filter: blur(1px);
      -webkit-backdrop-filter: blur(1px);
    }
  }

  .china-label {
    color: #fff;
    font-size: 12px;
    will-change: transform;

    .other-label {
      display: flex;
      align-items: center;
      padding: 5px;
      border-radius: 4px;
      background: rgba(0, 0, 0, 0.6);
      will-change: transform;
    }

    &.blur {
      filter: blur(2px);
      opacity: 0.5;
    }

    .label-icon {
      display: block;
      width: 20px;
      height: 20px;
      margin: 0 10px 0 0;
    }
  }

  .map-label {
    padding: 5px;
    color: #fff;
    will-change: transform;
    font-size: 36px;
    font-weight: bold;
    letter-spacing: 4.5px;
    -webkit-box-reflect: below 0 -webkit-linear-gradient(transparent, transparent 20%, rgba(255, 255, 255, 0.3));

    .other-label {
      display: flex;
      flex-direction: column;
    }

    span {
      font-size: 46px;

      &:last-child {
        font-size: 12px;
        font-weight: normal;
        letter-spacing: 0px;
        color: #a7d5ef;
      }
    }
  }

  .decoration-label {
    .label-icon {
      display: block;
      width: 40px;
      height: 40px;
    }
  }

  .other-label {
    transform: translateY(200%);
    opacity: 0;
    background: none;
    will-change: transform;
  }
}
</style>
