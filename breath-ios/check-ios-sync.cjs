// Run after `cap sync ios` on the Mac. Detect a partial or stale plugin sync.
const fs=require('fs'),assert=require('assert');
const config=JSON.parse(fs.readFileSync('ios/App/App/capacitor.config.json','utf8'));
const swift=fs.readFileSync('ios/App/CapApp-SPM/Package.swift','utf8');
for(const plugin of ['AppPlugin','FilesystemPlugin','HapticsPlugin','SharePlugin','CapacitorKeepAwakePlugin']){
 assert.ok(config.packageClassList?.includes(plugin),`Missing native registration: ${plugin}. Run npx cap sync ios.`);
}
for(const product of ['CapacitorApp','CapacitorFilesystem','CapacitorHaptics','CapacitorShare','CapgoCapacitorKeepAwake']){
 assert.ok(swift.includes(product),`Missing SPM product: ${product}. Run npx cap sync ios.`);
}
assert.equal(config.server,undefined,'Release package must use local web assets');
console.log('PASS: iOS plugin registrations and SPM references. Xcode compilation still required.');
