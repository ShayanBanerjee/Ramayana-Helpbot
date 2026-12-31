import { useEffect } from "react";

/**
 * Lets each [data-reveal] inside `ref` settle into place the first time it is seen, on its own
 * clock. The page always scrolls at the reader's pace: nothing is pinned or tied to the wheel.
 * Without IntersectionObserver, or when the reader asks for less motion, everything is simply there.
 */
export default function useReveal(ref) {
  useEffect(() => {
    const page = ref.current;
    if (!page || typeof IntersectionObserver === "undefined") return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    page.classList.add("reveals");
    const watch = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          e.target.classList.add("seen");
          watch.unobserve(e.target);
        }),
      { rootMargin: "0px 0px -8% 0px" }
    );
    page.querySelectorAll("[data-reveal]").forEach((el) => watch.observe(el));
    return () => {
      watch.disconnect();
      page.classList.remove("reveals");
    };
  }, [ref]);
}
