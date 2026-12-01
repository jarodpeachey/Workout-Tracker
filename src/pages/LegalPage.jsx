import React from "react";
import { Link } from "react-router-dom";
import { usePageMeta } from "../lib/seo";

// TEMPLATE TEXT — have this reviewed before charging customers. Fill in the
// bracketed values (business name, contact email, state/country).
const CONTACT = "[support@yourdomain.com]";
const COMPANY = "[Your business name]";

const PRIVACY = [
  ["What we collect", "Your email address, the exercises, weights, workouts and schedule you enter, and basic usage needed to run the service. Payments are processed by Stripe; we never see or store your card number."],
  ["How we use it", "Only to provide the app: calculating your workouts, showing your progress, and handling your subscription. We don't sell your data or show ads."],
  ["Where it's stored", "In our database provider (Supabase) and payment processor (Stripe). Both are bound by their own security and privacy commitments."],
  ["Your choices", "Export all your data or permanently delete your account any time from Settings. Deletion removes your data from our database within 30 days of backups rotating."],
  ["Contact", `Questions? Email ${CONTACT}.`],
];

const TERMS = [
  ["The service", `Project 1,000 is provided by ${COMPANY}. It's a training log and calculator — not medical advice. Consult a professional before starting a new program and lift within your ability.`],
  ["Subscriptions", "Paid plans renew automatically until canceled. Cancel any time in Settings; you keep access until the end of the period you paid for. Prices may change with 30 days' notice."],
  ["Your account", "Keep your login secure. You're responsible for activity on your account. Don't misuse the service or try to access other people's data."],
  ["Liability", "The service is provided “as is”. To the extent allowed by law we aren't liable for injuries or indirect damages arising from its use."],
  ["Changes", "We may update these terms; we'll notify you of material changes by email or in the app."],
];

const LegalPage = ({ kind }) => {
  const sections = kind === "privacy" ? PRIVACY : TERMS;
  usePageMeta({ title: kind === "privacy" ? "Privacy Policy" : "Terms of Service", description: kind === "privacy" ? "What Project 1,000 collects, how it is used and how to export or delete your data." : "The terms for using Project 1,000." });
  return (
    <div className="min-h-screen">
      <div className="max-w-2xl mx-auto p-6 py-12">
        <Link to="/" className="text-sm text-primary hover:underline">
          ← Back
        </Link>
        <h1 className="mt-4 mb-2 text-4xl">{kind === "privacy" ? "Privacy Policy" : "Terms of Service"}</h1>
        <p className="text-sm text-gray-dark mb-8">Last updated {new Date(2026, 10, 30).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</p>
        {sections.map(([h, p]) => (
          <section key={h} className="mb-6">
            <h4 className="mb-2">{h}</h4>
            <p className="text-gray-dark">{p}</p>
          </section>
        ))}
      </div>
    </div>
  );
};

export default LegalPage;
