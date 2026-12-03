const DEFAULT_ETH_IDR_RATE = 50_000_000;

export const ETH_IDR_RATE: number = (() => {
  const raw = process.env.NEXT_PUBLIC_ETH_IDR_RATE;
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_ETH_IDR_RATE;
})();

export function formatIdr(amount: bigint | number): string {
  const num = typeof amount === "bigint" ? Number(amount) : amount;
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(num);
}

export function estimateEthFromIdr(amount: bigint | number): string {
  const num = typeof amount === "bigint" ? Number(amount) : amount;
  const eth = num / ETH_IDR_RATE;
  if (eth === 0) return "0 ETH";
  if (eth < 0.0001) return "< 0.0001 ETH";
  return `≈ ${eth.toFixed(4)} ETH`;
}

export function formatIdrWithEth(amount: bigint | number): {
  idr: string;
  ethEstimate: string;
} {
  return {
    idr: formatIdr(amount),
    ethEstimate: estimateEthFromIdr(amount),
  };
}
