import { build } from "esbuild";
import { spawnSync } from "node:child_process";
await build({entryPoints:["tests/account-migration.integration.ts"],bundle:true,platform:"node",format:"esm",packages:"external",outfile:"outputs/auth-cutover/account-migration.integration.mjs"});
const result=spawnSync(process.execPath,["--env-file=.env.local","outputs/auth-cutover/account-migration.integration.mjs"],{stdio:"inherit"});process.exitCode=result.status??1;
