// "Share via:" row for the Blog article page. Figma source: the share rows in
// 5997:10905 / 5997:11224 (desktop) and 6000:11346 / 6000:11377 (mobile).
//
// PLAIN LINKS ONLY (privacy rule R106): no third-party script, SDK, iframe or
// request. Nothing leaves the page until the person clicks a link.
//
// WHAT IS SHARED: not the page's own /blog/<id> address but the API's share
// page, <API origin>/share/articles/<id> (CH-H26). Preview crawlers read that
// address and do not run scripts, so the single-page app would give every
// article the same generic card. The share page carries the article's own tags
// and redirects a person to /blog/<id>. It is on the API's domain because it is
// not confirmed that a Render static-site rewrite forwards User-Agent and
// returns the redirect unchanged.
//
// ICONS: Facebook and X reuse the shapes of ../../assets/icons/social-*.svg
// (inline here so they take currentColor; the Facebook file's drop shadow is
// left out). WhatsApp is the SVG export of the Figma glyph (5997:10934).
import type { ReactNode } from "react";
import "./ShareLinks.css";

// Same variable and fallback as the API clients (../../api/blog.ts).
function apiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL as string | undefined;
  return (configured ?? "http://localhost:3000").replace(/\/+$/, "");
}

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg
      className="share-links__icon"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

function FacebookIcon() {
  return (
    <Glyph>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M17.258 2.833C13.7634 2.4456 10.2366 2.4456 6.742 2.833C4.73 3.058 3.105 4.643 2.869 6.665C2.4544 10.2096 2.4544 13.7904 2.869 17.335C3.105 19.357 4.729 20.942 6.742 21.167C10.2367 21.554 13.7633 21.554 17.258 21.167C19.27 20.942 20.895 19.357 21.131 17.335C21.5457 13.7904 21.5457 10.2096 21.131 6.665C20.895 4.643 19.271 3.058 17.258 2.833ZM6.908 4.323C10.2923 3.94787 13.7077 3.94787 17.092 4.323C18.422 4.473 19.487 5.522 19.642 6.84C20.043 10.2683 20.043 13.7317 19.642 17.16C19.5618 17.805 19.2665 18.4042 18.8038 18.8607C18.3411 19.3173 17.7381 19.6045 17.092 19.676C13.7077 20.0512 10.2923 20.0512 6.908 19.676C6.26194 19.6045 5.65885 19.3173 5.19615 18.8607C4.73346 18.4042 4.43817 17.805 4.358 17.16C3.95705 13.7317 3.95705 10.2683 4.358 6.84C4.43817 6.19496 4.73346 5.59578 5.19615 5.13925C5.65885 4.68272 6.26194 4.39451 6.908 4.323Z"
      />
      <path d="M14.4463 7.75C14.974 7.75002 15.4698 7.80605 15.9336 7.91797C16.4136 8.02997 16.8138 8.20629 17.1338 8.44629L16.3184 10.7021C16.0944 10.5261 15.8378 10.3984 15.5498 10.3184C15.2619 10.2224 14.966 10.1738 14.6621 10.1738C14.0381 10.1738 13.5661 10.3501 13.2461 10.7021C12.9261 11.0381 12.7656 11.5503 12.7656 12.2383V13.0059H16.2939V15.4062H12.8623V20.7256H9.8623V15.4062H7.75V13.0059H9.8623V12.1904C9.8623 10.8464 10.2541 9.77363 11.0381 8.97363C11.8381 8.15779 12.9744 7.75 14.4463 7.75Z" />
    </Glyph>
  );
}

function XIcon() {
  return (
    <Glyph>
      <path d="M13.941 10.392L21.5355 1.5H19.7355L13.143 9.2205L7.875 1.5H1.8L9.765 13.176L1.8 22.5H3.6L10.563 14.346L16.1265 22.5H22.2015L13.941 10.392ZM11.4765 13.278L10.6695 12.1155L4.248 2.865H7.0125L12.1935 10.3305L13.0005 11.493L19.737 21.198H16.9725L11.4765 13.278Z" />
    </Glyph>
  );
}

