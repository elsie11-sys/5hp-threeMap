<template>
  <div class="map">
    <canvas id="canvasMap"></canvas>
  </div>
</template>

<script setup>
import { onMounted, shallowRef, onBeforeUnmount } from "vue";
import { World } from "./World.js";
import emitter from "@/utils/emitter";

const canvasMap = shallowRef(null);

onMounted(() => {
  emitter.$on("loadMap", loadMap);
});

onBeforeUnmount(() => {
  if (canvasMap.value) {
    try {
      canvasMap.value.destroy();
    } catch (e) {
      console.warn("[provinceMap] 销毁地图实例时发生异常:", e);
    }
    canvasMap.value = null;
  }
  emitter.$off("loadMap", loadMap);
});

/**
 * 省级下钻地图加载
 * payload: { assets, mapGeoJson, mapCfg, mapName, mapEnName, provinceData }
 */
function loadMap(payload) {
  // ✅ 销毁旧 World 实例(省级 → 市级 → 区级 → 校级 跨路由时复用同一个 component)
  //    同时把失效的 canvas DOM 节点替换掉,避免 forceContextLoss 后
  //    new WebGLRenderer 复用失效 context 触发 "Context Lost"
  if (canvasMap.value) {
    try { canvasMap.value.destroy(); } catch (e) {
      console.warn("[provinceMap] 销毁旧地图实例:", e.message);
    }
    canvasMap.value = null;
    const oldEl = document.getElementById("canvasMap");
    if (oldEl && oldEl.parentNode) {
      const newEl = document.createElement("canvas");
      newEl.id = "canvasMap";
      oldEl.parentNode.replaceChild(newEl, oldEl);
    }
  }

  const el = document.getElementById("canvasMap");
  if (!el) {
    console.error("[provinceMap] 未找到 canvas#canvasMap 元素");
    return;
  }

  // (旧版销毁逻辑已合并到 loadMap 入口)

  const rawGeoJson = payload?.mapGeoJson;
  const mapGeoJson = rawGeoJson?.default || rawGeoJson;

  if (!mapGeoJson) {
    console.warn("[provinceMap] 缺少 mapGeoJson 数据");
    return;
  }

  const mapCfg = payload.mapCfg || {};
  const mapName = payload.mapName || "广东省";
  const mapNameCN = payload.mapNameCN || mapName;
  const mapEnName = payload.mapEnName || "GUANGDONG PROVINCE";
  const provinceData = payload.provinceData || [];

  console.log(
    `[provinceMap] 初始化省级地图: ${mapName} (${mapNameCN})，GeoJSON features: ${mapGeoJson.features?.length || 0}，城市数据: ${provinceData.length} 条`
  );

  const worldOptions = {
    assets: payload.assets,
    mapGeoJson: mapGeoJson,
    chinaGeoJson: payload.chinaGeoJson || null,
    parentGeoJson: payload.parentGeoJson || null,
    districtDivisions: payload.districtDivisions || null,
    mapCfg,
    mapName,
    mapNameCN,
    mapEnName,
    provinceData,
  };

  canvasMap.value = new World(el, worldOptions);
  canvasMap.value.time.pause();
}

async function play() {
  if (!canvasMap.value) {
    console.warn("[provinceMap] 地图实例尚未初始化，play() 被忽略");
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
  getWorld: () => canvasMap.value,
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
  background-color: #000;

  .info-point {
    background: rgba(0, 0, 0, 0.5);
    color: #a3dcde;
    font-size: 14px;
    width: 170px;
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
        }
        .value {
          color: #ffffff;
        }
      }
    }
  }

  .provinces-label {
    &-wrap {
      // ✅ 用户需求(县区级看板):去掉黑色大底+圆角+固定尺寸,改成简洁小标签
      // 初始 transform = translate(-50%, 200%) 屏幕下方,GSAP 动画到 translate(-50%, -120%) 学校上方
      transform: translate(-50%, 200%);
      opacity: 0;
      display: inline-flex;
      align-items: center;
      padding: 4px 10px;
      border-radius: 3px;
      background: rgba(48, 220, 255, 0.18);
      border: 1px solid rgba(48, 220, 255, 0.45);
      box-shadow: 0 0 8px rgba(48, 220, 255, 0.2);
      white-space: nowrap;
    }

    .school-name {
      color: #ffffff;
      font-size: 13px;
      font-weight: 500;
      letter-spacing: 0.5px;
      text-shadow: 0 0 4px rgba(0, 0, 0, 0.85);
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
    padding: 5px 5px 12px;
    color: #fff;
    will-change: transform;
    font-size: 36px;
    font-weight: bold;
    letter-spacing: 4.5px;
    text-align: center;
    line-height: 1;
    /* ✅ 倒映（图2 效果） */
    -webkit-box-reflect: below -4px -webkit-linear-gradient(
      transparent 0%,
      transparent 30%,
      rgba(48, 220, 255, 0.18) 60%,
      rgba(48, 220, 255, 0.05) 85%,
      transparent 100%
    );
    text-shadow:
      0 0 10px rgba(48, 220, 255, 0.55),
      0 0 22px rgba(48, 220, 255, 0.3);

    .other-label {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
    }

    /* ✅ 中文大字：图2 效果 — 纯白色 */
    span {
      &:first-child {
        font-size: 38px;
        font-weight: 800;
        letter-spacing: 6px;
        color: #ffffff;
      }
      /* ✅ 全英文小字 */
      &:last-child {
        font-size: 12px;
        font-weight: 600;
        letter-spacing: 2px;
        color: #a7d5ef;
        text-transform: uppercase;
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
