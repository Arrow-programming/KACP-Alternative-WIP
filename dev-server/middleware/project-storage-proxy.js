import { createProxyMiddleware } from "http-proxy-middleware";

export default function addProjectStorageProxy(app) {
  const storageTarget = "https://storage.64-130-34-143.sslip.io";
  
  app.use("/__project-storage", createProxyMiddleware({
    target: storageTarget,
    changeOrigin: true,
    pathRewrite: { "^/__project-storage": "" },
    on: { proxyReq: proxyReq => proxyReq.removeHeader("origin") }
  }));
  
  app.use("/__s3-upload", createProxyMiddleware({
    target: storageTarget,
    changeOrigin: true,
    pathRewrite: { "^/__s3-upload": "" },
    on: { proxyReq: proxyReq => proxyReq.removeHeader("origin") }
  }));
}