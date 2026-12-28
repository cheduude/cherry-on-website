# ТЗ для бэка (CherryOnGo) — 08–09.11.2026

Фронт опирается на swagger: https://aut.cherryon.art/swagger/beleberda/index.html  
OpenAPI JSON: https://aut.cherryon.art/swagger/beleberda/doc.json

Сейчас в swagger **13 путей**. Ниже — что уже есть и что нужно добавить/задокументировать.

---

## 1. Уже используется фронтом (есть в swagger)

| Метод | Путь | Назначение |
|-------|------|------------|
| POST | `/api/auth/login` | Вход email/password |
| POST | `/api/auth/register` | Регистрация |
| POST | `/api/auth/telegram` | Вход через Telegram Login Widget |
| POST | `/api/auth/refresh` | Refresh JWT |
| GET | `/api/users/{uuid}` | Профиль: `tg_id`, `email`, `username`, `first_name`, `referral_uuid`, … |
| GET | `/api/remna/users/by-email/{email}` | VPN-подписка Remna (`users[]`, `expiry_time`, `tgid`, `sub_url`) |
| POST/GET | `/api/order/*`, `/api/shop_card/*` | Заказы / карточки магазина |

### Временный гейт кабинета на фронте
Вкладки **Подписка** и **Рефералы** показываются только если:
1. `tg_id > 0` из `GET /api/users/{uuid}`;
2. в Remna есть активная подписка: `users.length > 0` и `expiry_time.seconds * 1000 > now`.

Email для Remna: реальный email пользователя, иначе fallback `{username}@cherryon.art`.

---

## 2. Нужно добавить / вынести в swagger

### 2.1 Профиль
- `PATCH /api/users/me` (или `/{uuid}`) — смена `username` / `first_name`, смена `email` (желательно с verify-кодом).
- `POST /api/users/me/change-password` — заменить неописанный фронтовый `/client/auth/change-password`.

Тело смены пароля (как сейчас ждёт фронт):
```json
{ "currentPassword": "...", "newPassword": "..." }
```

### 2.2 Линковка аккаунтов
- `POST /api/auth/telegram/link` — привязка TG к email-аккаунту (payload виджета Telegram).
- `POST /api/auth/link-credentials` — привязка email+password к TG-аккаунту:
```json
{ "email": "...", "password": "..." }
```
После линка `GET /api/users/{uuid}` обязан вернуть актуальный `tg_id`.

### 2.3 VPN / capabilities (предпочтительно один эндпоинт)
Вариант A (удобнее фронту):
```
GET /api/users/me/capabilities
→ {
  "telegramLinked": boolean,
  "hasVpnSubscription": boolean,
  "vpnPurchaseAllowed": boolean,
  "subscriptionUi": boolean,
  "referralsUi": boolean
}
```

Вариант B:
```
GET /api/remna/users/by-tg/{tg_id}
```
надёжнее email-эвристики.

#### Логика VPN-доступа (из ТЗ п.8, для Motya)
1. Покупка VPN доступна только если пользователь пришёл в бота по реф-ссылке **и** у реферера уже была покупка VPN (`ref_id` + проверка реферера).
2. Без реф-ссылки: нет `ref_id` → VPN закрыт, остальные товары открыты.
3. Свою реф-ссылку можно создать даже без VPN; скидка только на доступные товары.
4. Если у пригласившего нет VPN/`ref_id`, приглашённый тоже не получает VPN; скидка у приглашённого работает только на доступные товары.
5. Доступ к VPN **не** раздаётся по цепочке от пользователя без VPN.

Фронт **не** реализует эту логику сам — только читает флаги API.

### 2.4 Рефералы сайта
- `GET /api/client/referral-stats` (фронт уже дергает; **нет в swagger**) →  
  `{ referralLink, totalReferrals, totalEarned }`
- Веб-рефералка: код/ссылка `?ref=` не только через бота; атрибуция при register/login; скидки по доступным товарам.

### 2.5 Отзывы / покупки
- `GET /api/client/purchased-services` → список услуг + `purchasesCount` / `reviewsLeft`.
- `POST /api/client/reviews` с проверкой квоты на бэке: N покупок услуги → N отзывов.

### 2.6 Префиксы
В swagger всё под `/api/...`. Фронт местами бьёт в `/client/...` и `/auth/...` без `api`.  
Нужно либо алиасы на гейте, либо один канонический префикс в swagger + правка фронта.

---

## 3. Приоритет для бэка

1. Линковка TG/credentials + актуальный `tg_id` в `GET /users`.
2. `capabilities` или Remna by-tg (убрать email-fallback на фронте).
3. Change password + PATCH профиля (имя/email).
4. Referral-stats + веб-реф.
5. Purchased-services + reviews quota.
6. VPN purchase gate по `ref_id` (бот + API).

---

## 4. Контакт

Фронт: ветка `technicaltask_inprocess`, репозиторий cherry-on-website.  
Вопросы по контракту — к фронту (Ched) / владельцу gateway (Motya).
