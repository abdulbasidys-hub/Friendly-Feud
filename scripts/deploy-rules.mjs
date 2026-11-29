import {api,project} from './cloud.mjs';
import {readFile} from 'node:fs/promises';
const source=await readFile('firestore.rules','utf8');
const ruleset=await api(`https://firebaserules.googleapis.com/v1/projects/${project}/rulesets`,'POST',{source:{files:[{name:'firestore.rules',content:source}]}});
const name=`projects/${project}/releases/cloud.firestore`;
try{await api(`https://firebaserules.googleapis.com/v1/${name}`,'PATCH',{release:{name,rulesetName:ruleset.name}});}catch(e){if(!e.message.includes('404'))throw e;await api(`https://firebaserules.googleapis.com/v1/projects/${project}/releases`,'POST',{name,rulesetName:ruleset.name});}
console.log('Firestore deny-by-default membership rules deployed.');
