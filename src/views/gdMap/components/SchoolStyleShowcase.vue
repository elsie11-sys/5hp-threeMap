<template>
  <div class="chart-box">
    <m-card title="驻校风采展示" :width="cardWidth" :height="cardHeight">
      <div class="video-wrap">
        <div class="video-frame">
          <i class="corner tl"></i><i class="corner tr"></i>
          <i class="corner bl"></i><i class="corner br"></i>

          <!-- 视频展示模式 -->
          <video
            v-show="displayMode === 'video'"
            ref="videoRef"
            class="video"
            :class="{ 'is-loading': videoLoading, 'is-paused': isPaused }"
            :src="currentVideo"
            muted
            loop
            autoplay
            playsinline
            webkit-playsinline
            x5-playsinline
            preload="auto"
            @error="onVideoError"
            @click="togglePlay"
            @waiting="onVideoWaiting"
            @playing="onVideoPlaying"
            @canplay="onVideoCanPlay"
            @pause="onVideoPause"
          ></video>

          <!-- 视频加载中的提示动画 -->
          <div v-show="displayMode === 'video' && videoLoading && !videoError" class="video-loading">
            <div class="loading-ring"></div>
            <div class="loading-text">加载中...</div>
          </div>

          <!-- 视频加载失败时的 CSS 动画兜底 -->
          <div v-show="displayMode === 'video' && videoError" class="fallback-anim">
            <div class="orbit">
              <div class="ring r1"></div>
              <div class="ring r2"></div>
              <div class="ring r3"></div>
              <div class="core"></div>
            </div>
            <div class="fallback-text">
              <div class="title">校园风采</div>
              <div class="sub">School Showcase</div>
            </div>
          </div>

          <!-- 自动播放被拦截时的兜底播放按钮（带背景遮罩） -->
          <div class="play-mask" v-show="displayMode === 'video' && showPlayMask && !videoError" @click="togglePlay">
            <span class="play-btn">▶</span>
          </div>

          <!-- 用户手动暂停时的轻量播放提示（不带背景，不遮挡视频内容） -->
          <div class="pause-hint" v-show="displayMode === 'video' && isPaused && !showPlayMask && !videoError && !videoLoading" @click="togglePlay">
            <span class="pause-play-icon">▶</span>
          </div>

          <!-- 动画展示模式 -->
          <div v-show="displayMode === 'animation'" class="animation-container">
            <!-- 课堂场景动画 -->
            <div class="classroom-scene" v-if="animIndex === 0">
              <div class="blackboard">
                <div class="chalk-text">知识改变命运</div>
                <div class="chalk-sub">Knowledge Changes Destiny</div>
                <div class="chalk-line"></div>
              </div>
              <div class="desks">
                <div class="desk" v-for="n in 6" :key="n" :class="'desk-' + n">
                  <div class="student">
                    <div class="head"></div>
                    <div class="body"></div>
                  </div>
                  <div class="book"></div>
                </div>
              </div>
              <div class="teacher">
                <div class="teacher-head"></div>
                <div class="teacher-body"></div>
                <div class="pointer"></div>
              </div>
            </div>

            <!-- 书本翻页动画 -->
            <div class="book-scene" v-else-if="animIndex === 1">
              <div class="book">
                <div class="page page-1"></div>
                <div class="page page-2"></div>
                <div class="page page-3"></div>
                <div class="book-cover">知识之书</div>
              </div>
              <div class="floating-items">
                <div class="item math">📐</div>
                <div class="item science">🔬</div>
                <div class="item art">🎨</div>
                <div class="item music">🎵</div>
                <div class="item literature">📚</div>
              </div>
              <div class="book-title">
                <div class="title-main">学海无涯</div>
                <div class="title-sub">Learning Without Limits</div>
              </div>
            </div>

            <!-- 成长之路动画 -->
            <div class="growth-scene" v-else-if="animIndex === 2">
              <div class="path">
                <div class="step" v-for="n in 5" :key="n" :class="'step-' + n">
                  <div class="step-icon">{{ ['🌱', '🌿', '🌳', '⭐', '🏆'][n-1] }}</div>
                  <div class="step-label">{{ ['萌芽', '成长', '茁壮', '闪耀', '成就'][n-1] }}</div>
                </div>
              </div>
              <div class="light-particles">
                <div class="particle" v-for="n in 20" :key="n" :style="getParticleStyle(n)"></div>
              </div>
            </div>
          </div>

          <!-- 底部信息条 -->
          <div class="info-bar">
            <span class="info-icon">●</span>
            <span class="info-text">{{ currentLabel }}</span>
            <span class="info-dots">
              <i v-for="(v, i) in currentSources" :key="i" :class="{ active: i === currentSourceIndex }" @click="switchTo(i)"></i>
            </span>
          </div>

          <!-- 模式切换按钮 -->
          <div class="mode-switch" @click="toggleMode">
            <span class="mode-icon">{{ displayMode === 'video' ? '🎬' : '✨' }}</span>
            <span class="mode-text">{{ displayMode === 'video' ? '视频' : '动画' }}</span>
          </div>
        </div>
      </div>
    </m-card>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import mCard from "@/components/mCard/index.vue";

