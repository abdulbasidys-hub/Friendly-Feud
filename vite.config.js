import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({plugins:[react()],server:{fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/*firebase-adminsdk*.json','**/*service-account*.json','**/operator-config.json','**/player-access.json']},proxy:{'/api':{target:'http://127.0.0.1:3001',changeOrigin:false}}},build:{rollupOptions:{output:{manualChunks:{react:['react','react-dom']}}}}});
