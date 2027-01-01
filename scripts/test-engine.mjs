import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";

const files = ["first-schedule", "sleep-pipeline", "todo-sessions", "planner-colors", "life-burden", "planner-time-edit", "supplement-live", "month-touch-range", "auth-transition", "engine", "planner", "planner-history", "state-api", "onboarding", "chapter-scroll", "nutrition", "nutrition-ui", "schedule-nutrition", "planner-progress", "planner-placement", "planner-todos", "growth", "activities", "sleep", "pet", "pet-care", "pet-planner", "recommendations", "routine-evidence", "media", "routine-ml", "supplement-journal", "supplement-lookup-failure", "ux-refresh", "desk-today", "time-growth"];
await fs.mkdir("outputs/tests", { recursive: true });
await build({ entryPoints: files.map(name => `tests/${name}.test.${["first-schedule","onboarding","nutrition-ui","schedule-nutrition","planner-todos","growth","activities","pet","pet-planner","media","supplement-journal","ux-refresh","desk-today"].includes(name) ? "tsx" : "ts"}`), bundle: true, jsx: "automatic", external: ["react", "react-dom", "react-dom/server", "lucide-react"], platform: "node", format: "esm", outdir: "outputs/tests", outExtension: { ".js": ".mjs" } });
const result = spawnSync(process.execPath, ["--test", ...files.map(name => `outputs/tests/${name}.test.mjs`)], { stdio: "inherit" });
process.exitCode = result.status ?? 1;
