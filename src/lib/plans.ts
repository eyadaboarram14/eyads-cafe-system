export const PLATFORM_NAME = "Eyad's System";

export type PlanKey = "starter" | "pro" | "vip";

export type PlanInfo = {
  key: PlanKey;
  name: string;
  priceMonthly: number;
  tagline: string;
  features: string[];
  allowOffline: boolean;
  allowInventory: boolean;
  allowLoyaltyAndPayroll: boolean;
};

export const PLANS: Record<PlanKey, PlanInfo> = {
  starter: {
    key: "starter",
    name: "الباقة الأساسية",
    priceMonthly: 299,
    tagline: "مثالية للمقاهي الصغيرة كبداية سريعة",
    features: [
      "منيو إلكتروني عصري + QR عام",
      "شاشة كاشير لاستقبال الطلبات",
      "حتى 5 طاولات",
    ],
    allowOffline: false,
    allowInventory: false,
    allowLoyaltyAndPayroll: false,
  },
  pro: {
    key: "pro",
    name: "باقة النمو (الأكثر مبيعًا)",
    priceMonthly: 599,
    tagline: "تشغيل متكامل للطاولات والمخزون",
    features: [
      "كل مميزات الباقة الأساسية",
      "طلب مباشر من الطاولات بـ QR مخصص",
      "العمل أوفلاين عند انقطاع الإنترنت",
      "إدارة المخزون وتسجيل الهدر",
    ],
    allowOffline: true,
    allowInventory: true,
    allowLoyaltyAndPayroll: false,
  },
  vip: {
    key: "vip",
    name: "الباقة المتكاملة (VIP)",
    priceMonthly: 999,
    tagline: "للمقاهي الاحترافية والفروع",
    features: [
      "كل مميزات باقة النمو",
      "نظام نقاط الولاء والعملاء المميزين",
      "إدارة الموظفين والحضور والرواتب",
      "تقارير ربحية متقدمة",
    ],
    allowOffline: true,
    allowInventory: true,
    allowLoyaltyAndPayroll: true,
  },
};