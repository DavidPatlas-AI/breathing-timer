const fs=require('fs'),path=require('path'),assert=require('assert');
const projectPath='ios/App/App.xcodeproj/project.pbxproj';
function inspect(text){
 const value=key=>{const all=[...text.matchAll(new RegExp('\\b'+key+' = ([^;]+);','g'))].map(m=>m[1].trim());assert.ok(all.length,`Missing ${key}`);assert.equal(new Set(all).size,1,`Debug/Release disagree on ${key}`);return all[0]};
 return{version:value('MARKETING_VERSION'),build:value('CURRENT_PROJECT_VERSION'),bundleId:value('PRODUCT_BUNDLE_IDENTIFIER')};
}
function setRelease(root,version,build){
 assert.match(version,/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/,'Use a numeric version such as 0.1.0');
 assert.match(build,/^[1-9]\d{0,3}$/,'This workflow uses integer builds from 1 to 9999');
 const project=path.join(root,projectPath),text=fs.readFileSync(project,'utf8');inspect(text);
 const packageFile=path.join(root,'package.json'),lockFile=path.join(root,'package-lock.json');
 const pkg=JSON.parse(fs.readFileSync(packageFile,'utf8')),lock=JSON.parse(fs.readFileSync(lockFile,'utf8'));
 assert.ok(lock.packages?.[''],'Missing root lockfile metadata');
 const updated=text.replace(/\bMARKETING_VERSION = [^;]+;/g,`MARKETING_VERSION = ${version};`).replace(/\bCURRENT_PROJECT_VERSION = [^;]+;/g,`CURRENT_PROJECT_VERSION = ${build};`);
 pkg.version=version;lock.version=version;lock.packages[''].version=version;
 fs.writeFileSync(project,updated);fs.writeFileSync(packageFile,JSON.stringify(pkg,null,2)+'\n');fs.writeFileSync(lockFile,JSON.stringify(lock,null,2)+'\n');
 return inspect(updated);
}
if(require.main===module){try{
 const args=process.argv.slice(2);assert.ok(args.length===0||args.length===2,'Usage: node ios-version.cjs [0.1.0 2]');
 const result=args.length?setRelease(__dirname,...args):inspect(fs.readFileSync(path.join(__dirname,projectPath),'utf8'));
 console.log(`Version ${result.version} / Build ${result.build} / ${result.bundleId}`);
}catch(e){console.error(e.message);process.exitCode=1}}
module.exports={inspect,setRelease};
