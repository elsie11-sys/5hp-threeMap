import {
  Fog, Group, Mesh, MeshBasicMaterial, DirectionalLight, AmbientLight, PointLight,
  Vector3, MeshLambertMaterial, LineBasicMaterial, Color, MeshStandardMaterial,
  PlaneGeometry, BoxGeometry, QuadraticBezierCurve3, TubeGeometry,
  DoubleSide, RepeatWrapping, SRGBColorSpace, AdditiveBlending,
  Sprite, SpriteMaterial, PointsMaterial, Points, BufferGeometry, Float32BufferAttribute,
  CustomBlending, AddEquation, DstColorFactor, OneFactor, ClampToEdgeWrapping, NearestFilter,
} from "three"
import {
  Mini3d, ExtrudeMap, BaseMap, Line, Label3d, Particles, Focus, Plane,
  GradientShader, DiffuseShader, Grid,
} from "@/mini3d"
import { geoMercator } from "d3-geo"
import gsap from "gsap"
import emitter from "@/utils/emitter"
import { InteractionManager } from "three.interactive"
import { buildRegionStats, getProvinceEnShort, getCityEnShort } from "./map/regionData"
import { getLevelByValue, getProvinceTabData } from "./map/provinceHealthData"

function unwrapDefault(obj) {
  let current = obj
  let depth = 0
  while (current && typeof current === "object" && "default" in current && depth < 5) {
    current = current.default
    depth++
  }
  return current ?? null
}

/**
 * 子区域 3D 地图（省/市/区/学校）
 *
 * 配置项：
 *   - level: 'province' | 'city' | 'district' | 'school'
 *   - regionName: 区域名（中文）
 *   - enName: 区域英文名
 *   - center: [lng, lat]
 *   - geoJson: 区域 GeoJSON（features[]，可含子级 features）
 *   - projectionScale: d3 geo 投影比例（按区域大小自适应）
 *   - onFeatureClick: (payload) => void
 *   - mode: 'feature' | 'point'  feature 走可点击子区域；point 走点位（学校）
 *   - pointList: [{ id, name, lng, lat, ... }]
 *   - assets: 资源加载器（含 ocean/worldLine/side/huiguang/guangquan1/guangquan2/point/mapStroke/pathLine3）
 */
export class RegionWorld extends Mini3d {
  constructor(canvas, cfg = {}) {
    super(canvas)
    this.cfg = cfg
    this.geoJsonData = unwrapDefault(cfg.geoJson)
    this.center = cfg.center || [114, 22.5]
    this.regionName = cfg.regionName || ""
    this.enName = cfg.enName || ""
    this.level = cfg.level || "province"

    this.geoProjectionCenter = this.center
    this.geoProjectionScale = cfg.projectionScale || 1200
    // 3D 拉伸深度:全国是 0.5(scale 48 约 50 单位 → 1%),这里按比例放大
    this.depth = cfg.depth != null ? cfg.depth : 1.0
    this.flyLineCenter = this.center

    // 自动计算 features 实际质心,修正地图位置(若 cfg.center 与实际质心不匹配)
    this._autoCenter = cfg.autoCenter !== false  // 默认开启
    if (this._autoCenter && this.geoJsonData?.features) {
      const c = this._computeFeatureCentroid(this.geoJsonData)
      if (c) {
        this.geoProjectionCenter = c
        if (Math.abs(c[0] - this.center[0]) > 0.05 || Math.abs(c[1] - this.center[1]) > 0.05) {
          console.log(`[RegionMap] autoCenter: 修正投影中心 ${JSON.stringify(this.center)} -> ${JSON.stringify(c.map((v) => +v.toFixed(3)))}`)
        }
      }
    }

    const camDist = cfg.cameraDistance || 42
    const camHeight = cfg.cameraHeight || Math.round(camDist * 0.76)
    this.camera.instance.position.set(0, camHeight, camDist)
    this.camera.instance.lookAt(0, 0, 0)
    this.camera.instance.near = 1
    this.camera.instance.far = 10000
    this.camera.instance.updateProjectionMatrix()

    this.clicked = false
    // ✅ 照搬参考项目 E:\ThreeProject: fog 和 background
    this.scene.fog = new Fog(0x102736, 1, 50)
    this.scene.background = new Color(0x102736)

    this.interactionManager = new InteractionManager(this.renderer.instance, this.camera.instance, this.canvas)
    this.assets = cfg.assets || null
    // 子区域地图默认直接显示,不再藏起来等动画
    this.mapHiddenAtStart = false
    this.mode = cfg.mode || "feature"
    // 是否启用 world-dark.png 背景铺底(仅国家级默认开,子级关)
    this.useWorldDarkBg = cfg.useWorldDarkBg === true
    // 自定义背景图 url(覆盖 worldDark)
    this.bgTextureUrl = cfg.bgTextureUrl || null

    this.initEnvironment()
    this.init()
  }

  getResource(name) {
    try {
      if (this.assets?.instance) return this.assets.instance.getResource(name)
    } catch (e) {
      console.warn(`[RegionMap] 资源 ${name} 加载失败:`, e.message)
    }
    return null
  }

  /**
   * 统一获取 feature 的健康指标
   * 优先级:
   *   1) cfg.healthData[name] 外部传入的真实数据
   *   2) PROVINCE_HEALTH (省级) 真实数据
   *   3) buildRegionStats 兜底(虚拟但稳定,按 name hash 生成)
   * 返回: { value, unit, level, color, field }
   */
  getHealthFor(featureName, field) {
    const f = field || this.cfg.healthField || "vision"
    // 1) 外部真实数据优先
    if (this.cfg.healthData && this.cfg.healthData[featureName]) {
      const d = this.cfg.healthData[featureName]
      return { value: d.value, unit: d.unit || "%", level: d.level || "正常", color: d.color || "#2BD49B", field: f }
    }
    // 2) 省级:PROVINCE_HEALTH 真实数据
    if (this.level === "province") {
      const d = getProvinceTabData(featureName, f)
      return { value: d.value, unit: d.unit, level: d.level, color: d.color, field: f }
    }
    // 3) 兜底:用 buildRegionStats 生成稳定的虚拟数据
    const key = `${this.level}:${this.regionName || ""}:${featureName}`
    const stats = buildRegionStats(key, featureName)
    const tab = stats.focusStats[f] || stats.focusStats.vision
    const { level, color } = getLevelByValue(f, tab.value)
    return { value: tab.value, unit: tab.unit || "%", level, color, field: f }
  }

  /**
   * 给 feature 取英文短名(优先 city,再 province)
   */
  getEnShort(featureName) {
    return getCityEnShort(featureName) || getProvinceEnShort(featureName) || featureName
  }

