import { readFile, readdir, writeFile } from 'node:fs/promises';
import { initializeApp, cert } from 'firebase-admin/app';
const inline=process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
const file=inline?null:process.env.GOOGLE_APPLICATION_CREDENTIALS||(await readdir('.')).find(x=>x.includes('firebase-adminsdk')&&x.endsWith('.json'));
if(!inline&&!file)throw Object.assign(Error('Set FIREBASE_SERVICE_ACCOUNT_JSON in the server environment'),{code:'server/not-configured'});
export const account=JSON.parse(inline||await readFile(file,'utf8'));
export const project = process.env.GCLOUD_PROJECT || account.project_id;
export const app = initializeApp({credential:cert(account),projectId:project});
export async function api(url, method='GET', body) {
  const {access_token} = await app.options.credential.getAccessToken();
  const response = await fetch(url,{method,headers:{Authorization:`Bearer ${access_token}`,'Content-Type':'application/json'},body:body === undefined ? undefined : JSON.stringify(body)});
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${method} ${new URL(url).pathname}: ${response.status} ${data.error?.message || response.statusText}`);
  return data;
}
if (process.argv.includes('--inspect')) {
  for (const [label,url] of Object.entries({project:`https://firebase.googleapis.com/v1beta1/projects/${project}`,billing:`https://cloudbilling.googleapis.com/v1/projects/${project}/billingInfo`,firestore:`https://firestore.googleapis.com/v1/projects/${project}/databases`,webApps:`https://firebase.googleapis.com/v1beta1/projects/${project}/webApps`,rtdb:`https://firebasedatabase.googleapis.com/v1beta/projects/${project}/locations/-/instances`,auth:`https://identitytoolkit.googleapis.com/admin/v2/projects/${project}/config`})) {
    try {const result = await api(url); console.log(label, JSON.stringify(label === 'auth' ? {emailPassword:result.signIn?.email} : result));} catch(e) {console.log(label,e.message);}
  }
}
