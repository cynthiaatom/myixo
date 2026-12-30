
import {useEffect,useRef,useState} from 'react';
import Map from './Map';
import {reasonFromBusinessRecords} from './services/business-local-reasoning';
import MemoryInspector,{type MemoryPayload} from './MemoryInspector';
import ProductNav,{type ProductView} from './components/ProductNav';
import TodayView from './components/TodayView';
import MirrorView from './components/MirrorView';
import DecisionLab from './components/DecisionLab';
import AskIxoView from './components/AskIxoView';
import TimelineView from './components/TimelineView';
import type {NativeIntelligenceContext} from './intelligence/types';
import {changedAreas,demoPersonalMap,knowledgeDepth,labels,mapProgress,parseNativePersonalMap,questions,type CategoryId,type PersonalMapModel} from './ixo';
import {buildLearningPlan,learningDelta,type LearningPlan,type LearningDelta} from './learning';
import {generateAdaptiveQuestion,submitAdaptiveAnswer} from './services/adaptive-learning-native';

type Stage='hero'|'demo'|'done'|'connect'|'memory'|'today'|'mirror'|'decide'|'ask'|'timeline';
type User={email:string,full_name?:string|null,plan?:string|null};
type Option={id:string,label:string};
type BriefingQuestion={id:string,revision:number,state:string,type:string,text:string,options:Option[],allow_custom:boolean,allow_skip:boolean,reason:string};
type BriefingSession={id:string,kind:'onboarding'|'continuous',state:'in_progress'|'completed'|'paused',revision:number,progress:{answered:number,total:number|null},question:BriefingQuestion|null,generation?:{state:'ready'|'generating'|'failed',retryable:boolean},completion_summary?:string|null};
type ProcessStep=0|1|2|3;
type InitState='LOADING'|'READY'|'PARTIAL'|'AUTH_REQUIRED'|'ERROR';

const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));


