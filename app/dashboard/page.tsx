"use client";

import { useEffect, useState } from "react";


interface Donation {
  donorWallet: string;
  amountETH: string;
  donatedAt: string;
  transactionHash: string;
  blockNumber: number;
}

export default function Dashboard() {
  const [account, setAccount] = useState("");
  const [isSupported, setIsSupported] = useState(true);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!window.ethereum) {
      setIsSupported(false);
    }

    async function loadDonations() {
      try {
        const response = await fetch(
          "/api/donations/history?limit=20&page=1",
          { cache: "no-store" }
        );

        const data = await response.json();

        if (!response.ok || data.status !== "success") {
          throw new Error("Unable to retrieve donation history.");
        }

        setDonations(data.donations);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Something went wrong."
        );
      } finally {
        setLoading(false);
      }
    }

    loadDonations();
  }, []);

  async function connectWallet() {
    if (!window.ethereum) return;

    try {
      const accounts = (await window.ethereum.request({
        method: "eth_requestAccounts",
      })) as string[];

      if (accounts.length > 0) {
        setAccount(accounts[0]);
      }
    } catch (err) {
      console.error("Wallet connection failed:", err);
    }
  }

  return (
    <main style={{ padding: "30px", fontFamily: "sans-serif" }}>
      <h1>Charity Donation Tracker Dashboard</h1>

      <section
        style={{
          border: "1px solid #ddd",
          padding: "20px",
          borderRadius: "10px",
          marginBottom: "30px",
          maxWidth: "500px",
        }}
      >
        <h2>Wallet Status</h2>

        {!isSupported ? (
          <p>Please install MetaMask.</p>
        ) : account ? (
          <p style={{ color: "green" }}>
            Connected: {account}
          </p>
        ) : (
          <button onClick={connectWallet}>
            Connect Wallet
          </button>
        )}
      </section>

      <section>
        <h2>Donation History</h2>
        <p>Verified donations recorded on the Sepolia blockchain.</p>

        {loading ? (
          <p>Loading donation history...</p>
        ) : error ? (
          <p style={{ color: "red" }}>{error}</p>
        ) : donations.length === 0 ? (
          <p>No donations recorded yet.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                textAlign: "left",
              }}
            >
              <thead>
                <tr>
                  <th style={{ padding: "12px", borderBottom: "1px solid #ddd" }}>Donor</th>
                  <th style={{ padding: "12px", borderBottom: "1px solid #ddd" }}>Amount</th>
                  <th style={{ padding: "12px", borderBottom: "1px solid #ddd" }}>Date</th>
                  <th style={{ padding: "12px", borderBottom: "1px solid #ddd" }}>Transaction</th>
                </tr>
              </thead>

              <tbody>
                {donations.map((donation) => (
                  <tr
                    key={`${donation.transactionHash}-${donation.blockNumber}`}
                  >
                    <td style={{ padding: "12px", borderBottom: "1px solid #eee" }}>
                      {donation.donorWallet.slice(0, 6)}...
                      {donation.donorWallet.slice(-4)}
                    </td>

                    <td style={{ padding: "12px", borderBottom: "1px solid #eee" }}>
                      {donation.amountETH} ETH
                    </td>

                    <td style={{ padding: "12px", borderBottom: "1px solid #eee" }}>
                      {new Date(donation.donatedAt).toLocaleString()}
                    </td>

                    <td style={{ padding: "12px", borderBottom: "1px solid #eee" }}>
                      <a
                        href={`https://sepolia.etherscan.io/tx/${donation.transactionHash}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        View transaction
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}