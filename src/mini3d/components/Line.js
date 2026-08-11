import {
  LineBasicMaterial,
  Mesh,
  Group,
  LineLoop,
  Vector3,
  BufferGeometry,
  CatmullRomCurve3,
  TubeGeometry,
} from "three";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { transfromMapGeoJSON } from "@/mini3d";
import { geoMercator } from "d3-geo";

export class Line {
  constructor({}, config = {}) {
    this.config = Object.assign(
      {
        visibelProvince: "",
        geoProjectionCenter: [0, 0],
        geoProjectionScale: 120,
        position: new Vector3(0, 0, 0),
        data: "",
        material: new LineBasicMaterial({ color: 0xffffff }),
        type: "LineLoop",
        renderOrder: 1,
        tubeRadius: 0.2,
      },
      config
    );

    let mapData = transfromMapGeoJSON(this.config.data);
    let lineGroup = this.create(mapData);
    this.lineGroup = lineGroup;
    this.lineGroup.position.copy(this.config.position);
  }

  geoProjection(args) {
    return geoMercator()
      .center(this.config.geoProjectionCenter)
      .scale(this.config.geoProjectionScale)
      .translate([0, 0])(args);
  }

  // 标准化坐标数组：处理 [[[x,y]...]] 或 [[x,y]...] 或 [x,y] 等各种格式
  getPointArray(coords) {
    if (!coords) return null;
    // 如果 coords[0] 还是数组的数组，说明是 [[[x,y]...]] 结构
    if (Array.isArray(coords[0]) && Array.isArray(coords[0][0])) {
      return coords[0]; // 取第一层
    }
    // 如果 coords[0] 是 [x,y] 格式
    if (Array.isArray(coords[0]) && typeof coords[0][0] === "number") {
      return coords;
    }
    return null;
  }

  create(data) {
    const { type, visibelProvince } = this.config;
    let features = data.features || [];
    let lineGroup = new Group();

    for (let i = 0; i < features.length; i++) {
      const element = features[i];
      if (!element || !element.geometry || !element.geometry.coordinates) continue;

      let group = new Group();
      group.name = "meshLineGroup" + i;
      if (element.properties && element.properties.name === visibelProvince) {
        continue;
      }

      // 标准化坐标结构：将 MultiPolygon [[polygon1], [polygon2], ...] 中的每个 polygon
      // 都统一处理，确保 Polygon 和 MultiPolygon 都能正确渲染边界线
      const rawCoords = element.geometry.coordinates;
      const polygons = Array.isArray(rawCoords) && Array.isArray(rawCoords[0]) && Array.isArray(rawCoords[0][0])
        ? rawCoords  // MultiPolygon: [[ring1], [ring2], ...] 或 [[[[ring1]]], ...]
        : [rawCoords]; // Polygon: [[ring1]]

      polygons.forEach((polygonCoords) => {
        // polygonCoords 可能是 [[ring1], [ring2]] 或 [ring1]
        // 需要遍历每个 ring 并绘制
        const rings = Array.isArray(polygonCoords) && Array.isArray(polygonCoords[0]) && Array.isArray(polygonCoords[0][0])
          ? polygonCoords  // 多个环 [[ring1], [ring2]]
          : [polygonCoords]; // 单个环 [ring1]

        rings.forEach((ring) => {
          if (!ring || !Array.isArray(ring) || ring.length < 2) return;

          let line = null;

          if (type === "Line2") {
            const flatPoints = [];
            ring.forEach((item) => {
              if (!Array.isArray(item) || item.length < 2) return;
              const p = this.geoProjection(item);
              if (p && isFinite(p[0]) && isFinite(p[1])) {
                flatPoints.push(p[0], -p[1], 0);
              }
            });
            // 闭合线条：首尾相接
            if (flatPoints.length >= 6) {
              flatPoints.push(flatPoints[0], flatPoints[1], flatPoints[2]);
              line = this.createLine2(flatPoints);
            }
          } else if (type === "Line3") {
            const points3 = [];
            ring.forEach((item) => {
              if (!Array.isArray(item) || item.length < 2) return;
              const p = this.geoProjection(item);
              if (p && isFinite(p[0]) && isFinite(p[1])) {
                points3.push(new Vector3(p[0], -p[1], 0));
              }
            });
            if (points3.length >= 2) line = this.createLine3(points3);
          } else {
            const points3 = [];
            ring.forEach((item) => {
              if (!Array.isArray(item) || item.length < 2) return;
              const p = this.geoProjection(item);
              if (p && isFinite(p[0]) && isFinite(p[1])) {
                points3.push(new Vector3(p[0], -p[1], 0));
              }
            });
            if (points3.length >= 2) line = this.createLine(points3);
          }

          if (line) group.add(line);
        });
      });

      lineGroup.add(group);
    }
    return lineGroup;
  }

  createLine3(points) {
    // 过滤 NaN/无效点
    const validPoints = points.filter(
      (p) => p && isFinite(p.x) && isFinite(p.y) && isFinite(p.z)
    );
    if (validPoints.length < 2) return null;
    const { material, renderOrder } = this.config;
    const curve = new CatmullRomCurve3(validPoints);
    const tubeGeometry = new TubeGeometry(curve, 256, this.config.tubeRadius, 4, false);
    const line = new Mesh(tubeGeometry, material);
    line.name = "mapLine3";
    line.renderOrder = renderOrder;
    return line;
  }

  createLine2(points) {
    const { material, renderOrder } = this.config;
    const geometry = new LineGeometry();
    geometry.setPositions(points);
    let line = new Line2(geometry, material);
    line.name = "mapLine2";
    line.renderOrder = renderOrder;
    line.computeLineDistances();
    return line;
  }

  createLine(points) {
    const { material, renderOrder } = this.config;
    const geometry = new BufferGeometry();
    geometry.setFromPoints(points);
    let line = new LineLoop(geometry, material);
    line.renderOrder = renderOrder;
    line.name = "mapLine";
    return line;
  }

  setParent(parent) {
    parent.add(this.lineGroup);
  }
}
