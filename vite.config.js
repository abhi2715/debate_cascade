import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    // Proxy all /api/* calls to the Express backend on :3001
    // This is how Groq key stays safe — it never touches the browser
    proxy: {
      "/api": {
        target: `http://127.0.0.1:${process.env.API_PORT || 3001}`,
        changeOrigin: true,
      },
    },
  },
});
