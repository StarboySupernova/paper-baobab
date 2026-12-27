import React,{useEffect,useState} from 'react';
import {Card,Stack,Text} from '@sanity/ui';
import {useClient} from 'sanity';
export default function ReviewHistory({documentId,revision}) {
  const client=useClient({apiVersion:'2026-12-01'});
  const [state,setState]=useState({records:[]});
  useEffect(()=>{
    let active=true;
    setState({records:[]});
    client.withConfig({perspective:'raw',useCdn:false}).fetch(
      '*[_type=="resourceReview" && _id in path("drafts.**") && resourceId==$id]|order(_createdAt desc)[0...10]{_id,reviewedBy,reviewedAt,reviewNotes}',{id:documentId},
    ).then(records=>{if(active)setState({records});}).catch(()=>{if(active)setState({records:[],error:true});});
    return ()=>{active=false;};
  },[client,documentId,revision]);
  if(!state.error && !state.records.length)return null;
  return <Card padding={3} border radius={2}><Stack space={3}>
    <Text weight="semibold">Publication review history</Text>
    {state.error ? <Text size={1}>Could not load review history. Check your connection and permissions.</Text> :
      state.records.map(record=><Stack key={record._id} space={2}>
        <Text size={1}>{record.reviewedBy || 'Reviewer not recorded'}{record.reviewedAt ? ' · '+new Date(record.reviewedAt).toLocaleString() : ''}</Text>
        {record.reviewNotes && <Text size={1}>{record.reviewNotes}</Text>}
      </Stack>)}
  </Stack></Card>;
}
