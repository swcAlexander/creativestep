# Стан розробки Creative Step

Останнє оновлення: 29.12.2026

Цей документ описує фактичний стан реалізації та оновлюється після кожного етапу.

## Технологічна основа

- Next.js 16.5.1 з App Router, TypeScript, React 19.3.1.
- Neon PostgreSQL та Prisma ORM 7.10.1 через `@prisma/adapter-neon`.
- Змінні середовища застосунку зберігаються в `.env`. Значення підключення користувач додає самостійно.

## Реалізовано

### Етап 1 — початкова основа застосунку

- Налаштовано Next.js, TypeScript, ESLint і команди `dev`, `build`, `start`, `lint`.
- Створено адаптивну публічну головну сторінку українською мовою.

### Етап 2 — схема даних і Prisma

- Додано PostgreSQL-схему Prisma з моделями `User`, `Member`, `PointEntry`, `AuditLog` і ролями `ADMIN` та `SUPER_ADMIN`.
- Адміністративний `User` пов'язаний із власним `Member`.
- Налаштовано архівування учасників через `archivedAt` та записи історії балів.
- Додано Prisma 7, конфігурацію та приклад змінних середовища.

### Етап 3 — Neon інтеграція

- Додано `neon.ts`, конфігурацію Prisma, `@prisma/adapter-neon` і скрипт read-only перевірки `scripts/check-neon-connection.ts` (`SELECT 1`). Помилки показуються без connection string; недеталізована TLS/socket помилка має підказку щодо системного CA.
- Runtime використовує pooled `DATABASE_URL`; Prisma CLI налаштований на direct `DATABASE_URL_UNPOOLED`.
- Neon CLI авторизовано, проєкт `still-butterfly-35154464` прив'язано до гілки `production` в організації `org-broad-dream-75645274`.
- `npx neon@latest deploy --no-env-pull` завершився успішно. CLI повідомив: `No changes — branch production already matches policy`. env pull вимкнено, щоб команда не змінювала `.env`.
- Prisma Client генерується під час встановлення залежностей і перед production build.

### Етап 4 — базова автентифікація та захист `/points`

- Додано сторінку `/login` з серверною перевіркою email і пароля та загальною помилкою входу.
- Додано password hashing на Node.js `scrypt` і перевірку хешу у сталому часі.
- Додано підписану HMAC сесію в `httpOnly`, `sameSite=lax` cookie на 8 годин. Роль і стан облікового запису перечитуються з БД під час серверної перевірки; вимкнений користувач не проходить авторизацію.
- `/points` перевіряє сесію та роль на сервері: `ADMIN` і `SUPER_ADMIN` проходять, неавторизовані перенаправляються на `/login`.
- Додано вихід із сесії та посилання на вхід у публічну навігацію.
- Для підпису сесій потрібна `SESSION_SECRET` не коротша за 32 байти. Назву та спосіб генерації додано до `.env.example`; `.env` не змінювався.
- Це базова автентифікація: rate limiting і сповіщення про важливі події входу ще не реалізовані.

### Етап 5 — первинна схема Neon і bootstrap інструмент

- Створено початкову Prisma міграцію `20261228094500_initial_schema` для enum-типів і таблиць `User`, `Member`, `PointEntry`, `AuditLog`.
- Перед застосуванням виконано read-only diff: у Neon не було таблиць системи Creative Step.
- Міграцію застосовано до Neon `production` через `prisma migrate deploy`; Prisma підтвердила, що схема актуальна.
- Додано одноразову команду `npm run db:bootstrap-admin`. Вона інтерактивно збирає дані адміністратора, приховано запитує й підтверджує пароль, в одній serializable транзакції створює `Member`, `SUPER_ADMIN` та audit log. Команда відмовляється працювати, якщо користувач уже існує або `SESSION_SECRET` відсутній/короткий.
- Bootstrap команду користувач запустив у локальному інтерактивному терміналі; пароль не передавався в чат.

### Етап 6 — читання системи балів

