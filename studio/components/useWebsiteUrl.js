import { useEffect, useState } from "react";
import { useClient } from "sanity";
import { resolveWebsiteUrl } from "../../shared/site-url.mjs";
export function useWebsiteUrl() {
  const client = useClient({ apiVersion: "2026-12-01" });
  const [registeredUrl, setRegisteredUrl] = useState("");
  useEffect(() => {
    let active = true;
    const load = () =>
      client
        .getDocument("website-settings")
        .then((doc) => {
          if (active) setRegisteredUrl(doc?.websiteUrl || "");
        })
        .catch(() => {});
    load();
    const sub = client
      .listen('*[_id=="website-settings"]')
      .subscribe({ next: load, error: () => {} });
    return () => {
      active = false;
      sub.unsubscribe();
    };
  }, [client]);
  return resolveWebsiteUrl({
    location: typeof window === "undefined" ? null : window.location,
    configuredUrl: process.env.SANITY_STUDIO_SITE_URL,
    registeredUrl,
  });
}
