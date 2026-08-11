import {
  Mesh,
  Vector2,
  Color,
  Group,
  Object3D,
  BufferAttribute,
  Shape,
  ExtrudeGeometry,
  MeshBasicMaterial,
  DoubleSide,
  ShapeGeometry,
  Vector3,
} from "three"
import { transfromMapGeoJSON, getBoundBox } from "@/mini3d"
import { geoMercator } from "d3-geo"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils"
export class BaseMap {
  constructor({}, config = {}) {
    this.mapGroup = new Group()
    this.coordinates = []
    this.config = Object.assign(
      {
        position: new Vector3(0, 0, 0),
        geoProjectionCenter: new Vector2(0, 0),
        geoProjectionScale: 120,
        data: "",
        renderOrder: 1,
        merge: false,
        material: new MeshBasicMaterial({
          color: 0x18263b,
          transparent: true,
          opacity: 1,
        }),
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
    let { merge } = this.config
    let shapes = []
    mapData.features.forEach((feature) => {
      const group = new Object3D()

      let { name, center = [], centroid = [] } = feature.properties
      this.coordinates.push({ name, center, centroid })
      group.userData.name = name
      feature.geometry.coordinates.forEach((multiPolygon) => {
        multiPolygon.forEach((polygon) => {
          if (!Array.isArray(polygon) || polygon.length < 3) return
          const shape = new Shape()
          let started = false
          for (let i = 0; i < polygon.length; i++) {
            const pt = polygon[i]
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
          if (!started) return // 没有有效点

          let geometry
          try {
            geometry = new ShapeGeometry(shape)
          } catch (e) {
            return
          }
          if (merge) {
            shapes.push(geometry)
          } else {
            const mesh = new Mesh(geometry, this.config.material)
            mesh.renderOrder = this.config.renderOrder
            mesh.userData.name = name
            group.add(mesh)
          }
        })
      })
      if (!merge) {
        this.mapGroup.add(group)
      }
    })
    if (merge) {
      let geometry = mergeGeometries(shapes)
      const mesh = new Mesh(geometry, this.config.material)
      mesh.renderOrder = this.config.renderOrder
      this.mapGroup.add(mesh)
    }
  }

  getCoordinates() {
    return this.coordinates
  }
  setParent(parent) {
    parent.add(this.mapGroup)
  }
}