- Реалізовано `GET /api/points/members` і `GET /api/points/members/[memberId]`. Обидва маршрути перевіряють сесію та роль `ADMIN`/`SUPER_ADMIN` на сервері й повертають `private, no-store`.
- Список містить активні профілі, ім’я, прізвище, рік народження та обчислений баланс. Баланс дорівнює сумі всіх `PointEntry.amount`, включно з коригуваннями.
- Додано пошук за ім’ям/прізвищем, сортування за балансом або прізвищем, розгортання профілю та історію за спаданням дати. API не повертає email, actor або інші поля облікового запису.
- `/points` замість placeholder відображає дані з Neon; записів балів поки немає, тому історія профілю порожня.

### Етап 7 — керування учасниками та незмінні записи балів

- Додано `POST /api/points/members`, `PATCH /api/points/members/[memberId]`, `PATCH /api/points/members/[memberId]/status` і `POST /api/points/members/[memberId]/points`.
- Усі write routes перевіряють роль `SUPER_ADMIN` на сервері. Для кожного запиту обов’язковий `Idempotency-Key`; повтор із тим самим ключем і payload повертає попередній результат, інший payload із тим самим ключем отримує `409`.
- Для idempotency без зміни схеми використано PostgreSQL advisory transaction lock та marker у `AuditLog`. Доменної зміни й audit log створюються в одній serializable транзакції; конфлікти транзакцій повторюються до трьох разів.
- Реалізовано створення/редагування/активацію/деактивацію учасника. Фізичних DELETE routes немає.
- Реалізовано нарахування, списання та встановлення цільового балансу через новий `PointEntry` із підписаною сумою; існуючі записи не оновлюються й не видаляються. Причина та дата обов’язкові. Списання дозволено навіть за недостатнього або від’ємного балансу; цільовий баланс може бути від’ємним.
- Кожна фактична зміна створює `AuditLog` із автором, дією, ціллю, before/after деталями та часом; запис балів також містить автора, час, дату, тип, суму й причину.
- Додано UI керування лише для `SUPER_ADMIN`, включно з підтвердженням деактивації та кожної операції з історією.
- Integration check використовує тестові записи в одній serializable транзакції, яку навмисно відкочує наприкінці.

### Етап 8 — обмеження спроб входу та журнал аудиту

- Додано rate limiting входу: п’ять невдалих спроб на нормалізований email за 15 хвилин; після успішного входу лічильник очищується. У пам’яті зберігається лише SHA-256 ключ, не сам email.
- Додано `/admin/audit` і `GET /api/admin/audit`; обидва маршрути дозволяють доступ лише `SUPER_ADMIN`. Журнал має пагінацію по 40 записів, показує автора, тип і ID цілі, час Kyiv та before/after деталі.
- Технічні idempotency markers приховані зі звичайного списку аудиту; доменні записи залишаються видимими.
- Rate limiter є process-local і обмежує один Node process. Для розподіленого/multi-instance hosting потрібне спільне сховище лічильників; зміну схеми БД не робили.

### Етап 9 — керування адміністративними обліковими записами

- Додано `/admin/users` і `GET/POST /api/admin/users`, `PATCH /api/admin/users/[userId]`, `PATCH /status` та `POST /password`; сторінка й усі API дозволені лише `SUPER_ADMIN`.
- Створення облікового запису атомарно створює його власний профіль `Member`; пароль від 14 символів хешується через scrypt і ніколи не повертається в API або audit log.
- Реалізовано зміну email/ролі, скидання пароля, деактивацію й повторну активацію. Облікові записи фізично не видаляються; самокерування заблоковане, останнього активного `SUPER_ADMIN` не можна деактивувати чи понизити.
- Усі зміни пишуть audit details. Password reset payload має HMAC fingerprint із `SESSION_SECRET`, щоб пароль не зберігався в idempotency log. Повтор запиту захищений спільним transaction idempotency механізмом.
- User integration check проходить у тестовій rollback-транзакції й перевіряє profile link, роль, статус, пароль, аудит, повтор запиту та last-super-admin інваріанти.
- Схему БД не змінювали; тимчасові user/member/audit записи з тесту відкочуються.

