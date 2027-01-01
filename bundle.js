"use strict";
// Optional single-file distribution. Use the same code as index.html.
const fs = require("node:fs");
const path = require("node:path");
const read = f => fs.readFileSync(path.join(__dirname, f), "utf8");
let html = read("index.html")
  .replace('<link rel="stylesheet" href="style.css">',()=>"<style>\n"+read("style.css")+"</style>");
for (const name of ["optimizer.js","app.js"]) {
  html = html.replace('<script src="'+name+'"></script>',()=>"<script>\n"+read(name)+"</script>");
}
fs.writeFileSync(path.join(__dirname,"Vin-Zakupki.html"),html+"\n<!--\n"+read("LICENSE")+"-->\n");
