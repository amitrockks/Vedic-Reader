"use client";
import { useEffect, useState } from "react";

// Google refuses sign-in inside the browsers built into some apps (Instagram, Facebook and similar).
const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|Line\/|Snapchat|MicroMessenger|Twitter|LinkedInApp|Pinterest|; wv\)/i;

export default function GoogleButton({ label = "Continue with Google", href = "/api/auth/google" }) {
  const [inApp, setInApp] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => { setInApp(IN_APP.test(navigator.userAgent || "")); }, []);
  if (inApp) {
    const copy = async () => {
      try { await navigator.clipboard.writeText(window.location.origin); setCopied(true); } catch { setCopied(false); }
    };
    return (
      <div className="inapp-note" role="note">
        <p><strong>Google sign-in does not work inside this app.</strong> Open this page in Chrome or Safari: tap the menu (⋯ or the share icon) and choose “Open in browser”, or copy the link and paste it there.</p>
        <button type="button" className="secondary" onClick={copy}>{copied ? "Link copied" : "Copy the link"}</button>
      </div>
    );
  }
  return (
    <a className="google-btn" href={href}>
      <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
        <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
        <path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z" />
        <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
      </svg>
      <span>{label}</span>
    </a>
  );
}
