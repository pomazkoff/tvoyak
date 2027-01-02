/** Код приватного пака из адреса главной: `/?pack=kazahi-1`. */
export function privatePackFromSearch(
  search: string | URLSearchParams | { get(name: string): string | null },
): string {
  const params =
    typeof search === "string"
      ? new URLSearchParams(search.startsWith("?") ? search.slice(1) : search)
      : search;
  return params.get("pack")?.trim() ?? "";
}

/** Тот же путь без `pack`, остальные параметры (UTM, theme) остаются. */
export function hrefWithoutPrivatePack(
  pathname: string,
  search: string | URLSearchParams | { toString(): string },
): string {
  const raw =
    typeof search === "string"
      ? search.startsWith("?")
        ? search.slice(1)
        : search
      : search.toString();
  const params = new URLSearchParams(raw);
  params.delete("pack");
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}