## Доступ

- `/points` і читання списків учасників, профілів, балансу та повної історії мають бути доступні авторизованим `ADMIN` і `SUPER_ADMIN`.
- Створення, редагування й архівування учасників, нарахування та коригування балів дозволяються лише `SUPER_ADMIN`.
- Керування користувачами та ролями, а також читання журналу аудиту дозволяються лише `SUPER_ADMIN`.
- `/points`, API читання й запису балів, а також керування учасниками вже реалізовані з серверною перевіркою ролей.
- Для входу потрібен наявний у БД користувач з підтримуваним scrypt password hash і значення `SESSION_SECRET` у `.env`.

## Ще не реалізовано

- Журналювання подій входу.
- Архівування медіафайлів (основний E2E етапу 14 — upload до R2, confirm у Neon, редагування тексту `/about`, прив’язка та відв’язка фото — користувач уже підтвердив).

## Перевірки та обмеження

- `prisma validate` — успішно.
- `npm run db:generate` — успішно.
- `npm.cmd run build` — успішно: Prisma Client згенеровано, Next.js production build завершився, перевірка TypeScript пройшла.
- Після етапу 12 `npm.cmd run lint` — успішно; `npm.cmd run build` — успішно, у production route list є адмінсторінки й API CMS.
- Після етапу 10 `npm.cmd run build` — успішно; production route list містить статичний маршрут `/about`.
- Після етапу 12 `npm.cmd run build` — успішно; production route list містить `/admin/news`, `/admin/articles` і CMS API.
- Після етапу 13 `npm.cmd run lint` і `npm.cmd run build` — успішно; route list містить публічні списки та деталі новин/статей.
- `npm.cmd run test:auth-rate-limit` — успішно: поріг, cooldown і очищення після успішного входу перевірені.
- `npm.cmd run db:test-admin-users` — успішно: тимчасові user/member/audit дані й операції відкочено.
- User management E2E: без сесії API повернув `401`; `SUPER_ADMIN` отримав `200`; відповідь не містить `passwordHash`; сторінка відрендерилась; write без idempotency key повернув `400`.
- Audit E2E: без сесії `GET /api/admin/audit` відповів `401`; із сесією `SUPER_ADMIN` API та сторінка відповіли `200`, некоректний page — `400`; idempotency markers не віддаються.
- Production E2E з активною підписаною сесією `SUPER_ADMIN`: `GET /api/points/members` і профіль відповіли `200`, `/points` відрендерився; без сесії список відповів `401`. У вивід потрапили лише статуси та кількості, не персональні дані.
- Write integration check пройшов на тестових даних: create/edit, deactivate/activate, award, deduct, correction, insufficient-balance rejection, audit і повтор запиту. Усі fixture rows відкочено.
- HTTP перевірка write guards: POST без сесії відповідає `401`; з SUPER_ADMIN без `Idempotency-Key` — `400` до зміни даних.
- Після rollback: `test_fixture_members_remaining=0`, `point_entry_count=0`, `idempotency_test_rows_remaining=0`; активний `SUPER_ADMIN` лишився один.
- Read-only перевірка після bootstrap: знайдено один активний `SUPER_ADMIN` із пов’язаним `Member`; записів історії балів поки `0`.
- `npx prisma migrate status` — успішно: `Database schema is up to date!`.
- `npm.cmd run db:check` після міграції — успішно: read-only `SELECT 1`.
- Production build містить `/login`, `/points`, write/read API балів та `/admin/audit`; серверні role guards перевірені E2E для відсутньої сесії та `SUPER_ADMIN`. Окремого `ADMIN` облікового запису для HTTP тесту 403 немає. Credential sign-in повністю не перевірявся агентом, оскільки пароль у чат не передавався.
- Production HTTP перевірка без сесії: `/points` повертає `307` на `/login`; `/login` повертає `200` і форму входу.
- Production server на порту 3001 відповів HTTP `200`, сторінка Creative Step доступна. Повторний старт зайняв порт, бо попередній production server іще працював.
- `npx neon@latest deploy --no-env-pull` — успішно; змін у політиці гілки не було.
- Після виправлення `.env` виявлено, що Node не довіряв сертифікату TLS з локального системного сховища (`UNABLE_TO_VERIFY_LEAF_SIGNATURE`). Із `NODE_OPTIONS=--use-system-ca` команда `npm.cmd run db:check` успішно виконала read-only `SELECT 1`.
- `.env` агентом не відкривався і не змінювався. Користувач підтвердив, що обидві змінні заповнені; smoke check підтвердив завантаження двох змінних. Їхні значення не виводилися.
- Bootstrap запис зробив користувач через інтерактивну команду; пароль не отримувався й не логувався агентом.
- Під час інсталяції npm повідомив про 4 high severity vulnerabilities; автоматичне виправлення не запускалося.

