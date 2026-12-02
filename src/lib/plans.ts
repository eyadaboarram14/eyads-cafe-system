export const PLATFORM_NAME = "Eyad's System";

export type PlanKey = "starter" | "pro" | "vip";

export type Feature =
  | "tableQr"
  | "offline"
  | "inventory"
  | "suppliers"
  | "kds"
  | "loyalty"
  | "payroll"
  | "advancedReports";

export type PlanInfo = {
  key: PlanKey;
  name: string;
  priceMonthly: number;
  tagline: string;
  features: string[];
  maxTables: number;
  allow: Record<Feature, boolean>;
};

const none: Record<Feature, boolean> = {
  tableQr: false,
  offline: false,
  inventory: false,
  suppliers: false,
  kds: false,
  loyalty: false,
  payroll: false,
  advancedReports: false,
};

export const PLANS: Record<PlanKey, PlanInfo> = {
  starter: {
    key: "starter",
    name: "الباقة الأساسية",
    priceMonthly: 299,
    tagline: "مثالية للمقاهي الصغيرة كبداية سريعة",
    maxTables: 5,
    features: [
      "منيو إلكتروني عصري + QR عام",
      "شاشة كاشير ووردِيات مع طباعة الإيصالات",
      "إدارة المنيو والتقارير اليومية",
      "حتى 5 طاولات",
    ],
    allow: { ...none },
  },
  pro: {
    key: "pro",
    name: "باقة النمو (الأكثر مبيعًا)",
    priceMonthly: 599,
    tagline: "تشغيل متكامل للطاولات والمخزون",
    maxTables: 999,
    features: [
      "كل مميزات الباقة الأساسية",
      "طلب مباشر من الطاولات بـ QR مخصص + شاشة المطبخ",
      "العمل أوفلاين عند انقطاع الإنترنت",
      "المخزون والوصفات والموردون والمشتريات",
    ],
    allow: {
      ...none,
      tableQr: true,
      offline: true,
      inventory: true,
      suppliers: true,
      kds: true,
    },
  },
  vip: {
    key: "vip",
    name: "الباقة المتكاملة (VIP)",
    priceMonthly: 999,
    tagline: "للمقاهي الاحترافية والفروع",
    maxTables: 999,
    features: [
      "كل مميزات باقة النمو",
      "نقاط الولاء ورصيد العملاء",
      "الموظفون والرواتب",
      "تقارير الأرباح والخسائر المتقدمة",
    ],
    allow: {
      tableQr: true,
      offline: true,
      inventory: true,
      suppliers: true,
      kds: true,
      loyalty: true,
      payroll: true,
      advancedReports: true,
    },
  },
};

export function planOf(key: string): PlanInfo {
  return PLANS[(key as PlanKey) in PLANS ? (key as PlanKey) : "starter"];
}

export function can(planKey: string, feature: Feature): boolean {
  return planOf(planKey).allow[feature];
}
