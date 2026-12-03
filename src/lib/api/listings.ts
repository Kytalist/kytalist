import { apiGet, apiPost } from "./client";
import type {
  ItemResponse,
  Listing,
  ListResponse,
  ListingsListParams,
} from "./types";

export async function getListings(
  params: ListingsListParams = {},
): Promise<ListResponse<Listing>> {
  return apiGet<ListResponse<Listing>>("/listings", {
    searchParams: {
      category: params.category,
      type: Array.isArray(params.type) ? params.type.join(",") : params.type,
      cost: Array.isArray(params.cost) ? params.cost.join(",") : params.cost,
      grade: Array.isArray(params.grade) ? params.grade.join(",") : params.grade,
      region: params.region,
      viewerCountry: params.viewerCountry?.toUpperCase(),
      scope: params.scope && params.scope !== "all" ? params.scope : undefined,
      country: params.country?.toUpperCase(),
      q: params.q,
      sort: params.sort,
      past: params.past ? true : undefined,
      limit: params.limit,
      offset: params.offset,
    },
  });
}

export async function getListing(id: string): Promise<Listing> {
  const res = await apiGet<ItemResponse<Listing>>(
    `/listings/${encodeURIComponent(id)}`,
    // Detail pages must reflect admin edits immediately.
    { next: { revalidate: 0 } },
  );
  return res.data;
}

export async function getFeatured(): Promise<Listing[]> {
  const res = await apiGet<ItemResponse<Listing[]>>("/listings/featured");
  return res.data;
}

export async function getTrending(): Promise<Listing[]> {
  const res = await apiGet<ItemResponse<Listing[]>>("/listings/trending");
  return res.data;
}

export function recordListingClick(id: string): void {
  void apiPost<void>(`/listings/${encodeURIComponent(id)}/click`).catch(() => {});
}