### Етап 10 — публічна сторінка «Про нас»

- Додано маршрут `/about` з описом організації, її завданням і напрямками діяльності; сторінка має власні metadata та адаптивну верстку.
- Навігація головної сторінки тепер веде на `/about`; зі сторінки «Про нас» доступні переходи на головну, напрямки, контакти та вхід.
- Використано наявний опис із головної сторінки. Дати історії, перелік завершених проєктів, назви партнерів і фотографії не додавалися, бо підтверджених матеріалів для них у проєкті немає.
- На завершення етапу 10 сторінка була статичною; редагування через адмінпанель і CMS ще не реалізували, схему БД не змінювали. Це історичний стан до етапу 14, коли додано редактор і медіатеку.

### Етап 11 — модель даних CMS новин і статей

- Уточнено вимоги в `docs/TASK.md`: спільна модель `ContentItem` з типом `NEWS` / `ARTICLE`, станами `DRAFT` / `PUBLISHED` / `ARCHIVED`, унікальним slug, заголовком, описом, Markdown-текстом без довільного HTML, категорією, необов’язковим URL обкладинки, автором і датою публікації.
- Плановані публічні маршрути: `/news`, `/news/[slug]`, `/articles`, `/articles/[slug]`. Вони показують лише опублікований вміст із датою публікації, що настала. Чернетки доступні для перегляду лише після серверної перевірки адміністративної сесії.
- Плановані адміністративні сторінки: `/admin/news`, `/admin/articles` і форми створення/редагування. Плановані API: `GET/POST /api/admin/content`, `GET/PATCH /api/admin/content/[id]`, `POST /publish`, `/unpublish`, `/archive` для ресурсу `[id]`. `ADMIN` та `SUPER_ADMIN` можуть створювати, редагувати, публікувати, знімати з публікації й архівувати матеріали; дозвіл перевіряється на сервері для кожного API.
- Замість фізичного видалення передбачено архівування; кожна зміна має audit log з автором і before/after деталями та захист повторного запиту. Завантаження файлів/медіатека не входять у цей етап; обкладинка поки задається URL.
- Додано Prisma-модель `ContentItem`, enum-и типу та статусу, зв’язок автора з `User`, унікальний slug та індекси для публічних списків і адмінперегляду.
- Міграцію `20261228131500_add_content_items` застосовано до Neon production; `prisma migrate status` підтвердив `Database schema is up to date!`. Початкові записи CMS не додавалися.
- Перший запуск міграції зупинився через UTF-8 BOM у SQL. BOM прибрано, невдалу спробу позначено rolled back у Prisma migration ledger, та цю саму міграцію успішно запущено повторно. До виправлення помилки SQL-команди не виконалися.
- Після міграції `npx prisma validate`, `npm.cmd run db:generate` і `npm.cmd run build` завершилися успішно.
- На завершення етапу 11 API, адмінінтерфейс, публічні сторінки, попередній перегляд і керування станами CMS ще не були реалізовані; адміністративна частина додана на етапі 12.

