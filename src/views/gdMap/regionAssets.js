import { Resource } from "@/mini3d"
import pathLine3 from "@/assets/texture/pathLine3.png"
import side from "@/assets/texture/side.png"
import ocean from "@/assets/texture/ocean-bg.png"
import chinaBlurLine from "@/assets/texture/chinaBlurLine.png"
import guangquan1 from "@/assets/texture/guangquan01.png"
import guangquan2 from "@/assets/texture/guangquan02.png"
import huiguang from "@/assets/texture/huiguang.png"
import point from "@/assets/texture/point1.png"
import arrow from "@/assets/texture/arrow.png"
import worldDark from "@/assets/texture/world-dark.png"
import rotationBorder1 from "@/assets/texture/rotationBorder1.png"
import rotationBorder2 from "@/assets/texture/rotationBorder2.png"
import mapFlyline from "@/assets/texture/flyline6.png"
import focusArrowsTexture from "@/assets/texture/focus/focus_arrows.png"
import focusBarTexture from "@/assets/texture/focus/focus_bar.png"
import focusBgTexture from "@/assets/texture/focus/focus_bg.png"
import focusMidQuanTexture from "@/assets/texture/focus/focus_mid_quan.png"
import focusMoveBgTexture from "@/assets/texture/focus/focus_move_bg.png"

export class RegionAssets {
  constructor() {
    this.init()
  }
  init() {
    this.instance = new Resource()
    let assets = [
      { type: "Texture", name: "pathLine3", path: pathLine3 },
      { type: "Texture", name: "side", path: side },
      { type: "Texture", name: "ocean", path: ocean },
      { type: "Texture", name: "chinaBlurLine", path: chinaBlurLine },
      { type: "Texture", name: "guangquan1", path: guangquan1 },
      { type: "Texture", name: "guangquan2", path: guangquan2 },
      { type: "Texture", name: "huiguang", path: huiguang },
      { type: "Texture", name: "point", path: point },
      { type: "Texture", name: "arrow", path: arrow },
      { type: "Texture", name: "worldLine", path: chinaBlurLine },
      { type: "Texture", name: "worldDark", path: worldDark },
      { type: "Texture", name: "rotationBorder1", path: rotationBorder1 },
      { type: "Texture", name: "rotationBorder2", path: rotationBorder2 },
      { type: "Texture", name: "mapFlyline", path: mapFlyline },
      // focus
      { type: "Texture", name: "focusArrows", path: focusArrowsTexture },
      { type: "Texture", name: "focusBar", path: focusBarTexture },
      { type: "Texture", name: "focusBg", path: focusBgTexture },
      { type: "Texture", name: "focusMidQuan", path: focusMidQuanTexture },
      { type: "Texture", name: "focusMoveBg", path: focusMoveBgTexture },
    ]
    this.instance.loadAll(assets)
  }
}
