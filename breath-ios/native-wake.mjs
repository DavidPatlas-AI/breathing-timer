// Serialize native idle-timer changes so a delayed release cannot undo a new lock.
export function createNativeWakeNavigator(plugin,isForeground){
  let queue=Promise.resolve(),generation=0,current=null;
  const enqueue=fn=>{const next=queue.then(fn);queue=next.catch(()=>{});return next};
  function markReleased(lock){if(lock.released)return;lock.released=true;for(const f of lock.listeners)f();lock.listeners.clear()}
  return {
    wakeLock:{request:async()=>{
      const token=generation;
      return enqueue(async()=>{
        if(!isForeground()||token!==generation)throw Error('Inactive app');
        await plugin.keepAwake();
        if(!isForeground()||token!==generation){await plugin.allowSleep();throw Error('Cancelled wake request')}
        const lock={released:false,listeners:new Set(),addEventListener(type,f){if(type==='release')this.listeners.add(f)},
          release(){return enqueue(async()=>{
            if(this.released)return;
            if(current===this){await plugin.allowSleep();current=null}
            markReleased(this);
          })}};
        if(current)markReleased(current);
        current=lock;return lock;
      });
    }},
    releaseAll(){generation++;return enqueue(async()=>{
      await plugin.allowSleep();if(current){markReleased(current);current=null}
    })}
  };
}
