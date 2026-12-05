import { z } from "zod";

export const effectTypes=["study","work","exercise","growth","social","sleep","rest","leisure","none","meal","commute"] as const;
export const effectLabels:Record<EffectType,string>={study:"학업·공부",work:"업무",exercise:"운동",growth:"자기계발",social:"교류",sleep:"수면",rest:"휴식",leisure:"여가",none:"준비·생활 기록",meal:"식사",commute:"이동·통학"};
export type EffectType=typeof effectTypes[number];
export const PET_FULLNESS_DECAY_PER_MINUTE=.25;
export const PET_SLEEP_FULLNESS_DECAY_PER_MINUTE=.1;
export const PET_SLEEP_STAMINA_PER_HOUR=10;
export const PET_SLEEP_FULL_RATE_MINUTES=420;
export const PET_SLEEP_EXTRA_STAMINA_PER_HOUR=4;
export const PET_SLEEP_RECOVERY_MINUTES_PER_DAY=540;
export const PET_FULLNESS_DECAY_PER_HOUR=PET_FULLNESS_DECAY_PER_MINUTE*60;
export const PET_IDLE_STAMINA_PER_HOUR=1;
export const PET_IDLE_STRESS_PER_HOUR=.1;
export const PET_IDLE_RECOVERY_MINUTES_PER_DAY=360;
export const petSourceSchema=z.object({kind:z.enum(["routine","planner","todo","sleep","manual"]),id:z.string().min(1).max(150),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),sessionId:z.string().uuid().optional()}).strict().refine(s=>!s.sessionId||s.kind==="todo","추가 실천 ID는 To-do 기록에만 사용할 수 있어요.");
export type PetSource=z.infer<typeof petSourceSchema>;
export const executionPlanSchema=z.object({source:petSourceSchema,minutes:z.number().min(0).max(1440),capturedAt:z.string().datetime(),start:z.string().datetime().optional(),end:z.string().datetime().optional(),mental:z.number().int().min(1).max(5).optional(),physical:z.number().int().min(1).max(5).optional(),canonicalId:z.string().max(100).optional(),family:z.string().max(40).optional(),effect:z.enum(effectTypes).optional()}).strict();
export type ExecutionPlan=z.infer<typeof executionPlanSchema>;
export const sourceKey=(s:PetSource)=>`${s.kind}:${s.date}:${s.id}${s.sessionId?":"+s.sessionId:""}`;
const burdenRating=z.number().int().min(1).max(5);
const burdenPair=z.object({mental:burdenRating.optional(),physical:burdenRating.optional()}).strict();
export const petBurdenSchema=z.object({planned:burdenPair.optional(),actual:burdenPair.optional()}).strict();
export const executionInputSchema=z.object({
  title:z.string().trim().min(1).max(150),type:z.enum(effectTypes),start:z.string().datetime(),end:z.string().datetime(),
  intensity:z.enum(["light","moderate","high"]).default("moderate"),fullness:z.union([z.literal(30),z.literal(60),z.literal(80)]).optional(),
  burden:petBurdenSchema.optional(),mealMinutes:z.number().int().min(1).max(180).optional(),
  breaks:z.array(z.object({start:z.string().datetime(),end:z.string().datetime()}).strict()).max(5).optional(),
  source:petSourceSchema,status:z.enum(["done","partial"]).default("done"),linkTo:z.string().max(100).optional(),
  todoComplete:z.boolean().optional(),newTodo:z.object({title:z.string().trim().min(1).max(60),category:z.enum(["study","work","task","meal","growth","exercise","social","rest","commute"])}).strict().optional(),
}).strict();
export type ExecutionInput=z.infer<typeof executionInputSchema>;
export type PetExecution=Omit<ExecutionInput,"source"|"linkTo"|"newTodo">&{plans?:ExecutionPlan[];growthKind?:"task"|"reading"|"walk"|"cardio";id:string;sources:PetSource[];cancelled:boolean;cancelledStatus?:"skipped";feeling:"fresh"|"same"|"tired";updatedAt:string};
export type PetStats={stamina:number;maxStamina:number;stress:number;fullness:number;fitnessXP:number;fitnessTotalXP:number;learningXP:number;learningTotalXP:number;learningLevel:number};
export const initialPetStats=():PetStats=>({stamina:80,maxStamina:100,stress:30,fullness:60,fitnessXP:0,fitnessTotalXP:0,learningXP:0,learningTotalXP:0,learningLevel:1});
export type PetSeed={at:string;lastEvidenceAt:string;stats:PetStats;sleepMinutesByWakeDate?:Record<string,number>};
export type PetDocument={version:1;ruleVersion:"2026-10-pet-v1"|"2026-11-pet-v2"|"2026-12-pet-v3";lifecycleId:string;adoptedAt:string;lastBathedAt?:string;care?:import("./pet-care").PetCareState;name:string;visible:boolean;reducedMotion:boolean;records:PetExecution[];seed:PetSeed;archivedCount:number;receipts:{key:string;hash:string}[]};
export type PetEffect={id:string;title:string;type:EffectType;end:string;stamina:number;stress:number;fitnessXP:number;learningXP:number;requestedFitnessXP:number;fullness?:number};
export type PetView={profile:{name:string;visible:boolean;reducedMotion:boolean;adoptedAt:string;archivedCount:number};stats:PetStats;baseState:"idle"|"tired";reasons:string[];evaluatedAt:string;changes:PetEffect[];todayFitnessXP:number;pausedByGap:boolean;burden?:import("./life-burden").BurdenView;hygiene?:import("./pet-hygiene").PetHygiene;care?:ReturnType<typeof import("./pet-care").petCareView>};
export type PetResult={document:PetDocument|null;view:PetView|null;revision:number;appRevision:number;reactionId?:string;duplicate?:boolean;coinChange?:number};
export const petCommandSchema=z.discriminatedUnion("action",[
  z.object({action:z.literal("adopt"),name:z.string().trim().min(1).max(20)}).strict(),
  z.object({action:z.literal("bathe")}).strict(),
  z.object({action:z.literal("buy"),item:z.enum(["bone","meat","star","soap"])}).strict(),
  z.object({action:z.literal("care_start"),id:z.string().uuid(),kind:z.enum(["feed","brush","bath"]),item:z.enum(["bone","meat","star"]).optional()}).strict(),
  z.object({action:z.literal("care_complete"),id:z.string().uuid()}).strict(),
  z.object({action:z.literal("care_cancel"),id:z.string().uuid()}).strict(),
  z.object({action:z.literal("record"),record:executionInputSchema}).strict(),
  z.object({action:z.literal("edit"),id:z.string().min(1).max(100),record:executionInputSchema}).strict(),
  z.object({action:z.literal("cancel"),id:z.string().min(1).max(100),replacementStatus:z.literal("skipped").optional()}).strict(),
  z.object({action:z.literal("feeling"),id:z.string().min(1).max(100),feeling:z.enum(["fresh","same","tired"])}).strict(),
  z.object({action:z.literal("settings"),name:z.string().trim().min(1).max(20),visible:z.boolean(),reducedMotion:z.boolean()}).strict(),
  z.object({action:z.literal("reset"),confirm:z.literal("강아지 새로 시작")}).strict(),
]);
export type PetCommand=z.infer<typeof petCommandSchema>;
export const petRequestSchema=z.object({key:z.string().uuid(),revision:z.number().int().min(0),appRevision:z.number().int().min(1),command:petCommandSchema}).strict();
export type PetRequest=z.infer<typeof petRequestSchema>;
export class PetError extends Error{constructor(message:string,public status=400){super(message);}}