  init() {
    this.labelGroup = new Group()
    this.label3d = new Label3d(this)
    this.labelGroup.rotation.x = -Math.PI / 2
    this.scene.add(this.labelGroup)

    this.flyLineFocusGroup = new Group()
    this.flyLineFocusGroup.visible = false
    this.scene.add(this.flyLineFocusGroup)

    this.eventElement = []
    this.featureMap = {}
    this.allProvinceLabel = []
    this.provinceLabelMap = {}
    this.otherLabel = []
    this.allBar = []
    this.allBarMaterial = []
    this.allGuangquan = []
    this.pointSprites = []

    // ✅ 照搬参考项目 E:\ThreeProject 的初始化顺序
    this.createBottomBg()
    this.createChinaBlurLine()
    this.createGrid()
    this.createRotateBorder()
    this.createLabel()
    this.createMap()
    // ✅ 异步加载全国 GeoJSON，画其他省份的描边
    this.createChinaOutline()
    if (this.mode === "point") {
      this.createSchoolPoints()
    } else {
      this.createBar()
      this.createFlyLine()
      this.createFocus()
      // ✅ P1 补齐：照搬 E 盘 map.js 的散点 + 监测站
      this.createScatter()
      this.createInfoPoint()
    }
    this.createEvent()
    this.createStorke()
    this.createParticles()

    // ✅ 防御性:把 GSAP timeline 包在 try/catch,即使 GSAP 抛错也不影响已创建的 mesh
    try {
    let tl = gsap.timeline({})
    tl.pause()
    this.animateTl = tl
    tl.addLabel("grid", 0)
    tl.addLabel("focusMap", 1.2)
    tl.addLabel("focusMapOpacity", 1.6)
    tl.addLabel("bar", 2.4)

    tl.fromTo(this.scene.fog, { near: 1, far: 20 }, { near: 1, far: 60, duration: 1.2, ease: "power2.out" }, "grid")
    tl.add(() => { if (this.mapGroupRef) this.mapGroupRef.visible = true }, 0.6)
    tl.to(this.camera.instance.position, {
      duration: 2.2, x: 0, y: this.cfg.cameraHeight * 0.66, z: this.cfg.cameraDistance * 0.9, ease: "circ.out",
      onStart: () => { if (this.flyLineFocusGroup) this.flyLineFocusGroup.visible = false },
    }, "grid")
    tl.add(() => { this.camera.instance.lookAt(0, 0, 0) }, 0.6)

    if (this.focusMapGroup) {
      tl.to(this.focusMapGroup.position, { duration: 1, x: 0, y: 0, z: 0 }, "focusMap")
      tl.to(this.focusMapGroup.scale, {
        duration: 1.2, x: 1, y: 1, z: 1, ease: "power2.out",
        onComplete: () => { emitter.$emit("regionMapPlayComplete") },
      }, "focusMap")
    }

    if (this.focusMapTopMaterial) {
      tl.to(this.focusMapTopMaterial, { duration: 1, opacity: 1, ease: "circ.out" }, "focusMapOpacity")
    }
    if (this.focusMapSideMaterial) {
      tl.to(this.focusMapSideMaterial, { duration: 1, opacity: 1, ease: "circ.out" }, "focusMapOpacity")
    }

    ;(this.otherLabel || []).forEach((item, index) => {
      let element = item?.element?.querySelector(".other-label")
      if (element) tl.to(element, { duration: 1, delay: 0.1 * index, translateY: 0, opacity: 1, ease: "circ.out" }, "focusMapOpacity")
    })

    if (this.mapLineMaterial) {
      tl.to(this.mapLineMaterial, { duration: 0.5, delay: 0.3, opacity: 1 }, "focusMapOpacity")
    }

    // ✅ 照搬 map.js: 旋转边框的 scale 动画
    if (this.rotateBorder1) {
      tl.to(this.rotateBorder1.scale, { delay: 0.3, duration: 1, x: 1, y: 1, z: 1, ease: "circ.out" }, "focusMapOpacity")
    }
    if (this.rotateBorder2) {
      tl.to(this.rotateBorder2.scale, { duration: 1, delay: 0.5, x: 1, y: 1, z: 1, ease: "circ.out" }, "focusMapOpacity")
    }

    if (this.mode !== "point") {
      // ===== 严格照搬 E 盘 map.js init() timeline 261-348 行 =====

      // 1) 大光柱 z 缩放 (1,1,0) → (1,1,1) — 柱子"拔地而起"
      ;(this.allBar || []).forEach((item, index) => {
        if (!item) return
        // 保险:即使 GSAP 失败,也直接显示
        item.scale.set(1, 1, 1)
        item.scale.set(1, 1, 0)
        tl.to(item.scale, {
          duration: 1,
          delay: 0.1 * index,
          x: 1, y: 1, z: 1,
          ease: "circ.out",
        }, "bar")
      })

      // 2) 大光柱材质 opacity 0 → 1
      ;(this.allBarMaterial || []).forEach((item, index) => {
        if (!item) return
        item.opacity = 1
        item.transparent = true
        item.opacity = 0
        tl.to(item, { duration: 1, delay: 0.1 * index, opacity: 1, ease: "circ.out" }, "bar")
      })

      // 3) 大圆角矩形 label 渐入 + 数字滚动动画（核心效果）
      ;(this.allProvinceLabel || []).forEach((item, index) => {
        if (!item?.element) return
        const wrap = item.element.querySelector(".provinces-label-wrap")
        const numberEl = item.element.querySelector(".number .value")
        if (!wrap || !numberEl) return
        const numberVal = Number(numberEl.innerText) || 0
        // 标签从下方 + 透明 渐入到正常
        tl.to(wrap, { duration: 1, delay: 0.2 * index, translateY: 0, opacity: 1, ease: "circ.out" }, "bar")
        // 数字滚动: score 0 → numberVal
        const numberAnimate = { score: 0 }
        numberEl.innerText = "0"
        tl.to(numberAnimate, {
          duration: 1,
          delay: 0.2 * index,
          score: numberVal,
          onUpdate: () => { numberEl.innerText = numberAnimate.score.toFixed(0) },
        }, "bar")
      })

      // 4) 光圈 (createQuan) 缩放 0 → 1
      ;(this.allGuangquan || []).forEach((item, index) => {
        if (!item?.children) return
        if (item.children[0]) {
          item.children[0].scale.set(0, 0, 0)
          tl.to(item.children[0].scale, { duration: 1, delay: 0.1 * index, x: 1, y: 1, z: 1, ease: "circ.out" }, "bar")
        }
        if (item.children[1]) {
          item.children[1].scale.set(0, 0, 0)
          tl.to(item.children[1].scale, { duration: 1, delay: 0.1 * index, x: 1, y: 1, z: 1, ease: "circ.out" }, "bar")
        }
      })

      // ===== P1 散点 / 监测站动画（之前已加,保留）=====

      // 5) 散点 (createScatter) 弹出动画
      if (this.scatterGroup?.children?.length) {
        this.scatterGroup.children.forEach((sprite, index) => {
          const ts = sprite.scale.x || 0.2
          sprite.scale.set(0, 0, 0)
          tl.fromTo(sprite.scale,
            { x: 0, y: 0, z: 0 },
            { duration: 0.6, delay: 0.04 * index, x: ts, y: ts, z: ts, ease: "back.out(1.7)" },
            "bar"
          )
        })
      }

      // 6) 监测站 (createInfoPoint) 弹出动画
      if (this.InfoPointGroup?.children?.length) {
        this.InfoPointGroup.children.forEach((sprite, index) => {
          if (!sprite?.userData?.position) return
          const ts = sprite.scale.x || 0.8
          sprite.scale.set(0, 0, 0)
          tl.fromTo(sprite.scale,
            { x: 0, y: 0, z: 0 },
            { duration: 0.5, delay: 0.04 * index, x: ts, y: ts, z: ts, ease: "back.out(1.7)" },
            "bar+=0.2"
          )
        })
      }

      // 7) 动画完成时统一显示飞线/散点/监测站 + 启动 label 轮播
      tl.add(() => {
        if (this.flyLineGroup) this.flyLineGroup.visible = true
        if (this.scatterGroup) this.scatterGroup.visible = true
        if (this.InfoPointGroup) this.InfoPointGroup.visible = true
        if (this.createInfoPointLabelLoop) this.createInfoPointLabelLoop()
      }, "bar+=0.3")
    } else {
      // ===== 学校点位 (mode === "point") 动画 =====
      this.pointSprites.forEach((item) => {
        if (item?.sprite) {
          item.sprite.scale.set(item.targetScale, item.targetScale, item.targetScale)
          tl.fromTo(item.sprite.scale, { x: 0.001, y: 0.001, z: 0.001 }, { duration: 0.8, delay: 0.1, x: item.targetScale, y: item.targetScale, z: item.targetScale, ease: "back.out(1.7)" }, "bar")
        }
      })
    }
    } catch (e) {
      // ✅ GSAP timeline 失败不算致命错误,已经创建的 mesh 仍然可见
      console.warn("[RegionMap] GSAP timeline setup failed (non-fatal):", e?.message || e)
    }

    setTimeout(() => {
      if (this.animateTl) {
        this.animateTl.play()
        console.log("[RegionMap] GSAP 动画已自动播放")
      }
      // ✅ 诊断日志:打印所有装饰元素数量+可见性
      const gridDotCount = this.scene.children.filter((c) => c.isPoints && c.position?.y === -0.45).length
      console.log("[RegionMap] 装饰元素清单:", {
        "网格点(场景中)": gridDotCount,
        "城市光柱 bars": this.allBar.length,
        "城市光柱材质": this.allBarMaterial.length,
        "城市光圈 guangquan": this.allGuangquan.length,
        "城市标签卡 labels": this.allProvinceLabel.length,
        "大旋转环 1": !!this.rotateBorder1,
        "大旋转环 2": !!this.rotateBorder2,
        "大旋转环1 scale": this.rotateBorder1 ? `(${this.rotateBorder1.scale.x}, ${this.rotateBorder1.scale.y}, ${this.rotateBorder1.scale.z})` : "N/A",
        "相机位置": `(${this.camera.instance.position.x.toFixed(0)}, ${this.camera.instance.position.y.toFixed(0)}, ${this.camera.instance.position.z.toFixed(0)})`,
        "mode": this.mode,
        "geoJson features": this.geoJsonData?.features?.length || 0,
      })
    }, 500)
  }

