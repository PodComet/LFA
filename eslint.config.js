const js=require('@eslint/js');
const fs=require('fs'),path=require('path');
const sources=fs.readdirSync(path.join(__dirname,'site-src')).filter(f=>f.endsWith('.js')).map(f=>fs.readFileSync(path.join(__dirname,'site-src',f),'utf8')).join('\n');
// These scripts are concatenated into one browser scope; inline handlers also call them.
const appNames=[...sources.matchAll(/^(?:async\s+)?function\s+(\w+)|^(?:const|let|var)\s+(\w+)/gm)].map(m=>m[1]||m[2]);
const globals=names=>Object.fromEntries(names.split(/\s+/).map(n=>[n,'readonly']));
module.exports=[
  {ignores:['node_modules/**','site/**','engine/**','scripts/archive/**','tests/fixtures/**','data/**','data.bak-*/**']},
  js.configs.recommended,
  {languageOptions:{ecmaVersion:'latest',sourceType:'commonjs',globals:globals('require module exports __dirname __filename process Buffer console setTimeout clearTimeout setInterval clearInterval setImmediate fetch URL URLSearchParams AbortController AbortSignal structuredClone performance TextDecoder TextEncoder')},rules:{'no-unused-vars':['error',{args:'none',caughtErrors:'none'}]}},
  {files:['site-src/*.js'],languageOptions:{sourceType:'script',globals:{...globals('window document location navigator localStorage alert confirm prompt requestAnimationFrame cancelAnimationFrame MutationObserver queueMicrotask Blob LEAGUE HISTORY CONFIG PREFS HOF FACES KITS drawReplay URL HTMLInputElement matchMedia history'),...Object.fromEntries(appNames.map(n=>[n,'writable']))}},rules:{'no-redeclare':['error',{builtinGlobals:false}],'no-unused-vars':['error',{args:'none',caughtErrors:'none',varsIgnorePattern:'^(?:'+appNames.join('|')+')$'}]}},
  {files:['.claude/**/*.mjs'],languageOptions:{sourceType:'module'}}
];
