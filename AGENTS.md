<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Routine Fit

- 기능을 바꾸기 전에 `docs/`에서 해당 문서를 먼저 읽는다. 시간 관리와 성장 기록은 `docs/time-growth.md`, PC 배치는 `docs/desktop-one-screen.md`, To-do는 `docs/todo-sessions.md`, 계정과 권한은 `docs/auth-account-cutover.md`.
- 끝내기 전에 `npm test`, `npm run typecheck`, `npm run build`를 실행한다. 화면을 바꿨으면 390px과 1440px에서 열어 본다.
- PC 기준은 1000px이다. `components/use-desk-layout.ts`와 `app/desk.css`를 함께 바꾼다.
- 저장은 revision 비교로 동시 저장 충돌을 막는다. 이 비교를 우회하거나 빼지 않는다.
- 요청이 없으면 색, 강아지 그림, 한국어 말투를 유지한다.
- `npm run db:migrate`와 운영 DB 명령은 요청을 받았을 때만 실행한다.

### 디자인 스킬

한 단계에 스킬 하나만 쓴다.

| 할 일 | 스킬 |
| --- | --- |
| 만들 것 정하기 | `grill-me` (사용자가 직접 부름) |
| 화면 점검하기 | `ux-heuristics`, 습관·알림이면 `hooked-ux` |
| 있는 화면 고치기 | `impeccable`, 움직임만이면 `emil-design-eng` |
| 새 소개 화면 만들기 | `design-taste-frontend` (사용자가 직접 부름) |
| 바꾼 코드 검사하기 | `web-design-guidelines`. 영어 대문자·따옴표·`&` 규칙은 한국어 화면에 쓰지 않는다 |
