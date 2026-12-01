import { Suspense } from "react";
import { Loading } from "@/components/Loading";
import { redirect } from "next/navigation";
import { AdminDashboard } from "@/components/AdminDashboard";
import { isAdmin } from "@/lib/auth";
import { listHelpRequests } from "@/lib/help";
import { siteConfig } from "@/lib/config";
import { listForAdmin } from "@/lib/messages";
import { HERO_PHOTO, getSetting, heroPhotoUrl } from "@/lib/settings";

async function AdminContent() {
  if (!(await isAdmin())) redirect("/admin/login");
  const [items, help, photoKey] = await Promise.all([listForAdmin(), listHelpRequests(), getSetting(HERO_PHOTO)]);
  return (
    <AdminDashboard
      initialItems={items}
      initialHelp={help}
      photoUrl={heroPhotoUrl(photoKey)}
      honoreeName={siteConfig().honoreeName}
      tributeKey={process.env.TRIBUTE_KEY || null}
    />
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <AdminContent />
    </Suspense>
  );
}
