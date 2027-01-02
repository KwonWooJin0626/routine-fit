import { z } from "zod";
import { plannerCategories,plannerDateSchema } from "./planner-model";

const id=z.string().min(1).max(50),time=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),amount=z.number().min(-1e9).max(1e9);
const category=z.enum(Object.keys(plannerCategories) as [keyof typeof plannerCategories,...(keyof typeof plannerCategories)[]]);
export const quarterSchema=z.string().regex(/^\d{4}-Q[1-4]$/);
export const ACTIVE_GOALS=3,STACK_LIMIT=12,CHAIN_LIMIT=3;

/** One thing to grow during a quarter. `metric` is optional: hours alone never claim improvement. */
export const quarterGoalSchema=z.object({
  id,quarter:quarterSchema,title:z.string().trim().min(1,"목표 이름을 적어주세요.").max(60),category,
  weeklyMinutes:z.number().int().min(30).max(6000).optional(),
  metric:z.object({label:z.string().trim().min(1,"무엇을 재는지 적어주세요.").max(30),unit:z.string().trim().max(10).default(""),start:amount,target:amount,
    values:z.array(z.object({date:plannerDateSchema,value:amount})).max(60).default([])}).refine(m=>m.start!==m.target,"시작 값과 목표 값을 다르게 적어주세요.").optional(),
  milestones:z.array(z.object({id,title:z.string().trim().min(1,"마일스톤 이름을 적어주세요.").max(60),due:plannerDateSchema,doneAt:plannerDateSchema.optional()})).max(12).default([]),
  createdAt:z.string().datetime(),closedAt:z.string().datetime().optional(),
});
/** A small habit placed right after something that already happens. */
export const habitStackSchema=z.object({
  id,title:z.string().trim().min(1,"이어 할 일을 적어주세요.").max(60),minutes:z.number().int().min(1).max(60),category,
  anchor:z.discriminatedUnion("kind",[
    z.object({kind:z.literal("block"),id,title:z.string().max(60)}),
    z.object({kind:z.enum(["wake","breakfast","lunch","dinner"])}),
    z.object({kind:z.literal("stack"),id}),
  ]),
  routineId:z.string().max(100).optional(),goalId:id.optional(),
  createdAt:plannerDateSchema,changedAt:plannerDateSchema.optional(),endedAt:plannerDateSchema.optional(),
  done:z.array(plannerDateSchema).max(120).default([]),
});
export const weeklyReviewSchema=z.object({
  id,from:plannerDateSchema,until:plannerDateSchema,closedAt:z.string().datetime(),note:z.string().trim().max(300).default(""),focus:z.string().trim().max(100).default(""),
  plannedMinutes:z.number().min(0),actualMinutes:z.number().min(0),doneTodos:z.number().int().min(0),
  goals:z.array(z.object({id,title:z.string().max(60),minutes:z.number().min(0)})).max(10),
});
export const quarterResultSchema=z.object({
  quarter:quarterSchema,closedAt:z.string().datetime(),totalMinutes:z.number().min(0),recordedDays:z.number().int().min(0),
  goals:z.array(z.object({id,title:z.string().max(60),minutes:z.number().min(0),milestones:z.number().int().min(0),milestonesDone:z.number().int().min(0),
    metric:z.object({label:z.string().max(30),unit:z.string().max(10),start:amount,target:amount,latest:amount}).optional()})).max(10),
});
export const timeGrowthSchema=z.object({
  goals:z.array(quarterGoalSchema).max(60).default([]),
  stacks:z.array(habitStackSchema).max(40).default([]),
  review:z.object({weekday:z.number().int().min(0).max(6),time}).default({weekday:0,time:"21:00"}),
  reviews:z.array(weeklyReviewSchema).max(120).default([]),
  results:z.array(quarterResultSchema).max(40).default([]),
  /** Goal of every plan item that had one, kept after the item itself is removed so past hours stay counted. */
  links:z.record(z.string().max(70),id).refine(v=>Object.keys(v).length<=3000,"목표 연결이 너무 많아요.").default({}),
}).superRefine((v,c)=>{for(const rows of [v.goals,v.stacks,v.reviews])if(new Set(rows.map(r=>r.id)).size!==rows.length)c.addIssue({code:"custom",message:"중복된 항목이 있어요."});});
export type TimeGrowth=z.infer<typeof timeGrowthSchema>;
export type QuarterGoal=z.infer<typeof quarterGoalSchema>;
export type HabitStack=z.infer<typeof habitStackSchema>;
export type WeeklyReview=z.infer<typeof weeklyReviewSchema>;
export const emptyTimeGrowth=():TimeGrowth=>timeGrowthSchema.parse({});
