import { GoogleSignIn } from "@/components/google-sign-in";
import { authDestination } from "@/lib/auth-destination";
import { supabaseAuthConfig } from "@/lib/supabase-auth";

export const metadata = { title: "로그인 | ROUTINE FIT", referrer: "no-referrer" } as const;

export default async function SignInPage({ searchParams }: {
  searchParams: Promise<{ redirect_url?: string; error?: string }>;
}) {
  const query = await searchParams;
  const configured = Boolean(supabaseAuthConfig());
  return (
    <main className="loading-screen">
      <a href="/" className="text-link">ROUTINE FIT · 홈으로</a>
      <section className="panel" aria-labelledby="sign-in-title">
        <h1 id="sign-in-title">ROUTINE FIT 로그인</h1>
        <p>Google 계정으로 로그인하거나 가입할 수 있어요.</p>
        <GoogleSignIn destination={authDestination(query.redirect_url)} configured={configured} />
        {query.error === "google" && <p role="alert">로그인을 완료하지 못했어요. 다시 시도해 주세요.</p>}
        {!configured && <p>Google 로그인 연결을 준비 중이에요.</p>}
      </section>
    </main>
  );
}
