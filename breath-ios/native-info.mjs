// Beta support details contain app metadata only, never session or sensor data.
export async function mountNativeInfo(document,getInfo,share){
  const host=document.getElementById('reports');
  if(!host||document.getElementById('nativeBuildInfo'))return false;
  let info;try{info=await getInfo()}catch{return false}
  if(document.getElementById('nativeBuildInfo'))return false;
  const version=String(info.version||'לא זמין'),build=String(info.build||'לא זמין');
  const text=`BREATH OS\nVersion: ${version}\nBuild: ${build}\nApp ID: ${String(info.id||'לא זמין')}`;
  const card=document.createElement('section');card.id='nativeBuildInfo';card.className='card';
  const title=document.createElement('h2');title.textContent='פרטי האפליקציה';
  const description=document.createElement('p');description.textContent=`גרסה ${version} · בנייה ${build}`;
  const help=document.createElement('p');help.textContent='אפשר לצרף פרטי גרסה לדיווח תקלה. השיתוף כולל רק את גרסת האפליקציה והמזהה שלה.';
  const button=document.createElement('button');button.type='button';button.textContent='שיתוף פרטי גרסה';
  const status=document.createElement('p');status.setAttribute('role','status');
  button.onclick=async()=>{
    if(button.disabled)return;button.disabled=true;status.textContent='';
    try{await share(text)}catch{status.textContent='השיתוף לא הושלם. אפשר לנסות שוב.'}finally{button.disabled=false}
  };
  card.append(title,description,help,button,status);host.append(card);return true;
}