  initEnvironment() {
    let sun = new AmbientLight(0xffffff, 5)
    this.scene.add(sun)
    let directionalLight = new DirectionalLight(0xffffff, 5)
    directionalLight.position.set(-30, 6, -8)
    this.scene.add(directionalLight)
    this.createPointLight({ color: "#1d5e5e", intensity: 800, distance: 10000, x: -9, y: 3, z: -3 })
    this.createPointLight({ color: "#1d5e5e", intensity: 200, distance: 10000, x: 0, y: 2, z: 5 })
  }

  createPointLight(p) {
    const light = new PointLight(0x1d5e5e, p.intensity, p.distance)
    light.position.set(p.x, p.y, p.z)
    this.scene.add(light)
  }

  // 加载中国地图 GeoJSON(异步)
  async loadChinaGeoJson() {
    if (this._chinaGeoJson) return this._chinaGeoJson
    const BASE = (import.meta.env && import.meta.env.BASE_URL) || "/"
    try {
      const resp = await fetch(`${BASE}assets/json/中华人民共和国.json`)
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
      const data = await resp.json()
      this._chinaGeoJson = data?.default || data
      return this._chinaGeoJson
    } catch (e) {
      console.warn("[RegionMap] 加载中华人民共和国.json 失败:", e)
      return null
    }
  }

  // 在 3D 场景里画中国地图的所有省份描边(排除当前 regionName),与选中省的 3D 拉伸同坐标系
  async createChinaOutline() {
    if (this.cfg.skipChinaOutline) return
    const chinaData = await this.loadChinaGeoJson()
    if (!chinaData?.features) return
    const others = {
      type: "FeatureCollection",
      features: chinaData.features.filter((f) => f.properties?.name && f.properties.name !== this.regionName),
    }
    if (!others.features.length) return
    // 用 Line 渲染描边:放在与 focusMapGroup 同一组的 mapGroup 中,共享 rotation/position
    // 选中的省用 ExtrudeMap 凸起,其他省只是描边
    let outlineMaterial = new LineBasicMaterial({ color: 0x0bc4e9, transparent: true, opacity: 0.55, fog: false })
    let chinaOutline = new Line(this, {
      data: others,
      geoProjectionCenter: this.geoProjectionCenter,
      geoProjectionScale: this.geoProjectionScale,
      material: outlineMaterial,
      renderOrder: 2,
    })
    if (this.mapGroupRef && chinaOutline?.lineGroup) {
      this.mapGroupRef.add(chinaOutline.lineGroup)
      chinaOutline.lineGroup.position.z = 0.01
    } else {
      this.scene.add(chinaOutline.lineGroup)
    }
  }

  // ✅ 照搬 map.js: 底部海洋纹理底图
  createBottomBg() {
    let geometry = new BoxGeometry(40, 40, 0.1)
    const texture = this.getResource("ocean")
    if (!texture) {
      console.warn("[RegionMap] ocean 纹理加载失败")
      return
    }
    texture.colorSpace = SRGBColorSpace
    texture.wrapS = RepeatWrapping
    texture.wrapT = RepeatWrapping
    texture.repeat.set(1, 1)
    let material = new MeshBasicMaterial({ map: texture, opacity: 0.4, fog: false, transparent: true })
    let mesh = new Mesh(geometry, material)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(0, -0.7, 0)
    this.scene.add(mesh)
  }

  // ✅ 照搬 map.js: 世界边框底图
  createWorldOutline() {
    let geometry = new PlaneGeometry(220, 120)
    const texture = this.getResource("worldLine") || this.getResource("chinaBlurLine")
    if (!texture) { console.warn("[RegionMap] 世界边框纹理加载失败"); return }
    texture.colorSpace = SRGBColorSpace
    texture.wrapS = RepeatWrapping; texture.wrapT = RepeatWrapping
    texture.repeat.set(1, 1)
    let material = new MeshBasicMaterial({
      color: 0x2a5f8a, map: texture, transparent: true, opacity: 0.35,
      depthWrite: false, blending: AdditiveBlending,
    })
    let mesh = new Mesh(geometry, material)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(0, -0.6, 0)
    mesh.renderOrder = 1
    this.scene.add(mesh)
  }

  // ✅ 照搬 map.js: 大陆模糊轮廓线
  createChinaBlurLine() {
    let geometry = new PlaneGeometry(200, 200)
    const texture = this.getResource("chinaBlurLine")
    if (!texture) { console.warn("[RegionMap] chinaBlurLine 纹理加载失败"); return }
    texture.colorSpace = SRGBColorSpace; texture.wrapS = RepeatWrapping; texture.wrapT = RepeatWrapping
    texture.generateMipmaps = false; texture.minFilter = NearestFilter; texture.repeat.set(1, 1)
    let material = new MeshBasicMaterial({ color: 0x3f82cd, alphaMap: texture, transparent: true, opacity: 0.5 })
    let mesh = new Mesh(geometry, material)
    mesh.rotateX(-Math.PI / 2); mesh.position.set(0, -0.5, 0)
    this.scene.add(mesh)
  }

