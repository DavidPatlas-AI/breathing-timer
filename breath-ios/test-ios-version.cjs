const fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert'),{inspect,setRelease}=require('./ios-version.cjs');
const root=path.resolve(os.tmpdir()),dir=fs.mkdtempSync(path.join(root,'breath-version-test-'));
try{
 const project=path.join(dir,'ios/App/App.xcodeproj/project.pbxproj');fs.mkdirSync(path.dirname(project),{recursive:true});
 const original=fs.readFileSync('ios/App/App.xcodeproj/project.pbxproj','utf8');fs.writeFileSync(project,original);
 fs.writeFileSync(path.join(dir,'package.json'),JSON.stringify({version:'0.1.0'}));
 fs.writeFileSync(path.join(dir,'package-lock.json'),JSON.stringify({version:'0.1.0',packages:{'':{version:'0.1.0'}}}));
 for(const args of [['1.bad.0','2'],['1.0.0','0'],['1.0.0','2;bad']])assert.throws(()=>setRelease(dir,...args));
 assert.equal(fs.readFileSync(project,'utf8'),original);
 const result=setRelease(dir,'0.2.0','12');assert.equal(result.version,'0.2.0');assert.equal(result.build,'12');
 assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'package-lock.json'))).packages[''].version,'0.2.0');
 assert.throws(()=>inspect(original.replace(/MARKETING_VERSION = [^;]+;/,'MARKETING_VERSION = 9.9.9;')));
 console.log('PASS: version/build validation, Debug/Release consistency, synchronized package metadata');
}finally{
 if(path.dirname(dir)!==root||!path.basename(dir).startsWith('breath-version-test-'))throw Error('Unexpected temporary path');
 fs.rmSync(dir,{recursive:true,force:true});
}
