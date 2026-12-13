// Local release consistency only; not a signing or App Store validation.
const fs=require('fs'),assert=require('assert'),{inspect}=require('./ios-version.cjs');
process.chdir(__dirname);
const release=inspect(fs.readFileSync('ios/App/App.xcodeproj/project.pbxproj','utf8'));
const pkg=JSON.parse(fs.readFileSync('package.json','utf8')),lock=JSON.parse(fs.readFileSync('package-lock.json','utf8'));
assert.equal(release.version,pkg.version,'Native and package versions differ');
assert.equal(pkg.version,lock.version);assert.equal(pkg.version,lock.packages[''].version);
const config=JSON.parse(fs.readFileSync('capacitor.config.json','utf8'));
assert.equal(release.bundleId,config.appId,'Xcode Bundle ID and Capacitor appId differ');
assert.equal(config.server,undefined,'Release must bundle local assets');
assert.ok(fs.readFileSync('ios/App/App/Info.plist','utf8').includes('NSMicrophoneUsageDescription'));
console.log(`PASS: release consistency — ${release.version} (${release.build}), ${release.bundleId}. Team, signing and device QA still require Xcode.`);
