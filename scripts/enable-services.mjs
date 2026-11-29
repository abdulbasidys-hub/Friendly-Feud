import {api,project} from './cloud.mjs';
for(const service of ['firebasedatabase.googleapis.com','cloudbilling.googleapis.com','cloudfunctions.googleapis.com','cloudbuild.googleapis.com','artifactregistry.googleapis.com','run.googleapis.com','identitytoolkit.googleapis.com','firebasehosting.googleapis.com']) {
  try {const result=await api(`https://serviceusage.googleapis.com/v1/projects/${project}/services/${service}:enable`,'POST',{});console.log(service,result.done?'enabled':result.name);}catch(e){console.log(e.message);}
}
