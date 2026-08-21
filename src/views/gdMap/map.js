import {
  Fog, Group, MeshBasicMaterial, DirectionalLight, AmbientLight, PointLight,
  Vector3, Vector2, MeshLambertMaterial, LineBasicMaterial, Color, MeshStandardMaterial,
  PlaneGeometry, Mesh, DoubleSide, RepeatWrapping, SRGBColorSpace, AdditiveBlending,
  NearestFilter, BoxGeometry, TubeGeometry, QuadraticBezierCurve3,
  Sprite, SpriteMaterial, CustomBlending, AddEquation, DstColorFactor, OneFactor, ClampToEdgeWrapping,
} from "three"
import { Line2 } from "three/examples/jsm/lines/Line2.js"
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js"
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js"
import {
  Mini3d, ExtrudeMap, BaseMap, Line, Grid, Label3d, Plane,
  Particles, GradientShader, DiffuseShader, Focus, transfromMapGeoJSON,
} from "@/mini3d"
import { geoMercator } from "d3-geo"
import chinaData from "./map/chinaData"
import provincesData from "./map/provincesData"
import { getProvinceTabData, getProvinceScatterColor } from "./map/provinceHealthData"
import gsap from "gsap"
import emitter from "@/utils/emitter"
import { InteractionManager } from "three.interactive"

// ✅ 统一屏幕下移偏移量，修改此值即可全局联动所有元素
const MAP_SCREEN_OFFSET_Z = 3.5

function unwrapDefault(obj) {
  let current = obj
  let depth = 0
  while (current && typeof current === "object" && "default" in current && depth < 5) {
    current = current.default
    depth++
  }
  return current ?? null
}

// ✅ 工具函数：按 value 降序排序(供 createBar / createScatter / createInfoPoint 使用)
function sortByValue(data) {
  data.sort((a, b) => b.value - a.value)
  return data
}

export class World extends Mini3d {
  constructor(canvas, assetsPayload) {
    super(canvas)
    let assets = assetsPayload
    this.geoJsonData = null
    if (assetsPayload && typeof assetsPayload === "object" && !assetsPayload.instance) {
      if ("assets" in assetsPayload) {
        assets = assetsPayload.assets
      }
      if ("geoJson" in assetsPayload) {
        this.geoJsonData = unwrapDefault(assetsPayload.geoJson)
      }
    }

    this.geoProjectionCenter = [104.195397, 35.86166]
    this.geoProjectionScale = 48
    // ✅ 默认飞线中心：山东省地理中心(泰安一带) — 飞线从这里射向周边省
    this.flyLineCenter = assetsPayload?.flyLineCenter || [118.187759, 36.376092]
    // ✅ 3D 块体默认高度 0.8
    this.depth = 0.8
    this.mapFocusLabelInfo = {
      name: "中华人民共和国",
      enName: "PEOPLE'S REPUBLIC OF CHINA",
      center: [104.195397, 35.86166],
    }

    // ✅ 优化：初始相机更高更近，入场动画幅度更大
    this.camera.instance.position.set(-13.767695123014105, 26.0, 28)
    this.camera.instance.near = 1
    this.camera.instance.far = 10000
    this.camera.instance.updateProjectionMatrix()

    this.clicked = false
    this.scene.fog = new Fog(0x102736, 1, 50)
    this.scene.background = null

    this.interactionManager = new InteractionManager(this.renderer.instance, this.camera.instance, this.canvas)
    this.assets = assets
    this.initEnvironment()
    this.mapHiddenAtStart = true

    if (this.geoJsonData?.features?.length) {
      this._fitChinaProjection()
    } else {
      // ✅ 兜底:geoJsonData 当时为 null,尝试从 assets.instance 取 mapJson
      const fallbackData = unwrapDefault(this.assets?.instance?.getResource("mapJson"))
      if (fallbackData?.features?.length) {
        this.geoJsonData = fallbackData
        this._fitChinaProjection()
      }
    }

    emitter.$on("map-tab-change", (tabKey) => {
      this.currentTab = tabKey
      this.refreshProvinceScatterLabels()
    })

    try {
      console.log("[Map] init() 开始")
      this.init()
      console.log("[Map] init() 结束")
    } catch (e) {
      console.error("[Map] init() 抛错:", e)
      throw e
    }
  }

  getResource(name) {
    try {
      if (this.assets?.instance) return this.assets.instance.getResource(name)
    } catch (e) {
      console.warn(`[Map] 资源 ${name} 加载失败:`, e.message)
    }
    return null
  }

