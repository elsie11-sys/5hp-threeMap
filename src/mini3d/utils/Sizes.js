import { EventEmitter } from "./EventEmitter";
export class Sizes extends EventEmitter {
  constructor({ canvas }) {
    super();
    this.canvas = canvas;
    this.pixelRatio = 2;
    this.init();
    window.addEventListener("resize", () => {
      this.init();
      this.emit("resize");
    });
  }
  init() {
    // ✅ 防御：canvas 可能还没挂载（init 早于 DOM 挂载时）—— 用 fallback
    const parent = this.canvas?.parentNode || document.body
    this.width = parent.offsetWidth || window.innerWidth
    this.height = parent.offsetHeight || window.innerHeight
    this.pixelRatio = this.pixelRatio || Math.min(window.devicePixelRatio, 2)
  }
  destroy() {
    this.off("resize");
  }
}
