import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/components/Loading";
import { connection } from "next/server";
import { MessageForm } from "@/components/MessageForm";
import { siteConfig } from "@/lib/config";
import { HERO_PHOTO, getSetting, heroPhotoUrl } from "@/lib/settings";

async function HomeContent() {
  await connection(); // read env per request, so closing submissions needs no rebuild
  const config = siteConfig();
  const { honoreeName, eventDateLabel, submitBy } = config;
  // A missing photo (or a database hiccup) should never take the form down.
  const photoUrl = heroPhotoUrl(await getSetting(HERO_PHOTO).catch(() => null));

  return (
    <main className="mx-auto w-full max-w-3xl px-5 pb-20 pt-12 sm:pt-20">
      <header className="mb-12 text-center">
        <p className="font-serif text-[7rem] leading-none text-gold sm:text-[9rem]" aria-hidden>
          80
        </p>
        {photoUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- served from our own redirect to storage
          <img
            src={photoUrl}
            alt={honoreeName}
            className="mx-auto mt-4 size-52 rounded-full border-4 border-gold object-cover shadow-lg sm:size-64"
          />
        )}
        <h1 className="mt-2 font-serif text-4xl font-semibold text-balance sm:text-5xl">
          Help us celebrate {honoreeName}&apos;s 80th birthday
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-xl leading-relaxed text-muted text-pretty">
          Leave a message, record a short video or voice note, or upload one you&apos;ve made.
          We&apos;ll gather them all into a surprise for {honoreeName}
          {eventDateLabel ? ` on ${eventDateLabel}` : ""}.
        </p>
        {submitBy && (
          <p className="mt-6 inline-block rounded-full bg-gold-soft px-5 py-2 font-semibold text-gold-deep">
            Please send yours by {submitBy}
          </p>
        )}
      </header>

      {config.submissionsOpen ? (
        <>
          <ol className="mb-8 grid gap-3 text-center sm:grid-cols-3">
            {["Tell us who you are", "Write, record or upload", "Press send. That's it!"].map((step, i) => (
              <li key={step} className="rounded-2xl bg-card/60 px-4 py-3">
                <span className="mr-2 font-serif text-2xl text-gold">{i + 1}</span>
                {step}
              </li>
            ))}
          </ol>
          <MessageForm
            config={{
              honoreeName,
              maxUploadMb: config.maxUploadMb,
              maxRecordSeconds: config.maxRecordSeconds,
            }}
          />
        </>
      ) : (
        <div className="card p-10 text-center">
          <h2 className="font-serif text-3xl">Messages are now closed</h2>
          <p className="mt-4 text-lg text-muted">Thank you to everyone who sent their wishes!</p>
        </div>
      )}

      <footer className="mt-16 text-center text-sm text-muted">
        Messages are reviewed by the family before anything is shared.
        <br />
        Having trouble?{" "}
        <Link href="/help" className="underline">Let us know</Link>
      </footer>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <HomeContent />
    </Suspense>
  );
}