const props = defineProps({
  fillParent: { type: Boolean, default: false },
});

// 视频源列表（已验证国内可访问）
const videoSources = [
  {
    label: "校园风光 · 01",
    url: "https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/360/Big_Buck_Bunny_360_10s_1MB.mp4",
  },
  {
    label: "校园风光 · 02",
    url: "https://test-videos.co.uk/vids/jellyfish/mp4/h264/360/Jellyfish_360_10s_1MB.mp4",
  },
  {
    label: "校园风光 · 03",
    url: "https://media.w3.org/2010/05/sintel/trailer.mp4",
  },
  {
    label: "校园风光 · 04",
    url: "https://media.w3.org/2010/05/bunny/trailer.mp4",
  },
];

// 动画展示源列表
const animationSources = [
  { label: "精彩课堂", type: 'classroom' },
  { label: "知识海洋", type: 'book' },
  { label: "成长之路", type: 'growth' },
];

const cardWidth = computed(() => props.fillParent ? "100%" : 420)
const cardHeight = computed(() => props.fillParent ? "100%" : 275)

// 展示模式：'video' | 'animation'
const displayMode = ref('video');

// 当前展示源（根据模式动态切换）
const currentSources = computed(() => displayMode.value === 'video' ? videoSources : animationSources);
const currentSourceIndex = ref(0);
const currentVideo = computed(() => videoSources[currentSourceIndex.value]?.url || '');
const currentLabel = computed(() => currentSources.value[currentSourceIndex.value]?.label || '');

// 动画场景索引
const animIndex = computed(() => currentSourceIndex.value);

const videoRef = ref(null);
const showPlayMask = ref(false);
const videoError = ref(false);
const videoLoading = ref(true);
const isPaused = ref(false);

function tryPlayVideo() {
  const v = videoRef.value;
  if (!v || displayMode.value !== 'video') return;
  v.muted = true;
  v.play().then(() => {
    showPlayMask.value = false;
  }).catch(() => {
    showPlayMask.value = true;
  });
}

watch(videoRef, (newVal) => {
  if (newVal && displayMode.value === 'video') {
    tryPlayVideo();
  }
});

watch(displayMode, (newMode) => {
  if (newMode === 'video') {
    videoError.value = false;
    videoLoading.value = true;
    showPlayMask.value = false;
    nextTick(() => {
      tryPlayVideo();
    });
  }
});

function onVideoWaiting() {
  videoLoading.value = true;
}

function onVideoPlaying() {
  videoLoading.value = false;
  showPlayMask.value = false;
  isPaused.value = false;
}

function onVideoCanPlay() {
  videoLoading.value = false;
  tryPlayVideo();
}

function onVideoPause() {
  // 仅在非加载、非错误状态下标记为暂停（排除自动播放被拦截的情况）
  if (!videoLoading.value && !videoError.value) {
    isPaused.value = true;
  }
}

function getParticleStyle(n) {
  const left = (n * 5) % 100;
  const delay = (n * 0.3) % 3;
  const duration = 3 + (n % 3);
  const size = 2 + (n % 3);
  return {
    left: `${left}%`,
    animationDelay: `${delay}s`,
    animationDuration: `${duration}s`,
    width: `${size}px`,
    height: `${size}px`,
  };
}

function switchTo(i) {
  currentSourceIndex.value = i;
  if (displayMode.value === 'video') {
    videoError.value = false;
    videoLoading.value = true;
    showPlayMask.value = false;
    isPaused.value = false;
    nextTick(() => {
      tryPlayVideo();
    });
  }
}

function togglePlay() {
  const v = videoRef.value;
  if (!v) return;
  if (v.paused) {
    // 视频暂停时，点击尝试播放
    isPaused.value = false;
    v.play().then(() => (showPlayMask.value = false)).catch(() => (showPlayMask.value = true));
  } else {
    // 视频正在播放时，点击暂停，但不显示遮罩，避免遮挡视频当前帧内容
    v.pause();
    showPlayMask.value = false;
  }
}

