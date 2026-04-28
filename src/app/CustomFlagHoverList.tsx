"use client";

import Link from "next/link";

export type HoverFlag = {
  id: string;
  name: string;
  slug: string;
  bannerUrl: string | null;
};

/**
 * Hover-driven custom-flag teaser used on the home page.
 * - Idle: rows dimmed to 24% opacity, icon hidden via `scale(0) rotate(25deg)`.
 * - Hover: that row fades up to full opacity; its icon springs to
 *   `scale(1) rotate(0deg)` with an overshoot easing.
 * Visual state is driven entirely by CSS `:hover`, so transitions never get
 * disrupted by React re-renders or by `WebflowInit`'s opacity reset.
 */
export default function CustomFlagHoverList({ flags }: { flags: HoverFlag[] }) {
  return (
    <div className="custom_collection w-dyn-list bf-flag-hover">
      <div role="list" className="custom_collection-lists w-dyn-items">
        {flags.map((flag) => (
          <div
            key={flag.id}
            role="listitem"
            className="custom_flag-item w-dyn-item"
          >
            <Link
              href={`/custom-flags/${flag.slug}`}
              className="custom_flag-link w-inline-block"
            >
              <div className="custom_flag-card">
                <h2 className="custom_flag-name">{flag.name}</h2>
              </div>
              <div className="custom_flag-icon" aria-hidden>
                {flag.bannerUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={flag.bannerUrl}
                    loading="lazy"
                    alt=""
                    className="custom_flag-ico"
                  />
                )}
              </div>
            </Link>
          </div>
        ))}
      </div>

      <style>{`
        .bf-flag-hover .custom_flag-card {
          opacity: 0.24;
          transition: opacity 0.3s ease;
        }
        .bf-flag-hover .custom_flag-link:hover .custom_flag-card {
          opacity: 1;
        }

        .bf-flag-hover .custom_flag-icon {
          transform: scale(0) rotate(25deg);
          transform-origin: center center;
          transition: transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1);
          pointer-events: none;
        }
        .bf-flag-hover .custom_flag-link:hover .custom_flag-icon {
          transform: scale(1) rotate(0deg);
        }
      `}</style>
    </div>
  );
}
