"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  BrowserProvider,
  Contract,
  formatEther,
  JsonRpcProvider,
  Signer,
} from "ethers";
import {
  CONCERT_TICKET_ABI,
  CONTRACT_ADDRESS,
  isContractConfigured,
  SEPOLIA_CHAIN_HEX,
  SEPOLIA_CHAIN_ID,
  SEPOLIA_RPC_URL,
} from "@/lib/contract";
import { ToastMessage } from "@/lib/types";
import { parseContractError } from "@/lib/format";

interface EthereumProvider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

declare global {
  interface Window {
    ethereum?: EthereumProvider;
  }
}

interface Web3ContextValue {
  account: string | null;
  ethBalance: string | null;
  chainId: number | null;
  isSepolia: boolean;
  isConnecting: boolean;
  hasMetaMask: boolean;
  contractConfigured: boolean;
  readContract: Contract | null;
  getWriteContract: () => Promise<Contract>;
  connectWallet: () => Promise<void>;
  disconnectWallet: () => void;
  switchToSepolia: () => Promise<void>;
  toasts: ToastMessage[];
  addToast: (toast: Omit<ToastMessage, "id">) => string;
  updateToast: (id: string, patch: Partial<Omit<ToastMessage, "id">>) => void;
  dismissToast: (id: string) => void;
}

const Web3Context = createContext<Web3ContextValue | undefined>(undefined);

