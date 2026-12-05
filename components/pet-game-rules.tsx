import { PET_FULLNESS_DECAY_PER_MINUTE,PET_SLEEP_FULLNESS_DECAY_PER_MINUTE,PET_SLEEP_STAMINA_PER_HOUR,PET_SLEEP_RECOVERY_MINUTES_PER_DAY,PET_SLEEP_FULL_RATE_MINUTES,PET_SLEEP_EXTRA_STAMINA_PER_HOUR,PET_IDLE_STAMINA_PER_HOUR,PET_IDLE_RECOVERY_MINUTES_PER_DAY } from "@/lib/pet-model";
import { petActivityRates } from "@/lib/pet-engine";

const growthRows=[
  {label:"학업·공부",wisdom:petActivityRates.study[2],power:0},
  {label:"과제",wisdom:6,power:0},
  {label:"독서·자기계발",wisdom:petActivityRates.growth[2],power:0},
  {label:"업무·알바",wisdom:petActivityRates.work[2],power:3,conditional:true},
  {label:"운동",wisdom:0,power:petActivityRates.exercise[3]},
  {label:"유산소",wisdom:0,power:5},
  {label:"산책",wisdom:0,power:2},
];

export function PetGameRules(){
  return <div className="pet-rule-tables">
    <table className="pet-rules-table"><caption>상태와 회복</caption><thead><tr><th scope="col">항목</th><th scope="col">적용 규칙</th></tr></thead><tbody>
      <tr><th scope="row">🍽️ 포만감</th><td><strong>깨어 있을 때 −{PET_FULLNESS_DECAY_PER_MINUTE}/분<br/>수면 중 −{PET_SLEEP_FULLNESS_DECAY_PER_MINUTE}/분</strong><span>느린 감소는 실제 수면을 확인한 구간에 적용해요.</span></td></tr>
      <tr><th scope="row">⚡ 자동 회복</th><td><strong>체력 +{PET_IDLE_STAMINA_PER_HOUR}/시간</strong><span>미기록 구간에 하루 최대 {PET_IDLE_RECOVERY_MINUTES_PER_DAY/60}시간(+{PET_IDLE_STAMINA_PER_HOUR*PET_IDLE_RECOVERY_MINUTES_PER_DAY/60}) 적용해요. 새 실제 기록이 없으면 자동 변화는 24시간까지만 반영돼요.</span></td></tr>
      <tr><th scope="row">😴 수면 회복</th><td><strong>체력 +{PET_SLEEP_STAMINA_PER_HOUR}/시간</strong><span>기상일 기준 처음 {PET_SLEEP_FULL_RATE_MINUTES/60}시간은 시간당 +{PET_SLEEP_STAMINA_PER_HOUR}, 이후 {PET_SLEEP_RECOVERY_MINUTES_PER_DAY/60}시간까지는 +{PET_SLEEP_EXTRA_STAMINA_PER_HOUR}로 완만해져요. 현재 최대 체력을 넘지 않아요.</span></td></tr>
      <tr><th scope="row">😮‍💨 생활 부담</th><td><strong>최근 24시간 실제 기록 · 0~100점</strong><span>미기록 시간을 부담 회복으로 추정하지 않아요. 기록이 없으면 ‘— · 최근 기록 부족’으로 표시해요.</span></td></tr>
      <tr><th scope="row">🐶 쉬는 표정</th><td><strong>체력이 최대의 25% 이하 · 포만감 30 이하 · 생활 부담 80 이상 중 하나</strong><span>쉬는 동안에도 쌓은 성장은 유지돼요.</span></td></tr>
    </tbody></table>

    <div className="pet-rules-growth"><table className="pet-rules-table"><caption>활동별 성장 <span>실제 30분 기준 · XP</span></caption><thead><tr><th scope="col">활동</th><th scope="col">✨ 반짝 지혜</th><th scope="col">💪 튼튼 파워</th></tr></thead><tbody>
      {growthRows.map(row=><tr key={row.label}><th scope="row">{row.label}</th><td>{row.wisdom?`+${row.wisdom}`:"—"}</td><td>{row.power?`+${row.power}`:"—"}{row.conditional&&<small>육체적 부담 3 이상</small>}</td></tr>)}
    </tbody></table><p className="pet-rules-note">수면·휴식·식사·이동·교류·여가·준비 기록에는 성장 XP를 지급하지 않아요.</p></div>

    <table className="pet-rules-table pet-rules-wide"><caption>성장 한도와 데이터 <span>하루 기준은 한국 시간이에요.</span></caption><thead><tr><th scope="col">항목</th><th scope="col">적용 규칙</th></tr></thead><tbody>
      <tr><th scope="row">성장 속도</th><td><strong>같은 활동은 1시간 이후 XP 획득 속도 ½</strong></td></tr>
      <tr><th scope="row">하루 성장 한도</th><td><strong>반짝 지혜 60 XP · 튼튼 파워 30 XP</strong></td></tr>
      <tr><th scope="row">최대 체력 성장</th><td><strong>튼튼 파워 50 XP마다 최대 체력 +5 · 상한 150</strong><span>최대 체력이 늘어도 현재 체력을 즉시 채우지는 않아요.</span></td></tr>
      <tr><th scope="row">실제 수행 확인</th><td><strong>실제로 한 활동과 시간을 확인한 뒤 반영</strong><span>계획이나 완료 체크만으로 성장하지 않아요. 같은 활동을 일정·To-do·루틴에 연결해도 한 번만 반영해요.</span></td></tr>
      <tr><th scope="row">기록 보관</th><td><strong>강아지 상세 기록 최근 90일 · 이전 기록은 성장 요약</strong><span>전체 데이터 내보내기·초기화에도 포함돼요.</span></td></tr>
    </tbody></table>
  </div>;
}
