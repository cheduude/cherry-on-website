# Frontend API: сейчас → после ТЗ бэка

**Дата:** 10.11.2026  
**Источники:** код cherry-on-website · swagger CherryOnGo API 1.0 (`https://aut.cherryon.art/swagger/beleberda/doc.json`) · `docs/backend-tz-08-11.md`

---

## Короткий ответ

- Не всё из swagger уже используем: `order/create`, `order/get/{uuid}`, `shop_card/get/{uuid}` — ещё нет.
- Параллельно фронт уже бьёт в пути **вне swagger** (linking, capabilities, `/client/*`) — после работы бэка по ТЗ они станут основными, а не «надеемся / fallback».

---

## 1. Что фронт использует сейчас

| Method | Path | Где | Заметка |
|--------|------|-----|---------|
| POST | `/api/auth/login` | Auth | `{ login, password }` → jwt |
| POST | `/api/auth/register` | Auth | `{ login, password }` → jwt |
| POST | `/api/auth/telegram` | Auth | сейчас snake_case body |
| POST | `/api/auth/refresh` | api.ts / Auth | сейчас cookie, не `X-Refresh-Token` |
| GET | `/api/users/{uuid}` | useAuth | uuid = JWT.sub |
| GET | `/api/remna/users/by-email/{email}` | Cabinet/Dashboard | VPN подписка |
| GET | `/api/shop_card/get` | Admin | `{ shop_cards }` |
| POST | `/api/shop_card/create` | Admin | CRUD карточек |
| POST | `/api/shop_card/update` | Admin | вкл. visible |
| DELETE | `/api/shop_card/delete/{uuid}` | Admin | нет в swagger |
| POST | `/api/order/update/status` | Admin | есть в swagger |
| GET | `/api/orders` | Admin | list — нет в swagger |
| GET | `/api/users` | Admin | list — нет в swagger |
| PUT | `/api/users/{uuid}` | Admin | role / blocked — нет в swagger |
| GET/PUT | `/api/content/{page}` | Editor | CMS — нет в swagger |
| POST | `/api/client/auth/change-password` | Profile | нет в swagger |
| POST | `/api/auth/telegram/link` | Profile | уже зовём, 404 ок |
| POST | `/api/auth/link-credentials` | Profile | уже зовём, 404 ок |
| GET | `/api/users/me/capabilities` | VPN gate | уже зовём; без флага UI скрыт |
| GET | `/api/client/referral-stats` | Referrals | уже зовём |
| GET | `/api/client/purchased-services` | Reviews | fallback localStorage |
| POST | `/api/client/reviews` | Reviews | fallback локально |

---

## 2. Весь swagger 1.0 — что оставить / включить

| Path | Статус на фронте |
|------|------------------|
| `POST /api/auth/login` | используется |
| `POST /api/auth/register` | используется |
| `POST /api/auth/telegram` | используется (body mismatch) |
| `POST /api/auth/refresh` | используется (cookie vs header mismatch) |
| `GET /api/users/{uuid}` | используется |
| `GET /api/remna/users/by-email/{email}` | используется |
| `GET /api/shop_card/get` | используется |
| `GET /api/shop_card/get/{uuid}` | **не используется** — можно начать |
| `POST /api/shop_card/create` | используется |
| `POST /api/shop_card/update` | используется |
| `POST /api/order/create` | **не используется** — начать после ТЗ/витрины |
| `GET /api/order/get/{order_uuid}` | **не используется** — начать для кабинета |
| `POST /api/order/update/status` | используется |

---

## 3. Что фронт должен использовать после ТЗ бэка