### Етап 12 — адміністративне керування новинами та статтями

- Додано `/admin/news`, `/admin/articles` і API для списку/створення, читання/редагування та переходів `publish`, `unpublish`, `archive`.
- Серверні сторінки й кожен CMS API перевіряють сесію та роль `ADMIN` або `SUPER_ADMIN`. Чернетки та архівні записи доступні тільки через захищений адмінінтерфейс.
- Додано пагінований пошук за заголовком/slug і фільтр за статусом. Форма матеріалу перевіряє тип, довжини полів, slug, HTTPS URL обкладинки та блокує очевидні HTML-теги в Markdown тексті.
- Записи проходять транзакційний idempotency guard. Створення, редагування, публікація, зняття з публікації й архівування атомарно записують before/after до `AuditLog`; фізичного видалення немає.
- Публічні списки/деталі новин та статей ще не створені. UI CMS реалізовано, але його HTTP сценарії з авторизованими ролями не перевіряли окремим E2E тестом.
- `npm.cmd run build` успішно завершився після реалізації; Prisma Client і TypeScript перевірені, маршрути CMS увійшли до production build.

### Етап 13 — публічні сторінки новин і статей

- Додано `/news`, `/news/[slug]`, `/articles` і `/articles/[slug]`; сторінки підключені до навігації головної, сторінки «Про нас» і CMS preview links.
- Публічний запит БД повертає лише `PUBLISHED` матеріали, у яких `publishedAt` уже настав. Списки сортуються від нових до старих і мають пошук за заголовком/описом, категорію та пагінацію по 10 записів.
- Чернетки й архів доступні тільки через `?preview=1` з активною серверною сесією `ADMIN` або `SUPER_ADMIN`; без сесії preview перенаправляє на `/login`, звичайний маршрут недоступного матеріалу повертає 404.
- Додано безпечний рендерер підмножини Markdown без `dangerouslySetInnerHTML`; невідомий HTML виводиться як текст. Обкладинки підтримують HTTPS URL.
- Додано загальні сторінкові metadata та динамічні title/description для деталей опублікованих матеріалів.
- Перевірки: `npm.cmd run lint` — успішно; `npm.cmd run build` — успішно, маршрути `/news`, `/news/[slug]`, `/articles` і `/articles/[slug]` увійшли до production build. HTTP E2E з draft fixtures не запускався; у БД немає контентних тестових записів.

### Етап 14 — початкове проєктування (історичний запис)

- Поточний `/about` статичний. Для збереження редагованих полів пропонується додати модель `SitePage` для ключа `about` із заголовком, вступом, місією, Markdown-текстом, автором і timestamps. До першого збереження сторінка використовуватиме поточний статичний вміст; seed/initial insert не потрібен.
- Для бібліотеки метаданих пропонуються моделі `MediaAsset` (object key, публічний URL, назва, MIME type, розмір, alt text, автор, архівний стан) і `SitePageMedia` (зв’язок сторінки з файлами та порядок показу). Завантажені байти мають зберігатися в S3-сумісному persistent object storage; у файлову систему Next.js production upload не записувати.
- Початковий план передбачав admin routes `/admin/pages/about` і `/admin/media` та persistent object storage. Реалізований доступ і вибраний Cloudflare R2 описані нижче.
- На початку проєктування provider і таблиці ще не були погоджені. Подальші рішення та реалізований стан зафіксовано в наступному підрозділі.

### Уніфікація меню та повернення після входу

