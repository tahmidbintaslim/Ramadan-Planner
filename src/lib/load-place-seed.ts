import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import type { PlaceSeed } from "@/lib/place-seed";

/** Route loaders: the place seed for a full page load. Client navigations get null at once (they use the data cache). */
export const loadPlaceSeed = createIsomorphicFn()
  .server(async (pathname: string): Promise<PlaceSeed | null> => {
    const { placeSeed } = await import("@/server/place-seed");
    return placeSeed(getRequest(), pathname);
  })
  .client((): PlaceSeed | null => null);
