import { createRouter, createWebHashHistory } from "vue-router"

const gdMap = () => import("@/views/gdMap/index.vue")
const province = () => import("@/views/province/index.vue")
const city = () => import("@/views/city/index.vue")
const district = () => import("@/views/district/index.vue")
const school = () => import("@/views/school/index.vue")

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: "/",
      redirect: "/gdMap",
    },
    {
      path: "/gdMap",
      component: gdMap,
    },
    // 省级看板：/province/:provinceCode
    {
      path: "/province/:provinceCode",
      component: province,
    },
    // 市级看板：/city/:provinceCode/:cityCode
    {
      path: "/city/:provinceCode/:cityCode",
      component: city,
    },
    // 县区级看板：/district/:provinceCode/:cityCode/:districtCode
    {
      path: "/district/:provinceCode/:cityCode/:districtCode",
      component: district,
    },
    // 学校看板：/school/:provinceCode/:cityCode/:districtCode/:schoolId
    {
      path: "/school/:provinceCode/:cityCode/:districtCode/:schoolId",
      component: school,
    },
    {
      path: "/:pathMatch(.*)",
      redirect: "/",
    },
  ],
})

export default router
