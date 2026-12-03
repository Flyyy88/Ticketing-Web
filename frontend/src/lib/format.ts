export function shortenAddress(address: string, chars = 4): string {
  if (!address || address.length < chars * 2 + 2) return address;
  return `${address.slice(0, chars + 2)}...${address.slice(-chars)}`;
}

export function etherscanTxUrl(txHash: string): string {
  return `https://sepolia.etherscan.io/tx/${txHash}`;
}

export function etherscanBlockUrl(blockHashOrNumber: string | number): string {
  return `https://sepolia.etherscan.io/block/${blockHashOrNumber}`;
}

export function etherscanAddressUrl(address: string): string {
  return `https://sepolia.etherscan.io/address/${address}`;
}

export function formatTimestamp(unixSeconds: number): string {
  if (!unixSeconds) return "-";
  return new Date(unixSeconds * 1000).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function parseContractError(err: unknown): string {
  if (!err) return "Terjadi kesalahan yang tidak diketahui.";

  const errorObj = err as {
    reason?: string;
    shortMessage?: string;
    message?: string;
    code?: string | number;
    info?: { error?: { message?: string } };
  };

  if (errorObj.code === "ACTION_REJECTED" || errorObj.code === 4001) {
    return "Transaksi dibatalkan oleh pengguna di MetaMask.";
  }

  const raw =
    errorObj.reason ||
    errorObj.info?.error?.message ||
    errorObj.shortMessage ||
    errorObj.message ||
    String(err);

  // Extract Solidity revert string if wrapped in quotes
  const revertMatch = raw.match(/reverted with reason string ['"](.+?)['"]/i);
  if (revertMatch?.[1]) {
    return revertMatch[1];
  }

  if (raw.toLowerCase().includes("insufficient funds")) {
    return "Saldo SepoliaETH tidak cukup untuk membayar gas fee. Silakan isi saldo dari Sepolia Faucet.";
  }

  if (raw.toLowerCase().includes("user rejected")) {
    return "Transaksi dibatalkan di MetaMask.";
  }

  if (raw.toLowerCase().includes("network changed") || raw.toLowerCase().includes("chain")) {
    return "Jaringan berubah. Pastikan MetaMask terhubung ke Ethereum Sepolia Testnet.";
  }

  // Strip overly technical ethers suffix
  const clean = raw.replace(/\s*\(action=.*$/i, "").trim();
  return clean || "Gagal memproses transaksi di blockchain.";
}
