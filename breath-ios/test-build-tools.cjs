const fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert');
const cli=path.dirname(require.resolve('@capacitor/cli/package.json'));
const {extractTemplate}=require(path.join(cli,'dist/util/template.js'));
const root=path.resolve(os.tmpdir()),folder=fs.mkdtempSync(path.join(root,'breath-cli-test-'));
(async()=>{try{
 await extractTemplate(path.join(cli,'assets/ios-spm-template.tar.gz'),folder);
 const files=[];function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())walk(p);else files.push(p)}}walk(folder);
 assert.ok(files.some(p=>p.endsWith('project.pbxproj')),'CLI iOS template must extract completely');
 assert.ok(files.some(p=>p.endsWith('Info.plist')));
 console.log('PASS: Capacitor CLI template extraction with patched tar dependency');
}finally{
 // Only remove the unique temporary directory created above.
 if(path.dirname(folder)!==root||!path.basename(folder).startsWith('breath-cli-test-'))throw Error('Unexpected temporary path');
 fs.rmSync(folder,{recursive:true,force:true});
}})().catch(e=>{console.error(e);process.exit(1)});
