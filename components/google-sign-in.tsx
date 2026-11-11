"use client";

import { useState } from "react";
import { ArrowRight, LoaderCircle } from "lucide-react";

export function GoogleSignIn({ destination, configured }: { destination: string; configured: boolean }) {
  const [busy, setBusy] = useState(false);

  return (
    <form action="/auth/google" method="post" onSubmit={() => setBusy(true)}>
      <input type="hidden" name="destination" value={destination} />
      <button className="button primary" disabled={!configured || busy} aria-busy={busy}>
        {busy ? "Google 로그인으로 이동 중…" : "Google로 계속하기"}
        {busy ? <LoaderCircle size={16} className="spin" /> : <ArrowRight size={16} />}
      </button>
    </form>
  );
}
