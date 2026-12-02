"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Badge, Button, Card, Empty, FeatureGate, Field, Input, Modal, PageHeader, Select, Spinner, StatCard, Table, Tabs, Td, toast, useCafe } from "@/components/ui";
import { money, rapi, useApi } from "@/lib/client";

type Emp = { id: string; fullName: string; phone: string | null; role: string; baseSalary: number; isActive: boolean };
type Pay = { id: string; employeeId: string; monthLabel: string; baseSalary: number; bonuses: number; deductions: number; netSalary: number; status: string; notes: string | null };
const ROLES = ["كاشير", "باريستا", "مشرف", "عامل", "مدير"];

export default function StaffPage() {
  return (
    <FeatureGate feature="payroll" title="الموظفون والرواتب">
      <Content />
    </FeatureGate>
  );
}

function monthLabel() {
  return new Date().toLocaleDateString("ar-EG-u-nu-latn", { month: "long", year: "numeric" });
}

function Content() {
  const cafe = useCafe();
  const slug = cafe.slug;
  const emps = useApi<{ rows: Emp[] }>(`/api/c/${slug}/r/employees`);
  const pays = useApi<{ rows: Pay[] }>(`/api/c/${slug}/r/payroll`);
  const [tab, setTab] = useState<"payroll" | "employees">("payroll");
  const [form, setForm] = useState<{ id?: string; fullName: string; phone: string; role: string; baseSalary: string; isActive: boolean } | null>(null);
  const [edit, setEdit] = useState<Pay | null>(null);

  if (emps.loading || pays.loading) return <Spinner />;
  const eRows = emps.data?.rows ?? [];
  const pRows = pays.data?.rows ?? [];
  const name = (id: string) => eRows.find((e) => e.id === id)?.fullName ?? "—";
  const pending = pRows.filter((p) => p.status === "pending").reduce((a, p) => a + p.netSalary, 0);
  const label = monthLabel();

  async function saveEmp() {
    if (!form) return;
    try {
      const body = { fullName: form.fullName, phone: form.phone, role: form.role, baseSalary: Number(form.baseSalary) || 0, isActive: form.isActive };
      if (form.id) await rapi(slug, "employees").update({ id: form.id, ...body });
      else await rapi(slug, "employees").create(body);
      setForm(null);
      void emps.reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "فشل", "err");
    }
  }
  async function delEmp(e: Emp) {
    if (!confirm(`حذف الموظف "${e.fullName}" وسجل رواتبه؟`)) return;
    await rapi(slug, "employees").remove(e.id).catch(() => undefined);
    void emps.reload();
    void pays.reload();
  }
  async function generate() {
    const active = eRows.filter((e) => e.isActive && !pRows.some((p) => p.employeeId === e.id && p.monthLabel === label));
    if (!active.length) return toast("تم توليد رواتب هذا الشهر مسبقًا أو لا يوجد موظفون نشطون", "err");
    for (const e of active) await rapi(slug, "payroll").create({ employeeId: e.id, monthLabel: label, baseSalary: e.baseSalary, bonuses: 0, deductions: 0 });
    toast(`تم توليد ${active.length} سجل راتب`);
    void pays.reload();
  }
  async function markPaid(p: Pay) {
    await rapi(slug, "payroll").update({ id: p.id, status: "paid" });
    void pays.reload();
  }
  async function savePay() {
    if (!edit) return;
    await rapi(slug, "payroll").update({ id: edit.id, bonuses: edit.bonuses, deductions: edit.deductions, notes: edit.notes ?? "" }).catch((e: Error) => toast(e.message, "err"));
    setEdit(null);
    void pays.reload();
  }

  return (
    <div>
      <PageHeader title="الموظفون والرواتب" subtitle="الرواتب المصروفة تدخل تلقائيًا في تقرير الأرباح والخسائر" actions={<><Button variant="secondary" onClick={() => void generate()}>توليد رواتب {label}</Button><Button onClick={() => setForm({ fullName: "", phone: "", role: ROLES[0], baseSalary: "", isActive: true })}><Plus size={16} /> موظف</Button></>} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="الموظفون النشطون" value={eRows.filter((e) => e.isActive).length} />
        <StatCard label="إجمالي الرواتب الأساسية" value={`${money(eRows.filter((e) => e.isActive).reduce((a, e) => a + e.baseSalary, 0))} ${cafe.currency}`} tone="sky" />
        <StatCard label="رواتب بانتظار الصرف" value={`${money(pending)} ${cafe.currency}`} tone="amber" />
      </div>
      <div className="mb-4"><Tabs value={tab} onChange={setTab} items={[{ key: "payroll", label: "كشف الرواتب" }, { key: "employees", label: "الموظفون", count: eRows.length }]} /></div>

      {tab === "payroll" ? (
        <Card>
          <Table head={["الموظف", "الشهر", "الأساسي", "مكافآت", "خصومات", "الصافي", "الحالة", ""]}>
            {pRows.map((p) => (
              <tr key={p.id}>
                <Td className="font-bold">{name(p.employeeId)}</Td>
                <Td className="text-xs">{p.monthLabel}</Td>
                <Td>{money(p.baseSalary)}</Td>
                <Td className="text-emerald-600">{money(p.bonuses)}</Td>
                <Td className="text-rose-600">{money(p.deductions)}</Td>
                <Td className="font-extrabold">{money(p.netSalary)}</Td>
                <Td><Badge tone={p.status === "paid" ? "green" : "amber"}>{p.status === "paid" ? "مصروف" : "معلّق"}</Badge></Td>
                <Td>
                  <div className="flex gap-1">
                    {p.status === "pending" && <Button size="sm" variant="success" onClick={() => void markPaid(p)}>صرف</Button>}
                    {p.status === "pending" && <button onClick={() => setEdit(p)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Pencil size={15} /></button>}
                  </div>
                </Td>
              </tr>
            ))}
          </Table>
          {pRows.length === 0 && <Empty text="لا توجد سجلات رواتب — اضغط توليد رواتب الشهر" />}
        </Card>
      ) : (
        <Card>
          <Table head={["الموظف", "الوظيفة", "الهاتف", "الراتب", "الحالة", ""]}>
            {eRows.map((e) => (
              <tr key={e.id}>
                <Td className="font-bold">{e.fullName}</Td>
                <Td>{e.role}</Td>
                <Td dir="ltr" className="text-right">{e.phone ?? "—"}</Td>
                <Td>{money(e.baseSalary)}</Td>
                <Td><Badge tone={e.isActive ? "green" : "slate"}>{e.isActive ? "نشط" : "متوقف"}</Badge></Td>
                <Td>
                  <div className="flex gap-1">
                    <button onClick={() => setForm({ id: e.id, fullName: e.fullName, phone: e.phone ?? "", role: e.role, baseSalary: String(e.baseSalary), isActive: e.isActive })} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Pencil size={15} /></button>
                    <button onClick={() => void delEmp(e)} className="rounded-lg p-2 text-rose-500 hover:bg-rose-50"><Trash2 size={15} /></button>
                  </div>
                </Td>
              </tr>
            ))}
          </Table>
          {eRows.length === 0 && <Empty text="لا يوجد موظفون" />}
        </Card>
      )}

      <Modal open={Boolean(form)} onClose={() => setForm(null)} title={form?.id ? "تعديل موظف" : "موظف جديد"} footer={<Button onClick={() => void saveEmp()}>حفظ</Button>}>
        {form && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="الاسم"><Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
            <Field label="الوظيفة"><Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>{ROLES.map((r) => <option key={r}>{r}</option>)}</Select></Field>
            <Field label="الهاتف"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} dir="ltr" className="text-left" /></Field>
            <Field label={`الراتب الأساسي (${cafe.currency})`}><Input type="number" value={form.baseSalary} onChange={(e) => setForm({ ...form, baseSalary: e.target.value })} /></Field>
            <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> موظف نشط</label>
          </div>
        )}
      </Modal>
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title={`تعديل راتب — ${edit ? name(edit.employeeId) : ""}`} footer={<Button onClick={() => void savePay()}>حفظ</Button>}>
        {edit && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="مكافآت"><Input type="number" value={edit.bonuses} onChange={(e) => setEdit({ ...edit, bonuses: Number(e.target.value) })} /></Field>
            <Field label="خصومات"><Input type="number" value={edit.deductions} onChange={(e) => setEdit({ ...edit, deductions: Number(e.target.value) })} /></Field>
            <Field label="ملاحظات" className="sm:col-span-2"><Input value={edit.notes ?? ""} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
