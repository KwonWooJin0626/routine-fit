import { emptyPlanner,plannerBlockSchema,type Planner,type PlannerBlock } from "./planner-model";
import { weekday,addDate,occursOn } from "./planner";

export type FirstScheduleDraft={title:string;date:string;start:string;end:string;category:PlannerBlock["category"];repeat:boolean;weekdays:number[];until:string;noEnd:boolean;location:string;task:string;mental:number|null;physical:number|null};
export const firstSchedulePlanner=():Planner=>({...emptyPlanner(),gettingStarted:{status:"active"}});
export function newFirstScheduleDraft(date:string):FirstScheduleDraft{return {title:"",date,start:"",end:"",category:"study",repeat:false,weekdays:[weekday(date)],until:"",noEnd:true,location:"",task:"",mental:null,physical:null};}
export function firstScheduleBlock(draft:FirstScheduleDraft,id:string):PlannerBlock{
 if(!draft.title.trim())throw new Error("일정 이름을 입력해주세요.");
 if(!draft.start||!draft.end)throw new Error("시작 시간과 종료 시간을 선택해주세요.");
 if(draft.repeat&&!draft.noEnd&&!draft.until)throw new Error("반복 종료일을 선택해주세요.");
 const block=plannerBlockSchema.parse({id,title:draft.title,category:draft.category,date:draft.date,start:draft.start,end:draft.end,kind:draft.repeat?"fixed":"once",weekdays:draft.repeat?draft.weekdays:[],until:draft.repeat&&!draft.noEnd?draft.until:undefined,location:draft.location,task:draft.task,mental:draft.mental??3,physical:draft.physical??2,mentalSource:draft.mental===null?"unknown":"user",physicalSource:draft.physical===null?"unknown":"user",shade:1,excludedDates:[]});
 firstScheduleDate(block);return block;
}
export function firstScheduleDate(block:PlannerBlock){
 const date=firstScheduleOccurrence(block);if(date)return date;
 throw new Error("선택한 기간 안에 반복 요일이 없어요. 요일이나 종료일을 조정해주세요.");
}
export function firstScheduleOccurrence(block:PlannerBlock){
 // At most 90 excluded dates are stored; include the following full week.
 for(let offset=0;offset<98;offset++){const date=addDate(block.date,offset);if(block.until&&date>block.until)return;if(occursOn(block,date))return date;}
}
/** Call before saving the plan; commit the milestone with the real block, never on opening a form. */
export function registerFirstSchedule(before:Planner|undefined,next:Planner,now=new Date()):Planner{
 const previous=before?.gettingStarted;
 if(previous?.status==="registered")return {...next,gettingStarted:{...previous,...(next.gettingStarted?.status==="registered"?{dismissed:next.gettingStarted.dismissed??previous.dismissed}:{})}};
 if(!previous||before?.blocks.length)return next;
 const ids=new Set(before?.blocks.map(b=>b.id)),block=next.blocks.find(b=>!ids.has(b.id));
 return block?{...next,gettingStarted:{status:"registered",blockId:block.id,date:firstScheduleDate(block),registeredAt:now.toISOString()}}:next;
}
export function firstScheduleEnded(block:PlannerBlock,date:string,now:Date){
 const start=new Date(`${date}T${block.start}:00+09:00`).getTime();
 const end=new Date(`${date}T${block.end}:00+09:00`).getTime()+(block.end<block.start?86400000:0);
 return Number.isFinite(start)&&Number.isFinite(end)&&end<=now.getTime();
}
