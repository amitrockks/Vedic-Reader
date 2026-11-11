import LegalPage from "../../components/LegalPage.js";
import { SITE } from "../../lib/site.js";

export const metadata = { title: "Terms of use", alternates: { canonical: "/terms" } };

export default function Terms() {
  return (
    <LegalPage title="Terms of use">
      <p>
        These terms apply when you use {SITE.name} ("the service", "we"), run by {SITE.owner}, India. By signing in or buying credits you
        agree to them. If you do not agree, please do not use the service.
      </p>

      <h2>What the service does</h2>
      <p>
        You enter your date, time and place of birth. The service calculates your Vedic (sidereal) birth chart and its Navamsa (D9) chart,
        and uses an AI model to write a reading and to answer follow-up questions about that chart. The chart positions are calculated
        by software; the wording of the reading is written by AI.
      </p>

      <h2>Guidance only</h2>
      <ul>
        <li>Readings are for guidance, reflection and interest. They are not predictions we can guarantee.</li>
        <li>They are not medical, legal, financial or psychological advice. Do not make important decisions about health, money, relationships or safety based only on a reading. Speak to a qualified professional.</li>
        <li>An AI model can make mistakes or word things in a way you disagree with. Results depend on the birth details you give; a small error in the birth time can change a chart.</li>
      </ul>

      <h2>Your account</h2>
      <ul>
        <li>You must be 18 or older, or use the service with the involvement of a parent or guardian.</li>
        <li>You sign in with Google or an emailed link. Keep access to that email private; you are responsible for activity on your account.</li>
        <li>Enter only birth details you are entitled to share. If you enter another person's details, make sure they are comfortable with it.</li>
      </ul>

      <h2>Credits and payments</h2>
      <ul>
        <li>Prices are shown in Indian rupees on the buy page before you pay. Payments are processed by Razorpay; we do not see or store your card or bank details.</li>
        <li>A reading credit pays for the full reading of one chart. A question credit pays for one follow-up question. Credits cannot be transferred, sold or exchanged for money.</li>
        <li>All sales are final except in the cases listed in the <a href="/refunds">refund policy</a>.</li>
        <li>We may set daily limits on how many readings and questions an account can use, to keep the service available for everyone.</li>
      </ul>

      <h2>Acceptable use</h2>
      <p>
        Do not misuse the service: no attempts to break, overload or bypass it, to access other people's accounts or readings, or to
        resell or scrape its output in bulk. We may suspend an account that does.
      </p>

      <h2>Availability and changes</h2>
      <p>
        The service depends on third parties (hosting, the AI provider, email and payments) and may be slow, limited or unavailable at times.
        We may change features, prices or these terms; the date above shows the latest update. Continued use means you accept the changes.
      </p>

      <h2>Liability</h2>
      <p>
        The service is provided "as is". To the extent the law allows, we are not responsible for decisions you make based on a reading or
        for losses from interruptions of the service. Our total responsibility for any claim is limited to the amount you paid in the
        previous 3 months.
      </p>

      <h2>Law</h2>
      <p>These terms are governed by the laws of India.</p>

      <h2>Contact</h2>
      <p>{SITE.owner}, {SITE.name}. Email: <a href={`mailto:${SITE.email}`}>{SITE.email}</a></p>
    </LegalPage>
  );
}