function onVideoError() {
  videoError.value = true;
  console.warn("[SchoolStyleShowcase] 视频加载失败，已降级到 CSS 动画");
}

function toggleMode() {
  displayMode.value = displayMode.value === 'video' ? 'animation' : 'video';
  currentSourceIndex.value = 0;
  if (displayMode.value === 'animation') {
    showPlayMask.value = false;
    videoError.value = false;
    videoLoading.value = false;
    isPaused.value = false;
    if (switchTimer) {
      clearInterval(switchTimer);
      switchTimer = null;
    }
    if (animTimer) {
      clearInterval(animTimer);
      animTimer = null;
    }
    startAnimRotation();
  } else {
    isPaused.value = false;
    if (animTimer) {
      clearInterval(animTimer);
      animTimer = null;
    }
    startVideoRotation();
  }
}

let switchTimer = null;
let animTimer = null;

function startVideoRotation() {
  if (switchTimer) clearInterval(switchTimer);
  switchTimer = setInterval(() => {
    if (!videoError.value && displayMode.value === 'video' && !videoLoading.value) {
      switchTo((currentSourceIndex.value + 1) % videoSources.length);
    }
  }, 20000);
}

function startAnimRotation() {
  if (animTimer) clearInterval(animTimer);
  animTimer = setInterval(() => {
    if (displayMode.value === 'animation') {
      switchTo((currentSourceIndex.value + 1) % animationSources.length);
    }
  }, 8000);
}

onMounted(() => {
  if (displayMode.value === 'video') {
    nextTick(() => {
      tryPlayVideo();
    });
    startVideoRotation();
  } else {
    startAnimRotation();
  }
});

onBeforeUnmount(() => {
  if (switchTimer) clearInterval(switchTimer);
  if (animTimer) clearInterval(animTimer);
  const v = videoRef.value;
  if (v) { v.pause(); v.removeAttribute("src"); v.load(); }
});
</script>

