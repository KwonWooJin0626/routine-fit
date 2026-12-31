import type { Routine } from "./model";

/** Suggested moments. Each one is turned into a real time window by growthWindow(). */
export type GrowthMoment="하루 시작"|"낮 시간"|"점심 식사 후"|"오후"|"저녁"|"하루 마무리"|"취침 전"|"일정 사이";
type Row=[id:string,family:string,category:Routine["category"],when:GrowthMoment,minutes:number,title:string,detail:string,fallback:string];
const stop=" 불편하면 바로 멈춰요.";

export const growthLibrary:Row[]=[
  // 운동 · 움직임
  ["walk-short","exercise","move","낮 시간",5,"5분 가볍게 걷기",`안전한 길이나 실내에서 말할 수 있는 속도로 걸어요.${stop}`,"문밖까지만 나갔다 오기"],
  ["walk-lunch","exercise","move","점심 식사 후",10,"점심 먹고 10분 걷기",`식사 후 편한 속도로 걸어요. 날씨가 나쁘면 실내에서 해요.${stop}`,"2분만 천천히 걷기"],
  ["walk-long","exercise","move","낮 시간",20,"20분 산책하기",`익숙하고 안전한 길을 골라 편한 속도로 걸어요.${stop}`,"5분만 걷고 돌아오기"],
  ["stretch-wake","exercise","move","하루 시작",3,"일어나서 3분 기지개 켜기",`팔을 위로 뻗고 몸을 편한 범위에서 천천히 움직여요.${stop}`,"기지개 한 번만 켜기"],
  ["stretch-shoulder","exercise","move","오후",2,"어깨에 힘 빼고 천천히 돌리기",`앉은 자리에서 어깨를 편하게 돌려요. 반동을 주지 않아요.${stop}`,"어깨 힘만 한 번 빼기"],
  ["stretch-evening","exercise","move","저녁",5,"저녁에 5분 몸 풀기",`오래 쓴 다리와 등을 편한 범위에서 천천히 풀어요.${stop}`,"한 동작만 하기"],
  ["stand-up","exercise","move","오후",1,"자리에서 일어나 한 바퀴 돌기","앉아 있던 자리에서 일어나 방이나 복도를 천천히 한 바퀴 돌아요.","잠깐 일어섰다 앉기"],
  ["stairs","exercise","move","낮 시간",2,"계단으로 한 층 걷기",`난간이 있는 계단을 골라 한 층만 천천히 걸어요.${stop}`,"평지에서 1분 걷기"],
  ["wall-push","exercise","move","오후",3,"벽 밀기 8번 하기",`미끄럽지 않은 곳에 서서 벽을 짚고 천천히 밀어요.${stop}`,"3번만 하기"],
  ["chair-squat","exercise","move","오후",3,"의자에서 앉았다 일어나기 8번",`움직이지 않는 의자를 쓰고 천천히 해요.${stop}`,"3번만 하기"],
  ["dance-song","exercise","move","저녁",4,"노래 한 곡에 맞춰 움직이기",`좋아하는 노래를 틀고 뛰지 않는 동작으로 가볍게 움직여요.${stop}`,"앉아서 박자만 맞추기"],
  ["home-workout","exercise","move","저녁",15,"15분 맨몸 운동하기",`벽 밀기, 의자 앉았다 일어나기처럼 익숙한 동작만 골라 쉬어 가며 해요.${stop}`,"한 동작만 3번 하기"],
  // 수면 · 휴식
  ["sunlight","rest","sleep","하루 시작",3,"창가에서 아침 맞이하기","커튼을 열고 창가에 잠깐 앉아 하루를 시작해요. 해를 직접 바라보지는 않아요.","커튼만 열기"],
  ["breath","rest","mind","일정 사이",2,"2분 동안 편하게 숨 고르기","숨을 참거나 억지로 깊게 쉬지 않고 평소 호흡을 느껴요.","세 번만 천천히 숨 쉬기"],
  ["sky","rest","mind","낮 시간",2,"하늘 보며 쉬기","창가나 안전한 곳에 멈춰서 하늘과 먼 곳을 바라봐요. 해를 직접 보지는 않아요.","창밖 한 번 보기"],
  ["warm-drink","rest","mind","저녁",5,"카페인 없는 따뜻한 음료 마시기","좋아하는 음료를 골라 휴대폰 없이 천천히 마셔요.","물 한 모금 마시며 쉬기"],
  ["eyes-closed","rest","sleep","오후",10,"알람 맞추고 10분 눈 감고 쉬기","잠들지 않아도 괜찮아요. 다음 일정에 늦지 않게 알람을 맞추고 쉬어요.","1분만 눈 감기"],
  ["decaf","rest","sleep","오후",1,"다음 음료는 카페인 없이 고르기","오후 늦게 마실 음료를 물이나 카페인 없는 음료로 골라요.","물 한 잔으로 바꾸기"],
  ["sleep-goal","rest","sleep","저녁",1,"오늘 잘 시각 정하기","내일 첫 일정을 보고 오늘 잠자리에 들 시각을 정해요.","잠자리 시각만 떠올리기"],
  ["dim-light","rest","sleep","취침 전",1,"조명 한 단계 낮추기","잠들 준비를 하면서 방을 조금 어둡게 해요.","가장 밝은 불 하나 끄기"],
  ["phone-away","rest","sleep","취침 전",1,"휴대폰을 침대 밖에 두기","알람이 들리는 곳에 두고 화면을 내려놓아요.","화면을 뒤집어 두기"],
  ["fresh-air","rest","sleep","저녁",3,"자기 전에 방 환기하기","바깥 공기가 괜찮은 날 잠깐 창문을 열어요.","이불만 한 번 털기"],
  // 식사
  ["water","food","food","하루 시작",1,"물 한 잔 마시기","목마른 만큼 천천히 마셔요. 물 섭취를 제한받고 있다면 건너뛰어요.","한 모금 마시기"],
  ["next-meal","food","food","하루 시작",2,"오늘 거르기 쉬운 끼니 챙기기","일정을 보고 식사할 시간이 부족한 끼니의 메뉴를 미리 정해요.","먹을 시간만 정하기"],
  ["screen-free-meal","food","food","점심 식사 후",1,"다음 식사는 화면 없이 먹기로 정하기","저녁 한 끼만 휴대폰을 멀리 두고 먹어 봐요.","첫 몇 숟갈만 화면 없이 먹기"],
  ["breakfast-ready","food","food","하루 마무리",2,"내일 아침 먹을 것 챙겨두기","평소 먹는 것 중 바로 꺼낼 수 있는 것을 골라 둬요.","메뉴만 정하기"],
  // 공부 · 언어 · 커리어
  ["recall","study","mind","오후",5,"배운 내용 안 보고 떠올리기","책이나 노트를 덮고 기억나는 것을 적은 뒤 빠진 것만 확인해요.","키워드 세 개만 적기"],
  ["self-quiz","study","mind","오후",10,"스스로 문제 3개 내고 풀기","오늘 본 내용으로 짧은 문제를 만들고 답해 봐요.","문제 하나만 만들기"],
  ["deep-work","study","mind","일정 사이",25,"25분 한 가지에 집중하기","할 일 하나와 끝낼 지점을 정하고 시작해요. 끝나면 꼭 쉬어요.","5분만 시작하기"],
  ["repeat-five","study","mind","일정 사이",5,"외울 것 5개 반복하기","단어나 공식 다섯 개를 골라 가리고 말해 봐요.","한 개만 외우기"],
  ["preview","study","mind","저녁",3,"내일 배울 내용 제목 훑어보기","제목과 그림만 보고 궁금한 점 하나를 떠올려요.","제목 하나만 보기"],
  ["explain","study","mind","저녁",3,"오늘 배운 것 말로 설명하기","친구에게 말하듯 1분 안에 설명해 봐요.","한 문장으로 말하기"],
  ["say-sentence","language","mind","일정 사이",3,"외국어 문장 하나 소리 내어 말하기","배우고 싶은 언어의 문장을 골라 세 번 말해 봐요.","한 번만 말하기"],
  ["shadowing","language","mind","저녁",10,"영상 한 장면 따라 말하기","배우는 언어의 짧은 장면을 골라 듣고 따라 해요.","한 문장만 따라 하기"],
  ["polish-work","career","mind","일정 사이",15,"내 작업물 하나 다듬기","이력서, 과제, 만들던 것 중 하나를 열어 한 부분만 고쳐요.","파일을 열고 고칠 곳 표시하기"],
  // 독서
  ["reading-long","reading","mind","저녁",20,"20분 이어서 책 읽기","읽던 책을 펼쳐 이어서 읽어요. 멈춘 곳만 표시해 둬요.","한 쪽만 읽기"],
  ["reading-audio","reading","mind","일정 사이",10,"오디오북 10분 듣기","편하게 앉거나 단순한 집안일을 하면서 들어요.","첫 부분만 듣기"],
  ["reading-article","reading","mind","낮 시간",5,"관심 있는 기사 하나 끝까지 읽기","제목만 넘기지 않고 글 하나를 골라 끝까지 읽어요.","첫 문단만 읽기"],
  ["reading-poem","reading","mind","저녁",3,"시 한 편 천천히 읽기","마음에 드는 시를 골라 두 번 읽어요.","한 줄만 읽기"],
  // 정리
  ["make-bed","organize","mind","하루 시작",2,"일어난 자리 정리하기","이불과 베개만 가볍게 정돈해요.","이불만 펴기"],
  ["clear-table","organize","mind","저녁",5,"식탁이나 싱크대 5분 정리하기","눈에 보이는 것부터 5분만 치워요.","그릇 하나만 치우기"],
  ["drawer","organize","mind","일정 사이",10,"서랍 한 칸 비우기","쓰지 않는 물건을 골라내고 자주 쓰는 것을 앞에 둬요.","물건 하나만 골라내기"],
  ["photo-clean","organize","mind","일정 사이",3,"휴대폰 사진 10장 정리하기","필요 없는 사진을 고르고 한 번 더 확인한 뒤 지워요.","한 장만 정리하기"],
  ["clothes-ready","organize","mind","하루 마무리",2,"내일 입을 옷 꺼내두기","날씨와 일정을 보고 미리 골라요.","겉옷만 정하기"],
  // 계획
  ["save-time","planning","mind","하루 마무리",2,"내일 나를 위한 30분 비워두기","계획표의 빈 시간을 하나 골라 운동이나 독서처럼 하고 싶은 일을 넣어요.","가능한 시각만 떠올리기"],
  ["drop-one","planning","mind","하루 시작",2,"오늘 할 일 하나 덜어내기","꼭 오늘 하지 않아도 되는 일을 골라 다른 날로 옮겨요.","미룰 일 하나 표시하기"],
  ["midday-reset","planning","mind","오후",2,"남은 오후 계획 다시 맞추기","밀린 일을 보고 오늘 끝낼 것 한 가지만 남겨요.","다음 할 일만 정하기"],
  ["spending","planning","mind","하루 마무리",2,"오늘 쓴 돈 한 줄 적기","금액과 이유를 짧게 적어요. 잘잘못을 따지지 않아요.","가장 큰 지출만 떠올리기"],
  // 돌아보기 · 관계 · 취미
  ["mood-word","reflection","mind","하루 마무리",1,"오늘 기분을 단어 하나로 적기","좋고 나쁨을 따지지 않고 떠오르는 단어를 적어요.","단어만 떠올리기"],
  ["three-lines","reflection","mind","하루 마무리",5,"세 줄 일기 쓰기","있었던 일, 느낀 점, 내일 하고 싶은 것을 한 줄씩 적어요.","한 줄만 쓰기"],
  ["self-praise","reflection","mind","하루 마무리",1,"나에게 칭찬 한마디 하기","결과보다 오늘 해 본 행동을 골라 칭찬해요.","수고했다고 말하기"],
  ["say-hello","social","mind","오후",2,"보고 싶은 사람에게 안부 보내기","부담 없는 짧은 인사 한마디를 보내요.","누구에게 보낼지 떠올리기"],
  ["thanks-message","social","mind","저녁",2,"고마운 사람에게 한마디 전하기","고마웠던 일 하나를 짧게 적어 전해요.","마음속으로 떠올리기"],
  ["doodle","hobby","mind","일정 사이",5,"5분 낙서하기","잘 그리려 하지 않고 손이 가는 대로 그려요.","선 하나 긋기"],
  ["snapshot","hobby","mind","낮 시간",2,"오늘의 풍경 사진 한 장 찍기","안전한 곳에 멈춰서 마음에 드는 장면을 찍어요.","마음에 드는 장면 하나 찾기"],
  ["hobby-time","hobby","mind","저녁",15,"좋아하는 취미 15분 하기","그림, 악기, 요리, 게임처럼 즐거운 일을 골라 끝낼 시각을 정하고 즐겨요.","준비물만 꺼내기"],
  ["music-new","music","mind","일정 사이",4,"처음 듣는 노래 한 곡 듣기","평소 듣지 않던 장르에서 한 곡을 골라요. 별로면 넘겨도 괜찮아요.","앞부분만 듣기"],
];

