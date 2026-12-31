import assert from "node:assert/strict";
import test from "node:test";
import { supplementLookupFailure } from "../lib/supplement-lookup-failure";

test("supplement lookup failures explain the actual reason",()=>{
  assert.deepEqual(supplementLookupFailure(401),{text:"제품 검색은 로그인 후 쓸 수 있어요.",login:true});
  assert.match(supplementLookupFailure(400).text,/바코드 번호를 확인/);
  for(const status of [undefined,500,502]){
    const failure=supplementLookupFailure(status);
    assert.equal(failure.login,undefined);
    assert.match(failure.text,/잠시 후 다시 시도/);
  }
});
