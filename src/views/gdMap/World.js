import {
  Fog,
  Group,
  MeshBasicMaterial,
  DirectionalLight,
  AmbientLight,
  PointLight,
  Vector3,
  Vector2,
  MeshLambertMaterial,
  LineBasicMaterial,
  Color,
  MeshStandardMaterial,
  PlaneGeometry,
  Mesh,
  DoubleSide,
  RepeatWrapping,
  SRGBColorSpace,
  AdditiveBlending,
  NearestFilter,
  BoxGeometry,
  Sprite,
  TubeGeometry,
  QuadraticBezierCurve3,
  SpriteMaterial,
  CustomBlending,
  AddEquation,
  DstColorFactor,
  OneFactor,
} from "three"
import { Line2 } from "three/examples/jsm/lines/Line2.js"
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js"
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js"
import {
  Mini3d,
  ExtrudeMap,
  BaseMap,
  Line,
  Grid,
  Label3d,
  Plane,
  Particles,
  GradientShader,
  DiffuseShader,
  Focus,
  transfromMapGeoJSON,
} from "@/mini3d"

import { geoMercator } from "d3-geo"
import labelIcon from "@/assets/texture/label-icon.png"
import gsap from "gsap"
import emitter from "@/utils/emitter"
import { InteractionManager } from "three.interactive"

function sortByValue(data) {
  data.sort((a, b) => b.value - a.value)
  return data
}

/**
 * 省份3D地图 World 类
 * 视觉风格完全参考 E:\ThreeProject\src\views\gdMap\map.js (World class)
 */
export class World extends Mini3d {
  constructor(canvas, options = {}) {
    super(canvas)

    const cfg = options.mapCfg || {}

    // ✅ 市级看板专用：去掉 3D 地图表层方块（顶面发光层 + 顶面描边线）
    //    保留 3D 侧面+底面挤出体,只隐藏"亮蓝色顶面方块"。
    //    区县下钻走光柱(eventElement),不受影响。
    this.hideTopFace = !!cfg.hideTopFace

    // ✅ 可选：是否隐藏"区县分割线"（市级看板默认显示真实边界分割线）
    //    打开后可隐藏全部区县之间的青色细线。预留开关给特殊场景使用。
    this.hideDistrictDivisions = !!cfg.hideDistrictDivisions

    // ✅ 可选：autoFit 目标投影跨度（单位）
    //    省级默认 30，市级/县区级可设更小值让地图显示更小
    this.autoFitTargetSpan = cfg.autoFitTargetSpan || 30
    // ✅ 可选：隐藏区域名标签（县区级看板不需要每个区县名叠在地图上）
    this.hideRegionLabels = !!cfg.hideRegionLabels

    // ✅ 县区级看板专用：隐藏光柱（createBar）和黑色信息点（createInfoPoint）
    //    仅保留学校标记点 + 学校名标签，展示更简洁
    this.hideBars = !!cfg.hideBars
    this.hideTips = !!cfg.hideTips

    // ✅ 市级看板专用：跳过光柱(createBar)但保留区县健康标记(createDistrictHealthMarkers)
    //    效果：地图上不再有竖向光柱，只有小型彩色光点 + 黑色 hover tips
    this.skipBarMarkers = !!cfg.skipBarMarkers
    // ✅ 是否为健康标记启用黑色 hover tip（与全国大屏保持一致的"黑色信息卡片"样式）
    this.healthMarkerTip = cfg.healthMarkerTip !== false

    // ✅ 省级看板专用：去掉"健康小点"(createDistrictHealthMarkers) — 地图上不再有彩色光点
    //    配合更厚的 depth 使用，让省级 3D 块体更"立体"、更干净
    this.hideHealthMarkers = !!cfg.hideHealthMarkers

    // ✅ 省级看板专用：统一优化模式
    //    开启后：
    //      - 跳过 createInfoPoint()（图钉监测站 + 轮播黑色 tip）
    //      - 跳过 createScatter()（旧散点，跟新的彩色小坐标重复）
    //      - 跳过 createBar() 顶部的 labelBar()（"数值+市名+排名"胶囊标签）
    //    只影响省级看板；全国看板用 map.js 走自己的路径，不受此开关影响
    this.provinceMapMode = !!cfg.provinceMapMode

    // ✅ 市级看板专用：跟省级同款统一优化模式
    //    开启后：
    //      - 跳过 createInfoPoint()（图钉监测站 + 轮播黑色 tip）
    //      - 跳过 createScatter()（旧散点，跟新的彩色小坐标重复）
    //      - 跳过 createBar() 顶部的 labelBar()（"数值+县区名+排名"胶囊标签）
    //    只影响市级看板；省级走 provinceMapMode,全国走 map.js,互不影响
    this.cityMapMode = !!cfg.cityMapMode

    // ✅ 省级看板专用：保留 cfg.brightTopLine 兼容旧配置(现在已对齐全国地图,不再用此开关)
    //    表层描边改为 LineBasicMaterial 白色简单线,动态流光由 createStorke() 的 pathLine3 纹理负责
    this.brightTopLine = !!cfg.brightTopLine

    // ✅ 县区级看板专用：地图中央"寒亭区"主标题标签在 GSAP timeline 完成后才显示
    //    避免 3D 块体还没缩放到位时,主标题就先弹出来
    this.hideMapLabel = !!cfg.hideMapLabel

    // 调试日志
    console.log("[World] 初始化开始, options:", Object.keys(options))
    if (options.mapGeoJson) {
      console.log("[World] mapGeoJson features:", options.mapGeoJson.features?.length)
      console.log("[World] mapGeoJson type:", options.mapGeoJson.type)
    }
    if (options.chinaGeoJson) {
      console.log("[World] chinaGeoJson features:", options.chinaGeoJson.features?.length)
    }

    // 中心坐标（默认广东）
    this.geoProjectionCenter = cfg.geoProjectionCenter || [113.280637, 23.125178]
    // 缩放比例
    this.geoProjectionScale = cfg.geoProjectionScale || 120
    // 飞线中心
    this.flyLineCenter = cfg.flyLineCenter || [113.544372, 23.329249]
    // 地图拉伸高度
    this.depth = cfg.depth ?? 0.5
    // ✅ 当前 tab（用于 tip 内容动态更新）
    this.currentHealthTab = "vision"

    // 地图名称（显示在 label 上,中文）
    this.mapName = options.mapName || "广东省"
    this.mapEnName = options.mapEnName || "GUANGDONG PROVINCE"
    // ✅ 中文名（用于过滤 GeoJSON features,默认等于 mapName）
    this.mapNameCN = options.mapNameCN || this.mapName
    this.mapCenterCoord = cfg.mapCenterCoord || [113.280637, 20.625178]

    // ✅ GeoJSON 必须在 autoFit 之前赋值（_fitProjectionToFeatures 依赖 this.mapGeoJson）
    this.mapGeoJson = options.mapGeoJson // set before _fitProjectionToFeatures
    this.chinaGeoJson = options.chinaGeoJson
    // ✅ 父级 GeoJSON：用于市/县区看板画"其他区域"（省级看板用 chinaGeoJson）
    this.parentGeoJson = options.parentGeoJson || null
    // ✅ 区县分割线数据：市级看板专用，用于渲染区县之间的分割线
    this.districtDivisions = options.districtDivisions || null

    // ✅ 自适应居中 + 缩放：以 GeoJSON features 实际包围盒为基准，让任意省/市/县区
    //    都能像广东省一样默认居中、完整展示（参考省级看板-广东省实现方式）。
    //    cfg.autoFit === false 时关闭（保留调用方手动指定的投影参数）
    this.autoFit = cfg.autoFit !== false
    if (this.autoFit && this.mapGeoJson?.features?.length) {
      const features = this.mapGeoJson.features
      // 省级：多个 feature（每个市一个），市级/县区级：1个 feature
      const isProvinceLevel = features.length > 1
      this._fitProjectionToFeatures(isProvinceLevel)
    }

    // 子级数据（省→城市光柱 / 市→区县光柱 / 区→学校光柱）
    this.provinceData = options.provinceData || options.childData || []

    // 是否点击
    this.clicked = false

    // 雾
    this.scene.fog = new Fog(cfg.fogColor ?? 0x102736, 1, 50)
    // 背景色
    const bgColor = cfg.backgroundColor ?? 0x102736
    this.scene.background = new Color(bgColor)

    // 相机初始位置
    const camStart = cfg.cameraStart || [-13.767695123014105, 12.990152163077308, 39.28228164159694]
    this.cameraEndPos = cfg.cameraEnd || [-0.17427287762525134, 13.678992786206543, 20.688611202093714]
    this.camera.instance.position.set(...camStart)
    this.camera.instance.near = 1
    this.camera.instance.far = 10000
    this.camera.instance.updateProjectionMatrix()

    // 创建交互管理
    this.interactionManager = new InteractionManager(
      this.renderer.instance,
      this.camera.instance,
      this.canvas
    )

    this.assets = options.assets

    // 创建环境光
    this.initEnvironment()
    this.init()
  }

  init() {
    // 标签组
    this.labelGroup = new Group()
    this.label3d = new Label3d(this)
    this.labelGroup.rotation.x = -Math.PI / 2
    this.scene.add(this.labelGroup)

    // 飞线焦点光圈组
    this.flyLineFocusGroup = new Group()
    this.flyLineFocusGroup.visible = false
    this.flyLineFocusGroup.rotation.x = -Math.PI / 2
    this.scene.add(this.flyLineFocusGroup)

    // 区域事件元素
    this.eventElement = []
    // 鼠标移上移除的材质
    this.defaultMaterial = null
    this.defaultLightMaterial = null
    // 创建底部高亮
    this.createBottomBg()
    // 中国地图轮廓（底层展示用）
    if (this.chinaGeoJson) {
      this.createChinaBlurLine()
    }
    // 扩散网格
    this.createGrid()
    // 旋转圆环
    this.createRotateBorder()
    // 创建标签
    this.createLabel()
    // ✅ 创建区域名标签(省/市/县区名默认显示在区域中心)
    this.createRegionLabels()
    // 创建地图（包含其他省份填充 + 当前省份3D凸起）
    this.createMap()
    // ✅ 计算"区域视觉中心"(polylabel 算法),用于光柱/散点/监测站精确定位
    //    替代手写 centroid(可能与真实地图位置有偏差)
    this._visualCenters = this._computeRegionVisualCenters() || {}
    // ✅ 县区级看板(hideBars=true)：用视觉中心覆盖 flyLineCenter,
    //    让中心光柱/焦点环落在地图最胖的位置,而不是 centroid 偏的位置
    if (this.hideBars && this.mapGeoJson?.features?.length) {
      const firstFeat = this.mapGeoJson.features[0]
      const name = firstFeat?.properties?.name
      const vc = name ? this._visualCenters[name] : null
      if (Array.isArray(vc) && vc.length === 2) {
        this.flyLineCenter = vc
      }
      // ✅ 预计算学校展示位置（createFlyLine 和 createSchoolMarkers 共用）
      this._schoolPositions = this._computeSchoolPositions()
    }
    // 添加事件
    this.createEvent()
    // ✅ 全国看板地图优化：删除所有看板的光柱/散点/监测站/飞线/粒子/描边
    //    (createFlyLine / createFocus / createParticles / createScatter /
    //     createInfoPoint / createStorke / createBar 全部已停用)
    // ✅ 县区级看板 hideBars=true 时跳过散点图（避免与学校标记点重复）
    // ✅ 县区级看板 hideBars=true 时跳过区县健康标记（避免与学校标记点重复）
    //    市级看板 skipBarMarkers=true 时仍要保留健康标记（用户要的"小点+黑色 tips"效果）
    // ✅ 省级看板 hideHealthMarkers=true 时跳过区县健康标记（地图更干净）
    if ((!this.hideBars || this.skipBarMarkers) && !this.hideHealthMarkers) {
      this.createDistrictHealthMarkers()
    }

    // ✅ 还原原版"光柱 / 散点 / 监测站 / 飞线 / 焦点 / 粒子 / 描边"等功能
    //    4 个看板地图(全国/省/市/区县)都启用,具体由 hideBars/hideTips 标志微调
    if (!this.hideBars) this.createBar()      // ✅ 光柱（县区级 hideBars=true 时改用学校标记点）
    // ✅ 省级/市级看板优化模式：跳过旧散点（跟新的彩色小坐标重复）
    // ✅ 县区级看板：也跳过散点（hideBars=true 时改用 createSchoolMarkers）
    if (!this.provinceMapMode && !this.cityMapMode && !this.hideBars) this.createScatter()  // ✅ 散点
    // ✅ 省级/市级看板优化模式 或 hideTips=true：跳过图钉监测站 + 轮播黑色 tip
    if (!this.hideTips && !this.provinceMapMode && !this.cityMapMode && !this.hideBars) this.createInfoPoint() // ✅ 监测站（县区级 hideBars=true 时跳过）
    this.createFlyLine()                       // ✅ 飞线
    this.createFocus()                         // ✅ 中心焦点环
    this.createParticles()                     // ✅ 粒子动画
    this.createStorke()                        // ✅ 3D 块体顶部流光描边
    // ✅ 县区级看板 hideBars=true 时跳过区县健康标记（避免与学校标记点重复）
    //    市级看板 skipBarMarkers=true 时仍要保留健康标记
    // ✅ 省级看板 hideHealthMarkers=true 时跳过区县健康标记（地图更干净）
    if ((!this.hideBars || this.skipBarMarkers) && !this.hideHealthMarkers) {
      this.createDistrictHealthMarkers()
    }

    // 创建动画时间线
    console.log("[World] 创建 GSAP timeline")
    let tl = gsap.timeline({ onComplete: () => { console.log("[World] GSAP timeline complete") } })
    tl.pause()
    this.animateTl = tl
    console.log("[World] tl.pause() called, GSAP version:", gsap.version)
    this.setupAnimationTimeline(tl)
    console.log("[World] setupAnimationTimeline 完成")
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
    this.createPointLight({
      color: "#1d5e5e",
      intensity: 800,
      distance: 10000,
      x: -9,
      y: 3,
      z: -3,
    })
    this.createPointLight({
      color: "#1d5e5e",
      intensity: 200,
      distance: 10000,
      x: 0,
      y: 2,
      z: 5,
    })
  }

