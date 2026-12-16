export default function SandboxPreview({ html, css, js }: { html: string; css: string; js: string }) {
  const doc = `<!doctype html><html><head><style>${css}</style></head>
<body>${html}<script>${js}<\/script></body></html>`
  return (
    <iframe
      title="preview"
      sandbox="allow-scripts"
      srcDoc={doc}
      style={{ width: '100%', height: '100%', border: 0, background: '#fff' }}
    />
  )
}