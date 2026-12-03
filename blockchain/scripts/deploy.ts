import { ethers, network } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const [deployer] = await ethers.getSigners();
  const chainId = (await ethers.provider.getNetwork()).chainId;
  const voucherSigner = process.env.VOUCHER_SIGNER_ADDRESS || deployer.address;

  console.log("==================================================");
  console.log("Deploying ConcertTicket (Hybrid Web2 + Web3)...");
  console.log("Network       :", network.name, `(Chain ID: ${chainId})`);
  console.log("Deployer/Admin:", deployer.address);
  console.log("Voucher Signer:", voucherSigner);
  console.log("==================================================");

  const ConcertTicket = await ethers.getContractFactory("ConcertTicket");
  const contract = await ConcertTicket.deploy(voucherSigner);
  await contract.waitForDeployment();

  const contractAddress = await contract.getAddress();
  console.log("ConcertTicket deployed successfully!");
  console.log("CONTRACT_ADDRESS =", contractAddress);

  if (network.name === "sepolia") {
    console.log(
      "Etherscan        :",
      `https://sepolia.etherscan.io/address/${contractAddress}`
    );
  }

  // Salin ABI terbaru ke frontend/src/lib/abi.json
  const artifactPath = path.join(
    __dirname,
    "..",
    "artifacts",
    "contracts",
    "ConcertTicket.sol",
    "ConcertTicket.json"
  );
  const frontendLibDir = path.join(__dirname, "..", "..", "frontend", "src", "lib");
  const abiDestPath = path.join(frontendLibDir, "abi.json");

  if (fs.existsSync(artifactPath)) {
    const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
    fs.mkdirSync(frontendLibDir, { recursive: true });
    fs.writeFileSync(abiDestPath, JSON.stringify(artifact.abi, null, 2));
    console.log("ABI synced to    :", abiDestPath);
  }

  console.log("==================================================");
  console.log("Langkah berikutnya untuk frontend/.env.local:");
  console.log(`NEXT_PUBLIC_CONTRACT_ADDRESS=${contractAddress}`);
  console.log("Pastikan VOUCHER_SIGNER_PRIVATE_KEY di frontend/.env.local cocok dengan Voucher Signer di atas!");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
