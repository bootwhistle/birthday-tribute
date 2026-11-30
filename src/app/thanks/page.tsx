import { Suspense } from "react";
import { Loading } from "@/components/Loading";
import Link from "next/link";
import { siteConfig } from "@/lib/config";

export const metadata = { title: "Thank you" };

async function ThanksContent({ searchParams }: Pick<PageProps<"/thanks">, "searchParams">) {
  const { name } = await searchParams;
  const first = typeof name === "string" ? name.slice(0, 40) : "";
  const { honoreeName, eventDateLabel } = siteConfig();

  return (
    <main className="mx-auto grid w-full max-w-2xl flex-1 place-items-center px-5 py-20">
      <div className="card w-full p-10 text-center sm:p-14">
        <p className="text-6xl" aria-hidden>
          🎉
        </p>
        <h1 className="mt-6 font-serif text-4xl font-semibold">Thank you{first ? `, ${first}` : ""}!</h1>
        <p className="mt-5 text-xl leading-relaxed text-muted">
          Your wishes are on their way to {honoreeName}
          {eventDateLabel ? ` for ${eventDateLabel}` : ""}. Please keep the surprise a secret!
        </p>
        <Link href="/" className="btn-secondary mt-10">
          Send another message
        </Link>
      </div>
    </main>
  );
}

export default function Page({ searchParams }: PageProps<"/thanks">) {
  return (
    <Suspense fallback={<Loading />}>
      <ThanksContent searchParams={searchParams} />
    </Suspense>
  );
}