  createPointLight(pointParams) {
    const pointLight = new PointLight(0x1d5e5e, pointParams.intensity, pointParams.distance)
    pointLight.position.set(pointParams.x, pointParams.y, pointParams.z)
    this.scene.add(pointLight)
  }

  createMap() {
    console.log("[World] createMap 开始")
    let mapGroup = new Group()
    let focusMapGroup = new Group()
    this.focusMapGroup = focusMapGroup

    console.log("[World] mapGeoJson:", !!this.mapGeoJson, "features:", this.mapGeoJson?.features?.length)

    // 创建扩散
    this.createDiffuse()

    // 底层"其他区域"填充 + 描边（省级用 chinaGeoJson,市/县区用 parentGeoJson）
    if (this.parentGeoJson || this.chinaGeoJson) {
      const { area, areaLine } = this.createOtherArea()
      if (area) area.setParent(mapGroup)
      if (areaLine) areaLine.setParent(mapGroup)
    } else {
      // ✅ 异步加载全国 GeoJSON,加载完成后追加到 mapGroup
      this.loadChinaGeoJson().then((chinaData) => {
        if (!chinaData?.features) return
        this.chinaGeoJson = chinaData
        const { area, areaLine } = this.createOtherArea()
        if (area) mapGroup.add(area.mapGroup)
        if (areaLine) mapGroup.add(areaLine.lineGroup)
      })
    }

    // 省份3D挤出地图（市级看板：真实城市形状；省级看板：当前省）
    if (this.mapGeoJson) {
      const { map, mapTop, mapLine } = this.createProvince()
      map.setParent(focusMapGroup)
      // ✅ 市级看板 hideTopFace=true 时,mapTop/mapLine 为 null,跳过添加
      if (mapTop) mapTop.setParent(focusMapGroup)
      if (mapLine) mapLine.setParent(focusMapGroup)
      focusMapGroup.position.set(0, 0, -0.01)
      // ✅ 初始 z 缩放 0.001(扁平),由 setupAnimationTimeline 在 "focusMap" 标签处弹到 1
      //    对齐全国地图 map.js 的入场效果
      focusMapGroup.scale.set(1, 1, 0.001)
      mapGroup.add(focusMapGroup)

      // ✅ 区县分割线叠加层（市级看板专用）
      //    hideDistrictDivisions=true 时跳过（去掉每个区县的六边形方块边框）
      if (!this.hideDistrictDivisions && this.districtDivisions?.features?.length) {
        this.createDistrictDivisionLines(focusMapGroup)
      }
    }

    mapGroup.rotation.x = -Math.PI / 2
    // ✅ 居中：让 mapGroup 中心对齐 (0,0,0) 方便 lookAt(0,0,0) 时地图正好在画面中央
    mapGroup.position.set(0, 0, 0)
    // ✅ 对齐全国地图 map.js: 初始隐藏,由 setupAnimationTimeline 在 0.8s 时显示
    //    配合 fog 渐远动画,实现"地图从雾中浮现"的入场效果
    mapGroup.visible = false
    this.mapGroupRef = mapGroup  // ✅ 保存引用，供 createChinaOutline() 用
    this.scene.add(mapGroup)
    console.log("[World] mapGroup 已添加到 scene, scene.children:", this.scene.children.length)

    // ✅ 全国看板地图优化：删除所有看板的光柱(已停用 createBar)
    //    县区级看板 hideBars=true 时使用学校标记点
    //    市级看板 skipBarMarkers=true 时只保留 createDistrictHealthMarkers 的小点
    if (this.hideBars) {
      this.createSchoolMarkers()
    }
  }

  /**
   * 创建区县分割线（市级看板专用）
   * 使用 Line 组件渲染区县占位区域的边界线，与省级地图分割线效果一致
   */
  createDistrictDivisionLines(focusMapGroup) {
    if (!this.districtDivisions?.features?.length) return
    console.log("[World] createDistrictDivisionLines 开始, features:", this.districtDivisions.features.length)

    const w = this.sizes?.width || window.innerWidth
    const h = this.sizes?.height || window.innerHeight

    // ✅ 市级看板: 县区分割线对齐省级"白描边"风格
    //    之前是 0x30dcff(青蓝)叠在白线下面,用户要求参考图片(省级看板)的白线
    //    改为 0xffffff 白,这样白线 + 白底合并成稍粗的白色描边,视觉与省级一致
    //    青蓝流光(0x2bc4dc)只留在 createStorke() 的最外围轮廓
    const divisionMaterial = new LineMaterial({
      color: 0xffffff,
      linewidth: 1.5,
      transparent: true,
      opacity: 0.75,
      fog: false,
      resolution: new Vector2(w, h),
      depthTest: false,
      depthWrite: false,
      worldUnits: false,
    })

    // 使用 Line 组件渲染区县分割线
    const districtLine = new Line(this, {
      geoProjectionCenter: this.geoProjectionCenter,
      geoProjectionScale: this.geoProjectionScale,
      data: this.districtDivisions,
      material: divisionMaterial,
      type: "Line2",
      renderOrder: 10,
    })

    // 叠加在城市 3D 挤出体顶面之上略一点(略高于顶面,避免和 3D 侧面顶端 z-fighting)
    //    之前固定在 depth+0.35 是为对齐 mapLine 位置,但 hideTopFace 模式下会悬浮在空中
    districtLine.lineGroup.position.z += this.depth + 0.01
    focusMapGroup.add(districtLine.lineGroup)

    console.log("[World] 区县分割线已添加, lineGroup children:", districtLine.lineGroup.children.length)

    // 保存材质引用用于 resize 更新
    this._divisionMaterials = this._divisionMaterials || []
    this._divisionMaterials.push(divisionMaterial)
  }

  /**
   * 画"其他区域"的浅蓝色填充 + 描边
   * - 省级看板：parentGeoJson = 中华人民共和国.json,过滤当前省份
   * - 市级看板：parentGeoJson = 省级 GeoJSON,过滤当前市
   * - 县区级看板：parentGeoJson = 市级 GeoJSON,过滤当前区
   */
  createOtherArea() {
    let params = {
      // ✅ 其他区域填充:中等蓝色,作为背景衬托当前 3D 块体
      //    参考图风格 — 清晰可见但不抢主视觉
      fillColor: new Color(0x1a4a78).getHex(),
      // ✅ 描边:参考图 2 风格 — 非常淡的蓝灰色,几乎与背景融合,不抢主视觉
      lineColor: 0x4a90c8,
      glowColor: 0x1a4a78,
    }
    let parentData = this.parentGeoJson || this.chinaGeoJson
    if (!parentData?.features) return { area: null, areaLine: null }
    // 过滤掉当前区域
    const others = {
      type: "FeatureCollection",
      features: parentData.features.filter(
        (f) => f.properties?.name && f.properties.name !== this.mapNameCN
      ),
    }
    if (!others.features.length) return { area: null, areaLine: null }

    let areaMaterial = new MeshLambertMaterial({
      color: new Color(params.fillColor),
      transparent: true,
      // ✅ 参考图风格:其他省/市有明显的蓝色填充 (清晰可见但不抢主视觉)
      opacity: 0.55,
      side: DoubleSide,
      depthWrite: true,
    })
    let area = new BaseMap(this, {
      data: others,
      geoProjectionCenter: this.geoProjectionCenter,
      geoProjectionScale: this.geoProjectionScale,
      merge: true,
      material: areaMaterial,
      renderOrder: 1,
    })

    // ✅ 真实粗线描边：Line2 + LineMaterial (linewidth 真的有效)
    // 参考图 2 风格:淡蓝灰描边,几乎与背景融合,3D 块体为主视觉
    const w = this.sizes?.width || window.innerWidth
    const h = this.sizes?.height || window.innerHeight
    const mainMaterial = new LineMaterial({
      color: params.lineColor,
      linewidth: 0.8, // 极细
      transparent: true,
      opacity: 0.35, // 暗
      resolution: new Vector2(w, h),
      depthTest: true,
      depthWrite: false,
      worldUnits: false,
    })
    const glowMaterial = new LineMaterial({
      color: params.glowColor,
      linewidth: 1.5, // 光晕极弱
      transparent: true,
      opacity: 0.12, // 几乎不可见
      resolution: new Vector2(w, h),
      depthTest: true,
      depthWrite: false,
      worldUnits: false,
    })

    // 收集所有 "其他区域" 的边界点
    const ringPointsList = []
    others.features.forEach((f) => {
      if (!f.geometry || !f.geometry.coordinates) return
      f.geometry.coordinates.forEach((coords) => {
        // 标准化：[[ring]] / [ring] / [x,y]
        let rings = coords
        if (Array.isArray(coords[0]) && Array.isArray(coords[0][0])) {
          // [[x,y], ...] 或 [[[x,y]...]]
          if (typeof coords[0][0] === "number") rings = [coords]
        }
        rings.forEach((ring) => {
          if (!Array.isArray(ring) || ring.length < 2) return
          const flatPoints = []
          ring.forEach((p) => {
            if (!Array.isArray(p) || p.length < 2) return
            const proj = this.geoProjection(p)
            if (proj && isFinite(proj[0]) && isFinite(proj[1])) {
              flatPoints.push(proj[0], -proj[1], 0)
            }
          })
          if (flatPoints.length < 6) return
          // 闭合（首尾相同）
          flatPoints.push(flatPoints[0], flatPoints[1], flatPoints[2])
          ringPointsList.push(flatPoints)
        })
      })
    })

    // 包装成 line 对象
    let areaLine = {
      lineGroup: new Group(),
      _materials: [mainMaterial, glowMaterial],
      setParent(parent) {
        parent.add(this.lineGroup)
      },
    }
    ringPointsList.forEach((flatPoints) => {
      // 光晕（先画,在底层）
      const glowGeo = new LineGeometry()
      glowGeo.setPositions(flatPoints)
      const glowLine = new Line2(glowGeo, glowMaterial)
      glowLine.computeLineDistances()
      glowLine.renderOrder = 2
      areaLine.lineGroup.add(glowLine)
      // 主线
      const mainGeo = new LineGeometry()
      mainGeo.setPositions(flatPoints)
      const mainLine = new Line2(mainGeo, mainMaterial)
      mainLine.computeLineDistances()
      mainLine.renderOrder = 3
      areaLine.lineGroup.add(mainLine)
    })
    areaLine.lineGroup.position.z += 0.01

    // 暴露 materials 以便 resize 更新 resolution
    this._otherAreaMaterials = this._otherAreaMaterials || []
    this._otherAreaMaterials.push(mainMaterial, glowMaterial)

    return { area, areaLine }
  }

  // ✅ 覆盖 resize:同步 LineMaterial 的 resolution
  resize() {
    super.resize()
    const w = this.sizes?.width || window.innerWidth
    const h = this.sizes?.height || window.innerHeight
    if (this._otherAreaMaterials && this._otherAreaMaterials.length) {
      this._otherAreaMaterials.forEach((m) => m.resolution && m.resolution.set(w, h))
    }
    // ✅ 同步 LineMaterial 的 resolution（用于真实线宽）
    if (this.mapLineMaterial && this.mapLineMaterial.resolution) {
      this.mapLineMaterial.resolution.set(w, h)
    }
    // ✅ 同步区县分割线材质的 resolution
    if (this._divisionMaterials && this._divisionMaterials.length) {
      this._divisionMaterials.forEach((m) => m.resolution && m.resolution.set(w, h))
    }
  }

