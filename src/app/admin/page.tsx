import { Suspense } from "react";
import { Loading } from "@/components/Loading";
import { redirect } from "next/navigation";
import { AdminDashboard } from "@/components/AdminDashboard";
import { isAdmin } from "@/lib/auth";
import { listForAdmin } from "@/lib/messages";

async function AdminContent() {
  if (!(await isAdmin())) redirect("/admin/login");
  const items = await listForAdmin();
  return <AdminDashboard initialItems={items} tributeKey={process.env.TRIBUTE_KEY || null} />;
}

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <AdminContent />
    </Suspense>
  );
}
