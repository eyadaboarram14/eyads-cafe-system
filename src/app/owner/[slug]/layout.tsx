import StaffGuard from "@/components/StaffGuard";

export default function OwnerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <StaffGuard requiredRole="owner">{children}</StaffGuard>;
}