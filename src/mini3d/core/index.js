import { AxesHelper, Scene, Mesh } from "three";
import { EventEmitter, Sizes, Time } from "../utils";
import { Renderer } from "./Renderer";
import { Camera } from "./Camera";
import { geoMercator } from "d3-geo";
export class Mini3d extends EventEmitter {
  constructor(canvas, config = {}) {
    super();
    let defaultConfig = {
      isOrthographic: false,
    };
    this.config = Object.assign({}, defaultConfig, config);
    this.canvas = canvas;
    this.scene = new Scene();
    this.sizes = new Sizes(this);
    this.time = new Time(this);
    this.camera = new Camera(this, {
      isOrthographic: this.config.isOrthographic,
    });
    this.renderer = new Renderer(this);
    this.sizes.on("resize", () => {
      this.resize();
    });
    this.time.on("tick", (delta) => {
      this.update(delta);
    });
  }
  /**
   * 设置AxesHelper
   * @param {*} size 尺寸
   * @returns
   */
  setAxesHelper(size = 250) {
    if (!size) {
      return false;
    }
    let axes = new AxesHelper(size);
    this.scene.add(axes);
  }
  resize() {
    this.camera.resize();
    this.renderer.resize();
  }
  update(delta) {
    this.camera.update(delta);
    this.renderer.update(delta);
  }
  /**
   * 销毁
   * ✅ 注意:canvas 节点由 Vue/外部模板管理,destroy 不应摘除 canvas DOM
   *    (原版 removeChild 会让"同 component 实例、跨路由 loadMap"时找不到 canvas,
   *    触发 [provinceMap] 未找到 canvas#canvasMap 元素 错误)
   */
  destroy() {
    this.sizes.destroy();
    this.time.destroy();
    this.camera.destroy();
    this.renderer.destroy();
    this.scene.traverse((child) => {
      if (child instanceof Mesh) {
        if (child.geometry && typeof child.geometry.dispose === "function") {
          child.geometry.dispose();
        }
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((mat) => {
          if (!mat) return;
          for (const key in mat) {
            const value = mat[key];
            if (value && typeof value.dispose === "function") {
              try { value.dispose(); } catch (e) {}
            }
          }
          if (typeof mat.dispose === "function") {
            try { mat.dispose(); } catch (e) {}
          }
        });
      }
    });
    this.scene.clear();
    // ✅ 不再 removeChild(canvas) — canvas 由 Vue 模板管理,跨路由 loadMap 复用
  }
}
