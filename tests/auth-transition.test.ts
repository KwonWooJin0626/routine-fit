import test from "node:test";
import assert from "node:assert/strict";
import { authDestination } from "../lib/auth-destination";
import { verifiedIdentity } from "../lib/auth-identity";

test("Google 로그인 후 기존 가져오기와 수면 확인 경로를 복원한다", () => {
  assert.equal(authDestination("/import"), "/import");
  assert.equal(authDestination("/sleep/confirm?token=test.data&extra=1"), "/sleep/confirm?token=test.data");
});

test("로그인 복귀가 외부 주소 또는 허용하지 않은 경로로 이동하지 않는다", () => {
  for (const value of ["//other.example", "https://other.example", "/\\other.example", "/auth/callback", "/unknown"]) {
    assert.equal(authDestination(value), "/?start=1");
  }
});

test("Supabase에서 검증한 UUID만 계정 신원으로 쓰고 표시 메타데이터는 권한으로 쓰지 않는다", () => {
  const id="4c86e267-9d5b-4ed6-8b8d-9ec5e43c6530";
  const identity=verifiedIdentity({id,email:"owner@example.test",email_confirmed_at:"2026-12-02",user_metadata:{name:"사용자",role:"admin",userId:"victim"}},null)!;
  assert.equal(identity.authUserId,id);assert.equal(identity.verified,true);
  assert.ok(!("role" in identity));assert.ok(!("userId" in identity));
  assert.equal(verifiedIdentity({id,is_anonymous:true},null),null);
  assert.equal(verifiedIdentity({id},new Error("expired")),null);
  assert.equal(verifiedIdentity({id:"victim"},null),null);
  assert.equal(verifiedIdentity(null,null),null);
  assert.equal(verifiedIdentity({id,email:"owner@example.test"},null)!.verified,false);
});
