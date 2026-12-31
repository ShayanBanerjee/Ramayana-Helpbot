import React from "react";

export function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.9 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.5 6.1 29.5 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.7-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.6 15.9 18.9 13 24 13c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.5 6.1 29.5 4 24 4 16.3 4 9.6 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.5-5.2l-6.2-5.2C29.3 35.4 26.8 36 24 36c-5.3 0-9.6-3.1-11.3-7.6l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.3 4.3-4.2 5.7l6.2 5.2C40.3 36.5 44 30.8 44 24c0-1.3-.1-2.7-.4-3.5z" />
    </svg>
  );
}

export function FacebookMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="#1877F2">
      <path d="M22 12a10 10 0 1 0-11.6 9.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.5h-1.3c-1.2 0-1.6.8-1.6 1.6V12h2.8l-.4 2.9h-2.4v7A10 10 0 0 0 22 12Z" />
    </svg>
  );
}

export const PROVIDERS = [
  { id: "google", name: "Google", Mark: GoogleMark },
  { id: "facebook", name: "Facebook", Mark: FacebookMark },
];

// The server sends one of these codes back after a visit to Google or Facebook.
export const AUTH_ERRORS = {
  google_no_email: "Google didn't share an email address, so there is nothing to sign you in with. Please use your email and a password.",
  facebook_no_email: "Facebook didn't share an email address, so there is nothing to sign you in with. Please use your email and a password.",
  restricted: "New accounts can't be made from this network. If this is a mistake, write to us from the Contact page.",
  cancelled: "You came back without finishing, so nothing has changed.",
  failed: "That sign-in didn't go through. Please try again, or use your email.",
  sign_in_first: "You already have an account with that email. Sign in with your password, then connect Facebook in Settings.",
  admin_must_link: "Admin accounts sign in with a password first. You can connect the other account in Settings.",
  already_linked: "That account is already connected to another reader.",
  signed_out: "You were signed out on the way. Please sign in and try again.",
  signups_closed: "New accounts are closed for now.",
  reserved: "That address is reserved for the site's administrators.",
  disabled: "This account has been closed by the site's administrators.",
  not_configured: "That way of signing in isn't set up on this site.",
};
