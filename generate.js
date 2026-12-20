import fs from "fs";
import pages from "pages.config.js";

const template = fs.readFileSync(
  "templates/page.html",
  "utf8"
);

for (const [url, jsxfile] of pages) {
  const html = template.replace(
    "{{ENTRY}}",
    `/src/pages/${page}.jsx`
  );

  const output = `app/${page}.html`;

  fs.writeFileSync(output, html);

  console.log(`Generated ${output}`);
}