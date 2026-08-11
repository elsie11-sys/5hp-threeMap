import {
  Mesh,
  Vector2,
  Vector3,
  Color,
  Group,
  Object3D,
  BufferAttribute,
  RepeatWrapping,
  Shape,
  Path,
  ExtrudeGeometry,
  MeshBasicMaterial,
  DoubleSide,
  MeshLambertMaterial,
  AdditiveBlending,
  MultiplyBlending,
  MeshStandardMaterial,
} from "three"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import { transfromMapGeoJSON } from "@/mini3d"
import { geoMercator } from "d3-geo"
export class ExtrudeMap {
  constructor({ assets, time }, config = {}) {
    this.mapGroup = new Group()
    this.assets = assets
    this.time = time
    this.coordinates = []
    this.config = Object.assign(
      {
        position: new Vector3(0, 0, 0),
        geoProjectionCenter: new Vector2(0, 0),
        geoProjectionScale: 120,
        data: "",
        renderOrder: 1,
        topFaceMaterial: new MeshBasicMaterial({
          color: 0x18263b,
          transparent: true,
          opacity: 1,
        }),
        sideMaterial: new MeshBasicMaterial({
          color: 0x07152b,
          transparent: true,
          opacity: 1,
        }),
        depth: 0.1,
        mergePolygons: false, // 默认不合并，仅市级地图需要合并区县 polygon
      },
      config
    )
    this.mapGroup.position.copy(this.config.position)

    let mapData = transfromMapGeoJSON(this.config.data)
    this.create(mapData)
  }
  geoProjection(args) {
    return geoMercator()
      .center(this.config.geoProjectionCenter)
      .scale(this.config.geoProjectionScale)
      .translate([0, 0])(args)
  }
  create(mapData) {
    mapData.features.forEach((feature) => {
      const group = new Object3D()

      let { name, center = [], centroid = [] } = feature.properties
      this.coordinates.push({ name, center, centroid })

      const extrudeSettings = {
        depth: this.config.depth,
        bevelEnabled: true,
        bevelSegments: 1,
        bevelThickness: 0.1,
      }
      // Three.js ExtrudeGeometry: group0=sides, group1=top/bottom
      let materials = [this.config.topFaceMaterial, this.config.sideMaterial]

      // ✅ 关键修复：原代码假设所有 feature 都是 MultiPolygon，导致 Polygon 类型（如内蒙古）
      //   的外环被错误地当作"子多边形数组"，每个点被当 ring 处理（length=2 < 3）被过滤掉，
      //   整个 feature 静默失败 → 渲染成 2D。
      //
      // 关键观察：transfromMapGeoJSON() 已经把 Polygon 类型转成了伪 MultiPolygon 结构
      //   - 原 Polygon:  coordinates = [outerRing, hole1, ...]   （1 个 sub-polygon = ring 数组）
      //   - 转后:        coordinates = [[outerRing, hole1, ...]]  （等同 1 个 sub-polygon 的 MultiPolygon）
      //   - 原 MultiPolygon: coordinates = [[outerRing,...], [outerRing,...], ...]
      //   所以无论 Polygon 还是 MultiPolygon，coordinates 都可以直接当作
      //   "subPolys 数组"使用，每个元素是一个 polygon (即 [outerRing, hole1, ...])。
      //
      // 同时把每个子多边形视为独立块（用户提示的拆分子多边形思路，兜底避免某子多边形挤出失败导致整个 feature 失败）

      // 统一处理: coordinates 直接当作 subPolys
      let subPolys = [] // 每个元素是一个 polygon: [outerRing, hole1, ...]
      if (Array.isArray(feature.geometry?.coordinates)) {
        subPolys = feature.geometry.coordinates.filter(
          (p) => Array.isArray(p) && p.length > 0
        )
      }

      // ✅ 兜底: 把单 feature 的 MultiPolygon 拆成多个独立块(子多边形)各自挤出，
      //   这样单个子多边形挤出失败不会让整个 feature 失败
      const allGeometries = []
      subPolys.forEach((polygonRings) => {
        // polygonRings = [outerRing, hole1, hole2, ...]
        if (!Array.isArray(polygonRings) || polygonRings.length === 0) return
        const outerRing = polygonRings[0]
        if (!Array.isArray(outerRing) || outerRing.length < 3) return

        const shape = new Shape()
        let started = false
        for (let i = 0; i < outerRing.length; i++) {
          const pt = outerRing[i]
          if (!Array.isArray(pt) || pt.length < 2) continue
          if (!isFinite(pt[0]) || !isFinite(pt[1])) continue
          const projected = this.geoProjection(pt)
          if (!projected || !isFinite(projected[0]) || !isFinite(projected[1])) continue
          const x = projected[0]
          const y = projected[1]
          if (!started) {
            shape.moveTo(x, -y)
            started = true
          } else {
            shape.lineTo(x, -y)
          }
        }
        if (!started) return

        // 处理 holes（外环之后的子环）
        for (let h = 1; h < polygonRings.length; h++) {
          const holeRing = polygonRings[h]
          if (!Array.isArray(holeRing) || holeRing.length < 3) continue
          const path = new Path()
          let holeStarted = false
          for (let i = 0; i < holeRing.length; i++) {
            const pt = holeRing[i]
            if (!Array.isArray(pt) || pt.length < 2) continue
            if (!isFinite(pt[0]) || !isFinite(pt[1])) continue
            const projected = this.geoProjection(pt)
            if (!projected || !isFinite(projected[0]) || !isFinite(projected[1])) continue
            if (!holeStarted) {
              path.moveTo(projected[0], -projected[1])
              holeStarted = true
            } else {
              path.lineTo(projected[0], -projected[1])
            }
          }
          if (holeStarted) shape.holes.push(path)
        }

        try {
          const geometry = new ExtrudeGeometry(shape, extrudeSettings)
          allGeometries.push(geometry)
        } catch (e) {
          // 单个子多边形挤出失败不影响其它
        }
      })

      if (allGeometries.length === 0) {
        this.mapGroup.add(group)
        return
      }

      if (this.config.mergePolygons && allGeometries.length > 1) {
        // 合并模式: 尝试 mergeGeometries
        try {
          const merged = mergeGeometries(allGeometries, false)
          if (merged) {
            const mesh = new Mesh(merged, materials)
            group.add(mesh)
          } else {
            allGeometries.forEach((g) => {
              const mesh = new Mesh(g, materials)
              group.add(mesh)
            })
          }
        } catch (e) {
          allGeometries.forEach((g) => {
            const mesh = new Mesh(g, materials)
            group.add(mesh)
          })
        }
      } else {
        // 非合并模式: 每个子多边形独立 mesh
        allGeometries.forEach((g) => {
          const mesh = new Mesh(g, materials)
          group.add(mesh)
        })
      }
      this.mapGroup.add(group)
    })
  }

  getCoordinates() {
    return this.coordinates
  }
  setParent(parent) {
    parent.add(this.mapGroup)
  }
}
