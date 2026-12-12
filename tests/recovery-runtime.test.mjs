import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {publishedTools,protocolVersions} from '../src/lib/mcp/catalog.ts';
test('private fallback configuration loads without replacing authoritative values or accepting masks',()=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'simlab-env-test-'));
 try{fs.writeFileSync(path.join(directory,'.env.credentials.local'),'SIMLAB_TEST_CUSTOM=private-test-value\nSIMLAB_TEST_EXISTING=wrong-replacement\n');fs.writeFileSync(path.join(directory,'.env.sportsapipro.local'),'SIMLAB_TEST_MASK=[SENSITIVE]\n');const moduleUrl=new URL('../scripts/local-runtime-env.mjs',import.meta.url).href;
  const program=`const {loadLocalRuntimeEnv}=await import(${JSON.stringify(moduleUrl)});loadLocalRuntimeEnv(${JSON.stringify(directory)});console.log(JSON.stringify({custom:process.env.SIMLAB_TEST_CUSTOM,existing:process.env.SIMLAB_TEST_EXISTING,mask:process.env.SIMLAB_TEST_MASK??null}));`;
  const result=JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',program],{encoding:'utf8',env:{...process.env,SIMLAB_TEST_EXISTING:'authoritative-test-value'}}));assert.equal(result.custom,'private-test-value');assert.equal(result.existing,'authoritative-test-value');assert.equal(result.mask,null);
 }finally{const target=fs.realpathSync(directory);if(path.dirname(target)!==fs.realpathSync(os.tmpdir())||!path.basename(target).startsWith('simlab-env-test-'))throw Error('Unexpected fixture cleanup target.');fs.rmSync(target,{recursive:true});}
});
test('central MCP publishes only bounded read capabilities and supported protocol versions',()=>{
 assert.equal(new Set(publishedTools.map(t=>t.name)).size,14);assert.ok(protocolVersions.includes('2025-11-25'));
 assert.ok(publishedTools.every(t=>t.annotations.readOnlyHint&&t.annotations.destructiveHint===false&&t.inputSchema.additionalProperties===false));
 assert.ok(publishedTools.every(t=>!/(?:place|wager|purchase|delete|revoke|publish|execute|evaluate_gcm|write)/.test(t.name)));
 assert.ok(publishedTools.some(t=>t.name==='get_provider_health'));assert.ok(publishedTools.some(t=>t.name==='get_green_check'));
});
