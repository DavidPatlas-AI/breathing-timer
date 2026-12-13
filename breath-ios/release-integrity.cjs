// Verify the extracted delivery before npm ci changes generated native files.
const fs=require('fs'),path=require('path'),crypto=require('crypto');
process.chdir(__dirname);
const manifest='transfer-manifest.json';
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
if(process.argv.includes('--write')){
 const files={};
 function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
  if(e.name.startsWith('.')||['node_modules','build-check',manifest].includes(e.name))continue;
  const file=path.posix.join(dir,e.name);if(e.isDirectory())walk(file);else if(e.isFile())files[file]=hash(file);
 }}walk('.');
 fs.writeFileSync(manifest,JSON.stringify({format:1,files},null,2)+'\n');
 console.log(`Recorded ${Object.keys(files).length} delivery files.`);
}else{
 const data=JSON.parse(fs.readFileSync(manifest,'utf8'));let failed=false;
 for(const [file,expected] of Object.entries(data.files)){
  if(path.isAbsolute(file)||file.split('/').includes('..'))throw Error('Invalid manifest path');
  if(!fs.existsSync(file)||hash(file)!==expected){console.error('Missing or changed delivery file: '+file);failed=true;}
 }
 if(failed)process.exit(1);
 console.log(`PASS: ${Object.keys(data.files).length} delivery files match SHA-256 manifest.`);
}
