import AdminGuard from "../../components/AdminGuard";
import AdminShell from "../../components/admin/AdminShell";

export const metadata = { title: "Sasto Bazaar Admin" };

// Separate from the shop layout: no storefront navbar/footer here.
export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <AdminGuard>
      <AdminShell>{children}</AdminShell>
    </AdminGuard>
  );
}
