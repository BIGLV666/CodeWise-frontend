import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import path from 'path'
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'

// 默认使用本地网关。只有显式选择联调预览时才连接项目线上环境。
const gateway = process.env.CODEWISE_LIVE_PREVIEW === '1'
  ? 'https://oj.biglv.asia'
  : 'http://localhost:8082'

export default defineConfig({
  plugins: [
    vue(),
    AutoImport({
      resolvers: [ElementPlusResolver({
        importStyle: 'css',
      })],
    }),
    Components({
      resolvers: [ElementPlusResolver({
        importStyle: 'css',
      })],
    }),
  ],
  // ✅ define 放在 plugins 外面，和 resolve 同级
  define: {
    global: 'window',      // 修复 global is not defined
    'process.env': {},     // 修复其他 Node.js 变量
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      // ✅ 强制使用浏览器版本
      'sockjs-client': 'sockjs-client/dist/sockjs.min.js',
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/agentapi': process.env.CODEWISE_LIVE_PREVIEW === '1'
        ? { target: gateway, changeOrigin: true }
        : { target: 'http://localhost:8000', changeOrigin: true, rewrite: path => path.replace(/^\/agentapi/, '') },
      '/api': {
        target: gateway,
        changeOrigin: true,
        // rewrite: (path) => path.replace(/^\/api/, '')
      },
      '/websocket': { target: gateway, ws: true, changeOrigin: true },
      '/uploads': {
        target: gateway,
        changeOrigin: true,
      }
    }
  }
})
