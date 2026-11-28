import { defineConfig } from 'vite';
import { createDevApiMiddleware } from './src/server/dev.ts';

export default defineConfig({
  server:{host:'0.0.0.0',allowedHosts:['terminal.local'],watch:{ignored:['**/outputs/**']}},
  plugins:[{
    name:'boardgems-local-rooms',
    configureServer(server){
      const api=createDevApiMiddleware();
      server.middlewares.use(api);
      server.httpServer?.once('close',()=>api.close());
    },
  }],
  build:{target:'es2022'},
});
