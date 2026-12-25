// Map RevenueCat offerings onto the Lulla product catalog. Pure, so paywall loading can be unit tested.

export type PackageLike = {
  identifier: string;
  product: { identifier: string; priceString?: string | null };
};

export type CatalogEntry = { id: string; pkg: string };

/** Prefer the current offering; fall back to the named "default" offering if current is empty. */
export function packagesForOffering<T extends PackageLike>(offerings: {
  current?: { availablePackages?: T[] | null } | null;
  all?: Record<string, { availablePackages?: T[] | null } | undefined> | null;
} | null | undefined): T[] {
  const current = offerings?.current?.availablePackages ?? [];
  if (current.length) return current;
  return offerings?.all?.default?.availablePackages ?? [];
}

/** Match a catalog row by RevenueCat package id, then by store product id. */
export function findPackageForProduct<T extends PackageLike>(
  pkgs: T[],
  def: CatalogEntry,
): T | undefined {
  return pkgs.find((x) => x.identifier === def.pkg)
    ?? pkgs.find((x) => x.product.identifier === def.id || x.product.identifier.startsWith(`${def.id}:`));
}

/** A plan is purchasable only when the store returned a non-empty localized price. */
export function usablePrice(price: string | null | undefined): price is string {
  return typeof price === 'string' && price.trim().length > 0;
}

export async function withTimeout<T>(work: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
