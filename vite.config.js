import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    include: ['cornerstone-core', 'dicom-parser', 'cornerstone-wado-image-loader'],
  },
  build: {
    chunkSizeWarningLimit: 2000,
  },
})