- Додано спільний компонент верхньої панелі `app/components/site-header.tsx` (`SiteHeader`) і клієнтську навігацію `app/components/site-header-nav.tsx` (`SiteHeaderNav`), який використовується на всіх публічних і адміністративних сторінках (`/`, `/about`, `/news`, `/articles`, `/login`, `/points`, `/admin/news`, `/admin/articles`, `/admin/pages/about`, `/admin/media`, `/admin/users`, `/admin/audit`).
- Меню розташовано в один рядок із логотипом на десктопі: ліворуч публічні (`Головна`, `Новини`, `Статті`, `Про нас`), праворуч адмінські (`Редактор сторінок ▾` із підменю `Новини`, `Статті`, а для `SUPER_ADMIN` також `Про нас`; далі для `SUPER_ADMIN` — `Медіатека`, `Користувачі`; `Система балів` для `ADMIN`/`SUPER_ADMIN`; і кнопка `Вхід`/`Вийти`).
- Посилання на `Аудит` (`/admin/audit`) тимчасово прибрано з меню (заморожено за рішенням користувача); сам маршрут і запис в `AuditLog` (включно з idempotency markers) збережено без змін.
- Виправлено тремтіння пунктів меню при наведенні: прибрано зміну `font-weight` на `:hover`/`aria-current`, замість неї використано сталу вагу `500` і підкреслення через `box-shadow` без зсуву макета.
- Пункти «Напрямки» і «Контакти» прибрано з верхнього меню (секції `#directions` і `#contact` на сторінках `/` і `/about` збережено).
- Кнопка «Вхід» / «Вийти» відображається на кожній сторінці без приховування на мобільних екранах (прибрано `display: none` правила в `app/globals.css`).
- Додано `lib/auth/return-to.ts`: `signIn` і `POST /api/auth/login` повертають користувача на безпечний внутрішній `next` (наприклад, `/about`, `/news`, `/admin/media`), із якого було відкрито `/login`, замість примусового перенаправлення на `/points`; `signOut` залишає на публічній сторінці або переводить на `/` при виході із захищених маршрутів (`/points`, `/admin/*`).
- Форму `/login` переведено на стандартний HTTP `POST /api/auth/login` (із перевіркою `Origin` проти CSRF, `303 See Other` редиректом і `autoComplete="on"`, `username`, `current-password`), щоб автозаповнення браузера та Google Password Manager коректно пропонували збереження й підстановку логіна та пароля. Спільну логіку перевірки винесено в `lib/auth/authenticate.ts`. Паролі не зберігаються в `localStorage`/`sessionStorage`/cookie.
- Захищені сторінки при відсутності сесії перенаправляють на `/login?next=<поточний_шлях>`.
- Застосування міграції `20261228160000_add_site_pages_and_media` до Neon підтверджено: `prisma migrate deploy` і `prisma migrate status` завершилися з `Database schema is up to date!`.

### SEO, індексація, AI-пошуковики та очищення коду

- У `next.config.ts` встановлено `devIndicators: false`, щоб прибрати значок Next.js у лівому нижньому куті під час розробки.
- У `app/layout.tsx` додано `data-scroll-behavior="smooth"` (усунуто попередження Next.js 16), `metadataBase`, шаблон `<title>`, Open Graph, Twitter Card і `robots`. На публічних сторінках (`/`, `/about`, `/news`, `/news/[slug]`, `/articles`, `/articles/[slug]`) додано canonical URL і структуровані metadata (без дублювання суфікса `— Creative Step`); на `/` додано JSON-LD `Organization`; на `/login` встановлено `noindex, nofollow`.
- Створено `lib/site-url.ts` із `NEXT_PUBLIC_SITE_URL` (порожню змінну з коментарем додано до `.env.example`; локально використовується `http://localhost:3000`).
- Додано `app/robots.ts` (`/robots.txt`), динамічний `app/sitemap.ts` (`/sitemap.xml` із публічними сторінками та опублікованими `ContentItem`) і `public/llms.txt` (`/llms.txt` для AI-пошуковиків).
- Видалено мертвий код: невикористаний export `signIn` у `app/login/actions.ts` та невикористані CSS-правила `.points-placeholder`, `.points-header`, `.points-account`, `.admin-nav` у `app/globals.css`.

### Етап 14 — реалізований код і статус міграції

