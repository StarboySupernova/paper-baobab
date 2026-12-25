import {anonymousAudit} from '../shared/anonymous-audit.mjs';
try {
  const result=await anonymousAudit(process.env.SANITY_PROJECT_ID,process.env.SANITY_DATASET || 'production');
  if(result.privateDataset) console.log('Anonymous Content Lake access is denied. Asset URLs and authenticated role permissions require separate checks.');
  else {
    for(const key of ['drafts','jobs','editorial']) console.log(key+' visible anonymously: '+result[key]);
    if(result.exposed) {console.error('Anonymous access exposes protected workflow data. Review dataset visibility and roles.');process.exitCode=1;}
    else console.log('No protected workflow data found by these queries. Asset privacy and authenticated roles still require verification.');
  }
} catch {console.error('Audit could not complete. Check project, dataset and connectivity.');process.exitCode=1;}
