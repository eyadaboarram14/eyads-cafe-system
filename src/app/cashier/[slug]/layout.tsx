import StaffGuard from "@/components/StaffGuard";

export default function CashierLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <StaffGuard requiredRole="cashier">{children}</StaffGuard>;
}