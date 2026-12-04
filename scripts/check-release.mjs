import {execFileSync} from 'node:child_process';
import {readFile,lstat} from 'node:fs/promises';
const files=[...new Set(execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{encoding:'utf8'}).split('\0').filter(Boolean))];
const berkshireSource = new Set(['README.md', 'frontend/case.js', 'frontend/holdings-map.css', 'frontend/index.html']);
for(const file of files){
 let stat;try{stat=await lstat(file);}catch(e){if(e.code==='ENOENT')continue;throw e;}
 if(!stat.isFile()||stat.isSymbolicLink())throw Error('Unsupported source: '+file);
 if(file.startsWith('cases/kol-opinion-map/') && (file!=='cases/kol-opinion-map/.gitkeep'||stat.size!==0))throw Error('Only the empty community case placeholder may be committed: '+file);
 const prefix='cases/berkshire-13f/';
 if(file.startsWith(prefix) && !berkshireSource.has(file.slice(prefix.length)))throw Error('Unexpected Berkshire release file: '+file);
 if(/\.(?:csv|tsv|jsonl|ndjson|parquet|feather|arrow|xlsx?|sqlite3?|duckdb|db|zip|tgz|tar|tar\.gz|7z)$/i.test(file))throw Error('Data file or archive selected: '+file);
 if(file.startsWith('cases/vix/')&&file!=='cases/vix/README.md')throw Error('VIX source is not selected for this release: '+file);
 if(/(^|\/)(node_modules|dist|\.local|\.wrangler|private|releases|\.openai)(\/|$)/.test(file))throw Error('Runtime file selected: '+file);
 if(/(^|\/)(\.env(?:\..*)?|\.dev\.vars(?:\..*)?|[^/]+\.(key|pem|log))$/.test(file)&&!file.endsWith('.env.example')&&!file.endsWith('.dev.vars.example'))throw Error('Environment file selected: '+file);
 if(/\.(png|jpg|jpeg|webp)$/.test(file))continue;
 const text=await readFile(file,'utf8');
 if(file.startsWith(prefix) && /data:[^'"]*;base64,|<script[^>]*type=["']application\/json|sourceMappingURL|-----BEGIN|(?:localhost|127\.0\.0\.1):\d+|\b(?:19|20)\d{2}(?:-\d{2}-\d{2}|Q[1-4])\b/i.test(text))throw Error('Unexpected embedded data or local reference: '+file);
 if(/ftshare_sk_[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{50,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(text))throw Error('Credential selected: '+file);
 if(/\/Users\/[a-zA-Z0-9][^\s"']*|\/var\/folders\//.test(text))throw Error('Machine path selected: '+file);
}
console.log('Source boundary checked: '+files.length+' candidate files; VIX product entry only.');
