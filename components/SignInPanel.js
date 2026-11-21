import GoogleButton from "./GoogleButton.js";

/** Shown on the home page to signed-out visitors when readings need an account. */
export default function SignInPanel({ google, email, note, title = "Sign in to get your reading" }) {
  return (
    <div className="signin-panel" id="signin-panel" role="region" aria-label="Sign in">
      <h2>{title}</h2>
      <p>{note ?? "You need an account to calculate charts and save your readings. It takes a few seconds."}</p>
      {google && <GoogleButton />}
      {email && <a className="signin-alt" href="/signin">{google ? "Use email instead" : "Sign in with email"}</a>}
      {!google && !email && <p className="fine">Sign-in is not available right now. Please try again later.</p>}
    </div>
  );
}
