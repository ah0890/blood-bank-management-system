"use server";

import { clientIdentifier } from "@/server/request";
import { toActionError, type ActionResult } from "@/server/errors";
import { publicDonorSearch, type PublicSearchResult } from "@/server/services/public-search";

export type SearchState = ActionResult<PublicSearchResult> | null;

/**
 * Public, unauthenticated search. Rate limited per client before any validation or query.
 * Search inputs (including the visitor's coordinates) are not logged or stored.
 */
export async function searchDonorsAction(_prev: SearchState, formData: FormData): Promise<SearchState> {
  try {
    const raw = {
      bloodGroup: formData.get("bloodGroup") ?? undefined,
      city: formData.get("city") ?? undefined,
      area: formData.get("area") ?? undefined,
      latitude: formData.get("latitude") ?? undefined,
      longitude: formData.get("longitude") ?? undefined,
    };
    const data = await publicDonorSearch(await clientIdentifier(), raw);
    return { ok: true, data };
  } catch (e) {
    return toActionError(e);
  }
}
