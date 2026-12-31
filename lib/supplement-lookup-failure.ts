export type SupplementLookupFailure={text:string;login?:true};

/** Tell the user why a lookup failed, so "log in" is never shown as a connection problem. */
export function supplementLookupFailure(status?:number):SupplementLookupFailure{
  if(status===401)return{text:"제품 검색은 로그인 후 쓸 수 있어요.",login:true};
  if(status===400)return{text:"제품명이나 바코드 번호를 확인해 주세요."};
  return{text:"지금은 자료를 불러오지 못했어요. 제품이 없다는 뜻은 아니에요. 잠시 후 다시 시도해 주세요."};
}