- Додано Prisma-моделі `SitePage`, `MediaAsset`, `SitePageMedia`, їхні зв’язки, унікальні індекси й індекси читання/архіву. SQL `20261228160000_add_site_pages_and_media` застосовано до Neon через `prisma migrate deploy` (підтверджено `prisma migrate status`: `Database schema is up to date!`). SQL створює таблиці, індекси й зовнішні ключі; seed і зміни наявних рядків відсутні.
- Додано admin редактор `/admin/pages/about` і `PUT /api/admin/pages/about`. Якщо рядка `SitePage` ще немає, GET використовує поточний текст із коду; перше ручне збереження створить рядок та audit entry. Seed не виконується.
- Додано `/admin/media`, `GET /api/admin/media`, `POST /api/admin/media/upload-url`, `POST /api/admin/media/confirm`, `PATCH /api/admin/media/[id]`, `POST /api/admin/media/[id]/archive` і public delivery `/api/media/[id]`.
- Upload виконується безпосередньо до R2 за signed PUT URL (5 хвилин), з checksum SHA-256, MIME allowlist, перевіркою file signature та лімітами: image 15 MB, PDF 25 MB, MP4 100 MB. У `getSignedUrl` явно задано `signableHeaders` і `unhoistableHeaders` для `content-type` і `x-amz-checksum-sha256` (інакше AWS SDK виносив `x-amz-checksum-sha256` у query, а повторна передача цього заголовка браузером викликала `403 SignatureDoesNotMatch` на R2). На `S3Client` задано `responseChecksumValidation: "WHEN_REQUIRED"`, щоб AWS SDK не звіряв full-file `x-amz-checksum-sha256` проти часткової відповіді `Range: bytes=0-31` у `verifyR2Upload`. Confirm робить HeadObject/type/size і magic-byte check до вставки metadata. Для браузерного upload треба дозволити CORS `PUT` із origin сайту та headers `Content-Type`, `x-amz-checksum-sha256`.
- Адмінсторінки About/media та всі About/media admin API вимагають лише `SUPER_ADMIN`; спільний guard новин і статей не змінювався. Посилання на `/admin/pages/about` і `/admin/media` у навігації `/admin/news` і `/admin/articles` також приховано для `ADMIN`. Публічна сторінка `/about` відкрита для всіх. Публічна видача `/api/media/[id]` вимагає неархівний `MediaAsset` і хоча б один активний, неархівний `SitePageMedia`; активний зв’язок з іншою сторінкою зберігає доступ. Для неприв’язаного активного `MediaAsset` доступ через `/api/media/[id]` дозволений лише `SUPER_ADMIN` (`ADMIN` і неавторизовані отримують `404`). `SitePage` не має статусу чернетки/публікації, отже наявний рядок вважається публічним. Архівація зв’язку не видаляє asset або R2 object.
- `POST /api/admin/media/confirm` і `createMediaAssetWrite` явно відбирають поля моделі `MediaAsset` (`storageKey`, `originalFileName`, `contentType`, `sizeBytes`, `altText`), щоб не передавати зайве поле `checksumSha256` у Prisma `create`; виклик `createMediaStorageKey` у `confirm` перенесено в `try/catch`.
- Додано порожні R2 env keys у `.env.example`: endpoint, bucket, access key ID, secret access key. `.env` не змінювався. R2 token рекомендовано обмежити конкретним bucket і Object Read & Write. Користувач підтвердив, що R2 credentials і bucket CORS налаштовані локально в `.env`; створювати папки в R2 вручну не потрібно (object key з префіксом `media/...` створюється автоматично під час `PUT`). Cloudinary у проєкті не використовується.
- `npm.cmd run test:stage14-access` — 8/8 успішно: тести перевіряють guard `SUPER_ADMIN`/`ADMIN`, `getActiveMediaAsset`, `updateAboutPageWrite`, `createMediaAssetWrite` (без передачі `checksumSha256` у Prisma `create` та із записом `MEDIA_CREATED` в аудит) і обмеження непублічного `/api/media/[id]` роллю `SUPER_ADMIN`. `npm.cmd run lint` і `npx.cmd tsc --noEmit` — успішно. R2 upload E2E не запускався; Neon і міграції не використовувалися.
