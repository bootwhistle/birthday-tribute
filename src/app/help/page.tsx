import { HelpForm } from "@/components/HelpForm";

export const metadata = { title: "Having trouble?" };

export default function Page() {
  return (
    <main className="mx-auto w-full max-w-2xl px-5 pb-20 pt-12 sm:pt-20">
      <header className="mb-10 text-center">
        <h1 className="font-serif text-4xl font-semibold">Having trouble?</h1>
        <p className="mx-auto mt-4 max-w-xl text-xl leading-relaxed text-muted">
          Sorry about that! Tell us what happened and the family will sort it out.
        </p>
      </header>
      <HelpForm />
    </main>
  );
}