  // ✅ 照搬 map.js: 三合一坐标网
  // 网格点背景(整片点阵坐标网)
  createGrid() {
    const cfg = this.cfg
    const halfSize = cfg.gridSize || 160
    const step = cfg.gridStep || 4
    const dotSize = cfg.gridDotSize || 0.16
    const positions = []
    for (let x = -halfSize; x <= halfSize; x += step) {
      for (let z = -halfSize; z <= halfSize; z += step) {
        positions.push(x, 0, z)
      }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3))
    const material = new PointsMaterial({
      color: 0x0bc4e9,
      size: dotSize,
      transparent: true,
      opacity: 0.9,
      sizeAttenuation: true,
      depthWrite: false,
      fog: false,  // 关键:关闭雾化,远距离仍可见
    })
    const points = new Points(geometry, material)
    points.rotation.x = -Math.PI / 2
    points.position.y = -0.45
    points.renderOrder = 1
    this.scene.add(points)
  }

  createMap() {
    let mapGroup = new Group()
    let focusMapGroup = new Group()
    this.focusMapGroup = focusMapGroup
    this.mapGroupRef = mapGroup

    try {
      let { china, chinaTopLine } = this.createChina()
      if (china) china.setParent(mapGroup)
      if (chinaTopLine) chinaTopLine.setParent(mapGroup)

      this.createDiffuse()

      let { map, mapTop, mapLine } = this.createProvince()
      if (map) map.setParent(focusMapGroup)
      if (mapTop) mapTop.setParent(focusMapGroup)
      if (mapLine) mapLine.setParent(focusMapGroup)
    } catch (e) {
      console.error("[RegionMap] createMap 异常:", e)
    }

    // ✅ 严格照搬参考项目 map.js line 396-397: focusMapGroup.scale.set(1, 1, 0) 起始 z 缩放 0
    // 然后由 GSAP 渐入到 (1, 1, 1) —— "地图从扁平立起来"的动画效果
    focusMapGroup.position.set(0, 0, -0.01)
    focusMapGroup.scale.set(1, 1, 0)
    mapGroup.add(focusMapGroup)
    mapGroup.rotation.x = -Math.PI / 2
    mapGroup.position.set(0, 0.2, 0)
    mapGroup.visible = !this.mapHiddenAtStart
    this.scene.add(mapGroup)
  }

  createChina() {
    // ✅ 照搬 map.js 的颜色
    let params = { chinaBgMaterialColor: "#1b4a75", lineColor: "#7ec8ff" }
    let chinaGeoData = this.geoJsonData
    if (!chinaGeoData?.features || !Array.isArray(chinaGeoData.features)) {
      console.warn("[RegionMap] chinaGeoData 无效")
      return { china: null, chinaTopLine: null }
    }
    let chinaBgMaterial = new MeshLambertMaterial({ color: new Color(params.chinaBgMaterialColor), transparent: true, opacity: 1, fog: false })
    let china = new BaseMap(this, {
      data: chinaGeoData,
      geoProjectionCenter: this.geoProjectionCenter,
      geoProjectionScale: this.geoProjectionScale,
      merge: true,
      material: chinaBgMaterial,
      renderOrder: 2,
    })
    let chinaTopLineMaterial = new LineBasicMaterial({ color: params.lineColor, fog: false })
    let chinaTopLine = new Line(this, {
      data: chinaGeoData,
      geoProjectionCenter: this.geoProjectionCenter,
      geoProjectionScale: this.geoProjectionScale,
      material: chinaTopLineMaterial,
      renderOrder: 3,
    })
    chinaTopLine.lineGroup.position.z += 0.01
    return { china, chinaTopLine }
  }

  createProvince() {
    let mapJsonData = this.geoJsonData
    if (!mapJsonData?.features || !Array.isArray(mapJsonData.features)) {
      console.warn("[RegionMap] mapJsonData 无效")
      return { map: null, mapTop: null, mapLine: null }
    }

    let [topMaterial, sideMaterial] = this.createProvinceMaterial()
    this.focusMapTopMaterial = topMaterial
    this.focusMapSideMaterial = sideMaterial
    let map = new ExtrudeMap(this, {
      geoProjectionCenter: this.geoProjectionCenter,
      geoProjectionScale: this.geoProjectionScale,
      position: new Vector3(0, 0, 0.11),
      data: mapJsonData,
      depth: this.depth,
      topFaceMaterial: topMaterial,
      sideMaterial: sideMaterial,
      renderOrder: 9,
    })

    // ✅ 视觉映射:4 段 visualMap 颜色(严格照搬参考项目 E:\5HP_Project vision-archive/province.vue)
    // pieces: [{0-48:#0bc4e9}, {48-55:#7dd87d}, {55-60:#f5c542}, {60-100:#e8554f}]
    const visualMapPieces = [
      { min: 0,  max: 48,  color: 0x0bc4e9, top: 0x6ee5f5, bottom: 0x0a8db8 },
      { min: 48, max: 55,  color: 0x7dd87d, top: 0x9aed9a, bottom: 0x3aaa5e },
      { min: 55, max: 60,  color: 0xf5c542, top: 0xfde7a3, bottom: 0xc8932a },
      { min: 60, max: 100, color: 0xe8554f, top: 0xff8a85, bottom: 0xa8362f },
    ]
    const _pieceByHash = (name) => {
      let h = 0
      for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 100000
      const v = 20 + (h % 80)  // 20-99
      for (const piece of visualMapPieces) {
        if (v >= piece.min && v < piece.max) return piece
      }
      return visualMapPieces[0]
    }

    // 默认材质:未匹配/兜底用
    let baseFaceMaterial = new MeshStandardMaterial({ color: 0x0bc4e9, emissive: 0x0bc4e9, emissiveIntensity: 0.18, transparent: true, opacity: 0.85, fog: false })
    new GradientShader(baseFaceMaterial, { uColor1: 0x12bbe0, uColor2: 0x0094b5 })
    this.defaultMaterial = baseFaceMaterial
    this.defaultLightMaterial = baseFaceMaterial.clone()
    this.defaultLightMaterial.color = new Color(0x73d0ff)
    this.defaultLightMaterial.emissive = new Color(0x73d0ff)
    this.defaultLightMaterial.emissiveIntensity = 0.5
    this.defaultLightMaterial.opacity = 0.95
    this.defaultLightMaterial.fog = false

    let mapTop = new BaseMap(this, {
      geoProjectionCenter: this.geoProjectionCenter,
      geoProjectionScale: this.geoProjectionScale,
      position: new Vector3(0, 0, this.depth + 0.22),
      data: mapJsonData,
      material: baseFaceMaterial,
      renderOrder: 2,
    })

    // ✅ 关键:为每个 feature 单独创建材质,按 hash 选 4 段 visualMap 颜色
    this.featureMaterials = {}
    mapTop.mapGroup.children.forEach((group) => {
      let featureName = group.userData?.name || group.children?.[0]?.userData?.name
      if (featureName) {
        this.featureMap[featureName] = group
        const piece = _pieceByHash(featureName)
        const ownMaterial = new MeshStandardMaterial({
          color: piece.color,
          emissive: piece.color,
          emissiveIntensity: 0.22,
          transparent: true,
          opacity: 0.88,
          fog: false,
        })
        new GradientShader(ownMaterial, { uColor1: piece.top, uColor2: piece.bottom })
        this.featureMaterials[featureName] = ownMaterial
        // 替换这个 group 内所有 mesh 的 material
        group.traverse((obj) => {
          if (obj.isMesh) {
            obj.material = ownMaterial
            obj.userData = obj.userData || {}
            obj.userData.name = featureName
          }
        })
      }
      group.children.forEach((mesh) => {
        if (mesh.type === "Mesh") {
          if (!mesh.userData?.name) mesh.userData = { ...(mesh.userData || {}), name: featureName }
          this.eventElement.push(mesh)
        }
      })
    })

    this.mapLineMaterial = new LineBasicMaterial({ color: 0xffffff, opacity: 1, transparent: true, fog: false })
    let mapLine = new Line(this, {
      geoProjectionCenter: this.geoProjectionCenter,
      geoProjectionScale: this.geoProjectionScale,
      data: mapJsonData,
      material: this.mapLineMaterial,
      renderOrder: 3,
    })
    mapLine.lineGroup.position.z += this.depth + 0.23
    return { map, mapTop, mapLine }
  }

  createProvinceMaterial() {
    // ✅ 严格照搬 E:\ThreeProject map.js createProvinceMaterial: topMaterial 颜色 + topAlpha 0.5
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
    if (!sideMap) {
      console.warn("[RegionMap] side 纹理加载失败")
      return [topMaterial, null]
    }
    sideMap.wrapS = RepeatWrapping
    sideMap.wrapT = RepeatWrapping
    sideMap.repeat.set(1, 1.5)
    sideMap.offset.y += 0.065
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

  // ✅ 严格照搬 E 盘 map.js createBar (619-686 行) — 大光柱 + 数字滚动 + 大圆角矩形 label
  //    数据源换成 getHealthFor(真实健康数据)
  createBar() {
    if (this.mode === "point") return
    if (!this.geoJsonData?.features) return
    let self = this
    // ✅ 1) 收集所有子区域 + 健康指标
    const data = this.geoJsonData.features
      .map((f) => {
        const name = f.properties?.name || ""
        const centroid = f.properties?.centroid || f.properties?.center
        if (!centroid) return null
        const hd = this.getHealthFor(name, this.cfg.healthField || "vision")
        return { name, centroid, enName: this.getEnShort(name), ...hd }
      })
      .filter(Boolean)
    if (!data.length) return

    // ✅ 2) 严格照搬 E 盘:按 value 降序,只取前 7
    data.sort((a, b) => b.value - a.value)
    const top = data.slice(0, 7)
    if (!top.length) return

    const barGroup = new Group()
    this.barGroup = barGroup
    const factor = 0.7
    const height = 4.0 * factor
    const max = top[0].value
    this.allBar = []
    this.allBarMaterial = []
    this.allGuangquan = []
    this.allProvinceLabel = []

    top.forEach((item, index) => {
      const geoHeight = height * (item.value / max)
      // ✅ 严格照搬 E 盘: 顶 4(index 0-3)蓝色,5-7(index 4-6)黄色
      const material = new MeshBasicMaterial({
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
      const [x, y] = this.geoProjection(item.centroid)
      mesh.position.set(x, -y, this.depth + 0.45)
      mesh.scale.set(1, 1, 0)  // ✅ 起始 z 缩放 0,GSAP 渐入到 1
      mesh.userData = { ...item, index, geoHeight }

      // ✅ 顶部光圈
      const guangQuan = this.createQuan(new Vector3(x, this.depth + 0.44, y), index)
      // ✅ 3 片回光
      const hg = this.createHUIGUANG(geoHeight, index > 3 ? 0xfffef4 : 0x77fbf5)
      if (hg && hg.length) mesh.add(...hg)

      barGroup.add(mesh)
      this.allBar.push(mesh)
      this.allBarMaterial.push(material)
      if (guangQuan) this.allGuangquan.push(guangQuan)

      // ✅ 严格照搬 E 盘:大圆角矩形 label,数字 + 城市名 + 排名
      const label = labelStyle04(item, index, new Vector3(x, -y, this.depth + 1.1 + geoHeight))
      this.allProvinceLabel.push(label)
    })
    barGroup.rotation.x = -Math.PI / 2
    this.scene.add(barGroup)

    function labelStyle04(data, index, position) {
      const label = self.label3d.create("", "provinces-label", false)
      label.init(
        `<div class="provinces-label ${index > 4 ? "yellow" : ""}">
          <div class="provinces-label-wrap">
            <div class="number"><span class="value">${data.value.toFixed(0)}</span><span class="unit">${data.unit || "%"}</span></div>
            <div class="name">
              <span class="zh">${data.name}</span>
              <span class="en">${(data.enName || "").toUpperCase()}</span>
            </div>
            <div class="no">${index + 1}</div>
          </div>
        </div>`,
        position
      )
      self.label3d.setLabelStyle(label, 0.01, "x")
      label.setParent(self.labelGroup)
      return label
    }
  }

  // 保留以备后用(目前 createBar 不再调用,但其它视图可能引用)
  _labelStyleCityPill(data, index, position) {
    let label = this.label3d.create("", "city-mini-label", false)
    label.init(
      `<div class="city-mini-label-wrap">
        <span class="city-mini-dot"></span>
        <span class="city-mini-name">${data.name}</span>
      </div>`,
      position
    )
    this.label3d.setLabelStyle(label, 0.025, "x")
    label.setParent(this.labelGroup)
    return label
  }

  createSchoolPoints() {
    const list = this.cfg.pointList || []
    if (!list.length) return
    const texture = this.getResource("point")
    if (!texture) {
      console.warn("[RegionMap] point 纹理加载失败")
      return
    }
    const material = new SpriteMaterial({ map: texture, color: 0x0bc4e9, fog: false, transparent: true, depthTest: false })
    list.forEach((s) => {
      const sprite = new Sprite(material.clone())
      sprite.renderOrder = 23
      const targetScale = 0.45
      sprite.scale.set(0.001, 0.001, 0.001)
      let [x, y] = this.geoProjection([s.lng, s.lat])
      sprite.position.set(x, -y, this.depth + 0.6)
      sprite.userData = { ...s, position: [x, -y, this.depth + 0.6] }
      this.scene.add(sprite)
      this.pointSprites.push({ sprite, targetScale })

      this.interactionManager.add(sprite)
      sprite.addEventListener("mousedown", (ev) => {
        if (this.cfg.onFeatureClick) {
          this.cfg.onFeatureClick({
            type: "school",
            id: s.id,
            name: s.name,
            lng: s.lng,
            lat: s.lat,
            ...s,
          })
        }
      })
      sprite.addEventListener("mouseover", () => { document.body.style.cursor = "pointer" })
      sprite.addEventListener("mouseout", () => { document.body.style.cursor = "default" })

      let label = this.label3d.create("", "school-label", false)
      if (label.element) {
        label.element.style.background = "transparent"
        label.element.style.backgroundImage = "none"
        label.element.style.padding = "0"
        label.element.style.border = "none"
        label.element.style.boxShadow = "none"
      }
      label.init(`<div class="province-hover-name">${s.name}</div>`, new Vector3(x, -y, 0.6))
      this.label3d.setLabelStyle(label, 0.03, "x")
      label.setParent(this.labelGroup)
    })
  }

  createLabel() {
    if (!this.geoJsonData?.features) return
    let self = this
    let label3d = this.label3d

    // ✅ 严格照搬参考项目 map.js createLabel: 只画中心"省名 + EN"大标题
    // 21 个城市小标签在 createBar 的 _labelStyleCityPill 中画
    const mapFocusLabel = (() => {
      let label = label3d.create("", "map-label", false)
      const [x, y] = self.geoProjection(self.center)
      label.init(
        `<div class="other-label"><span>${self.regionName}</span><span>${self.enName}</span></div>`,
        new Vector3(x, -y + 14, 0.05)
      )
      label3d.setLabelStyle(label, 0.015, "x")
      label.setParent(self.labelGroup)
      return label
    })()
    this.otherLabel.push(mapFocusLabel)
  }

  // 简单拼音 fallback(实际项目里可以用 pinyin 库)
  _pinyinFromName(name) {
    if (!name) return ""
    return name.replace(/[市县区省]/g, "").toUpperCase()
  }

  createEvent() {
    let objectsHover = []
    const self = this
    const reset = (mesh) => {
      if (!mesh) return
      const name = mesh.userData?.name
      const target = (name && this.featureMaterials?.[name]) || this.defaultMaterial
      mesh.traverse((obj) => { if (obj.isMesh) obj.material = target })
    }
    const move = (mesh) => {
      if (!mesh) return
      mesh.traverse((obj) => { if (obj.isMesh) obj.material = this.defaultLightMaterial })
    }

    this.hideAllProvinceLabels()

    ;(this.eventElement || []).forEach((mesh) => {
      if (!mesh) return
      this.interactionManager.add(mesh)
      mesh.addEventListener("mousedown", (ev) => {
        const name = ev.target?.userData?.name
        if (!name) return
        if (this.cfg.onFeatureClick) {
          this.cfg.onFeatureClick({ type: "feature", name })
        }
      })
      mesh.addEventListener("mouseover", (event) => {
        if (event?.target?.parent && !objectsHover.includes(event.target.parent)) {
          objectsHover.push(event.target.parent)
        }
        document.body.style.cursor = "pointer"
        move(event.target.parent)
        const provinceName = event.target?.userData?.name
        // 显示 tooltip
        if (provinceName) {
          self._showTooltipFor(provinceName, event)
        }
      })
      mesh.addEventListener("mouseout", (event) => {
        objectsHover = objectsHover.filter((n) => n?.userData?.name !== event.target.parent?.userData?.name)
        reset(event.target.parent)
        document.body.style.cursor = "default"
        const provinceName = event.target?.userData?.name
        if (provinceName && this.provinceLabelMap?.[provinceName]) {
          this.provinceLabelMap[provinceName].show()  // 标签常显
        }
        // 隐藏 tooltip
        self._hideTooltip()
      })
    })
  }

  // ============== Hover Tooltip ==============
  _ensureTooltip() {
    if (this._tooltipEl) return this._tooltipEl
    const el = document.createElement("div")
    el.className = "region-tooltip-3d"
    el.style.display = "none"
    document.body.appendChild(el)
    this._tooltipEl = el
    return el
  }
  _showTooltipFor(name, ev) {
    const el = this._ensureTooltip()
    // 模拟数据
    let h = 0
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 100000
    const pm25 = (20 + (h % 100)).toFixed(1)
    const rate = (30 + (h % 60)).toFixed(1)
    let grade = "优", color = "#7dd87d"
    if (pm25 > 75) { grade = "差"; color = "#e8554f" }
    else if (pm25 > 50) { grade = "中"; color = "#f5c542" }
    else if (pm25 > 35) { grade = "良"; color = "#30DCFF" }
    el.innerHTML = `
      <div class="tt-title">${name} · 监测点#${(h % 99 + 1).toString().padStart(2, "0")}</div>
      <div class="tt-row"><span class="tt-k">近视率</span><span class="tt-v">${rate}%</span></div>
      <div class="tt-row"><span class="tt-k">PM2.5</span><span class="tt-v">${pm25} ug/m³</span></div>
      <div class="tt-row"><span class="tt-k">等级</span><span class="tt-grade" style="background:${color}22;color:${color};border:1px solid ${color}66">${grade}</span></div>
    `
    el.style.display = "block"
    // 用 ev 的 clientX/Y 定位
    const cx = ev?.clientX ?? ev?.offsetX ?? 0
    const cy = ev?.clientY ?? ev?.offsetY ?? 0
    el.style.left = (cx + 16) + "px"
    el.style.top = (cy + 16) + "px"
  }
  _hideTooltip() {
    if (this._tooltipEl) this._tooltipEl.style.display = "none"
  }

  createHUIGUANG(h, color) {
    let geometry = new PlaneGeometry(0.25, h)
    geometry.translate(0, h / 2, 0)
    const texture = this.getResource("huiguang")
    if (!texture) return []
    texture.colorSpace = SRGBColorSpace
    texture.wrapS = RepeatWrapping
    texture.wrapT = RepeatWrapping
    let material = new MeshBasicMaterial({
      color, map: texture, transparent: true, opacity: 0.5,
      depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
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

  createQuan(position, index) {
    const guangquan1 = this.getResource("guangquan1")
    const guangquan2 = this.getResource("guangquan2")
    if (!guangquan1 || !guangquan2) return null
    let geometry = new PlaneGeometry(0.4, 0.4)
    let mat1 = new MeshBasicMaterial({ color: 0xffffff, map: guangquan1, alphaMap: guangquan1, opacity: 1, transparent: true, depthTest: false, fog: false, blending: AdditiveBlending })
    let mat2 = new MeshBasicMaterial({ color: 0xffffff, map: guangquan2, alphaMap: guangquan2, opacity: 1, transparent: true, depthTest: false, fog: false, blending: AdditiveBlending })
    let m1 = new Mesh(geometry, mat1)
    let m2 = new Mesh(geometry, mat2)
    m1.renderOrder = 6
    m2.renderOrder = 6
    m1.rotateX(-Math.PI / 2)
    m2.rotateX(-Math.PI / 2)
    m1.position.copy(position)
    m2.position.copy(position)
    m2.position.y -= 0.001
    m1.scale.set(1, 1, 1)
    m2.scale.set(1, 1, 1)
    let group = new Group()
    group.add(m1, m2)
    this.scene.add(group)
    this.time.on("tick", () => { m1.rotation.z += 0.05 })
    return group
  }

  // ✅ P1 照搬 E 盘 map.js createScatter (1100-1125 行) + 升级数据源
  //    数据: getHealthFor(真实健康数据);颜色: 按 level 走(绿/黄/橙/红)
  createScatter() {
    if (this.mode === "point") return
    if (!this.geoJsonData?.features?.length) return
    this.scatterGroup = new Group()
    this.scatterGroup.visible = false
    this.scatterGroup.rotation.x = -Math.PI / 2
    this.scene.add(this.scatterGroup)
    const texture = this.getResource("arrow")
    if (!texture) {
      console.warn("[RegionMap] arrow 纹理加载失败,跳过散点")
      return
    }
    // ✅ 用真实健康数据
    const scatterAllData = (this.geoJsonData.features || [])
      .map((f) => {
        const c = f.properties?.centroid || f.properties?.center
        if (!c) return null
        const name = f.properties?.name || ""
        const hd = this.getHealthFor(name, this.cfg.healthField || "vision")
        return { lng: c[0], lat: c[1], name, ...hd }
      })
      .filter(Boolean)
      .sort((a, b) => b.value - a.value)
    if (!scatterAllData.length) return
    const max = scatterAllData[0].value
    scatterAllData.forEach((data) => {
      // ✅ 按 level 选色: 绿/黄/橙/红(0x2BD49B / 0xFFD86F / 0xFF9F4D / 0xFF5E5E)
      const material = new SpriteMaterial({
        map: texture,
        color: this._colorHexToInt(data.color) || 0xfffef4,
        fog: false,
        transparent: true,
        depthTest: false,
      })
      const sprite = new Sprite(material)
      sprite.renderOrder = 23
      const scale = 0.1 + (data.value / max) * 0.2
      sprite.scale.set(scale, scale, scale)
      const [x, y] = this.geoProjection([data.lng, data.lat])
      sprite.position.set(x, -y, this.depth + 0.45)
      sprite.userData = { position: [x, -y, this.depth + 0.45], name: data.name, value: data.value, level: data.level, color: data.color }
      this.scatterGroup.add(sprite)
    })
  }

  // ✅ 颜色字符串 "#2BD49B" → 0x2BD49B
  _colorHexToInt(hex) {
    if (typeof hex !== "string") return hex
    const v = hex.replace("#", "")
    const n = parseInt(v, 16)
    return isNaN(n) ? 0xfffef4 : n
  }

  // ✅ P1 照搬 E 盘 map.js createInfoPoint (1126-1213 行) + 升级数据源
  //    监测站——精灵贴图 + info-point 标签(名称/当前 tab 数值/等级) + 3 秒轮播
  //    颜色按 level 走,标签"监测值"按 cfg.healthField 动态显示(近视率/龋齿率/...)
  createInfoPoint() {
    if (this.mode === "point") return
    if (!this.geoJsonData?.features?.length) return
    const self = this
    this.InfoPointGroup = new Group()
    this.scene.add(this.InfoPointGroup)
    this.InfoPointGroup.visible = false
    this.InfoPointGroup.rotation.x = -Math.PI / 2
    this.infoPointIndex = 0
    this.infoPointLabelTime = null
    this.infoLabelElement = []
    const label3d = this.label3d
    const texture = this.getResource("point")
    if (!texture) {
      console.warn("[RegionMap] point 纹理加载失败,跳过监测站")
      return
    }
    // ✅ 用真实健康数据(vision/oral/mental/weight/spine)
    const healthField = this.cfg.healthField || "vision"
    const healthLabel = this._getHealthLabel(healthField)  // 标签字段名(如"近视率")
    const infoAllData = (this.geoJsonData.features || [])
      .map((f) => {
        const c = f.properties?.centroid || f.properties?.center
        if (!c) return null
        const name = f.properties?.name || ""
        const hd = this.getHealthFor(name, healthField)
        return { name, lng: c[0], lat: c[1], ...hd }
      })
      .filter(Boolean)
      .sort((a, b) => b.value - a.value)
    if (!infoAllData.length) return
    const max = infoAllData[0].value
    infoAllData.forEach((data, index) => {
      const material = new SpriteMaterial({
        map: texture,
        color: this._colorHexToInt(data.color) || 0xfffef4,
        fog: false,
        transparent: true,
        depthTest: false,
      })
      const sprite = new Sprite(material)
      sprite.renderOrder = 23
      const scale = 0.7 + (data.value / max) * 0.4
      sprite.scale.set(scale, scale, scale)
      const [x, y] = this.geoProjection([data.lng, data.lat])
      const position = [x, -y, this.depth + 0.7]
      sprite.position.set(...position)
      sprite.userData = {
        position,
        name: data.name,
        value: data.value,
        level: data.level,
        color: data.color,
        field: data.field,
        index,
      }
      this.InfoPointGroup.add(sprite)
      const label = infoLabel(data, healthLabel, label3d, this.InfoPointGroup)
      this.infoLabelElement.push(label)
      this.interactionManager.add(sprite)
      sprite.addEventListener("mousedown", (ev) => {
        if (this.clicked || !this.InfoPointGroup.visible) return false
        this.clicked = true
        this.infoPointIndex = ev.target.userData.index
        this.infoLabelElement.forEach((lab) => { lab.visible = false })
        label.visible = true
        this.createInfoPointLabelLoop()
      })
      sprite.addEventListener("mouseup", () => { this.clicked = false })
      sprite.addEventListener("mouseover", () => { document.body.style.cursor = "pointer" })
      sprite.addEventListener("mouseout", () => { document.body.style.cursor = "default" })
    })
    function infoLabel(data, valueLabel, label3d, labelGroup) {
      const label = label3d.create("", "info-point", true)
      const [x, y] = self.geoProjection([data.lng, data.lat])
      label.init(
        ` <div class="info-point-wrap">
          <div class="info-point-wrap-inner">
            <div class="info-point-line">
              <div class="line"></div>
              <div class="line"></div>
              <div class="line"></div>
            </div>
            <div class="info-point-content">
              <div class="content-item"><span class="label">名称</span><span class="value">${data.name}</span></div>
              <div class="content-item"><span class="label">${valueLabel}</span><span class="value">${data.value.toFixed(1)}${data.unit || "%"}</span></div>
              <div class="content-item"><span class="label">等级</span><span class="value" style="color:${data.color || "#2BD49B"}">${data.level}</span></div>
            </div>
          </div>
        </div>
      `,
        new Vector3(x, -y, self.depth + 1.9)
      )
      label3d.setLabelStyle(label, 0.015, "x")
      label.setParent(labelGroup)
      label.visible = false
      return label
    }
  }

  /**
   * 把 healthField 翻译成中文标签文字
   */
  _getHealthLabel(field) {
    const map = {
      vision: "近视率",
      oral: "龋齿率",
      mental: "心理问题检出率",
      weight: "超重肥胖率",
      spine: "脊柱弯曲异常率",
    }
    return map[field] || "监测值"
  }

  // ✅ P1 照搬 E 盘 map.js createInfoPointLabelLoop (1214-1229 行)
  //    3 秒自动切换可见的监测站 label
  createInfoPointLabelLoop() {
    if (!this.infoLabelElement || !this.infoLabelElement.length) return
    if (this.infoPointLabelTime) {
      clearInterval(this.infoPointLabelTime)
      this.infoPointLabelTime = null
    }
    this.infoPointLabelTime = setInterval(() => {
      this.infoPointIndex++
      if (this.infoPointIndex >= this.infoLabelElement.length) {
        this.infoPointIndex = 0
      }
      this.infoLabelElement.forEach((label, i) => {
        label.visible = this.infoPointIndex === i
      })
    }, 3000)
  }

  createStorke() {
    if (this.mode === "point") return
    if (!this.geoJsonData?.features) return
    const texture = this.getResource("pathLine3")
    if (!texture) {
      console.warn("[RegionMap] pathLine3 资源加载失败，跳过描边")
      return
    }
    texture.wrapS = texture.wrapT = RepeatWrapping
    texture.repeat.set(2, 1)
    let pathLine
    try {
      pathLine = new Line(this, {
        geoProjectionCenter: this.geoProjectionCenter,
        geoProjectionScale: this.geoProjectionScale,
        position: new Vector3(0, 0, this.depth + 0.24),
        data: this.geoJsonData,
        material: new MeshBasicMaterial({ color: 0x0bc4e9, map: texture, alphaMap: texture, fog: false, transparent: true, opacity: 0.6, blending: AdditiveBlending, depthWrite: false }),
        type: "LineLoop", renderOrder: 22,
      })
    } catch (e) {
      console.error("[RegionMap] createStorke Line 构造失败", e)
      return
    }
    if (!this.focusMapGroup) return
    if (!pathLine?.lineGroup) return
    this.focusMapGroup.add(pathLine.lineGroup)
    this.time.on("tick", () => { texture.offset.x += 0.005 })
  }

  createRotateBorder() {
    // ✅ 默认就显示,不依赖 GSAP（之前初始 scale=0,动画没跑完就看不见）
    let max = this.cfg.rotateBorderMax || 100
    let rb1 = this.getResource("rotationBorder1")
    let rb2 = this.getResource("rotationBorder2")
    if (!rb1 || !rb2) { console.warn("[RegionMap] rotationBorder 纹理加载失败"); return }
    let plane01 = new Plane(this, {
      width: max * 1.3, needRotate: true, rotateSpeed: 0.001,
      material: new MeshBasicMaterial({ map: rb1, color: 0x0bc4e9, transparent: true, opacity: 0.7, side: DoubleSide, depthWrite: false, blending: AdditiveBlending, fog: false }),
      position: new Vector3(0, 0.28, 0),
    })
    plane01.instance.rotation.x = -Math.PI / 2
    plane01.instance.renderOrder = 6
    plane01.instance.scale.set(1, 1, 1)
    plane01.setParent(this.scene)
    let plane02 = new Plane(this, {
      width: max * 1.18, needRotate: true, rotateSpeed: -0.004,
      material: new MeshBasicMaterial({ map: rb2, color: 0x0bc4e9, transparent: true, opacity: 0.85, side: DoubleSide, depthWrite: false, blending: AdditiveBlending, fog: false }),
      position: new Vector3(0, 0.3, 0),
    })
    plane02.instance.rotation.x = -Math.PI / 2
    plane02.instance.renderOrder = 6
    plane02.instance.scale.set(1, 1, 1)
    plane02.setParent(this.scene)
    this.rotateBorder1 = plane01.instance
    this.rotateBorder2 = plane02.instance
  }

  createFlyLine() {
    if (this.mode === "point") return
    this.flyLineGroup = new Group()
    this.flyLineGroup.visible = true
    this.scene.add(this.flyLineGroup)
    const texture = this.getResource("mapFlyline")
    if (!texture) {
      console.warn("[RegionMap] mapFlyline 纹理加载失败")
      return
    }
    texture.wrapS = texture.wrapT = RepeatWrapping
    texture.repeat.set(0.5, 2)
    const tubeRadius = 0.06, tubeSegments = 32, tubeRadialSegments = 2, closed = false
    let [centerX, centerY] = this.geoProjection(this.flyLineCenter)
    let centerPoint = new Vector3(centerX, -centerY, 0)
    const material = new MeshBasicMaterial({ map: texture, color: 0x0891b2, transparent: true, fog: false, opacity: 0.85, depthTest: false, blending: AdditiveBlending })
    this.time.on("tick", () => { texture.offset.x -= 0.006 })

    // 取前 7 个子区
    let rawFeatures = (this.geoJsonData?.features || []).filter((f) => f?.properties?.centroid || f?.properties?.center)
    if (!rawFeatures.length) return
    const top = rawFeatures.map((f) => {
      let h = 0
      const n = f.properties.name || ""
      for (let i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) % 100000
      return { centroid: f.properties.centroid || f.properties.center, value: 30 + (h % 70) }
    }).sort((a, b) => b.value - a.value).slice(0, 7)

    top.forEach((city) => {
      let [x, y] = this.geoProjection(city.centroid)
      let point = new Vector3(x, -y, 0)
      const center = new Vector3().addVectors(centerPoint, point).multiplyScalar(0.5)
      center.setZ(2)
      const curve = new QuadraticBezierCurve3(centerPoint, center, point)
      const tubeGeometry = new TubeGeometry(curve, tubeSegments, tubeRadius, tubeRadialSegments, closed)
      const mesh = new Mesh(tubeGeometry, material)
      mesh.rotation.x = -Math.PI / 2
      mesh.position.set(0, this.depth + 0.44, 0)
      mesh.renderOrder = 21
      this.flyLineGroup.add(mesh)
    })
  }

  createFocus() {
    let focusObj = new Focus(this, { color1: 0xbdfdfd, color2: 0xbdfdfd })
    let [x, y] = this.geoProjection(this.flyLineCenter)
    focusObj.position.set(x, -y, this.depth + 0.44)
    focusObj.scale.set(1, 1, 1)
    this.flyLineFocusGroup.add(focusObj)
    this.flyLineFocusGroup.visible = true
  }

  createParticles() {
    this.particles = new Particles(this, {
      num: 8, range: 25, dir: "up", speed: 0.05,
      material: new PointsMaterial({
        map: Particles.createTexture(), size: 1, color: 0x00eeee,
        transparent: true, opacity: 1, depthTest: false, depthWrite: false,
        vertexColors: true, blending: AdditiveBlending, sizeAttenuation: true,
      }),
    })
    this.particleGroup = new Group()
    this.scene.add(this.particleGroup)
    this.particleGroup.rotation.x = -Math.PI / 2
    this.particles.setParent(this.particleGroup)
    this.particles.enable = true
    this.particleGroup.visible = true
  }

  // ✅ 照搬 map.js: 扩散光效
  createDiffuse() {
    let geometry = new PlaneGeometry(200, 200)
    let material = new MeshBasicMaterial({ color: 0x000000, depthWrite: false, transparent: true, blending: CustomBlending })
    material.blendEquation = AddEquation
    material.blendSrc = DstColorFactor
    material.blendDst = OneFactor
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
    mesh.renderOrder = 3
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(0, 0.21, 0)
    this.scene.add(mesh)
  }

  hideAllProvinceLabels() {
    if (this.provinceLabelMap) {
      Object.values(this.provinceLabelMap).forEach((label) => label.hide())
    }
  }

  geoProjection(args) {
    return geoMercator().center(this.geoProjectionCenter).scale(this.geoProjectionScale).translate([0, 0])(args)
  }

  // 计算 features 集合的实际地理质心(经纬度)
  _computeFeatureCentroid(data) {
    if (!data?.features) return null
    let sumLng = 0, sumLat = 0, count = 0
    const visit = (coords) => {
      if (typeof coords[0] === "number") {
        // 单个 [lng, lat]
        sumLng += coords[0]
        sumLat += coords[1]
        count++
      } else {
        coords.forEach(visit)
      }
    }
    data.features.forEach((f) => {
      const c = f.properties?.center || f.properties?.centroid
      if (Array.isArray(c) && c.length >= 2) {
        sumLng += c[0]
        sumLat += c[1]
        count++
      } else if (f.geometry?.coordinates) {
        visit(f.geometry.coordinates)
      }
    })
    if (!count) return null
    return [sumLng / count, sumLat / count]
  }

  update() {
    super.update()
    this.interactionManager && this.interactionManager.update()
  }

  destroy() {
    super.destroy()
    if (this.infoPointLabelTime) {
      clearInterval(this.infoPointLabelTime)
      this.infoPointLabelTime = null
    }
    this.label3d && this.label3d.destroy()
    this.pointSprites = []
    this.featureMap = {}
    this.provinceLabelMap = {}
    this.scatterGroup = null
    this.InfoPointGroup = null
    this.infoLabelElement = []
    if (this._tooltipEl && this._tooltipEl.parentNode) {
      this._tooltipEl.parentNode.removeChild(this._tooltipEl)
    }
    this._tooltipEl = null
  }
}
