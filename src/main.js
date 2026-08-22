import { createApp } from "vue"
import router from "./router"
import App from "./App.vue"
import Antd from "ant-design-vue"
import "ant-design-vue/dist/reset.css"
import "normalize.css"
import "./style.css"
import "./assets/style/region-map.scss"
let app = createApp(App)
app.use(Antd)

/**
 * ✅ 全局指令 v-select-title
 *    给 a-select 的选中项(`.ant-select-selection-item`)同步 title 属性
 *    解决"下拉里能看到完整名,但选中后被截断时无法看全名"的问题
 *    用法: <a-select v-select-title="selectedLabel" v-model:value="..." />
 *    - selectedLabel 应该是当前 v-model 对应的 option 名称(从 options 数组中查)
 *    - 兼容 a-select / a-select-option / a-tree-select / a-cascader
 */
app.directive("select-title", {
  mounted(el, binding) {
    setSelectionTitle(el, binding.value)
  },
  updated(el, binding) {
    setSelectionTitle(el, binding.value)
  },
})

function setSelectionTitle(el, title) {
  if (!el) return
  const text = title == null ? "" : String(title)
  // a-select 渲染后,选中项 DOM 在这里
  const item = el.querySelector(".ant-select-selection-item")
  if (item) {
    item.setAttribute("title", text)
  }
  // 兼容 a-tree-select / a-cascader 选中内容
  el.querySelectorAll(".ant-select-selection-item, .ant-cascader-picker-label").forEach((n) => {
    n.setAttribute("title", text)
  })
}

app.use(router).mount("#app")
