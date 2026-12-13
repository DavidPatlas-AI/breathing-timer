/* Native-only legacy report adapter. The browser download remains the fallback. */
window.ClinicNativeExport=(value,name)=>{
  let host;
  try{host=window.parent;if(host===window||!host.BreathNative?.active)return false}catch{return false}
  host.BreathNative.exportJSON(value,name).catch(()=>{
    const notice=host.document.getElementById('appNotice');
    if(notice)notice.textContent='השמירה או השיתוף לא הושלמו. אפשר לנסות שוב.';
  });
  return true;
};
