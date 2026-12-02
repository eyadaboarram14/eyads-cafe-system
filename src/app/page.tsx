import Link from "next/link";
import {
  BarChart3,
  Boxes,
  Check,
  ChefHat,
  Coffee,
  CreditCard,
  Gift,
  Printer,
  QrCode,
  Truck,
  WifiOff,
} from "lucide-react";
import { PLANS, PLATFORM_NAME } from "@/lib/plans";

const FEATURES = [
  { icon: <QrCode />, title: "منيو QR وطلب من الطاولة", text: "العميل يمسح الكود، يطلب بنفسه، والطلب يصل مباشرة للكاشير والمطبخ." },
  { icon: <CreditCard />, title: "كاشير سريع بالورديات", text: "فتح وإغلاق الوردية بجرد النقدية، خصومات، دفع نقدي أو بطاقة أو رصيد." },
  { icon: <ChefHat />, title: "شاشة المطبخ (KDS)", text: "طلبات حيّة بمؤقّت لكل طلب وتنبيه صوتي عند وصول طلب جديد." },
  { icon: <WifiOff />, title: "يعمل بدون إنترنت", text: "البيع يستمر وتُطبع الإيصالات، وتُرسل الطلبات تلقائيًا وبدون تكرار عند عودة الاتصال." },
  { icon: <Boxes />, title: "مخزون ووصفات بالجرام", text: "كل مبيعة تخصم مكوّناتها تلقائيًا، مع تنبيهات النقص وتسجيل الهدر." },
  { icon: <Truck />, title: "موردون ومشتريات", text: "فواتير شراء تحدّث المخزون ومتوسط التكلفة وأرصدة الموردين." },
  { icon: <Gift />, title: "ولاء ونقاط ورصيد", text: "نقاط على كل عملية، استبدال بالخصم، ورصيد مسبق الدفع للعملاء." },
  { icon: <BarChart3 />, title: "تقارير الأرباح والخسائر", text: "مبيعات، تكلفة بضاعة، هدر، مصروفات ورواتب وصولًا لصافي الربح." },
  { icon: <Printer />, title: "طابعات حرارية 80mm", text: "إيصالات البيع وإيصالات الشراء وتقرير إغلاق الوردية جاهزة للطباعة." },
];

export default function HomePage() {
  return (
    <div className="bg-white">
      <header className="sticky top-0 z-20 border-b border-slate-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-indigo-600 text-white">
              <Coffee size={20} />
            </div>
            <span className="text-lg font-extrabold text-slate-900">{PLATFORM_NAME}</span>
          </div>
          <nav className="flex items-center gap-5 text-sm font-semibold text-slate-600">
            <a href="#features" className="hidden hover:text-indigo-600 sm:inline">المميزات</a>
            <a href="#plans" className="hidden hover:text-indigo-600 sm:inline">الباقات</a>
            <Link href="/login" className="rounded-lg bg-indigo-600 px-4 py-2 text-white hover:bg-indigo-700">تسجيل الدخول</Link>
          </nav>
        </div>
      </header>

      <section className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-20 lg:grid-cols-2 lg:py-28">
          <div>
            <span className="inline-block rounded-full bg-white/10 px-4 py-1.5 text-xs font-bold text-indigo-200">منصة إدارة المقاهي الذكية</span>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight sm:text-5xl">
              أدِر مقهاك بالكامل
              <br />
              <span className="text-indigo-400">من شاشة واحدة</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-300">
              كاشير ومنيو QR وشاشة مطبخ ومخزون ووصفات وموردين وولاء وتقارير أرباح. يعمل أونلاين وأوفلاين على أي جهاز.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/login" className="rounded-xl bg-indigo-500 px-7 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-900/40 hover:bg-indigo-400">
                جرّب النسخة التجريبية
              </Link>
              <a href="#plans" className="rounded-xl border border-white/20 px-7 py-3.5 text-sm font-bold text-white hover:bg-white/10">
                شاهد الباقات
              </a>
            </div>
          </div>

          <div className="relative hidden lg:block">
            <div className="rounded-3xl border border-white/10 bg-white/5 p-5 shadow-2xl backdrop-blur">
              <div className="grid grid-cols-3 gap-3">
                {[["مبيعات اليوم", "12,480"], ["الطلبات", "86"], ["صافي الربح", "4,310"]].map(([l, v]) => (
                  <div key={l} className="rounded-2xl bg-white/10 p-4">
                    <p className="text-[11px] text-slate-300">{l}</p>
                    <p className="mt-1 text-2xl font-extrabold">{v}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex h-40 items-end gap-2 rounded-2xl bg-white/5 p-4">
                {[40, 65, 50, 80, 70, 95, 60, 85, 75, 100].map((h, i) => (
                  <div key={i} className="flex-1 rounded-t-md bg-indigo-400" style={{ height: `${h}%` }} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-7xl px-5 py-20">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold text-slate-900">كل ما يحتاجه مقهاك في مكان واحد</h2>
          <p className="mt-3 text-slate-500">نظام متكامل بتجربة احترافية للمالك والكاشير والمطبخ والعميل.</p>
        </div>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-2xl border border-slate-200 p-6 transition hover:-translate-y-1 hover:shadow-lg">
              <div className="mb-4 grid h-12 w-12 place-items-center rounded-xl bg-indigo-50 text-indigo-600">{f.icon}</div>
              <h3 className="font-extrabold text-slate-900">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="plans" className="bg-slate-50 py-20">
        <div className="mx-auto max-w-7xl px-5">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-extrabold text-slate-900">الباقات الشهرية</h2>
            <p className="mt-3 text-slate-500">اختر الباقة المناسبة لحجم مقهاك وابدأ خلال دقائق.</p>
          </div>
          <div className="mt-12 grid gap-6 lg:grid-cols-3">
            {Object.values(PLANS).map((p) => {
              const hot = p.key === "pro";
              return (
                <div key={p.key} className={`relative rounded-3xl p-8 ${hot ? "bg-slate-900 text-white shadow-2xl lg:-translate-y-3" : "border border-slate-200 bg-white"}`}>
                  {hot && <span className="absolute -top-3 right-8 rounded-full bg-indigo-500 px-4 py-1 text-xs font-bold text-white">الأكثر طلبًا</span>}
                  <h3 className="text-lg font-extrabold">{p.name}</h3>
                  <p className={`mt-1 text-sm ${hot ? "text-slate-300" : "text-slate-500"}`}>{p.tagline}</p>
                  <p className="mt-6 text-4xl font-extrabold">
                    {p.priceMonthly} <span className={`text-sm font-semibold ${hot ? "text-slate-400" : "text-slate-500"}`}>ج.م / شهريًا</span>
                  </p>
                  <ul className="mt-6 space-y-3 text-sm">
                    {p.features.map((f) => (
                      <li key={f} className="flex items-start gap-2.5">
                        <Check size={16} className="mt-0.5 shrink-0 text-emerald-400" />
                        <span className={hot ? "text-slate-200" : "text-slate-600"}>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <Link href="/login" className={`mt-8 block rounded-xl py-3 text-center text-sm font-bold ${hot ? "bg-indigo-500 text-white hover:bg-indigo-400" : "bg-slate-900 text-white hover:bg-slate-800"}`}>
                    ابدأ التجربة الآن
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-100 py-8 text-center text-sm text-slate-400">
        © {new Date().getFullYear()} {PLATFORM_NAME} — جميع الحقوق محفوظة
      </footer>
    </div>
  );
}
