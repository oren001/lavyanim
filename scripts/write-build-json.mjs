import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const sha = process.env.NEXT_PUBLIC_BUILD_SHA || "dev";
const outDir = join(process.cwd(), "out");
mkdirSync(outDir, { recursive: true });
const payload = JSON.stringify({ sha, builtAt: new Date().toISOString() });
writeFileSync(join(outDir, "build.json"), payload);
console.log(`wrote out/build.json -> ${payload}`);
