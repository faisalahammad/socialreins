"use client";

import { useState } from "react";
import Link from "next/link";
import { cloudPlans, planPrice, plans, type CloudPlan, type Plan } from "@/lib/pricing";

type Period = "year" | "month";

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-signal-deep">
      <path d="m4.5 10.5 3.4 3.4 7.6-7.8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Price({ text, small = false }: { text: string; small?: boolean }) {
  const [amount, ...rest] = text.split(" ");
  return (
    <p className="flex flex-wrap items-baseline gap-x-2">
      <span className={`font-display font-extrabold tracking-tight ${small ? "text-4xl" : "text-4xl sm:text-[2.6rem]"}`}>{amount}</span>
      {rest.length > 0 && <>{" "}<span className="text-sm font-semibold text-ink-soft">{rest.join(" ")}</span></>}
    </p>
  );
}

function CloudCard({ base, cloud, period }: { base: Plan; cloud: CloudPlan; period: Period }) {
  const price = planPrice(cloud, period);
  const note =
    period === "year"
      ? `Or ${planPrice(cloud, "month")}. A team's first plan starts with a 7-day free trial.`
      : `Or ${planPrice(cloud, "year")}, 2 months free. A team's first plan starts with a 7-day free trial.`;
  return (
    <section aria-labelledby={`plan-${base.name.replace(/ /g, "-")}`} className="flex h-full flex-col gap-6 rounded-3xl border-2 border-ink bg-paper p-6 shadow-[4px_4px_0_var(--color-signal)] sm:p-7">
      <div className="grid gap-3">
        <p className="justify-self-start rounded-full bg-ink/5 px-3 py-1 text-xs font-bold tracking-wide text-ink-soft uppercase">{base.tag}</p>
        <h2 id={`plan-${base.name.replace(/ /g, "-")}`} className="font-display text-2xl font-extrabold tracking-tight">
          {base.name}
        </h2>
        <Price text={price} />
        <p className="text-sm leading-relaxed text-ink-soft">{note}</p>
      </div>
      <ul className="grid gap-2.5 text-[0.95rem] leading-snug">
        {base.points.map((t) => (
          <li key={t} className="flex gap-2.5">
            <CheckIcon />
            <span>{t}</span>
          </li>
        ))}
      </ul>
      <Link href={base.cta.href} className="mt-auto inline-flex w-full items-center justify-center rounded-full bg-ink px-5 py-3 font-bold text-paper transition-colors hover:bg-signal-deep">
        {base.cta.label}
      </Link>
    </section>
  );
}

function SelfHostedCard({ plan }: { plan: Plan }) {
  return (
    <section aria-labelledby={`plan-${plan.name.replace(/ /g, "-")}`} className="grid gap-6 rounded-3xl border border-ink/15 bg-paper p-6 sm:p-8 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:items-center lg:gap-10">
      <div className="grid content-start gap-3">
        <p className="justify-self-start rounded-full bg-ink/5 px-3 py-1 text-xs font-bold tracking-wide text-ink-soft uppercase">{plan.tag}</p>
        <h2 id={`plan-${plan.name.replace(/ /g, "-")}`} className="font-display text-3xl font-extrabold tracking-tight">
          {plan.name}
        </h2>
        <Price text={plan.price} />
        <p className="leading-relaxed text-ink-soft">{plan.note}</p>
        <Link href={plan.cta.href} className="mt-2 inline-flex w-fit items-center justify-center rounded-full border-2 border-ink px-5 py-2.5 font-bold transition-colors hover:bg-ink hover:text-paper">
          {plan.cta.label}
        </Link>
      </div>
      <ul className="grid gap-2.5 text-[0.95rem] leading-snug sm:grid-cols-2">
        {plan.points.map((t) => (
          <li key={t} className="flex gap-2.5">
            <CheckIcon />
            <span>{t}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PricingPlans() {
  const [period, setPeriod] = useState<Period>("year");
  const selfHosted = plans.find((p) => p.name === "Self-hosted")!;
  return (
    <div className="grid gap-6">
      <div className="flex justify-center">
        <fieldset className="inline-flex w-fit items-center gap-1 rounded-full border-2 border-ink bg-paper p-1">
          <legend className="sr-only">Billing period</legend>
          {([
            ["month", "Monthly"],
            ["year", "Yearly (2 months free)"],
          ] as const).map(([value, label]) => (
            <label
              key={value}
              className={`cursor-pointer rounded-full px-4 py-1.5 text-sm font-bold transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-signal ${
                period === value ? "bg-ink text-paper" : "text-ink hover:bg-ink/5"
              }`}
            >
              <input type="radio" name="pricing-period" value={value} checked={period === value} onChange={() => setPeriod(value)} className="sr-only" />
              {label}
            </label>
          ))}
        </fieldset>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {cloudPlans.map((cloud) => {
          const base = plans.find((p) => p.name === cloud.name)!;
          return <CloudCard key={cloud.id} base={base} cloud={cloud} period={period} />;
        })}
      </div>

      <SelfHostedCard plan={selfHosted} />
    </div>
  );
}
