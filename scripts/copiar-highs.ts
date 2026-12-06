import fs from "node:fs";

fs.mkdirSync("public", { recursive: true });
fs.copyFileSync("node_modules/highs/build/highs.wasm", "public/highs.wasm");
console.log("highs.wasm copiado a public/highs.wasm");
