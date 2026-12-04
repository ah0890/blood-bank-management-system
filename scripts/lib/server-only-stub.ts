/**
 * Lets CLI scripts reuse the server services: `server-only` throws outside a React Server
 * environment, so it is replaced with an empty module in the require cache. Import this FIRST.
 */
import { createRequire } from "node:module";
import path from "node:path";

const req = createRequire(path.join(process.cwd(), "package.json"));
const resolved = req.resolve("server-only");
req.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports: {} } as unknown as NodeJS.Module;
