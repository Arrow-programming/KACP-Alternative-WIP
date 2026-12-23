/**
 * The HTML demo editor on the cover page.
 * @module preview/cover-editor
 */
/* global ace */
ace.config.set("basePath", "https://cdnjs.cloudflare.com/ajax/libs/ace/1.32.6/");

const editor = ace.edit("code-editor");
editor.setTheme("ace/theme/monokai");
editor.session.setMode("ace/mode/html");
editor.setOptions({
    fontSize: "15px",
    showPrintMargin: false,
    tabSize: 2,
    useSoftTabs: true,
    wrap: true,
});

editor.setValue(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <style>
    body {
      background: #000814;
      padding: 10px 20px;
    }
    h1 {
      color: gold;
    }
    p {
      color: #fff;
      line-height: 1.5;
    }
  </style>
</head>
<body>
  <h1>Hello, world!</h1>
  <p>This is a live preview</p>
</body>
</html>`, -1);

const previewFrame = document.getElementById("code-preview-frame");
/**
 * Shows the editor's HTML in a frame with scripts and remote resources blocked.
 * @function renderPreview
 * @memberof module:preview/cover-editor~
 */
const renderPreview = () => {
    const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:;">`;
    previewFrame.srcdoc = "<!DOCTYPE html>" + policy + editor.getValue();
};

renderPreview();
editor.session.on("change", renderPreview);
