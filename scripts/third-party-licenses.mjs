// Writes THIRD_PARTY_LICENSES.md (repo) and public/third-party-licenses.txt (served with the site).
import { writeFileSync } from "node:fs";
import { productionPackages, renderNotice } from "./lib/third-party-licenses.mjs";

const text = renderNotice(productionPackages());
writeFileSync("THIRD_PARTY_LICENSES.md", text);
writeFileSync("public/third-party-licenses.txt", text);
console.log("wrote THIRD_PARTY_LICENSES.md and public/third-party-licenses.txt");
