
import { defineConfig, loadEnv } from "vite";
import vue from "@vitejs/plugin-vue";
import { OUTPUT_DIR } from './build/constant';
import path from "path";

function resolve(url) {
  return path.resolve(__dirname, url);
}

// https://vitejs.dev/config/
export default ({ mode }) => {
  // 获取环境变量
  const env = loadEnv(mode, process.cwd());
  return defineConfig({
    base: './', //env.VITE_APP_BASE_URL, // 动态改变base值
    assetsInclude: [
      "**/*.glb",
      "**/*.gltf",
      "**/*.fbx",
      "**/*.hdr",
      "**/*.json",
      "**/*.mp4",
      "**/*.mov",
    ],
    resolve: {
      alias: {
        "@": resolve("./src"),
        "~@": resolve("./src"),
      },
      // 省略文件后缀
      extensions: [".mjs", ".js", ".jsx", ".json"],
    },
    // ✅ 优化1：dev server 稳定性配置
    server: {
      port: 5176,
      host: true,
      // 关掉错误遮罩层：单个资源报错不再全屏挡住页面（仅 dev 生效）
      hmr: { overlay: false },
      // 允许访问工作区之外的静态资源（如外链/盘符路径），减少 403/500 偶发问题
      fs: { strict: false },
    },
    // ✅ 优化2：大 JSON 稳定性配置
    // stringify:true 时，JSON 以 JSON.parse("...") 形式注入模块，
    // 绕开逐 token 解析，10MB 级 GeoJSON 更稳、更快
    json: {
      stringify: true,
    },
    // ✅ 优化3：依赖预构建调优，避免大文件/特殊包被重复预构建拖慢启动
    optimizeDeps: {
      // 如启动时仍偶发预构建报错，可把出问题的包名加入 exclude
      exclude: [],
      esbuildOptions: {
        // 预构建也允许解析 .json 结尾的导入
        resolveExtensions: [".mjs", ".js", ".jsx", ".json"],
      },
    },
    // ✅ 修复：Sass legacy-js-api / @import 已废弃。
    //    项目用的是 sass（Dart Sass）而非 sass-embedded，所以用 'modern' 而不是 'modern-compiler'。
    //    silenceDeprecations 用于抑制当前项目大量遗留的 @import 警告（业务层 @use 迁移是另一个工作量）
    css: {
      preprocessorOptions: {
        scss: {
          api: 'modern',
          silenceDeprecations: ['legacy-js-api', 'import', 'global-builtin', 'color-functions', 'slash-div'],
        },
      },
    },
    build: {
      minify: 'esbuild',
      target: 'es2015',
      cssTarget: 'chrome80',
      outDir: OUTPUT_DIR,
      // Turning off brotliSize display can slightly reduce packaging time
      reportCompressedSize: false,
      chunkSizeWarningLimit: 2000,
      rollupOptions: {
        // 参考：https://blog.cinob.cn/archives/393
        output: {
          // ✅ TimeStamp 改用函数式命名，每次 build 调用一次，
          // 避免在模块顶层 const 求值（dev 下也求值，会引发不必要抖动）
          // 入口文件名
          entryFileNames: () => `assets/[name]-${Date.now()}.js`,
          // 块文件名
          chunkFileNames: () => `assets/[name]-[hash]-${Date.now()}.js`,
          // 资源文件名 css 图片等等
          assetFileNames: () => `assets/[name]-[hash]-balabala-${Date.now()}.[ext]`,
        }
      }
    },
    envDir: 'env',
    plugins: [vue()],
  });
};