  init() {
    this.labelGroup = new Group()
    this.label3d = new Label3d(this)
    this.labelGroup.rotation.x = -Math.PI / 2
    // ✅ y=-3.2 让标题在屏幕上移到地图上方; z 同步地图下移
    this.labelGroup.position.set(0, -3.2, MAP_SCREEN_OFFSET_Z)
    this.scene.add(this.labelGroup)

    // ✅ 飞线焦点光圈组（山东省中心位置上的焦点环）
    this.flyLineFocusGroup = new Group()
    this.flyLineFocusGroup.visible = false
    // ✅ 与 3D 块体 mapGroup 完全一致：rotation + position
    //    之前只有 rotation,缺 position(0, -1.0, MAP_SCREEN_OFFSET_Z),
    //    导致焦点环比 3D 块体高 ~2.14、后 ~3.5,完全错位
    // ✅ 跟 barGroup / flyLineGroup 完全一致(0, 0, MAP_SCREEN_OFFSET_Z)
    //    之前 (0, -1.0, MAP_SCREEN_OFFSET_Z) 让焦点环沉到世界 y=-0.06,与光柱底面 y=0.95 错位 1.0
    // ✅ 完全对齐 5173 + 用户原图2(正确状态):(0, -1.0, MAP_SCREEN_OFFSET_Z)
    //    让焦点环与光柱、圆环、飞线端点都在世界 y=-0.05 同一层
    //    之前 (0, 0, MAP_SCREEN_OFFSET_Z) 把焦点环抬到 y=0.94,与其他三层脱节
    this.flyLineFocusGroup.position.set(0, -1.0, MAP_SCREEN_OFFSET_Z)
    this.flyLineFocusGroup.rotation.x = -Math.PI / 2
    this.scene.add(this.flyLineFocusGroup)

    this.createProvinceHoverLabel()

    this.eventElement = []
    this.defaultMaterial = null
    this.defaultLightMaterial = null

    this.focusMapGroup = new Group()
    this.focusMapTopMaterial = null
    this.focusMapSideMaterial = null
    this.mapLineMaterial = null
    this.rotateBorder1 = null
    this.rotateBorder2 = null
    this.otherLabel = []
    this.animateTl = null
    this.provinceScatterGroup = null
    this.provinceScatterSprites = []
    this.provinceScatterLabels = []
    this.currentTab = "vision"
    this.tabFieldMap = {
      vision: { label: "近视率", field: "vision" },
      oral:   { label: "龋齿率",     field: "oral" },
      mental: { label: "心理问题率", field: "mental" },
      weight: { label: "超重肥胖率", field: "weight" },
      spine:  { label: "脊柱异常率", field: "spine" },
    }

    // ✅ 全国看板:为 createBar / createScatter / createInfoPoint 准备数据
    //    从 provincesData 转成 {name, value, centroid, lng, lat} 格式
    this.provinceData = (provincesData || []).map((p) => ({
      name: p.name,
      enName: p.enName,
      value: p.value || 0,
      centroid: p.centroid || p.center,
      lng: p.center?.[0],
      lat: p.center?.[1],
    }))

    console.log("[Map] createChinaBlurLine")
    this.createChinaBlurLine()
    console.log("[Map] createGrid")
    this.createGrid()
    console.log("[Map] createWorldOutline")
    this.createWorldOutline()
    console.log("[Map] createRotateBorder")
    this.createRotateBorder()
    console.log("[Map] createLabel")
    this.createLabel()
    console.log("[Map] createMap")
    this.createMap()
    console.log("[Map] createEvent")
    this.createEvent()
    // ✅ 计算"省级视觉中心"(polylabel 算法),用于光柱/散点/监测站精确定位
    //    替代 provincesData 里的手写 centroid(可能不准)
    console.log("[Map] _computeProvinceVisualCenters 开始")
    this._visualCenters = this._computeProvinceVisualCenters() || {}
    console.log("[Map] _computeProvinceVisualCenters 完成, 共", Object.keys(this._visualCenters).length, "个")
    // ✅ 调试：打印所有 visualCenters
    for (const n of Object.keys(this._visualCenters)) {
      const vc = this._visualCenters[n]
      console.log(`  - ${n}: [${vc[0].toFixed(2)}, ${vc[1].toFixed(2)}]`)
    }
    console.log("[Map] createProvinceScatter")
    this.createProvinceScatter()   // ✅ 全国看板:每省一个散点 + label3d 黑色 tip

    // ✅ 还原原版"光柱 / 散点 / 监测站 / 飞线 / 焦点 / 粒子 / 描边"
    console.log("[Map] createBar")
    this.createBar()           // ✅ 光柱（每个省一个）
    console.log("[Map] createFlyLine")
    this.createFlyLine()       // ✅ 飞线（中心点 → 各省）
    console.log("[Map] createFocus")
    this.createFocus()         // ✅ 中心焦点环
    console.log("[Map] createParticles")
    this.createParticles()     // ✅ 粒子动画
    // ✅ createScatter / createInfoPoint 已删除（用户要求）：去掉发光坐标图标和自循环的黑色 tips
    //    保留 createProvinceScatter：每省一个彩色小坐标（按视力等级上色），hover 触发 provinceScatterTip
    this.createStorke()        // ✅ 3D 块体顶部流光描边

    // ===== GSAP 动画时间线 =====
    let tl = gsap.timeline({ onComplete: () => {} })
    tl.pause()
    this.animateTl = tl
    tl.addLabel("grid", 0)
    tl.addLabel("focusMap", 1.5)
    tl.addLabel("focusMapOpacity", 2)
    tl.addLabel("bar", 3)

    tl.fromTo(this.scene.fog, { near: 1, far: 20 }, { near: 1, far: 50, duration: 1.2, ease: "power2.out" }, "grid")
    tl.add(() => { if (this.mapGroupRef) this.mapGroupRef.visible = true }, 0.8)

    // ✅ 优化：y19 更站立，z19 更近更大，lookAt y=-2.5 视线下移居中
    tl.to(this.camera.instance.position, {
      duration: 2,
      x: -0.17427287762525134,
      y: 19.0,
      z: 19.0,
      ease: "circ.out",
      onUpdate: () => { this.camera.instance.lookAt(0, -2.5, MAP_SCREEN_OFFSET_Z) },
    }, "grid")
    tl.add(() => { this.camera.instance.lookAt(0, -2.5, MAP_SCREEN_OFFSET_Z) }, 0.8)

    if (this.focusMapGroup) {
      tl.to(this.focusMapGroup.position, { duration: 1, x: 0, y: 0, z: 0 }, "focusMap")
      tl.to(this.focusMapGroup.scale, {
        duration: 1.2, x: 1, y: 1, z: 1, ease: "power2.out",
        onComplete: () => {
          // ✅ 散点出场动画
          if (this.provinceScatterGroup) this.provinceScatterGroup.visible = true
        },
      }, "focusMap")
    }

    if (this.focusMapTopMaterial) {
      tl.to(this.focusMapTopMaterial, { duration: 1, opacity: 1, ease: "circ.out" }, "focusMapOpacity")
    }
    if (this.focusMapSideMaterial) {
      tl.to(this.focusMapSideMaterial, {
        duration: 1, opacity: 1, ease: "circ.out",
        onComplete: () => { if (this.focusMapSideMaterial) this.focusMapSideMaterial.transparent = false },
      }, "focusMapOpacity")
    }

    // ✅ 内蒙古顶面材质淡入
    if (this.imTopMaterial) {
      tl.to(this.imTopMaterial, { duration: 1.2, opacity: 1, ease: "circ.out" }, "focusMapOpacity")
    }
    // ✅ 内蒙古侧面材质淡入（不再提前关闭 transparent，避免侧面消失）
    if (this.imSideMaterial) {
      tl.to(this.imSideMaterial, { duration: 1.2, opacity: 1, ease: "circ.out" }, "focusMapOpacity")
    }

    ;(this.otherLabel || []).forEach((item, index) => {
      let element = item?.element?.querySelector(".other-label")
      if (element) {
        tl.to(element, { duration: 1, delay: 0.1 * index, translateY: 0, opacity: 1, ease: "circ.out" }, "focusMapOpacity")
      }
    })

    if (this.mapLineMaterial) {
      tl.to(this.mapLineMaterial, { duration: 0.5, delay: 0.3, opacity: 1 }, "focusMapOpacity")
    }
    // ✅ 内蒙古描边材质同步动画
    if (this.imMapLineMaterial) {
      tl.to(this.imMapLineMaterial, { duration: 0.5, delay: 0.3, opacity: 1 }, "focusMapOpacity")
    }
    if (this.rotateBorder1) {
      tl.to(this.rotateBorder1.scale, { delay: 0.3, duration: 1, x: 0.6, y: 0.6, z: 0.6, ease: "circ.out" }, "focusMapOpacity")
    }
    if (this.rotateBorder2) {
      tl.to(this.rotateBorder2.scale, {
        duration: 1, delay: 0.5, x: 0.6, y: 0.6, z: 0.6, ease: "circ.out",
        onComplete: () => {
          // ✅ 地图入场动画完成后,显示焦点环(山东省位置) + 焦点弹入
          if (this.flyLineFocusGroup) this.flyLineFocusGroup.visible = true
          // ✅ 焦点环 0 → 1.2 → 1 overshoot 弹入,与参考 E:\ThreeProject\src\views\gdMap\map.js 里 Focus 类的"闪一下"效果对齐
          if (this._focusObj) {
            gsap.fromTo(this._focusObj.scale,
              { x: 0, y: 0, z: 0 },
              { x: 1.2, y: 1.2, z: 1.2, duration: 0.55, ease: "back.out(2.4)",
                onComplete: () => {
                  gsap.to(this._focusObj.scale, { x: 1, y: 1, z: 1, duration: 0.35, ease: "power2.out" })
                }
              }
            )
          }
          emitter.$emit("mapPlayComplete")
        },
      }, "focusMapOpacity")
    } else if (this.flyLineFocusGroup) {
      // ✅ 没有 rotateBorder2 时(rotationBorder 纹理没加载),独立触发焦点环弹入
      //    之前这里只 set visible=true,但 _focusObj.scale 还是 (0,0,0) → 焦点环永远不可见
      //    现在加上 scale 弹入 0 → 1.2 → 1 overshoot,与有 rotateBorder2 时完全一致
      tl.call(() => {
        if (this.flyLineFocusGroup) this.flyLineFocusGroup.visible = true
        if (this._focusObj) {
          gsap.fromTo(this._focusObj.scale,
            { x: 0, y: 0, z: 0 },
            { x: 1.2, y: 1.2, z: 1.2, duration: 0.55, ease: "back.out(2.4)",
              onComplete: () => {
                gsap.to(this._focusObj.scale, { x: 1, y: 1, z: 1, duration: 0.35, ease: "power2.out" })
              }
            }
          )
        }
        emitter.$emit("mapPlayComplete")
      }, [], "focusMapOpacity+=1")
    }

    // ✅ 内蒙古光晕已删除（_createIMGlow 不再创建 imGlowMesh），跳过对应呼吸动画
    //    if (this.imGlowMesh) { ... }

    ;(this.provinceScatterSprites || []).forEach((entry, index) => {
      const sprite = entry?.sprite
      if (sprite) {
        // ✅ 散点弹出动画(从 0 → 0.45)
        tl.fromTo(sprite.scale,
          { x: 0, y: 0, z: 0 },
          {
            duration: 0.6, delay: 0.04 * index, x: 0.45, y: 0.45, z: 0.45, ease: "back.out(1.7)",
          }, "bar"
        )
      }
    })

    // ===== ✅ 光柱 (createBar) 动画段 =====
    if (this.allBar) {
      this.allBar.map((item, index) => {
        const ts = item.userData.targetScale || 1
        tl.to(item.scale, {
          duration: 1, delay: 0.04 * index, x: ts, y: ts, z: ts, ease: "circ.out",
        }, "bar")
      })
    }
    if (this.allBarMaterial) {
      this.allBarMaterial.map((item, index) => {
        tl.to(item, { duration: 1, delay: 0.04 * index, opacity: 1, ease: "circ.out" }, "bar")
      })
    }
    if (this.allGuangquan) {
      this.allGuangquan.map((item, index) => {
        if (!item?.children) return
        // ✅ 让所有子元素都 scale 0→1 入场（兼容 createQuan 的 2 plane + createGradualBar 的 3 plane）
        item.children.forEach((child) => {
          tl.to(child.scale, { duration: 1, delay: 0.04 * index, x: 1, y: 1, z: 1, ease: "circ.out" }, "bar")
        })
        // 呼吸缩放已移除（参考项目本身只有持续自转，无 scale/opacity 呼吸）
        // 圆环保持入场 0→1 弹入后稳定显示，只保留 mesh1.rotation.z 的持续自转
      })
    }

    // ===== ✅ 飞线 显示（在光柱动画完成时统一出现） =====
    //    createScatter / createInfoPoint 已删除，无需切换它们的可见性 / 启动自循环
    tl.add(() => {
      if (this.flyLineGroup) this.flyLineGroup.visible = true
    }, "bar+=0.3")

    // ===== ✅ 光柱顶部"数值+省名+排名"标签已移除（用户要求），跳过对应渐显动画 =====

    setTimeout(() => {
      if (this.animateTl) {
        this.animateTl.play()
      }
    }, 500)
  }

  initEnvironment() {
    let sun = new AmbientLight(0xffffff, 5)
    this.scene.add(sun)
    let directionalLight = new DirectionalLight(0xffffff, 5)
    directionalLight.position.set(-30, 6, -8)
    directionalLight.castShadow = true
    directionalLight.shadow.radius = 20
    directionalLight.shadow.mapSize.width = 1024
    directionalLight.shadow.mapSize.height = 1024
    this.scene.add(directionalLight)
    this.createPointLight({ intensity: 800, distance: 10000, x: -9, y: 3, z: -3 })
    this.createPointLight({ intensity: 200, distance: 10000, x: 0, y: 2, z: 5 })
  }

  createPointLight(p) {
    const light = new PointLight(0x1d5e5e, p.intensity, p.distance)
    light.position.set(p.x, p.y, p.z)
    this.scene.add(light)
  }

  createMap() {
    let mapGroup = new Group()
    let focusMapGroup = new Group()
    this.focusMapGroup = focusMapGroup

    try {
      let { china, chinaTopLine } = this.createChina()
      let { map, mapTop, mapLine } = this.createProvince()

      if (china) china.setParent(mapGroup)
      if (chinaTopLine) chinaTopLine.setParent(mapGroup)

      this.createDiffuse()

      if (map) map.setParent(focusMapGroup)
      if (mapTop) mapTop.setParent(focusMapGroup)
      if (mapLine) mapLine.setParent(focusMapGroup)

      // ✅ 内蒙古自治区 3D 组添加到 focusMapGroup
      if (this.imMapGroup && typeof this.imMapGroup.add === "function") {
        focusMapGroup.add(this.imMapGroup)
      }
      if (this.imMapTopGroup && typeof this.imMapTopGroup.add === "function") {
        focusMapGroup.add(this.imMapTopGroup)
      }
      if (this.imMapLineGroup && typeof this.imMapLineGroup.add === "function") {
        focusMapGroup.add(this.imMapLineGroup)
      }

      // ✅ 内蒙古顶部光晕已删除（用户要求去掉悬浮的色块）,_createIMGlow 现在是 no-op
    } catch (e) {
      console.error("[Map] createMap 内部异常:", e)
    }

    focusMapGroup.position.set(0, 0, -0.01)
    focusMapGroup.scale.set(1, 1, 0.001)
    mapGroup.add(focusMapGroup)
    mapGroup.rotation.x = -Math.PI / 2
    mapGroup.position.set(0, -1.0, MAP_SCREEN_OFFSET_Z)
    mapGroup.visible = !this.mapHiddenAtStart
    this.mapGroupRef = mapGroup
    this.scene.add(mapGroup)
  }

  createChina() {
    let params = { chinaBgMaterialColor: "#152c47", lineColor: "#3f82cd" }
    let chinaGeoData = unwrapDefault(this.geoJsonData) || unwrapDefault(this.assets?.instance?.getResource("china"))

    if (!chinaGeoData?.features || !Array.isArray(chinaGeoData.features)) {
      console.error("[Map] chinaGeoData 无效:", chinaGeoData)
      return { china: null, chinaTopLine: null }
    }

    let chinaBgMaterial = new MeshLambertMaterial({ color: new Color(params.chinaBgMaterialColor), transparent: true, opacity: 1 })
    let china = new BaseMap(this, {
      data: chinaGeoData, geoProjectionCenter: this.geoProjectionCenter,
      geoProjectionScale: this.geoProjectionScale, merge: true, material: chinaBgMaterial, renderOrder: 2,
    })
    let chinaTopLineMaterial = new LineBasicMaterial({ color: params.lineColor })
    let chinaTopLine = new Line(this, {
      data: chinaGeoData, geoProjectionCenter: this.geoProjectionCenter,
      geoProjectionScale: this.geoProjectionScale, material: chinaTopLineMaterial, renderOrder: 3,
    })
    chinaTopLine.lineGroup.position.z += 0.01
    return { china, chinaTopLine }
  }

