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
app.use(router).mount("#app")
