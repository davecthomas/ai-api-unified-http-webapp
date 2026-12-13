import * as React from "react";

// The exact complement of Tailwind's `md:` breakpoint (width >= 48rem), which
// shows the desktop sidebar. Asking the same media query keeps the two in
// step. Comparing innerWidth to 768 disagreed with the CSS under page zoom,
// where the viewport can be 767.8px wide and innerWidth rounds it up. That left
// neither the desktop sidebar nor the mobile drawer.
const MOBILE_QUERY = "(width < 48rem)";

export function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState<boolean | undefined>(undefined);

  React.useEffect(() => {
    const mql = window.matchMedia(MOBILE_QUERY);
    const onChange = () => setIsMobile(mql.matches);
    mql.addEventListener("change", onChange);
    setIsMobile(mql.matches);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return !!isMobile;
}
