<template>
  <div class="region-map">
    <canvas ref="canvasRef" class="region-map-canvas"></canvas>
  </div>
</template>

<script setup>
import { onMounted, onBeforeUnmount, ref, shallowRef } from "vue"
import { RegionWorld } from "./regionMap.js"
import { RegionAssets } from "./regionAssets.js"
import emitter from "@/utils/emitter"
import gsap from "gsap"

const props = defineProps({
  cfg: { type: Object, required: true },
})
const emit = defineEmits(["playComplete", "featureClick", "ready"])

const canvasRef = ref(null)
const worldRef = shallowRef(null)
const assetsRef = shallowRef(null)
let loadToken = 0

onMounted(() => {
  const token = ++loadToken
  const assets = new RegionAssets()
  assetsRef.value = assets
  assets.instance.on("onLoad", () => {
    if (token !== loadToken) return
    console.log("[regionMap] RegionAssets loaded, init world...")
    initWorld(assets)
  })
})

onBeforeUnmount(() => {
  loadToken++
  destroyWorld()
  if (canvasRef.value) {
    try { canvasRef.value.__mini3d_destroyed = true } catch (e) {}
  }
})

function destroyWorld() {
  if (worldRef.value) {
    try { worldRef.value.destroy() } catch (e) { console.warn("[RegionMap] destroy:", e) }
    worldRef.value = null
  }
  if (canvasRef.value) {
    try { canvasRef.value.destroy?.() } catch (e) {}
    canvasRef.value = null
  }
}

function initWorld(assets) {
  if (!canvasRef.value) {
    console.error("[RegionMap] canvas 元素不存在")
    return
  }
  const cfg = {
    ...props.cfg,
    assets,
    onFeatureClick: (payload) => emit("featureClick", payload),
  }
  try {
    console.log("[regionMap] cfg =", { level: cfg.level, center: cfg.center, scale: cfg.projectionScale, camDist: cfg.cameraDistance, features: cfg.geoJson?.features?.length })
    worldRef.value = new RegionWorld(canvasRef.value, cfg)
    console.log("[regionMap] RegionWorld 初始化完成,canvas size =", canvasRef.value.offsetWidth, "x", canvasRef.value.offsetHeight)
    emit("ready", worldRef.value)
  } catch (e) {
    console.error("[RegionMap] 初始化失败:", e)
  }
}

function play() {
  if (!worldRef.value) return
  if (worldRef.value.time?.resume) worldRef.value.time.resume()
  if (worldRef.value.animateTl) {
    worldRef.value.animateTl.timeScale(1)
    worldRef.value.animateTl.play()
  }
}
defineExpose({ world: worldRef, play })
</script>

<style lang="scss" scoped>
/* 严格照搬 E:\ThreeProject\src\views\gdMap\map.vue 样式结构
   只保留容器: position absolute + 充满父容器 + canvas 绝对定位 */
.region-map {
  position: absolute;
  inset: 0;
  z-index: 1;
  background-color: #000;
  pointer-events: auto;
}
.region-map-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  z-index: 2;
}
</style>

<!-- 非 scoped 样式:Label3d 动态创建的 DOM 元素不带 scoped 属性,必须用全局样式 -->
<style lang="scss">
.region-map {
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
      &:after, &:before {
        display: block; content: ""; position: absolute; top: 0;
        width: 15px; height: 15px; border-top: 1px solid #4b87a6;
      }
      &:before { left: 0; border-left: 1px solid #4b87a6; }
      &:after { right: 0; border-right: 1px solid #4b87a6; }
      &-inner {
        &:after, &:before {
          display: block; content: ""; position: absolute; bottom: 0;
          width: 15px; height: 15px; border-bottom: 1px solid #4b87a6;
        }
        &:before { left: 0; border-left: 1px solid #4b87a6; }
        &:after { right: 0; border-right: 1px solid #4b87a6; }
      }
    }
    &-line {
      position: absolute; top: 7px; right: 12px; display: flex;
      .line { width: 5px; height: 2px; margin-right: 5px; background: #17e5c3; }
    }
    &-content {
      .content-item {
        display: flex; height: 28px; line-height: 28px;
        background: rgba(35, 47, 58, 0.6); margin-bottom: 5px;
        .label { width: 60px; padding-left: 10px; }
        .value { color: #ffffff; }
      }
    }
  }

  /* ✅ 城市小标签:浅蓝灰字 + 小点位 (取代参考项目的大圆角矩形,更简洁) */
  .city-mini-label {
    pointer-events: none;
    user-select: none;
    &-wrap {
      display: flex;
      align-items: center;
      gap: 5px;
      padding: 3px 7px;
      transform: translate(0, 0);
      opacity: 1;
    }
    .city-mini-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #5edcff;
      box-shadow: 0 0 6px #5edcff, 0 0 10px rgba(94, 220, 255, 0.5);
      flex-shrink: 0;
    }
    .city-mini-name {
      color: #b8e0ff;
      font-size: 12px;
      font-weight: 500;
      letter-spacing: 0.5px;
      text-shadow: 0 0 6px rgba(11, 196, 233, 0.6);
      white-space: nowrap;
    }
  }

  .china-label {
    color: #fff; font-size: 12px; will-change: transform;
    .other-label {
      display: flex; align-items: center; padding: 5px;
      border-radius: 4px; background: rgba(0, 0, 0, 0.6); will-change: transform;
    }
    .province-hover-name {
      display: flex; align-items: center; justify-content: center;
      transform: translate(-50%, -50%); font-size: 22px; font-weight: 700;
      color: #fff !important; background: transparent !important;
      padding: 0 !important; border: none !important; border-radius: 0 !important;
      box-shadow: none !important;
      text-shadow: 0 0 6px rgba(0, 0, 0, 0.95), 0 0 14px rgba(0, 0, 0, 0.85), 0 1px 3px rgba(0, 0, 0, 0.9);
      white-space: nowrap; letter-spacing: 2px; pointer-events: none; line-height: 1;
    }
    &.blur { filter: blur(2px); opacity: 0.5; }
    .label-icon { display: block; width: 20px; height: 20px; margin: 0 10px 0 0; }
  }

  .map-label {
    padding: 5px; color: #fff; will-change: transform;
    font-size: 36px; font-weight: bold; letter-spacing: 4.5px;
    -webkit-box-reflect: below 0 -webkit-linear-gradient(transparent, transparent 20%, rgba(255, 255, 255, 0.3));
    .other-label { display: flex; flex-direction: column; }
    span {
      font-size: 46px;
      &:last-child { font-size: 12px; font-weight: normal; letter-spacing: 0px; color: #a7d5ef; }
    }
  }

  .decoration-label { .label-icon { display: block; width: 40px; height: 40px; } }

  /* ✅ 严格照搬 E 盘 map.vue .provinces-label — 大光柱顶部"数字 + 城市名 + 排名"标签 */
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
      span { display: block; }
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

  /* ✅ 严格照搬参考项目 .other-label: 起始隐藏,GSAP 渐入 */
  .other-label {
    transform: translateY(200%);
    opacity: 0;
    background: none;
    will-change: transform;
  }
}
</style>
