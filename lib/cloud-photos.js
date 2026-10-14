const fs=require('fs'),path=require('path');
// Optional paid backend, used only when explicitly selected in local configuration.
async function executeCloudJob(job) {
  if(!process.env.FAL_KEY)throw new Error('Cloud photos require FAL_KEY in the server environment');
  for(const item of job.images){
    if(fs.existsSync(item.output)&&!item.force)continue;
    const references=(item.references||[]).map(p=>'data:image/png;base64,'+fs.readFileSync(p).toString('base64'));
    const endpoint='https://fal.run/fal-ai/flux-2/klein/4b'+(references.length?'/edit':'');
    const response=await fetch(endpoint,{method:'POST',signal:AbortSignal.any([AbortSignal.timeout(300000), ...[require('./store').currentSignal()].filter(Boolean)]),headers:{Authorization:'Key '+process.env.FAL_KEY,'Content-Type':'application/json'},body:JSON.stringify({prompt:item.prompt,seed:item.seed,image_size:{width:item.width||768,height:item.height||768},num_inference_steps:4,num_images:1,output_format:'png',sync_mode:true,...(references.length?{image_urls:references}:{})})});
    if(!response.ok)throw new Error('Cloud photo service returned HTTP '+response.status);
    const result=await response.json(),url=result.images?.[0]?.url;
    if(result.has_nsfw_concepts?.[0])throw new Error('Cloud photo was declined by the image service');
    const match=/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(url||'');
    if(!match)throw new Error('Cloud photo service did not return a PNG');
    const bytes=Buffer.from(match[1],'base64');if(bytes.length>20*1024*1024)throw new Error('Cloud photo exceeds size limit');
    fs.mkdirSync(path.dirname(item.output),{recursive:true});const tmp=item.output+'.tmp';try{fs.writeFileSync(tmp,bytes);fs.renameSync(tmp,item.output)}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
  }
}
module.exports={executeCloudJob};
