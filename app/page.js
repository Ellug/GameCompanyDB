"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged, signInWithEmailAndPassword } from "firebase/auth";
import { auth } from "../lib/firebase-client";

export default function HomePage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState("인증 상태를 확인 중입니다...");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          await user.getIdToken();
          router.replace("/list");
        } catch (tokenError) {
          console.error(tokenError);
          setError("인증 토큰을 확인하지 못했습니다. 다시 로그인해 주세요.");
          setStatus("로그인이 필요합니다.");
        }
      } else {
        setStatus("로그인이 필요합니다.");
      }
    });

    return unsubscribe;
  }, [router]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setStatus("");
    setIsSubmitting(true);

    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      setStatus("로그인 성공");
      router.replace("/list");
    } catch (loginError) {
      setError("로그인 실패: 이메일 또는 패스워드를 확인하세요.");
      console.error(loginError);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-shell">
        <h1 className="auth-title">GameCompanyDB</h1>
        <div className="auth-card">
          <form className="auth-form" onSubmit={handleSubmit}>
            <label className="auth-label" htmlFor="email">
              이메일
            </label>
            <input
              id="email"
              type="email"
              className="auth-input"
              autoComplete="email"
              placeholder="email@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />

            <label className="auth-label" htmlFor="password">
              패스워드
            </label>
            <input
              id="password"
              type="password"
              className="auth-input"
              autoComplete="current-password"
              placeholder="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />

            <button className="auth-button" type="submit" disabled={isSubmitting}>
              {isSubmitting ? "로그인 중..." : "로그인"}
            </button>
          </form>

          <p className={`auth-message ${error ? "auth-message-error" : "auth-message-success"}`}>
            {error || status}
          </p>
        </div>
      </section>
    </main>
  );
}