| Method | Path | Источник | Действие фронта |
|--------|------|----------|-----------------|
| POST | `/api/auth/telegram/link` | ТЗ 2.2 | Уже готово — убрать «ещё не на сервере» |
| POST | `/api/auth/link-credentials` | ТЗ 2.2 | Уже готово |
| GET | `/api/users/me/capabilities` | ТЗ 2.3 | Читать `telegramLinked` / `vpnPurchaseAllowed` / `subscriptionUi` / `referralsUi` |
| GET | `/api/remna/users/by-tg/{tg_id}` | ТЗ 2.3B (опц.) | Заменить email-fallback Remna |
| POST | `/api/users/me/change-password` | ТЗ 2.1 | Переключить с `/client/auth/change-password` |
| PATCH | `/api/users/me` | ТЗ 2.1 | Смена username / first_name / email |
| GET | `/api/client/referral-stats` | ТЗ 2.4 | Уже готово + `?ref=` при register/login |
| GET | `/api/client/purchased-services` | ТЗ 2.5 | Убрать localStorage-квоты |
| POST | `/api/client/reviews` | ТЗ 2.5 | Квота на бэке; убрать локальный fallback как основной |
| POST | `/api/order/create` | swagger (не использовали) | Витрина/кнопка «в заказы» вместо localStorage |
| GET | `/api/order/get/{order_uuid}` | swagger (не использовали) | Карточка заказа в кабинете |
| GET | `/api/orders/customer/{id}` или list | чат + кабинет Tariffs | Список заказов пользователя |
| POST | `/api/auth/password-reset/*` | чат / UI «Забыли пароль?» | Подключить форму reset (сейчас заглушка) |

---

## 4. Контракты поправить (не новые пути)

| Тема | Сейчас | После согласования с бэком |
|------|--------|----------------------------|
| Refresh | cookie + `withCredentials` | `X-Refresh-Token` по swagger (когда бэк отдаст refresh) **или** бэк официально оставит cookie |
| Telegram auth body | snake_case (`first_name`, `auth_date`, `photo_url`) | camelCase как swagger (`firstName`, `authDate`, `photoURL`) **или** бэк принимает оба |
| Auth response | ищет `token\|jwt\|JWT` + user в body | канон: `{ jwt }`; профиль только `GET /users/{sub}` |
| Префиксы | смесь `/api/…` и `/client/…` | один канон из swagger + правка фронта (ТЗ 2.6) |

---

## 5. Картина «до / после» по зонам

### Auth
**Сейчас:** login/register/telegram/refresh (+ рассинхрон refresh/TG body).  
**После:** те же пути по канону swagger + password-reset; профиль всегда из `GET /users`.

### Профиль / линковка
**Сейчас:** link/credentials уже зовутся (часто 404).  
**После:** рабочие link + change-password на `/users/me/…` + PATCH профиля.

### VPN / сертификаты / кабинет-вкладки
**Сейчас:** capabilities (если нет — скрыто) + Remna by-email.  
**После:** полный capabilities (вкл. `subscriptionUi` / `referralsUi`) и/или Remna by-tg; гейт покупки VPN только с бэка.

### Заказы / витрина
**Сейчас:** admin status + localStorage заказов клиента.  
**После:** `order/create` + `get` (+ list клиента) из swagger/ТЗ.

### Отзывы / рефералы
**Сейчас:** эндпоинты зовутся с деградацией.  
**После:** purchased-services + reviews quota и referral-stats — источник истины на бэке; `?ref=` при auth.

### Admin / Editor
**Сейчас:** users list/PUT, shop delete, content — вне swagger.  
**После ТЗ 08–09:** они не расписаны как MUST; остаются отдельным бэклогом, пока swagger не расширят.

---

## Приоритет для бэка (из ТЗ 08–09.11)

1. Линковка TG/credentials + актуальный `tg_id` в `GET /users`
2. `capabilities` или Remna by-tg
3. Change password + PATCH профиля
4. Referral-stats + веб-реф
5. Purchased-services + reviews quota
6. VPN purchase gate по `ref_id` (бот + API)

---

## Ссылки

- Swagger UI: https://aut.cherryon.art/swagger/beleberda/index.html  
- OpenAPI JSON: https://aut.cherryon.art/swagger/beleberda/doc.json  
- ТЗ бэка в репо: `docs/backend-tz-08-11.md`