export function Web3Provider({ children }: { children: React.ReactNode }) {
  const [account, setAccount] = useState<string | null>(null);
  const [ethBalance, setEthBalance] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [hasMetaMask, setHasMetaMask] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const contractConfigured = isContractConfigured();
  const isSepolia = chainId === SEPOLIA_CHAIN_ID;

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (toast: Omit<ToastMessage, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { ...toast, id }]);
      if (toast.type !== "loading") {
        setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, 6500);
      }
      return id;
    },
    []
  );

  const updateToast = useCallback(
    (id: string, patch: Partial<Omit<ToastMessage, "id">>) => {
      setToasts((prev) =>
        prev.map((t) => (t.id === id ? { ...t, ...patch } : t))
      );
      if (patch.type && patch.type !== "loading") {
        setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, 6500);
      }
    },
    []
  );

  // Public RPC read-only contract (works for guests without MetaMask)
  const readContract = useMemo(() => {
    if (!contractConfigured) return null;
    try {
      const provider = new JsonRpcProvider(SEPOLIA_RPC_URL);
      return new Contract(CONTRACT_ADDRESS, CONCERT_TICKET_ABI, provider);
    } catch {
      return null;
    }
  }, [contractConfigured]);

  const syncWalletState = useCallback(async () => {
    if (typeof window === "undefined" || !window.ethereum) {
      setHasMetaMask(false);
      return;
    }
    setHasMetaMask(true);
    try {
      const accounts = (await window.ethereum.request({
        method: "eth_accounts",
      })) as string[];
      setAccount(accounts[0] ?? null);

      const hexChain = (await window.ethereum.request({
        method: "eth_chainId",
      })) as string;
      setChainId(parseInt(hexChain, 16));
    } catch {
      // Ignore silent check errors
    }
  }, []);

  useEffect(() => {
    syncWalletState();

    if (typeof window === "undefined" || !window.ethereum?.on) return;

    const handleAccountsChanged = (accounts: unknown) => {
      const list = accounts as string[];
      setAccount(list[0] ?? null);
    };
    const handleChainChanged = (hexChain: unknown) => {
      setChainId(parseInt(String(hexChain), 16));
    };

    window.ethereum.on("accountsChanged", handleAccountsChanged);
    window.ethereum.on("chainChanged", handleChainChanged);

    return () => {
      window.ethereum?.removeListener?.("accountsChanged", handleAccountsChanged);
      window.ethereum?.removeListener?.("chainChanged", handleChainChanged);
    };
  }, [syncWalletState]);

  const connectWallet = useCallback(async () => {
    if (typeof window === "undefined" || !window.ethereum) {
      addToast({
        type: "error",
        title: "MetaMask Tidak Terdeteksi",
        description:
          "Silakan install ekstensi browser MetaMask untuk membeli atau mengelola tiket.",
      });
      return;
    }

    setIsConnecting(true);
    try {
      const accounts = (await window.ethereum.request({
        method: "eth_requestAccounts",
      })) as string[];
      setAccount(accounts[0] ?? null);

      const hexChain = (await window.ethereum.request({
        method: "eth_chainId",
      })) as string;
      setChainId(parseInt(hexChain, 16));

      addToast({
        type: "success",
        title: "Wallet Terhubung",
        description: "Siap bertransaksi di Ethereum Sepolia Testnet.",
      });
    } catch (err) {
      addToast({
        type: "error",
        title: "Gagal Menghubungkan Wallet",
        description: parseContractError(err),
      });
    } finally {
      setIsConnecting(false);
    }
  }, [addToast]);

  const disconnectWallet = useCallback(() => {
    setAccount(null);
    addToast({
      type: "info",
      title: "Sesi Wallet Diputus",
      description: "Kamu kembali ke mode pengunjung (read-only).",
    });
  }, [addToast]);

  const switchToSepolia = useCallback(async () => {
    if (typeof window === "undefined" || !window.ethereum) return;
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: SEPOLIA_CHAIN_HEX }],
      });
    } catch (err) {
      const e = err as { code?: number };
      if (e.code === 4902) {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: SEPOLIA_CHAIN_HEX,
              chainName: "Ethereum Sepolia Testnet",
              nativeCurrency: { name: "SepoliaETH", symbol: "ETH", decimals: 18 },
              rpcUrls: [SEPOLIA_RPC_URL],
              blockExplorerUrls: ["https://sepolia.etherscan.io"],
            },
          ],
        });
      } else {
        addToast({
          type: "error",
          title: "Gagal Pindah Jaringan",
          description: parseContractError(err),
        });
      }
    }
  }, [addToast]);

  const getWriteContract = useCallback(async (): Promise<Contract> => {
    if (!contractConfigured) {
      throw new Error(
        "Alamat Smart Contract belum dikonfigurasi di frontend/.env.local"
      );
    }
    if (typeof window === "undefined" || !window.ethereum) {
      throw new Error("MetaMask belum terpasang di browser ini.");
    }
    if (!account) {
      throw new Error("Silakan hubungkan wallet MetaMask terlebih dahulu.");
    }
    if (chainId !== SEPOLIA_CHAIN_ID) {
      throw new Error("Harap pindahkan jaringan MetaMask ke Ethereum Sepolia Testnet.");
    }
    const provider = new BrowserProvider(window.ethereum);
    const signer: Signer = await provider.getSigner();
    return new Contract(CONTRACT_ADDRESS, CONCERT_TICKET_ABI, signer);
  }, [account, chainId, contractConfigured]);

  useEffect(() => {
    let cancelled = false;
    if (!account) {
      setEthBalance(null);
      return;
    }
    const fetchBal = async () => {
      try {
        if (typeof window !== "undefined" && window.ethereum) {
          const provider = new BrowserProvider(window.ethereum);
          const bal = await provider.getBalance(account);
          if (!cancelled) {
            setEthBalance(Number(formatEther(bal)).toFixed(3));
          }
        }
      } catch {
        if (!cancelled) setEthBalance(null);
      }
    };
    fetchBal();
    return () => {
      cancelled = true;
    };
  }, [account, chainId]);

  const value = useMemo(
    () => ({
      account,
      ethBalance,
      chainId,
      isSepolia,
      isConnecting,
      hasMetaMask,
      contractConfigured,
      readContract,
      getWriteContract,
      connectWallet,
      disconnectWallet,
      switchToSepolia,
      toasts,
      addToast,
      updateToast,
      dismissToast,
    }),
    [
      account,
      ethBalance,
      chainId,
      isSepolia,
      isConnecting,
      hasMetaMask,
      contractConfigured,
      readContract,
      getWriteContract,
      connectWallet,
      disconnectWallet,
      switchToSepolia,
      toasts,
      addToast,
      updateToast,
      dismissToast,
    ]
  );

  return <Web3Context.Provider value={value}>{children}</Web3Context.Provider>;
}

export function useWeb3() {
  const ctx = useContext(Web3Context);
  if (!ctx) {
    throw new Error("useWeb3 must be used within a Web3Provider");
  }
  return ctx;
}
