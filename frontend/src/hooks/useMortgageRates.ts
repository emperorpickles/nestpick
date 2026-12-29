import { useQuery } from "@tanstack/react-query";
import { ratesApi, type MortgageRates } from "@/lib/api";

export function useMortgageRates() {
  return useQuery<MortgageRates>({
    queryKey: ["mortgage-rates"],
    queryFn: ratesApi.current,
    staleTime: 6 * 60 * 60 * 1000, // survey updates weekly
    retry: 1,
  });
}

/** Market average for a term. 20-year loans aren't surveyed, so take the midpoint of 15 and 30. */
export function marketRateFor(rates: MortgageRates | undefined, years: number): number | null {
  if (!rates) return null;
  const r15 = rates.rate_15 ?? rates.rate_30;
  const raw = years === 15 ? r15 : years === 20 ? (r15 + rates.rate_30) / 2 : rates.rate_30;
  return Math.round(raw * 100) / 100;
}
