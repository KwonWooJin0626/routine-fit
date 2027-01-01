import type { Metadata } from "next";
import "./globals.css";
import "./pet.css";
import "./media.css";
import "./spaces.css";
import "./planner-month.css";
import "./lifestyle-charts.css";
import "./ux-refresh.css";
import "./first-steps.css";
import "./planner-time-edit.css";
import "./companion-progress.css";
import "./planner-compact.css";
import "./routine-evidence.css";
import "./planner-soft.css";
import "./todo-sessions.css";
import "./sleep-balance.css";
import "./first-schedule.css";
import "./planner-toolbar.css";
import "./growth-workspace.css";
import "./planner-viewport.css";
import "./nutrition-workspace.css";
import "./desk.css";
import "./time-growth.css";
import "./touch-motion.css";

export const metadata: Metadata = {
  title: "ROUTINE FIT — 오늘의 작은 실천, 나다운 성장",
  description: "짧은 질문으로 작은 루틴을 시작하고, 계획과 실행 기록으로 나에게 맞는 자기개발 습관을 만들어 보세요.",
  icons: {
    icon: "/mark.svg",
    shortcut: "/mark.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
