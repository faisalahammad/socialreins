"use client";

import { useState } from "react";
import Link from "next/link";
import { cloudPlans, planPrice, plans, type Plan } from "@/lib/pricing";

type Period = "year" | "month";

function PlanCard({ plan, period }: { plan: Plan & { id?: string }; period?: Period }) {
  const cloud = plan.id ? cloudPlans.find((c) => c.id === plan.id) : undefined;
  const price = cloud && period ? planPrice(cloud, period) : plan.price;
  const note =
    cloud && period
      ? period === "year"
        ? `Or ${planPrice(cloud, "month")}. A team's first plan starts with a 7-day free trial.`
        : `Or ${planPrice(cloud, "year")}, 2 months free. A team's first plan starts with a 7-day free trial.`
      : plan.note;
  return (
    <section aria-labelledby={`plan-${plan.name.replace(/ /g, "-")}`} className={`grid content-start gap-5 rounded-3xl bg-paper p-6 ${plan.name === "Self-hosted" ? "border border-ink/10" : "border-2 border-ink"}`}>
      <div className="grid gap-1">
        <p className="justify-self-start rounded-full bg-canvas px-2.5 py-0.5 text-xs font-bold text-signal-deep">{plan.tag}</p>
        <h2 id={`plan-${plan.name.replace(/ /g, "-")}`} className="font-display text-xl font-extrabold">
          {plan.name}
        </h2>
        <p className="font-display text-3xl font-extrabold tracking-tight">{price}</p>
        <p className="text-ink-soft">{note}</p>
      </div>
      <ul className="grid list-disc gap-2 pl-5 leading-snug">
        {plan.points.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      {plan.cta.external ? (
        <a href={plan.cta.href} target="_blank" rel="noopener noreferrer" className="justify-self-start rounded-full border-2 border-ink px-5 py-2.5 font-bold hover:bg-ink hover:text-paper">
          {plan.cta.label}
        </a>
      ) : (
        <Link href={plan.cta.href} className="justify-self-start rounded-full bg-ink px-5 py-2.5 font-bold text-paper hover:bg-signal-deep">
          {plan.cta.label}
        </Link>
      )}
    </section>
  );
}

export function PricingPlans() {
  const [period, setPeriod] = useState<Period>("year");
  return (
    <div className="grid gap-5">
      <div className="flex justify-center">
        <fieldset className="inline-flex w-fit items-center gap-1 rounded-full border-2 border-ink bg-paper p-1">
          <legend className="sr-only">Billing period</legend>
          {([
            ["year", "Yearly (2 months free)"],
            ["month", "Monthly"],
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
        {plans.map((p) => {
          const cloud = cloudPlans.find((c) => c.name === p.name);
          return <PlanCard key={p.name} plan={cloud ? { ...p, id: cloud.id } : p} period={cloud ? period : undefined} />;
        })}
      </div>
    </div>
  );
}
