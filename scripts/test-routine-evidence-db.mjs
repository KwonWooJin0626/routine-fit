import {build} from 'esbuild';
import {spawnSync} from 'node:child_process';
await build({entryPoints:['tests/routine-evidence-db.integration.ts'],bundle:true,platform:'node',format:'esm',packages:'external',outfile:'outputs/routine-evidence-db.integration.mjs',plugins:[{name:'server-only-integration',setup(b){b.onResolve({filter:/^server-only$/},()=>({path:'server-only',namespace:'empty-marker'}));b.onLoad({filter:/.*/,namespace:'empty-marker'},()=>({contents:'',loader:'js'}));}}]});
const result=spawnSync(process.execPath,['--env-file=.env.local','outputs/routine-evidence-db.integration.mjs'],{stdio:'inherit'});process.exitCode=result.status??1;