<style lang="scss" scoped>
.chart-box {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

// ✅ 视频容器：上下左右均匀间距，视频边框接近撑满图表
.video-wrap {
  flex: 1;
  min-height: 0;
  display: flex;
  padding: 6px 8px 8px;  // 上6，左右8，下8 — 视频边框接近撑满卡片内容区，四周留出均匀间距
  box-sizing: border-box;
}

.video-frame {
  position: relative;
  flex: 1;
  min-height: 0;
  // ✅ 视频边框更精致：双层描边 + 微光阴影，匹配卡片整体科技感
  border: 1px solid rgba(48, 220, 255, 0.45);
  box-shadow:
    inset 0 0 12px rgba(48, 220, 255, 0.08),
    0 0 8px rgba(48, 220, 255, 0.15);
  background: linear-gradient(135deg, #04101f 0%, #0a1d3a 100%);
  overflow: hidden;

  .video {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    transition: opacity 0.3s;
    &.is-loading {
      opacity: 0.3;
    }
    &.is-paused {
      opacity: 0.85;  // 暂停时轻微变暗，提示当前状态，但内容仍可见
    }
  }

  // 视频加载提示
  .video-loading {
    position: absolute;
    inset: 0;
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    background: linear-gradient(135deg, #04101f 0%, #0a1d3a 100%);
    .loading-ring {
      width: 28px;
      height: 28px;
      border: 2px solid rgba(48, 220, 255, 0.2);
      border-top-color: #30DCFF;
      border-radius: 50%;
      animation: loadingSpin 0.8s linear infinite;
    }
    .loading-text {
      margin-top: 6px;
      color: rgba(126, 200, 255, 0.7);
      font-size: 11px;
      letter-spacing: 1px;
    }
  }

  // 四角科技感装饰
  .corner {
    position: absolute; width: 14px; height: 14px; z-index: 3;
    &.tl { top: -1px; left: -1px;   border-top: 2px solid #30dcff; border-left: 2px solid #30dcff; }
    &.tr { top: -1px; right: -1px;  border-top: 2px solid #30dcff; border-right: 2px solid #30dcff; }
    &.bl { bottom: -1px; left: -1px;  border-bottom: 2px solid #30dcff; border-left: 2px solid #30dcff; }
    &.br { bottom: -1px; right: -1px; border-bottom: 2px solid #30dcff; border-right: 2px solid #30dcff; }
  }

  .play-mask {
    position: absolute; inset: 0;
    display: flex; align-items: center; justify-content: center;
    background: rgba(0, 0, 0, 0.35);
    cursor: pointer; z-index: 4;
    .play-btn {
      width: 50px; height: 50px; line-height: 50px; text-align: center;
      border-radius: 50%;
      background: rgba(48, 220, 255, 0.85);
      color: #fff; font-size: 31px;
      box-shadow: 0 0 18px rgba(48, 220, 255, 0.8);
    }
  }

  // 用户手动暂停时的轻量播放提示：不带背景遮罩，不遮挡视频内容
  .pause-hint {
    position: absolute;
    left: 50%; top: 50%;
    transform: translate(-50%, -50%);
    z-index: 4;
    cursor: pointer;
    animation: pauseHintPulse 2s ease-in-out infinite;
    .pause-play-icon {
      display: flex;
      align-items: center; justify-content: center;
      width: 42px; height: 42px; line-height: 42px; text-align: center;
      border-radius: 50%;
      background: rgba(48, 220, 255, 0.7);
      color: #fff; font-size: 23px;
      box-shadow: 0 0 12px rgba(48, 220, 255, 0.6);
      backdrop-filter: blur(2px);
    }
  }

  // 底部信息条：更紧凑，悬浮在视频上不占空间
  .info-bar {
    position: absolute;
    left: 0; right: 0; bottom: 0;
    z-index: 3;
    display: flex; align-items: center;
    padding: 5px 10px;
    background: linear-gradient(180deg, transparent, rgba(4, 16, 31, 0.85));
    color: #c8e6ff;
    font-size: 13px;

    .info-icon {
      color: #ff4444;
      margin-right: 6px;
      animation: pulse 1.5s infinite;
    }
    .info-text { flex: 1; }
    .info-dots {
      display: flex; gap: 4px;
      i {
        width: 6px; height: 6px;
        border-radius: 50%;
        background: rgba(126, 200, 255, 0.35);
        cursor: pointer;
        transition: background 0.2s;
        &.active { background: #30DCFF; box-shadow: 0 0 4px #30DCFF; }
      }
    }
  }

  // CSS 动画兜底
  .fallback-anim {
    position: absolute; inset: 0;
    z-index: 2;
    display: flex; flex-direction: column;
    align-items: center; justify-content: center;
    background: radial-gradient(circle at center, #0a2a4a 0%, #04101f 70%);
    overflow: hidden;

    .orbit {
      position: relative;
      width: 130px; height: 130px;
    }
    .ring {
      position: absolute;
      left: 50%; top: 50%;
      border: 1px solid rgba(48, 220, 255, 0.4);
      border-radius: 50%;
      transform: translate(-50%, -50%);
    }
    .r1 { width: 100%; height: 100%; border-top-color: #30DCFF; animation: spin 4s linear infinite; }
    .r2 { width: 75%; height: 75%; border-right-color: #5BB6FF; animation: spin 3s linear infinite reverse; }
    .r3 { width: 50%; height: 50%; border-bottom-color: #7EC8FF; animation: spin 5s linear infinite; }
    .core {
      position: absolute; left: 50%; top: 50%;
      width: 14px; height: 14px;
      transform: translate(-50%, -50%);
      background: radial-gradient(circle, #30DCFF, #5BB6FF);
      border-radius: 50%;
      box-shadow: 0 0 18px #30DCFF, 0 0 36px rgba(48, 220, 255, 0.4);
      animation: pulseCore 2s ease-in-out infinite;
    }
    .fallback-text {
      position: absolute;
      bottom: 36px; left: 0; right: 0;
      text-align: center;
      .title {
        color: #fff;
        font-size: 23px;
        font-weight: 600;
        letter-spacing: 4px;
        text-shadow: 0 0 8px rgba(48, 220, 255, 0.6);
      }
      .sub {
        color: rgba(126, 200, 255, 0.7);
        font-size: 11px;
        letter-spacing: 2px;
        margin-top: 2px;
      }
    }
  }

  // 模式切换按钮
  .mode-switch {
    position: absolute;
    top: 8px;
    right: 8px;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 3px 8px;
    background: rgba(4, 16, 31, 0.85);
    border: 1px solid rgba(48, 220, 255, 0.4);
    border-radius: 12px;
    cursor: pointer;
    transition: all 0.3s;
    &:hover {
      background: rgba(48, 220, 255, 0.2);
      border-color: #30DCFF;
    }
    .mode-icon { font-size: 11px; }
    .mode-text {
      font-size: 11px;
      color: #c8e6ff;
    }
  }

  // 动画展示容器
  .animation-container {
    position: absolute;
    inset: 0;
    z-index: 1;
    overflow: hidden;
  }

  // 课堂场景
  .classroom-scene {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, #1a3a5c 0%, #0d2640 100%);
    display: flex;
    flex-direction: column;
    padding: 10px;
  }

  .blackboard {
    width: 80%;
    margin: 8px auto 0;
    padding: 10px;
    background: linear-gradient(135deg, #0d3d2e 0%, #0a2d22 100%);
    border: 2px solid rgba(48, 220, 255, 0.4);
    border-radius: 4px;
    text-align: center;
    position: relative;
    .chalk-text {
      color: #fff;
      font-size: 19px;
      font-weight: 600;
      letter-spacing: 3px;
      text-shadow: 0 0 8px rgba(255, 255, 255, 0.3);
      animation: chalkGlow 2s ease-in-out infinite;
    }
    .chalk-sub {
      color: rgba(200, 230, 255, 0.8);
      font-size: 7px;
      letter-spacing: 1px;
      margin-top: 4px;
    }
    .chalk-line {
      width: 60%;
      height: 1px;
      margin: 6px auto 0;
      background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.5), transparent);
    }
  }

  .desks {
    flex: 1;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    padding: 10px 5px 40px;
  }

  .desk {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }

  .student {
    position: relative;
    width: 24px;
    height: 32px;
    .head {
      width: 12px;
      height: 12px;
      background: #ffd93d;
      border-radius: 50%;
      margin: 0 auto;
      animation: studentBob 2s ease-in-out infinite;
    }
    .body {
      width: 20px;
      height: 16px;
      background: linear-gradient(180deg, #e74c3c 0%, #c0392b 100%);
      border-radius: 4px 4px 2px 2px;
      margin-top: 2px;
    }
  }

  .book {
    width: 16px;
    height: 3px;
    background: linear-gradient(90deg, #3498db, #2980b9);
    border-radius: 1px;
    animation: bookOpen 3s ease-in-out infinite;
  }

  .teacher {
    position: absolute;
    top: 20px;
    right: 15px;
    display: flex;
    flex-direction: column;
    align-items: center;
    .teacher-head {
      width: 14px;
      height: 14px;
      background: #f5c6a5;
      border-radius: 50%;
      border: 2px solid rgba(48, 220, 255, 0.5);
    }
    .teacher-body {
      width: 22px;
      height: 22px;
      background: linear-gradient(180deg, #2c3e50 0%, #1a252f 100%);
      border-radius: 6px 6px 2px 2px;
      margin-top: 2px;
    }
    .pointer {
      position: absolute;
      bottom: 5px;
      right: -8px;
      width: 12px;
      height: 2px;
      background: #f1c40f;
      transform: rotate(-30deg);
      animation: pointerWave 1s ease-in-out infinite;
    }
  }

  // 书本场景
  .book-scene {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, #0a1d3a 0%, #04101f 100%);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 20px;
  }

  .book {
    position: relative;
    width: 100px;
    height: 120px;
    perspective: 1000px;
  }

  .page {
    position: absolute;
    width: 50px;
    height: 110px;
    top: 5px;
    background: linear-gradient(90deg, #f8f9fa, #e9ecef);
    border-radius: 2px 8px 8px 2px;
    transform-origin: left center;
    box-shadow: 2px 2px 8px rgba(0, 0, 0, 0.2);
    &.page-1 {
      right: 50px;
      animation: pageFlip1 4s ease-in-out infinite;
    }
    &.page-2 {
      right: 25px;
      animation: pageFlip2 4s ease-in-out infinite 0.5s;
    }
    &.page-3 {
      right: 0;
      animation: pageFlip3 4s ease-in-out infinite 1s;
    }
  }

  .book-cover {
    position: absolute;
    right: 0;
    width: 55px;
    height: 115px;
    top: 2px;
    background: linear-gradient(135deg, #8B4513 0%, #654321 100%);
    border-radius: 2px 8px 8px 2px;
    box-shadow: 3px 3px 10px rgba(0, 0, 0, 0.3);
    display: flex;
    align-items: center;
    justify-content: center;
    color: #ffd700;
    font-size: 9px;
    font-weight: 600;
    text-orientation: mixed;
    writing-mode: vertical-rl;
    letter-spacing: 4px;
  }

  .floating-items {
    display: flex;
    gap: 15px;
    margin-top: 15px;
  }

  .item {
    font-size: 27px;
    animation: floatItem 3s ease-in-out infinite;
    &.math { animation-delay: 0s; }
    &.science { animation-delay: 0.3s; }
    &.art { animation-delay: 0.6s; }
    &.music { animation-delay: 0.9s; }
    &.literature { animation-delay: 1.2s; }
  }

  .book-title {
    position: absolute;
    bottom: 35px;
    text-align: center;
    .title-main {
      color: #fff;
      font-size: 19px;
      font-weight: 600;
      letter-spacing: 4px;
      text-shadow: 0 0 10px rgba(48, 220, 255, 0.6);
    }
    .title-sub {
      color: rgba(126, 200, 255, 0.7);
      font-size: 7px;
      letter-spacing: 2px;
      margin-top: 2px;
    }
  }

  // 成长之路场景
  .growth-scene {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, #0a1d3a 0%, #04101f 100%);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 15px;
    overflow: hidden;
  }

  .path {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
    padding: 0 10px;
    position: relative;
    z-index: 2;
  }

  .step {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
  }

  .step-icon {
    width: 36px;
    height: 36px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(135deg, rgba(48, 220, 255, 0.3), rgba(91, 182, 255, 0.2));
    border: 1px solid rgba(48, 220, 255, 0.5);
    border-radius: 50%;
    font-size: 23px;
    animation: stepGlow 2s ease-in-out infinite;
  }

  .step-label {
    font-size: 9px;
    color: #c8e6ff;
    white-space: nowrap;
  }

  .step-1 .step-icon { animation-delay: 0s; }
  .step-2 .step-icon { animation-delay: 0.2s; }
  .step-3 .step-icon { animation-delay: 0.4s; }
  .step-4 .step-icon { animation-delay: 0.6s; }
  .step-5 .step-icon { animation-delay: 0.8s; }

  .light-particles {
    position: absolute;
    inset: 0;
    z-index: 1;
    pointer-events: none;
  }

  .particle {
    position: absolute;
    bottom: -10px;
    background: radial-gradient(circle, rgba(48, 220, 255, 0.8), transparent);
    border-radius: 50%;
    animation: particleFloat 4s ease-in-out infinite;
  }
}

@keyframes spin { to { transform: translate(-50%, -50%) rotate(360deg); } }
@keyframes loadingSpin { to { transform: rotate(360deg); } }
@keyframes pulseCore {
  0%, 100% { box-shadow: 0 0 18px #30DCFF, 0 0 36px rgba(48, 220, 255, 0.4); }
  50%      { box-shadow: 0 0 28px #30DCFF, 0 0 60px rgba(48, 220, 255, 0.6); }
}
@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }
@keyframes pauseHintPulse {
  0%, 100% { opacity: 0.85; transform: translate(-50%, -50%) scale(1); }
  50% { opacity: 1; transform: translate(-50%, -50%) scale(1.08); }
}
@keyframes chalkGlow {
  0%, 100% { text-shadow: 0 0 8px rgba(255, 255, 255, 0.3); }
  50% { text-shadow: 0 0 15px rgba(255, 255, 255, 0.6); }
}
@keyframes studentBob {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-2px); }
}
@keyframes bookOpen {
  0%, 100% { transform: scaleX(1); }
  50% { transform: scaleX(1.1); }
}
@keyframes pointerWave {
  0%, 100% { transform: rotate(-30deg); }
  50% { transform: rotate(-15deg); }
}
@keyframes pageFlip1 {
  0%, 100% { transform: rotateY(0deg); }
  50% { transform: rotateY(-20deg); }
}
@keyframes pageFlip2 {
  0%, 100% { transform: rotateY(0deg); }
  50% { transform: rotateY(-15deg); }
}
@keyframes pageFlip3 {
  0%, 100% { transform: rotateY(0deg); }
  50% { transform: rotateY(-10deg); }
}
@keyframes floatItem {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-8px); }
}
@keyframes stepGlow {
  0%, 100% { box-shadow: 0 0 5px rgba(48, 220, 255, 0.3); }
  50% { box-shadow: 0 0 15px rgba(48, 220, 255, 0.6); }
}
@keyframes particleFloat {
  0% { transform: translateY(0) scale(1); opacity: 0; }
  20% { opacity: 0.8; }
  100% { transform: translateY(-200px) scale(0.5); opacity: 0; }
}
</style>
