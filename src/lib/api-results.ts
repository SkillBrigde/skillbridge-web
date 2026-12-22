import type { PagedResult } from "@/types/api";

export async function allPages<T>(read: (params: {page: number; pageSize: number}) => Promise<PagedResult<T>>) {
  const items: T[] = [];
  for (let page = 1; ; page++) {
    const result = await read({ page, pageSize: 50 });
    items.push(...result.items);
    if (!result.hasNextPage || page >= result.totalPages) return items;
  }
}

export function message(error: unknown) {
  return error instanceof Error ? error.message : "Không thể kết nối máy chủ.";
}
