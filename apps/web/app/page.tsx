import { buttonVariants } from "@/components/ui/button";

const foundationChecks = [
  ["Frontend", "Next.js, TypeScript, Tailwind CSS and Shadcn UI"],
  ["API", "Health checks available"],
  ["Realtime", "Socket.IO server configured; no application events yet"],
  ["Database", "Supabase credentials required"],
  ["WhatsApp", "WhatsApp connection is not configured yet."],
];

export default function Home() {
  return (
    <main className="min-h-screen bg-background px-6 py-16 text-foreground">
      <section className="mx-auto flex max-w-3xl flex-col gap-8">
        <div className="space-y-3">
          <p className="text-sm font-medium uppercase tracking-[0.2em] text-muted-foreground">
            Foundation
          </p>
          <h1 className="text-4xl font-semibold tracking-tight">
            WhatsApp CRM
          </h1>
          <p className="max-w-2xl text-lg text-muted-foreground">
            Shared inbox, CRM and team collaboration foundation. Application
            features are implemented incrementally.
          </p>
        </div>

        <dl className="grid gap-4 rounded-xl border border-border bg-card p-6 text-sm sm:grid-cols-2">
          {foundationChecks.map(([label, value]) => (
            <div key={label} className="space-y-1">
              <dt className="font-medium">{label}</dt>
              <dd className="text-muted-foreground">{value}</dd>
            </div>
          ))}
        </dl>

        <div>
          <a
            className={buttonVariants()}
            href="https://github.com/mhd-afrij/Whatsapp_CRM#readme"
          >
            Repository setup
          </a>
        </div>
      </section>
    </main>
  );
}
