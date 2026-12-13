const fs=require('fs'),path=require('path'),esbuild=require('esbuild');
async function main(){
  const root=__dirname,source=path.resolve(root,'../breath-clinic'),web=path.join(root,'www');
  if(fs.existsSync(source))fs.cpSync(source,web,{recursive:true});
  let html=fs.readFileSync(path.join(web,'index.html'),'utf8');
  if(!html.includes('native-adapter.js'))html=html.replace('<script src="app.js">','<script src="native-adapter.js"></script><script src="app.js">');
  fs.writeFileSync(path.join(web,'index.html'),html);
  let app=fs.readFileSync(path.join(web,'app.js'),'utf8');
  if(!app.includes('BreathNative?.active'))app=app.replace('function download(value,name){','function download(value,name){if(window.BreathNative?.active){window.BreathNative.exportJSON(value,name).catch(()=>{document.getElementById("appNotice").textContent="השמירה או השיתוף לא הושלמו. אפשר לנסות שוב."});return}');
  fs.writeFileSync(path.join(web,'app.js'),app);
  app=app.replace('createScreenAwake(navigator,','createScreenAwake(window.BreathNative?.wakeNavigator||navigator,');
  fs.writeFileSync(path.join(web,'app.js'),app);
  // Temporary system interruptions keep the frame/state; actual background unloads it.
  app=app.replace(/^window.addEventListener\('breath-native-(?:inactive|background)',[^\n]*\);\r?\n?/gm,'').trimEnd();
  app+="\nwindow.addEventListener('breath-native-inactive',()=>{pause();stopNative();if(currentView==='toolView'){const f=$('toolFrame'),mode=f.dataset.mode;try{f.contentWindow?.__bos53?.stopAll('interruption');f.contentWindow?.document.getElementById('stopPrivacy5')?.click()}catch{unloadTool()}$('toolStatus').textContent='הכלי נעצר בזמן הפרעת מערכת. חזרו לפקדי הכלי או טענו אותו מחדש.';$('retryTool').hidden=false;$('retryTool').onclick=()=>navigate(mode)}});\n";
  app+="window.addEventListener('breath-native-background',()=>{pause();stopNative();if(currentView==='toolView'){const mode=$('toolFrame').dataset.mode;unloadTool();$('toolStatus').textContent='הכלי נעצר במעבר לרקע. לפתיחה מחדש לחצו על ניסיון טעינה נוסף.';$('retryTool').hidden=false;$('retryTool').onclick=()=>navigate(mode)}});\n";
  fs.writeFileSync(path.join(web,'app.js'),app);
  const mediaFile=path.join(web,'media.js');
  let media=fs.readFileSync(mediaFile,'utf8');
  media=media.replace("if(s.vibrate&&navigator.vibrate)navigator.vibrate(phase==='in'?80:[60,80,60])","if(s.vibrate){if(window.BreathNative?.active)window.BreathNative.pulse(phase);else if(navigator.vibrate)navigator.vibrate(phase==='in'?80:[60,80,60])}");
  fs.writeFileSync(mediaFile,media);
  // WKWebView custom schemes can serialize their origin as "null".
  // Only the bundled native app accepts that case, still requiring the exact frame.
  if(!app.includes("e.origin==='null'"))app=app.replace("e.origin!==location.origin||e.source!==$('toolFrame').contentWindow", "(e.origin!==location.origin&&!(window.BreathNative?.active&&location.protocol==='capacitor:'&&e.origin==='null'))||e.source!==$('toolFrame').contentWindow");
  fs.writeFileSync(path.join(web,'app.js'),app);
  const bridge=path.join(web,'advanced/clinic-embed.js');
  fs.writeFileSync(bridge,fs.readFileSync(bridge,'utf8').replace("},location.origin)","},location.protocol==='capacitor:'?'*':location.origin)"));
  const legacyPath=path.join(web,'advanced/classic-5.2.html');
  let legacy=fs.readFileSync(legacyPath,'utf8');
  if(!legacy.includes('native-exports.js'))legacy=legacy.replace('<script','<script src="native-exports.js"></script><script');
  if(!legacy.includes("ClinicNativeExport?.")){
    legacy=legacy.replace("q('exportGuard').onclick=()=>{", "q('exportGuard').onclick=()=>{if(window.ClinicNativeExport?.({version:'4.5',warning:'Experimental acoustic events and self-report; not medical data or verified respiration.',events:entries},'breath-guardian-report.json'))return;");
    legacy=legacy.replace("q('szExport').onclick=()=>{if(!result)return;", "q('szExport').onclick=()=>{if(!result)return;if(window.ClinicNativeExport?.(result,'shazam-session.json'))return;");
    legacy=legacy.replace("q('insExport').onclick=()=>{const a=get();if(!a)return;", "q('insExport').onclick=()=>{const a=get();if(!a)return;if(window.ClinicNativeExport?.({version:'4.7',warning:'Event counts and self-report, not physiological measurement.',...a},'breath-week.json'))return;");
  }
  fs.writeFileSync(legacyPath,legacy);
  fs.copyFileSync(path.join(root,'native-exports.js'),path.join(web,'advanced/native-exports.js'));
  // Keep the native copy independent of Google Fonts, including legacy tools.
  function offlineFonts(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    const file=path.join(dir,entry.name);if(entry.isDirectory())offlineFonts(file);
    else if(entry.name.endsWith('.html'))fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace(/<link\b[^>]*https:\/\/fonts\.(?:googleapis|gstatic)\.com[^>]*>/gi,''));
  }}offlineFonts(web);
  html=fs.readFileSync(path.join(web,'index.html'),'utf8');
  if(!html.includes('native-layout.css'))html=html.replace('<script src="native-adapter.js">','<link rel="stylesheet" href="native-layout.css"><script src="native-adapter.js">');
  fs.writeFileSync(path.join(web,'index.html'),html);
  fs.writeFileSync(path.join(web,'native-layout.css'),'/* WKWebView handles the top safe area through contentInset:automatic. */\n:root{font-family:-apple-system,BlinkMacSystemFont,Arial,sans-serif}main{padding-bottom:calc(60px + env(safe-area-inset-bottom,0px))}body{padding-left:env(safe-area-inset-left,0px);padding-right:env(safe-area-inset-right,0px)}input,select,textarea{font-size:max(16px,1em)}\n');
  await esbuild.build({entryPoints:[path.join(root,'native-entry.mjs')],bundle:true,format:'iife',outfile:path.join(web,'native-adapter.js'),target:'safari16',minify:true});
  fs.cpSync(web,path.join(root,'ios/App/App/public'),{recursive:true});
  const project=path.join(root,'ios/App/App.xcodeproj/project.pbxproj');let p=fs.readFileSync(project,'utf8');
  if(!p.includes('PrivacyInfo.xcprivacy')){
    p=p.replace('/* Begin PBXBuildFile section */','/* Begin PBXBuildFile section */\n AABBCCDD0011223344556677 /* PrivacyInfo.xcprivacy in Resources */ = {isa = PBXBuildFile; fileRef = AABBCCDD0011223344556678; };');
    p=p.replace('/* Begin PBXFileReference section */','/* Begin PBXFileReference section */\n AABBCCDD0011223344556678 /* PrivacyInfo.xcprivacy */ = {isa = PBXFileReference; lastKnownFileType = text.xml; path = PrivacyInfo.xcprivacy; sourceTree = "<group>"; };');
    p=p.replace('504EC3131FED79650016851F /* Info.plist */,','504EC3131FED79650016851F /* Info.plist */,\n AABBCCDD0011223344556678 /* PrivacyInfo.xcprivacy */,');
    p=p.replace('504EC3121FED79650016851F /* LaunchScreen.storyboard in Resources */,','504EC3121FED79650016851F /* LaunchScreen.storyboard in Resources */,\n AABBCCDD0011223344556677 /* PrivacyInfo.xcprivacy in Resources */,');
    fs.writeFileSync(project,p);
  }
  console.log('Prepared bundled native adapter, local app assets and privacy resource. Native compilation still requires Xcode.');
}main().catch(e=>{console.error(e);process.exit(1)});
