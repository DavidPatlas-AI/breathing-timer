import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { KeepAwake } from '@capgo/capacitor-keep-awake';
import { createNativeWakeNavigator } from './native-wake.mjs';
import { pruneNativeExports } from './native-cache.mjs';
import { mountNativeInfo } from './native-info.mjs';
let foreground=true,sharing=false,sequence=0;
const nativeWake=createNativeWakeNavigator(KeepAwake,()=>foreground);
if(Capacitor.isNativePlatform()){
  pruneNativeExports(Filesystem,Directory.Cache).catch(()=>{});
  mountNativeInfo(document,()=>App.getInfo(),async text=>{
    if(!foreground)throw Error('Inactive app');
    await Share.share({title:'פרטי גרסת BREATH OS',text,dialogTitle:'שיתוף פרטי גרסה'});
  }).catch(()=>{});
  App.addListener('appStateChange',({isActive})=>{
    foreground=isActive;
    if(!isActive){nativeWake.releaseAll().catch(()=>{});window.dispatchEvent(new Event('breath-native-inactive'));}
  }).catch(()=>{ /* Web visibility/pagehide remain as fallback. */ });
  App.addListener('pause',()=>{
    foreground=false;nativeWake.releaseAll().catch(()=>{});
    window.dispatchEvent(new Event('breath-native-background'));
  }).catch(()=>{});
}
window.BreathNative={
  active:Capacitor.isNativePlatform(),
  wakeNavigator:Capacitor.isNativePlatform()?nativeWake:null,
  pulse(phase){
    if(!Capacitor.isNativePlatform()||!foreground)return;
    // One short impact per phase; never queue a repeating vibration pattern.
    Haptics.impact({style:phase==='in'?ImpactStyle.Light:ImpactStyle.Medium}).catch(()=>{});
  },
  async exportJSON(value,name){
    if(!Capacitor.isNativePlatform())return false;
    if(!foreground)throw Error('Sharing requires the app in the foreground');
    if(sharing)return false;
    sharing=true;
    const safe=`breath-${Date.now()}-${++sequence}-`+String(name).replace(/[^a-zA-Z0-9._-]/g,'_').slice(-96);
    let written=false;
    try{
      const file=await Filesystem.writeFile({path:safe,directory:Directory.Cache,data:JSON.stringify(value,null,2),encoding:Encoding.UTF8});
      written=true;
      if(!foreground)throw Error('App left foreground before sharing');
      await Share.share({title:'BREATH OS',url:file.uri,dialogTitle:'שמירה או שיתוף של הסיכום'});
    }finally{
      sharing=false;
      // Retain a short-lived cache file so receiving apps can complete their read.
      if(written)setTimeout(()=>Filesystem.deleteFile({path:safe,directory:Directory.Cache}).catch(()=>{}),60000);
    }
    return true;
  }
};
