import api from './api';

export const REVIEW_SERVICES = [
  'Цифровые сертификаты',
  'VPS',
  'Заказы из-за рубежа',
  'NVMe диски',
  'Настройка роутера',
  'Пополнение аккаунтов',
] as const;

export type ReviewService = (typeof REVIEW_SERVICES)[number];

export type ServiceReviewQuota = {
  service: ReviewService;
  purchasesCount: number;
  reviewsUsed: number;
  reviewsLeft: number;
};

type PurchasedApiItem = {
  name?: string;
  service?: string;
  title?: string;
  purchasesCount?: number;
  purchaseCount?: number;
  count?: number;
  reviewsLeft?: number;
  reviews_left?: number;
  reviewsUsed?: number;
  reviews_used?: number;
};

type StoredOrder = {
  status?: string;
  shop_card?: { name?: string; category?: string };
};

const ORDERS_STORAGE_KEY = 'user_orders';
const REVIEWS_USED_KEY = 'cherryon:reviews-used';

const normalize = (value: string) => value.trim().toLowerCase();

/** Сопоставляет название товара/категории с услугой из формы отзывов. */
export function mapProductNameToReviewService(raw: string): ReviewService | null {
  const name = normalize(raw);
  if (!name) return null;

  if (name.includes('сертификат') || name.includes('certificate') || name.includes('vpn')) {
    return 'Цифровые сертификаты';
  }
  if (name.includes('vps') || name.includes('сервер')) {
    return 'VPS';
  }
  if (name.includes('nvme') || name.includes('диск')) {
    return 'NVMe диски';
  }
  if (name.includes('роутер') || name.includes('сетев') || name.includes('router')) {
    return 'Настройка роутера';
  }
  if (name.includes('пополнен') || name.includes('аккаунт')) {
    return 'Пополнение аккаунтов';
  }
  if (name.includes('зарубеж') || name.includes('заказ')) {
    return 'Заказы из-за рубежа';
  }

  const exact = REVIEW_SERVICES.find((s) => normalize(s) === name);
  return exact ?? null;
}

function readLocalReviewsUsed(userId: string): Partial<Record<ReviewService, number>> {
  try {
    const raw = localStorage.getItem(`${REVIEWS_USED_KEY}_${userId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<Record<ReviewService, number>>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function incrementLocalReviewsUsed(userId: string, service: ReviewService, by = 1): void {
  const current = readLocalReviewsUsed(userId);
  current[service] = (current[service] ?? 0) + by;
  try {
    localStorage.setItem(`${REVIEWS_USED_KEY}_${userId}`, JSON.stringify(current));
  } catch {
    // ignore quota persistence failures
  }
}

function quotasFromOrders(userId: string): ServiceReviewQuota[] {
  const used = readLocalReviewsUsed(userId);
  const purchases: Partial<Record<ReviewService, number>> = {};

  try {
    const raw = localStorage.getItem(`${ORDERS_STORAGE_KEY}_${userId}`);
    if (!raw) return [];
    const orders = JSON.parse(raw) as StoredOrder[];
    if (!Array.isArray(orders)) return [];

    for (const order of orders) {
      const status = (order.status || '').toUpperCase();
      if (!['PAID', 'PROCESSING', 'COMPLETED'].includes(status)) continue;
      const mapped =
        mapProductNameToReviewService(order.shop_card?.name || '') ||
        mapProductNameToReviewService(order.shop_card?.category || '');
      if (!mapped) continue;
      purchases[mapped] = (purchases[mapped] ?? 0) + 1;
    }
  } catch {
    return [];
  }

  return REVIEW_SERVICES.map((service) => {
    const purchasesCount = purchases[service] ?? 0;
    const reviewsUsed = used[service] ?? 0;
    return {
      service,
      purchasesCount,
      reviewsUsed,
      reviewsLeft: Math.max(0, purchasesCount - reviewsUsed),
    };
  }).filter((q) => q.purchasesCount > 0);
}

function quotasFromApiPayload(
  items: PurchasedApiItem[],
  userId: string,
): ServiceReviewQuota[] {
  const usedLocal = readLocalReviewsUsed(userId);
  const byService: Partial<Record<ReviewService, ServiceReviewQuota>> = {};

  for (const item of items) {
    const mapped = mapProductNameToReviewService(
      item.name || item.service || item.title || '',
    );
    if (!mapped) continue;

    const purchasesCount = Number(
      item.purchasesCount ?? item.purchaseCount ?? item.count ?? 0,
    );
    if (!Number.isFinite(purchasesCount) || purchasesCount <= 0) continue;

    const apiLeft = item.reviewsLeft ?? item.reviews_left;
    const apiUsed = item.reviewsUsed ?? item.reviews_used;
    const localUsed = usedLocal[mapped] ?? 0;

    let reviewsUsed: number;
    let reviewsLeft: number;
    if (typeof apiLeft === 'number' && Number.isFinite(apiLeft)) {
      reviewsLeft = Math.max(0, apiLeft);
      reviewsUsed = Math.max(localUsed, Math.max(0, purchasesCount - reviewsLeft));
    } else if (typeof apiUsed === 'number' && Number.isFinite(apiUsed)) {
      reviewsUsed = Math.max(localUsed, apiUsed);
      reviewsLeft = Math.max(0, purchasesCount - reviewsUsed);
    } else {
      reviewsUsed = localUsed;
      reviewsLeft = Math.max(0, purchasesCount - reviewsUsed);
    }

    const prev = byService[mapped];
    if (prev) {
      byService[mapped] = {
        service: mapped,
        purchasesCount: prev.purchasesCount + purchasesCount,
        reviewsUsed: prev.reviewsUsed + reviewsUsed,
        reviewsLeft: prev.reviewsLeft + reviewsLeft,
      };
    } else {
      byService[mapped] = { service: mapped, purchasesCount, reviewsUsed, reviewsLeft };
    }
  }

  return REVIEW_SERVICES.map((s) => byService[s]).filter(Boolean) as ServiceReviewQuota[];
}

/**
 * Квоты отзывов: предпочитаем /client/purchased-services,
 * иначе считаем покупки из localStorage заказов.
 */
export async function fetchReviewServiceQuotas(userId: string): Promise<ServiceReviewQuota[]> {
  try {
    const { data } = await api.get<unknown>('/client/purchased-services');
    const list = Array.isArray(data)
      ? data
      : Array.isArray((data as { services?: unknown })?.services)
        ? (data as { services: PurchasedApiItem[] }).services
        : Array.isArray((data as { purchasedServices?: unknown })?.purchasedServices)
          ? (data as { purchasedServices: PurchasedApiItem[] }).purchasedServices
          : null;

    if (list && list.length > 0) {
      return quotasFromApiPayload(list as PurchasedApiItem[], userId);
    }
  } catch {
    // fallback ниже
  }

  return quotasFromOrders(userId);
}
