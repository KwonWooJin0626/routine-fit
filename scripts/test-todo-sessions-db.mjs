import {build} from 'esbuild';
import {spawnSync} from 'node:child_process';
await build({entryPoints:['tests/todo-sessions-db.integration.ts'],bundle:true,platform:'node',format:'esm',packages:'external',outfile:'outputs/todo-sessions-db.integration.mjs',plugins:[{name:'server-only-integration',setup(b){b.onResolve({filter:/^server-only$/},()=>({path:'server-only',namespace:'empty-marker'}));b.onLoad({filter:/.*/,namespace:'empty-marker'},()=>({contents:'',loader:'js'}));}}]});
const r=spawnSync(process.execPath,['--env-file=.env.local','outputs/todo-sessions-db.integration.mjs'],{stdio:'inherit'});process.exitCode=r.status??1;
