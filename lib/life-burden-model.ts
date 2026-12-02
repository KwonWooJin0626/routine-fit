import { z } from "zod";
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s=>!Number.isNaN(Date.parse(s+"T12:00Z"))&&new Date(s+"T12:00Z").toISOString().slice(0,10)===s);
export const burdenFeedbackSchema=z.object({date,at:z.string().datetime(),stress:z.number().int().min(1).max(5),energy:z.number().int().min(1).max(5)}).strict().refine(r=>new Date(Date.parse(r.at)+9*3600000).toISOString().slice(0,10)===r.date,"피드백 날짜를 확인해주세요.");
export const lifeBurdenSchema=z.object({enabled:z.boolean().default(true),feedback:z.array(burdenFeedbackSchema).max(90).refine(rows=>new Set(rows.map(r=>r.date)).size===rows.length,"하루에 한 개의 피드백만 저장해요.").default([])});
export type BurdenFeedback=z.infer<typeof burdenFeedbackSchema>;
export type LifeBurdenSettings=z.infer<typeof lifeBurdenSchema>;
