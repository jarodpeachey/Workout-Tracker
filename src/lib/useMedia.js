import { useEffect, useState } from "react";

/** Whether a media query matches right now, e.g. useMedia("(min-width: 768px)"). */
const useMedia = (query) => {
  const get = () => !!(typeof window !== "undefined" && window.matchMedia?.(query)?.matches);
  const [on, setOn] = useState(get);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return undefined;
    const change = () => setOn(!!mq.matches);
    change();
    mq.addEventListener?.("change", change);
    return () => mq.removeEventListener?.("change", change);
  }, [query]);
  return on;
};

export default useMedia;
