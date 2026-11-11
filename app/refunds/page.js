import LegalPage from "../../components/LegalPage.js";
import { SITE } from "../../lib/site.js";

export const metadata = { title: "Refund policy", alternates: { canonical: "/refunds" } };

export default function Refunds() {
  return (
    <LegalPage title="Refund and cancellation policy">
      <p>
        {SITE.name} sells digital credits that are used to write astrology readings and answer follow-up questions. A credit is used
        and a reading is written within moments of your request, so <strong>all sales are final and we do not offer refunds</strong> for
        credits that were bought and delivered to your account.
      </p>

      <h2>What this covers</h2>
      <ul>
        <li>Credits you bought and chose not to use, or no longer want.</li>
        <li>Readings or answers you were not happy with, or did not find accurate. Astrology is interpretive and we cannot promise outcomes.</li>
        <li>Mistakes in birth details you typed. Check the date, time and place before you ask for a reading.</li>
      </ul>

      <h2>When we will put things right</h2>
      <p>We will fix the problem, or refund you if we cannot fix it, in these cases:</p>
      <ul>
        <li>Money was taken from your account but the credits did not appear.</li>
        <li>You were charged more than once for the same purchase.</li>
        <li>A credit was used but the reading or answer failed to be delivered because of an error on our side.</li>
      </ul>
      <p>
        Write to <a href={`mailto:${SITE.email}`}>{SITE.email}</a> within 7 days, with the email address you signed in with and the
        date and amount of the payment. We reply within 7 days. An approved refund goes back to the original payment method and
        usually reaches your account in 5 to 7 working days, depending on your bank.
      </p>

      <h2>Cancellation</h2>
      <p>
        There are no subscriptions or recurring charges. You pay only when you choose to buy credits, so there is nothing to cancel.
        You can stop using the service at any time and ask us to delete your account (see the privacy policy).
      </p>

      <h2>Contact</h2>
      <p>{SITE.owner}, {SITE.name}. Email: <a href={`mailto:${SITE.email}`}>{SITE.email}</a></p>
    </LegalPage>
  );
}
