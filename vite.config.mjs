import crypto from "crypto";

// Shim for Node 22+
if (!crypto.hash) {
  crypto.hash = (algo, data) =>
    crypto.createHash(algo).update(data).digest("hex");
}



import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
   base: "./",
  plugins: [vue()],
  server: {
     watch: {
        ignored: ['**/.wwebjs_cache/**', '**/.wwebjs_auth/**']
    },
    port: 5173
  }
})
