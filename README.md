# ROUTINE FIT

짧은 질문으로 작은 실천을 시작하고, 일정과 실행 기록으로 루틴을 조정하는 자기개발 React 웹서비스입니다.
Next.js 화면·추천 엔진·주간/하루 계획은 Supabase Auth에서 확인한 사용자와 Neon Postgres의 계정별 기록을 연결합니다.

서비스: [routine-fit-seven.vercel.app](https://routine-fit-seven.vercel.app/)

GitHub `main` 브랜치는 Vercel 프로젝트에 연결되어 변경 시 자동 배포됩니다.

## 프로필 메뉴 · 2026-10-28

상단과 왼쪽 아래의 프로필 아이콘에서 설정·기초 프로필 수정·데이터 내려받기·초기화·로그아웃을 이용할 수 있습니다. 메뉴는 키보드 방향키·Esc와 바깥 클릭을 지원합니다. 초기화는 삭제 범위를 확인한 뒤 실행하며, 로그인 계정은 유지하고 첫 질문으로 돌아갑니다. 체험 모드에서는 체험 데이터만 초기화하거나 체험을 종료합니다.

## 2026-10-27 개편

- 기초 질문은 버튼 중심의 한 화면 구성으로 제공하며, 키·몸무게는 선택 입력입니다.
- 질문 후 기본 루틴을 즉시 제공하고 목표·가능 시간·집중 시간·실천 장벽은 선택적으로 추가합니다.
- 계획표 작성 시 예정 일정 기준 생활패턴 분석이 열립니다. 실행 체크와 예정 시간을 구분합니다.
- 오늘의 컨디션 수정 후 오늘의 루틴으로 이동합니다. 영양·InBody 등록은 선택 기능입니다.
- 아침·저녁 자체 작성 글귀, 선택적 한 줄 회고, 웹 취침·기상 체크인과 실제 시각 수정 기능을 제공합니다.
- Resend 연결 코드는 준비되어 있으며, 발송 서비스·발신 도메인·예약 실행 설정 전에는 메일을 보내지 않습니다.
- 기존 기록은 보존합니다. 새 범위 응답을 임의의 정확한 숫자·건강 점수·영양소 결핍으로 환산하지 않습니다.

상세 흐름·데이터 의미·메일 설정은 [개편 문서](docs/self-development-flow.md)를 참고하세요.

## 기존 기능

- 선택 가능한 즉흥형·계획형 이용 방식, 챕터 전환의 상단 스크롤·제목 포커스
- 생활패턴 질문, 근거 자료 안내, 오늘의 컨디션에 따른 핵심 루틴 조정
- 24시간 하루 원, 마감 역산, 습관 잇기, 주간 리뷰, 분기 목표와 성장 기록 ([설명](docs/time-growth.md))
- 직접 만드는 루틴, 추천 루틴 선택, 완료 체크와 주간 리포트
- 핵심 루틴 / 하루 전체 계획 모드, 주간 고정 일정과 날짜별 일정, 다른 날짜 루틴 미리보기
- 카테고리별 블록 라이브러리, 드래그 배치, 연결된 일정 일괄 수정·삭제, 전체/정리 시간표
- 한 화면씩 답하는 오늘 체크인, 기본 체크만으로 끝내거나 예정 활동 추가
- 일정 발생 날짜별 완료·부분 진행·미진행·취소와 수행 당시 스냅샷, 건강 루틴과 분리된 주간 수행 기록
- 19종 영양소·보충 성분의 역할·효과·한계·출처, 식단 기반 최대 5개 우선 검토 후보 (근거 부족 시 0개)
- 음식·섭취 프로필, 원료 필터, 단일·복합 제품 선호·장단점, WPC/WPI/식물성 분기, iHerb 유형 검색
- InBody 수치 수동 등록, 선택적 이미지 OCR
- Supabase Auth의 Google 로그인·로그아웃, Neon 저장·복원, JSON 내보내기·이전 파일 가져오기

## 기술 구조

React 19 + TypeScript → Next.js 16 App Router → Supabase Auth 세션 검증 → Drizzle ORM / pg → Neon Postgres

Vercel Functions와 DB는 Singapore 리전을 사용합니다. 운영 DB와 개발/미리보기 DB는 분리되어 있습니다.
DB 연결은 TLS 인증서·호스트 이름 검증(`sslmode=verify-full`)을 명시합니다.
추천은 기존 규칙 기반 엔진이며, LLM 호출이나 영양 결핍 진단을 구현한 것은 아닙니다.

## 로컬 실행

Node.js 24.x와 npm이 필요합니다.

```sh
npm ci
vercel link
vercel env pull .env.local --environment=development
npm run db:migrate
npm run dev
```

`vercel link`에서는 본인이 소유한 올바른 팀·프로젝트를 선택하세요. 개발 서버 주소는 `http://127.0.0.1:5173`입니다.
Neon 환경변수를 불러온 후, 전용 Supabase 프로젝트의 URL·publishable key를 개발 환경에 입력하세요.
별도 설정 시 `.env.example`의 변수명만 참고하고, 실제 값은 로컬 또는 플랫폼의 비밀 환경변수에 입력하세요.

| 변수 | 용도 |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | 전용 Supabase 프로젝트 URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | 전용 Supabase 프로젝트 공개 키 |
| `DATABASE_URL` | 서버 실행용 pooled 연결 |
| `DATABASE_URL_UNPOOLED` | 스키마 마이그레이션용 direct 연결 |
| `GOOGLE_VISION_API_KEY` | 선택적 OCR 키. 없으면 수동 입력 사용 |

`db:migrate`는 `.env.local`의 대상 DB에 적용합니다. 운영 적용은 대상·마이그레이션을 먼저 검토하고 별도로 실행하세요.
앱 빌드가 운영 DB 마이그레이션을 자동 실행하지 않도록 분리했습니다.

## Google 로그인 연결

1. Google Auth Platform에서 External·Testing과 테스트 사용자를 설정합니다. Data Access에는 `openid`, `userinfo.email`, `userinfo.profile` 범위를 사용합니다.
2. Web application 클라이언트를 만듭니다. 개발 origin에는 `http://127.0.0.1:5173`을 입력하고, Authorized redirect URI에는 Supabase의 Google 공급자 화면에 표시된 콜백 주소를 그대로 입력합니다.
3. Supabase Authentication → Providers → Google에 Client ID와 Secret을 입력합니다. URL Configuration에는 개발 복귀 주소 `http://127.0.0.1:5173/auth/callback`과 사용할 고정 미리보기·운영 복귀 주소를 등록합니다.
4. 계정과 데이터 소유자는 Supabase UUID를 사용합니다. 이전 기록은 서버 전용 이전 원장으로 검증·이관하며 런타임 환경변수로 다른 소유자를 지정하지 않습니다. 미연결 기록의 복구는 이전 시 확인된 이메일과 Supabase에서 인증된 이메일이 일치할 때만 허용하며, 양쪽에 데이터가 있으면 덮어쓰지 않습니다. 절차와 접근 권한은 [인증·계정 이전 검토](docs/auth-account-cutover.md)를 참고하세요.

Google의 Client Secret은 Supabase 공급자 설정에 입력합니다. 프로젝트 URL과 publishable key는 로컬 환경 및 Vercel에 등록합니다. [Supabase Google 설정](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)

## 네이버 로그인 연결

1. 네이버 개발자센터에서 웹 애플리케이션을 등록하고 네이버 로그인을 선택합니다. Callback URL에는 ROUTINE FIT 전용 Supabase의 Custom OAuth Providers 등록 화면에 표시된 콜백 주소를 입력합니다.
2. Supabase Authentication → Providers → Custom OAuth Providers에서 Auto-discovery (OIDC) 공급자를 만듭니다. 공급자 식별자는 `custom:naver`, Issuer는 `https://nid.naver.com`입니다. 네이버 Client ID와 Client Secret으로 등록하고, 이메일 없는 로그인을 허용합니다(`email_optional: true`). Scope는 `openid`, PKCE는 활성화합니다.
3. 공급자가 연결되면 앱의 서버 환경에 `SUPABASE_NAVER_ENABLED=true`를 설정합니다. Google과 같은 앱 복귀 주소 `/auth/callback`을 사용합니다.

처음 네이버로 로그인한 계정에는 자체 기록을 저장합니다. 기존 Google·Supabase Auth 기록을 연결하려면 두 계정의 소유권 확인이 필요합니다.

## 검증

```sh
npm run typecheck
npm test
npm run build
npm audit --omit=dev
```

자동 테스트는 추천·계획 엔진, 인증 거절·계정별 접근·동시 저장 충돌, 이전 데이터 호환성, 문진 안내·초안 분기, 공통 챕터 스크롤, 영양 추천·알레르기·제품 유형 분기와 날짜별 일정 수행 기록을 검사합니다.

## 영양 가이드의 범위

GPT/LLM은 연결하지 않습니다. 제품 판매 문구가 아닌 NIH ODS·NCCIH 등의 성분 자료를 검토한 정적 데이터와 규칙으로 설명합니다. 성분 자료는 `lib/nutrition.ts`, 사용자 확인 정보는 `lib/nutrition-profile.ts`에 정의합니다.

추천 후보는 결핍 진단·처방이나 동시 복용 목록이 아닙니다. 음식 원료·자유 입력·복용약·질환·기존 영양제 등 위험·불확실성은 보수적으로 처리하며, 개인화 상품 추천을 보류할 수 있습니다. 동일 프로필을 루틴의 식품 안내에도 적용합니다. 제품별 실제 라벨·제공량이 없어 영양소 총량이나 안전성을 계산했다고 표시하지 않습니다.

iHerb 공식 카탈로그·성분표·가격·재고 API 권한은 미확인입니다. 현재 외부 링크는 명시적으로 **유형 검색**이며, 조건에 적합하다고 검증된 실제 상품 추천이 아닙니다. 정식 상품 비교는 승인된 피드/재사용 권한과 SKU별 라벨 검토 후 별도로 연결해야 합니다. 조회·계획·클릭을 실제 섭취·구매로 기록하지 않습니다.
챕터 전환 때만 세로 스크롤을 초기화하며 입력·체크·상세 펼치기에서는 위치를 유지합니다. 팝업은 팝업 내부를, 메뉴·계획 단계는 문서도 함께 초기화합니다.
- 인증 HTTP 검증: `scripts/verify-supabase-api.mjs`. 미인증·위조 신원 차단을 확인하며, 실제 로그인 검증은 별도의 Supabase 테스트 계정 쿠키가 필요합니다. 계정 이전·격리는 `scripts/test-account-migration.mjs`와 기존 엔진/API 테스트로 확인합니다.
운영 API의 미인증·위조 신원 차단과 개발 DB의 실제 저장·복원·계정 이전을 구분해 검사합니다. 실제 Google·네이버 로그인 완료와 회원 세션 검증 범위는 검증 결과에 별도로 기록합니다.

개발 통합 검증은 로컬 서버와 별도 개발 DB, `.env.production.local`이 준비된 경우에만 명시적으로 실행합니다:

```sh
node --env-file=.env.local scripts/verify-supabase-api.mjs
```

이 스크립트는 계정을 생성하거나 데이터를 수정하지 않습니다. 별도로 준비한 Supabase 테스트 계정 쿠키가 있으면 회원 요청 검사도 수행합니다.
2026-12-03 운영 의존성 감사에는 Zod 3의 high 경고 1건이 남아 있습니다(critical 0건).
Next.js 16.4.6·Vercel Functions 3.12.0·cross-spawn 수정판을 적용했습니다. Zod 4 전환은 기존
입력 스키마와 저장 데이터의 호환성 검증이 필요합니다. 자세한 내용은 인증·계정 이전 검토 문서를 참고하세요.

## 기존 데이터 이전

기존 Sites 서비스는 수정하거나 중단하지 않았습니다. 새 인증 계정은 기존 ChatGPT 계정과 자동으로 연결하지 않습니다.

1. 기존 서비스에 본인 계정으로 로그인해 설정에서 JSON을 내보냅니다.
2. 새 서비스에 로그인하고 `/import`를 엽니다.
3. 대상 계정과 파일 요약을 확인하고 건강정보 이전에 동의한 뒤 가져옵니다.
4. 새 서비스에서 루틴·계획·기록이 복원됐는지 확인합니다.

새 계정에 이미 저장된 데이터가 있으면 가져오기를 차단합니다. 이메일 일치만으로 데이터 소유권을 추정하지 않습니다.
내보낸 파일에는 건강정보가 포함될 수 있으므로 GitHub에 커밋하거나 공유하지 마세요.

## 배포와 운영 주의

- Vercel 팀 `k53952684-7853`, 프로젝트 `routine-fit`을 사용합니다. 배포 전 `vercel project inspect --non-interactive`로 확인하세요.
- `vercel.json`은 Next.js 프레임워크와 Singapore Functions 리전을 지정합니다.
- 전용 Supabase Auth 프로젝트와 허용된 로그인 복귀 주소를 사용합니다. publishable key와 서버용 비밀키를 구분합니다.
- 인증 프로젝트를 변경하면 UUID도 달라질 수 있으므로 먼저 계정별 소유권을 확인하고 기록 이전을 검증해야 합니다.
- OCR API 키는 아직 별도로 구성해야 합니다. InBody 수동 입력은 키 없이 사용 가능합니다.
- iHerb 연동은 외부 구매 링크이며 결제 API나 공식 제휴가 구현됐다는 의미가 아닙니다.
- 공개 Git에는 소스·스키마·합성 테스트만 포함합니다. 환경변수, 인증 토큰, 사용자 건강정보와 원본 이미지는 제외합니다.

서비스는 생활습관 관리를 위한 참고 정보를 제공합니다. 질병 진단·영양 결핍 확정·처방을 제공하지 않으며,
복용 약·질환·임신 등 안전 확인이 필요한 경우 전문가 상담이 우선입니다.

### 2026-10-28 · 요일별 블록 시간 선택
- 보관함 카테고리 + / 저장 블록 제목 → 전체 주간 시간표에서 여러 시간 드래그 → 세부 설정 → 묶음 저장. 상세 펼치기는 별도 화살표로 유지.
- 요일마다 다른 시작·종료 시각, 같은 날 여러 구간, 개별 날짜/시간 조정·선택 취소, 공통 제목·장소·할 일·부담·피로·색상 설정.
- 고정 일정은 선택 날짜부터 해당 요일마다 반복, 날짜별 일정은 선택 날짜만 저장. 동일 groupId로 기존 전체 수정/제거 기능과 연결.
- 모바일·키보드는 날짜/시간 직접 추가 가능. 자정 종료·익일 종료 및 휴식 간격 이동 지원. 겹침·종료일·개수 제한을 전체 검증한 뒤 기존 저장 API로 한 번에 저장(부분 저장 없음).

### 2026-10-31 · 분야별 활동 구체화
- 홈·설정·계획표에서 ‘루틴 구체화’ 시작. 루틴부터 / 일정부터 두 경로, 관심 분야 최대 2개 선택, 기존 기초 응답 재사용.
- 목표·현재 상태·활동일 하루/주간 시간 → 활동 후보 먼저 → 선택 활동의 환경·경험·제약 질문 → 요일·시점 → 확정. 7개 분야, 26개 규칙 기반 활동 후보.
- 주간 목표와 요일/하루 상한 불일치 시 사용자가 조정. 모든 분야가 당일 시간 예산 공유. 계획표 운동의 중복 추가 방지, 이동·준비시간 확보, core 모드의 계획표 빈 슬롯 시각 안내.
- 당일 체크 4단계로 분량 조정. 완료·수동 루틴과 실제 시간 보존. 선택적 시간/난이도 피드백은 다음 분량에 반영.
- 예정·목표와 명시 입력한 실제 시간을 구분. 미입력은 null. 기존 JSON payload에 optional 필드로 저장하며 인증·revision CAS 유지, DB 마이그레이션 없음.
- 전체 흐름: docs/activity-question-flow.md. 자동 테스트 126개 + 개발 DB 왕복·계정 분리·CAS 검증.

### 2026-10-31 · 설문 중간 결과와 계속하기
- 서비스 소개·기초 설문 동의의 성인용 문구 제거. 기구 복수 선택 및 ‘없어요’ 배타 처리.
- 불편한 동작 답변의 저장 차단 해소. 답변 저장과 운동 실행 추천을 분리하고 제외·보류 이유/준비 활동을 안내.
- 분야별 저장 → 즉시 결과 → 홈으로 나가기 → 다음 분야 이어하기. 새로고침 후에도 완료 분야·진행 순서 복원, 미완성 다음 분야는 저장하지 않음.
- 검증: 자동 테스트 130개, 타입 검사·배포용 빌드, 개발 DB 체크포인트 왕복/CAS, 브라우저에서 제한 응답 이후 저장·분야 결과·나갔다 이어하기 확인.

### Live supplement lookup and personal registration

Product-name and iHerb-link lookups return an unsaved preview. NIH queries use live on-market search; Gemini uses one tools-free structured extraction request pinned to gemini-3.5-flash-lite, validated against fetched page text. Google Search and model fallback are disabled. After no NIH match, a supported product/manufacturer URL is required. Fetches use exact HTTPS hosts, checked redirects, a 10-second deadline and 800KB limit. Blocked/image-only pages stop before Gemini. Existing GEMINI_FREE_SEARCH_API_KEY is reused; keep its Google project on Free Tier because application code cannot make a billed project free. Product lookup endpoints do not write a product catalogue. Only the existing personal supplement save command persists a selected label, its source URLs/retrieval timestamp and the user's dose/schedule. Actual dose records retain their original label snapshot after later product edits.

The request guard is instance-local, not a project-wide billing cap. Free use depends on the Google project's billing configuration, current model availability and provider quota; the variable name does not establish a free billing tier. Cached/static labels remain available to legacy code but are not used by the live lookup UI.
