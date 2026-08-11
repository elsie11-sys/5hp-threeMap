import {
  Fog, Group, MeshBasicMaterial, DirectionalLight, AmbientLight, PointLight,
  Vector3, MeshLambertMaterial, LineBasicMaterial, Color, MeshStandardMaterial,
  PlaneGeometry, Mesh, DoubleSide, RepeatWrapping, SRGBColorSpace, AdditiveBlending,
  NearestFilter, Sprite, SpriteMaterial, CustomBlending, AddEquation, DstColorFactor, OneFactor, ClampToEdgeWrapping,
} from "three"
import {
  Mini3d, ExtrudeMap, BaseMap, Line, Grid, Label3d, Plane,
  GradientShader, DiffuseShader,
} from "@/mini3d"
import { geoMercator } from "d3-geo"
import labelIcon from "@/assets/texture/label-icon.png"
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
      this.refreshProvinceScatterTip()
    })

    this.init()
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
    this.provinceScatterHoverName = null
    this.currentTab = "vision"
    this.tabFieldMap = {
      vision: { label: "近视率", field: "vision" },
      oral:   { label: "龋齿率",     field: "oral" },
      mental: { label: "心理问题率", field: "mental" },
      weight: { label: "超重肥胖率", field: "weight" },
      spine:  { label: "脊柱异常率", field: "spine" },
    }

    this.createChinaBlurLine()
    this.createGrid()
    this.createWorldOutline()
    this.createRotateBorder()
    this.createLabel()
    this.createMap()
    this.createEvent()
    this.createProvinceScatter()   // ✅ 全国看板:每省一个散点
    this.createProvinceScatterTip() // ✅ 散点 hover 黑色 tip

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
          emitter.$emit("mapPlayComplete")
        },
      }, "focusMapOpacity")
    }

    // ✅ 内蒙古光晕淡入 + 呼吸动画
    if (this.imGlowMesh) {
      tl.fromTo(this.imGlowMesh.material, { opacity: 0 }, {
        opacity: 0.2, duration: 1.5, ease: "circ.out",
        onComplete: () => {
          if (!this.imGlowMesh) return
          gsap.to(this.imGlowMesh.material, {
            opacity: 0.35, duration: 2, repeat: -1, yoyo: true, ease: "sine.inOut",
          })
        },
      }, "bar")
    }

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

      // ✅ 内蒙古顶部光晕
      this._createIMGlow(focusMapGroup)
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

  // ✅ 内蒙古顶部光晕（呼吸动画）
  _createIMGlow(parent) {
    const visualCenters = this._computeProvinceVisualCenters()
    const imCenter = visualCenters["内蒙古自治区"]
    if (!imCenter) return

    const [projX, projY] = this.geoProjection(imCenter)
    const [mapCenterX, mapCenterY] = this.geoProjection(this.geoProjectionCenter)
    const relX = projX - mapCenterX
    const relY = -(projY - mapCenterY)

    const glowGeo = new PlaneGeometry(8, 5)
    const glowMat = new MeshBasicMaterial({
      color: 0x35e0c8,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
    })
    const glowMesh = new Mesh(glowGeo, glowMat)
    glowMesh.position.set(relX, relY, 3.5 + 0.5)  // imDepth + 0.5
    glowMesh.renderOrder = 11
    parent.add(glowMesh)
    this.imGlowMesh = glowMesh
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

    const group = new Group()
    group.rotation.x = -Math.PI / 2
    group.position.set(0, -0.05, MAP_SCREEN_OFFSET_Z)
    group.visible = false  // 初始隐藏,等地图放大完成后才显示
    this.scene.add(group)
    this.provinceScatterGroup = group

    const texture = this.getResource("point")
    if (!texture) {
      console.warn("[Map] point 纹理缺失,无法创建省份散点")
      return
    }

    const visualCenters = this._computeProvinceVisualCenters()
    const [mapCenterX, mapCenterY] = this.geoProjection(this.geoProjectionCenter)

    provincesData.forEach((province, index) => {
      const coord = visualCenters[province.name] || province.center || province.centroid
      if (!coord) return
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

      // 相对投影坐标(与散点/色柱一致)
      const [projX, projY] = this.geoProjection(coord)
      const relX = projX - mapCenterX
      const relY = -(projY - mapCenterY)
      sprite.position.set(relX, relY, 0.0)
      sprite.userData = {
        type: "provinceScatter",
        provinceName: province.name,
        enName: province.enName,
        relX, relY,
        index,
      }

      // ✅ 加入交互
      try {
        this.interactionManager.add(sprite)
        sprite.addEventListener("mouseover", (ev) => {
          document.body.style.cursor = "pointer"
          const data = ev.target?.userData
          if (data?.provinceName) {
            this.provinceScatterHoverName = data.provinceName
            this.showProvinceScatterTip(data.provinceName, ev)
          }
        })
        sprite.addEventListener("mouseout", () => {
          document.body.style.cursor = "default"
          this.provinceScatterHoverName = null
          this.hideProvinceScatterTip()
        })
      } catch (e) { /* 容错 */ }

      group.add(sprite)
      this.provinceScatterSprites.push({ sprite, province, color })
    })
  }

  // ✅ 用 GeoJSON + polylabel 算法算每个省份"视觉中心"
  _computeProvinceVisualCenters() {
    const result = {}
    if (!this.geoJsonData?.features?.length) return result

    const featureMap = {}
    for (const feature of this.geoJsonData.features) {
      const name = feature.properties?.name
      if (name && !featureMap[name]) featureMap[name] = feature
    }

    provincesData.forEach((province) => {
      const name = province.name
      const feature = featureMap[name]
      if (!feature) return

      const geom = feature.geometry
      if (!geom) return

      const outerRings = []
      if (geom.type === "Polygon") {
        if (Array.isArray(geom.coordinates?.[0])) outerRings.push(geom.coordinates[0])
      } else if (geom.type === "MultiPolygon") {
        for (const poly of geom.coordinates) {
          if (Array.isArray(poly?.[0])) outerRings.push(poly[0])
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

      const pole = this._polylabelInRing(bestRing)
      if (pole) {
        result[name] = pole
        return
      }
      const c = this._ringCentroid(bestRing)
      if (c) result[name] = c
    })
    return result
  }

  _polylabelInRing(ring) {
    let minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity
    for (const p of ring) {
      if (p[0] < minLng) minLng = p[0]
      if (p[0] > maxLng) maxLng = p[0]
      if (p[1] < minLat) minLat = p[1]
      if (p[1] > maxLat) maxLat = p[1]
    }
    let best = this._polylabelSearch(ring, minLng, minLat, maxLng, maxLat, 1.0)
    if (!best) return null
    const refine = this._polylabelSearch(
      ring,
      best[0] - 1, best[1] - 1, best[0] + 1, best[1] + 1, 0.1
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

  createProvinceScatterTip() {
    if (this.provinceScatterTip) return
    const div = document.createElement("div")
    div.className = "province-scatter-tip"
    div.style.cssText = `
      position: fixed;
      pointer-events: none;
      z-index: 100000;
      background: rgba(0, 20, 40, 0.95);
      border: 1px solid rgba(48, 220, 255, 0.8);
      border-radius: 4px;
      padding: 8px 12px;
      color: #fff;
      font-size: 13px;
      font-weight: 500;
      line-height: 1.6;
      white-space: nowrap;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.6);
      transform: translate(-50%, -120%);
      transition: opacity 0.12s;
      opacity: 0;
      display: none;
      min-width: 180px;
    `
    document.body.appendChild(div)
    this.provinceScatterTip = div
  }

  showProvinceScatterTip(provinceName, event) {
    if (!this.provinceScatterTip) this.createProvinceScatterTip()
    const entry = this.provinceScatterSprites.find(s => s.province?.name === provinceName)
    this._renderProvinceScatterTip(provinceName, entry?.sprite)
  }

  hideProvinceScatterTip() {
    if (!this.provinceScatterTip) return
    this.provinceScatterTip.style.opacity = "0"
    this.provinceScatterTip.style.display = "none"
  }

  refreshProvinceScatterTip() {
    if (!this.provinceScatterHoverName) return
    const entry = this.provinceScatterSprites.find(s => s.province?.name === this.provinceScatterHoverName)
    this._renderProvinceScatterTip(this.provinceScatterHoverName, entry?.sprite)
  }

  _renderProvinceScatterTip(provinceName, sprite = null) {
    if (!this.provinceScatterTip) return
    const tab = this.currentTab || "vision"
    const tabField = this.tabFieldMap[tab] || this.tabFieldMap.vision
    const data = getProvinceTabData(provinceName, tab)
    const tabLabel = tabField.label

    this.provinceScatterTip.innerHTML = `
      <div style="font-size:14px;font-weight:700;color:#fff;margin-bottom:4px;letter-spacing:0.5px">${provinceName}</div>
      <div style="display:flex;justify-content:space-between;gap:12px">
        <span style="color:rgba(200,225,255,0.7)">${tabLabel}</span>
        <span style="font-family:DIN Alternate,sans-serif;font-weight:700;color:${data.color};text-shadow:0 0 6px ${data.color}80">${data.value.toFixed(1)}%</span>
      </div>
      <div style="display:flex;justify-content:space-between;gap:12px;margin-top:2px">
        <span style="color:rgba(200,225,255,0.7)">等级</span>
        <span style="font-weight:700;color:${data.color}">${data.level}</span>
      </div>
    `
    this.provinceScatterTip.style.display = "block"
    this.provinceScatterTip.style.opacity = "1"

    const screenPos = sprite ? this._getSpriteScreenPos(sprite) : null
    if (screenPos) {
      this.provinceScatterTip.style.left = `${screenPos.x}px`
      this.provinceScatterTip.style.top = `${screenPos.y}px`
      this.provinceScatterTip.style.transform = "translate(-50%, -130%)"
    } else {
      this.provinceScatterTip.style.left = "50%"
      this.provinceScatterTip.style.top = "50%"
      this.provinceScatterTip.style.transform = "translate(-50%, -50%)"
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
    let iconLabel1 = labelStyle03({ icon: labelIcon, center: [118.280637, 21.625178], width: "40px", height: "40px", reflect: true }, label3d, labelGroup)
    let iconLabel2 = labelStyle03({ icon: labelIcon, center: [106.280637, 25.625178], width: "20px", height: "20px", reflect: false }, label3d, labelGroup)
    otherLabel.push(mapFocusLabel, iconLabel1, iconLabel2)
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
    function labelStyle03(data, label3d, labelGroup) {
      let label = label3d.create("", `decoration-label ${data.reflect ? "reflect" : ""}`, false)
      const [projX, projY] = self.geoProjection(data.center)
      const [mapCenterX, mapCenterY] = self.geoProjection(self.geoProjectionCenter)
      const relX = projX - mapCenterX
      const relY = -(projY - mapCenterY)
      label.init(`<div class="other-label"><img class="label-icon" style="width:${data.width};height:${data.height}" src="${data.icon}">`, new Vector3(relX, relY, 3.2))
      label3d.setLabelStyle(label, 0.02, "x")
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
    if (this.provinceScatterTip?.parentNode) {
      this.provinceScatterTip.parentNode.removeChild(this.provinceScatterTip)
    }
  }
}
