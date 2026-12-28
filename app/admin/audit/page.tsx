import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getAuditPage } from "@/lib/audit/read";

type AuditPageProps = { searchParams: Promise<{ page?: string }> };

const ACTION_LABELS: Record<string, string> = {
  SUPER_ADMIN_BOOTSTRAPPED: "Створено першого суперадміністратора",
  MEMBER_CREATED: "Створено учасника",
  MEMBER_UPDATED: "Оновлено профіль учасника",
  MEMBER_ACTIVATED: "Активовано учасника",
  MEMBER_DEACTIVATED: "Деактивовано учасника",
  POINTS_AWARDED: "Нараховано бали",
  POINTS_DEDUCTED: "Списано бали",
  POINTS_BALANCE_CORRECTED: "Скориговано баланс",
  USER_CREATED: "Створено обліковий запис",
  USER_UPDATED: "Змінено email або роль",
  USER_ACTIVATED: "Активовано обліковий запис",
  USER_DEACTIVATED: "Деактивовано обліковий запис",
  USER_PASSWORD_RESET: "Скинуто пароль облікового запису",
};

function formatDate(value: string) {
  return new Date(value).toLocaleString("uk-UA", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Kyiv" });
}

export default async function AuditPage({ searchParams }: AuditPageProps) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "SUPER_ADMIN") redirect("/");

  const { page: pageValue } = await searchParams;
  const requestedPage = Number(pageValue ?? "1");
  const audit = await getAuditPage(Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1);

  return (
    <main className="audit-page">
      <header className="points-header">
        <Link className="brand" href="/" aria-label="Creative Step — на головну">
          <span className="brand-mark" aria-hidden="true">к</span>
          <span className="brand-copy"><strong>Дитячий творчий крок</strong><span>CREATIVE STEP</span></span>
        </Link>
        <nav className="admin-nav" aria-label="Адміністрування">
          <Link href="/points">Система балів</Link>
          <Link href="/admin/users">Користувачі</Link>
        </nav>
      </header>
      <section className="audit-main">
        <p className="eyebrow">Доступно лише суперадміністратору</p>
        <h1>Журнал аудиту</h1>
        <p className="audit-intro">Історія змін учасників, балів і адміністративних дій.</p>
        <p className="points-count">Записів: {audit.total}</p>
        {audit.records.length === 0 ? <p className="points-empty">Записів аудиту поки немає.</p> : (
          <ol className="audit-list">
            {audit.records.map((record) => (
              <li className="audit-record" key={record.id}>
                <div className="audit-record-heading">
                  <h2>{ACTION_LABELS[record.action] ?? record.action}</h2>
                  <time dateTime={record.createdAt}>{formatDate(record.createdAt)}</time>
                </div>
                <p className="audit-meta">Автор: {record.actorUser.email} · Об’єкт: {record.targetType} · ID: {record.targetId}</p>
                {record.before || record.after ? (
                  <details className="audit-details">
                    <summary>Деталі зміни</summary>
                    <div className="audit-diff">
                      {record.before ? <div><h3>До</h3><pre>{JSON.stringify(record.before, null, 2)}</pre></div> : null}
                      {record.after ? <div><h3>Після</h3><pre>{JSON.stringify(record.after, null, 2)}</pre></div> : null}
                    </div>
                  </details>
                ) : null}
              </li>
            ))}
          </ol>
        )}
        <nav className="audit-pagination" aria-label="Сторінки журналу аудиту">
          {audit.page > 1 ? <Link href={`/admin/audit?page=${audit.page - 1}`}>← Новіші</Link> : <span />}
          <span>Сторінка {audit.page} з {audit.totalPages}</span>
          {audit.page < audit.totalPages ? <Link href={`/admin/audit?page=${audit.page + 1}`}>Старіші →</Link> : <span />}
        </nav>
      </section>
    </main>
  );
}