  createProvince() {
    console.log("[World] createProvince 开始, GeoJSON:", !!this.mapGeoJson, this.mapGeoJson?.features?.length)
    let mapJsonData = this.mapGeoJson
    console.log("[World] mapJsonData sample:", {
      featuresLen: mapJsonData?.features?.length,
      firstType: mapJsonData?.features?.[0]?.geometry?.type,
      firstCoordsLen: mapJsonData?.features?.[0]?.geometry?.coordinates?.length,
      geoProjectionCenter: this.geoProjectionCenter,
      geoProjectionScale: this.geoProjectionScale,
      depth: this.depth,
      hideTopFace: this.hideTopFace,
    })

    // ✅ 关键修复：transfromMapGeoJSON 把 Polygon 类型 feature 的
    //   coordinates [outerRing] 转成 [[outerRing]]，否则 ExtrudeMap 会把外环当
    //   ring 数组处理（length<3）静默失败，导致该省份 3D 块体不显示
    if (mapJsonData?.features) {
      mapJsonData = transfromMapGeoJSON(mapJsonData)
    }

    // ✅ 与省级地图完全一致的渲染方式：不做任何合并
    //    省级：每个城市独立3D挤出，视觉上拼成整个省
    //    市级：每个区县独立3D挤出，视觉上拼成整个市（城市真实GeoJSON是MultiPolygon，每个区县一个polygon）
    //    区县分割线通过 districtDivisions 额外叠加
    const mergePolygons = false
    const mergeTop = false

    let [topMaterial, sideMaterial] = this.createProvinceMaterial()
    this.focusMapTopMaterial = topMaterial
    this.focusMapSideMaterial = sideMaterial

    // ✅ 初始 opacity=0(对齐全国地图 map.js 的入场动画)
    //    由 setupAnimationTimeline 在 "focusMapOpacity" 标签处淡入到 1
    topMaterial.opacity = 0
    sideMaterial.opacity = 0

    console.log("[World] 创建 ExtrudeMap...")
    let map = new ExtrudeMap(this, {
      geoProjectionCenter: this.geoProjectionCenter,
      geoProjectionScale: this.geoProjectionScale,
      position: new Vector3(0, 0, 0.11),
      data: mapJsonData,
      depth: this.depth,
      topFaceMaterial: topMaterial,
      sideMaterial: sideMaterial,
      renderOrder: 9,
      mergePolygons: mergePolygons,
    })
    console.log("[World] ExtrudeMap 创建完成, mapGroup children:", map.mapGroup.children.length, ", 总mesh数:", map.mapGroup.children.reduce((n, g) => n + g.children.length, 0))

    // ✅ 市级看板：hideTopFace=true 时,跳过顶面发光层(BaseMap)与顶面描边(Line2)
    //    保留 3D 挤出体的侧面,只去掉"表层方块"。下钻交互走光柱(eventElement),不受影响。
    if (this.hideTopFace) {
      console.log("[World] hideTopFace=true,跳过 mapTop + mapLine")
      // 顶面 hover 材质置 null,避免 createEvent 误用
      this.defaultMaterial = null
      this.defaultLightMaterial = null
      // mapLine 材质置 null,避免 setupAnimationTimeline 引用空对象
      this.mapLineMaterial = null
      return { map, mapTop: null, mapLine: null }
    }

    // 顶面发光效果
    let faceMaterial = new MeshStandardMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.5,
    })
    let faceGradientShader = new GradientShader(faceMaterial, {
      uColor1: 0x12bbe0,
      uColor2: 0x0094b5,
    })
    this.defaultMaterial = faceMaterial
    this.defaultLightMaterial = this.defaultMaterial.clone()
    this.defaultLightMaterial.color = new Color("rgba(115,208,255,1)")
    this.defaultLightMaterial.opacity = 0.8

    let mapTop = new BaseMap(this, {
      geoProjectionCenter: this.geoProjectionCenter,
      geoProjectionScale: this.geoProjectionScale,
      position: new Vector3(0, 0, this.depth + 0.22),
      data: mapJsonData,
      material: faceMaterial,
      renderOrder: 2,
      merge: mergeTop, // 市级地图合并区县 polygon 为一个整体
    })
    // ✅ 解决 z-fighting:多个 feature 共享同一 polygon 时给 mesh 略微错开 z
    // 注意：merge=true 时，mapTop.mapGroup 只有一个合并后的 mesh
    const featureByName = new Map()
    if (mapJsonData?.features) {
      mapJsonData.features.forEach((f) => {
        const n = f.properties?.name
        if (n) featureByName.set(n, f.properties)
      })
    }
    if (mergeTop) {
      // 合并模式下只有一个 mesh
      if (mapTop.mapGroup.children.length > 0) {
        const mesh = mapTop.mapGroup.children[0]
        if (mesh && mesh.type === "Mesh") {
          mesh.userData.adcode = null // 合并后无法区分区县
          mesh.userData.name = mapJsonData?.features?.[0]?.properties?.name || ""
          this.eventElement.push(mesh)
        }
      }
    } else {
      // 非合并模式：保留每个 polygon 的独立交互
      let meshIndex = 0
      mapTop.mapGroup.children.map((group) => {
        const name = group.userData?.name
        const adcode = featureByName.get(name)?.adcode || null
        group.userData.adcode = adcode
        group.children.map((mesh) => {
          if (mesh.type === "Mesh") {
            mesh.userData.adcode = adcode
            // 0.001 * index 错开 z,避免 z-fighting
            mesh.position.z = (meshIndex % 20) * 0.001
            meshIndex++
            this.eventElement.push(mesh)
          }
        })
      })
    }

    // ✅ 对齐全国地图 map.js: 3D 块体表层描边用 LineBasicMaterial 白色(简单线)
    //    真正的"动态流光"效果由 createStorke() 的 pathLine3 纹理负责(青蓝色 0x2bc4dc 沿边线扫过)
    //    不再叠加 dashed + 亮青色那条线(视觉重复)
    this.mapLineMaterial = new LineBasicMaterial({
      color: 0xffffff,
      opacity: 0,
      transparent: true,
      fog: false,
    })
    let mapLine = new Line(this, {
      geoProjectionCenter: this.geoProjectionCenter,
      geoProjectionScale: this.geoProjectionScale,
      data: mapJsonData,
      material: this.mapLineMaterial,
      renderOrder: 3,
    })
    mapLine.lineGroup.position.z += this.depth + 0.23

    // ✅ 清理 brightTopLine 残留 ticker(已不再使用 LineMaterial 虚线,避免无效的 dashOffset 操作)
    if (this._brightLineTicker) {
      this.time.off("tick", this._brightLineTicker)
      this._brightLineTicker = null
    }
    if (this._brightLineTickerBound) {
      emitter.$off("mapPlayComplete", this._brightLineTickerBound)
      this._brightLineTickerBound = null
    }

    return { map, mapTop, mapLine }
  }

  createProvinceMaterial() {
    // ✅ 参考项目同款 shader 效果：顶面渐变 + 侧面滚动纹理 + GSAP ticker 驱动
    // 顶面材质：从深蓝(0x102736)到浅蓝(0x2a6e92)的 x 轴渐变，顶层半透明
    let topMaterial = new MeshLambertMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1,
      fog: false,
      side: DoubleSide,
    })
    topMaterial.onBeforeCompile = (shader) => {
      shader.uniforms = {
        ...shader.uniforms,
        uColor1: { value: new Color(0x2a6e92) },
        uColor2: { value: new Color(0x102736) },
      }
      shader.vertexShader = shader.vertexShader.replace(
        "void main() {",
        `attribute float alpha;
        varying vec3 vPosition;
        varying float vAlpha;
        void main() {
          vAlpha = alpha;
          vPosition = position;
      `
      )
      shader.fragmentShader = shader.fragmentShader.replace(
        "void main() {",
        `varying vec3 vPosition;
        varying float vAlpha;
        uniform vec3 uColor1;
        uniform vec3 uColor2;
        void main() {
      `
      )
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
      #ifdef OPAQUE
      diffuseColor.a = 1.0;
      #endif
      #ifdef USE_TRANSMISSION
      diffuseColor.a *= transmissionAlpha + 0.1;
      #endif
      vec3 gradient = mix(uColor1, uColor2, clamp(vPosition.x/15.78, 0.0, 1.0));
      outgoingLight = outgoingLight*gradient;
      float topAlpha = 0.5;
      if(vPosition.z>0.3){
        diffuseColor.a *= topAlpha;
      }
      gl_FragColor = vec4( outgoingLight, diffuseColor.a );
      `
      )
    }

    // 侧面：MeshStandardMaterial + side 滚动贴图 + z轴渐变 shader
    let sideMap = this.assets?.instance?.getResource("side")
    if (sideMap) {
      sideMap.wrapS = RepeatWrapping
      sideMap.wrapT = RepeatWrapping
      sideMap.repeat.set(1, 1.5)
      sideMap.offset.y += 0.065
      // ✅ 用 gsap.ticker 驱动滚动，不依赖 Mini3d RAF（time.pause 不影响）
      gsap.ticker.add(() => {
        sideMap.offset.y += 0.005
      })
    }
    let sideMaterial = new MeshStandardMaterial({
      color: 0xffffff,
      map: sideMap || null,
      fog: false,
      transparent: true,
      opacity: 1,
      side: DoubleSide,
    })
    sideMaterial.onBeforeCompile = (shader) => {
      shader.uniforms = {
        ...shader.uniforms,
        uColor1: { value: new Color(0x2a6e92) },
        uColor2: { value: new Color(0x2a6e92) },
      }
      shader.vertexShader = shader.vertexShader.replace(
        "void main() {",
        `attribute float alpha;
        varying vec3 vPosition;
        varying float vAlpha;
        void main() {
          vAlpha = alpha;
          vPosition = position;
      `
      )
      shader.fragmentShader = shader.fragmentShader.replace(
        "void main() {",
        `varying vec3 vPosition;
        varying float vAlpha;
        uniform vec3 uColor1;
        uniform vec3 uColor2;
        void main() {
      `
      )
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
      #ifdef OPAQUE
      diffuseColor.a = 1.0;
      #endif
      #ifdef USE_TRANSMISSION
      diffuseColor.a *= transmissionAlpha + 0.1;
      #endif
      vec3 gradient = mix(uColor1, uColor2, clamp(vPosition.z/1.2, 0.0, 1.0));
      outgoingLight = outgoingLight*gradient;
      gl_FragColor = vec4( outgoingLight, diffuseColor.a );
      `
      )
    }

    return [topMaterial, sideMaterial]
  }

  createBar() {
    let self = this
    // ✅ 完全照搬 5173：top 7 by value,与 createFlyLine(.filter index<7) 保持一致
    //    省会作为"光柱中心"自然落在 top 7 内(通常是省内最大城市),与飞线目标一致
    //    参考 E:\ThreeProject\src\views\gdMap\map.js:621
    let data = sortByValue([...this.provinceData]).filter((item, index) => index < 7)
    if (data.length === 0) return

    const barGroup = new Group()
    this.barGroup = barGroup
    // ✅ 与 5173 完全一致:factor=0.7, height=4.0*factor=2.8
    //    之前用 0.55 是因为没有 top 7 过滤(柱子会挤),现在过滤了直接对齐 5173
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
      //    与 createScatter / createInfoPoint / createFlyLine 保持同一 source
      const coord = this._pickCoord(item)
      if (!coord) return
      let [x, y] = this.geoProjection(coord)
      areaBar.position.set(x, -y, this.depth + 0.45)
      areaBar.scale.set(1, 1, 0)
      areaBar.userData = { ...item, rankIndex: index + 1, rankTotal: data.length }

      let guangQuan = this.createQuan(new Vector3(x, this.depth + 0.44, y), index)
      let hg = this.createHUIGUANG(geoHeight, index > 3 ? 0xfffef4 : 0x77fbf5)
      areaBar.add(...hg)
      barGroup.add(areaBar)
      barGroup.rotation.x = -Math.PI / 2

      // ✅ 光柱顶部"数字 + 排名"标签（与样图一致）
      //    省/市级：所有光柱都加
      //    县区级（hideBars=true）：学校名标签仍由 createSchoolMarkers 控制,这里不重复加
      //    省级看板优化模式（provinceMapMode=true）：去掉顶部"数值+市名+排名"标签
      //    改成统一的彩色小坐标 + hover 黑色 tip（由 createDistrictHealthMarkers 提供）
      let barLabel = null
      if (this.provinceMapMode || this.cityMapMode) {
        // ✅ 省级/市级看板：不创建顶部胶囊标签
        barLabel = null
      } else if (!this.hideBars) {
        barLabel = labelBar(item, index, data.length, new Vector3(x, -y, this.depth + 1.4 + geoHeight))
      } else {
        barLabel = labelStyle04(item, index, new Vector3(x, -y, this.depth + 1.1 + geoHeight))
      }
      this.allBar.push(areaBar)
      this.allBarMaterial.push(material)
      this.allGuangquan.push(guangQuan)
      if (barLabel) {
        this.allProvinceLabel.push(barLabel)
      }
      // ✅ 将光柱加入交互元素,使其可点击下钻
      //    省/市级：光柱和区域都可点击下钻(光柱在区域上方,优先命中)
      //    县区级：学校以光柱形式显示,必须可点击才能下钻到学校看板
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

    /**
     * 光柱顶部"数字 + 排名"标签
     *  - value（人数/数量）：白底深字，13-14px 加粗
     *  - 排名 (省 N)：深底浅字，10-12px
     *  - 用一个胶囊形外壳包裹，浅色描边，背景半透明
     */
    function labelBar(data, index, total, position) {
      const valueText = (data.value ?? 0).toLocaleString()
      const shortName = data.shortName || (data.name && data.name.length > 2 ? data.name.slice(0, 2) : data.name) || ""
      const label = self.label3d.create("", "bar-value-label", false)
      label.init(
        `<div class="bar-value-wrap">
          <span class="bar-value-text">${valueText}</span>
          <span class="bar-value-rank"><span class="rank-name">${shortName}</span><span class="rank-num">${index + 1}</span></span>
        </div>`,
        position
      )
      self.label3d.setLabelStyle(label, 0.012, "x")
      label.setParent(self.labelGroup)
      return label
    }
  }

  /**
   * ✅ 县区级看板专用：创建学校标记点（替代光柱 createBar）
   *    每个学校显示为发光圆点 + 脉冲光环,学校名标签默认隐藏、hover 才显示
   *    点击可下钻到学校看板
   *    复用 allBar/allBarMaterial/allGuangquan/allProvinceLabel 动画数组,
   *    与 setupAnimationTimeline 中的 bar 动画段兼容
   */
  /**
   * ✅ 预计算学校的展示位置（createFlyLine 和 createSchoolMarkers 共用）
   *    1) 优先用每条数据的真实经纬度 (lng, lat) → 落到地图真实地理位置
   *    2) fallback: 以 district 视觉中心（polylabel）为原点，做六边形网格布局
   *    返回 [{ item, x, y }, ...] 数组
   */
  _computeSchoolPositions() {
    const data = [...this.provinceData]
    if (data.length === 0) return []

    // ✅ 1) 优先:用学校真实经纬度 (DISTRICT_SCHOOLS 都有真实 lng/lat)
    //    这样寒亭区学校就会按真实地理位置分布在地图上,而不是均匀绕中心一圈
    if (data.every((d) => isFinite(d.lng) && isFinite(d.lat))) {
      return data.map((item) => {
        const [x, y] = this.geoProjection([item.lng, item.lat])
        return { item, x, y }
      })
    }

    // ✅ 2) fallback: 旧版六边形均布（保底,无真实坐标时使用）
    // ✅ 计算当前 mapGeoJson 投影后的 bbox
    let projBbox = null
    if (this.mapGeoJson?.features?.length) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
      this.mapGeoJson.features.forEach((f) => {
        const walk = (coords) => {
          if (!Array.isArray(coords)) return
          if (typeof coords[0] === "number") {
            const px = this.geoProjection(coords)
            if (isFinite(px[0]) && isFinite(px[1])) {
              if (px[0] < minX) minX = px[0]
              if (px[0] > maxX) maxX = px[0]
              if (px[1] < minY) minY = px[1]
              if (px[1] > maxY) maxY = px[1]
            }
            return
          }
          for (const c of coords) walk(c)
        }
        if (f.geometry?.coordinates) walk(f.geometry.coordinates)
      })
      if (isFinite(minX)) projBbox = { minX, maxX, minY, maxY }
    }

    // 计算"分布原点"：district 视觉中心（polylabel 算出来的最胖位置）
    let centerX, centerY
    if (this.mapGeoJson?.features?.length) {
      const firstFeat = this.mapGeoJson.features[0]
      const name = firstFeat?.properties?.name
      const vc = name ? this._visualCenters?.[name] : null
      if (Array.isArray(vc) && vc.length === 2) {
        ;[centerX, centerY] = this.geoProjection(vc)
      }
    }
    // fallback: 用 bbox 中心
    if (centerX === undefined && projBbox) {
      centerX = (projBbox.minX + projBbox.maxX) / 2
      centerY = (projBbox.minY + projBbox.maxY) / 2
    }
    if (centerX === undefined) return []

    // 用六边形分布把学校绕中心一圈,中心不放学校
    const total = data.length
    const radius = projBbox
      ? Math.min(projBbox.maxX - projBbox.minX, projBbox.maxY - projBbox.minY) * 0.25
      : 1

    const positions = []
    if (total === 1) {
      positions.push({ item: data[0], x: centerX, y: centerY })
    } else {
      for (let i = 0; i < total; i++) {
        const angle = (i / total) * Math.PI * 2 - Math.PI / 2
        const seed = ((i + 1) * 73 + (data[i].name?.length || 0) * 17) % 100
        const jitter = (seed - 50) / 50 * radius * 0.05
        const r = radius + jitter
        const x = centerX + Math.cos(angle) * r
        const y = centerY + Math.sin(angle) * r
        positions.push({ item: data[i], x, y })
      }
    }
    return positions
  }

  createSchoolMarkers() {
    let self = this
    const data = [...this.provinceData]
    if (data.length === 0) return

    // ✅ 去掉 school name 中的"区/县/市"前缀,避免与地图主标题重复
    const stripPrefix = (name) =>
      String(name || "").replace(/^[\u4e00-\u9fa5]{0,5}(区|县|市)/, "").trim() || String(name || "")

    // ✅ 用预计算的 school 位置（与飞线落点一致）
    const positions = this._schoolPositions && this._schoolPositions.length === data.length
      ? this._schoolPositions
      : this._computeSchoolPositions()

    const markerGroup = new Group()
    this.barGroup = markerGroup

    this.allBar = []
    this.allGuangquan = []
    this.allProvinceLabel = []

    positions.forEach(({ item, x, y }, index) => {

      // ✅ 参照图2:发光脉冲圆环（去掉彩色小圆点 sprite）
      // ✅ Y 高度和飞线落点完全一致 (depth+0.44),确保飞线与圆环中心对齐
      const guangQuan = this.createQuan(new Vector3(x, this.depth + 0.44, y), index)

      // ✅ 点击热区：透明 3D 盒子（作为交互靶点，叠加在脉冲环上）
      //    改用 BoxGeometry 而非 PlaneGeometry,raycaster 命中更稳定
      //    尺寸 1.5×1×1.5（X-Z 平面大小 1.5,Y 高度 1） → 像个小柱子
      const hitGeo = new BoxGeometry(1.5, 1, 1.5)
      const hitMat = new MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
      const hitMesh = new Mesh(hitGeo, hitMat)
      // ✅ 关键修复:hitMesh 抬高到 depth+1.0(=1.5),确保 raycaster 距离最近
      //    原因:相机在斜上方(Y 较高),hitMesh Y 越大 → 距离相机越近 → 优先被 raycaster 命中
      //    之前 depth+0.44 跟 eventElement 地图 mesh (depth+0.22) 距离接近,排序不可靠
      hitMesh.position.set(x, this.depth + 1.0, y)
      hitMesh.userData = item
      hitMesh.renderOrder = 999
      this.scene.add(hitMesh)
      this.interactionManager.add(hitMesh)
      hitMesh.addEventListener("mousedown", (ev) => {
        console.log("[World] 学校光圈点击:", item.name)
        // ✅ 点击学校光圈 → emit map-city-click 携带学校 item
        //    district/index.vue 的 onMapCityClick 会按 name 匹配 school 并跳转到学校页面
        if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation()
        emitter.$emit("map-city-click", item)
      })
      hitMesh.addEventListener("click", (ev) => {
        // ✅ 兜底:同时绑 click 事件,防止 mousedown 被其他 mesh 截断
        if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation()
        emitter.$emit("map-city-click", item)
      })
      hitMesh.addEventListener("mouseover", () => {
        document.body.style.cursor = "pointer"
      })
      hitMesh.addEventListener("mouseout", () => {
        document.body.style.cursor = "default"
      })

      // ✅ 参照图2:学校名白色文字标签（无背景框、无彩色边框，始终显示）
      const displayName = stripPrefix(item.name)
      const label = self.label3d.create("", "school-map-label", false)
      label.init(
        `<span class="school-map-name">${displayName}</span>`,
        new Vector3(x, -y, self.depth + 1.0)
      )
      self.label3d.setLabelStyle(label, 0.014, "x")
      label.setParent(self.labelGroup)

      this.allBar.push(guangQuan)
      this.allGuangquan.push(guangQuan)
      this.allProvinceLabel.push(label)
    })

    markerGroup.rotation.x = -Math.PI / 2
    this.scene.add(markerGroup)
  }

  /**
   * 创建区县健康指标等级颜色标记
   * 使用 Sprite + point 纹理，与全国大屏散点样式一致
   * 颜色方案：绿色(正常)、黄色(轻度)、橙色(中度)、红色(重度)
   */
  createDistrictHealthMarkers() {
    if (!this.provinceData || this.provinceData.length === 0) return

    // ✅ 颜色与全国地图 provinceHealthData.js 的 LEVEL_COLORS 完全对齐
    //    0=正常(青绿) 1=低度(黄) 2=中度(橙) 3=高度(红)
    //    对应左下角"视力人群分档图表"图例色
    const healthLevelColors = [
      0x2BD49B, // 0 正常 - 青绿
      0xFFD86F, // 1 低度 - 黄
      0xFF9F4D, // 2 中度 - 橙
      0xFF5E5E, // 3 高度 - 红
    ]

    // 使用当前 tab 或默认 vision
    const currentTab = this.currentHealthTab || "vision"

    // 根据区县名称生成稳定的健康等级
    const getHealthLevel = (name, tab) => {
      let h = 0
      const seed = tab + "_" + name
      for (let i = 0; i < seed.length; i++) {
        h = (h * 31 + seed.charCodeAt(i)) | 0
      }
      return Math.abs(h) % 4 // 0-3 等级
    }

    // ✅ 计算 top 7 名单(同 createBar / createFlyLine 一致)
    //    top 7 的市有光柱,散点需要 y 方向 +0.5 偏移出光柱范围,避免重叠
    const top7Names = new Set(
      sortByValue([...this.provinceData])
        .filter((item, index) => index < 7)
        .map((item) => item.name)
    )

    const markerGroup = new Group()
    markerGroup.name = "districtHealthMarkers"
    // ✅ 初始隐藏,等 setupAnimationTimeline 中 focusMap 的 z-scale 动画完成后再显示
    //    跟全国地图散点出场一致:地图"立起来"后才出散点
    markerGroup.visible = false
    // ✅ 同全国地图 createProvinceScatter:group 旋转 -PI/2 around X
    //    这样 dot 位置 (x, -y, depth+0.55) 和 label 位置 (x, -y, depth+1.5) 经旋转后
    //    世界坐标 = (x, depth+offset, y),label 浮在 dot 正上方(world Y 方向)
    markerGroup.rotation.x = -Math.PI / 2
    this.healthMarkerGroup = markerGroup

    // 使用 point 纹理创建 Sprite 标记
    const pointTexture = this.assets?.instance?.getResource("point")

    this.provinceData.forEach((item, index) => {
      // ✅ 与 createBar / createScatter 共用 _pickCoord
      const coord = this._pickCoord(item)
      if (!coord) return

      let [x, y] = this.geoProjection(coord)

      // 获取健康等级和对应颜色
      const level = getHealthLevel(item.name, currentTab)
      const colorHex = healthLevelColors[level]

      // ✅ 省级看板：只保留中心"彩色小坐标"(同全国地图 createProvinceScatter 风格)
      //    移除外层动态脉冲小圆环 — 用户要求"动态小圆环仅发射飞线落地的市显示"
      //    飞线落地的市(top 7)的光柱+圆环由 createBar 里的 createQuan 提供
      // ✅ top 7 的市：y 方向 +0.5 偏移出光柱范围,避免光柱与小坐标重叠
      //    偏移量小于省半径,仍落在省多边形内
      const yOffset = top7Names.has(item.name) ? 0.5 : 0
      const dotMaterial = new SpriteMaterial({
        map: pointTexture || null,
        color: colorHex,
        transparent: true,
        opacity: 1.0,
        depthTest: false,
        depthWrite: false,
      })
      const dot = new Sprite(dotMaterial)
      // ✅ scale 0.3 与全国地图 createProvinceScatter 的 0.45 接近,略小适配省级更紧凑的布局
      dot.scale.set(0.3, 0.3, 0.3)
      dot.position.set(x, -y + yOffset, this.depth + 0.55)
      dot.renderOrder = 16

      // ✅ hover 黑色 tip — 用 label3d(同全国地图 createProvinceScatter 一致)
      //    info-point CSS 已在 provinceMap.vue 定义(4 角折线 + #17e5c3 小杠 + 3 行 content)
      let label = null
      if (this.healthMarkerTip) {
        label = this._bindDistrictMarkerTip(dot, item, level)
      }

      markerGroup.add(dot)

      // 保存引用用于 tab 切换更新颜色
      if (!this.healthMarkers) this.healthMarkers = []
      this.healthMarkers.push({ dot, label, level, colorHex, item })
    })

    this.scene.add(markerGroup)
  }

  /**
   * 更新区县健康指标颜色（切换 tab 时调用）
   */
  updateDistrictHealthMarkers(tab) {
    this.currentHealthTab = tab
    if (!this.healthMarkers) return

    // ✅ 颜色与 createDistrictHealthMarkers 完全一致(对齐全国地图)
    const healthLevelColors = [
      0x2BD49B, // 0 正常 - 青绿
      0xFFD86F, // 1 低度 - 黄
      0xFF9F4D, // 2 中度 - 橙
      0xFF5E5E, // 3 高度 - 红
    ]

    const getHealthLevel = (name, tab) => {
      let h = 0
      const seed = tab + "_" + name
      for (let i = 0; i < seed.length; i++) {
        h = (h * 31 + seed.charCodeAt(i)) | 0
      }
      return Math.abs(h) % 4
    }

    this.healthMarkers.forEach(({ dot, label, item }) => {
      const level = getHealthLevel(item.name, tab)
      const color = healthLevelColors[level]
      dot.material.color.setHex(color)
      // 同步刷新 label tip 的颜色(等级颜色一变,卡片里的指标值/等级高亮色跟着变)
      if (label?.element) {
        label.element.innerHTML = this._buildDistrictMarkerTipHTML(item, level)
      }
    })
  }

  /**
   * ✅ tab 字段映射：跟全国地图 map.js 的 tabFieldMap 对齐
   *    用于在 hover tip 里显示"近视率/龋齿率/..."这样的指标名
   */
  _getDistrictTipFieldMeta(tab) {
    const map = {
      vision: { metric: "近视率", unit: "%" },
      oral:   { metric: "龋齿率", unit: "%" },
      mental: { metric: "心理问题率", unit: "%" },
      weight: { metric: "超重肥胖率", unit: "%" },
      spine:  { metric: "脊柱弯曲异常率", unit: "%" },
    }
    return map[tab] || map.vision
  }

  /**
   * ✅ 省级看板散点 tip HTML（与全国地图 _buildProvinceScatterTipHTML 完全一致）
   *    - info-point-wrap / info-point-wrap-inner 提供 4 角折线
   *    - info-point-line 提供右上 3 条小杠
   *    - info-point-content 三行 content-item：名称 / 指标 / 等级
   *    CSS 由 provinceMap.vue 的 .info-point 提供(170×106 黑底卡 + #17e5c3 小杠)
   */
  _buildDistrictMarkerTipHTML(item, level) {
    const liveTab = this.currentHealthTab || "vision"
    const meta = this._getDistrictTipFieldMeta(liveTab)
    const levelNames = ["正常", "低度", "中度", "高度"]
    const levelName = levelNames[level] || "—"
    // ✅ 颜色与全国地图 LEVEL_COLORS 对齐(同 createDistrictHealthMarkers)
    const healthLevelColors = ["#2BD49B", "#FFD86F", "#FF9F4D", "#FF5E5E"]
    const color = healthLevelColors[level] || "#2BD49B"
    // 稳定随机指标值（同 tab 同城市不变）
    let h = 0
    const seed = liveTab + "_" + item.name
    for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0
    const metricValue = (35 + Math.abs(h) % 35).toFixed(1)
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
              <span class="value">${item.name || "—"}</span>
            </div>
            <div class="content-item">
              <span class="label">${meta.metric}</span>
              <span class="value" style="color:${color};text-shadow:0 0 6px ${color}80">${metricValue}${meta.unit}</span>
            </div>
            <div class="content-item">
              <span class="label">等级</span>
              <span class="value" style="color:${color}">${levelName}</span>
            </div>
          </div>
        </div>
      </div>
    `
  }

  /**
   * ✅ 省级看板散点 hover 绑定（用 label3d，同全国地图 createProvinceScatter 风格）
   *    - CSS3DSprite 始终面向相机,跟随缩放/旋转
   *    - 位置: sprite 正上方 depth+1.5,浮在地图上方
   *    - 内容: info-point 4 角折线 + 3 条小杠 + 3 行 content-item
   *    - 触发: hover 立即显示,mouseout 隐藏
   *    返回 label 引用,供 updateDistrictHealthMarkers 在 tab 切换时刷新内容
   */
  _bindDistrictMarkerTip(dot, item, level) {
    if (!this.interactionManager || !this.label3d) return null
    // label3d 挂在 dot 所在 group 的父 group(避免被 group 旋转 -PI/2 影响)
    const group = this.healthMarkerGroup
    const label = this.label3d.create("", "info-point province-scatter-tip", true)
    const worldPos = new Vector3(dot.position.x, dot.position.y, this.depth + 1.5)
    label.init(this._buildDistrictMarkerTipHTML(item, level), worldPos)
    // ✅ 跟全国地图完全一致: scale=0.015, axis="x"
    this.label3d.setLabelStyle(label, 0.015, "x")
    label.setParent(group)
    label.hide() // 默认隐藏,等 hover 显示

    dot.userData = { ...(dot.userData || {}), isHealthMarker: true }
    try {
      this.interactionManager.add(dot)
      dot.addEventListener("mouseover", (ev) => {
        document.body.style.cursor = "pointer"
        // 切 tab 后,内容会变;hover 时再刷一次保证最新
        if (label.element) {
          label.element.innerHTML = this._buildDistrictMarkerTipHTML(
            item,
            this._getCurrentLevel(item.name)
          )
        }
        label.show()
      })
      dot.addEventListener("mouseout", () => {
        document.body.style.cursor = "default"
        label.hide()
      })
    } catch (e) { /* 容错 */ }
    return label
  }

  /**
   * 工具：取当前 tab 下某城市对应的稳定等级(0-3)
   */
  _getCurrentLevel(name) {
    const tab = this.currentHealthTab || "vision"
    let h = 0
    const seed = tab + "_" + name
    for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0
    return Math.abs(h) % 4
  }

  createEvent() {
    let objectsHover = []
    const reset = (mesh) => {
      if (!this.defaultMaterial) return
      mesh.traverse((obj) => {
        if (obj.isMesh) {
          obj.material = this.defaultMaterial
        }
      })
    }
    const move = (mesh) => {
      if (!this.defaultLightMaterial) return
      mesh.traverse((obj) => {
        if (obj.isMesh) {
          obj.material = this.defaultLightMaterial
        }
      })
    }
    this.eventElement.map((mesh) => {
      this.interactionManager.add(mesh)
      mesh.addEventListener("mousedown", (ev) => {
        console.log("[RegionMap] 城市点击:", ev.target.userData.name)
        emitter.$emit("map-city-click", ev.target.userData)
      })
      mesh.addEventListener("mouseover", (event) => {
        if (!objectsHover.includes(event.target.parent)) {
          objectsHover.push(event.target.parent)
        }
        document.body.style.cursor = "pointer"
        move(event.target)
      })
      mesh.addEventListener("mouseout", (event) => {
        objectsHover = objectsHover.filter((n) => n.userData.name !== event.target.userData.name)
        reset(event.target.parent)
        document.body.style.cursor = "default"
      })
    })
  }

  /**
   * 创建悬停提示标签（使用简单 DOM 元素，避免 CSS2DObject 冲突）
   */
  createHoverLabel() {
    if (this.hoverLabel) return this.hoverLabel
    const div = document.createElement("div")
    div.className = "district-hover-label"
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
      transform: translate(-50%, -50%);
      transition: opacity 0.15s;
      display: none;
    `
    document.body.appendChild(div)
    this.hoverLabel = div
    return div
  }

  /**
   * ✅ 创建健康标记专用黑色 tip 容器（与全国大屏散点 tip 风格统一）
   *    半透明黑底 + 青色细边 + 多行字段
   */
  createHealthTipLabel() {
    if (this.healthTipLabel) return this.healthTipLabel
    const div = document.createElement("div")
    div.className = "health-marker-tip"
    div.style.cssText = `
      position: fixed;
      pointer-events: none;
      background: rgba(0, 0, 0, 0.85);
      border: 1px solid rgba(48, 220, 255, 0.6);
      border-radius: 3px;
      padding: 8px 12px;
      color: #fff;
      font-size: 12px;
      line-height: 1.7;
      min-width: 140px;
      white-space: nowrap;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.7);
      z-index: 100000;
      transform: translate(-50%, -120%);
      transition: opacity 0.12s;
      display: none;
      font-family: "PingFangSc", "Microsoft YaHei", sans-serif;
    `
    document.body.appendChild(div)
    this.healthTipLabel = div
    return div
  }

  /**
   * ✅ 健康标记的字段名映射（统一字段名，避免每个 tab 都重新定义）
   */
  _getHealthTipFieldMeta(tab) {
    const map = {
      vision: { name: "名称", metric: "近视率", unit: "%" },
      oral:   { name: "名称", metric: "龋齿率", unit: "%" },
      mental: { name: "名称", metric: "心理问题率", unit: "%" },
      weight: { name: "名称", metric: "超重肥胖率", unit: "%" },
      spine:  { name: "名称", metric: "脊柱弯曲异常率", unit: "%" },
    }
    return map[tab] || map.vision
  }

  /**
   * ✅ 给健康标记绑定 hover 黑色 tip
   *    字段顺序：名称 / 当前指标值 / 健康等级
   */
  _bindHealthMarkerTip(dot, ring, item, level) {
    if (!this.interactionManager) return
    const tip = this.createHealthTipLabel()

    // 等级文字（与左下分档一致）
    const levelNames = ["正常", "低度", "中度", "高度"]
    const levelName = levelNames[level] || "—"

    // ✅ 用稳定随机数生成指标值（同一区域同一 tab 数值不变）
    const seedKey = (tab) => tab + "_" + item.name

    dot.userData = { ...(dot.userData || {}), isHealthMarker: true }
    ring.userData = { ...(ring.userData || {}), isHealthMarker: true }

    // ✅ showTip 中读取实时 this.currentHealthTab，支持 tab 切换后 tip 内容同步更新
    const showTip = (ev) => {
      const liveTab = this.currentHealthTab || "vision"
      const meta = this._getHealthTipFieldMeta(liveTab)

      // 稳定随机指标值
      let h = 0
      for (let i = 0; i < seedKey(liveTab).length; i++) h = (h * 31 + seedKey(liveTab).charCodeAt(i)) | 0
      const metricValue = (35 + Math.abs(h) % 35)

      // ✅ 统一格式:区县 / 当前指标值 / 健康等级（与全国地图 tip 风格一致）
      tip.innerHTML = `
        <div style="display:flex;justify-content:space-between;gap:14px;">
          <span style="color:rgba(180,210,240,0.7);">${meta.name}</span>
          <span style="color:#fff;font-weight:600;">${item.name || "—"}</span>
        </div>
        <div style="display:flex;justify-content:space-between;gap:14px;">
          <span style="color:rgba(180,210,240,0.7);">${meta.metric}</span>
          <span style="color:#fff;font-weight:600;">${metricValue}${meta.unit}</span>
        </div>
        <div style="display:flex;justify-content:space-between;gap:14px;">
          <span style="color:rgba(180,210,240,0.7);">健康等级</span>
          <span style="color:#fff;font-weight:600;">${levelName}</span>
        </div>
      `
      tip.style.display = "block"
      tip.style.opacity = "1"
      const e = ev?.event || ev
      const cx = e?.clientX ?? ev?.clientX ?? 0
      const cy = e?.clientY ?? ev?.clientY ?? 0
      tip.style.left = `${cx}px`
      tip.style.top = `${cy}px`
      document.body.style.cursor = "pointer"
    }
    const hideTip = () => {
      tip.style.opacity = "0"
      setTimeout(() => { tip.style.display = "none" }, 120)
      document.body.style.cursor = "default"
    }
    const moveTip = (ev) => {
      const e = ev?.event || ev
      const cx = e?.clientX ?? ev?.clientX ?? 0
      const cy = e?.clientY ?? ev?.clientY ?? 0
      tip.style.left = `${cx}px`
      tip.style.top = `${cy}px`
    }

    ;[dot, ring].forEach((s) => {
      this.interactionManager.add(s)
      s.addEventListener("mouseover", showTip)
      s.addEventListener("mousemove", moveTip)
      s.addEventListener("mouseout", hideTip)
    })
  }

  /**
   * 3D 世界坐标 → 2D 屏幕坐标（用于将 hover label 锚定到区域中心）
   */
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

  /**
   * 显示悬停标签 — 优先显示在区域中心(3D→2D投影)
   */
  showHoverLabel(name, event, worldPos = null) {
    if (!this.hoverLabel) {
      this.createHoverLabel()
    }
    this.hoverLabel.textContent = name
    this.hoverLabel.style.display = "block"
    this.updateHoverLabelPosition(event, worldPos)
  }

  /**
   * 更新悬停标签位置 — 如果有 worldPos 则锚定到区域中心,否则跟随鼠标
   */
  updateHoverLabelPosition(event, worldPos = null) {
    if (!this.hoverLabel) return
    let x, y
    if (worldPos) {
      const screen = this._projectToScreen(worldPos)
      x = screen.x
      y = screen.y
    } else {
      x = event?.clientX ?? ((event?.touches && event?.touches[0]?.clientX) || 0)
      y = event?.clientY ?? ((event?.touches && event?.touches[0]?.clientY) || 0)
    }
    this.hoverLabel.style.left = `${x}px`
    this.hoverLabel.style.top = `${y}px`
  }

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
    mesh1.renderOrder = 6
    mesh2.renderOrder = 6
    mesh1.rotateX(-Math.PI / 2)
    mesh2.rotateX(-Math.PI / 2)
    mesh1.position.copy(position)
    mesh2.position.copy(position)
    mesh2.position.y -= 0.001
    mesh1.scale.set(0, 0, 0)
    mesh2.scale.set(0, 0, 0)
    this.quanGroup = new Group()
    this.quanGroup.add(mesh1, mesh2)
    this.scene.add(this.quanGroup)
    this.time.on("tick", () => {
      mesh1.rotation.z += 0.05
    })
    return this.quanGroup
  }

  createDiffuse() {
    let geometry = new PlaneGeometry(200, 200)
    let material = new MeshBasicMaterial({
      color: 0x000000,
      depthWrite: false,
      transparent: true,
      blending: CustomBlending,
    })
    material.blendEquation = AddEquation
    material.blendSrc = DstColorFactor
    material.blendDst = OneFactor
    let diffuse = new DiffuseShader({
      material,
      time: this.time,
      size: 60,
      diffuseSpeed: 8.0,
      diffuseColor: 0x71918e,
      diffuseWidth: 2.0,
      callback: (pointShader) => {
        setTimeout(() => {
          gsap.to(pointShader.uniforms.uTime, {
            value: 4,
            repeat: -1,
            duration: 6,
            ease: "power1.easeIn",
          })
        }, 3)
      },
    })
    let mesh = new Mesh(geometry, material)
    mesh.renderOrder = 3
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(0, 0.21, 0)
    this.scene.add(mesh)
  }

  createGrid() {
    new Grid(this, {
      gridSize: 50,
      gridDivision: 20,
      gridColor: 0x1b4b70,
      shapeSize: 0.5,
      shapeColor: 0x2a5f8a,
      pointSize: 0.1,
      pointColor: 0x154d7d,
    })
    // ✅ 网格下沉:省市区地图顶面在 world y≈-0.5，网格设 y=-2.5 在地图下方
    this.scene.traverse((obj) => {
      if (obj.isGroup && obj.name === "Grid") {
        obj.position.y = -2.5
      }
    })
  }

  createBottomBg() {
    let geometry = new PlaneGeometry(20, 20)
    const texture = this.assets?.instance?.getResource("ocean")
    if (!texture) return
    texture.colorSpace = SRGBColorSpace
    texture.wrapS = RepeatWrapping
    texture.wrapT = RepeatWrapping
    texture.repeat.set(1, 1)
    let material = new MeshBasicMaterial({
      map: texture,
      opacity: 1,
      fog: false,
    })
    let mesh = new Mesh(geometry, material)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(0, -3.5, 0)
    this.scene.add(mesh)
  }

  createChinaBlurLine() {
    let geometry = new PlaneGeometry(147, 147)
    const texture = this.assets?.instance?.getResource("chinaBlurLine")
    if (!texture) return
    texture.colorSpace = SRGBColorSpace
    texture.wrapS = RepeatWrapping
    texture.wrapT = RepeatWrapping
    texture.generateMipmaps = false
    texture.minFilter = NearestFilter
    texture.repeat.set(1, 1)
    let material = new MeshBasicMaterial({
      color: 0x3f82cd,
      alphaMap: texture,
      transparent: true,
      opacity: 0.5,
    })
    let mesh = new Mesh(geometry, material)
    mesh.rotateX(-Math.PI / 2)
    mesh.position.set(-19.3, -0.5, -19.7)
    this.scene.add(mesh)
  }

  // 加载全国地图 GeoJSON（异步），用于"其他省份描边"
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
      console.warn("[World] 加载中华人民共和国.json 失败:", e)
      return null
    }
  }

  // 画"其他省份"的描边线（排除当前 province 名称）
  async createChinaOutline() {
    const chinaData = this.chinaGeoJson || (await this.loadChinaGeoJson())
    if (!chinaData?.features) return
    const others = {
      type: "FeatureCollection",
      features: chinaData.features.filter(
        (f) => f.properties?.name && f.properties.name !== this.mapName
      ),
    }
    if (!others.features.length) return
    const outlineMaterial = new LineBasicMaterial({
      color: 0x0bc4e9,
      transparent: true,
      opacity: 0.55,
      fog: false,
    })
    const chinaOutline = new Line(this, {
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

  createLabel() {
    let self = this
    let labelGroup = this.labelGroup
    let label3d = this.label3d
    let otherLabel = []

    // 中心标题标签
    let mapFocusLabel = labelStyle02(
      {
        name: this.mapName,
        enName: this.mapEnName,
        center: this.mapCenterCoord,
      },
      label3d,
      labelGroup
    )
    // ✅ 县区级看板:地图中央主标题先隐藏,等 mapPlayComplete 触发后再渐显
    //    避免 3D 块体还在缩放时,标签就已经显示出来
    if (this.hideMapLabel) {
      mapFocusLabel.hide()
    }
    otherLabel.push(mapFocusLabel)

    // 装饰图标标签
    let iconLabel1 = labelStyle03(
      {
        icon: labelIcon,
        center: [118.280637, 21.625178],
        width: "40px",
        height: "40px",
        reflect: true,
      },
      label3d,
      labelGroup
    )
    let iconLabel2 = labelStyle03(
      {
        icon: labelIcon,
        center: [106.280637, 25.625178],
        width: "20px",
        height: "20px",
        reflect: false,
      },
      label3d,
      labelGroup
    )
    otherLabel.push(iconLabel1)
    otherLabel.push(iconLabel2)

    this.otherLabel = otherLabel

    // ✅ 县区级看板:hideMapLabel=true 时,主标题等地图动画完成后再显示
    //    加载前不显示(避免与 3D 块体缩放动画错位)
    //    加载后由 _mapLabelShowBound 接管,show() + 渐显动画
    //    注:hideMapLabel 模式下不会永久隐藏主标题
    if (this.hideMapLabel && this._mapLabelShowBound == null) {
      this._mapLabelShowBound = () => {
        try {
          mapFocusLabel.show()
          if (mapFocusLabel.element) {
            const inner = mapFocusLabel.element.querySelector(".other-label")
            if (inner) {
              inner.style.opacity = "0"
              inner.style.transform = "translateY(40%)"
              gsap.to(inner, { opacity: 1, y: 0, duration: 0.6, ease: "circ.out" })
            }
          }
        } catch (e) { /* noop */ }
      }
      emitter.$on("mapPlayComplete", this._mapLabelShowBound)
    }

    function labelStyle02(province, label3d, labelGroup) {
      let label = label3d.create("", "map-label", false)
      // ✅ 对齐全国地图 map.js 的 labelStyle02:
      //    用 geoProjectionCenter 算相对坐标,再加 TITLE_Y_OFFSET 把标题推到地图上方
      const [projX, projY] = self.geoProjection(province.center)
      const [mapCenterX, mapCenterY] = self.geoProjection(self.geoProjectionCenter)
      const relX = projX - mapCenterX
      const relY = -(projY - mapCenterY)
      // ✅ 市级看板：城市地图相对全国/省级来说是个小地图,需要把标题推得更靠上
      //    之前的 -6.5(给省/全国用)在市级里会把"潍坊市"挤到地图下方
      // ✅ 市级看板标题也放到地图下方,与省级看板风格一致(参照省级看板图2实现)
      const TITLE_Y_OFFSET = -6.5
      label.init(
        `<div class="other-label"><span>${province.name}</span><span>${province.enName}</span></div>`,
        new Vector3(relX, relY + TITLE_Y_OFFSET, 4.0)
      )
      label3d.setLabelStyle(label, 0.015, "x")
      label.setParent(labelGroup)
      return label
    }

    function labelStyle03(data, label3d, labelGroup) {
      let label = label3d.create("", `decoration-label  ${data.reflect ? " reflect" : ""}`, false)
      const [x, y] = self.geoProjection(data.center)
      label.init(
        `<div class="other-label"><img class="label-icon" style="width:${data.width};height:${data.height}" src="${data.icon}">`,
        new Vector3(x, -y, 0.4)
      )
      label3d.setLabelStyle(label, 0.02, "x")
      label.setParent(labelGroup)
      return label
    }
  }

  /**
   * ✅ 创建区域名标签(省/市/县区名默认显示在区域中心)
   *    遍历 mapGeoJson 的每个 feature,取其 center/centroid 位置放置标签
   *    标签使用 CSS3D renderer,清晰不模糊
   */
  createRegionLabels() {
    // ✅ hideRegionLabels=true 时跳过（如县区级看板不需要区域名叠在地图上）
    if (this.hideRegionLabels) return

    let self = this
    const label3d = this.label3d
    const labelGroup = this.labelGroup
    const data = this.mapGeoJson

    if (!data?.features?.length) return

    this.regionLabels = []

    // ✅ 市级看板特定: 潍坊市的潍城/奎文/坊子三个区面积小、位置挤在一起
    //    文字标签在屏幕上会重叠(用户反馈),给它们做经纬度微调,拉开距离
    //    只针对 cityMapMode 下的潍坊市,其他市/省/县区不受影响
    const weifangManualOffsets = {
      潍城区: [-0.025, -0.018],  // 向西南偏移
      奎文区: [0.025, 0.018],    // 向东北偏移
      坊子区: [0.015, -0.045],   // 向东南偏移
    }

    data.features.forEach((feature) => {
      const name = feature?.properties?.name
      // ✅ 优先用 polylabel 算的视觉中心(在多边形最胖的位置)
      //    fallback 到 properties.center / centroid
      let center = this._visualCenters?.[name]
      if (!Array.isArray(center) || center.length !== 2) {
        center = feature?.properties?.center || feature?.properties?.centroid
      }
      if (!name || !center) return

      // ✅ 潍坊市中心三个区手动偏移
      if (this.cityMapMode && this.mapNameCN === "潍坊市" && weifangManualOffsets[name]) {
        const [dx, dy] = weifangManualOffsets[name]
        center = [center[0] + dx, center[1] + dy]
      }

      const [x, y] = self.geoProjection(center)

      // ✅ 创建区域名标签(带发光底衬,更清晰)
      let label = label3d.create("", "region-name-label", false)
      if (label.element) {
        label.element.style.background = "transparent"
        label.element.style.backgroundImage = "none"
        label.element.style.padding = "0"
        label.element.style.border = "none"
        label.element.style.boxShadow = "none"
      }
      label.init(
        `<div class="region-name-wrap"><div class="region-name-text">${name}</div></div>`,
        new Vector3(x, -y, this.depth + 0.35)
      )
      label3d.setLabelStyle(label, 0.03, "x")
      // ✅ 初始隐藏,等 setupAnimationTimeline 中"focusMapOpacity+=1"标签(地图材质淡入完成后)再显示
      //    用户要求:各市名等地图加载出来后再显示
      //    同时把 element opacity 设 0,避免 GSAP fromTo 起点不对
      if (label.element) label.element.style.opacity = "0"
      label.hide()
      label.setParent(labelGroup)

      this.regionLabels.push(label)
    })
  }

  createRotateBorder() {
    let max = 12
    let rotationBorder1 = this.assets?.instance?.getResource("rotationBorder1")
    let rotationBorder2 = this.assets?.instance?.getResource("rotationBorder2")

    if (rotationBorder1) {
      let plane01 = new Plane(this, {
        width: max * 1.178,
        needRotate: true,
        rotateSpeed: 0.001,
        material: new MeshBasicMaterial({
          map: rotationBorder1,
          color: 0x48afff,
          transparent: true,
          opacity: 0.2,
          side: DoubleSide,
          depthWrite: false,
          blending: AdditiveBlending,
        }),
        position: new Vector3(0, 0.28, 0),
      })
      plane01.instance.rotation.x = -Math.PI / 2
      plane01.instance.renderOrder = 6
      plane01.instance.scale.set(0, 0, 0)
      plane01.setParent(this.scene)
      this.rotateBorder1 = plane01.instance
    }

    if (rotationBorder2) {
      let plane02 = new Plane(this, {
        width: max * 1.116,
        needRotate: true,
        rotateSpeed: -0.004,
        material: new MeshBasicMaterial({
          map: rotationBorder2,
          color: 0x48afff,
          transparent: true,
          opacity: 0.4,
          side: DoubleSide,
          depthWrite: false,
          blending: AdditiveBlending,
        }),
        position: new Vector3(0, 0.3, 0),
      })
      plane02.instance.rotation.x = -Math.PI / 2
      plane02.instance.renderOrder = 6
      plane02.instance.scale.set(0, 0, 0)
      plane02.setParent(this.scene)
      this.rotateBorder2 = plane02.instance
    }
  }

  createFlyLine() {
    this.flyLineGroup = new Group()
    this.flyLineGroup.visible = false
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
    let centerPoint = new Vector3(centerX, -centerY, 0)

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

    const data = sortByValue([...this.provinceData]).filter((item, index) => index < 7)
    data.map((city) => {
      // ✅ 县区级看板：用 _schoolPositions 里预计算的学校位置,飞线落点对准学校圆环中心
      //    省/市级：用 _pickCoord 真实坐标
      let x, y
      if (this.hideBars && this._schoolPositions) {
        const sp = this._schoolPositions.find((p) => p.item.name === city.name)
        if (sp) { x = sp.x; y = sp.y }
        else return
      } else {
        const coord = this._pickCoord(city)
        if (!coord) return
        ;[x, y] = this.geoProjection(coord)
      }
      let point = new Vector3(x, -y, 0)
      const center = new Vector3()
      center.addVectors(centerPoint, point).multiplyScalar(0.5)
      center.setZ(3)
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
    if (!this.flyLineFocusGroup) return
    let focusObj = new Focus(this, { color1: 0xbdfdfd, color2: 0xbdfdfd })
    let [x, y] = this.geoProjection(this.flyLineCenter)
    focusObj.position.set(x, -y, this.depth + 0.44)
    focusObj.scale.set(1, 1, 1)
    this.flyLineFocusGroup.add(focusObj)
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
    this.particleGroup.rotation.x = -Math.PI / 2
    this.particles.setParent(this.particleGroup)
    this.particles.enable = true
    this.particleGroup.visible = true
  }

  createScatter() {
    this.scatterGroup = new Group()
    this.scatterGroup.visible = false
    this.scatterGroup.rotation.x = -Math.PI / 2
    this.scene.add(this.scatterGroup)
    // 散点数据从省份数据中提取lng/lat
    // ✅ 按实际地理位置过滤：centroid(质心) > center(中心) > [lng, lat]
    //    与 createBar 保持同一 source,避免散点/光柱位置不一致
    const scatterData = this.provinceData.filter(d => this._pickCoord(d) != null)
    if (scatterData.length === 0) return
    // ✅ 用 point 纹理（圆形光斑，更接近样图的"图钉/水滴"形态）
    const texture = this.assets?.instance?.getResource("point")
    // ✅ 按"name 哈希"分配稳定颜色（省/市/区数据没有 vision 字段,用 hash 保证刷新不闪）
    //    配色对应样图：绿(正常) / 黄(低度) / 橙(中度) / 红(高度)
    const SCATTER_PALETTE = [0x2BD49B, 0xFFD86F, 0xFF9F4D, 0xFF5E5E]
    const hashName = (name) => {
      let h = 0
      for (let i = 0; i < (name || "").length; i++) h = (h * 31 + (name || "").charCodeAt(i)) | 0
      return Math.abs(h) % 4
    }
    let max = Math.max(...scatterData.map(d => d.value || 1))
    scatterData.map((data) => {
      const color = SCATTER_PALETTE[hashName(data.name)]
      const material = new SpriteMaterial({
        map: texture || null,
        color,
        fog: false,
        transparent: true,
        depthTest: false,
      })
      const sprite = new Sprite(material)
      sprite.renderOrder = 23
      let scale = 0.18 + ((data.value || 1) / max) * 0.25
      const coord = this._pickCoord(data)
      if (!coord) return
      let [x, y] = this.geoProjection(coord)
      sprite.scale.set(scale, scale, scale)
      sprite.position.set(x, -y, this.depth + 0.45)
      sprite.userData.position = [x, -y, this.depth + 0.45]
      this.scatterGroup.add(sprite)
    })
  }

  createInfoPoint() {
    let self = this
    this.InfoPointGroup = new Group()
    this.scene.add(this.InfoPointGroup)
    this.InfoPointGroup.visible = false
    this.InfoPointGroup.rotation.x = -Math.PI / 2
    this.infoPointIndex = 0
    this.infoPointLabelTime = null
    this.infoLabelElement = []
    let label3d = this.label3d
    const texture = this.assets?.instance?.getResource("point")
    // ✅ 按实际地理位置过滤：centroid(质心) > center(中心) > [lng, lat]
    //    与 createBar / createScatter 保持同一 source,监测站位置与光柱/散点一致
    const infoData = this.provinceData.filter(d => this._pickCoord(d) != null)
    if (infoData.length === 0) return

    let colors = [0xfffef4, 0x77fbf5]
    let infoAllData = sortByValue([...infoData])
    let max = infoAllData[0].value
    infoAllData.map((data, index) => {
      const material = new SpriteMaterial({
        map: texture || null,
        color: colors[index % colors.length],
        fog: false,
        transparent: true,
        depthTest: false,
      })
      const sprite = new Sprite(material)
      sprite.renderOrder = 23
      let scale = 0.7 + ((data.value || 1) / max) * 0.4
      sprite.scale.set(scale, scale, scale)
      const coord = this._pickCoord(data)
      if (!coord) return
      let [x, y] = this.geoProjection(coord)
      let position = [x, -y, this.depth + 0.7]
      sprite.position.set(...position)
      sprite.userData = {
        position: [x, -y, this.depth + 0.7],
        name: data.name,
        value: data.value,
        level: data.level,
        index: index,
      }
      this.InfoPointGroup.add(sprite)
      let label = infoLabel(data, label3d, this.InfoPointGroup)
      this.infoLabelElement.push(label)
      this.interactionManager.add(sprite)
      sprite.addEventListener("mousedown", (ev) => {
        if (this.clicked || !this.InfoPointGroup.visible) return false
        this.clicked = true
        this.infoPointIndex = ev.target.userData.index
        this.infoLabelElement.map((label) => {
          label.visible = false
        })
        label.visible = true
        this.createInfoPointLabelLoop()
      })
      sprite.addEventListener("mouseup", (ev) => {
        this.clicked = false
      })
      sprite.addEventListener("mouseover", () => {
        document.body.style.cursor = "pointer"
      })
      sprite.addEventListener("mouseout", () => {
        document.body.style.cursor = "default"
      })
    })

    function infoLabel(data, label3d, labelGroup) {
      let label = label3d.create("", "info-point", true)
      // ✅ 用 _pickCoord 与 createBar / createScatter / createInfoPoint sprite 保持同一位置
      const coord = self._pickCoord(data) || [data.lng, data.lat]
      const [x, y] = self.geoProjection(coord)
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
              <div class="content-item"><span class="label">数值</span><span class="value">${data.value}</span></div>
              <div class="content-item"><span class="label">等级</span><span class="value">${data.level || '-'}</span></div>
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

  createInfoPointLabelLoop() {
    // ✅ 无信息点标签时跳过（县区级看板 hideTips=true 时 infoLabelElement 为空）
    if (!this.infoLabelElement || this.infoLabelElement.length === 0) return
    clearInterval(this.infoPointLabelTime)
    this.infoPointLabelTime = setInterval(() => {
      this.infoPointIndex++
      if (this.infoPointIndex >= this.infoLabelElement.length) {
        this.infoPointIndex = 0
      }
      this.infoLabelElement.map((label, i) => {
        if (this.infoPointIndex === i) {
          label.visible = true
        } else {
          label.visible = false
        }
      })
    }, 3000)
  }

  createStorke() {
    if (!this.mapGeoJson) return
    const texture = this.assets?.instance?.getResource("pathLine3")
    if (!texture) return
    texture.wrapS = texture.wrapT = RepeatWrapping
    texture.repeat.set(2, 1)

    // ✅ 用户要求: 青蓝流光只描绘最外围轮廓,内部市/县区之间不加
    //    1) 优先从 chinaGeoJson 找当前省的 feature(省级看板 — 单一 feature = 省外轮廓)
    //    2) 其次从 parentGeoJson(省级 GeoJSON) 找当前市的 feature(市级看板 — 单一 feature = 市外轮廓)
    //    3) 兜底用 mapGeoJson(可能是县级 GeoJSON,多 feature — 内部线也会被画,凑合用)
    let outlineData = null
    const tryFindFeature = (collection) => {
      if (!collection?.features?.length || !this.mapNameCN) return null
      return collection.features.find(
        (f) => f.properties?.name && f.properties.name === this.mapNameCN
      )
    }
    const provinceFeature = tryFindFeature(this.chinaGeoJson)
    const cityFeature = provinceFeature ? null : tryFindFeature(this.parentGeoJson)
    const outerFeature = provinceFeature || cityFeature
    if (outerFeature) {
      outlineData = {
        type: "FeatureCollection",
        features: [outerFeature],
      }
    }
    // 兜底:用 mapGeoJson(可能是县级 GeoJSON,多 feature)
    if (!outlineData) outlineData = this.mapGeoJson

    let pathLine = new Line(this, {
      geoProjectionCenter: this.geoProjectionCenter,
      geoProjectionScale: this.geoProjectionScale,
      position: new Vector3(0, 0, this.depth + 0.24),
      data: outlineData,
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

  setupAnimationTimeline(tl) {
    const camEnd = this.cameraEndPos || [-0.17427287762525134, 13.678992786206543, 20.688611202093714]
    console.log("[World] setupAnimationTimeline 开始, cameraEnd:", camEnd)
    // ✅ 对齐全国地图 map.js: 补 "grid" 标签(0s 起点)
    tl.addLabel("grid", 0)
    tl.addLabel("focusMap", 0)         // ✅ 跳过 1.5s 延迟,直接 0s 启动(全国→省级跳转时不再"等")
    tl.addLabel("focusMapOpacity", 0.4) // ✅ 材质淡入 0.4s 开始,衔接更紧
    tl.addLabel("bar", 1.2)            // ✅ 光柱 1.2s 开始(原来是 3s)

    // ✅ 省级看板：从全国跳转过来时,跳过 fog 拉远/破雾动画(看起来很别扭)
    //    直接显示 mapGroup,保证入场连贯
    if (this.mapGroupRef) this.mapGroupRef.visible = true

    // ✅ 相机：直接设到最终位置 + lookAt,不再做 2s 推近动画
    //    跳转过来时不需要"从远到近"的过渡,直接就是最终视角
    this.camera.instance.position.set(camEnd[0], camEnd[1], camEnd[2])
    this.camera.instance.lookAt(0, -2.5, 0)
    this.flyLineFocusGroup && (this.flyLineFocusGroup.visible = false)

    // ✅ focusMapGroup 位置直接到位(不再 1s 缓动)
    tl.set(this.focusMapGroup.position, { x: 0, y: 0, z: 0 }, 0)

    // ✅ focusMapGroup scale：直接弹到 1(原来是 1.2s 从 0.001 弹起)
    //    省级看板不玩"从扁平立起来"的把戏,直接就是立体的
    this.focusMapGroup.scale.set(1, 1, 1)
    // 立刻把之前隐藏的元素显示出来
    this.flyLineGroup && (this.flyLineGroup.visible = true)
    this.scatterGroup && (this.scatterGroup.visible = true)
    this.InfoPointGroup && (this.InfoPointGroup.visible = true)
    this.createInfoPointLabelLoop && this.createInfoPointLabelLoop()
    this.healthMarkerGroup && (this.healthMarkerGroup.visible = true)

    // ✅ 市级看板 hideTopFace=true 时,focusMapTopMaterial 为 null,跳过动画
    if (this.focusMapTopMaterial) {
      tl.to(
        this.focusMapTopMaterial,
        { duration: 1, opacity: 1, ease: "circ.out" },
        "focusMapOpacity"
      )
    }
    tl.to(
      this.focusMapSideMaterial,
      {
        duration: 1,
        opacity: 1,
        ease: "circ.out",
        onComplete: () => {
          this.focusMapSideMaterial.transparent = false
        },
      },
      "focusMapOpacity"
    )

    // ✅ 用户要求: 各市名等地图加载出来后再显示
    //    把 otherLabel(省名+装饰图标)和 regionLabels(各市名)都延迟到 focusMapOpacity+=1
    //    也就是顶面/侧面材质淡入完成、地图完全可见之后再统一显示标签
    if (this.otherLabel) {
      this.otherLabel.map((item, index) => {
        let element = item.element.querySelector(".other-label")
        if (!element) return
        // ✅ 县区级看板:地图中央主标题(otherLabel[0])跳过 GSAP 动画
        //    改由 _mapLabelShowBound 在 mapPlayComplete 后接管渐显
        if (this.hideMapLabel && index === 0) return
        tl.to(
          element,
          {
            duration: 0.6,
            delay: 0.05 * index,
            translateY: 0,
            opacity: 1,
            ease: "circ.out",
          },
          "focusMapOpacity+=0.5"
        )
      })
    }

    // ✅ 各市名(济南市/青岛市等)在 focusMapOpacity+=0.5 标签处显示
    //    材质淡入到一半时(0.3s)开始出地名,跟省名同步
    if (this.regionLabels && this.regionLabels.length) {
      this.regionLabels.forEach((label, index) => {
        if (!label?.element) return
        tl.to(
          label.element,
          {
            duration: 0.5,
            delay: 0.03 * index,
            opacity: 1,
            ease: "circ.out",
          },
          "focusMapOpacity+=0.5"
        )
        // 同步把 label3d 从 hide() 切到 show()
        tl.call(() => { try { label.show() } catch (e) {} }, [], "focusMapOpacity+=0.5")
      })
    }

    // ✅ 对齐全国地图 map.js: 描边线 opacity 0 → 1(纯白)
    //    真正的动态流光由 createStorke() 的 pathLine3 纹理负责,不再叠 dashed 亮青线
    // ✅ 市级看板(cityMapMode) 且有 districtDivisions 时:
    //    mapLine(白色外轮廓线) 与 districtDivisionLines(白色区县分割线) 会重复画市界,
    //    造成双层白线重叠。改为保持 mapLine 透明,只靠 districtDivisionLines 画单层白线.
    if (this.mapLineMaterial) {
      if (this.cityMapMode && this.districtDivisions?.features?.length) {
        // 保持透明,不显示mapLine
      } else {
        tl.to(
          this.mapLineMaterial,
          { duration: 0.4, delay: 0.1, opacity: 1 },
          "focusMapOpacity"
        )
      }
    }

    if (this.rotateBorder1) {
      tl.to(
        this.rotateBorder1.scale,
        { delay: 0.1, duration: 0.5, x: 1, y: 1, z: 1, ease: "circ.out" },
        "focusMapOpacity"
      )
    }
    if (this.rotateBorder2) {
      tl.to(
        this.rotateBorder2.scale,
        {
          duration: 0.5,
          delay: 0.2,
          x: 1,
          y: 1,
          z: 1,
          ease: "circ.out",
          onComplete: () => {
            this.flyLineFocusGroup && (this.flyLineFocusGroup.visible = true)
            emitter.$emit("mapPlayComplete")
          },
        },
        "focusMapOpacity"
      )
    } else {
      // 没有 rotateBorder2 时也发事件
      tl.call(() => {
        this.flyLineFocusGroup && (this.flyLineFocusGroup.visible = true)
        emitter.$emit("mapPlayComplete")
      }, [], "focusMapOpacity+=0.5")
    }

    // ✅ 县区级看板（hideBars=true）：allBar 存的是 guangQuan Group，不再单独做 scale 动画
    //    脉冲环的动画由 allGuangquan 负责，这里跳过
    if (this.allBar && !this.hideBars) {
      this.allBar.map((item, index) => {
        if (item.userData.name === "广州市") return false
        const ts = item.userData.targetScale || 1
        tl.to(
          item.scale,
          {
            duration: 0.6,
            delay: 0.05 * index,
            x: ts,
            y: ts,
            z: ts,
            ease: "circ.out",
          },
          "bar"
        )
      })
    }
    // ✅ 县区级看板没有 allBarMaterial，跳过
    if (this.allBarMaterial && !this.hideBars) {
      this.allBarMaterial.map((item, index) => {
        tl.to(item, { duration: 0.5, delay: 0.05 * index, opacity: 1, ease: "circ.out" }, "bar")
      })
    }
    if (this.allGuangquan) {
      this.allGuangquan.map((item, index) => {
        tl.to(
          item.children[0].scale,
          { duration: 0.6, delay: 0.05 * index, x: 1, y: 1, z: 1, ease: "circ.out" },
          "bar"
        )
        tl.to(
          item.children[1].scale,
          { duration: 0.6, delay: 0.05 * index, x: 1, y: 1, z: 1, ease: "circ.out" },
          "bar"
        )
      })
    }
    if (this.allProvinceLabel) {
      this.allProvinceLabel.map((item, index) => {
        // ✅ 县区级看板（hideBars=true）：新标签 .school-map-name 始终显示，不做动画
        if (this.hideBars) {
          const schoolLabel = item.element.querySelector(".school-map-name")
          if (schoolLabel) {
            schoolLabel.style.opacity = "1"
          }
          return
        }
        // ✅ 省/市级：原有动画逻辑
        let element = item.element.querySelector(".provinces-label-wrap")
        if (!element) return
        if (this.hideMapLabel && this._schoolLabels?.includes(item)) return
        tl.fromTo(
          element,
          { x: 0, y: 0, opacity: 0 },
          {
            duration: 1,
            delay: 0.2 * index,
            x: 0,
            y: 0,
            opacity: 1,
            ease: "circ.out",
            onUpdate: () => {
              element.style.transform = "translate(-50%, -120%)"
            },
          },
          "bar"
        )
      })
    }

    // ===== ✅ 光柱顶部"数字 + 排名"标签 (.bar-value-wrap) 渐显动画 =====
    if (this.allProvinceLabel) {
      this.allProvinceLabel.map((item, index) => {
        const wrap = item.element.querySelector(".bar-value-wrap")
        if (!wrap) return
        // 省/市级才用 bar-value-label，县区级（hideBars=true）用 labelStyle04
        tl.fromTo(
          wrap,
          { opacity: 0, y: 10 },
          {
            duration: 0.6,
            delay: 0.3 + 0.04 * index,
            opacity: 1,
            y: 0,
            ease: "circ.out",
          },
          "bar"
        )
      })
    }

    // ===== ✅ 散点 (createScatter) 弹出动画 =====
    if (this.scatterGroup?.children) {
      this.scatterGroup.children.forEach((sprite, index) => {
        const targetScale = sprite.scale.x || 0.2
        tl.fromTo(
          sprite.scale,
          { x: 0, y: 0, z: 0 },
          { duration: 0.6, delay: 0.04 * index, x: targetScale, y: targetScale, z: targetScale, ease: "back.out(1.7)" },
          "bar"
        )
      })
    }

    // ===== ✅ 监测站 (createInfoPoint) 弹出动画 =====
    if (this.InfoPointGroup?.children) {
      this.InfoPointGroup.children.forEach((sprite, index) => {
        if (!sprite?.userData?.position) return
        const targetScale = sprite.scale.x || 0.8
        // Sprite 会被 InfoPointGroup visibility=false 隐藏,这里在 "bar" 时刻再触发弹入
        tl.fromTo(
          sprite.scale,
          { x: 0, y: 0, z: 0 },
          { duration: 0.5, delay: 0.04 * index, x: targetScale, y: targetScale, z: targetScale, ease: "back.out(1.7)" },
          "bar+=0.3"
        )
      })
    }
  }

  /**
   * 根据 mapGeoJson features 自动计算投影中心与缩放比例
   *  - 投影中心 = features 经纬度包围盒中心（解决"传入 center 与实际质心不匹配导致地图偏移"）
   *  - 投影缩放 = 以基准 scale 投影后，按目标投影跨度(targetSpan)等比缩放，
   *    使任意大小的省/市/县区都能在相机视野内完整居中展示（与广东省视觉效果一致）
   *
   *  目标跨度 targetSpan ≈ 15.5（与广东省在 scale=120 下的投影跨度 ~15.7 接近），
   *  保证广东省几乎无视觉变化，其它省份自动收敛到相同可视尺寸。
   *  fitted scale 会被限制在 [baseScale*0.5, baseScale*2.0]，防止离岛/特殊形状导致极端缩放。
   */
  /**
   * 自适应投影参数：扫描 GeoJSON features 的经纬度包围盒，计算投影中心和缩放。
   * 核心思路：让地图在屏幕上占据固定的显示空间（目标投影跨度），
   * 这样无论省/市/县区级地图大小如何，显示效果都一致（大小相近、完整展示）。
   *
   * 使用实际 d3-geo 投影计算：
   * - 先用基准 scale=120 投影 bbox 四角，得到实际投影跨度
   * - 根据目标像素跨度计算所需 scale
   * - 限制 scale 范围防止异常
   */
  _fitProjectionToFeatures(isProvinceLevel = true) {
    const data = this.mapGeoJson
    if (!data?.features?.length) return
    let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity
    const walk = (coords) => {
      if (!Array.isArray(coords)) return
      if (typeof coords[0] === "number") {
        const lng = coords[0], lat = coords[1]
        if (isFinite(lng) && isFinite(lat)) {
          if (lng < minLng) minLng = lng
          if (lng > maxLng) maxLng = lng
          if (lat < minLat) minLat = lat
          if (lat > maxLat) maxLat = lat
        }
        return
      }
      for (const c of coords) walk(c)
    }
    data.features.forEach((f) => {
      if (f.geometry?.coordinates) walk(f.geometry.coordinates)
    })
    if (!isFinite(minLng) || !isFinite(maxLat)) return
    const centerLng = (minLng + maxLng) / 2
    const centerLat = (minLat + maxLat) / 2
    this.geoProjectionCenter = [centerLng, centerLat]

    // 使用实际 d3-geo 投影计算基准 scale=120 下的投影跨度
    const baseScale = 120
    const proj = geoMercator().center(this.geoProjectionCenter).scale(baseScale).translate([0, 0])
    const corners = [
      [minLng, minLat], [minLng, maxLat],
      [maxLng, minLat], [maxLng, maxLat],
    ].map((p) => proj(p))
    const xs = corners.map((p) => p[0])
    const ys = corners.map((p) => p[1])
    const projSpanX = Math.max(...xs) - Math.min(...xs)
    const projSpanY = Math.max(...ys) - Math.min(...ys)
    const projSpanAtBase = Math.max(projSpanX, projSpanY)

    // 使用配置的目标投影跨度（省级默认30，市级/县区级可设更小值）
    const targetPixelSpan = this.autoFitTargetSpan

    // 计算需要的 scale
    const requiredScale = baseScale * (targetPixelSpan / projSpanAtBase)

    // 根据地图级别限制范围，防止异常缩放
    let minScale, maxScale
    if (isProvinceLevel) {
      // 省级：跨度 10-20°，scale 约 100-200
      minScale = 60
      maxScale = 350
    } else {
      // 市/县区级：跨度 0.5-5°，scale 约 300-3000
      minScale = 200
      maxScale = 10000
    }
    
    this.geoProjectionScale = Math.max(minScale, Math.min(maxScale, requiredScale))

    // ✅ 修正中心标签坐标：基于实际 bbox 中心向南偏移 ~25% 高度
    this.mapCenterCoord = [centerLng, centerLat - (maxLat - minLat) * 0.25]

    console.log(
      `[World] autoFit(${isProvinceLevel ? "省级" : "市/县区级"}): ` +
      `bbox=(${minLng.toFixed(2)},${minLat.toFixed(2)})~(${maxLng.toFixed(2)},${maxLat.toFixed(2)}), ` +
      `projSpan@120=${projSpanAtBase.toFixed(1)}, ` +
      `scale=${this.geoProjectionScale.toFixed(1)}`
    )
  }

  geoProjection(args) {
    return geoMercator()
      .center(this.geoProjectionCenter)
      .scale(this.geoProjectionScale)
      .translate([0, 0])(args)
  }

  /**
   * ✅ 按实际地理位置提取坐标
   *    优先级：_visualCenters[name](polylabel 视觉中心) > centroid(质心) > center(中心) > [lng, lat]
   *    关键：用 polylabel 算的视觉中心替代手写 centroid,
   *    解决"重庆光柱跑到中国地图北边"等位置错位问题
   *    createBar / createScatter / createInfoPoint / createFlyLine / createSchoolMarkers 共用
   *
   *    ⚠️ 安全检查：如果 polylabel 算出来的视觉中心**不在当前 mapGeoJson 的 bbox 内**,
   *    说明算法跑挂了(比如山东省算出 [144,55]),直接 fallback 到质心,
   *    保证光柱/散点至少落在地图区域内
   */
  _pickCoord(d) {
    if (!d) return null
    // 1️⃣ 优先：polylabel 算的视觉中心（基于当前 mapGeoJson 真实多边形）
    if (d.name && this._visualCenters) {
      const vc = this._visualCenters[d.name]
      if (Array.isArray(vc) && vc.length === 2 && isFinite(vc[0]) && isFinite(vc[1])) {
        // ✅ 安全检查：vc 必须在 mapGeoJson 的 bbox 内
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
   * ✅ 安全检查：坐标 [lng, lat] 是否在 mapGeoJson 的 bbox 内
   *    用于过滤掉 polylabel 算飞的坏点
   */
  _isCoordInMapBbox(coord) {
    if (!this._mapBbox) {
      // 懒加载：第一次调用时算 mapGeoJson 的整体 bbox
      const data = this.mapGeoJson
      if (!data?.features?.length) return true  // 没数据就放行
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
    // 允许 5% 的 bbox 边缘容差,避免边界点被误判
    const dx = (b.maxLng - b.minLng) * 0.05
    const dy = (b.maxLat - b.minLat) * 0.05
    return lng >= b.minLng - dx && lng <= b.maxLng + dx &&
           lat >= b.minLat - dy && lat <= b.maxLat + dy
  }

  /**
   * ✅ 计算"区域视觉中心"(polylabel 算法)
   *    遍历当前 mapGeoJson 的每个 feature,算其内部最远点的近似位置
   *    用于 createBar / createScatter / createInfoPoint 精确定位
   *    替代手写 centroid(可能与真实地图位置有偏差)
   */
  _computeRegionVisualCenters() {
    const result = {}
    const data = this.mapGeoJson
    if (!data?.features?.length) return result

    data.features.forEach((feature) => {
      const name = feature.properties?.name
      if (!name) return

      const geom = feature.geometry
      if (!geom) return

      const outerRings = []
      // ✅ Polygon 与 MultiPolygon 都要处理(并兼容 transfromMapGeoJSON 已转的情况)
      if (geom.type === "Polygon") {
        if (Array.isArray(geom.coordinates?.[0]) && Array.isArray(geom.coordinates[0][0])) {
          outerRings.push(geom.coordinates[0])
        } else if (Array.isArray(geom.coordinates?.[0])) {
          outerRings.push(geom.coordinates[0])
        }
      } else if (geom.type === "MultiPolygon") {
        for (const poly of geom.coordinates) {
          if (Array.isArray(poly?.[0]) && Array.isArray(poly[0][0])) {
            outerRings.push(poly[0])
          }
        }
      }
      if (!outerRings.length) return

      // 选最大面积的外环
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

      // ✅ 性能优化：粗扫 2°，refine 0.5°，降低 25 倍计算量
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
      const intersect = ((yi > py) !== (yj > py)) &&
        (px < (xj - xi) * (py - yi) / (yj - yi + 1e-12) + xi)
      if (intersect) inside = !inside
    }
    return inside
  }

  _pointToRingMinDistance(point, ring) {
    let minDist = Infinity
    const [px, py] = point
    for (let i = 0; i < ring.length - 1; i++) {
      const [ax, ay] = ring[i]
      const [bx, by] = ring[i + 1]
      const dx = bx - ax, dy = by - ay
      const len2 = dx * dx + dy * dy || 1e-12
      let t = ((px - ax) * dx + (py - ay) * dy) / len2
      t = Math.max(0, Math.min(1, t))
      const cx = ax + t * dx, cy = ay + t * dy
      const d = Math.hypot(px - cx, py - cy)
      if (d < minDist) minDist = d
    }
    return minDist
  }

  _ringSignedArea(ring) {
    let a = 0
    for (let i = 0, n = ring.length; i < n; i++) {
      const [x1, y1] = ring[i]
      const [x2, y2] = ring[(i + 1) % n]
      a += (x2 - x1) * (y2 + y1)
    }
    return a / 2
  }

  _ringCentroid(ring) {
    let cx = 0, cy = 0, area = 0
    for (let i = 0, n = ring.length; i < n; i++) {
      const [x1, y1] = ring[i]
      const [x2, y2] = ring[(i + 1) % n]
      const cross = x1 * y2 - x2 * y1
      cx += (x1 + x2) * cross
      cy += (y1 + y2) * cross
      area += cross
    }
    area /= 2
    if (Math.abs(area) < 1e-12) return null
    return [cx / (6 * area), cy / (6 * area)]
  }

  update() {
    super.update()
    this.interactionManager && this.interactionManager.update()
  }

  destroy() {
    super.destroy()
    this.label3d && this.label3d.destroy()
    // 清理亮色顶面描线的 ticker 监听
    if (this._brightLineTicker) {
      this.time.off("tick", this._brightLineTicker)
      this._brightLineTicker = null
    }
    // 清理 emitter 上的 mapPlayComplete 监听
    if (this._brightLineTickerBound) {
      emitter.$off("mapPlayComplete", this._brightLineTickerBound)
      this._brightLineTickerBound = null
    }
    if (this._mapLabelShowBound) {
      emitter.$off("mapPlayComplete", this._mapLabelShowBound)
      this._mapLabelShowBound = null
    }
    // 清理悬停标签 DOM 元素
    if (this.hoverLabel && this.hoverLabel.parentNode) {
      this.hoverLabel.parentNode.removeChild(this.hoverLabel)
      this.hoverLabel = null
    }
    if (this.healthTipLabel && this.healthTipLabel.parentNode) {
      this.healthTipLabel.parentNode.removeChild(this.healthTipLabel)
      this.healthTipLabel = null
    }
  }
}
