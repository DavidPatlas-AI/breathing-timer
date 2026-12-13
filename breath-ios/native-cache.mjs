// Remove only this app's old export files, including files left by a killed app.
export async function pruneNativeExports(filesystem,directory,now=Date.now()){
  const {files}=await filesystem.readdir({path:'',directory});
  for(const file of files){
    const match=/^breath-(\d{13})-\d+-[a-zA-Z0-9._-]+$/.exec(file.name);
    if(file.type!=='file'||!match||now-Number(match[1])<86400000)continue;
    try{await filesystem.deleteFile({path:file.name,directory})}catch{ /* A single failure must not block other cleanup. */ }
  }
}