const earlier:Record<string,string>={priority:"planning",desk:"organize",focus:"study",reflect:"reflection",rest:"rest",tomorrow:"planning","learn-word":"study","review-note":"study",question:"study",practice:"study",bag:"planning",inbox:"organize","small-task":"planning",thanks:"reflection","pause-screen":"rest"};
const families=new Map([...growthLibrary.map(([id,family])=>[`growth-${id}`,family] as const),...Object.entries(earlier).map(([id,family])=>[`growth-${id}`,family] as const)]);
/** Ids alone are ambiguous (for example "learn-word"), so growth routines state their family. */
export const growthFamily=(id:string)=>families.get(id as `growth-${string}`);

/** Minutes on the wake-to-bed axis where a growth routine makes sense; undefined means any time. */
export function growthWindow(r:Pick<Routine,"id"|"when">,wake:number,bed:number,afterLunch:number):{preferred:number;min:number;max:number}|undefined{
  if(!r.id.startsWith("growth-"))return;
  const span=(min:number,max:number,preferred=min)=>({min:Math.max(wake,min),max:Math.min(bed,max),preferred});
  switch(r.when){
    case "하루 시작":return span(wake,wake+180,wake+30);
    case "점심 식사 후":return span(afterLunch,afterLunch+90);
    case "낮 시간":return span(Math.max(wake,8*60),17*60+30,15*60);
    case "오후":return span(wake+360,wake+660,wake+480);
    case "저녁":case "저녁 일정 사이":case "저녁 쉬는 시간":return span(bed-300,bed,bed-180);
    case "하루 마무리":return span(bed-150,bed,bed-60);
    case "취침 전":return span(bed-60,bed,bed-20);
  }
}
