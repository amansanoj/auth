import { useEffect } from "react";

// Restore the shell's generic metadata when returning to a private route.
export function usePublicMetadata(title: string, description: string, robots?: string) {
  useEffect(() => {
    const restore: (() => void)[] = [];
    function set(attribute: "property" | "name", key: string, value: string) {
      const prior = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
      const tag = prior ?? document.createElement("meta");
      if (!prior) {
        tag.setAttribute(attribute, key);
        document.head.appendChild(tag);
        restore.push(() => tag.remove());
      } else {
        const previous = tag.content;
        restore.push(() => {
          tag.content = previous;
        });
      }
      tag.content = value;
    }
    set("name", "description", description);
    set("property", "og:title", title);
    set("property", "og:description", description);
    set("name", "twitter:title", title);
    set("name", "twitter:description", description);
    if (robots) set("name", "robots", robots);
    return () => {
      for (const undo of restore) undo();
    };
  }, [title, description, robots]);
}
