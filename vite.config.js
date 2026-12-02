import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' 는 어떤 주소(경로)에서도 동작합니다.
export default defineConfig({
  plugins: [react()],
  base: './',
})