function WhatsAppIcon() {
  return (
    <Glyph>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M17.415 14.382C17.117 14.233 15.656 13.515 15.384 13.415C15.112 13.316 14.914 13.267 14.715 13.565C14.517 13.861 13.948 14.531 13.775 14.729C13.601 14.928 13.428 14.952 13.131 14.804C12.834 14.654 11.876 14.341 10.741 13.329C9.858 12.541 9.261 11.568 9.088 11.27C8.915 10.973 9.069 10.812 9.218 10.664C9.352 10.531 9.515 10.317 9.664 10.144C9.813 9.97004 9.862 9.84604 9.961 9.64704C10.061 9.44904 10.011 9.27604 9.936 9.12704C9.862 8.97804 9.268 7.51504 9.02 6.92004C8.779 6.34104 8.534 6.42004 8.352 6.41004C8.178 6.40204 7.98 6.40004 7.782 6.40004C7.584 6.40004 7.262 6.47404 6.99 6.77204C6.717 7.06904 5.95 7.78804 5.95 9.25104C5.95 10.713 7.014 12.126 7.163 12.325C7.312 12.523 9.258 15.525 12.239 16.812C12.949 17.118 13.502 17.301 13.933 17.437C14.645 17.664 15.293 17.632 15.805 17.555C16.375 17.47 17.563 16.836 17.811 16.142C18.058 15.448 18.058 14.853 17.984 14.729C17.91 14.605 17.712 14.531 17.414 14.382H17.415ZM11.993 21.785H11.989C10.2184 21.7854 8.48037 21.3094 6.957 20.407L6.597 20.193L2.855 21.175L3.854 17.527L3.619 17.153C2.62914 15.5774 2.10529 13.7538 2.108 11.893C2.11 6.44304 6.544 2.00904 11.997 2.00904C14.637 2.00904 17.119 3.03904 18.985 4.90704C19.9054 5.82362 20.6349 6.91361 21.1313 8.11394C21.6277 9.31427 21.8811 10.6011 21.877 11.9C21.875 17.35 17.441 21.785 11.993 21.785V21.785ZM20.405 3.48804C19.3032 2.37896 17.9922 1.49958 16.5481 0.900841C15.1039 0.302105 13.5553 -0.00407625 11.992 4.09775e-05C5.438 4.09775e-05 0.102 5.33504 0.1 11.892C0.096963 13.9788 0.644374 16.0294 1.687 17.837L0 24L6.304 22.346C8.04787 23.2962 10.0021 23.794 11.988 23.794H11.993C18.547 23.794 23.883 18.459 23.885 11.901C23.8898 10.3383 23.5848 8.79014 22.9874 7.34607C22.3901 5.90201 21.5124 4.59071 20.405 3.48804"
      />
    </Glyph>
  );
}

export default function ShareLinks({ articleId, title }: { articleId: string; title: string }) {
  const articleUrl = `${apiBaseUrl()}/share/articles/${encodeURIComponent(articleId)}`;
  const links = [
    {
      name: "Facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(articleUrl)}`,
      Icon: FacebookIcon,
    },
    {
      name: "X",
      href: `https://x.com/intent/post?url=${encodeURIComponent(articleUrl)}&text=${encodeURIComponent(title)}`,
      Icon: XIcon,
    },
    {
      name: "WhatsApp",
      href: `https://wa.me/?text=${encodeURIComponent(`${title} ${articleUrl}`)}`,
      Icon: WhatsAppIcon,
    },
  ];

  return (
    <div className="share-links" role="group" aria-label="Share this article">
      <span className="share-links__label">Share via:</span>
      <span className="share-links__list">
        {links.map(({ name, href, Icon }) => (
          <a
            key={name}
            className="share-links__link"
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Share on ${name} (opens in a new tab)`}
          >
            <Icon />
          </a>
        ))}
      </span>
    </div>
  );
}
