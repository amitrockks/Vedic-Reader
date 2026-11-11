import LegalPage from "../../components/LegalPage.js";
import { SITE } from "../../lib/site.js";

export const metadata = { title: "Privacy policy", alternates: { canonical: "/privacy" } };

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy">
      <p>
        This policy explains what {SITE.name}, run by {SITE.owner} (India), collects when you use the service, why, and who else
        handles it. Questions: <a href={`mailto:${SITE.email}`}>{SITE.email}</a>.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Account:</strong> your email address and, if you sign in with Google, your name. We never receive your Google password.</li>
        <li><strong>Birth details:</strong> date, time and place of birth that you type in, and the charts calculated from them.</li>
        <li><strong>Readings and questions:</strong> the readings written for you and any follow-up questions and answers, saved to your account so you can open them again.</li>
        <li><strong>Purchases:</strong> what you bought, the amount, and Razorpay's payment reference. Your card, UPI or bank details go to Razorpay and are not stored by us.</li>
        <li><strong>Technical data:</strong> a sign-in cookie, and standard server logs (such as IP address and time of a request) kept by our hosting provider for security and troubleshooting.</li>
      </ul>
      <p>We do not use advertising or analytics trackers, and we do not sell your data.</p>

      <h2>Why we use it</h2>
      <ul>
        <li>To calculate your charts, write your reading and answer your questions.</li>
        <li>To keep you signed in, save your readings and manage your credits.</li>
        <li>To process payments, prevent misuse, and reply to your messages.</li>
      </ul>

      <h2>Who else handles it</h2>
      <p>To run the service we rely on these providers, who process data on our behalf:</p>
      <ul>
        <li><strong>Google:</strong> sign-in, and the Gemini AI model. Your birth details, chart data and questions are sent to the AI model to write your reading. We do not send your email address to it.</li>
        <li><strong>Render:</strong> hosting and the database where accounts, readings and credits are stored.</li>
        <li><strong>Razorpay:</strong> payment processing.</li>
        <li><strong>An email provider:</strong> to send sign-in links, if you choose email sign-in.</li>
      </ul>
      <p>These providers may process data outside India. We may also disclose information if the law requires it.</p>

      <h2>How long we keep it</h2>
      <p>
        Saved readings stay in your account until you delete them (use Delete in My readings). Account and purchase records are kept
        while your account exists and as long as needed for accounting and legal reasons. To delete your account and the data we hold,
        email us from your sign-in address.
      </p>

      <h2>Your choices</h2>
      <ul>
        <li>See, correct or delete your saved readings in My readings.</li>
        <li>Ask us by email for a copy of your data, or to delete your account.</li>
        <li>You can use the chart calculator without signing in; readings need an account.</li>
      </ul>

      <h2>Security</h2>
      <p>
        Connections use HTTPS, sign-in links work once and expire quickly, and payment details never touch our servers. No system is
        perfectly secure, so please keep your email account safe.
      </p>

      <h2>Children</h2>
      <p>The service is for adults. If you believe a child has given us personal data, email us and we will delete it.</p>

      <h2>Changes</h2>
      <p>If this policy changes, we will update the date at the top.</p>

      <h2>Contact</h2>
      <p>{SITE.owner}, {SITE.name}. Email: <a href={`mailto:${SITE.email}`}>{SITE.email}</a></p>
    </LegalPage>
  );
}