type WorkRecord={id:string;workspace_id:string;kind:string;title:string;details:string;status:string;amount:number;specialist:string;due_at:string|null;revision:number;updated_at?:string};
type WorkSpace={id:string;name:string;objective:string};
function MyWorkHome({authenticated}:{authenticated:boolean}){
  const [remoteSpaces,setRemoteSpaces]=useState<WorkSpace[]>([]);
  const [activeSpace,setActiveSpace]=useState('');
  const activeSpaceRef=useRef('');
  const businessAiRequestRef=useRef(0);
  const businessAutoSyncKeyRef=useRef('');
  activeSpaceRef.current=activeSpace;
  // Invalidate any in-flight answer when the user changes companies.
  useEffect(()=>{businessAiRequestRef.current+=1;setRemoteBusy(false);setBusinessMemoryPreview([]);setBusinessMemorySelected([]);setBusinessMemorySearch('');setBusinessMemoryImportMessage('');setBusinessMemoryError('')},[activeSpace]);
  const [remoteItems,setRemoteItems]=useState<WorkRecord[]>([]);
  const [remoteStatus,setRemoteStatus]=useState<'loading'|'ready'|'signed-out'|'error'>('loading');
  const [remoteError,setRemoteError]=useState('');
  const [remoteBusy,setRemoteBusy]=useState(false);
  const [remoteLoadingItems,setRemoteLoadingItems]=useState(false);
  const [recordsComplete,setRecordsComplete]=useState(true);
  const [opportunityDue,setOpportunityDue]=useState('');
  const [decisionDue,setDecisionDue]=useState('');
  const [taskDue,setTaskDue]=useState('');
  const [dimensionStage,setDimensionStage]=useState(0);
  const [goal,setGoal]=useState('');
  const [projectTitle,setProjectTitle]=useState('');
  const [projectOutcome,setProjectOutcome]=useState('');
  const [projectDue,setProjectDue]=useState('');
  const [meetingTitle,setMeetingTitle]=useState('');
  const [meetingNotes,setMeetingNotes]=useState('');
  const [meetingDate,setMeetingDate]=useState('');
  const [workStarted,setWorkStarted]=useState(false);
  const [businessMemoryPreview,setBusinessMemoryPreview]=useState<Array<{id:string;value:string;category:string;scope:string;status:string}>>([]);
  const [businessMemorySearch,setBusinessMemorySearch]=useState('');
  const [businessMemorySelected,setBusinessMemorySelected]=useState<string[]>([]);
  const [businessMemoryDestination,setBusinessMemoryDestination]=useState('');
  const [businessMemoryImportBusy,setBusinessMemoryImportBusy]=useState(false);
  const [businessMemoryImportMessage,setBusinessMemoryImportMessage]=useState('');

  const [businessMemoryBusy,setBusinessMemoryBusy]=useState(false);
  const [businessMemoryError,setBusinessMemoryError]=useState('');
  const [nativeWorkFacts,setNativeWorkFacts]=useState<Array<{id:string;value:string;revision:number}>>([]);
  const [nativeWorkLoading,setNativeWorkLoading]=useState(false);
  const [nativeEditId,setNativeEditId]=useState('');
  const [nativeEditValue,setNativeEditValue]=useState('');
  const [nativeMutationBusy,setNativeMutationBusy]=useState(false);
  const [nativeMutationError,setNativeMutationError]=useState('');
  const [nativeWriteTestBusy,setNativeWriteTestBusy]=useState(false);
  const [nativeWriteTestResult,setNativeWriteTestResult]=useState('');
  const [nativeMemorySearch,setNativeMemorySearch]=useState('');
  const [nativeWorkError,setNativeWorkError]=useState('');
  const previewExistingMemory=async()=>{
    const previewWorkspace=activeSpace;
    setBusinessMemoryBusy(true);setBusinessMemoryError('');setBusinessMemoryPreview([]);setBusinessMemorySelected([]);setBusinessMemoryImportMessage('');
    try{
      if(!authenticated||!activeSpace)throw Error('Sign in and select a business before reviewing existing iXo memory.');
      const all:Array<{id:string;value:string;category:string;scope:string;status:string}>=[];
      let cursor='';let complete=false;
      for(let page=0;page<100;page++){
        const response=await fetch('/api/ixo/memory?limit=100'+(cursor?'&cursor='+encodeURIComponent(cursor):''),{cache:'no-store'});
        const data=await response.json().catch(()=>({}));
        if(!response.ok||!Array.isArray(data.items))throw Error('Could not read existing iXo memory safely.');
        for(const item of data.items){if(typeof item.id==='string'&&typeof item.value==='string')all.push({id:item.id,value:item.value,category:String(item.category||''),scope:String(item.scope||''),status:String(item.status||'')});}
        if(!data.next_cursor){complete=true;break;}
        if(typeof data.next_cursor!=='string'||data.next_cursor===cursor)throw Error('Invalid memory pagination.');
        cursor=data.next_cursor;
      }
      if(!complete)throw Error('Memory preview is incomplete. Nothing was imported.');
      if(activeSpaceRef.current!==previewWorkspace)throw Error('Company changed during memory review. Start a new preview.');
      setBusinessMemoryPreview(all);
    }catch(e:any){if(activeSpaceRef.current===previewWorkspace)setBusinessMemoryError(e.message||'Memory preview unavailable')}
    finally{setBusinessMemoryBusy(false)}
  };

  const testNativeIxoCreation=async()=>{
    setNativeWriteTestBusy(true);setNativeWriteTestResult('');
    try{
      const response=await fetch('/api/ixo/write-test',{method:'POST',headers:{'content-type':'application/json'}});
      const data=await response.json().catch(()=>({}));
      setNativeWriteTestResult(data.ok?'iXo accepted a labeled test fact: '+data.marker+'. Readback is not yet verified.':('iXo write test failed ('+response.status+'): '+(typeof data.error==='string'?data.error:JSON.stringify(data.validation||{}))));
    }catch(e:any){setNativeWriteTestResult('Test could not reach iXo: '+(e.message||'Network error'))}
    finally{setNativeWriteTestBusy(false)}
  };
  const mutateNativeWorkFact=async(id:string,action:'PATCH'|'DELETE')=>{
    const original=nativeWorkFacts.find(x=>x.id===id);
    if(!original||nativeMutationBusy)return;
    if(action==='DELETE'&&!window.confirm('Delete this fact from your regular iXo memory? This affects both apps and cannot be undone here.'))return;
    if(action==='PATCH'&&(!nativeEditValue.trim()||original.revision<1)){
      setNativeMutationError(original.revision<1?'This fact has no revision from iXo. Refresh the source before editing.':'Enter an updated fact.');return;
    }
    setNativeMutationBusy(true);setNativeMutationError('');
    try{
      const response=await fetch('/api/ixo/memory',{method:action,headers:{'content-type':'application/json'},body:JSON.stringify(action==='PATCH'?{id,value:nativeEditValue.trim(),expected_revision:original.revision}:{id})});
      const data=action==='DELETE'?null:await response.json().catch(()=>({}));
      if(!response.ok)throw Error(data?.error||'Regular iXo rejected the change ('+response.status+').');
      if(action==='DELETE')setNativeWorkFacts(xs=>xs.filter(x=>x.id!==id));
      else setNativeWorkFacts(xs=>xs.map(x=>x.id===id?{...x,value:nativeEditValue.trim(),revision:Number(data?.item?.revision||data?.revision||x.revision+1)}:x));
      setNativeEditId('');setNativeEditValue('');
    }catch(e:any){setNativeMutationError(e.message||'Could not update regular iXo');}
    finally{setNativeMutationBusy(false)}
  };
  const syncBusinessMemoryFromIxo=async()=>{
    if(!liveMode||businessMemoryImportBusy||businessMemoryBusy||remoteLoadingItems||!recordsComplete)return;
    const target=activeSpace;
    const companyName=remoteSpaces.find(x=>x.id===target)?.name.trim().toLowerCase();
    if(!companyName){setBusinessMemoryError('Select a named business workspace first.');return}
    setBusinessMemoryImportBusy(true);setBusinessMemoryError('');setBusinessMemoryImportMessage('');
    let saved=0;
    try{
      const all:Array<{id:string;value:string;category:string;scope:string;status:string}>=[];
      let cursor='',complete=false;
      for(let page=0;page<10;page++){
        const response=await fetch('/api/ixo/memory?limit=100'+(cursor?'&cursor='+encodeURIComponent(cursor):''),{cache:'no-store'});
        const data=await response.json().catch(()=>({}));
        if(!response.ok||!Array.isArray(data.items))throw Error('Existing iXo memory is unavailable. No partial source was imported.');
        for(const item of data.items)if(typeof item.id==='string'&&typeof item.value==='string')all.push({id:item.id,value:item.value,category:String(item.category||''),scope:String(item.scope||''),status:String(item.status||'')});
        if(!data.next_cursor){complete=true;break}
        if(typeof data.next_cursor!=='string'||data.next_cursor===cursor)throw Error('Invalid iXo memory pagination');
        cursor=data.next_cursor;
      }
      if(!complete)throw Error('The iXo memory inventory exceeds 10,000 facts. No incomplete inventory was imported. Contact support to enable server-side incremental sync.');
      if(activeSpaceRef.current!==target)throw Error('Business changed during sync.');
      const normalize=(x:string)=>x.trim().toLowerCase().replace(/\\s+/g,' ');
      // Never infer company ownership from a mention in the text. Only native source scope is authoritative.
      const eligible=all.filter(x=>normalize(x.scope)===normalize(companyName)||normalize(x.scope)===normalize(target));
      const existing=new Set(remoteItems.filter(x=>x.kind==='note').map(x=>{try{return JSON.parse(x.details||'{}').source_memory_id}catch{return null}}));
      for(const item of eligible){
        if(existing.has(item.id))continue;
        if(activeSpaceRef.current!==target)throw Error('Business changed during sync.');
        const details=JSON.stringify({source:'native_ixo_memory',source_memory_id:item.id,source_category:item.category,source_scope:item.scope,source_status:item.status,approved_for_workspace:target,synced_at:new Date().toISOString(),map_dimension:null});
        const data=await workRequest('?resource=items&workspace='+encodeURIComponent(target),'POST',{workspace_id:target,kind:'note',title:item.value.slice(0,500),details,amount:0});
        if(!data.item||data.item.workspace_id!==target)throw Error('Storage did not confirm the target business');
        setRemoteItems(xs=>activeSpaceRef.current===target?[data.item,...xs]:xs);existing.add(item.id);saved++;
      }
      setBusinessMemoryImportMessage(saved+' new iXo facts synced for '+companyName+'. '+(eligible.length===0?'The API returned no memories explicitly scoped to this company. Unscoped memories were not mixed into it.':'Existing source IDs were skipped to avoid duplicates.'));
    }catch(e:any){setBusinessMemoryError((e.message||'Sync failed')+' '+saved+' facts saved before the interruption.');}
    finally{setBusinessMemoryImportBusy(false)}
  };
  const workRequest=async(path:string,method='GET',body?:unknown)=>{
    const response=await fetch('/api/ixo/session?work=1&'+path.replace(/^\?/,''),{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined,cache:'no-store'});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw Error(data.error||'Could not save My Work');
    return data;
  };
  useEffect(()=>{
    let live=true;
    if(!authenticated){
      setRemoteSpaces([]);setActiveSpace('');setRemoteItems([]);setRecordsComplete(false);
      setRemoteStatus('signed-out');setRemoteError('');setRemoteLoadingItems(false);
      setSpecialistBrief('');setDecisionAnalysis('');setDecisionAnalysisId('');
      setBusinessAnswer('');setBusinessQuestion('');setProposalTitle('');setProposalRationale('');
      return()=>{live=false};
    }
    setRemoteStatus('loading');setRecordsComplete(false);setRemoteError('');
    (async()=>{
      try{
        const data=await workRequest('?resource=workspaces');
        if(!live)return;
        if(!Array.isArray(data.items))throw Error('Invalid workspace response');
        setRemoteSpaces(data.items);
        setActiveSpace(current=>data.items.some((x:WorkSpace)=>x.id===current)?current:(data.items[0]?.id||''));
        setRemoteStatus('ready');
      }catch(e:any){if(live){setRemoteError(e.message);setRemoteStatus('error');setRemoteSpaces([]);setActiveSpace('');setRemoteItems([]);setRecordsComplete(false)}}
    })();
    return()=>{live=false};
  },[authenticated]);
  useEffect(()=>{if(!authenticated||!activeSpace){setRemoteItems([]);setRecordsComplete(false);setSpecialistBrief('');setDecisionAnalysis('');setDecisionAnalysisId('');setBusinessAnswer('');setBusinessQuestion('');setProposalTitle('');setProposalRationale('');setRemoteLoadingItems(false);return}
    let live=true;setRemoteItems([]);setRecordsComplete(false);setSpecialistBrief('');setDecisionAnalysis('');setDecisionAnalysisId('');setBusinessAnswer('');setBusinessQuestion('');setProposalTitle('');setProposalRationale('');setRemoteLoadingItems(true);(async()=>{const all:WorkRecord[]=[];let offset=0;let complete=false;for(let page=0;page<25;page++){const d=await workRequest('?resource=items&workspace='+encodeURIComponent(activeSpace)+'&offset='+offset);if(!live)return;if(!Array.isArray(d.items)||d.items.some((x:WorkRecord)=>x.workspace_id!==activeSpace))throw Error('Invalid or cross-workspace business records returned');
      all.push(...d.items);if(!d.has_more){complete=true;break}const nextOffset=d.next_offset;if(!Number.isInteger(nextOffset)||nextOffset<=offset)throw Error('Invalid business pagination cursor');offset=nextOffset}if(live){if(!complete)throw Error('Business records exceed the safe loading limit; analysis disabled');setRemoteItems(all);setRecordsComplete(true);setRemoteLoadingItems(false)}})().catch(e=>{if(live){setRemoteError(e.message);setRecordsComplete(false);setRemoteLoadingItems(false)}});
    return()=>{live=false}
  },[activeSpace,authenticated]);
  const saveSpace=async()=>{
    if(!authenticated){setRemoteError('Sign in to My Life first to enable secure business storage.');return}
    if(!company.trim())return;
    setRemoteBusy(true);setRemoteError('');
    try{const d=await workRequest('?resource=workspaces','POST',{name:company,objective});setRemoteSpaces(xs=>[...xs,d.item]);setActiveSpace(d.item.id);setNotice('Business workspace saved securely. Next, build your Business Map.');setWorkspace('map')}
    catch(e:any){setRemoteError(e.message)}finally{setRemoteBusy(false)}
  };
  const saveRemoteItem=async(kind:string,title:string,amount=0,specialist='',due_at:string|null=null,details=''):Promise<boolean>=>{
    if(!activeSpace){setRemoteError('Create or select a business workspace first.');return false}
    setRemoteBusy(true);setRemoteError('');
    try{const scope=activeSpace;const d=await workRequest('?resource=items&workspace='+encodeURIComponent(scope),'POST',{workspace_id:scope,kind,title,amount,specialist,due_at,details});if(activeSpaceRef.current===scope)setRemoteItems(xs=>[d.item,...xs]);setNotice('Saved to your private business workspace.');return true}
    catch(e:any){setRemoteError(e.message);return false}finally{setRemoteBusy(false)}
  };
  const updateRemoteItem=async(item:WorkRecord,status:string)=>{
    setRemoteBusy(true);setRemoteError('');
    try{const d=await workRequest('?resource=items&workspace='+encodeURIComponent(item.workspace_id)+'&id='+item.id,'PATCH',{revision:item.revision,status,title:item.title,details:item.details,amount:item.amount,specialist:item.specialist,due_at:item.due_at});if(activeSpaceRef.current===item.workspace_id)setRemoteItems(xs=>xs.map(x=>x.id===item.id?d.item:x))}
    catch(e:any){setRemoteError(e.message)}finally{setRemoteBusy(false)}
  };
  const [revenue,setRevenue]=useState(2000000);
  const [margin,setMargin]=useState(20);
  const [lift,setLift]=useState(3);
  const [hours,setHours]=useState(5);
  const [hourValue,setHourValue]=useState(100);
  const [focus,setFocus]=useState<'revenue'|'pricing'|'operations'>('revenue');
  const [company,setCompany]=useState('');
  const [objective,setObjective]=useState('');
  const [opportunity,setOpportunity]=useState('');
  const [amount,setAmount]=useState('');
  const [opportunities,setOpportunities]=useState<Array<{id:number;name:string;value:number;done:boolean}>>([]);
  const [questionIndex,setQuestionIndex]=useState(0);
  const [questionAnswer,setQuestionAnswer]=useState('');
  const [dimensionSaving,setDimensionSaving]=useState(false);
  const businessDepartments=[
    {name:'Strategy',dimensions:['Direction','Priorities','Positioning']},
    {name:'Marketing',dimensions:['Audience','Acquisition','Brand']},
    {name:'Revenue',dimensions:['Pipeline','Conversion','Retention']},
    {name:'Finance',dimensions:['Cash flow','Profitability','Forecasting']},
    {name:'Operations',dimensions:['Processes','Efficiency','Delivery']},
    {name:'People',dimensions:['Leadership','Talent','Accountability']},
    {name:'Customers',dimensions:['Experience','Satisfaction','Loyalty']},
    {name:'Technology',dimensions:['Systems','Automation','Data']},
    {name:'Innovation',dimensions:['Products','Opportunities','Differentiation']},
    {name:'Risk & Governance',dimensions:['Compliance','Resilience','Controls']}
  ];
  const [selectedDepartment,setSelectedDepartment]=useState(0);
  const [selectedDimension,setSelectedDimension]=useState(0);
  const dimensionPrompt=(department:number,dimension:number,stage:number)=>{
    const area=businessDepartments[department],focus=area.dimensions[dimension].toLowerCase();
    return [
      'How does '+focus+' currently work in your '+area.name.toLowerCase()+' department? Describe what is actually happening.',
      'What is the biggest challenge, constraint or risk in '+focus+'? What evidence makes you think so?',
      'What outcome would you like to achieve for '+focus+', by when, and how will you measure success?'
    ][stage];
  };
  const segmentPath=(inner:number,outer:number,start:number,end:number)=>{
    const point=(radius:number,deg:number)=>{const a=(deg-90)*Math.PI/180;return [260+radius*Math.cos(a),260+radius*Math.sin(a)]};
    const [x1,y1]=point(outer,start+1),[x2,y2]=point(outer,end-1),[x3,y3]=point(inner,end-1),[x4,y4]=point(inner,start+1);
    return 'M '+x1+' '+y1+' A '+outer+' '+outer+' 0 0 1 '+x2+' '+y2+' L '+x3+' '+y3+' A '+inner+' '+inner+' 0 0 0 '+x4+' '+y4+' Z';
  };

  const businessQuestions=[
    {area:'Strategy',question:'What does a successful next 12 months look like for this business?',why:'Establishes desired outcomes before optimizing activity.'},
    {area:'Customers',question:'Who are your highest-value customers, and what makes them choose you?',why:'Separates real buyer evidence from assumptions.'},
    {area:'Revenue',question:'Where does most of your revenue come from, and where are opportunities being lost?',why:'Identifies concentration, friction and measurable growth levers.'},
    {area:'Operations',question:'Which recurring activities consume the most time without adding proportional value?',why:'Reveals possible efficiency and delegation opportunities.'},
    {area:'Decisions',question:'What important decision have you been postponing, and what information is missing?',why:'Makes unresolved tradeoffs visible.'},
    {area:'People',question:'Who owns your most important outcomes, and where are responsibilities unclear?',why:'Clarifies accountability and dependencies.'},
    {area:'Constraints',question:'What limits your ability to grow right now: time, cash, skills, systems or something else?',why:'Keeps recommendations grounded in reality.'},
    {area:'Measurement',question:'Which three indicators would tell you the business is getting healthier?',why:'Connects attention to measurable progress.'},
    {area:'Risk',question:'What assumption about your business would be most damaging if it were wrong?',why:'Surfaces uncertainties without inventing threats.'},
    {area:'Leadership',question:'What should your business make possible for you and the people depending on it?',why:'Links business priorities to human agency without importing private My Life memories.'}
  ];
  const [note,setNote]=useState('');
  const [notes,setNotes]=useState<Array<{id:number;title:string;done:boolean}>>([]);
  const [decision,setDecision]=useState('');
  const [decisionOptions,setDecisionOptions]=useState('');
  const [decisionEvidence,setDecisionEvidence]=useState('');
  const [decisions,setDecisions]=useState<Array<{id:number;question:string;resolved:boolean}>>([]);
  const [workspace,setWorkspace]=useState<'overview'|'opportunities'|'decisions'|'company'|'team'|'goals'|'notes'|'map'|'today'|'mirror'|'projects'|'meetings'|'data'>('overview');
  const [notice,setNotice]=useState('');
  const [workTasks,setWorkTasks]=useState<Array<{id:number;title:string;specialist:string;done:boolean}>>([]);
  const [taskText,setTaskText]=useState('');
  const [specialist,setSpecialist]=useState('Marketing');
  const [showSample,setShowSample]=useState(false);
  const [exportBusy,setExportBusy]=useState(false);
  const [specialistBrief,setSpecialistBrief]=useState('');
  const [businessQuestion,setBusinessQuestion]=useState('');
  const [businessAnswer,setBusinessAnswer]=useState('');
  const [proposalTitle,setProposalTitle]=useState('');
  const [proposalRationale,setProposalRationale]=useState('');
  const [decisionAnalysis,setDecisionAnalysis]=useState('');
  const [decisionAnalysisId,setDecisionAnalysisId]=useState('');
  const [workMode,setWorkMode]=useState<'brief'|'team'>('brief');
  const liveMode=authenticated&&!!activeSpace&&remoteStatus==='ready';
  useEffect(()=>{
    if(!authenticated){setNativeWorkFacts([]);return}
    let cancelled=false;
    const load=async()=>{
      setNativeWorkLoading(true);setNativeWorkError('');
      try{
        const facts:Array<{id:string;value:string;revision:number}>=[];
        let cursor='',complete=false;
        for(let page=0;page<20;page++){
          const r=await fetch('/api/ixo/memory?limit=100'+(cursor?'&cursor='+encodeURIComponent(cursor):''),{cache:'no-store',signal:AbortSignal.timeout(15000)});
          const data=await r.json().catch(()=>({}));
          if(!r.ok||!Array.isArray(data.items))throw Error(data.error||'Unable to load native iXo facts');
          for(const item of data.items){
            const category=String(item.category||'').toLowerCase();
            const scope=String(item.scope||'').toLowerCase();
            if((category==='work'||scope==='work')&&typeof item.value==='string'&&typeof item.id==='string')facts.push({id:item.id,value:item.value,revision:Number(item.revision||0)});
          }
          if(!data.next_cursor){complete=true;break}
          if(typeof data.next_cursor!=='string'||cursor===data.next_cursor)throw Error('Invalid iXo fact pagination');
          cursor=data.next_cursor;
        }
        if(!complete)throw Error('iXo has more facts than the current retrieval limit; showing a partial Work inventory is unsafe');
        if(!cancelled)setNativeWorkFacts(facts);
      }catch(e:any){if(!cancelled)setNativeWorkError(e.message||'iXo facts could not be loaded')}
      finally{if(!cancelled)setNativeWorkLoading(false)}
    };
    void load();
    return ()=>{cancelled=true};
  },[authenticated]);

  const dimensionRecords=remoteItems.filter(x=>x.kind==='dimension');
  const dimensionKey=(department:string,dimension:string,stage:number)=>department+' | '+dimension+' | '+stage;
  const dimensionAnswers={get:(key:string)=>dimensionRecords.find(x=>x.title===key),has:(key:string)=>dimensionRecords.some(x=>x.title===key)};
  const currentMapSuggestionKey=businessDepartments[selectedDepartment].name+' | '+businessDepartments[selectedDepartment].dimensions[selectedDimension];
  const currentMapSuggestions=remoteItems.filter(x=>{if(x.kind!=='note')return false;try{const d=JSON.parse(x.details||'{}');return d.source==='native_ixo_memory'&&d.map_dimension===currentMapSuggestionKey&&d.approved_for_workspace===activeSpace}catch{return false}});
  // Source evidence is distinct from the three-stage, company-verified questionnaire.
  // Only match explicit domain terms; unmatched Work facts remain in Business Memory.
  const nativeBusinessEvidencePatterns:Record<string,RegExp>={
    'Strategy | Direction':/\b(strategy|strategic|direction|mission|vision|roadmap)\b/i,
    'Strategy | Priorities':/\b(priorit(?:y|ies|ize)|focus|deadline|objective)\b/i,
    'Strategy | Positioning':/\b(positioning|competitor|competitive|market position)\b/i,
    'Marketing | Audience':/\b(audience|persona|target market|ideal customer|segment)\b/i,
    'Marketing | Acquisition':/\b(marketing|campaign|advertis|lead generation|traffic|seo)\b/i,
    'Marketing | Brand':/\b(brand|reputation|messaging|identity)\b/i,
    'Revenue | Pipeline':/\b(sales pipeline|prospect|sales lead|crm|deal)\b/i,
    'Revenue | Conversion':/\b(conversion|close rate|sales funnel|checkout)\b/i,
    'Revenue | Retention':/\b(retention|renewal|churn|repeat customer)\b/i,
    'Finance | Cash flow':/\b(cash flow|cashflow|budget|expense|funding)\b/i,
    'Finance | Profitability':/\b(profit|margin|revenue|income|pricing)\b/i,
    'Finance | Forecasting':/\b(forecast|projection|financial plan)\b/i,
    'Operations | Processes':/\b(process|workflow|procedure|schedule|operations)\b/i,
    'Operations | Efficiency':/\b(efficien|productivity|time management|capacity|hours a week)\b/i,
    'Operations | Delivery':/\b(deliver|fulfil|shipping|service level|implementation)\b/i,
    'People | Leadership':/\b(manag|leadership|team lead|supervis)\b/i,
    'People | Talent':/\b(employee|hire|hiring|recruit|training|staff|colleague)\b/i,
    'People | Accountability':/\b(accountab|responsibil|ownership|delegat)\b/i,
    'Customers | Experience':/\b(customer experience|user experience|accessibility|customer support)\b/i,
    'Customers | Satisfaction':/\b(satisfaction|feedback|complaint|review)\b/i,
    'Customers | Loyalty':/\b(loyalty|referral|repeat purchase)\b/i,
    'Technology | Systems':/\b(website|software|platform|system|app|technology)\b/i,
    'Technology | Automation':/\b(automat|ai agent|integration)\b/i,
    'Technology | Data':/\b(database|analytics|data|reporting|metrics)\b/i,
    'Innovation | Products':/\b(product|feature|prototype|launch)\b/i,
    'Innovation | Opportunities':/\b(opportunit|expansion|new market|growth)\b/i,
    'Innovation | Differentiation':/\b(differentiat|unique selling|innovation)\b/i,
    'Risk & Governance | Compliance':/\b(compliance|regulation|legal|policy|law)\b/i,
    'Risk & Governance | Resilience':/\b(risk|contingency|backup|disaster|resilien)\b/i,
    'Risk & Governance | Controls':/\b(control|audit|security|permission|approval)\b/i
  };
  // Assign each native Work fact to one department using the strongest matching
  // dimension. Weak matches remain explicitly provisional, never company-verified.
  const classifiedWorkFacts=nativeWorkFacts.map(f=>{
    const scores=businessDepartments.map(d=>({name:d.name,score:d.dimensions.reduce((sum,dim)=>sum+(nativeBusinessEvidencePatterns[d.name+' | '+dim]?.test(f.value)?1:0),0)}));
    const ranked=scores.sort((a,b)=>b.score-a.score);
    return {...f,department:ranked[0].score>0?ranked[0].name:'Operations',confidence:ranked[0].score>0?'keyword match':'needs review'};
  });
  const departmentFacts=(department:string)=>classifiedWorkFacts.filter(f=>f.department===department);
  const maxDepartmentFacts=Math.max(1,...businessDepartments.map(d=>departmentFacts(d.name).length));
  const departmentChartFill=(department:string)=>{
    const count=departmentFacts(department).length;
    return count===0?'#292722':count>=maxDepartmentFacts*.65?'#c69b40':count>=maxDepartmentFacts*.25?'#927439':'#5f4e2f';
  };
  const nativeEvidenceByDimension=(department:string,dimension:string)=>nativeWorkFacts.filter(f=>nativeBusinessEvidencePatterns[department+' | '+dimension]?.test(f.value)||false);
  const nativeEvidenceDimensions=businessDepartments.reduce((n,d)=>n+d.dimensions.filter(dim=>nativeEvidenceByDimension(d.name,dim).length>0).length,0);
  const selectedNativeEvidence=nativeEvidenceByDimension(businessDepartments[selectedDepartment].name,businessDepartments[selectedDepartment].dimensions[selectedDimension]);
  const selectedDepartmentFacts=departmentFacts(businessDepartments[selectedDepartment].name);
  const nativeSectionPatterns:Record<string,RegExp>={
    goals:/\b(goal|objective|aim|target|want to|plan to|priority|priorities|achieve|increase|reduce)\b/i,
    projects:/\b(project|initiative|website|launch|build|develop|refresh|implementation|rollout|migration|redesign)\b/i,
    meetings:/\b(meeting|met with|meet with|call with|appointment|agenda|reschedul|conference|discussion|zoom)\b/i,
    decisions:/\b(decid|decision|chose|chosen|agreed|option|trade.off|instead|prefer|postpone|defer)\b/i
  };
  const nativeBriefEvidence={
    revenue:nativeWorkFacts.filter(f=>/\b(client|customer|prospect|lead|sale|sales|revenue|deal|contract|pricing|payment|invoice|opportunit)\w*\b/i.test(f.value)),
    decisions:nativeWorkFacts.filter(f=>/\b(decid|decision|chose|chosen|agreed|option|prefer|postpone|defer|priorit)\w*\b/i.test(f.value)),
    team:nativeWorkFacts.filter(f=>/\b(employee|staff|team|hire|hiring|train|training|assign|manager|colleague|delegate|owner)\w*\b/i.test(f.value))
  };
  const nativeSectionEvidence=(section:'goals'|'projects'|'meetings'|'decisions')=>nativeWorkFacts.filter(f=>nativeSectionPatterns[section].test(f.value));
  const nativeSectionPanel=(section:'goals'|'projects'|'meetings'|'decisions')=>{
    const matches=nativeSectionEvidence(section);
    const extract=(value:string)=>{
      const iso=value.match(/\\b(20\\d{2}-\\d{2}-\\d{2})\\b/);
      const month=value.match(/\\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\s+\\d{1,2}(?:,?\\s+20\\d{2})?\\b/i);
      const relative=value.match(/\\b(?:today|tomorrow|next week|this month|week one|week two|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Q[1-4])\\b/i);
      const owner=value.match(/\\b(?:assigned to|owned by|owner is|responsible:|led by)\\s+([A-Za-z][A-Za-z .'-]{1,55}?)(?=[,.\\n;]|$)/i);
      const explicitStatus=value.match(/\\b(completed|finished|cancelled|canceled|postponed|on hold|in progress|scheduled|approved|rejected)\\b/i);
      const goalMetric=value.match(/\\b\\d+(?:\\.\\d+)?\\s*(?:%|percent|customers|clients|users|hours|days|weeks|months|dollars)\\b/i);
      return {date:iso?.[0]||month?.[0]||relative?.[0]||'',owner:owner?.[1]?.trim()||'',status:explicitStatus?.[1]||'',metric:goalMetric?.[0]||''};
    };
    return <section className="workSelection" style={{marginBottom:20}}><div className="eyebrow">STRUCTURED IXO WORK KNOWLEDGE</div><h3>{section[0].toUpperCase()+section.slice(1)} from existing iXo memory</h3><p className="workMuted">Live source facts from regular iXo, organized with dates, owners, metrics and statuses only when explicitly mentioned. A historical mention does not establish an active record or a connection to {remoteSpaces.find(x=>x.id===activeSpace)?.name||'this company'}. No external business source is used.</p>{nativeWorkLoading&&<p role="status">Loading iXo Work memory…</p>}{nativeWorkError&&<p role="alert">{nativeWorkError}</p>}{!nativeWorkLoading&&<p className="workMuted">{matches.length} potentially relevant memories · {matches.filter(f=>!!extract(f.value).date).length} mention a date or time period · {matches.filter(f=>!!extract(f.value).owner).length} explicitly identify an owner</p>}{matches.length>0&&<div className="workItems">{matches.slice(0,20).map(f=>{const m=extract(f.value);return <article className="workSelection" key={f.id}><p>{f.value}</p><div className="workMuted" style={{fontSize:12}}>{m.date?'Date / period mentioned: '+m.date+' · ':'Date: not specified · '}{m.owner?'Owner: '+m.owner+' · ':'Owner: not specified · '}{m.status?'Status mentioned: '+m.status:'Current status: unverified'}{section==='goals'&&m.metric?' · Target mentioned: '+m.metric:''}</div><small>Source: iXo Work memory · {f.id}</small></article>})}{matches.length>20&&<details><summary>Show remaining {matches.length-20} memories</summary>{matches.slice(20).map(f=>{const m=extract(f.value);return <article className="workSelection" key={f.id}><p>{f.value}</p><small>{m.date?'Date / period: '+m.date+' · ':''}{m.owner?'Owner: '+m.owner+' · ':''}{m.status?'Status mentioned: '+m.status:'Status unverified'} · iXo source {f.id}</small></article>})}</details>}</div>}</section>
  };
  const nativeWorkFactCount=nativeWorkFacts.length;
  const nativeWorkEvidenceAvailable=nativeWorkFactCount>0;
  const completedDimensions=businessDepartments.reduce((count,d)=>count+d.dimensions.filter(x=>[0,1,2].every(stage=>dimensionAnswers.has(dimensionKey(d.name,x,stage)))).length,0);
  const startedDimensions=businessDepartments.reduce((count,d)=>count+d.dimensions.filter(x=>[0,1,2].some(stage=>dimensionAnswers.has(dimensionKey(d.name,x,stage)))).length,0);
  const currentDimensionKey=dimensionKey(businessDepartments[selectedDepartment].name,businessDepartments[selectedDepartment].dimensions[selectedDimension],dimensionStage);
  const currentDimensionRecord=dimensionAnswers.get(currentDimensionKey);
  const priorSituation=dimensionAnswers.get(dimensionKey(businessDepartments[selectedDepartment].name,businessDepartments[selectedDepartment].dimensions[selectedDimension],0))?.details||'';
  const priorChallenge=dimensionAnswers.get(dimensionKey(businessDepartments[selectedDepartment].name,businessDepartments[selectedDepartment].dimensions[selectedDimension],1))?.details||'';
  const contextualPrompt=dimensionStage===1&&priorSituation
    ?'You described the current situation as: “'+priorSituation.slice(0,240)+'”. What is the main obstacle or risk, and what evidence supports it?'
    :dimensionStage===2&&(priorChallenge||priorSituation)
      ?'Given '+(priorChallenge?'the obstacle you identified — “'+priorChallenge.slice(0,200)+'”':'your current situation')+', what measurable outcome would improve this area, by when, and who would own it?'
      :dimensionPrompt(selectedDepartment,selectedDimension,dimensionStage);

  const changeDimension=(dept:number,dim:number,stage=0)=>{setSelectedDepartment(dept);setSelectedDimension(dim);setDimensionStage(stage);setQuestionAnswer('')};
  const saveDimension=async()=>{
    if(!liveMode||dimensionSaving||!questionAnswer.trim())return;
    const scope=activeSpace,key=currentDimensionKey,answer=questionAnswer.trim();
    setDimensionSaving(true);setRemoteError('');
    try{
      const existing=dimensionAnswers.get(key);
      const data=existing
        ?await workRequest('?resource=items&workspace='+encodeURIComponent(scope)+'&id='+existing.id,'PATCH',{revision:existing.revision,title:key,details:answer,status:'open',amount:0,specialist:''})
        :await workRequest('?resource=items&workspace='+encodeURIComponent(scope),'POST',{workspace_id:scope,kind:'dimension',title:key,details:answer});
      if(activeSpaceRef.current!==scope)return;
      setRemoteItems(xs=>existing?xs.map(x=>x.id===existing.id?data.item:x):[data.item,...xs]);
      setQuestionAnswer('');
      if(dimensionStage<2)setDimensionStage(v=>v+1);
      else if(selectedDimension<2)changeDimension(selectedDepartment,selectedDimension+1);
      else if(selectedDepartment<9)changeDimension(selectedDepartment+1,0);
      setNotice('Business Map answer saved to your private company workspace.');
    }catch(e:any){setRemoteError(e.message)}
    finally{setDimensionSaving(false)}
  };

  const locked=authenticated&&!liveMode;
  const overdue=liveMode?remoteItems.filter(x=>x.status==='open'&&x.due_at&&x.due_at<new Date().toISOString().slice(0,10)):[];
  const upcoming=liveMode?remoteItems.filter(x=>x.status==='open'&&x.due_at&&x.due_at>=new Date().toISOString().slice(0,10)).sort((a,b)=>(a.due_at||'').localeCompare(b.due_at||'')):[];
  const openOpportunities=liveMode?remoteItems.filter(x=>x.kind==='opportunity'&&x.status==='open').map(x=>({id:x.id,name:x.title,value:Number(x.amount),done:false})):opportunities.filter(x=>!x.done);
  const openDecisions=liveMode?remoteItems.filter(x=>x.kind==='decision'&&x.status==='open').map(x=>({id:x.id,question:x.title,resolved:false})):decisions.filter(x=>!x.resolved);
  const pendingTasks=liveMode?remoteItems.filter(x=>x.kind==='task'&&x.status==='open').map(x=>({id:x.id,title:x.title,specialist:x.specialist,done:false})):workTasks.filter(x=>!x.done);
  const openPipeline=openOpportunities.reduce((sum,x)=>sum+x.value,0);
  const staleDimensionRecords=liveMode?remoteItems.filter(x=>x.kind==='dimension'&&x.updated_at&&Date.now()-Date.parse(x.updated_at)>90*86400000).slice(0,6):[];
  const missingDimensionCoverage=30-completedDimensions;
  const executivePriorities=liveMode&&recordsComplete&&!remoteLoadingItems?[
    ...overdue.map(x=>({id:x.id,kind:x.kind,title:x.title,reason:'Past due '+x.due_at,source:'Saved '+x.kind+' · '+x.id,section:x.kind==='opportunity'?'opportunities':x.kind==='decision'?'decisions':'team'})),
    ...remoteItems.filter(x=>x.kind==='decision'&&x.status==='open'&&!x.due_at).map(x=>({id:x.id,kind:x.kind,title:x.title,reason:'Decision has no review date',source:'Decision register · '+x.id,section:'decisions'})),
    ...remoteItems.filter(x=>x.kind==='opportunity'&&x.status==='open'&&!x.due_at).map(x=>({id:x.id,kind:x.kind,title:x.title,reason:'Opportunity has no follow-up date',source:'Opportunity register · '+x.id,section:'opportunities'})),
    ...staleDimensionRecords.map(x=>({id:x.id,kind:x.kind,title:x.title,reason:'Business context has not been reviewed in over 90 days',source:'Business Map · '+x.id,section:'map'}))
  ].slice(0,12):[];
  const checkNativeBusiness=async()=>{
    if(!authenticated)return;
    setRemoteError('');
    try{
      const r=await fetch('/api/ixo/session?native_business_probe=1',{cache:'no-store'});
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw Error(d.error||'Native iXo compatibility unavailable');
      setBusinessAnswer('NATIVE iXo COMPATIBILITY CHECK\\nExisting iXo authenticated: '+(d.native_ixo_authenticated?'Yes':'No')+'\\nNative chat read access: '+(d.native_chat_read_available?'Yes':'No')+'\\nCompany-isolated native reasoning: Not yet verified\\nBusiness records transmitted: None\\n\\n'+d.explanation);
    }catch(e:any){setRemoteError(e.message)}
  };
  const askBusinessAi=()=>{
    if(!liveMode||!recordsComplete||remoteLoadingItems||businessQuestion.trim().length<4)return;
    try{setRemoteError('');setBusinessAnswer(reasonFromBusinessRecords(remoteItems,activeSpace,businessQuestion.trim()))}
    catch(e:any){setRemoteError(e.message)}
  };
  const askBusinessModel=async()=>{
    if(!liveMode||!recordsComplete||remoteLoadingItems||businessQuestion.trim().length<4)return;
    const workspace=activeSpace;
    const requestId=++businessAiRequestRef.current;
    setRemoteBusy(true);setRemoteError('');setBusinessAnswer('');
    try{
      const r=await fetch('/api/ixo/session?business_ai=1',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({workspace_id:workspace,question:businessQuestion.trim()}),cache:'no-store'});
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw Error(d.error||'Business model unavailable');
      if(activeSpaceRef.current!==workspace||businessAiRequestRef.current!==requestId)return;
      if(d.company_id!==workspace||typeof d.answer!=='string'||!Array.isArray(d.evidence_ids))throw Error('Invalid company-scoped AI response');
      setBusinessAnswer(d.answer+'\\n\\nEvidence record IDs: '+(d.evidence_ids.join(', ')||'none')+'\\nExternal actions executed: none');
    }catch(e:any){if(activeSpaceRef.current===workspace&&businessAiRequestRef.current===requestId)setRemoteError(e.message)}
    finally{if(businessAiRequestRef.current===requestId)setRemoteBusy(false)}
  };
  const askBusinessRecords=()=>{
    if(!liveMode||!recordsComplete||remoteLoadingItems){setRemoteError('Finish loading this business before searching its evidence.');return}
    const question=businessQuestion.trim();
    if(question.length<3){setRemoteError('Enter a specific business question.');return}
    const scope=activeSpace;
    const stop=new Set(['what','when','where','which','about','have','does','with','from','that','this','your','there','their','would','could','should','business','company','show','tell','please','into','were','been','them','than','then']);
    const terms=[...new Set((question.toLowerCase().match(/[a-z0-9]{3,}/g)||[]).filter(x=>!stop.has(x)))];
    const matches=remoteItems.filter(x=>x.workspace_id===scope).map(x=>{
      const title=x.title.toLowerCase(),details=(x.details||'').toLowerCase(),kind=x.kind.toLowerCase();
      const score=terms.reduce((n,t)=>n+(title.includes(t)?4:0)+(details.includes(t)?1:0)+(kind.includes(t)?2:0),0);
      return {x,score};
    }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,12);
    const selected=remoteSpaces.find(x=>x.id===scope);
    const lines=[
      'MY iXo · ASK MY BUSINESS RECORDS',
      'Company: '+(selected?.name||'Selected company'),
      'Question: '+question,
      'Method: local keyword evidence retrieval; NOT a generative AI answer.',
      'Evidence matches: '+matches.length+(matches.length===12?' (top 12 only)':''),
      ...(matches.length?matches.map(({x})=>'['+x.kind+' '+x.id+'] '+x.title+' | status='+x.status+' | due='+(x.due_at||'not recorded')+' | details='+(x.details||'not recorded').slice(0,500)):['No matching saved records. This does not establish that the answer is no.']),
      'NEXT STEP: Verify the cited records and identify what additional evidence would resolve the question.',
      'No other company or personal iXo memory was queried.'
    ];
    setBusinessAnswer(lines.join('\n'));
  };
  const businessIntelligenceSnapshot=()=>{
    if(!liveMode||!recordsComplete||remoteLoadingItems){setRemoteError('Business intelligence requires a complete company record load.');return}
    const selected=remoteSpaces.find(x=>x.id===activeSpace);
    const rows=remoteItems.filter(x=>x.workspace_id===activeSpace);
    const open=rows.filter(x=>x.status==='open');
    const now=Date.now();
    const due=open.filter(x=>x.due_at&&Date.parse(x.due_at)<now);
    const risks=[
      ...due.map(x=>'OVERDUE ['+x.kind+' '+x.id+'] '+x.title+' — '+x.due_at),
      ...open.filter(x=>['opportunity','decision','project','task'].includes(x.kind)&&!x.due_at).map(x=>'UNSCHEDULED ['+x.kind+' '+x.id+'] '+x.title),
      ...rows.filter(x=>x.kind==='dimension'&&x.updated_at&&now-Date.parse(x.updated_at)>90*86400000).map(x=>'REVALIDATE ['+x.id+'] '+x.title)
    ].slice(0,30);
    const lines=[
      'MY iXo BUSINESS INTELLIGENCE · EVIDENCE SNAPSHOT',
      'Company: '+(selected?.name||'Unknown'),
      'Objective: '+(selected?.objective||'Not recorded'),
      'Data scope: '+activeSpace+' (one company only)',
      'Generated: '+new Date().toISOString(),
      'Record coverage: '+rows.length+' loaded; Business Map '+completedDimensions+'/30 complete; '+startedDimensions+'/30 started.',
      'Open records: '+open.length+'; overdue: '+due.length+'.',
      'PRIORITIES AND GAPS:',
      ...(risks.length?risks:['No overdue, unscheduled or stale records identified by these checks.']),
      'INTERPRETATION: Rule-based operational observations, not native AI inference or verified business conclusions.',
      'NEXT DECISIONS: Review due dates, validate stale facts, and decide which records need specialist investigation.',
      'SECURITY: No external integration invoked; no cross-business or personal memory queried.'
    ];
    setSpecialistBrief(lines.join('\n'));setWorkspace('team');
  };
  const prepareSpecialistBrief=()=>{
    if(!liveMode||!recordsComplete||remoteLoadingItems){setRemoteError('Load all records for this business before preparing a specialist brief.');return}
    const relevant:Record<string,string[]>={Marketing:['dimension','goal','project','note'],Revenue:['opportunity','decision','goal','dimension'],Operations:['project','task','meeting','dimension'],Research:['decision','note','dimension'],Finance:['opportunity','goal','decision','dimension'], 'Chief of Staff':['project','task','decision','meeting','goal']};
    const dept:Record<string,string>={Marketing:'Marketing',Revenue:'Revenue',Operations:'Operations',Research:'Innovation',Finance:'Finance','Chief of Staff':'Strategy'};
    const selected=remoteItems.filter(x=>relevant[specialist]?.includes(x.kind)&&(
      x.kind!=='dimension'||x.title.startsWith(dept[specialist]+' | ')
    )).slice(0,18);
    const gaps=businessDepartments.find(x=>x.name===dept[specialist])?.dimensions.filter(dim=>![0,1,2].every(stage=>dimensionAnswers.has(dimensionKey(dept[specialist],dim,stage))))||[];
    const brief=[
      'SPECIALIST REVIEW DRAFT — NOT AN AI EXECUTION',
      'Company: '+(remoteSpaces.find(x=>x.id===activeSpace)?.name||'Selected company'),
      'Specialist: '+specialist,
      'Scope: read-only analysis; no external writes, sending, spending, or delegation.',
      'Business context: '+(remoteSpaces.find(x=>x.id===activeSpace)?.objective||'No objective saved'),
      'Evidence to review:',
      ...selected.map(x=>'- ['+x.kind+' / '+x.id+'] '+x.title+'; '+(x.details||'no details')+'; status='+x.status+'; due='+(x.due_at||'unset')),
      'Missing business context: '+(gaps.length?gaps.join(', '):'No missing dimension stages detected in this department'),
      'Requested deliverable: Identify 3 prioritized actions, distinguish verified facts from hypotheses, cite the record IDs above, list missing information, and flag every action requiring owner approval.'
    ].join('\n');
    setSpecialistBrief(brief);
  };
  const analyzeDecision=(item:WorkRecord)=>{
    if(!liveMode||remoteLoadingItems||!recordsComplete||item.workspace_id!==activeSpace){setRemoteError('Complete company data must be loaded before reviewing a decision.');return}
    let options='',evidence='';
    try{const d=JSON.parse(item.details||'{}');options=String(d.options||'');evidence=String(d.evidence||'')}catch{evidence=item.details||''}
    const related=remoteItems.filter(x=>x.id!==item.id&&x.kind!=='dimension'&&x.kind!=='note'&&(
      x.title.toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>4).some(w=>item.title.toLowerCase().includes(w))
    )).slice(0,8);
    const output=[
      'BUSINESS DECISION REVIEW — RULE-BASED, NOT AN AI RECOMMENDATION',
      'Decision: '+item.title,
      'Company: '+(remoteSpaces.find(x=>x.id===activeSpace)?.name||'Selected company'),
      'Source: decision record '+item.id+' (revision '+item.revision+')',
      'KNOWN: '+(evidence||'No supporting evidence recorded.'),
      'OPTIONS / TRADEOFFS: '+(options||'No alternatives documented.'),
      'REVIEW DATE: '+(item.due_at||'UNKNOWN — add a decision review date.'),
      'RELATED RECORDS: '+(related.length?related.map(x=>'['+x.kind+' '+x.id+'] '+x.title).join('; '):'None found by title overlap.'),
      'UNKNOWNS: '+[!options&&'What options are being considered?',!evidence&&'What facts support each option?',!item.due_at&&'When will this decision be reviewed?',!related.length&&'Which business goals or projects does this affect?'].filter(Boolean).join(' '),
      'NEXT STEP: Compare measurable outcomes, downside risks, reversibility, dependencies and decision owner before selecting an option.',
      'HUMAN CONTROL: This review does not choose, execute, approve or communicate a decision.'
    ].join('\n');
    setDecisionAnalysis(output);setDecisionAnalysisId(item.id);
  };
  const proposeSpecialistAction=async()=>{
    if(!liveMode||!recordsComplete||remoteLoadingItems||remoteBusy||!proposalTitle.trim()||!proposalRationale.trim())return;
    const scope=activeSpace;
    setRemoteBusy(true);setRemoteError('');
    try{
      const details=JSON.stringify({type:'approval_proposal',rationale:proposalRationale.trim(),proposed_at:new Date().toISOString(),approval:'pending',external_execution:false});
      if(details.length>4000)throw Error('Proposal rationale is too long');
      const d=await workRequest('?resource=items&workspace='+encodeURIComponent(scope),'POST',{workspace_id:scope,kind:'task',title:proposalTitle.trim(),details,specialist,status:'paused'});
      if(activeSpaceRef.current===scope){setRemoteItems(xs=>[d.item,...xs]);setProposalTitle('');setProposalRationale('');setNotice('Proposed action saved for owner review. Nothing was executed.')}
    }catch(e:any){setRemoteError(e.message)}finally{setRemoteBusy(false)}
  };
  const reviewSpecialistProposal=async(item:WorkRecord,approved:boolean)=>{
    if(!liveMode||remoteBusy||item.workspace_id!==activeSpace||item.status!=='paused')return;
    let payload:any;try{payload=JSON.parse(item.details)}catch{return}
    if(payload.type!=='approval_proposal'||payload.approval!=='pending')return;
    const scope=activeSpace;setRemoteBusy(true);setRemoteError('');
    try{
      const details=JSON.stringify({...payload,approval:approved?'approved_for_manual_work':'rejected',reviewed_at:new Date().toISOString(),external_execution:false});
      const d=await workRequest('?resource=items&workspace='+encodeURIComponent(scope)+'&id='+item.id,'PATCH',{revision:item.revision,status:approved?'open':'done',title:item.title,details,amount:item.amount,specialist:item.specialist,due_at:item.due_at});
      if(activeSpaceRef.current===scope){setRemoteItems(xs=>xs.map(x=>x.id===item.id?d.item:x));setNotice(approved?'Approved for manual work only. No external action executed.':'Proposal rejected and closed.')}
    }catch(e:any){setRemoteError(e.message)}finally{setRemoteBusy(false)}
  };
  const addTask=async()=>{if(!taskText.trim()||locked||remoteBusy)return;if(liveMode){const saved=await saveRemoteItem('task',taskText,0,specialist,taskDue||null);if(saved){setTaskText('');setTaskDue('')}return}setWorkTasks(items=>[...items,{id:Date.now(),title:taskText.trim(),specialist,done:false}]);setTaskText('');setWorkMode('team')};
  const exportWorkspace=async()=>{if(authenticated){
    if(!liveMode||remoteLoadingItems||exportBusy){setNotice('Wait for the selected business to finish loading before exporting.');return}
    const scope=activeSpace;setExportBusy(true);setRemoteError('');
    try{
      const all:WorkRecord[]=[];let offset=0,complete=false;
      for(let page=0;page<100;page++){
        const d=await workRequest('?resource=items&workspace='+encodeURIComponent(scope)+'&offset='+offset);
        if(activeSpaceRef.current!==scope)throw Error('Business changed during export. Please retry.');
        all.push(...(d.items||[]));if(!d.has_more){complete=true;break}
        if(!Number.isSafeInteger(d.next_offset)||d.next_offset<=offset)throw Error('Invalid pagination response');
        offset=d.next_offset;
      }
      if(!complete)throw Error('Export exceeded the safe record limit. No partial export was created.');
      const selected=remoteSpaces.find(x=>x.id===scope);
      if(!selected||all.some(x=>x.workspace_id!==scope))throw Error('Company scope validation failed');
      const payload={format:'myixo-work-owner-export',version:1,exportedAt:new Date().toISOString(),workspace:selected,items:all};
      const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
      const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='myixo-business-'+scope+'.json';a.click();URL.revokeObjectURL(url);
      setNotice('Export prepared for this business only. Store the downloaded file securely; it contains confidential information.');
    }catch(e:any){setRemoteError(e.message)}finally{setExportBusy(false)}
    return
  }
    const data={version:1,company,objective,opportunities,decisions,workTasks,exportedAt:new Date().toISOString()};
    const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='myixo-work-session.json';a.click();URL.revokeObjectURL(url);
  };
  const importWorkspace=async(file:File|undefined)=>{
    if(!file)return;
    if(authenticated){setNotice('Import is disabled for authenticated business records.');return}
    try{
      if(file.size>200000)throw Error('File is too large');
      const d=JSON.parse(await file.text());
      if(d.version!==1||typeof d.company!=='string'||typeof d.objective!=='string'||!Array.isArray(d.opportunities)||!Array.isArray(d.decisions)||!Array.isArray(d.workTasks))throw Error('Invalid workspace file');
      if(d.opportunities.length>200||d.decisions.length>200||d.workTasks.length>200)throw Error('Too many records');
      setCompany(d.company.slice(0,200));setObjective(d.objective.slice(0,2000));
      setOpportunities(d.opportunities.filter((x:any)=>typeof x.id==='number'&&typeof x.name==='string'&&typeof x.value==='number'&&Number.isFinite(x.value)&&typeof x.done==='boolean').map((x:any)=>({...x,name:x.name.slice(0,500)})));
      setDecisions(d.decisions.filter((x:any)=>typeof x.id==='number'&&typeof x.question==='string'&&typeof x.resolved==='boolean').map((x:any)=>({...x,question:x.question.slice(0,500)})));
      setWorkTasks(d.workTasks.filter((x:any)=>typeof x.id==='number'&&typeof x.title==='string'&&typeof x.specialist==='string'&&typeof x.done==='boolean').map((x:any)=>({...x,title:x.title.slice(0,500),specialist:x.specialist.slice(0,100)})));
      setNotice('Workspace imported for this session. It is not synced to the cloud.');
    }catch{setNotice('Import failed. Choose a valid MY iXo workspace export.')}
  };
  const loadSample=()=>{if(authenticated){setNotice('Switch to an unsigned-in demonstration session to load fictional data.');return}
    setCompany('Northstar Growth Group');setObjective('Increase profitable growth while reducing executive workload');
    setOpportunities([{id:101,name:'Enterprise proposal · Meridian',value:42000,done:false},{id:102,name:'Renewal · Oakridge',value:27500,done:false},{id:103,name:'Agency partnership · Atlas',value:12500,done:false}]);
    setDecisions([{id:201,question:'Should we introduce a premium service tier?',resolved:false},{id:202,question:'Which reporting workflows should we automate first?',resolved:false}]);
    setWorkTasks([{id:301,title:'Review funnel conversion drop-off',specialist:'AI CRO',done:false},{id:302,title:'Prepare executive growth priorities',specialist:'AI CMO',done:false},{id:303,title:'Assess weekly reporting duplication',specialist:'Operations',done:false}]);
    setShowSample(true);setWorkspace('overview');setNotice('Illustrative demo loaded. All records are fictional.');
  };
  const addOpportunity=async()=>{if(locked||remoteBusy)return;if(liveMode){const saved=await saveRemoteItem('opportunity',opportunity,Number(amount),'',opportunityDue||null);if(saved){setOpportunity('');setAmount('');setOpportunityDue('')}return}const n=Number(amount);if(!opportunity.trim()||!Number.isFinite(n)||n<0)return;setOpportunities(items=>[...items,{id:Date.now(),name:opportunity.trim(),value:n,done:false}]);setOpportunity('');setAmount('')};
  const addDecision=async()=>{if(!decision.trim()||locked||remoteBusy)return;if(liveMode){const saved=await saveRemoteItem('decision',decision,0,'',decisionDue||null,JSON.stringify({options:decisionOptions,evidence:decisionEvidence}));if(saved){setDecision('');setDecisionDue('');setDecisionOptions('');setDecisionEvidence('')}return}setDecisions(items=>[...items,{id:Date.now(),question:decision.trim(),resolved:false}]);setDecision('')};
  const currency=(n:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(n);
  const contribution=revenue*lift/100*margin/100;
  const timeValue=hours*hourValue*52;
  const topics={revenue:'Recover overdue revenue opportunities',pricing:'Evaluate a pricing decision',operations:'Investigate duplicated reporting work'};
  const selectedBusiness=remoteSpaces.find(x=>x.id===activeSpace);
  const hasBusiness=remoteSpaces.length>0;
  const showBusinessWelcome=!workStarted&&!hasBusiness;
  return <section className="workHome" aria-label="My Work">
    {showBusinessWelcome&&<div className="workWelcome workWelcomeMatched"><nav className="workWelcomeNav" aria-label="My Work quick navigation">{([['company','MY BUSINESS'],['notes','MEMORY'],['today','TODAY'],['mirror','MIRROR'],['decisions','DECISIONS'],['map','BUSINESS MAP']] as const).map(([id,label])=><button key={id} className={id==='company'?'active':''} onClick={()=>{setWorkStarted(true);setWorkspace(id)}}>{label}</button>)}<button className="workWelcomeNavAction" onClick={()=>{setWorkStarted(true);setWorkspace('team')}}>MY AI TEAM</button></nav><div className="workWelcomeHero"><div className="eyebrow">BUSINESS INTELLIGENCE, MADE VISIBLE</div><h1>BUILD YOUR <span>Business iXo</span></h1><p className="workWelcomeSubtitle">iXo learns how your business works — so you can make better decisions.</p></div><div className="workWelcomeLayout"><div className="workWelcomePanel workWelcomeIntro"><div className="eyebrow">YOUR BUSINESS, UNDERSTOOD</div><h2>Your business iXo becomes more useful as it learns how your company works.</h2><p>{nativeWorkLoading?"Loading your existing iXo Work knowledge…":nativeWorkFactCount>0?nativeWorkFactCount+" existing iXo Work facts found. "+nativeEvidenceDimensions+" of 30 business dimensions have matching evidence. Explore what iXo already knows, then fill genuine gaps.":"Your existing iXo Work facts will appear here when available. Build the remaining Business Map knowledge one answer at a time."}</p><button className="primary" onClick={()=>{setWorkStarted(true);setWorkspace(authenticated?'company':'map')}}>Build My Business iXo →</button><p className="workMuted">Your personal My Life memory stays separate. Sign in to save business answers securely across devices.</p></div><div className="workWelcomePanel workWelcomeChart"><div className="businessWheel" aria-label={"Business intelligence map preview, "+nativeEvidenceDimensions+" dimensions with iXo evidence"} style={{width:"100%",maxWidth:"360px",aspectRatio:"1 / 1",margin:"0 auto"}}><svg viewBox="0 0 520 520" role="img" aria-label="Business Map preview with ten departments and thirty dimensions">{businessDepartments.flatMap((dept,di)=>dept.dimensions.map((dimension,dj)=>{const a=di*36;return <path key={dept.name+dimension} d={segmentPath(80+dj*44,119+dj*44,a,a+36)} fill={departmentChartFill(dept.name)} stroke="#4a4130" strokeWidth="1.5"/>}))}<circle cx="260" cy="260" r="76" fill="#171612" stroke="#5c4c2d" strokeWidth="2"/><text x="260" y="255" textAnchor="middle" fill="#dfb44e" fontSize="34">{nativeWorkFactCount}</text><text x="260" y="281" textAnchor="middle" fill="#b6ad9e" fontSize="12">WORK FACTS</text><text x="260" y="302" textAnchor="middle" fill="#c2a568" fontSize="11">{nativeEvidenceDimensions} WITH IXO FACTS</text></svg>{businessDepartments.map((dept,i)=>{const angle=(i*36+18-90)*Math.PI/180;return <span key={dept.name} className="businessWheelLabel" style={{left:(50+41*Math.cos(angle))+'%',top:(50+41*Math.sin(angle))+'%',pointerEvents:"none"}}>{dept.name}</span>})}</div></div></div></div>}
    {!showBusinessWelcome&&<><div className="workHeaderRow"><div className="workHeaderCopy"><div className="eyebrow">MY WORK · EXECUTIVE INTELLIGENCE</div><h1>Clarity for your business.</h1><p className="workIntro">A dedicated space for decisions, growth and the work that matters. Business intelligence stays separate from your private My Life context.</p></div><div className="workHeaderActions" aria-label="Business intelligence shortcuts">{([['today','Today'],['mirror','Mirror'],['team','My AI Team']] as const).map(([id,label])=><button key={id} className={workspace===id?'active':''} onClick={()=>setWorkspace(id)}>{label}</button>)}</div></div>
    <div className="workNavigation workNavigationSingle" aria-label="My Work sections">{([['overview','Overview'],['company','My Business'],['opportunities','Opportunities'],['goals','Goals'],['projects','Projects'],['meetings','Meetings'],['decisions','Decisions'],['map','Business Map']] as const).map(([id,label])=><button key={id} className={workspace===id?'active':''} onClick={()=>setWorkspace(id)}>{label}</button>)}<details className="workDataMenu"><summary className={workspace==='notes'||workspace==='data'?'active':''}>Data &amp; Memory</summary><div className="workDataMenuItems"><button className={workspace==='notes'?'active':''} onClick={e=>{setWorkspace('notes');e.currentTarget.closest('details')?.removeAttribute('open')}}>Business Memory</button><button className={workspace==='data'?'active':''} onClick={e=>{setWorkspace('data');e.currentTarget.closest('details')?.removeAttribute('open')}}>Data Management</button></div></details></div>

    {workspace==='company'&&authenticated&&remoteStatus==='loading'&&<div className="workSessionNote" role="status">Connecting to secure business storage…</div>}{workspace==='company'&&authenticated&&remoteStatus==='error'&&<div className="workSessionNote" role="status">Business storage could not be reached. Editing is disabled until the connection succeeds.</div>}
    {workspace==='company'&&remoteLoadingItems&&<p role="status">Loading this company's records…</p>}
    {['overview','opportunities','decisions','team'].includes(workspace)&&authenticated&&!!activeSpace&&!recordsComplete&&!remoteLoadingItems&&remoteError&&<div className="connectError" role="alert">Business records could not be fully loaded. Totals and analysis are unavailable until loading succeeds. Do not rely on incomplete figures for financial decisions.</div>}
    {workspace==='company'&&remoteError&&<div className="connectError" role="alert">{remoteError}<button onClick={()=>setRemoteError('')}>Dismiss</button></div>}
    {authenticated&&remoteSpaces.length>0&&<label className="workField">Active business<select value={activeSpace} onChange={e=>{setRemoteItems([]);setActiveSpace(e.target.value);setShowSample(false);setNotice('');setCompany('');setObjective('');setQuestionAnswer('');setSpecialistBrief('');setDecisionAnalysis('');setDecisionAnalysisId('')}}>{remoteSpaces.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
    {workspace==='data'&&<section className="workCard" aria-label="Business data management"><div className="eyebrow">DATA MANAGEMENT</div><h2>Export and demo data</h2><p className="workMuted">Manage a copy of your business records or a fictional demonstration session. Importing demo data is available only while signed out; it never overwrites authenticated business records.</p><div className="workToolbar"><button disabled={authenticated} onClick={loadSample}>Load executive demo</button><button onClick={()=>void exportWorkspace()} disabled={exportBusy||remoteLoadingItems||(authenticated&&!liveMode)}>{exportBusy?'Preparing export…':authenticated?'Export this business':'Export demo session'}</button><label className="workImport">Import demo session<input disabled={authenticated} type="file" accept="application/json,.json" onChange={e=>{void importWorkspace(e.target.files?.[0]);e.target.value=''}}/></label></div></section>}
    {workspace==='overview'&&liveMode&&<div className="workCard"><div className="eyebrow">CEO COMMAND CENTER · SOURCE-BACKED ATTENTION</div><h2>What needs your attention?</h2><p className="workMuted">Prioritized by overdue dates, then missing review dates. These are transparent rules from your saved company records, not generated AI judgments.</p>{executivePriorities.map(x=><div className="workSelection" key={x.id}><strong>{x.title}</strong><p>{x.reason}</p><small>{x.source}</small><button onClick={()=>setWorkspace(x.section as 'opportunities'|'decisions'|'team')}>Review →</button></div>)}{executivePriorities.length===0&&<p className="workMuted">No overdue or undated decision/opportunity records detected. This does not imply the business has no risks.</p>}</div>}
    {workspace==='overview'&&<div className="workStats"><div><small>Open pipeline</small><strong>{currency(openPipeline)}</strong><span>{openOpportunities.length} opportunities</span></div><div><small>Decisions pending</small><strong>{openDecisions.length}</strong><span>Awaiting review</span></div><div><small>Team assignments</small><strong>{pendingTasks.length}</strong><span>Active planning tasks</span></div></div>}
    {workspace==='company'&&authenticated&&<section className="workCard"><div className="eyebrow">BUSINESS KNOWLEDGE</div><h2>Your iXo business context</h2><p className="workMuted">{nativeWorkLoading?'Loading existing iXo Work memory…':nativeWorkFactCount+' Work facts connected from regular iXo.'} View, search, edit or delete source facts on the Business Memory page. Edits and deletions update regular iXo through its API.</p><button onClick={()=>setWorkspace('notes')}>Open Business Memory →</button></section>}
    {workspace==='company'&&authenticated&&remoteSpaces.length>0&&<section className="workCard"><div className="eyebrow">BUSINESS KNOWLEDGE · IXO API ONLY</div><h2>Refresh business knowledge from iXo</h2><p className="workMuted">Your saved business information remains available without a full sync on each visit. Refresh manually to check regular iXo for new facts explicitly scoped to this company. Already imported source IDs are skipped; unscoped and other-company facts stay separate. Regular iXo is the only external business-data source.</p><button className="primary" disabled={!liveMode||businessMemoryImportBusy||businessMemoryBusy||remoteLoadingItems||!recordsComplete} onClick={()=>void syncBusinessMemoryFromIxo()}>{businessMemoryImportBusy?'Refreshing from iXo…':'Refresh from iXo'}</button>{businessMemoryImportBusy&&<p role="status">Checking iXo memory pages for new company-scoped facts…</p>}{businessMemoryError&&<p role="alert">{businessMemoryError}</p>}{businessMemoryImportMessage&&<p role="status">{businessMemoryImportMessage}</p>}</section>}
    {workspace==='company'&&<div className="workCard"><div className="eyebrow">MY BUSINESS · WORKSPACE PROFILE</div><h2>Start with what matters.</h2><p className="workMuted">Set the context for this planning session. This is not yet connected to a company knowledge graph.</p><label className="workField">Company or project name<input value={company} onChange={e=>setCompany(e.target.value)} placeholder="Your company"/></label><label className="workField">Primary business objective<textarea value={objective} onChange={e=>setObjective(e.target.value)} placeholder="What are you trying to improve?"/></label><div className="workSelection">{company||'Unnamed business'} · {objective||'Add an objective to focus your work.'}</div><button className="primary" disabled={remoteBusy||!company.trim()||!authenticated} onClick={()=>void saveSpace()}>Create private business workspace</button>{remoteSpaces.length>0&&<p className="workMuted">Saved businesses: {remoteSpaces.map(x=>x.name).join(' · ')}</p>}</div>}
    {workspace==='projects'&&<div className="workCard">{nativeSectionPanel('projects')}<div className="eyebrow">PROJECTS · EXECUTION & ACCOUNTABILITY</div><h2>Connect work to outcomes.</h2><p className="workMuted">Track company-scoped initiatives and their intended results. These are MY iXo records, not yet synchronized with external project-management systems.</p><label className="workField">Project or initiative<input value={projectTitle} onChange={e=>setProjectTitle(e.target.value)} placeholder="Launch new customer onboarding"/></label><label className="workField">Expected outcome, owner and dependencies<textarea value={projectOutcome} onChange={e=>setProjectOutcome(e.target.value)} placeholder="What success looks like, who owns it, and what could block progress"/></label><label className="workField">Target date<input type="date" value={projectDue} onChange={e=>setProjectDue(e.target.value)}/></label><button className="primary" disabled={!liveMode||remoteBusy||!projectTitle.trim()} onClick={()=>{void (async()=>{if(await saveRemoteItem('project',projectTitle,0,'',projectDue||null,projectOutcome)){setProjectTitle('');setProjectOutcome('');setProjectDue('')}})()}}>Save project</button><div className="workItems">{remoteItems.filter(x=>x.kind==='project').map(x=><article className="workSelection" key={x.id}><strong>{x.title}</strong><p>{x.details||'No outcome documented yet'}</p><small>{x.due_at?'Target '+x.due_at+' · ':''}{x.status} · Source: saved project {x.id}</small><button disabled={remoteBusy} onClick={()=>void updateRemoteItem(x,x.status==='done'?'open':'done')}>{x.status==='done'?'Reopen':'Mark complete'}</button></article>)}</div></div>}
    {workspace==='meetings'&&<div className="workCard">{nativeSectionPanel('meetings')}<div className="eyebrow">MEETING INTELLIGENCE · DECISIONS & FOLLOW-THROUGH</div><h2>Make meetings actionable.</h2><p className="workMuted">Record agendas, decisions, commitments and next steps. No recording, transcription or automatic calendar access is implied.</p><label className="workField">Meeting title<input value={meetingTitle} onChange={e=>setMeetingTitle(e.target.value)} placeholder="Weekly leadership review"/></label><label className="workField">Agenda, decisions and action owners<textarea value={meetingNotes} onChange={e=>setMeetingNotes(e.target.value)} placeholder="Agenda, evidence reviewed, decisions made, who will do what and by when"/></label><label className="workField">Meeting date<input type="date" value={meetingDate} onChange={e=>setMeetingDate(e.target.value)}/></label><button className="primary" disabled={!liveMode||remoteBusy||!meetingTitle.trim()} onClick={()=>{void (async()=>{if(await saveRemoteItem('meeting',meetingTitle,0,'',meetingDate||null,meetingNotes)){setMeetingTitle('');setMeetingNotes('');setMeetingDate('')}})()}}>Save meeting record</button><div className="workItems">{remoteItems.filter(x=>x.kind==='meeting').map(x=><article className="workSelection" key={x.id}><strong>{x.title}</strong><p>{x.details||'No notes saved'}</p><small>{x.due_at||'Date not set'} · Source: meeting {x.id}</small></article>)}</div></div>}
    {workspace==='goals'&&<div className="workCard">{nativeSectionPanel('goals')}<div className="eyebrow">OBJECTIVES & GOALS</div><h2>Define the result, not just the activity.</h2><p className="workMuted">Company-scoped goals are saved as durable records. Quantified progress requires a measurable target and source data; this register does not invent a completion percentage.</p><div className="workEntry"><input aria-label="Business goal" value={goal} onChange={e=>setGoal(e.target.value)} placeholder="e.g. Increase gross margin to 35% by Q2"/><button className="primary" disabled={locked||remoteBusy||!goal.trim()} onClick={()=>{if(liveMode){void saveRemoteItem('goal',goal)}else{setNotice('Create a private business workspace to save goals.')}setGoal('')}}>Save goal</button></div>{remoteItems.filter(x=>x.kind==='goal').map(x=><div className="workSelection" key={x.id}><strong>{x.title}</strong> · {x.status}<button disabled={remoteBusy} onClick={()=>void updateRemoteItem(x,x.status==='done'?'open':'done')}>{x.status==='done'?'Reopen':'Mark achieved'}</button></div>)}</div>}
    {workspace==='opportunities'&&<div className="workCard"><div className="eyebrow">REVENUE OPPORTUNITIES</div><h2>Keep valuable follow-ups visible.</h2><p className="workMuted">Create and close opportunities in the selected business workspace. Values are potential contract value, not booked revenue.</p><div className="workEntry"><input aria-label="Opportunity name" value={opportunity} onChange={e=>setOpportunity(e.target.value)} placeholder="Opportunity or follow-up"/><input aria-label="Follow-up date" type="date" value={opportunityDue} onChange={e=>setOpportunityDue(e.target.value)}/><input aria-label="Potential value" type="number" min="0" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="Potential $"/><button className="primary" disabled={locked||remoteBusy||!opportunity.trim()||!amount||Number(amount)<0} onClick={addOpportunity}>Add opportunity</button></div><div className="workMetric">{currency(openOpportunities.reduce((sum,x)=>sum+x.value,0))}<small>Open potential contract value · {openOpportunities.length} opportunities</small></div><div className="workItems">{(liveMode?remoteItems.filter(x=>x.kind==='opportunity').map(x=>({id:x.id,name:x.title,value:Number(x.amount),done:x.status==='done',remote:x})):opportunities.map(x=>({...x,remote:null}))).map(item=><label key={item.id}><input type="checkbox" checked={item.done} disabled={remoteBusy||remoteLoadingItems||item.remote?.status==='paused'} onChange={e=>item.remote?void updateRemoteItem(item.remote,e.target.checked?'done':'open'):setOpportunities(items=>items.map(x=>x.id===item.id?{...x,done:e.target.checked}:x))}/><span className={item.done?'completed':''}>{item.name}</span><strong>{currency(item.value)}</strong>{!item.remote&&<button aria-label={'Remove '+item.name} onClick={()=>setOpportunities(items=>items.filter(x=>x.id!==item.id))}>Remove</button>}</label>)}</div>{(liveMode?remoteItems.filter(x=>x.kind==='opportunity').length===0:opportunities.length===0)&&<p className="workMuted">No opportunities added yet.</p>}</div>}
    {workspace==='decisions'&&<div className="workCard">{nativeSectionPanel('decisions')}<div className="eyebrow">BUSINESS DECISION REGISTER</div><h2>Decisions worth following through.</h2><p className="workMuted">Capture decisions and mark them resolved. Native business-scoped AI reasoning is not yet connected.</p><label className="workField">Options and trade-offs<textarea value={decisionOptions} onChange={e=>setDecisionOptions(e.target.value)} placeholder="Option A vs. option B; costs, benefits and reversibility"/></label><label className="workField">Evidence and unknowns<textarea value={decisionEvidence} onChange={e=>setDecisionEvidence(e.target.value)} placeholder="What is known, what is assumed, and what needs validation?"/></label><div className="workEntry"><input aria-label="Decision review date" type="date" value={decisionDue} onChange={e=>setDecisionDue(e.target.value)}/><input aria-label="Business decision" value={decision} onChange={e=>setDecision(e.target.value)} placeholder="What do you need to decide?"/><button className="primary" disabled={locked||remoteBusy||!decision.trim()} onClick={addDecision}>Save decision</button></div><div className="workItems">{(liveMode?remoteItems.filter(x=>x.kind==='decision').map(x=>({id:x.id,question:x.title,resolved:x.status!=='open',remote:x})):decisions.map(x=>({...x,remote:null}))).map(item=><label key={item.id}><input type="checkbox" checked={item.resolved} onChange={e=>item.remote?void updateRemoteItem(item.remote,e.target.checked?'done':'open'):setDecisions(items=>items.map(x=>x.id===item.id?{...x,resolved:e.target.checked}:x))}/><span className={item.resolved?'completed':''}>{item.question}{item.remote?.details&&(()=>{try{const d=JSON.parse(item.remote.details);return <small style={{display:'block',whiteSpace:'pre-wrap',opacity:.8}}>{d.options?'Options: '+d.options+' · ':''}{d.evidence?'Evidence / unknowns: '+d.evidence:''}</small>}catch{return <small style={{display:'block'}}>{item.remote.details}</small>}})()}</span>{item.remote&&<button type="button" disabled={remoteLoadingItems||!recordsComplete} onClick={()=>analyzeDecision(item.remote)}>Analyze evidence</button>}{!item.remote&&<button aria-label={'Remove '+item.question} onClick={()=>setDecisions(items=>items.filter(x=>x.id!==item.id))}>Remove</button>}</label>)}</div>{(liveMode?remoteItems.filter(x=>x.kind==='decision').length===0:decisions.length===0)&&<p className="workMuted">No decisions added yet.</p>}{decisionAnalysis&&remoteItems.some(x=>x.id===decisionAnalysisId)&&<div className="workCard"><h3>Decision evidence review</h3><p className="workMuted">Transparent record-backed analysis. No external actions or native model calls.</p><textarea readOnly rows={12} aria-label="Decision evidence review" value={decisionAnalysis}/><button onClick={()=>{setDecisionAnalysis('');setDecisionAnalysisId('')}}>Close review</button></div>}</div>}
    {workspace==='map'&&<div className="workCard"><div className="eyebrow">BUILD YOUR BUSINESS iXo · INTELLIGENCE MAP</div><h2>How well does iXo understand your business?</h2><p className="workMuted">Ten business departments. Thirty areas of understanding. The wheel now shows all iXo Work facts grouped into ten departments. Brighter gold indicates more facts; saved business-map answers remain tracked separately. Unmatched facts are provisionally assigned to Operations for review.</p>{nativeWorkLoading&&<p role="status">Loading existing Work knowledge from iXo…</p>}{nativeWorkError&&<p role="alert">Native iXo Work knowledge: {nativeWorkError}</p>}{!nativeWorkLoading&&<p className="workSelection">Native iXo Work knowledge: <strong>{nativeWorkFactCount} facts retrieved · {nativeEvidenceDimensions}/30 dimensions with matching evidence</strong>{nativeWorkEvidenceAvailable?' · Available as business-map evidence':' · No Work facts returned by the memory endpoint yet'}</p>}{nativeWorkEvidenceAvailable&&<details><summary>View native iXo Work evidence ({nativeWorkFactCount})</summary><div className="workItems">{nativeWorkFacts.slice(0,100).map(f=><article className="workSelection" key={f.id}>{f.value}</article>)}{nativeWorkFactCount>100&&<p className="workMuted">Showing the first 100 source facts.</p>}</div></details>}<div className="businessMapLayout"><div className="businessWheel" aria-label={completedDimensions+' of 30 business dimensions completed'}><svg viewBox="0 0 520 520" role="img" aria-label="Business intelligence map with ten departments and thirty dimensions">{businessDepartments.flatMap((dept,di)=>dept.dimensions.map((dimension,dj)=>{const count=[0,1,2].filter(stage=>dimensionAnswers.has(dimensionKey(dept.name,dimension,stage))).length;const done=count===3;const a=di*36;return <path key={dept.name+dimension} d={segmentPath(80+dj*44,119+dj*44,a,a+36)} fill={done?'#e8c15f':count>0?'#cba14a':departmentChartFill(dept.name)} stroke="#1a1916" strokeWidth="1.5"/>}))}<circle cx="260" cy="260" r="76" fill="#171612" stroke="#5c4c2d" strokeWidth="2"/><text x="260" y="255" textAnchor="middle" fill="#dfb44e" fontSize="34">{nativeWorkFactCount}</text><text x="260" y="281" textAnchor="middle" fill="#b6ad9e" fontSize="12">WORK FACTS</text></svg>{businessDepartments.map((d,i)=>{const angle=(i*36+18-90)*Math.PI/180;return <button key={d.name} type="button" className={'businessWheelLabel'+(selectedDepartment===i?' active':'')} style={{left:(50+44*Math.cos(angle))+'%',top:(50+44*Math.sin(angle))+'%'}} onClick={()=>changeDimension(i,0)}>{d.name}</button>})}</div><div className="businessDimensionPanel"><div className="eyebrow">{businessDepartments[selectedDepartment].name.toUpperCase()}</div><h3>Build this department's intelligence</h3><div className="businessDimensionButtons">{businessDepartments[selectedDepartment].dimensions.map((dimension,i)=><button key={dimension} className={selectedDimension===i?'active':''} onClick={()=>changeDimension(selectedDepartment,i)}>{[0,1,2].every(stage=>dimensionAnswers.has(dimensionKey(businessDepartments[selectedDepartment].name,dimension,stage)))?'✓ ':''}{dimension}</button>)}</div><p className="workMuted">{startedDimensions} dimensions started · {completedDimensions} fully covered. Coverage is not a business health score.</p><p className="workMuted"><strong>{selectedDepartmentFacts.length} Work facts assigned to {businessDepartments[selectedDepartment].name}.</strong> {selectedDepartmentFacts.filter(f=>f.confidence==='needs review').length} need classification review. Assignment is based on iXo memory text, not a verified business assessment.</p><details><summary>View all {selectedDepartmentFacts.length} facts in this area</summary><div className="workItems">{selectedDepartmentFacts.map(f=><div className="workSelection" key={f.id}>{f.value}{f.confidence==='needs review'&&<small> · Provisional classification</small>}</div>)}</div></details><p className="workMuted">{selectedNativeEvidence.length} matching native iXo Work facts for this dimension · {nativeEvidenceDimensions}/30 dimensions have source evidence. These matches are keyword-based and may need review.</p>{selectedNativeEvidence.length>0&&<details><summary>Existing iXo evidence for this dimension ({selectedNativeEvidence.length})</summary>{selectedNativeEvidence.slice(0,30).map(f=><div className="workSelection" key={f.id}>{f.value}</div>)}</details>}<div className="businessDimensionButtons">{['Current situation','Challenges & evidence','Goals & measures'].map((name,i)=><button key={name} className={dimensionStage===i?'active':''} onClick={()=>{setDimensionStage(i);setQuestionAnswer('')}}>{dimensionAnswers.has(dimensionKey(businessDepartments[selectedDepartment].name,businessDepartments[selectedDepartment].dimensions[selectedDimension],i))?'✓ ':''}{name}</button>)}</div><p className="workMuted">{contextualPrompt}</p>{currentMapSuggestions.length>0&&<div className="workSelection"><strong>Existing iXo evidence for this area · {currentMapSuggestions.length}</strong><p className="workMuted">These facts were approved for this company. Review before using them in an answer; they do not automatically complete the Business Map.</p>{currentMapSuggestions.map(item=><div key={item.id}><p>{item.title}</p><button disabled={!liveMode||dimensionSaving} onClick={()=>setQuestionAnswer(x=>x.trim()?x+'\\n'+item.title:item.title)}>Use in my answer</button></div>)}</div>}{currentDimensionRecord&&<p className="workMuted">Previously saved: {currentDimensionRecord.details} · Last updated {new Date((currentDimensionRecord as any).updated_at||Date.now()).toLocaleDateString()}</p>}<label className="workField">Your answer<textarea value={questionAnswer} onChange={e=>setQuestionAnswer(e.target.value)} placeholder="Include examples or measurable evidence when available..."/></label><button className="primary" disabled={!liveMode||dimensionSaving||!questionAnswer.trim()||remoteLoadingItems} onClick={()=>void saveDimension()}>{dimensionSaving?'Saving…':currentDimensionRecord?'Update answer & continue →':'Save answer & continue →'}</button><p className="workMuted">Each answer is saved independently to the selected company, with a revision. Saving must succeed before advancing. Review and correct answers at any time.</p></div></div></div>}
    {workspace==='notes'&&<div className="workCard"><div className="eyebrow">BUSINESS MEMORY</div><h3>Existing iXo Work memory</h3><section className="workSelection"><strong>Native iXo write compatibility test</strong><p className="workMuted">Run one authenticated test using your current signed-in session. It attempts to create a clearly labeled Work test fact in regular iXo. It will not change the app’s normal saving behavior. The test fact may remain in iXo until deleted.</p><button disabled={nativeWriteTestBusy||!authenticated} onClick={()=>void testNativeIxoCreation()}>{nativeWriteTestBusy?"Testing iXo write…":"Test native iXo memory creation"}</button>{nativeWriteTestResult&&<p role="status">{nativeWriteTestResult}</p>}</section><p className="workMuted">Changes here are saved directly to regular iXo through its API. Deletions also remove the original fact from regular iXo.</p>{nativeWorkLoading&&<p role="status">Loading Work memory from iXo…</p>}{nativeWorkError&&<p role="alert">{nativeWorkError}</p>}{nativeMutationError&&<p role="alert">{nativeMutationError}</p>}<p className="workMuted">{nativeWorkFactCount} Work facts retrieved from regular iXo.</p><input aria-label="Search Work memory" placeholder="Search existing Work facts" value={nativeMemorySearch} onChange={e=>setNativeMemorySearch(e.target.value)}/><div className="workItems">{nativeWorkFacts.filter(f=>f.value.toLowerCase().includes(nativeMemorySearch.trim().toLowerCase())).map(f=><article className="workSelection" key={f.id}>{nativeEditId===f.id?<><textarea aria-label="Edit iXo Work fact" value={nativeEditValue} onChange={e=>setNativeEditValue(e.target.value)}/><button disabled={nativeMutationBusy||f.revision<1} onClick={()=>void mutateNativeWorkFact(f.id,'PATCH')}>Save to iXo</button><button disabled={nativeMutationBusy} onClick={()=>setNativeEditId('')}>Cancel</button>{f.revision<1&&<small>Source revision unavailable; editing disabled to protect against overwrites.</small>}</>:<><p>{f.value}</p><button disabled={nativeMutationBusy||f.revision<1} onClick={()=>{setNativeEditId(f.id);setNativeEditValue(f.value);setNativeMutationError('')}}>Edit</button><button disabled={nativeMutationBusy} onClick={()=>void mutateNativeWorkFact(f.id,'DELETE')}>Delete from iXo</button></>}</article>)}</div><h2>What should iXo remember about this business?</h2><p className="workMuted">Save important operating facts and context in your selected private workspace. Notes are user-provided facts, not independently verified.</p><div className="workEntry"><input aria-label="Business note" value={note} onChange={e=>setNote(e.target.value)} placeholder="Key fact, constraint, customer insight or policy"/><button className="primary" disabled={locked||!note.trim()||remoteBusy} onClick={()=>{if(liveMode){void (async()=>{if(await saveRemoteItem('note',note))setNote('')})()}else{setNotes(xs=>[...xs,{id:Date.now(),title:note,done:false}]);setNote('')}}}>Remember</button></div><div className="workItems">{(liveMode?remoteItems.filter(x=>x.kind==='note').map(x=>({id:x.id,title:x.title})):notes).map(x=><article key={x.id} className="workSelection">{x.title}</article>)}</div></div>}
    {workspace==='today'&&<div className="workCard"><div className="eyebrow">TODAY · BUSINESS MISSION CONTROL</div><h2>What deserves attention?</h2><p className="workMuted">Evidence-linked operational summary from this business workspace. Not an autonomous AI reasoning run.</p><button disabled={!liveMode||!recordsComplete||remoteLoadingItems} onClick={businessIntelligenceSnapshot}>Generate evidence-backed executive snapshot</button><div className="workCard"><h3>ASK · Search this business's evidence</h3><p className="workMuted">Searches only the selected company's saved records. Results are cited excerpts, not generated AI conclusions.</p><input aria-label="Ask about this business" value={businessQuestion} onChange={e=>setBusinessQuestion(e.target.value)} placeholder="Which decisions need follow-up?"/><button disabled={!liveMode||!recordsComplete||remoteLoadingItems||businessQuestion.trim().length<3} onClick={askBusinessRecords}>Find supporting records</button><button disabled={!liveMode||!recordsComplete||remoteLoadingItems||businessQuestion.trim().length<4} onClick={askBusinessAi}>Analyze saved records (no paid model)</button><button disabled={!liveMode||!recordsComplete||remoteLoadingItems||remoteBusy||businessQuestion.trim().length<4} onClick={askBusinessModel}>Request AI analysis (only if enabled)</button><button disabled={!authenticated} onClick={checkNativeBusiness}>Check existing iXo model compatibility</button>{businessAnswer&&<textarea aria-label="Business evidence search results" readOnly rows={12} value={businessAnswer}/>}</div>{openOpportunities.length>0&&<div className="workSelection"><strong>{currency(openPipeline)} potential pipeline</strong><p>{openOpportunities.length} open opportunities. Source: opportunity records in this workspace.</p><button onClick={()=>setWorkspace('opportunities')}>Review opportunities</button></div>}{openDecisions.length>0&&<div className="workSelection"><strong>{openDecisions.length} unresolved decisions</strong><p>Next: {openDecisions[0].question}</p><button onClick={()=>setWorkspace('decisions')}>Review decisions</button></div>}{pendingTasks.length>0&&<div className="workSelection"><strong>{pendingTasks.length} open assignments</strong><p>Next: {pendingTasks[0].title}</p><button onClick={()=>setWorkspace('team')}>Review assignments</button></div>}{!openOpportunities.length&&!openDecisions.length&&!pendingTasks.length&&<p className="workMuted">No open records. Add opportunities, decisions and tasks to create a meaningful briefing.</p>}</div>}
    {workspace==='mirror'&&<div className="workCard"><div className="eyebrow">MIRROR · BUSINESS BLIND SPOTS</div><h2>What might be missing?</h2><p className="workMuted">Transparent rule-based checks against saved business records. These are questions, not verified conclusions about your company.</p>{!activeSpace&&<div className="workSelection">UNKNOWN · No durable business workspace selected. What company should these findings concern?</div>}{activeSpace&&!remoteItems.some(x=>x.kind==='goal')&&<div className="workSelection">MISSING INFORMATION · No structured goals recorded. What measurable business result matters most?</div>}{activeSpace&&remoteItems.some(x=>x.kind==='opportunity'&&x.status==='open'&&!x.due_at)&&<div className="workSelection">LOOSE END · Some open opportunities have no follow-up date. When should they be reviewed?</div>}{activeSpace&&remoteItems.some(x=>x.kind==='decision'&&x.status==='open'&&!x.due_at)&&<div className="workSelection">STALE ASSUMPTION RISK · Open decisions without review dates could be forgotten. When should they be revisited?</div>}{activeSpace&&staleDimensionRecords.length>0&&<div className="workSelection">REVIEW DUE · {staleDimensionRecords.length} saved Business Map answers are older than 90 days. Confirm whether the underlying facts are still accurate. <button onClick={()=>setWorkspace('map')}>Review Business Map</button></div>}{activeSpace&&missingDimensionCoverage>0&&<div className="workSelection">KNOWLEDGE GAP · {missingDimensionCoverage} of 30 business dimensions still need all three discovery stages. <button onClick={()=>setWorkspace('map')}>Continue discovery</button></div>}{activeSpace&&remoteItems.length===0&&<div className="workSelection">INSUFFICIENT CONTEXT · Add business records before drawing conclusions.</div>}<button onClick={()=>setWorkspace('notes')}>Add business context →</button></div>}
    {workspace==='team'&&<div className="workCard"><div className="eyebrow">MY AI EXECUTIVE TEAM</div><h2>Your specialists, working together.</h2><p className="workMuted">Assign planning tasks to a specialist. These are saved assignments for human review, not autonomous AI executions.</p><div className="workSpecialists">{[['Marketing','Marketing strategy & growth'],['Revenue','Conversion & revenue'],['Operations','Process & efficiency'],['Research','Market intelligence'],['Chief of Staff','Executive coordination'],['Finance','Margin & profitability']].map(([name,desc])=><button key={name} className={specialist===name?'active':''} onClick={()=>setSpecialist(name)}><strong>{name}</strong><small>{desc}</small></button>)}</div><div className="workCard"><div className="eyebrow">APPROVAL-GATED ACTIONS</div><h3>Propose an action for owner review</h3><p className="workMuted">Proposals are saved as pending. Approval authorizes manual follow-up only; it does not send messages, spend money, or operate connected systems.</p><input aria-label="Proposed action" value={proposalTitle} onChange={e=>setProposalTitle(e.target.value)} placeholder="Proposed action"/><textarea aria-label="Reason and supporting evidence" value={proposalRationale} onChange={e=>setProposalRationale(e.target.value)} placeholder="Why, expected outcome, risks, and supporting record IDs" rows={3}/><button disabled={!liveMode||!recordsComplete||remoteLoadingItems||remoteBusy||!proposalTitle.trim()||!proposalRationale.trim()} onClick={proposeSpecialistAction}>Submit {specialist} proposal</button><div className="workItems">{remoteItems.filter(x=>x.kind==='task'&&x.status==='paused').map(x=>{let d:any={};try{d=JSON.parse(x.details)}catch{}return d.type==='approval_proposal'&&d.approval==='pending'?<div key={x.id} className="workSelection"><strong>{x.specialist}: {x.title}</strong><p>{d.rationale}</p><small>Source: {x.id} · Awaiting owner review</small><div><button disabled={remoteBusy} onClick={()=>reviewSpecialistProposal(x,true)}>Approve for manual work</button><button disabled={remoteBusy} onClick={()=>reviewSpecialistProposal(x,false)}>Reject</button></div></div>:null})}</div></div><div className="workEntry"><input aria-label="Assignment due date" type="date" value={taskDue} onChange={e=>setTaskDue(e.target.value)}/><input aria-label="Team task" value={taskText} onChange={e=>setTaskText(e.target.value)} placeholder="Describe an assignment"/><button className="primary" disabled={locked||remoteBusy||!taskText.trim()} onClick={addTask}>Assign to {specialist}</button></div><div className="workItems">{(liveMode?remoteItems.filter(x=>x.kind==='task').map(x=>({id:x.id,title:x.title,specialist:x.specialist,done:x.status!=='open',remote:x})):workTasks.map(x=>({...x,remote:null}))).map(item=><label key={item.id}><input type="checkbox" checked={item.done} onChange={e=>item.remote?void updateRemoteItem(item.remote,e.target.checked?'done':'open'):setWorkTasks(items=>items.map(x=>x.id===item.id?{...x,done:e.target.checked}:x))}/><span className={item.done?'completed':''}><strong>{item.specialist}</strong> · {item.title}</span>{!item.remote&&<button aria-label={'Remove '+item.title} onClick={()=>setWorkTasks(items=>items.filter(x=>x.id!==item.id))}>Remove</button>}</label>)}</div><div className="workCard"><div className="eyebrow">SPECIALIST WORKSPACE · REVIEW FIRST</div><h3>Prepare an evidence-based specialist brief</h3><p className="workMuted">Build a read-only briefing from this company's saved records. It does not invoke an autonomous agent or grant access to connected business systems. External actions require separate explicit approval.</p><button disabled={!liveMode||!recordsComplete||remoteLoadingItems} onClick={prepareSpecialistBrief}>Prepare {specialist} brief</button>{specialistBrief&&<><textarea aria-label="Specialist evidence brief" readOnly value={specialistBrief} rows={12}/><button onClick={()=>navigator.clipboard.writeText(specialistBrief).then(()=>setNotice('Brief copied for review.')).catch(()=>setRemoteError('Copy unavailable; select the text manually.'))}>Copy brief</button></>}</div>{(liveMode?remoteItems.filter(x=>x.kind==='task').length===0:!workTasks.length)&&<p className="workMuted">Select a specialist and create your first assignment.</p>}</div>}
    {liveMode&&<div className="workCard"><div className="eyebrow">DUE DATES · LIVE WORKSPACE</div><h2>Follow-ups and deadlines</h2><div className="workMetric">{overdue.length}<small>Overdue open records</small></div>{overdue.map(x=><div className="workSelection" key={x.id}>{x.due_at} · {x.title}</div>)}<h3>Upcoming</h3>{upcoming.slice(0,8).map(x=><div className="workSelection" key={x.id}>{x.due_at} · {x.title}</div>)}{!overdue.length&&!upcoming.length&&<p className="workMuted">No dated open records yet.</p>}</div>}
    <div className="workCard workBrief">
      <div className="eyebrow">EXECUTIVE BRIEF · {showSample?'FICTIONAL DEMO':'YOUR BUSINESS RECORDS'}</div>
      <h2>Good morning. Here's what matters.</h2>
      <p className="workMuted">{selectedBusiness?selectedBusiness.name+' · ':company?company+' · ':''}{selectedBusiness?.objective||objective||'Your priorities and next decisions in one place.'} This briefing is calculated from the selected workspace's recorded information, not from connected CRM or accounting systems.</p>
      {nativeWorkLoading&&<p role="status">Loading your iXo business knowledge…</p>}{nativeWorkError&&<p role="alert">{nativeWorkError}</p>}{nativeWorkFactCount>0&&<section className="workSelection"><strong>What iXo already knows · {nativeWorkFactCount} Work facts</strong><p>{nativeEvidenceDimensions} of 30 business-map dimensions contain matching source evidence. These are existing iXo Work memories, not verified records for the selected company. Review company relevance before acting.</p><div className="workInsights">{(['Strategy | Priorities','Revenue | Pipeline','People | Talent','Technology | Systems'] as const).map(key=>{const [dept,dim]=key.split(' | ');const matches=nativeEvidenceByDimension(dept,dim);return <article key={key}><strong>{dim}</strong><p>{matches.length?matches.slice(0,2).map(x=>x.value).join(' · '):'No matching iXo Work facts found for this area.'}</p><small>{matches.length} source facts</small></article>})}</div><button onClick={()=>setWorkspace('map')}>Explore Business Map →</button></section>}<div className="workInsights">
        <article><strong>Revenue opportunity</strong><p>{openOpportunities.length?openOpportunities.length+' open opportunities represent '+currency(openPipeline)+' in potential contract value.':'No confirmed open opportunities in the business register.'}</p>{nativeBriefEvidence.revenue.length>0&&<div className="workSelection"><strong>From regular iXo Work memory · {nativeBriefEvidence.revenue.length} related facts</strong>{nativeBriefEvidence.revenue.slice(0,3).map(f=><p key={f.id}>{f.value}</p>)}<small>Historical source references; not verified as active deals for this company.</small><button onClick={()=>setWorkspace('opportunities')}>Explore related memories →</button></div>}<small>{showSample?'Fictional demo opportunities':'Saved opportunity register'}</small><button onClick={()=>setWorkspace('opportunities')}>Review pipeline →</button></article>
        <article><strong>Decision waiting</strong><p>{openDecisions.length?openDecisions.length+' decisions are awaiting resolution. Next: '+openDecisions[0].question:'No confirmed pending decisions in the business register.'}</p>{nativeBriefEvidence.decisions.length>0&&<div className="workSelection"><strong>From regular iXo Work memory · {nativeBriefEvidence.decisions.length} related facts</strong>{nativeBriefEvidence.decisions.slice(0,3).map(f=><p key={f.id}>{f.value}</p>)}<small>Historical source references; not verified as active pending decisions for this company.</small><button onClick={()=>setWorkspace('decisions')}>Explore related memories →</button></div>}<small>{showSample?'Fictional demo decision register':'Saved decision register'}</small><button onClick={()=>setWorkspace('decisions')}>Review decisions →</button></article>
        <article><strong>Executive team priorities</strong><p>{pendingTasks.length?pendingTasks.length+' assignments are active. Next: '+pendingTasks[0].title:'No confirmed team assignments in the business register.'}</p>{nativeBriefEvidence.team.length>0&&<div className="workSelection"><strong>From regular iXo Work memory · {nativeBriefEvidence.team.length} related facts</strong>{nativeBriefEvidence.team.slice(0,3).map(f=><p key={f.id}>{f.value}</p>)}<small>Historical source references; not verified as active assignments for this company.</small><button onClick={()=>setWorkspace('team')}>Explore related memories →</button></div>}<small>{showSample?'Fictional demo assignments':'Saved assignment register'}</small><button onClick={()=>setWorkspace('team')}>Review AI team →</button></article>
      </div>
      <fieldset className="workFocus"><legend>What would you like to investigate first?</legend>
        {(Object.keys(topics) as Array<keyof typeof topics>).map(k=><label key={k}><input type="radio" name="work-focus" checked={focus===k} onChange={()=>setFocus(k)}/>{topics[k]}</label>)}
      </fieldset>
      <div className="workSelection">Selected: {topics[focus]}. The examples above are not connected to your company.</div><button className="workAction" onClick={()=>{if(focus==='revenue'){setWorkspace('opportunities');setOpportunity('Follow up with qualified prospects')}else if(focus==='pricing'){setWorkspace('decisions');setDecision('Should we adjust our pricing?')}else{setWorkspace('decisions');setDecision('How can we reduce duplicated reporting?')}setNotice('')}}>Create a planning item for this topic →</button>
    </div>
    <div className="workCard workCalculator">
      <div className="eyebrow">BUSINESS IMPROVEMENT CALCULATOR</div>
      <h2>What could better decisions be worth?</h2>
      <p className="workMuted">Illustrative economics only — not a forecast, guaranteed return, or measured MY iXo result.</p>
      {([
        ['Annual revenue',revenue,setRevenue,250000,10000000,250000,currency(revenue)],
        ['Incremental revenue contribution margin',margin,setMargin,5,60,5,margin+'%'],
        ['Hypothetical revenue increase',lift,setLift,0,10,1,lift+'%'],
        ['Executive hours recovered per week',hours,setHours,0,15,1,hours+' hours'],
        ['Value of an executive hour',hourValue,setHourValue,25,300,25,currency(hourValue)]
      ] as Array<[string,number,(n:number)=>void,number,number,number,string]>).map(([label,value,update,min,max,step,display])=><label className="workSlider" key={label}><span>{label}<strong>{display}</strong></span><input type="range" min={min} max={max} step={step} value={value} onChange={e=>update(Number(e.target.value))}/></label>)}
      <div className="workResults"><div><span>Additional contribution / year</span><strong>{currency(contribution)}</strong></div><div><span>Recovered time value / year</span><strong>{currency(timeValue)}</strong></div></div>
      <div className="workTotal"><span>Combined illustrative opportunity</span><strong>{currency(contribution+timeValue)}</strong></div>
      <p className="workMuted">Before implementation costs. Time value assumes productive redeployment; do not double-count when time savings drive the revenue gain.</p>
    </div>
    <div className="workCard"><div className="eyebrow">WORKSPACE TOOLS</div><h2>Your business intelligence workspace</h2><div className="workModules">{['My Business','Decisions','Opportunities','Marketing / Revenue','My AI Team','Business Memory'].map(x=><span key={x}>{x}</span>)}</div><p className="workMuted">Company-specific records, approvals and team access will remain isolated from personal memory and from other businesses.</p></div>
    {notice&&<p role="status">{notice}</p>}
  </>}
  </section>;
}

export default function App(){
  const [model,setModel]=useState<PersonalMapModel>(demoPersonalMap);
  const [mapReady,setMapReady]=useState(false);
  const [mapLoadError,setMapLoadError]=useState('');
  const [stage,setStage]=useState<Stage>('hero');
  const [world,setWorld]=useState<'life'|'work'>('life');
  const [demoQi,setDemoQi]=useState(0);
  const [answer,setAnswer]=useState('');
  const [selected,setSelected]=useState<string[]>([]);
  const [phase,setPhase]=useState<'ask'|'thinking'|'reveal'>('ask');
  const [changed,setChanged]=useState<CategoryId[]>([]);
  const [previousLabel,setPreviousLabel]=useState(mapProgress(demoPersonalMap()).label);
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [authOptions,setAuthOptions]=useState<{email_code_enabled:boolean;google_auth_enabled:boolean;security_check_required:boolean}|null>(null);
  const [authMode,setAuthMode]=useState<'password'|'code'>('password');
  const [challenge,setChallenge]=useState('');
  const [signInCode,setSignInCode]=useState('');
  const [resendAt,setResendAt]=useState(0);
  const [authClock,setAuthClock]=useState(0);
  const [user,setUser]=useState<User|null>(null);
  const [session,setSession]=useState<BriefingSession|null>(null);
  const [connecting,setConnecting]=useState(false);
  const [initState,setInitState]=useState<InitState>('LOADING');
  const [briefingLoading,setBriefingLoading]=useState(false);
  const [connectError,setConnectError]=useState('');
  const [processStep,setProcessStep]=useState<ProcessStep>(0);
  const [memory,setMemory]=useState<MemoryPayload|null>(null);
  const [memoryLoading,setMemoryLoading]=useState(false);
  const [memoryLoadError,setMemoryLoadError]=useState('');
  const [nativeContext,setNativeContext]=useState<NativeIntelligenceContext|null>(null);
  const [learningPlan,setLearningPlan]=useState<LearningPlan|null>(null);
  const [lastLearning,setLastLearning]=useState<LearningDelta|null>(null);
  const [adaptiveQuestion,setAdaptiveQuestion]=useState('');
  const [adaptiveBusy,setAdaptiveBusy]=useState(false);
  const adaptiveStarted=useRef(false);
  const [learningSession,setLearningSession]=useState<{questions:number;meaningful:number;areas:CategoryId[];newAreas:number;stopped:boolean}>({questions:0,meaningful:0,areas:[],newAreas:0,stopped:false});
  const [rewardAreas,setRewardAreas]=useState<CategoryId[]>([]);
  const [coverageShift,setCoverageShift]=useState<{before:number;after:number}|null>(null);
  const [verifyOpen,setVerifyOpen]=useState(false);
  const [contactEmail,setContactEmail]=useState('');
  const [verifyStep,setVerifyStep]=useState<'email'|'code'>('email');
  const [verifyCode,setVerifyCode]=useState('');
  const [verifyBusy,setVerifyBusy]=useState(false);
  const [verifyError,setVerifyError]=useState('');
  const eventSource=useRef<EventSource|null>(null);

  const expireSession=()=>{
    eventSource.current?.close();
    setUser(null);setSession(null);setMemory(null);setNativeContext(null);setLearningPlan(null);setAdaptiveQuestion('');setAdaptiveBusy(false);adaptiveStarted.current=false;
    setLastLearning(null);setRewardAreas([]);setCoverageShift(null);setMapReady(false);setModel(demoPersonalMap());setInitState('AUTH_REQUIRED');setStage('connect');
    setConnectError('Your iXo session expired. Reconnect to continue learning.');
  };
  const isDisconnected=(e:any)=>/not connected|session expired|unauthor/i.test(String(e?.message||''));

  const progress=mapProgress(model);
  const depth=knowledgeDepth(model,memory);
  const question=user?session?.question:null;
  const nativeTotal=session?.progress?.total;
  const questionLabel=user
    ?(session?('QUESTION '+(session.progress.answered+1)+(nativeTotal?(' OF '+nativeTotal):'')):'ADAPTIVE BRIEFING')
    :('QUESTION '+(demoQi+1)+' OF '+questions.length);
  const liveStatuses=['Understanding your answer','Saving memory','Updating your Personal Map','Done'];

  const resetDemo=()=>{setModel(demoPersonalMap());setDemoQi(0);setAnswer('');setSelected([]);setPhase('ask');setChanged([]);setStage('hero')};

  const fetchMap=async()=>{
    setMapLoadError('');
    for(let attempt=0;attempt<3;attempt++){
      try{
        const r=await fetch('/api/ixo/map?ts='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(16000)});
        const data=await r.json().catch(()=>({}));
        if(!r.ok){
          const e:any=new Error(data.error||'Could not load Personal Map');
          e.code=data.code||null;e.status=r.status;
          if(attempt<2&&(r.status===429||r.status>=500)){await sleep(1200*(attempt+1));continue}
          throw e;
        }
        const parsed=parseNativePersonalMap(data);
        setModel(parsed);setMapReady(true);return parsed;
      }catch(e:any){
        if(attempt<2&&(e.name==='TimeoutError'||e.name==='TypeError')){await sleep(1200*(attempt+1));continue}
        const message=e.name==='TimeoutError'?'The iXo Personal Map request timed out.':(e.message||'Could not load Personal Map');
        setMapLoadError(message);throw e;
      }
    }
    throw new Error('Personal Map retry limit reached');
  };

  const getBriefing=async()=>{
    const r=await fetch('/api/ixo/briefing?ts='+Date.now(),{cache:'no-store'});
    const data=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error(data.error||'Could not load iXo briefing');
    return (data.session||null) as BriefingSession|null;
  };

  const startBriefing=async(topic?:string)=>{
    const r=await fetch('/api/ixo/briefing',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({topic:topic||'Build my Personal Map with the highest-value missing personal context.'})});
    const data=await r.json().catch(()=>({}));
    if(!r.ok){const e:any=new Error(data.error||'Could not start iXo briefing');e.code=data.code||null;throw e}
    return data.session as BriefingSession;
  };

  const waitForBriefing=async(initial:BriefingSession,maxMs=30000)=>{
    let current=initial;
    const started=Date.now();
    while(current.state==='in_progress'&&!current.question&&current.generation?.state==='generating'&&Date.now()-started<maxMs){
      await sleep(900);
      const next=await getBriefing();
      if(!next)break;
      current=next;
    }
    return current;
  };

  const ensureBriefing=async(topic?:string)=>{
    setBriefingLoading(true);
    try{
      let current=await getBriefing();
      if(!current||current.state==='completed'||current.state==='paused')current=await startBriefing(topic);
      current=await waitForBriefing(current);
      setSession(current);
      if(current.state==='completed'){setStage('done');return current}
      if(current.generation?.state==='failed')throw new Error('iXo could not generate the next question.');
      return current;
    }finally{setBriefingLoading(false)}
  };

  const restore=async()=>{
    setInitState('LOADING');
    try{
      const r=await fetch('/api/ixo/session',{cache:'no-store'});
      const d=await r.json().catch(()=>({}));
      if(!r.ok||!d.connected){setUser(null);setMapReady(false);setInitState('AUTH_REQUIRED');return}
      setUser(d.user);
      try{
        const restoredMap=await fetchMap();
        setInitState('READY');
        void loadMemoryData().then(async mem=>{
          const plan=buildLearningPlan(restoredMap,mem);
          setLearningPlan(plan);
          if(plan.next&&!adaptiveStarted.current){
            adaptiveStarted.current=true;setAdaptiveBusy(true);
            try{setAdaptiveQuestion(await generateAdaptiveQuestion(plan.topic))}
            catch(e:any){setConnectError(e.message||'iXo could not generate the next question')}
            finally{setAdaptiveBusy(false)}
          }
        }).catch(()=>{});
      }catch(e:any){
        setMapReady(false);
        setInitState('PARTIAL');
        if(e?.code==='verified_email_required'){setVerifyError('');setVerifyOpen(true)}
        return;
      }
      // Personal Map readiness must not wait on briefing availability.
      void getBriefing().then(current=>{if(current)setSession(current)}).catch(()=>{});
    }catch{
      setMapReady(false);
      setInitState(user?'ERROR':'AUTH_REQUIRED');
    }
  };

  const contactEmailValid=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim());
  const sendVerification=async()=>{
    if(!contactEmailValid){setVerifyError('Enter a valid contact email.');return}
    setVerifyBusy(true);setVerifyError('');
    try{const r=await fetch('/api/ixo/session',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'request_verified_email',email:contactEmail})});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Could not send verification code');setVerifyStep('code')}
    catch(e:any){setVerifyError(e.message||'Could not send verification code')}finally{setVerifyBusy(false)}
  };
  const verificationCodeValid=/^[0-9]{6}$/.test(verifyCode.trim());
  const confirmVerification=async()=>{
    const code=verifyCode.trim();
    if(!/^[0-9]{6}$/.test(code)){setVerifyError('Enter the 6-digit verification code');return}
    setVerifyBusy(true);setVerifyError('');
    try{const r=await fetch('/api/ixo/session',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'confirm_verified_email',code})});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Could not confirm contact email');if(!d.confirmed)throw new Error('Could not confirm contact email');setContactEmail('');setVerifyCode('');setVerifyStep('email');setVerifyOpen(false);try{await fetchMap();setInitState('READY')}catch(e:any){setMapReady(false);setInitState('PARTIAL');if(e?.code==='verified_email_required'){setVerifyError('Contact email was confirmed, but Personal Map still requires verified-email access.');setVerifyOpen(true)}}}
    catch(e:any){setVerifyError(e.message||'Could not confirm contact email')}finally{setVerifyBusy(false)}
  };

  const retryPersonalMap=async()=>{
    if(!user){setInitState('AUTH_REQUIRED');return}
    setInitState('LOADING');
    try{await fetchMap();setInitState('READY')}
    catch(e:any){setMapReady(false);setInitState('PARTIAL');if(e?.code==='verified_email_required'){setVerifyError('');setVerifyOpen(true)}}
  };

  useEffect(()=>{restore();return()=>eventSource.current?.close()},[]);

  useEffect(()=>{
    if(stage!=='connect'||user)return;
    let active=true;
    fetch('/api/ixo/login',{cache:'no-store'}).then(async r=>{if(r.ok&&active)setAuthOptions(await r.json())}).catch(()=>{});
    return()=>{active=false};
  },[stage,user]);
  useEffect(()=>{
    if(!resendAt)return;
    const id=window.setInterval(()=>setAuthClock(Date.now()),1000);
    return()=>window.clearInterval(id);
  },[resendAt]);
  const resetAuth=()=>{setChallenge('');setSignInCode('');setResendAt(0);setPassword('');setConnectError('')};
  const requestSignInCode=async()=>{
    if(connecting||Date.now()<resendAt)return;
    setConnecting(true);setConnectError('');
    try{
      const r=await fetch('/api/ixo/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'request_code',email})});
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw Error(d.error||'Could not request a code');
      setChallenge(d.challenge_id);setSignInCode('');setAuthClock(Date.now());setResendAt(Date.now()+1000*d.resend_after);
    }catch(e:any){setConnectError(e.message||'Could not request a code')}finally{setConnecting(false)}
  };
  const connect=async()=>{
    setConnecting(true);setConnectError('');
    try{
      const r=await fetch('/api/ixo/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(authMode==='password'?{email,password}:{action:'confirm_code',challenge_id:challenge,code:signInCode})});
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||'Could not connect');
      setUser(d.user);resetAuth();
      setInitState('LOADING');
      try{await fetchMap();setInitState('READY')}catch(e:any){setMapReady(false);setInitState('PARTIAL');if(e?.code==='verified_email_required'){setVerifyError('');setVerifyOpen(true)}return}
      const current=await getBriefing().catch(()=>null);
      if(current)setSession(current);
    }catch(e:any){setConnectError(e.message||'Could not connect to iXo')}
    finally{setConnecting(false)}
  };

  const loadMemoryData=async()=>{
    setMemoryLoadError('');
    if(memory){
      try{
        const sr=await fetch('/api/ixo/profile-status?ts='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(12000)});
        const sd=await sr.json().catch(()=>({}));
        if(sr.ok&&Number(sd.profile_revision||0)===Number(memory.profile_revision||0))return memory;
        if(sr.ok&&Number(sd.profile_revision||0)!==Number(memory.profile_revision||0))setNativeContext(null);
      }catch{return memory}
    }
    const all:any[]=[];
    let cursor='';
    let profileRevision=0,indexStatus='unknown';
    for(let page=0;page<10;page++){
      const r=await fetch('/api/ixo/memory?limit=100'+(cursor?'&cursor='+encodeURIComponent(cursor):''),{cache:'no-store'});
      const d=await r.json().catch(()=>({}));
      if(!r.ok){const e:any=new Error(d.error||'Could not load iXo memory');e.status=r.status;throw e}
      profileRevision=Number(d.profile_revision||profileRevision);
      indexStatus=String(d.index_status||indexStatus);
      if(Array.isArray(d.items))all.push(...d.items);
      cursor=String(d.next_cursor||'');
      if(!cursor)break;
    }
    const loaded={profile_revision:profileRevision,index_status:indexStatus,items:all,next_cursor:null};
    setMemory(loaded);
    return loaded;
  };

  const loadNativeContext=async()=>{
    if(nativeContext)return nativeContext;
    const r=await fetch('/api/ixo/map?detail=intelligence&ts='+Date.now(),{cache:'no-store'});
    const d=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error(d.error||'Could not load iXo intelligence context');
    setNativeContext(d);
    return d as NativeIntelligenceContext;
  };

  const openView=async(view:ProductView)=>{
    if(!user){setStage('connect');return}
    setConnectError('');
    if(view==='me'){setStage('hero');return}
    if(view==='decide'||view==='ask'){setStage(view);return}
    setMemoryLoading(true);
    try{
      await loadMemoryData();
      if(view==='mirror')await loadNativeContext();
      setStage(view);
    }catch(e:any){setMemoryLoadError(e?.name==='TimeoutError'?'iXo memory timed out. Try again.':(e.message||'Could not load iXo context'));setStage(view)}
    finally{setMemoryLoading(false)}
  };

  const openMemory=async()=>openView('memory');

  const disconnect=async()=>{
    eventSource.current?.close();
    await fetch('/api/ixo/logout',{method:'POST'});
    setUser(null);setSession(null);setMemory(null);setNativeContext(null);setEmail('');resetAuth();setAuthMode('password');setModel(demoPersonalMap());setMapReady(false);setStage('hero');
  };

  const begin=async()=>{
    if(!user){setStage('connect');return}
    setConnectError('');setAdaptiveBusy(true);
    try{
      const mem=await loadMemoryData();
      const plan=buildLearningPlan(model,mem,learningSession.areas);
      setLearningPlan(plan);
      if(!plan.next){setAdaptiveQuestion('');setConnectError('Your saved context currently covers the standard learning topics. You can still ask iXo to explore a new priority or change in your life.');return}
      setAdaptiveQuestion(await generateAdaptiveQuestion(plan.topic));
      setAnswer('');setSelected([]);
    }catch(e:any){
      if(isDisconnected(e))expireSession();
      else setConnectError(e.message||'iXo could not prepare the next question');
    }finally{setAdaptiveBusy(false)}
  };

  const sendAdaptive=async()=>{
    const submitted=answer.trim();
    if(!submitted||adaptiveBusy)return;
    const before=model,memoryBefore=memory;
    setConnectError('');setAdaptiveBusy(true);
    try{
      await submitAdaptiveAnswer(submitted);
      const priorRevision=Number(memoryBefore?.profile_revision||0),started=Date.now();
      while(Date.now()-started<30000){
        await sleep(900);
        const sr=await fetch('/api/ixo/profile-status?ts='+Date.now(),{cache:'no-store'});
        const sd=await sr.json().catch(()=>({}));
        if(sr.ok&&Number(sd.profile_revision||0)>priorRevision&&!['pending','building','indexing','processing','queued','running'].includes(String(sd.index_status||'').toLowerCase()))break;
      }
      setMemory(null);setNativeContext(null);
      const after=await fetchMap();
      const refreshed=await loadMemoryData();
      const delta=learningDelta(memoryBefore,refreshed,submitted);
      const newAreas=changedAreas(before,after);
      const learned=delta.items.length>0||newAreas.length>0;
      const targetArea=learningPlan?.next?.area;
      const reward=Array.from(new Set<CategoryId>([...newAreas,...(learned&&targetArea?[targetArea]:[])]));
      setCoverageShift(before.mode==='areas'&&after.mode==='areas'&&before.covered.length!==after.covered.length?{before:before.covered.length,after:after.covered.length}:null);
      setLastLearning(delta);setChanged(newAreas);setRewardAreas(reward);
      const sessionAreas=[...learningSession.areas,...(learned&&targetArea?[targetArea]:[])];
      const plan=buildLearningPlan(after,refreshed,sessionAreas);setLearningPlan(plan);
      const nextQuestions=learningSession.questions+(learned?1:0);
      const nextMeaningful=learningSession.meaningful+(learned?1:0);
      const shouldStop=false;
      setLearningSession({
        questions:nextQuestions,
        meaningful:nextMeaningful,
        areas:Array.from(new Set<CategoryId>([...learningSession.areas,...reward])),
        newAreas:learningSession.newAreas+newAreas.length,
        stopped:shouldStop
      });
      setAnswer('');setAdaptiveQuestion('');
      if(!learned){
        setLastLearning(null);setRewardAreas([]);setConnectError('');
        const clarification='The user answered: '+JSON.stringify(submitted)+'. No new or revised durable memory became visible after processing. Ask one short, concrete clarification that would make the missing '+(learningPlan?.next?labels[learningPlan.next.area]+' / '+learningPlan.next.construct:'personal context')+' useful and durable. Stay on the same topic. Do not repeat the previous question, do not switch to work unless the topic itself is work, and ask only one question.';
        try{setAdaptiveQuestion(await generateAdaptiveQuestion(clarification))}catch(e:any){if(isDisconnected(e))expireSession();else setConnectError(e.message||'iXo needs a little more context before it can learn from that answer.')}
      } else if(plan.next)try{setAdaptiveQuestion(await generateAdaptiveQuestion(plan.topic))}catch(e:any){if(isDisconnected(e))expireSession();else setConnectError(e.message||'iXo could not generate the next question')}
    }catch(e:any){if(isDisconnected(e))expireSession();else setConnectError(e.message||'iXo could not learn from that answer')}
    finally{setAdaptiveBusy(false)}
  };

  const continueLearning=async()=>{
    if(!learningPlan?.next||adaptiveBusy)return;
    setLearningSession({questions:0,meaningful:0,areas:[],newAreas:0,stopped:false});
    setRewardAreas([]);setCoverageShift(null);setConnectError('');setAdaptiveBusy(true);
    try{setAdaptiveQuestion(await generateAdaptiveQuestion(learningPlan.topic))}
    catch(e:any){if(isDisconnected(e))expireSession();else setConnectError(e.message||'iXo could not generate the next question')}
    finally{setAdaptiveBusy(false)}
  };

  const updateStatusFromEvent=(raw:string)=>{
    let statusText=raw;
    try{
      const data=JSON.parse(raw);
      statusText=String(data?.type||data?.event||data?.status||data?.name||raw);
    }catch{}
    const s=statusText.toLowerCase();
    if(/map|index/.test(s))setProcessStep(2);
    else if(/memory|profile|fact|save/.test(s))setProcessStep(1);
    else if(/complete|completed|done|finish|final/.test(s))setProcessStep(3);
    else setProcessStep(0);
  };

  const followRun=async(runId:string)=>{
    try{
      const r=await fetch('/api/ixo/stream-ticket',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({run_id:runId})});
      const d=await r.json().catch(()=>({}));
      if(!r.ok||!d.url)return;
      eventSource.current?.close();
      const es=new EventSource(d.url);
      eventSource.current=es;
      es.onmessage=e=>updateStatusFromEvent(e.data);
      es.onerror=()=>{es.close();if(eventSource.current===es)eventSource.current=null};
    }catch{}
  };

  const waitForProfile=async(target:number,status:string)=>{
    if(target<=0)return;
    let currentStatus=String(status||'').toLowerCase();
    let revision=0;
    const started=Date.now();
    while(Date.now()-started<30000){
      if(revision>=target&&!['pending','building','indexing','processing','queued','running'].includes(currentStatus))return;
      await sleep(700);
      setProcessStep(2);
      const r=await fetch('/api/ixo/profile-status?ts='+Date.now(),{cache:'no-store'});
      if(!r.ok)continue;
      const d=await r.json().catch(()=>({}));
      revision=Number(d.profile_revision||0);
      currentStatus=String(d.index_status||'unknown').toLowerCase();
    }
  };

  const sendNative=async(skipped=false)=>{
    if(!session||!question)return;
    const custom=answer.trim();
    if(!skipped&&!custom&&!selected.length)return;
    const before=model;
    const memoryBefore=memory;
    setPreviousLabel(mapProgress(before).label);
    setConnectError('');setPhase('thinking');setProcessStep(0);
    try{
      const inputMethod=skipped?'skip':custom?'text':'choice';
      const submittedAnswer=skipped?null:(custom||question.options.filter(o=>selected.includes(o.id)).map(o=>o.label).join('; ')||null);
      const r=await fetch('/api/ixo/answer',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({
          question_id:question.id,
          question_revision:question.revision,
          expected_session_revision:session.revision,
          option_ids:skipped?[]:selected,
          custom_text:skipped?null:(custom||null),
          skipped,
          input_method:inputMethod,
          transcript_confirmed:false
        })
      });
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||'iXo could not process the answer');

      const runId=String(d.run_id||d.run?.id||'');
      if(runId)followRun(runId);
      setProcessStep(1);

      await waitForProfile(Number(d.profile_revision||0),String(d.index_status||''));
      setProcessStep(2);
      const after=await fetchMap();
      setNativeContext(null);
      const refreshed=await loadMemoryData().catch(()=>null);
      if(refreshed){setMemory(refreshed);setLearningPlan(buildLearningPlan(after,refreshed));setLastLearning(learningDelta(memoryBefore,refreshed,submittedAnswer))}
      else setMemory(null);
      const newAreas=changedAreas(before,after);
      setChanged(newAreas);

      let next=(d.session||null) as BriefingSession|null;
      if(next)next=await waitForBriefing(next);
      else next=await getBriefing();
      if(next)setSession(next);

      setAnswer('');setSelected([]);setProcessStep(3);
      eventSource.current?.close();eventSource.current=null;

      if(next?.state==='completed'){setStage('done');return}
      setPhase('reveal');
    }catch(e:any){
      eventSource.current?.close();eventSource.current=null;
      setConnectError(e.message||'Could not process answer');
      setPhase('ask');
    }
  };

  const sendDemo=()=>{
    const q=questions[demoQi];
    if(!q||!answer.trim())return;
    setPreviousLabel(mapProgress(model).label);setPhase('thinking');
    setTimeout(()=>{
      const next:PersonalMapModel={...model,map:structuredClone(model.map),covered:[...model.covered]};
      const areas=new Set(next.covered);
      for(const [cat,asp] of q.fills){
        const c=cat as CategoryId;
        if(!next.map[c].includes(asp as any))next.map[c].push(asp as any);
        areas.add(c);
      }
      next.covered=Array.from(areas) as CategoryId[];
      setModel(next);setChanged(next.covered.filter(c=>!model.covered.includes(c)));setAnswer('');
      if(demoQi===questions.length-1)setStage('done');
      else{setDemoQi(demoQi+1);setPhase('reveal')}
    },800);
  };

  const toggleOption=(id:string)=>{
    const multi=Boolean(question?.type?.toLowerCase().includes('multi'));
    setSelected(prev=>multi?(prev.includes(id)?prev.filter(x=>x!==id):[...prev,id]):(prev.includes(id)?[]:[id]));
  };

  const currentPrompt=user?question?.text:questions[demoQi]?.prompt;
  const currentHelper=user?(question?.reason||'iXo chose this question based on what it already knows and what would add the most useful context.'):questions[demoQi]?.helper;
  const currentPlaceholder=user?'Tell iXo in your own words...':questions[demoQi]?.placeholder;
  const chips=user?(question?.options||[]):questions[demoQi].chips.map((label,i)=>({id:String(i),label}));
  const activeView:ProductView=stage==='memory'?'memory':stage==='today'?'today':stage==='mirror'?'mirror':stage==='decide'?'decide':stage==='ask'?'ask':stage==='timeline'?'timeline':'me';

  return <main><div className="veil"/><header><div className="logo"><span className="my">MY</span><span className="ixo">iXo</span></div><div className="demo">{user?'iXo CONNECTED':'EXECUTIVE DEMO'}</div>{user&&<button type="button" onClick={disconnect} title="Sign out of MY iXo and clear its session">Disconnect iXo</button>}</header><div className="wrap">
    <nav className="worldTabs" aria-label="Choose your MY iXo workspace"><button className={world==='life'?'active':''} aria-current={world==='life'?'page':undefined} onClick={()=>setWorld('life')}>My Life</button><button className={world==='work'?'active':''} aria-current={world==='work'?'page':undefined} onClick={()=>setWorld('work')}>My Work</button></nav>
    {world==='work'&&<MyWorkHome authenticated={!!user}/>}
    {world==='life'&&<>
    {user&&stage!=='connect'&&<ProductNav active={activeView} onNavigate={openView}/>}
    {memoryLoading&&<div className="contextLoading">Loading your iXo context...</div>}{memoryLoadError&&<div className="contextLoading" role="alert">{memoryLoadError} <button onClick={()=>void openView(activeView)}>Retry memory loading</button></div>}
    {stage==='hero'&&initState==='LOADING'&&<section className="hero loadingHero"><div><div className="eyebrow">PERSONAL INTELLIGENCE, MADE VISIBLE</div><h1>BUILD YOUR <em>iXo</em></h1><p className="lead">Syncing your real iXo context before showing your Personal Map.</p><div className="syncPill"><span/>Checking session {String.fromCodePoint(0x00B7)} loading native Personal Map</div></div><div className="mapLoading"><div className="mapLoadingCore">MY<br/><b>iXo</b></div><p>SYNCING PERSONAL MAP</p></div></section>}
    {stage==='hero'&&(initState==='PARTIAL'||initState==='ERROR')&&user&&<section className="hero"><div><div className="eyebrow">CONNECTED {String.fromCodePoint(0x00B7)} PERSONAL MAP UNAVAILABLE</div><h1>BUILD YOUR <em>iXo</em></h1><p className="lead">Connected to iXo, but the Personal Map couldn't be loaded.</p><div className="actions"><button className="primary" onClick={retryPersonalMap}>Retry Personal Map</button><button onClick={()=>setStage('connect')}>Connection</button></div><p className="note">{mapLoadError||'Your native Personal Map is unavailable right now.'} Durable Memory is separate and is not being used as a replacement.</p></div></section>}
    {stage==='hero'&&(initState==='READY'||initState==='AUTH_REQUIRED')&&(!user||mapReady)&&<section className="meExperience"><div className="meIntro"><div><div className="eyebrow">PERSONAL INTELLIGENCE, MADE VISIBLE</div><h1>BUILD YOUR <em>iXo</em></h1><p className="lead">{user?'iXo learns who you are — so you don’t have to know what to ask.':'Connect your iXo to turn what it knows about you into an intelligent personal operating system.'}</p></div>{user&&<div className="mapSummary"><strong>{depth.overall}%</strong><span>MY iXo KNOWLEDGE DEPTH</span>{!memory&&<small role="status">Loading memory…</small>}</div>}</div>{user?<>{connectError&&!connectError.includes('briefing')&&<div className="learningHomeError">{connectError}</div>}<div className="learningHome"><div className="nextLearning"><div className="eyebrow">iXo KNOWS WHAT IT SHOULD LEARN NEXT</div>{learningPlan?.next?<><div className="learningArea">{labels[learningPlan.next.area]} · {learningPlan.next.construct}</div><h2>One useful thing to understand next.</h2><p>{learningPlan.next.reason} The goal is to {learningPlan.next.questionIntent}.</p><div className="learningImpact"><span>WHY IT MATTERS</span><p>This can improve {labels[learningPlan.next.area]}{learningPlan.next.crossDomain.length?' + '+learningPlan.next.crossDomain.map(x=>labels[x]).join(' + '):''} context for later reasoning.</p></div>{lastLearning&&<div className="homeLearningReceipt"><span>{lastLearning.items.length?'iXo LEARNED SOMETHING NEW':'ANSWER PROCESSED'}</span><p>{lastLearning.items.length?lastLearning.items.map(x=>x.value).slice(0,2).join(' · '):'No new durable memory is visible from that answer yet.'}</p></div>}{learningSession.stopped?<div className="learningSessionDone"><span>THAT’S ENOUGH FOR NOW</span><h3>iXo understands you better than it did a few minutes ago.</h3><div className="sessionStats"><div><strong>{learningSession.meaningful}</strong><small>learning moments</small></div><div><strong>{learningSession.areas.length}</strong><small>areas strengthened</small></div><div><strong>{learningSession.newAreas}</strong><small>new areas discovered</small></div></div><p>Short sessions keep the questions useful instead of turning this into an interview.</p>{learningPlan?.next&&<button className="primary" disabled={adaptiveBusy} onClick={()=>void continueLearning()}>{adaptiveBusy?'Preparing...':'Continue learning '+String.fromCodePoint(0x2192)}</button>}</div>:question?<div className="homeQuestion"><span>NEXT QUESTION</span><h3>{question.text}</h3>{question.reason&&<p>{question.reason}</p>}<div className="chips">{question.options.map(o=><button key={o.id} onClick={()=>toggleOption(o.id)} className={selected.includes(o.id)?'selected':''}>{o.label}</button>)}</div>{question.allow_custom!==false&&<textarea value={answer} onChange={e=>setAnswer(e.target.value)} placeholder="Tell iXo in your own words..."/>}<div className="homeQuestionActions"><button className="primary" disabled={!answer.trim()&&!selected.length} onClick={()=>{setStage('demo');void sendNative(false)}}>Send to iXo {String.fromCodePoint(0x2192)}</button>{question.allow_skip&&<button onClick={()=>{setStage('demo');void sendNative(true)}}>Skip</button>}</div></div>:adaptiveQuestion?<div className="homeQuestion"><span>NEXT QUESTION · GENERATED BY iXo</span><h3>{adaptiveQuestion}</h3><textarea value={answer} onChange={e=>setAnswer(e.target.value)} placeholder="Tell iXo in your own words..."/><div className="homeQuestionActions"><button className="primary" disabled={!answer.trim()||adaptiveBusy} onClick={()=>void sendAdaptive()}>{adaptiveBusy?'iXo is learning...':'Send to iXo '+String.fromCodePoint(0x2192)}</button></div></div>:<div className="adaptivePreparing">{adaptiveBusy?'iXo is preparing your next question…':<button className="primary" onClick={()=>void begin()}>Prepare my next question {String.fromCodePoint(0x2192)}</button>}</div>}</>:<div className="learningContinueState"><h2>Keep learning about what matters to you.</h2><p>iXo can continue asking focused questions about your priorities, preferences and changing circumstances. You can stop whenever you want.</p><button className="primary" disabled={adaptiveBusy||briefingLoading} onClick={()=>void begin()}>{adaptiveBusy||briefingLoading?'Preparing the next question...':'Continue learning '+String.fromCodePoint(0x2192)}</button></div>}</div><div className="mapHome">{memoryLoading||!memory?<div className="mapKnowledgeLoading" role="status" aria-live="polite"><span className="mapKnowledgeSpinner" aria-hidden="true"/><div><strong>Loading your iXo knowledge…</strong><p>Syncing your memory and updating your knowledge depth. The percentage shown is temporary.</p></div></div>:null}<Map model={model} highlight={rewardAreas} depth={depth}/>{model.nativeAreas&&model.nativeAreas.length>0&&<details className="nativeAreas"><summary>Native iXo areas · {model.nativeAreas.length} reported</summary><p>These are the categories returned by native iXo. The circular MY iXo learning map retains its original ten broader themes until their correspondence is verified.</p><div className="nativeAreaGrid">{model.nativeAreas.map(a=><div key={a.id}><b>{a.label}</b><span>{a.factCount===null?(a.covered?'Context present':'No confirmed count'):a.factCount+' saved facts'}</span></div>)}</div></details>}<div className="mapHomeCopy">{rewardAreas.length>0?<><b className="mapReward">iXo UNDERSTANDS YOU BETTER</b><p>{lastLearning?.items.length?rewardAreas.map(x=>labels[x]).join(' + ')+' was strengthened by newly visible durable learning.':'Your answer was processed; the current native map is shown as iXo reports it.'}</p>{coverageShift&&<p className="coverageNote">Native map coverage recalculated {coverageShift.before}/10 → {coverageShift.after}/10. This is a current-context classification, not knowledge being erased.</p>}</>:<><b>MY iXo KNOWLEDGE DEPTH</b><p>Knowledge depth is MY iXo’s evidence-based view of how much durable, usable context it has across the 10 Personal Map areas. It is not a score of your life.</p></>}</div></div></div></>:<div className="learningHome connectLearningHome"><div className="nextLearning connectLearningCard"><div className="eyebrow">BUILD YOUR PERSONAL INTELLIGENCE</div><h2>Your iXo becomes more useful as it learns what matters about you.</h2><p>Connect your Personal Map and durable Memory. MY iXo will find the most useful thing to understand next — one question at a time.</p><button className="primary" onClick={begin}>Connect My iXo {String.fromCodePoint(0x2192)}</button></div><div className="mapHome"><Map model={model}/></div></div>}{user&&<div className="meUtilities"><button disabled={memoryLoading} onClick={openMemory}>{memoryLoading?'Loading...':'What iXo Knows'}</button></div>}</section>}

    {stage==='demo'&&<section className="flow"><div className="panel">{phase==='thinking'?<div className="center"><div className="eyebrow">LIVE iXo STATUS</div><div className="statusSteps">{liveStatuses.map((s,i)=><div key={s} className={i<processStep?'complete':i===processStep?'current':''}><span>{i<processStep?String.fromCodePoint(0x2713):i+1}</span><b>{s}</b></div>)}</div><div className="scan"/></div>:phase==='reveal'?<div className="center"><div className="eyebrow">PERSONAL MAP UPDATED</div><h2>{changed.length?('iXo added context to '+changed.length+' '+(changed.length===1?'area':'areas')):'Your answer added useful context to iXo'}</h2><div className="jump">{previousLabel} {String.fromCodePoint(0x2192)} {mapProgress(model).label}</div>{lastLearning&&<div className="learningReceipt"><div className="eyebrow">WHAT I LEARNED</div>{lastLearning.answer&&<div className="learningEvidence stated"><span>YOU SAID</span><p>{lastLearning.answer}</p></div>}{lastLearning.items.length?lastLearning.items.map(x=><div className={'learningEvidence '+x.kind} key={x.id}><span>{x.label.toUpperCase()} · {x.category.replace(/[_-]+/g,' ')}</span><p>{x.value}</p></div>):<p className="helper">Your answer was accepted, but iXo has not exposed a new or revised durable memory from it yet.</p>}<div className="learningMeta">Profile revision {lastLearning.profileRevision} · index {lastLearning.indexStatus}</div></div>}{changed.length>0?<div className="learned">{changed.map(c=><div key={c}><b>{labels[c]}</b> {String.fromCodePoint(0x00B7)} new saved context</div>)}</div>:<p className="helper">The answer was saved, but it did not create a newly covered Personal Map area. iXo can still use the context.</p>}<button className="primary" onClick={()=>setPhase('ask')}>Continue &rarr;</button></div>:<><div className="eyebrow">{questionLabel} {String.fromCodePoint(0x00B7)} {progress.label} {model.mode==='areas'?'AREAS':'DIMENSIONS'} UNDERSTOOD</div>{currentPrompt?<>{user&&learningPlan?.next&&<div className="learningTarget"><span>WHY THIS QUESTION</span><b>{labels[learningPlan.next.area]} · {learningPlan.next.construct}</b><p>{learningPlan.next.reason} The goal is to {learningPlan.next.questionIntent}.</p></div>}<h2>{currentPrompt}</h2><p className="helper">{currentHelper}</p><div className="chips">{chips.map(c=><button key={c.id} onClick={()=>user?toggleOption(c.id):setAnswer(c.label)} className={(user?selected.includes(c.id):answer===c.label)?'selected':''}>{c.label}</button>)}</div>{(!user||question?.allow_custom!==false)&&<textarea value={answer} onChange={e=>setAnswer(e.target.value)} placeholder={currentPlaceholder}/>} {connectError&&<div className="connectError">{connectError}</div>}<div className="actions"><button className="primary" onClick={()=>user?sendNative(false):sendDemo()}>Send to iXo &rarr;</button>{user&&question?.allow_skip&&<button onClick={()=>sendNative(true)}>Skip</button>}{!user&&<button onClick={()=>{setDemoQi(Math.min(demoQi+1,questions.length-1));setAnswer('')}}>Skip</button>}</div></>:<div className="center"><div className="thinking">{session?.generation?.state==='generating'?'iXo is preparing your next question...':'No question is available yet.'}</div></div>}</>}</div><Map model={model} highlight={changed}/></section>}

    {stage==='memory'&&memory&&<MemoryInspector memory={memory} setMemory={m=>{setMemory(m);setNativeContext(null)}} onClose={()=>setStage('hero')}/>}
    {stage==='today'&&memory&&<TodayView memory={memory as any} question={question?{id:question.id,text:question.text,reason:question.reason}:null} onMirror={()=>openView('mirror')} onDecide={()=>openView('decide')} onVerificationRequired={()=>{setVerifyError('');setVerifyOpen(true)}}/>}
    {stage==='mirror'&&memory&&<MirrorView memory={memory as any} nativeContext={nativeContext} onMemory={()=>openView('memory')} onDecide={()=>openView('decide')}/>}
    {stage==='decide'&&<DecisionLab/>}
    {stage==='ask'&&<AskIxoView/>}
    {stage==='timeline'&&memory&&<TimelineView memory={memory as any}/>}

    {stage==='done'&&<section className="finish"><Map model={model} highlight={changed}/><div className="eyebrow">{user?'iXo BRIEFING COMPLETE':'PERSONAL MAP UPDATED'}</div><h2>{user?'Your iXo has a clearer picture of you.':'Your iXo knows more than it did 10 minutes ago.'}</h2><p>{user?(session?.completion_summary||'Your Personal Map will keep evolving as iXo learns from future conversations and connected context.'):'One continuously evolving understanding of you.'}</p><button className="primary" onClick={()=>setStage('hero')}>Return to My iXo &rarr;</button>{!user&&<button onClick={resetDemo}>Reset demo</button>}</section>}

    {stage==='connect'&&<section className="panel connect"><div className="eyebrow">CONNECT MY iXo</div>{user?<><h2>Connected to your iXo</h2><p className="connectedAs">{user.full_name||user.email}</p><p>Your credentials are not stored in this browser. The connection uses secure, HttpOnly session cookies and automatically refreshes your iXo session when needed.</p><div className="actions"><button className="primary" onClick={()=>setStage('hero')}>Use My Personal Map &rarr;</button><button onClick={disconnect}>Disconnect</button></div></>:<><h2>Sign in to your iXo</h2><p>Connect using your existing iXo account. My iXo forwards authentication requests securely to iXo and does not store your password or sign-in code.</p><div className="loginForm">{authOptions?.email_code_enabled&&<div className="actions" role="group" aria-label="Sign-in method"><button type="button" disabled={connecting} aria-pressed={authMode==='password'} onClick={()=>{resetAuth();setAuthMode('password')}}>Password</button><button type="button" disabled={connecting} aria-pressed={authMode==='code'} onClick={()=>{resetAuth();setAuthMode('code')}}>Email sign-in code</button></div>}<label>iXo email<input type="email" value={email} onChange={e=>{setEmail(e.target.value);resetAuth()}} disabled={connecting} autoComplete="username"/></label>{authMode==='password'?<label>iXo password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" disabled={connecting}/></label>:challenge?<label>Six-digit sign-in code<input inputMode="numeric" autoComplete="one-time-code" value={signInCode} maxLength={6} disabled={connecting} onChange={e=>setSignInCode(e.target.value.replace(/[^0-9]/g,''))}/></label>:<p>Request a code sent by iXo to your email address.</p>}{connectError&&<div className="connectError" role="alert">{connectError}</div>}{authMode==='password'?<button className="primary" disabled={connecting||!email.trim()||!password} onClick={connect}>{connecting?'Connecting...':'Connect My iXo '+String.fromCodePoint(0x2192)}</button>:challenge?<><button className="primary" disabled={connecting||signInCode.length!==6} onClick={connect}>{connecting?'Verifying...':'Verify code and connect'}</button><button disabled={connecting||authClock<resendAt} onClick={()=>void requestSignInCode()}>{authClock<resendAt?'Resend in '+Math.ceil((resendAt-authClock)/1000)+'s':'Resend code'}</button></>:<button className="primary" disabled={connecting||!email.trim()} onClick={()=>void requestSignInCode()}>{connecting?'Requesting...':'Send sign-in code'}</button>}<p><a href="https://app.ixo.chat/" target="_blank" rel="noopener noreferrer">Open official iXo sign-in</a>{authOptions?.google_auth_enabled?' (including Google sign-in)':''}. Signing in there does not automatically connect My iXo.</p></div><p className="securityNote">We never ask for API keys, browser cookies, or bearer tokens.</p><button disabled={connecting} onClick={()=>{resetAuth();setStage('hero')}}>&larr; Back</button></>}</section>}

    {(['hero','demo','done'].includes(stage))&&<section className="how"><div className="eyebrow">THE INTELLIGENCE LOOP</div><h2>One conversation. A clearer picture.</h2><div className="steps">{[['01','Adaptive questioning','iXo chooses the next high-information question from your current context.'],['02','Context & memory',"Your answer is saved into iXo's revisioned personal context."],['03','Personal Map update','The app waits for iXo to finish indexing before refreshing the map.'],['04','Living Personal Map','The map evolves as you do. It is never a life score.']].map(x=><div key={x[0]}><span>{x[0]}</span><h3>{x[1]}</h3><p>{x[2]}</p></div>)}</div></section>}
    {verifyOpen&&<div className="verifyOverlay"><section className="panel verifyPanel"><div className="eyebrow">CONTACT VERIFICATION</div><h2>Confirm your contact email</h2><p>This email is used only to satisfy iXo's contact verification requirement. It does not change your iXo login.</p>{verifyStep==='email'?<form className="verifyForm" onSubmit={e=>{e.preventDefault();if(!verifyBusy&&contactEmailValid)void sendVerification()}}><label>Contact email<input type="email" placeholder="name@example.com" value={contactEmail} onChange={e=>{setContactEmail(e.target.value);if(verifyError)setVerifyError('')}} autoComplete="email"/></label></form>:<label className="verifyField">Enter the 6-digit code<input type="text" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={verifyCode} onChange={e=>{const next=e.target.value.trim();if(/^[0-9]*$/.test(next)&&next.length<=6){setVerifyCode(next);if(verifyError)setVerifyError('')}}} onKeyDown={e=>{if(e.key==='Enter'&&!verifyBusy&&verificationCodeValid){e.preventDefault();void confirmVerification()}}} autoComplete="one-time-code"/></label>}{verifyError&&<div className="connectError">{verifyError}</div>}<div className="actions">{verifyStep==='email'?<button className="primary" disabled={verifyBusy||!contactEmailValid} onClick={sendVerification}>{verifyBusy?'Sending...':'Send verification code'}</button>:<button className="primary" disabled={verifyBusy||!verificationCodeValid} onClick={confirmVerification}>{verifyBusy?'Confirming...':'Confirm code'}</button>}<button disabled={verifyBusy} onClick={()=>{setVerifyOpen(false);setVerifyError('');setVerifyCode('')}}>Not now</button></div></section></div>}
    </>}
    <footer>{user?'MY iXo · Personal Intelligence Operating System':'MY iXo · Executive prototype · Synthetic demo data only'}</footer>
  </div></main>
}