  createProvince() {
    let mapJsonData = unwrapDefault(this.geoJsonData) || unwrapDefault(this.assets?.instance?.getResource("mapJson"))

    if (!mapJsonData?.features || !Array.isArray(mapJsonData.features)) {
      console.error("[Map] mapJsonData 无效:", mapJsonData)
      return { map: null, mapTop: null, mapLine: null }
    }

    // ✅ 兜底:如果构造函数里没调用 _fitChinaProjection(geoJsonData 当时为 null),
    //   现在拿到了正确的 mapJsonData,重新同步 geoJsonData 并调用
    if (mapJsonData !== this.geoJsonData) {
      this.geoJsonData = mapJsonData
      this._fitChinaProjection()
    }

    // ✅ 关键修复：transfromMapGeoJSON 把 Polygon 类型（内蒙古唯一 Polygon feature）
    //   的 coordinates [outerRing] 转成 [[outerRing]]，否则 ExtrudeMap 会把外环当 ring 数组
    //   处理（length<3）静默失败，导致内蒙古 3D 块体不显示
    mapJsonData = transfromMapGeoJSON(mapJsonData)

    // ✅ 将 GeoJSON 特征分离:内蒙古自治区 vs 其他省份
    const imFeatures = mapJsonData.features.filter(f => f.properties?.name === "内蒙古自治区")
    const otherFeatures = mapJsonData.features.filter(f => f.properties?.name !== "内蒙古自治区")

    const otherGeoJson = { type: "FeatureCollection", features: otherFeatures }
    const hasIM = imFeatures.length > 0
    const imGeoJson = { type: "FeatureCollection", features: imFeatures }

    let [topMaterial, sideMaterial] = this.createProvinceMaterial()
    this.focusMapTopMaterial = topMaterial
    this.focusMapSideMaterial = sideMaterial

    // ✅ 其他省份 - 使用默认深度 0.8
    let map = new ExtrudeMap(this, {
      geoProjectionCenter: this.geoProjectionCenter, geoProjectionScale: this.geoProjectionScale,
      position: new Vector3(0, 0, 0.11), data: otherGeoJson, depth: this.depth,
      topFaceMaterial: topMaterial, sideMaterial: sideMaterial, renderOrder: 9,
    })

    // ========== 内蒙古 3D 增强（修复版：简单可靠 emissive 材质，保证侧面显示） ==========
    const imDepth = 3.5

    // ✅ 内蒙古顶面：亮青绿发光
    let imTopMaterial = new MeshLambertMaterial({
      color: new Color(0x1a9e8c),
      transparent: true,
      opacity: 0,
      fog: false,
      side: DoubleSide,
      emissive: new Color(0x0d5a50),
      emissiveIntensity: 0.6,
    })
    this.imTopMaterial = imTopMaterial

    // ✅ 内蒙古侧面：深青绿 + 发光 + 滚动纹理
    let imSideMaterial = new MeshStandardMaterial({
      color: new Color(0x14c8b0),
      fog: false,
      opacity: 0,
      transparent: true,
      side: DoubleSide,
      emissive: new Color(0x0a6a5e),
      emissiveIntensity: 0.8,
      metalness: 0.3,
      roughness: 0.4,
    })
    let imSideMap = this.getResource("side")
    if (imSideMap) {
      const imSideTexture = imSideMap.clone()
      imSideTexture.needsUpdate = true
      imSideTexture.wrapS = RepeatWrapping
      imSideTexture.wrapT = RepeatWrapping
      imSideTexture.repeat.set(1, 2.0)
      imSideTexture.offset.y += 0.065
      imSideMaterial.map = imSideTexture
      this.time.on("tick", () => { imSideTexture.offset.y += 0.008 })
    }
    this.imSideMaterial = imSideMaterial

    // ✅ 内蒙古 3D 挤出块体（专属材质）
    let imMap = null
    if (hasIM) {
      imMap = new ExtrudeMap(this, {
        geoProjectionCenter: this.geoProjectionCenter, geoProjectionScale: this.geoProjectionScale,
        position: new Vector3(0, 0, 0.11), data: imGeoJson, depth: imDepth,
        topFaceMaterial: imTopMaterial, sideMaterial: imSideMaterial, renderOrder: 10,
      })
    }

    // ===== 通用顶面材质（其他省份） =====
    let faceMaterial = new MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 })
    new GradientShader(faceMaterial, { uColor1: 0x12bbe0, uColor2: 0x0094b5 })
    this.defaultMaterial = faceMaterial
    this.defaultLightMaterial = this.defaultMaterial.clone()
    this.defaultLightMaterial.color = new Color("rgba(115,208,255,1)")
    this.defaultLightMaterial.opacity = 0.8

    // ===== 内蒙古专属顶面发光材质 =====
    let imFaceMaterial = new MeshStandardMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      emissive: new Color(0x0f6a5e),
      emissiveIntensity: 0.5,
    })
    new GradientShader(imFaceMaterial, { uColor1: 0x35e0c8, uColor2: 0x0d7fa0 })
    this.imFaceMaterial = imFaceMaterial
    this.imFaceLightMaterial = imFaceMaterial.clone()
    this.imFaceLightMaterial.emissiveIntensity = 1.0
    this.imFaceLightMaterial.opacity = 1.0

    // ✅ 其他省份顶面
    let mapTop = new BaseMap(this, {
      geoProjectionCenter: this.geoProjectionCenter, geoProjectionScale: this.geoProjectionScale,
      position: new Vector3(0, 0, this.depth + 0.22), data: otherGeoJson, material: faceMaterial, renderOrder: 2,
    })
    mapTop.mapGroup.children.forEach((group) => {
      group.children.forEach((mesh) => { if (mesh.type === "Mesh") this.eventElement.push(mesh) })
    })

    // ✅ 内蒙古顶面 - 更高 z 位置避免 z-fighting，使用专属发光材质
    let imMapTop = null
    if (hasIM) {
      imMapTop = new BaseMap(this, {
        geoProjectionCenter: this.geoProjectionCenter, geoProjectionScale: this.geoProjectionScale,
        position: new Vector3(0, 0, imDepth + 0.22), data: imGeoJson, material: imFaceMaterial, renderOrder: 2,
      })
      imMapTop.mapGroup.children.forEach((group) => {
        group.children.forEach((mesh) => {
          if (mesh.type === "Mesh") {
            this.eventElement.push(mesh)
            mesh.userData.isInnerMongolia = true  // ✅ 标记，hover 时用专属材质
          }
        })
      })
    }

    // ✅ 其他省份描边（白色）
    this.mapLineMaterial = new LineBasicMaterial({ color: 0xffffff, opacity: 0, transparent: true, fog: false })
    let mapLine = new Line(this, {
      geoProjectionCenter: this.geoProjectionCenter, geoProjectionScale: this.geoProjectionScale,
      data: otherGeoJson, material: this.mapLineMaterial, renderOrder: 3,
    })
    mapLine.lineGroup.position.z += this.depth + 0.23

    // ✅ 内蒙古描边 - 亮青白，醒目区分
    let imMapLine = null
    if (hasIM) {
      let imMapLineMaterial = new LineBasicMaterial({ color: 0x7fffe0, opacity: 0, transparent: true, fog: false })
      imMapLine = new Line(this, {
        geoProjectionCenter: this.geoProjectionCenter, geoProjectionScale: this.geoProjectionScale,
        data: imGeoJson, material: imMapLineMaterial, renderOrder: 3,
      })
      imMapLine.lineGroup.position.z += imDepth + 0.23
      this.imMapLineMaterial = imMapLineMaterial
    }

    // ✅ 保存内蒙古专属组,在 createMap 中添加到 focusMapGroup
    if (hasIM && imMap && imMap.mapGroup) {
      this.imMapGroup = imMap.mapGroup
    }
    if (hasIM && imMapTop && imMapTop.mapGroup) {
      this.imMapTopGroup = imMapTop.mapGroup
    }
    if (hasIM && imMapLine && imMapLine.lineGroup) {
      this.imMapLineGroup = imMapLine.lineGroup
    }

    return { map, mapTop, mapLine }
  }

  // ✅ 内蒙古顶部光晕（呼吸动画）已删除 - 用户要求去掉那个悬浮的色块
  //    _createIMGlow 函数保留为空方法,防止外部残留引用报错
  _createIMGlow(parent) {
    // no-op
  }

  createProvinceMaterial() {
    let topMaterial = new MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0, fog: false, side: DoubleSide })
    topMaterial.onBeforeCompile = (shader) => {
      shader.uniforms = { ...shader.uniforms, uColor1: { value: new Color(0x2a6e92) }, uColor2: { value: new Color(0x102736) } }
      shader.vertexShader = shader.vertexShader.replace("void main() {", `attribute float alpha; varying vec3 vPosition; varying float vAlpha; void main() { vAlpha = alpha; vPosition = position;`)
      shader.fragmentShader = shader.fragmentShader.replace("void main() {", `varying vec3 vPosition; varying float vAlpha; uniform vec3 uColor1; uniform vec3 uColor2; void main() {`)
      shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
        #ifdef OPAQUE\n diffuseColor.a = 1.0;\n #endif
        #ifdef USE_TRANSMISSION\n diffuseColor.a *= transmissionAlpha + 0.1;\n #endif
        vec3 gradient = mix(uColor1, uColor2, vPosition.x/15.78);
        outgoingLight = outgoingLight*gradient;
        float topAlpha = 0.5;
        if(vPosition.z>0.3){ diffuseColor.a *= topAlpha; }
        gl_FragColor = vec4(outgoingLight, diffuseColor.a);
      `)
    }
    let sideMap = this.getResource("side")
    if (!sideMap) { console.warn("[Map] side 纹理加载失败"); return [topMaterial, null] }
    sideMap.wrapS = RepeatWrapping; sideMap.wrapT = RepeatWrapping; sideMap.repeat.set(1, 1.5); sideMap.offset.y += 0.065
    let sideMaterial = new MeshStandardMaterial({ color: 0xffffff, map: sideMap, fog: false, opacity: 0, side: DoubleSide })
    this.time.on("tick", () => { sideMap.offset.y += 0.005 })
    sideMaterial.onBeforeCompile = (shader) => {
      shader.uniforms = { ...shader.uniforms, uColor1: { value: new Color(0x2a6e92) }, uColor2: { value: new Color(0x2a6e92) } }
      shader.vertexShader = shader.vertexShader.replace("void main() {", `attribute float alpha; varying vec3 vPosition; varying float vAlpha; void main() { vAlpha = alpha; vPosition = position;`)
      shader.fragmentShader = shader.fragmentShader.replace("void main() {", `varying vec3 vPosition; varying float vAlpha; uniform vec3 uColor1; uniform vec3 uColor2; void main() {`)
      shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
        #ifdef OPAQUE\n diffuseColor.a = 1.0;\n #endif
        #ifdef USE_TRANSMISSION\n diffuseColor.a *= transmissionAlpha + 0.1;\n #endif
        vec3 gradient = mix(uColor1, uColor2, vPosition.z/1.2);
        outgoingLight = outgoingLight*gradient;
        gl_FragColor = vec4(outgoingLight, diffuseColor.a);
      `)
    }
    return [topMaterial, sideMaterial]
  }

  // ✅ 全国看板:每个省份一个散点
  createProvinceScatter() {
    if (!provincesData?.length) return
    this.provinceScatterSprites = []
    this.provinceScatterLabels = []  // ✅ label3d 标签列表（与 sprite 一一对应）

    const group = new Group()
    // ✅ 与 3D 块体 mapGroup 完全一致：rotation + position
    //    原 y=-0.05 跟 3D 块体 y=-1.0 差 0.95,导致省级散点比 3D 块体高 0.95,错位
    group.position.set(0, -1.0, MAP_SCREEN_OFFSET_Z)
    group.rotation.x = -Math.PI / 2
    group.visible = false  // 初始隐藏,等地图放大完成后才显示
    this.scene.add(group)
    this.provinceScatterGroup = group

    const texture = this.getResource("point")
    if (!texture) {
      console.warn("[Map] point 纹理缺失,无法创建省份散点")
      return
    }

    // ✅ 触发 polylabel 视觉中心计算,缓存到 this._visualCenters 供 _pickCoord 用
    this._computeProvinceVisualCenters()
    const [mapCenterX, mapCenterY] = this.geoProjection(this.geoProjectionCenter)

    // ✅ 计算 top 7 名单（与 createFlyLine / createBar 对齐）
    //    这 7 个省有光柱,彩色小坐标需要在投影平面上 y 方向 +0.5 偏移出光柱范围
    const top7Names = new Set(
      sortByValue([...this.provinceData])
        .filter((item, index) => index < 7)
        .map((item) => item.name)
    )

    provincesData.forEach((province, index) => {
      // ✅ 走 _pickCoord 链路：polylabel → centroid → center,带 geoJsonData bbox 安全检查
      //    确保坐标落在地图 bbox 内,避免"内蒙古跑到地图北边外"等溢出
      let baseCoord = this._pickCoord(province)
      // ✅ 内蒙古特殊处理：centroid[114.077, 44.331]纬度太靠北，默认相机角度下散点会跑到
      //    地图北边界外(标题上方)。southShift 让纬度下移 1.8°(约 200km,在内蒙古多边形内),
      //    投影后在默认角度稳稳落在内蒙古区域内,"站立"和"默认"两种状态表现一致。
      if (province.name === "内蒙古自治区" && Array.isArray(baseCoord) && baseCoord.length === 2) {
        const southShift = 1.8
        baseCoord = [baseCoord[0], baseCoord[1] - southShift]
      }
      if (!baseCoord) return
      const color = getProvinceScatterColor(province.name)
      const material = new SpriteMaterial({
        map: texture,
        color: new Color(color),
        fog: false,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      })
      const sprite = new Sprite(material)
      sprite.renderOrder = 24
      sprite.scale.set(0.45, 0.45, 0.45)

      // 相对投影坐标
      const [projX, projY] = this.geoProjection(baseCoord)
      // ✅ top 7 省：y 方向 +0.5(往南挪出光柱范围),其他省保持原位
      //    偏移量小于省半径(0.5 单位远小于 5+ 单位的中国省平均跨度),仍落在省多边形内
      const offsetY = top7Names.has(province.name) ? 0.5 : 0
      const relX = projX - mapCenterX
      const relY = -(projY - mapCenterY) + offsetY
      // ✅ z 改为 this.depth + 0.45（与光柱底面、焦点环齐平）,group 旋转 -PI/2 后世界 y = 0.25
      //    原 z=0 → 世界 y=-1,沉到 3D 块体底部,被块体挡住,鼠标射线打不到 → tip 不显示
      //    改 z=depth+0.45 → 世界 y=0.25,在块体顶面上方,不会被挡,hover 能正常触发
      sprite.position.set(relX, relY, this.depth + 0.45)
      sprite.userData = {
        type: "provinceScatter",
        provinceName: province.name,
        enName: province.enName,
        relX, relY,
        index,
      }

      // ✅ label3d 黑色 tip（完全照搬 5173 E:\ThreeProject createInfoPoint 的 infoLabel 实现）
      //    - CSS3DSprite 始终面向相机,跟随相机缩放/旋转
      //    - 位置: sprite 正上方 depth+1.9,浮在地图上方
      //    - 内容: 完全照搬 .info-point 的 4 角折线 + 3 条小杠 + 3 行 content-item
      //    - 触发: hover 立即显示,mouseout 隐藏（不做 5173 的自循环 — 用户明确不要）
      const label = this.label3d.create("", "info-point province-scatter-tip", true)
      label.init(this._buildProvinceScatterTipHTML(province), new Vector3(relX, relY, this.depth + 1.9))
      // ✅ 跟 5173 完全一致: scale=0.015, axis="x" (默认 axisRotation=PI/2 让 HTML 朝向正确)
      this.label3d.setLabelStyle(label, 0.015, "x")
      label.setParent(group)
      label.hide()  // 默认隐藏,等 hover 显示

      // ✅ 加入交互
      try {
        this.interactionManager.add(sprite)
        sprite.addEventListener("mouseover", (ev) => {
          document.body.style.cursor = "pointer"
          label.show()
        })
        sprite.addEventListener("mouseout", () => {
          document.body.style.cursor = "default"
          label.hide()
        })
      } catch (e) { /* 容错 */ }

      group.add(sprite)
      this.provinceScatterSprites.push({ sprite, province, color, label })
      this.provinceScatterLabels.push(label)
    })
  }

  /**
   * ✅ 完全照搬 5173 E:\ThreeProject createInfoPoint 中 infoLabel 的 HTML 结构
   *    - info-point-wrap 提供左/右上角装饰线
   *    - info-point-wrap-inner 提供左/右下角装饰线
   *    - info-point-line 右上行三条小杠
   *    - info-point-content 三行 content-item: 名称/指标/等级
   *    视觉样式由 map.vue 的 .info-point CSS 提供（4 角折线 170×106 黑底卡 + #17e5c3 小杠）
   */
  _buildProvinceScatterTipHTML(province) {
    const tab = this.currentTab || "vision"
    const tabField = this.tabFieldMap[tab] || this.tabFieldMap.vision
    const data = getProvinceTabData(province.name, tab)
    const tabLabel = tabField.label
    const provinceName = province.name
    return `
      <div class="info-point-wrap">
        <div class="info-point-wrap-inner">
          <div class="info-point-line">
            <div class="line"></div>
            <div class="line"></div>
            <div class="line"></div>
          </div>
          <div class="info-point-content">
            <div class="content-item">
              <span class="label">名称</span>
              <span class="value">${provinceName}</span>
            </div>
            <div class="content-item">
              <span class="label">${tabLabel}</span>
              <span class="value" style="color:${data.color};text-shadow:0 0 6px ${data.color}80">${data.value.toFixed(1)}%</span>
            </div>
            <div class="content-item">
              <span class="label">等级</span>
              <span class="value" style="color:${data.color}">${data.level}</span>
            </div>
          </div>
        </div>
      </div>
    `
  }

  /**
   * ✅ 切换 tab 时刷新所有 label3d 的 HTML（让"近视率/龋齿率/..."指标和等级颜色跟 tab 匹配）
   *    因为 label3d 的内容在 create 时就 init 进 element.innerHTML,后续切 tab 必须手动更新
   */
  refreshProvinceScatterLabels() {
    if (!this.provinceScatterLabels?.length) return
    this.provinceScatterLabels.forEach((label, i) => {
      const entry = this.provinceScatterSprites?.[i]
      if (!entry?.province || !label?.element) return
      label.element.innerHTML = this._buildProvinceScatterTipHTML(entry.province)
    })
  }

  // ✅ 用 GeoJSON + polylabel 算法算每个省份"视觉中心"
  //    性能优化：粗扫 2°（代替 1°），refine 0.5°（代替 0.1°），
  //    对大省份（内蒙古/新疆/西藏）bbox 跨度 30° 的 polylabel 计算量降低 25 倍
  _computeProvinceVisualCenters() {
    const result = {}
    if (!this.geoJsonData?.features?.length) return result

    // ✅ 在内部用 transfromMapGeoJSON 转一份,避免污染 this.geoJsonData
    //    transfromMapGeoJSON 把 Polygon 转成 MultiPolygon 结构,统一处理
    const safeGeo = transfromMapGeoJSON(JSON.parse(JSON.stringify(this.geoJsonData)))

    const featureMap = {}
    for (const feature of safeGeo.features) {
      const name = feature.properties?.name
      if (name && !featureMap[name]) featureMap[name] = feature
    }

    // ✅ 大省名单:bbox 跨度大,polylabel 简单实现容易把视觉中心算到多边形外/边界
    //    (例如内蒙古横跨 30° 经度,polylabel 可能落到西部窄长突出部分或最北)
    //    _computeProvinceVisualCenters / _pickCoord / _createIMGlow 都直接用 centroid 兜底
    const _BIG_PROVINCES = new Set([
      "内蒙古自治区", "新疆维吾尔自治区", "西藏自治区", "甘肃省", "青海省",
    ])

    provincesData.forEach((province) => {
      const name = province.name
      // ✅ 大省直接用 centroid 兜底,不走 polylabel
      if (_BIG_PROVINCES.has(name)) {
        if (Array.isArray(province.centroid) && province.centroid.length === 2) {
          result[name] = province.centroid
        } else if (Array.isArray(province.center) && province.center.length === 2) {
          result[name] = province.center
        }
        return
      }
      const feature = featureMap[name]
      if (!feature) return

      const geom = feature.geometry
      if (!geom) return

      const outerRings = []
      // ✅ 统一处理 Polygon 和 MultiPolygon:
      //    - MultiPolygon: coordinates = [[outerRing, hole1, ...], ...]
      //    - Polygon (transfrom 后): coordinates = [[outerRing, hole1, ...]]
      //    - Polygon (未 transfrom): coordinates = [outerRing, hole1, ...]
      //    每种情况都要拿到 outerRing (一个 ring = [[lng, lat], [lng, lat], ...])
      const tryAddOuterRing = (ring) => {
        if (Array.isArray(ring) && Array.isArray(ring[0]) && typeof ring[0][0] === "number") {
          // ring 是 [pt1, pt2, ...] 形式 — 这是 outerRing
          outerRings.push(ring)
        } else if (Array.isArray(ring) && Array.isArray(ring[0]) && Array.isArray(ring[0][0])) {
          // ring 是 polygon 形式 [outerRing, hole1, ...] — 取 outerRing = ring[0]
          outerRings.push(ring[0])
        }
      }

      if (geom.type === "MultiPolygon") {
        for (const poly of geom.coordinates) {
          if (Array.isArray(poly) && Array.isArray(poly[0])) tryAddOuterRing(poly[0])
        }
      } else if (geom.type === "Polygon") {
        // 兼容原始 Polygon 和 transfrom 后的 Polygon
        // 原始: coordinates = [outerRing, hole1, ...] — coordinates[0] 是 outerRing
        // transfrom 后: coordinates = [[outerRing, hole1, ...]] — coordinates[0] 是 polygon
        if (Array.isArray(geom.coordinates?.[0])) {
          tryAddOuterRing(geom.coordinates[0])
        }
      }
      if (!outerRings.length) return

      let bestRing = null
      let bestArea = -1
      for (const ring of outerRings) {
        const a = Math.abs(this._ringSignedArea(ring))
        if (a > bestArea) {
          bestArea = a
          bestRing = ring
        }
      }
      if (!bestRing) return

      // ✅ 性能优化：粗扫 2°（代替 1°），refine 0.5°（代替 0.1°）
      //    对大省份 bbox 30° 范围,polylabel 计算量降低 25 倍
      const pole = this._polylabelInRing(bestRing, 2.0, 0.5)
      if (pole) {
        result[name] = pole
        return
      }
      const c = this._ringCentroid(bestRing)
      if (c) result[name] = c
    })
    return result
  }

  /**
   * polylabel 算法：找离边界最远的内部点（视觉中心）
   * @param {Array} ring 外环 [[lng, lat], [lng, lat], ...]
   * @param {number} coarseStep 粗扫步长（度），默认 2°
   * @param {number} fineStep 精扫步长（度），默认 0.5°
   */
  _polylabelInRing(ring, coarseStep = 2.0, fineStep = 0.5) {
    let minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity
    for (const p of ring) {
      if (p[0] < minLng) minLng = p[0]
      if (p[0] > maxLng) maxLng = p[0]
      if (p[1] < minLat) minLat = p[1]
      if (p[1] > maxLat) maxLat = p[1]
    }
    let best = this._polylabelSearch(ring, minLng, minLat, maxLng, maxLat, coarseStep)
    if (!best) return null
    const refine = this._polylabelSearch(
      ring,
      best[0] - coarseStep, best[1] - coarseStep, best[0] + coarseStep, best[1] + coarseStep, fineStep
    )
    return refine || best
  }

  _polylabelSearch(ring, minLng, minLat, maxLng, maxLat, step) {
    let best = null
    let bestDist = -1
    for (let lng = minLng; lng <= maxLng; lng += step) {
      for (let lat = minLat; lat <= maxLat; lat += step) {
        const point = [lng, lat]
        if (!this._pointInRing(point, ring)) continue
        const d = this._pointToRingMinDistance(point, ring)
        if (d > bestDist) {
          bestDist = d
          best = point
        }
      }
    }
    return best
  }

  _pointInRing(point, ring) {
    const [px, py] = point
    let inside = false
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1]
      const xj = ring[j][0], yj = ring[j][1]
      if ((yi > py) !== (yj > py)) {
        const xIntersect = (xj - xi) * (py - yi) / (yj - yi) + xi
        if (px < xIntersect) inside = !inside
      }
    }
    return inside
  }

  _pointToRingMinDistance(point, ring) {
    const [px, py] = point
    let minD2 = Infinity
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const x1 = ring[j][0], y1 = ring[j][1]
      const x2 = ring[i][0], y2 = ring[i][1]
      const dx = x2 - x1, dy = y2 - y1
      const len2 = dx * dx + dy * dy
      let t = len2 > 0 ? ((px - x1) * dx + (py - y1) * dy) / len2 : 0
      t = Math.max(0, Math.min(1, t))
      const projX = x1 + t * dx, projY = y1 + t * dy
      const ex = px - projX, ey = py - projY
      const d2 = ex * ex + ey * ey
      if (d2 < minD2) minD2 = d2
    }
    return Math.sqrt(minD2)
  }

  _ringSignedArea(ring) {
    let a = 0
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1])
    }
    return a / 2
  }

  _ringCentroid(ring) {
    let cx = 0, cy = 0, a = 0
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1]
      const xj = ring[j][0], yj = ring[j][1]
      const f = xi * yj - xj * yi
      a += f
      cx += (xi + xj) * f
      cy += (yi + yj) * f
    }
    a /= 2
    if (Math.abs(a) < 1e-10) return null
    cx /= (6 * a)
    cy /= (6 * a)
    return [cx, cy]
  }

  _getSpriteScreenPos(sprite) {
    if (!sprite || !this.camera?.instance || !this.sizes) return null
    const worldPos = sprite.getWorldPosition(new Vector3())
    const ndc = worldPos.clone().project(this.camera.instance)
    const width = this.sizes.width || window.innerWidth
    const height = this.sizes.height || window.innerHeight
    return {
      x: (ndc.x * 0.5 + 0.5) * width,
      y: (-ndc.y * 0.5 + 0.5) * height,
    }
  }

  _projectToScreen(worldPos) {
    const vec = worldPos.clone().project(this.camera.instance)
    const width = this.sizes?.width || window.innerWidth
    const height = this.sizes?.height || window.innerHeight
    return {
      x: (vec.x * 0.5 + 0.5) * width,
      y: (-vec.y * 0.5 + 0.5) * height,
      z: vec.z,
    }
  }

  createProvinceHoverLabel() {
    if (this.hoverLabel) return this.hoverLabel
    const div = document.createElement("div")
    div.className = "province-hover-label"
    div.style.cssText = `
      position: fixed;
      pointer-events: none;
      background: rgba(0, 20, 40, 0.95);
      border: 1px solid rgba(48, 220, 255, 0.8);
      border-radius: 4px;
      padding: 6px 12px;
      color: #fff;
      font-size: 14px;
      font-weight: 600;
      white-space: nowrap;
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.8);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.6);
      z-index: 99999;
      transform: translate(-50%, -130%);
      transition: opacity 0.12s;
      display: none;
    `
    document.body.appendChild(div)
    this.hoverLabel = div
    return div
  }

  showProvinceHoverLabel(name, event, worldPos = null) {
    if (!this.hoverLabel) this.createProvinceHoverLabel()
    this.hoverLabel.textContent = name
    this.hoverLabel.style.display = "block"
    this.updateProvinceHoverLabelPosition(event, worldPos)
  }

  updateProvinceHoverLabelPosition(event, worldPos = null) {
    if (!this.hoverLabel) return
    let x, y
    if (worldPos) {
      const screen = this._projectToScreen(worldPos)
      x = screen.x
      y = screen.y
      this.hoverLabel.style.transform = "translate(-50%, -50%)"
    } else {
      x = event?.clientX ?? event?.touches?.[0]?.clientX ?? 0
      y = event?.clientY ?? event?.touches?.[0]?.clientY ?? 0
      this.hoverLabel.style.transform = "translate(-50%, -130%)"
    }
    this.hoverLabel.style.left = `${x}px`
    this.hoverLabel.style.top = `${y}px`
  }

  hideProvinceHoverLabel() {
    if (this.hoverLabel) this.hoverLabel.style.display = "none"
  }

  // ✅ 内蒙古 hover 用专属材质
  createEvent() {
    let objectsHover = []
    const reset = (mesh) => {
      if (!mesh) return
      mesh.traverse((obj) => {
        if (obj.isMesh) {
          if (obj.userData?.isInnerMongolia) {
            obj.material = this.imFaceMaterial || this.defaultMaterial
          } else {
            obj.material = this.defaultMaterial
          }
        }
      })
    }
    const move = (mesh) => {
      if (!mesh) return
      mesh.traverse((obj) => {
        if (obj.isMesh) {
          if (obj.userData?.isInnerMongolia) {
            obj.material = this.imFaceLightMaterial || this.defaultLightMaterial
          } else {
            obj.material = this.defaultLightMaterial
          }
        }
      })
    }

    ;(this.eventElement || []).forEach((mesh) => {
      if (!mesh) return
      this.interactionManager.add(mesh)
      mesh.addEventListener("mousedown", (ev) => {
        emitter.$emit("map-province-click", { province: ev.target.userData.name })
      })
      mesh.addEventListener("mouseover", (event) => {
        if (event?.target?.parent && !objectsHover.includes(event.target.parent)) {
          objectsHover.push(event.target.parent)
        }
        document.body.style.cursor = "pointer"
        move(event.target.parent)
        const provinceName = event.target?.userData?.name
        if (provinceName) {
          this.showProvinceLabel(provinceName)
        }
      })
      mesh.addEventListener("mouseout", (event) => {
        const provinceName = event.target?.userData?.name
        if (provinceName) {
          this.hideProvinceLabel(provinceName)
        }
        objectsHover = objectsHover.filter((n) => n?.userData?.name !== event.target.parent?.userData?.name)
        reset(event.target.parent)
        document.body.style.cursor = "default"
      })
    })

    const onCanvasPointerLeave = () => {
      objectsHover = []
      this.clicked = false
      document.body.style.cursor = "default"
      if (this.provinceLabelMap) {
        Object.keys(this.provinceLabelMap).forEach((name) => {
          this.hideProvinceLabel(name)
        })
      }
    }
    if (this.canvas) {
      this.canvas.addEventListener("pointerleave", onCanvasPointerLeave)
      this._onCanvasPointerLeave = onCanvasPointerLeave
    }
  }

  showProvinceLabel(provinceName) {
    const label = this.provinceLabelMap?.[provinceName]
    if (!label) return
    if (this.labelGroup && label.parent !== this.labelGroup) {
      this.labelGroup.add(label)
    }
    label.visible = true
    if (label.element) {
      label.element.style.visibility = "visible"
      label.element.style.display = ""
    }
  }

  hideProvinceLabel(provinceName) {
    const label = this.provinceLabelMap?.[provinceName]
    if (!label) return
    if (this.labelGroup && label.parent === this.labelGroup) {
      this.labelGroup.remove(label)
    }
    const cameraEl = this.label3d?.css3dRender?.domElement
    if (cameraEl && label.element && label.element.parentNode === cameraEl) {
      cameraEl.removeChild(label.element)
    }
    label.visible = false
    if (label.element) {
      label.element.style.visibility = "hidden"
      label.element.style.display = "none"
    }
  }

  hideAllProvinceLabels() {
    if (!this.provinceLabelMap) return
    const cameraEl = this.label3d?.css3dRender?.domElement
    Object.values(this.provinceLabelMap).forEach(label => {
      if (!label) return
      if (this.labelGroup && label.parent === this.labelGroup) {
        this.labelGroup.remove(label)
      }
      if (cameraEl && label.element && label.element.parentNode === cameraEl) {
        cameraEl.removeChild(label.element)
      }
      label.visible = false
      if (label.element) {
        label.element.style.visibility = "hidden"
        label.element.style.display = "none"
      }
    })
  }

  createDiffuse() {
    let geometry = new PlaneGeometry(200, 200)
    let material = new MeshBasicMaterial({ color: 0x000000, depthWrite: false, transparent: true, blending: CustomBlending })
    material.blendEquation = AddEquation; material.blendSrc = DstColorFactor; material.blendDst = OneFactor
    let diffuse = new DiffuseShader({
      material, time: this.time, size: 100, diffuseSpeed: 8.0,
      diffuseColor: 0x71918e, diffuseWidth: 2.0,
      callback: (pointShader) => {
        setTimeout(() => {
          gsap.to(pointShader.uniforms.uTime, { value: 4, repeat: -1, duration: 6, ease: "power1.easeIn" })
        }, 3)
      },
    })
    let mesh = new Mesh(geometry, material)
    mesh.renderOrder = 3; mesh.rotation.x = -Math.PI / 2
    mesh.position.set(0, -3.5, MAP_SCREEN_OFFSET_Z)
    this.scene.add(mesh)
  }

  createGrid() {
    new Grid(this, { gridSize: 120, gridDivision: 40, gridColor: 0x1b4b70, shapeSize: 0.5, shapeColor: 0x2a5f8a, pointSize: 0.1, pointColor: 0x154d7d })

    this.scene.traverse((obj) => {
      if (obj.isMesh && obj.material && obj.material.transparent && obj.renderOrder === 0) {
        obj.renderOrder = 0
      }
      if ((obj.isGroup && obj.name === "Grid") || obj.name === "Grid") {
        obj.position.set(0, -5.0, MAP_SCREEN_OFFSET_Z)
        obj.traverse((child) => { child.position.y = -0.5 })
      }
    })
  }

  createBottomBg() {
    let geometry = new PlaneGeometry(20, 20)
    const texture = this.getResource("ocean")
    if (!texture) { console.warn("[Map] ocean 纹理加载失败"); return }
    texture.colorSpace = SRGBColorSpace; texture.wrapS = RepeatWrapping; texture.wrapT = RepeatWrapping; texture.repeat.set(1, 1)
    let material = new MeshBasicMaterial({ map: texture, opacity: 1, fog: false })
    let mesh = new Mesh(geometry, material)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(0, -1.5, MAP_SCREEN_OFFSET_Z)
    this.scene.add(mesh)
  }

  createWorldOutline() {
    let geometry = new PlaneGeometry(220, 120)
    const texture = this.getResource("worldLine") || this.getResource("chinaBlurLine")
    if (!texture) { console.warn("[Map] 世界边框纹理加载失败"); return }
    texture.colorSpace = SRGBColorSpace
    texture.wrapS = RepeatWrapping; texture.wrapT = RepeatWrapping
    texture.repeat.set(1, 1)
    let material = new MeshBasicMaterial({
      color: 0x2a5f8a, map: texture, transparent: true, opacity: 0.35,
      depthWrite: false, blending: AdditiveBlending,
    })
    let mesh = new Mesh(geometry, material)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(0, -0.6, MAP_SCREEN_OFFSET_Z)
    mesh.renderOrder = 1
    this.scene.add(mesh)
  }

  createWorldBg() {
    let geometry = new PlaneGeometry(260, 150)
    const texture = this.getResource("worldDark")
    if (!texture) { console.warn("[Map] worldDark 纹理加载失败"); return }
    texture.colorSpace = SRGBColorSpace
    texture.wrapS = ClampToEdgeWrapping
    texture.wrapT = ClampToEdgeWrapping
    let material = new MeshBasicMaterial({
      map: texture, color: 0x8fa8cc, transparent: true, opacity: 0.5,
      depthWrite: false, fog: false,
    })
    let mesh = new Mesh(geometry, material)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(0, -0.8, MAP_SCREEN_OFFSET_Z)
    mesh.renderOrder = 0
    this.scene.add(mesh)
  }

  createChinaBlurLine() {
    let geometry = new PlaneGeometry(200, 200)
    const texture = this.getResource("chinaBlurLine")
    if (!texture) { console.warn("[Map] chinaBlurLine 纹理加载失败"); return }
    texture.colorSpace = SRGBColorSpace; texture.wrapS = RepeatWrapping; texture.wrapT = RepeatWrapping
    texture.generateMipmaps = false; texture.minFilter = NearestFilter; texture.repeat.set(1, 1)
    let material = new MeshBasicMaterial({ color: 0x3f82cd, alphaMap: texture, transparent: true, opacity: 0.5 })
    let mesh = new Mesh(geometry, material)
    mesh.rotateX(-Math.PI / 2)
    mesh.position.set(0, -1.6, MAP_SCREEN_OFFSET_Z)
    this.scene.add(mesh)
  }

  createLabel() {
    let self = this
    let labelGroup = this.labelGroup
    let label3d = this.label3d
    let otherLabel = []
    this.provinceLabelMap = {}
    chinaData.forEach((province) => {
      let label = labelStyle01(province, label3d, labelGroup)
      if (this.labelGroup && label.parent === this.labelGroup) {
        this.labelGroup.remove(label)
      }
      label.visible = false
      if (label.element) {
        label.element.style.visibility = "hidden"
        label.element.style.display = "none"
      }
      otherLabel.push(label)
      this.provinceLabelMap[province.name] = label
    })
    let mapFocusLabel = labelStyle02({ ...this.mapFocusLabelInfo }, label3d, labelGroup)
    // ✅ iconLabel1 + iconLabel2 已删除（用户要求）：去掉 label-icon.png 的两个装饰小图标
    otherLabel.push(mapFocusLabel)
    this.otherLabel = otherLabel

    function labelStyle01(province, label3d, labelGroup) {
      let label = label3d.create("", `province-name-label`, false)
      if (label.element) {
        label.element.style.background = "transparent"
        label.element.style.backgroundImage = "none"
        label.element.style.padding = "0"
        label.element.style.border = "none"
        label.element.style.boxShadow = "none"
      }
      // ✅ 改用相对坐标 + 正确 z 偏移
      const [projX, projY] = self.geoProjection(province.center)
      const [mapCenterX, mapCenterY] = self.geoProjection(self.geoProjectionCenter)
      const relX = projX - mapCenterX
      const relY = -(projY - mapCenterY)
      label.init(`<div class="province-name-text">${province.name}</div>`, new Vector3(relX, relY, 2.7))
      label3d.setLabelStyle(label, 0.04, "x")
      label.setParent(labelGroup)
      return label
    }
    function labelStyle02(province, label3d, labelGroup) {
      let label = label3d.create("", "map-label", false)
      const [projX, projY] = self.geoProjection(province.center)
      const [mapCenterX, mapCenterY] = self.geoProjection(self.geoProjectionCenter)
      const relX = projX - mapCenterX
      const relY = -(projY - mapCenterY)

      // ✅ 关键修改: Y 偏移从 2.8 → 5.5，将标题上移到箭头指向位置
      //    如果还不够高，继续增大此值(如 6.5 / 7.0)
      //    如果太高了，减小此值(如 4.5 / 4.0)
      const TITLE_Y_OFFSET = -6.5

      label.init(
        `<div class="other-label"><span>${province.name}</span><span>${province.enName}</span></div>`,
        new Vector3(relX, relY + TITLE_Y_OFFSET, 4.0)
      )
      label3d.setLabelStyle(label, 0.015, "x")
      label.setParent(labelGroup)
      return label
    }
  }

  createRotateBorder() {
    let max = 20
    let rb1 = this.getResource("rotationBorder1")
    let rb2 = this.getResource("rotationBorder2")
    if (!rb1 || !rb2) { console.warn("[Map] rotationBorder 纹理加载失败"); return }
    let plane01 = new Plane(this, {
      width: max * 1.178, needRotate: true, rotateSpeed: 0.001,
      material: new MeshBasicMaterial({ map: rb1, color: 0x48afff, transparent: true, opacity: 0.2, side: DoubleSide, depthWrite: false, blending: AdditiveBlending }),
      position: new Vector3(0, -3.5, MAP_SCREEN_OFFSET_Z),
    })
    plane01.instance.rotation.x = -Math.PI / 2; plane01.instance.renderOrder = 15; plane01.instance.scale.set(0, 0, 0)
    plane01.setParent(this.scene)
    let plane02 = new Plane(this, {
      width: max * 1.116, needRotate: true, rotateSpeed: -0.004,
      material: new MeshBasicMaterial({ map: rb2, color: 0x48afff, transparent: true, opacity: 0.4, side: DoubleSide, depthWrite: false, blending: AdditiveBlending }),
      position: new Vector3(0, -3.5, MAP_SCREEN_OFFSET_Z),
    })
    plane02.instance.rotation.x = -Math.PI / 2; plane02.instance.renderOrder = 15; plane02.instance.scale.set(0, 0, 0)
    plane02.setParent(this.scene)
    this.rotateBorder1 = plane01.instance
    this.rotateBorder2 = plane02.instance
  }

  geoProjection(args) {
    return geoMercator().center(this.geoProjectionCenter).scale(this.geoProjectionScale).translate([0, 0])(args)
  }

  /**
   * ✅ 按实际地理位置提取坐标
   *    优先级：_visualCenters[name](polylabel 视觉中心) > centroid(质心) > center(中心) > [lng, lat]
   *    关键：用 polylabel 算的视觉中心替代 provincesData 的手写 centroid,
   *    解决"重庆光柱跑到中国地图北边"等位置错位问题
   *    createBar / createScatter / createInfoPoint / createFlyLine 共用
   */
  _pickCoord(d) {
    if (!d) return null
    // ✅ 大省名单:bbox 跨度大,polylabel 简单实现容易把视觉中心算到多边形外/边界
    //    (例如内蒙古横跨 30° 经度,polylabel 可能落到西部窄长突出部分)
    //    这些省直接用 centroid 兜底,更稳定
    const _BIG_PROVINCES = new Set([
      "内蒙古自治区", "新疆维吾尔自治区", "西藏自治区", "甘肃省", "青海省",
    ])
    // 1️⃣ 优先：polylabel 算的视觉中心（基于 GeoJSON 真实多边形）
    //    大省跳过,直接走 centroid
    if (d.name && this._visualCenters && !_BIG_PROVINCES.has(d.name)) {
      const vc = this._visualCenters[d.name]
      if (Array.isArray(vc) && vc.length === 2 && isFinite(vc[0]) && isFinite(vc[1])) {
        // ✅ 安全检查：vc 必须在 geoJsonData 的 bbox 内,否则 fallback 到质心
        if (this._isCoordInMapBbox(vc)) return vc
      }
    }
    // 2️⃣ 次优：centroid（数据中预计算的质心）
    if (Array.isArray(d.centroid) && d.centroid.length === 2 && isFinite(d.centroid[0]) && isFinite(d.centroid[1])) {
      return d.centroid
    }
    // 3️⃣ 再次：center（数据中的中心点）
    if (Array.isArray(d.center) && d.center.length === 2 && isFinite(d.center[0]) && isFinite(d.center[1])) {
      return d.center
    }
    // 4️⃣ 兜底：[lng, lat]（数据中单独的字段）
    if (d.lng != null && d.lat != null && isFinite(d.lng) && isFinite(d.lat)) {
      return [d.lng, d.lat]
    }
    return null
  }

  /**
   * ✅ 安全检查：坐标 [lng, lat] 是否在 geoJsonData 的 bbox 内
   *    用于过滤掉 polylabel 算飞的坏点
   */
  _isCoordInMapBbox(coord) {
    if (!this._mapBbox) {
      const data = this.geoJsonData
      if (!data?.features?.length) return true
      let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity
      const walk = (coords) => {
        if (!Array.isArray(coords)) return
        if (typeof coords[0] === "number") {
          if (coords[0] < minLng) minLng = coords[0]
          if (coords[0] > maxLng) maxLng = coords[0]
          if (coords[1] < minLat) minLat = coords[1]
          if (coords[1] > maxLat) maxLat = coords[1]
          return
        }
        for (const c of coords) walk(c)
      }
      data.features.forEach((f) => {
        if (f.geometry?.coordinates) walk(f.geometry.coordinates)
      })
      this._mapBbox = { minLng, maxLng, minLat, maxLat }
    }
    const [lng, lat] = coord
    const b = this._mapBbox
    // 允许 5% bbox 边缘容差
    const dx = (b.maxLng - b.minLng) * 0.05
    const dy = (b.maxLat - b.minLat) * 0.05
    return lng >= b.minLng - dx && lng <= b.maxLng + dx &&
           lat >= b.minLat - dy && lat <= b.maxLat + dy
  }

  _fitChinaProjection() {
    const data = this.geoJsonData
    if (!data?.features?.length) return
    let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity
    // 内蒙古自治区专属边界框
    let imMinLng = Infinity, imMaxLng = -Infinity, imMinLat = Infinity, imMaxLat = -Infinity
    const walk = (coords, isInnerMongolia = false) => {
      if (!Array.isArray(coords)) return
      if (typeof coords[0] === "number") {
        const lng = coords[0], lat = coords[1]
        if (isFinite(lng) && isFinite(lat)) {
          if (lng < minLng) minLng = lng
          if (lng > maxLng) maxLng = lng
          if (lat < minLat) minLat = lat
          if (lat > maxLat) maxLat = lat
          if (isInnerMongolia) {
            if (lng < imMinLng) imMinLng = lng
            if (lng > imMaxLng) imMaxLng = lng
            if (lat < imMinLat) imMinLat = lat
            if (lat > imMaxLat) imMaxLat = lat
          }
        }
        return
      }
      for (const c of coords) walk(c, isInnerMongolia)
    }
    data.features.forEach((f) => {
      const isIM = f.properties?.name === "内蒙古自治区"
      if (f.geometry?.coordinates) walk(f.geometry.coordinates, isIM)
    })
    if (!isFinite(minLng) || !isFinite(maxLat)) return

    const centerLng = (minLng + maxLng) / 2
    const centerLat = (minLat + maxLat) / 2
    this.geoProjectionCenter = [centerLng, centerLat]

    const baseScale = 48
    const proj = geoMercator().center(this.geoProjectionCenter).scale(baseScale).translate([0, 0])
    const corners = [
      [minLng, minLat], [minLng, maxLat],
      [maxLng, minLat], [maxLng, maxLat],
    ].map((p) => proj(p))
    const projSpanX = Math.max(...corners.map((p) => p[0])) - Math.min(...corners.map((p) => p[0]))
    const projSpanY = Math.max(...corners.map((p) => p[1])) - Math.min(...corners.map((p) => p[1]))
    const projSpanAtBase = Math.max(projSpanX, projSpanY)

    // ✅ 优化：targetSpan 15，地图更大，向两侧图表接近
    const targetSpan = 30
    const requiredScale = baseScale * (targetSpan / projSpanAtBase)
    this.geoProjectionScale = Math.max(12, Math.min(80, requiredScale))

    this.mapCenterCoord = [centerLng, centerLat - (maxLat - minLat) * 0.25]

    // ✅ 优化：标题紧贴内蒙古北边界（0.5 → 0.15）
    let labelLat
    if (isFinite(imMaxLat)) {
      labelLat = imMaxLat + 0.05
    } else {
      labelLat = maxLat + (maxLat - minLat) * 0.015
    }
    this.mapFocusLabelInfo = {
      name: "中华人民共和国",
      enName: "PEOPLE'S REPUBLIC OF CHINA",
      center: [centerLng, labelLat],
    }
  }

  // ========================================================================
  // ✅ 光柱 / 散点 / 监测站 / 飞线 / 焦点 / 粒子 / 描边 等功能
  //    已恢复 init() 中的调用,4 个看板地图都显示这些原版功能
  // ========================================================================

  /**
   * ✅ 山东省专用"越往上越细"渐变光柱（用"光柱.png" 纹理左半边）
   *    3 个 plane 0.35 x h 竖直（不 rotateX），绕 Y 轴旋转 0°/120°/240° 围成三棱柱
   *    → 从任何方向看都有 1 个面是正面，效果接近圆柱光柱
   *    替代山东省的标准 box 光柱 + 横向光带
   *    position 是 scene 世界坐标（与 createQuan 一致）
   *    入场 scale 0，由时间线统一弹到 1
   */
  createGradualBar(position, h, index) {
    const texture = this.assets?.instance?.getResource("gradualBar")
    if (!texture) return null
    // ✅ 只取"光柱.png"左半边(渐变光柱)——右半边是均匀细长光柱,不用
    texture.offset.x = 0
    texture.repeat.set(0.5, 1)

    let geometry = new PlaneGeometry(0.35, h)
    geometry.translate(0, h / 2, 0)  // 中心从 (0,0,0) 移到 (0, h/2, 0)
    const material = new MeshBasicMaterial({
      color: 0xffffff,
      map: texture,
      alphaMap: texture,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
    })
    const group = new Group()
    // ✅ 3 个 plane 绕 Y 轴 0°/120°/240° 围成三棱柱
    for (let i = 0; i < 3; i++) {
      const mesh = new Mesh(geometry, material)
      mesh.rotation.y = (Math.PI * 2 / 3) * i
      mesh.position.copy(position)
      mesh.renderOrder = 100
      mesh.scale.set(0, 0, 0)  // 入场 scale 0
      group.add(mesh)
    }
    this.scene.add(group)
    return group
  }

  /**
   * ✅ 顶部光晕（光柱上方/侧面的扇形发光片）
   *    createBar 内部调用
   */
  createHUIGUANG(h, color) {
    let geometry = new PlaneGeometry(0.35, h)
    geometry.translate(0, h / 2, 0)
    const texture = this.assets?.instance?.getResource("huiguang")
    const material = new MeshBasicMaterial({
      color: color,
      map: texture || null,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
    })
    let mesh = new Mesh(geometry, material)
    mesh.renderOrder = 10
    mesh.rotateX(Math.PI / 2)
    let mesh2 = mesh.clone()
    let mesh3 = mesh.clone()
    mesh2.rotateY((Math.PI / 180) * 60)
    mesh3.rotateY((Math.PI / 180) * 120)
    return [mesh, mesh2, mesh3]
  }

  /**
   * ✅ 光柱底部双层光环（白光 + 彩光，参考 E:\ThreeProject\src\views\gdMap\map.js 广东省大屏）
   *    - mesh1: guangquan1 白光，正向 0.05 rad/tick 持续自转
   *    - mesh2: guangquan2 彩光，静止（与 mesh1 错开 y 0.001 避免 z-fighting）
   *    入场 scale=0，由时间线"bar"段弹到 1
   *    入场后保持稳定（无呼吸缩放，无 opacity 动画）
   *    group 由调用方负责 add,确保在 barGroup 坐标系下
   */
  createQuan(position, index) {
    const guangquan1 = this.assets?.instance?.getResource("guangquan1")
    const guangquan2 = this.assets?.instance?.getResource("guangquan2")
    let geometry = new PlaneGeometry(0.5, 0.5)
    let material1 = new MeshBasicMaterial({
      color: 0xffffff,
      map: guangquan1 || null,
      alphaMap: guangquan1 || null,
      opacity: 1,
      transparent: true,
      depthTest: false,
      fog: false,
      blending: AdditiveBlending,
    })
    let material2 = new MeshBasicMaterial({
      color: 0xffffff,
      map: guangquan2 || null,
      alphaMap: guangquan2 || null,
      opacity: 1,
      transparent: true,
      depthTest: false,
      fog: false,
      blending: AdditiveBlending,
    })
    let mesh1 = new Mesh(geometry, material1)
    let mesh2 = new Mesh(geometry, material2)
    // ✅ renderOrder 从 6 提到 100,盖在 Focus 焦点环 (renderOrder=99) 之上
    //    否则山东位置的焦点环会把 createQuan 圆环完全遮住
    mesh1.renderOrder = 100
    mesh2.renderOrder = 100
    mesh1.rotateX(-Math.PI / 2)
    mesh2.rotateX(-Math.PI / 2)
    mesh1.position.copy(position)
    mesh2.position.copy(position)
    mesh2.position.y -= 0.001
    // 入场 scale=0（与参考完全一致）
    mesh1.scale.set(0, 0, 0)
    mesh2.scale.set(0, 0, 0)
    let group = new Group()
    group.add(mesh1, mesh2)
    // ✅ 完全照搬 5173(E:\ThreeProject)和 World.js 省级版:圆环直接 add 到 scene
    //    position 是 scene 世界坐标,不再受 barGroup 旋转/平移影响
    //    圆环放在柱底**下方** 0.01(柱子世界 y=-0.05,圆环 y=-0.06),避免 z-fight
    this.scene.add(group)
    this.time.on("tick", () => {
      mesh1.rotation.z += 0.05
    })
    return group
  }

  createBar() {
    let self = this
    // ✅ 完全照搬 5173(E:\ThreeProject):top 7 by value,不过滤 flyLineCenter
    //    山东省虽然也是飞线中心(画焦点环),但用户要求也有自己的光柱+动态圆环
    //    createFlyLine 仍然过滤山东省,避免"自己射向自己"的退化飞线
    let data = sortByValue([...this.provinceData])
      .filter((item, index) => index < 7)
    if (data.length === 0) return

    const barGroup = new Group()
    this.barGroup = barGroup
    // ✅ 与 3D 块体 mapGroup 完全一致：rotation + position
    //    之前只有 rotation,缺 position(0, -1.0, MAP_SCREEN_OFFSET_Z)，
    //    导致光柱比 3D 块体高 ~2.14、后 ~3.5,完全错位
    barGroup.position.set(0, -1.0, MAP_SCREEN_OFFSET_Z)
    barGroup.rotation.x = -Math.PI / 2
    // ✅ 缩放因子与参考 E:\ThreeProject\src\views\gdMap\map.js 完全一致：
    //    factor=0.7, height=4.0*factor=2.8（光柱更粗更高，视觉权重与飞线/焦点匹配）
    const factor = 0.7
    const height = 4.0 * factor
    const max = data[0].value
    this.allBar = []
    this.allBarMaterial = []
    this.allGuangquan = []
    this.allProvinceLabel = []

    data.map((item, index) => {
      let geoHeight = height * (item.value / max)
      let material = new MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthTest: false,
        fog: false,
      })
      new GradientShader(material, {
        uColor1: index > 3 ? 0xfbdf88 : 0x50bbfe,
        uColor2: index > 3 ? 0xfffef4 : 0x77fbf5,
        size: geoHeight,
        dir: "y",
      })
      const geo = new BoxGeometry(0.1 * factor, 0.1 * factor, geoHeight)
      geo.translate(0, 0, geoHeight / 2)
      const mesh = new Mesh(geo, material)
      mesh.renderOrder = 5
      let areaBar = mesh

      // ✅ 按实际地理位置定位：centroid(质心) > center(中心) > [lng, lat]
      //    与 createScatter 保持同一 source,避免"光柱/散点不在一处"
      const coord = this._pickCoord(item)
      if (!coord) return
      let [x, y] = this.geoProjection(coord)

      // ✅ 山东省：跳过标准 box 光柱 + 横向光带 + 0.5×0.5 小圆环
      //    改用 createGradualBar 创建"越往上越细"的渐变光柱
      //    山东省已经有 Focus 焦点环(createFocus 在 flyLineCenter 处)+ 大圆环,光柱由 createGradualBar 替代
      if (item.name === "山东省") {
        const gradualBar = this.createGradualBar(new Vector3(x, 0.0, y + MAP_SCREEN_OFFSET_Z), geoHeight, index)
        if (gradualBar) {
          // ✅ 复用 allGuangquan 数组,让时间线 "bar" 段统一做 scale 0→1 入场动画
          //    时间线遍历 allGuangquan 的 children 做 scale 弹入(后面会改)
          this.allGuangquan.push(gradualBar)
        }
        return
      }

      // ✅ 光柱底面抬到地图顶面上方(世界 y=0.0,地图顶面 world y=-0.1)
      //    barGroup position (0, -1.0, MAP_SCREEN_OFFSET_Z) + rotation -PI/2
      //    → 柱底世界 y = -1.0 + areaBarLocalZ,要 = 0.0 → areaBarLocalZ = 1.0
      //    之前 localZ=0.8 → 世界 y=-0.2,沉到地图块体内部,焦点环 depthTest=true 被挡
      areaBar.position.set(x, -y, 1.0)
      areaBar.scale.set(1, 1, 0)
      areaBar.userData = { ...item, rankIndex: index + 1, rankTotal: data.length }

      // ✅ 圆环与柱底齐平:世界 y=0.0(地图顶面上方 0.1)
      //    createQuan 内部已 this.scene.add(group),不需要再 areaBar.add(guangQuan)
      let guangQuan = this.createQuan(new Vector3(x, 0.0, y + MAP_SCREEN_OFFSET_Z), index)
      let hg = this.createHUIGUANG(geoHeight, index > 3 ? 0xfffef4 : 0x77fbf5)
      areaBar.add(...hg)
      barGroup.add(areaBar)

      // ✅ 光柱顶部"数值+省名+排名"标签已移除（用户要求）：保持画面干净
      this.allBar.push(areaBar)
      this.allBarMaterial.push(material)
      this.allGuangquan.push(guangQuan)
      // ✅ 将光柱加入交互元素,使其可点击下钻
      this.eventElement.push(areaBar)
    })
    this.scene.add(barGroup)

    function labelStyle04(data, index, position) {
      let label = self.label3d.create("", "provinces-label", false)
      label.init(
        `<div class="provinces-label">
      <div class="provinces-label-wrap">
        <span class="school-name">${data.name}</span>
      </div>
    </div>`,
        position
      )
      self.label3d.setLabelStyle(label, 0.012, "x")
      label.setParent(self.labelGroup)
      return label
    }
  }

  createFlyLine() {
    this.flyLineGroup = new Group()
    this.flyLineGroup.visible = false
    // ✅ 与 3D 块体 mapGroup 完全一致：position + rotation
    //    之前只在 mesh 上设 rotation + position,group 缺 position,
    //    导致飞线比 3D 块体高 ~1.13、后 ~3.5,完全错位
    this.flyLineGroup.position.set(0, -1.0, MAP_SCREEN_OFFSET_Z)
    this.flyLineGroup.rotation.x = -Math.PI / 2
    this.scene.add(this.flyLineGroup)

    const texture = this.assets?.instance?.getResource("mapFlyline")
    if (!texture) return
    texture.wrapS = texture.wrapT = RepeatWrapping
    texture.repeat.set(0.5, 2)

    const tubeRadius = 0.1
    const tubeSegments = 32
    const tubeRadialSegments = 2
    const closed = false

    let [centerX, centerY] = this.geoProjection(this.flyLineCenter)
    // ✅ 飞线中心点 z=1.0 → 世界 y=0.0,与光柱底面、圆环、焦点环齐平(地图顶面上方 0.1)
    //    之前 z=0.8 → 世界 y=-0.2,沉到地图块体内部
    let centerPoint = new Vector3(centerX, -centerY, 1.0)

    const material = new MeshBasicMaterial({
      map: texture,
      color: 0x2a6f72,
      transparent: true,
      fog: false,
      opacity: 1,
      depthTest: false,
      blending: AdditiveBlending,
    })

    this.time.on("tick", () => {
      texture.offset.x -= 0.006
    })

    const data = sortByValue([...this.provinceData])
      .filter((item, index) => index < 7 && item.name !== "山东省")
    data.map((city) => {
      // ✅ 与 createBar / createScatter 共用 _pickCoord,飞线终点位置与光柱/散点一致
      const coord = this._pickCoord(city)
      if (!coord) return
      let [x, y] = this.geoProjection(coord)
      // ✅ 端点 z=1.0 → 世界 y=0.0,与焦点环、光柱底面、圆环齐平(地图顶面上方 0.1)
      let point = new Vector3(x, -y, 1.0)
      // ✅ 中点相对端点抬高 3 个单位(弧高 3.0),飞线弧顶世界 y=3.0
      const center = new Vector3()
      center.addVectors(centerPoint, point).multiplyScalar(0.5)
      center.setZ(1.0 + 3)
      const curve = new QuadraticBezierCurve3(centerPoint, center, point)
      const tubeGeometry = new TubeGeometry(curve, tubeSegments, tubeRadius, tubeRadialSegments, closed)
      const mesh = new Mesh(tubeGeometry, material)
      // ✅ 删掉 mesh 的 rotation 和 position,统一由 flyLineGroup 接管
      mesh.renderOrder = 21
      this.flyLineGroup.add(mesh)
    })
  }

  createFocus() {
    if (!this.flyLineFocusGroup) return
    let focusObj = new Focus(this, { color1: 0xbdfdfd, color2: 0xbdfdfd })
    let [x, y] = this.geoProjection(this.flyLineCenter)
    // ✅ 焦点环 z=1.0 → 世界 y=0.0,与光柱底面、圆环、飞线端点齐平(地图顶面上方 0.1)
    focusObj.position.set(x, -y, 1.0)
    // ✅ 初始 scale=1 立即显示,不走时间线动画（确保焦点环立即可见）
    //    Focus 类内部 startAnimate() 自带 focusMidQuan/focusArrows/focusMoveBg 的持续动画
    //    (旋转 + 扩散波),所以即使不走"弹出"动画也有动态效果
    focusObj.scale.set(1, 1, 1)
    this.flyLineFocusGroup.visible = true
    this.flyLineFocusGroup.add(focusObj)
    this._focusObj = focusObj
    // ✅ 给 focusObj 所有子 mesh 强制 depthTest=false + renderOrder=200
    //    Focus 类默认 depthTest=true,即使位置在世界 y=0.0(地图块体上方 0.1)
    //    也可能被某些边界情况遮挡;加 depthTest=false 兜底,确保焦点环永远可见
    focusObj.traverse((m) => {
      if (m.isMesh) {
        m.material.depthTest = false
        m.renderOrder = 200
      }
    })
  }

  createParticles() {
    this.particles = new Particles(this, {
      num: 10,
      range: 30,
      dir: "up",
      speed: 0.05,
      material: new MeshBasicMaterial({
        color: 0x00eeee,
        transparent: true,
        opacity: 1,
        depthTest: false,
        depthWrite: false,
        vertexColors: true,
        blending: AdditiveBlending,
      }),
    })
    this.particleGroup = new Group()
    this.scene.add(this.particleGroup)
    // ✅ 与 3D 块体 mapGroup 完全一致：rotation + position
    //    之前只有 rotation,缺 position,导致粒子比 3D 块体高 ~2.14、后 ~3.5,完全错位
    this.particleGroup.position.set(0, -1.0, MAP_SCREEN_OFFSET_Z)
    this.particleGroup.rotation.x = -Math.PI / 2
    this.particles.setParent(this.particleGroup)
    this.particles.enable = true
    this.particleGroup.visible = true
  }

  // ✅ createScatter / createInfoPoint / createInfoPointLabelLoop 已删除
  //    这三块原本负责"发光坐标"和"自循环黑色 tips"，用户要求去掉
  //    只保留 createProvinceScatter：每省一个彩色小坐标，hover 触发 provinceScatterTip

  createStorke() {
    // ✅ map.js 用 geoJsonData,World.js 用 mapGeoJson — 兼容两种字段
    const data = this.mapGeoJson || this.geoJsonData
    if (!data) return
    const texture = this.assets?.instance?.getResource("pathLine3")
    if (!texture) return
    texture.wrapS = texture.wrapT = RepeatWrapping
    texture.repeat.set(2, 1)

    let pathLine = new Line(this, {
      geoProjectionCenter: this.geoProjectionCenter,
      geoProjectionScale: this.geoProjectionScale,
      position: new Vector3(0, 0, this.depth + 0.24),
      data,
      material: new MeshBasicMaterial({
        color: 0x2bc4dc,
        map: texture,
        alphaMap: texture,
        fog: false,
        transparent: true,
        opacity: 1,
        blending: AdditiveBlending,
      }),
      type: "Line3",
      renderOrder: 22,
      tubeRadius: 0.03,
    })
    this.focusMapGroup.add(pathLine.lineGroup)
    this.time.on("tick", () => {
      texture.offset.x += 0.005
    })
  }

  update() {
    super.update()
    this.interactionManager && this.interactionManager.update()
  }

  destroy() {
    super.destroy()
    this.label3d && this.label3d.destroy()
    if (this.canvas && this._onCanvasPointerLeave) {
      this.canvas.removeEventListener("pointerleave", this._onCanvasPointerLeave)
      this._onCanvasPointerLeave = null
    }
    this.provinceLabelMap = {}
    // ✅ label3d 标签由 group 自动管理,无需手动 removeChild（Label3d.destroy 已统一处理）
  }
}
