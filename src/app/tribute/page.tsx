import { Suspense } from "react";
import { Loading } from "@/components/Loading";
import { isAdmin } from "@/lib/auth";
import { siteConfig } from "@/lib/config";
import { listForTribute, type TributeMessage } from "@/lib/messages";

export const metadata = { title: "Tribute" };

function TributeCard({ m }: { m: TributeMessage }) {
  return (
    <article className="card mb-6 break-inside-avoid overflow-hidden">
      {m.mediaUrl && m.mediaKind === "video" && (
        <video
          src={m.mediaUrl}
          controls
          playsInline
          preload="metadata"
          className="max-h-[32rem] w-full bg-black"
          aria-label={`Video message from ${m.name}`}
        />
      )}
      <div className="p-6">
        {m.mediaUrl && m.mediaKind === "audio" && (
          <div className="mb-4 rounded-2xl bg-gold-soft p-4">
            <p className="mb-2 text-sm font-semibold text-gold-deep">🎙️ Voice message</p>
            <audio src={m.mediaUrl} controls preload="metadata" className="w-full" />
          </div>
        )}
        {m.body && (
          <blockquote className="whitespace-pre-line font-serif text-xl leading-relaxed">{m.body}</blockquote>
        )}
        <p className="mt-4 font-semibold">
          {m.name}
          {m.relationship && <span className="font-normal text-muted"> · {m.relationship}</span>}
        </p>
      </div>
    </article>
  );
}

async function TributeContent({ searchParams }: Pick<PageProps<"/tribute">, "searchParams">) {
  const { key } = await searchParams;
  const tributeKey = process.env.TRIBUTE_KEY;
  const { honoreeName, eventDateLabel } = siteConfig();

  if (tributeKey && key !== tributeKey && !(await isAdmin())) {
    return (
      <main className="mx-auto grid w-full max-w-xl flex-1 place-items-center px-5 py-20 text-center">
        <div>
          <p className="text-6xl" aria-hidden>🎁</p>
          <h1 className="mt-6 font-serif text-4xl">It&apos;s still a surprise</h1>
          <p className="mt-4 text-xl text-muted">
            The tribute page opens on the big day{eventDateLabel ? `, ${eventDateLabel}` : ""}.
          </p>
        </div>
      </main>
    );
  }

  const items = await listForTribute();

  return (
    <main className="mx-auto w-full max-w-6xl px-5 pb-24 pt-14 sm:pt-20">
      <header className="mb-14 text-center">
        <p className="font-serif text-8xl leading-none text-gold" aria-hidden>80</p>
        <h1 className="mt-3 font-serif text-4xl font-semibold text-balance sm:text-6xl">
          Happy Birthday, {honoreeName}!
        </h1>
        <p className="mt-5 text-xl text-muted">
          {items.length > 0
            ? `${items.length} ${items.length === 1 ? "message" : "messages"} from the people who love you`
            : "Messages will appear here soon."}
        </p>
      </header>

      <div className="columns-1 gap-6 md:columns-2 lg:columns-3">
        {items.map((m) => (
          <TributeCard key={m.id} m={m} />
        ))}
      </div>
    </main>
  );
}

export default function Page({ searchParams }: PageProps<"/tribute">) {
  return (
    <Suspense fallback={<Loading />}>
      <TributeContent searchParams={searchParams} />
    </Suspense>
  );
}
