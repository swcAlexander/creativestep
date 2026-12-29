import Link from "next/link";
import { SiteHeader } from "@/app/components/site-header";
import { signIn } from "@/app/login/actions";
import { sanitizeReturnTo } from "@/lib/auth/return-to";

type LoginPageProps = {
  searchParams: Promise<{ error?: string; next?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { error, next } = await searchParams;
  const nextPath = sanitizeReturnTo(next, "/");

  return (
    <>
      <SiteHeader />
      <main className="auth-page">
        <section className="auth-card" aria-labelledby="login-title">
          <Link className="auth-back" href={nextPath}>← Повернутися назад</Link>
          <p className="eyebrow">Creative Step · адміністративний доступ</p>
          <h1 id="login-title">Вхід до системи</h1>
          <p className="auth-description">Увійти можуть адміністратори організації.</p>
          <form action={signIn} className="auth-form">
            <input type="hidden" name="next" value={nextPath} />
            <label htmlFor="email">Електронна пошта</label>
            <input id="email" name="email" type="email" autoComplete="username" required maxLength={320} />
            <label htmlFor="password">Пароль</label>
            <input id="password" name="password" type="password" autoComplete="current-password" required maxLength={1024} />
            {error === "credentials" ? <p className="form-error" role="alert">Не вдалося увійти. Перевірте пошту й пароль.</p> : null}
            {error === "throttled" ? <p className="form-error" role="alert">Забагато невдалих спроб. Вхід тимчасово обмежено, спробуйте пізніше.</p> : null}
            <button className="button button-primary auth-submit" type="submit">Увійти</button>
          </form>
        </section>
      </main>
    </>
  );
}
