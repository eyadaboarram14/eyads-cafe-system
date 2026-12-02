"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { PLANS, PLATFORM_NAME, type PlanKey } from "@/lib/plans";

type Cafe = {
  id: string;
  name: string;
  slug: string;
  plan: PlanKey;
  currency: string;
};

type EmployeeRole = "كاشير" | "باريستا" | "مشرف" | "عامل";

type Employee = {
  id: string;
  full_name: string;
  phone: string | null;
  role: EmployeeRole;
  base_salary: number;
  is_active: boolean;
};

type PayrollRecord = {
  id: string;
  employee_id: string;
  month_label: string;
  base_salary: number;
  bonuses: number;
  deductions: number;
  net_salary: number;
  status: "pending" | "paid";
  notes: string | null;
  employees?: { full_name: string; role: string } | null;
};

function PayrollContent() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ?? "";

  const [cafe, setCafe] = useState<Cafe | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [records, setRecords] = useState<PayrollRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // إضافة موظف جديد
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<EmployeeRole>("باريستا");
  const [baseSalary, setBaseSalary] = useState("");
  const [savingEmp, setSavingEmp] = useState(false);

  // إصدار راتب شهري
  const [selectedEmpId, setSelectedEmpId] = useState("");
  const [monthLabel, setMonthLabel] = useState("");
  const [bonuses, setBonuses] = useState("0");
  const [deductions, setDeductions] = useState("0");
  const [payNotes, setPayNotes] = useState("");
  const [savingPay, setSavingPay] = useState(false);

  const reloadData = useCallback(async (cafeId: string) => {
    const [empRes, payRes] = await Promise.all([
      supabase
        .from("employees")
        .select("*")
        .eq("cafe_id", cafeId)
        .order("full_name", { ascending: true }),
      supabase
        .from("payroll_records")
        .select("*, employees(full_name, role)")
        .eq("cafe_id", cafeId)
        .order("created_at", { ascending: false })
        .limit(40),
    ]);

    if (!empRes.error && empRes.data) {
      const emps = empRes.data as Employee[];
      setEmployees(emps);
      if (emps.length > 0) {
        setSelectedEmpId((prev) => prev || emps[0].id);
      }
    }
    if (!payRes.error && payRes.data) {
      setRecords(payRes.data as PayrollRecord[]);
    }
  }, []);

  useEffect(() => {
    if (!slug) return;
    let active = true;

    async function init() {
      const currentMonth = new Date().toISOString().slice(0, 7);

      const { data: cafeData, error: cafeError } = await supabase
        .from("cafes")
        .select("id, name, slug, plan, currency")
        .eq("slug", slug)
        .maybeSingle();

      if (!active) return;

      if (cafeError || !cafeData) {
        setErrorMsg("لم يتم العثور على المقهى.");
        setLoading(false);
        return;
      }

      const typedCafe = cafeData as Cafe;
      setCafe(typedCafe);
      setMonthLabel(currentMonth);

      if (PLANS[typedCafe.plan].allowLoyaltyAndPayroll) {
        await reloadData(typedCafe.id);
      }
      if (active) setLoading(false);
    }

    void init();

    return () => {
      active = false;
    };
  }, [slug, reloadData]);

  async function handleAddEmployee(e: React.FormEvent) {
    e.preventDefault();
    if (!cafe || !fullName.trim()) return;

    setSavingEmp(true);
    const { error } = await supabase.from("employees").insert({
      cafe_id: cafe.id,
      full_name: fullName.trim(),
      phone: phone.trim() || null,
      role,
      base_salary: Number(baseSalary || 0),
    });
    setSavingEmp(false);

    if (error) {
      alert(`تعذّر إضافة الموظف: ${error.message}`);
      return;
    }

    setFullName("");
    setPhone("");
    setBaseSalary("");
    await reloadData(cafe.id);
  }

  const selectedEmployee = employees.find((e) => e.id === selectedEmpId);
  const previewNet = selectedEmployee
    ? Math.max(
        0,
        Number(selectedEmployee.base_salary) +
          Number(bonuses || 0) -
          Number(deductions || 0)
      )
    : 0;

  async function handleCreatePayroll(e: React.FormEvent) {
    e.preventDefault();
    if (!cafe || !selectedEmployee) return;

    setSavingPay(true);
    const { error } = await supabase.from("payroll_records").insert({
      cafe_id: cafe.id,
      employee_id: selectedEmployee.id,
      month_label: monthLabel || new Date().toISOString().slice(0, 7),
      base_salary: Number(selectedEmployee.base_salary),
      bonuses: Number(bonuses || 0),
      deductions: Number(deductions || 0),
      net_salary: previewNet,
      status: "pending",
      notes: payNotes.trim() || null,
    });
    setSavingPay(false);

    if (error) {
      alert(`تعذّر تسجيل الراتب: ${error.message}`);
      return;
    }

    setBonuses("0");
    setDeductions("0");
    setPayNotes("");
    await reloadData(cafe.id);
  }

  async function togglePayrollStatus(rec: PayrollRecord) {
    if (!cafe) return;
    const nextStatus = rec.status === "paid" ? "pending" : "paid";
    const { error } = await supabase
      .from("payroll_records")
      .update({ status: nextStatus })
      .eq("id", rec.id);

    if (!error) {
      await reloadData(cafe.id);
    }
  }

  const totalPending = useMemo(
    () =>
      records
        .filter((r) => r.status === "pending")
        .reduce((s, r) => s + Number(r.net_salary), 0),
    [records]
  );

  const totalPaid = useMemo(
    () =>
      records
        .filter((r) => r.status === "paid")
        .reduce((s, r) => s + Number(r.net_salary), 0),
    [records]
  );

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-600">
        جاري تحميل شاشة الموظفين والرواتب...
      </main>
    );
  }

  if (errorMsg || !cafe) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-100 p-6">
        <div className="bg-white p-6 rounded-2xl border border-red-200 text-red-700">
          {errorMsg ?? "حدث خطأ غير متوقع."}
        </div>
      </main>
    );
  }

  if (!PLANS[cafe.plan].allowLoyaltyAndPayroll) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-100 p-6">
        <div className="bg-white p-8 rounded-3xl border border-amber-300 text-center max-w-md space-y-3">
          <h1 className="text-2xl font-bold">🔒 ميزة الموظفين والرواتب</h1>
          <p className="text-sm text-slate-600">
            هذه الميزة متاحة في <strong>الباقة المتكاملة (VIP)</strong>. باقتك الحالية هي:{" "}
            <strong>{PLANS[cafe.plan].name}</strong>.
          </p>
          <Link
            href={`/owner/${cafe.slug}`}
            className="inline-block px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold"
          >
            العودة للوحة الأونر
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100 text-slate-900 pb-14">
      <header className="bg-slate-900 text-white px-4 sm:px-6 py-4 shadow">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold">
              👥 الموظفون والرواتب: {cafe.name}
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              حساب الرواتب الشهرية، المكافآت، والخصومات — {PLATFORM_NAME}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/owner/${cafe.slug}`}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 border border-white/15"
            >
              👑 المنيو و QR
            </Link>
            <Link
              href={`/owner/${cafe.slug}/inventory`}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 border border-white/15"
            >
              📦 المخزون
            </Link>
            <Link
              href={`/owner/${cafe.slug}/loyalty`}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-400 text-slate-950"
            >
              🎁 الولاء و VIP
            </Link>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 mt-6 space-y-6">
        <section className="grid grid-cols-3 gap-3">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500">عدد الموظفين</p>
            <p className="text-2xl font-bold mt-0.5">{employees.length}</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500">رواتب قيد الصرف</p>
            <p className="text-xl sm:text-2xl font-bold text-amber-600 mt-0.5">
              {totalPending} <span className="text-xs">{cafe.currency}</span>
            </p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500">رواتب تم صرفها</p>
            <p className="text-xl sm:text-2xl font-bold text-emerald-700 mt-0.5">
              {totalPaid} <span className="text-xs">{cafe.currency}</span>
            </p>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* العمود الأيمن: إضافة موظف + إصدار راتب */}
          <div className="lg:col-span-5 space-y-5">
            <form
              onSubmit={(e) => void handleCreatePayroll(e)}
              className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm space-y-3"
            >
              <h2 className="font-bold text-lg">💵 إعداد وصرف راتب شهري</h2>

              <select
                value={selectedEmpId}
                onChange={(e) => setSelectedEmpId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.full_name} ({emp.role}) — الأساسي: {emp.base_salary}{" "}
                    {cafe.currency}
                  </option>
                ))}
              </select>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  الشهر
                </label>
                <input
                  type="month"
                  value={monthLabel}
                  onChange={(e) => setMonthLabel(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    مكافآت / إضافي
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={bonuses}
                    onChange={(e) => setBonuses(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    خصومات
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={deductions}
                    onChange={(e) => setDeductions(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <input
                type="text"
                placeholder="ملاحظة (مثال: حافز مبيعات أو تأخير)"
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />

              <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl flex justify-between items-center text-sm">
                <span className="font-bold text-emerald-900">صافي الراتب:</span>
                <span className="font-bold text-lg text-emerald-700">
                  {previewNet} {cafe.currency}
                </span>
              </div>

              <button
                type="submit"
                disabled={savingPay || !selectedEmployee}
                className="w-full py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm"
              >
                {savingPay ? "جاري الحفظ..." : "تسجيل كشف الراتب"}
              </button>
            </form>

            <form
              onSubmit={(e) => void handleAddEmployee(e)}
              className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm space-y-3"
            >
              <h2 className="font-bold text-base">➕ إضافة موظف جديد</h2>
              <input
                type="text"
                required
                placeholder="الاسم الكامل"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as EmployeeRole)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                >
                  <option value="باريستا">باريستا</option>
                  <option value="كاشير">كاشير</option>
                  <option value="مشرف">مشرف</option>
                  <option value="عامل">عامل</option>
                </select>
                <input
                  type="number"
                  required
                  min="0"
                  placeholder={`الراتب (${cafe.currency})`}
                  value={baseSalary}
                  onChange={(e) => setBaseSalary(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <input
                type="tel"
                placeholder="رقم الجوال (اختياري)"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
              <button
                type="submit"
                disabled={savingEmp}
                className="w-full py-2.5 rounded-2xl bg-slate-900 text-white font-bold text-sm"
              >
                {savingEmp ? "جاري الإضافة..." : "حفظ الموظف"}
              </button>
            </form>
          </div>

          {/* العمود الأيسر: سجلات الرواتب + قائمة الموظفين */}
          <div className="lg:col-span-7 space-y-5">
            <section className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm space-y-3">
              <h2 className="font-bold text-lg">كشوفات الرواتب المسجلة</h2>
              {records.length === 0 ? (
                <p className="text-sm text-slate-500">
                  لم تصدر كشوفات رواتب بعد — أصدر أول راتب من النموذج المجاور.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {records.map((rec) => (
                    <div
                      key={rec.id}
                      className="py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-bold text-sm">
                          {rec.employees?.full_name ?? "موظف"}{" "}
                          <span className="text-xs font-normal text-slate-500">
                            ({rec.employees?.role}) — شهر {rec.month_label}
                          </span>
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          أساسي: {rec.base_salary} | مكافآت: +{rec.bonuses} |
                          خصومات: -{rec.deductions} | الصافي:{" "}
                          <strong className="text-slate-900">
                            {rec.net_salary} {cafe.currency}
                          </strong>
                        </p>
                        {rec.notes && (
                          <p className="text-xs text-slate-400">{rec.notes}</p>
                        )}
                      </div>

                      <button
                        onClick={() => void togglePayrollStatus(rec)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border ${
                          rec.status === "paid"
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                            : "bg-amber-50 text-amber-800 border-amber-200"
                        }`}
                      >
                        {rec.status === "paid"
                          ? "✅ تم الصرف"
                          : "⏳ اضغط لتأكيد الصرف"}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm space-y-2">
              <h2 className="font-bold text-base">فريق العمل الحالي</h2>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {employees.map((emp) => (
                  <div
                    key={emp.id}
                    className="p-3 rounded-2xl bg-slate-50 border border-slate-200"
                  >
                    <p className="font-bold text-sm">{emp.full_name}</p>
                    <p className="text-xs text-slate-500">
                      {emp.role} — الراتب الأساسي: {emp.base_salary}{" "}
                      {cafe.currency}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function PayrollPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-600">
          جاري تحميل الرواتب...
        </main>
      }
    >
      <PayrollContent />
    </Suspense>
  );
}