# Adaptive routine recommendations

Current version: `adaptive-2026-12-04-v2`. See [plan/execution evidence](routine-execution-evidence.md) for the shared actual-duration and workload rules.

The following describes the legacy v1 scoring/fallback; old stored batches remain readable.

The initial model uses `F * (0.45 C + 0.40 E + 0.15 I) * (1-D)^2`.
These are experimental ranking weights, not calibrated execution probabilities
or demonstrated improvements in real user outcomes. Eligibility, the calendar,
time budgets, permanent exclusions, and canonical deduplication run before
sampling. Sampling uses stable softmax (temperature .08) plus a .10 uniform
component, without replacement. Each selected position records its conditional
probability and the eligible pool's component scores on the server.

## Behavior and storage

- `recommendation_profiles` is server-owned, scoped to the authenticated Supabase Auth
  user and deleted through the existing user-state foreign key cascade.
- State writes, explicit add/remove/restore intents, and pet execution projections
  update learning in the same transaction. User-state row locking serializes
  state, pet, and recommendation mutations. No application revision is consumed
  for a standalone browsing event.
- Signals aggregate once per Korean calendar day and canonical behavior. Repeated
  views/retries do not multiply evidence. Search text is not sent or stored.
- A visible card requires at least 50% intersection for one second, a foreground
  document, and no open dialog. Search-result opens are weak positive interest;
  voluntary catalog selection is stronger. Browsing is batched and retried.
- E/I/D use priors 2/2, 1/1 and 1/9 and 30-day evidence half-life. Legacy v1 used .5 for partial checks. Current learning uses verified actual/plan duration and holds unverified checks neutral. Existing explicit completion can seed positive evidence;
  missing historical impressions are not reconstructed as failures.
- Unrecorded execution stays unknown, including after the old 36-hour grace period. Time, pain, fatigue and schedule reasons are censored
  rather than classified as global dislike.
- Removing a routine is weak negative evidence by default. The optional reason
  can strengthen it, remove the negative effect, or permanently exclude it.
  Undo reverses the removal; regeneration is not interpreted as user removal.
- Signals retain 90 calendar days; at most 180 recent batch audits are retained.
  Permanent exclusions remain until explicitly restored. Both are included in
  account export and full reset. Removed/cancelled learning is rebuilt from final
  daily state rather than subtracting a previously computed probability.
- The initial plan can precede the first saved profile. Its neutral recommendation
  is generated without a persisted propensity audit; it must be excluded from
  propensity-based offline evaluation. Later batches have server audits.

## User experience

Default automatic count is three. Settings allow four or five. Existing manual
and completed routines remain. If constraints prevent the requested count, the
application explains the smaller set. The count setting applies to the next
generation. Existing daily lists are not silently replaced on page refresh;
"개인화 루틴 다시 추천" or the daily check-in triggers generation. Previews use the
current preference snapshot without recording their hypothetical outcomes.

The planner drag image uses the measured width and height of a 30-minute grid
cell. The scheduled duration still comes from the original template. The title
button is explicitly draggable; drag-image DOM is removed at the end/unmount.

## Validation

- `node scripts/test-engine.mjs`: ranking, bounded probabilities, learning,
  duplicate signals, cancellation/undo, exclusion and time constraints, retained
  routines, drag-image cell dimensions, and the existing regression suite.
- 인증 HTTP 검증: `scripts/verify-supabase-api.mjs`. 미인증·위조 신원 차단을 확인하며, 실제 로그인 검증은 별도의 Supabase 테스트 계정 쿠키가 필요합니다. 계정 이전·격리는 `scripts/test-account-migration.mjs`와 기존 엔진/API 테스트로 확인합니다.
- `node scripts/test-pet-db.mjs`: pet transactions remain compatible with the new
  learning projection. Requires the new additive migration first.

Actual uplift requires future randomized/appropriately logged evaluation. Scores
and conditional selection probabilities must not be presented as "accuracy".
