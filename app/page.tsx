
'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  BrowserProvider,
  formatEther,
  parseEther,
  isAddress,
} from 'ethers';

import './page.css';

import { connectWallet } from '@/lib/web3';
import { getCharityDonationTracker } from '@/lib/charity-contract';

const CONTRACT_ADDRESS =
  process.env.NEXT_PUBLIC_CHARITY_CONTRACT_ADDRESS || '';

const SEPOLIA_CHAIN_ID = 11155111;

const causes = [
  'Clean Water Initiative',
  'Rural Education Fund',
  'Hospital Building Projects',
  'Reforestation & Climate Action',
];

const fundCategories = ['General Charity Fund', ...causes];

const fundIcons = ['◎', '💧', '📚', '🏥', '🌱'];
const fundColours = ['', 'blue', 'purple', 'red', 'orange'];

type Section =
  | 'dashboard'
  | 'donate'
  | 'donations'
  | 'transfers'
  | 'administrators';

interface Donation {
  donorWallet: string;
  amountETH: string;
  donatedAt: string;
  transactionHash: string;
  blockNumber: number;
  causeId?: number;
  narration?: string;
}

interface WithdrawalRecord {
  action: 'Withdrawal' | 'Transfer';
  administratorWallet: string;
  recipientWallet: string;
  amountETH: string;
  donatedAt: string;
  transactionHash: string;
  blockNumber: number;
  logIndex: number;
  fundCategory?: number;
  narration?: string;
}

type ConnectedWallet = Awaited<ReturnType<typeof connectWallet>>;

interface WalletEventProvider {
  on?: (
    event: 'accountsChanged',
    listener: (accounts: string[]) => void
  ) => void;
  removeListener?: (
    event: 'accountsChanged',
    listener: (accounts: string[]) => void
  ) => void;
}

export default function Home() {
  const [activeSection, setActiveSection] =
    useState<Section>('dashboard');

  const [account, setAccount] = useState<string | null>(null);
  const [isAdministrator, setIsAdministrator] = useState<boolean | null>(null);
  const [primaryAdministrator, setPrimaryAdministrator] = useState('');
  const [administrators, setAdministrators] = useState<string[]>([]);

  const [selectedCause, setSelectedCause] = useState('General Charity Fund');
  const [amount, setAmount] = useState('');
  const [donationNarration, setDonationNarration] = useState('');
  const [isDonating, setIsDonating] = useState(false);
  const [message, setMessage] = useState('');

  const [charityBalance, setCharityBalance] = useState<string | null>(null);
  const [fundBalances, setFundBalances] = useState<string[]>([
    '0', '0', '0', '0', '0',
  ]);
  const [showBalance, setShowBalance] = useState(false);
  const [showFundBalances, setShowFundBalances] = useState<boolean[]>([
    false, false, false, false, false,
  ]);

  const [donations, setDonations] = useState<Donation[]>([]);
  const [showRecentDonations, setShowRecentDonations] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState('');

  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [recipientAddress, setRecipientAddress] = useState('');
  const [transferFundCategory, setTransferFundCategory] = useState('0');
  const [transferNarration, setTransferNarration] = useState('');
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [withdrawMessage, setWithdrawMessage] = useState('');

  const [withdrawals, setWithdrawals] = useState<WithdrawalRecord[]>([]);
  const [showRecentWithdrawals, setShowRecentWithdrawals] = useState(false);
  const [withdrawalHistoryLoading, setWithdrawalHistoryLoading] =
    useState(true);
  const [withdrawalHistoryError, setWithdrawalHistoryError] = useState('');

  const [newAdministrator, setNewAdministrator] = useState('');
  const [administratorToRemove, setAdministratorToRemove] = useState('');
  const [newPrimaryAdministrator, setNewPrimaryAdministrator] = useState('');
  const [adminManagementMessage, setAdminManagementMessage] = useState('');
  const [isManagingAdministrators, setIsManagingAdministrators] =
    useState(false);

  function navigateTo(section: Section) {
    if (section === 'administrators' && !isAdministrator) {
      return;
    }

    setActiveSection(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const refreshCharityBalance = useCallback(
    async (provider: BrowserProvider) => {
      if (!CONTRACT_ADDRESS) {
        throw new Error('Charity contract address is missing.');
      }

      const balance = await provider.getBalance(CONTRACT_ADDRESS);
      setCharityBalance(formatEther(balance));
    },
    []
  );

  const refreshFundBalances = useCallback(
    async (wallet: ConnectedWallet) => {
      const contract = getCharityDonationTracker(wallet.signer);

      const balances = await contract
        .getFunction('getAllFundBalances')
        .staticCall();

      setFundBalances(
        Array.from(balances as readonly bigint[], value =>
          formatEther(value)
        )
      );
    },
    []
  );

  const refreshAdministratorInformation = useCallback(
    async (wallet: ConnectedWallet) => {
      const contract = getCharityDonationTracker(wallet.signer);

      const [adminList, primary] = await Promise.all([
        contract.getFunction('getAdministrators').staticCall(),
        contract.getFunction('primaryAdministrator').staticCall(),
      ]);

      setAdministrators(adminList as string[]);
      setPrimaryAdministrator(primary as string);
    },
    []
  );

  const loadDonationHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError('');

    try {
      const response = await fetch(
        '/api/donations/history?page=1&limit=5',
        { cache: 'no-store' }
      );

      const data = await response.json();

      if (!response.ok || data.status !== 'success') {
        throw new Error('Unable to retrieve donation history.');
      }

      setDonations(data.donations);
    } catch (error) {
      setHistoryError(
        error instanceof Error
          ? error.message
          : 'Unable to load donation history.'
      );
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const loadWithdrawalHistory = useCallback(async () => {
    setWithdrawalHistoryLoading(true);
    setWithdrawalHistoryError('');

    try {
      const response = await fetch(
        '/api/charity/withdrawals?page=1&limit=5',
        { cache: 'no-store' }
      );

      const data = await response.json();

      if (!response.ok || data.status !== 'success') {
        throw new Error('Unable to retrieve withdrawal history.');
      }

      setWithdrawals(data.withdrawals);
    } catch (error) {
      setWithdrawalHistoryError(
        error instanceof Error
          ? error.message
          : 'Unable to load withdrawal history.'
      );
    } finally {
      setWithdrawalHistoryLoading(false);
    }
  }, []);

  const applyWallet = useCallback(
    async (wallet: ConnectedWallet) => {
      const network = await wallet.provider.getNetwork();

      if (Number(network.chainId) !== SEPOLIA_CHAIN_ID) {
        setAccount(wallet.address);
        setIsAdministrator(false);
        setCharityBalance(null);
        setFundBalances(['0', '0', '0', '0', '0']);
        setAdministrators([]);
        setPrimaryAdministrator('');

        throw new Error('Please switch MetaMask to Sepolia.');
      }

      const contract = getCharityDonationTracker(wallet.signer);

      const administrator = Boolean(
        await contract
          .getFunction('isAdministrator')
          .staticCall(wallet.address)
      );

      setAccount(wallet.address);
      setIsAdministrator(administrator);

      await Promise.all([
        refreshCharityBalance(wallet.provider),
        refreshFundBalances(wallet),
      ]);

      if (administrator) {
        await refreshAdministratorInformation(wallet);
      } else {
        setAdministrators([]);
        setPrimaryAdministrator('');

        if (activeSection === 'administrators') {
          setActiveSection('dashboard');
        }
      }
    },
    [
      activeSection,
      refreshCharityBalance,
      refreshFundBalances,
      refreshAdministratorInformation,
    ]
  );

  const handleDisconnect = useCallback(() => {
    setAccount(null);
    setIsAdministrator(null);
    setCharityBalance(null);
    setFundBalances(['0', '0', '0', '0', '0']);
    setAdministrators([]);
    setPrimaryAdministrator('');

    setShowBalance(false);
    setShowFundBalances([false, false, false, false, false]);

    setActiveSection('dashboard');

    setMessage('Wallet disconnected from this application.');
    setWithdrawMessage('');
    setAdminManagementMessage('');

    setRecipientAddress('');
    setWithdrawAmount('');
    setTransferNarration('');
    setAmount('');
    setDonationNarration('');
  }, []);

  useEffect(() => {
    void loadDonationHistory();
    void loadWithdrawalHistory();
  }, [loadDonationHistory, loadWithdrawalHistory]);

  useEffect(() => {
    const ethereum = (
      window as Window & { ethereum?: WalletEventProvider }
    ).ethereum;

    if (!ethereum?.on) return;

    const handleAccountsChanged = (accounts: string[]) => {
      if (!accounts || accounts.length === 0) {
        handleDisconnect();
        return;
      }

      const nextAddress = accounts[0];

      void (async () => {
        try {
          const provider = new BrowserProvider(ethereum as any);
          const signer = await provider.getSigner(nextAddress);
          const address = await signer.getAddress();

          setAccount(address);
          setIsAdministrator(null);
          setCharityBalance(null);

          await applyWallet({ provider, signer, address });

          setMessage('Wallet account switched successfully.');
        } catch (error) {
          console.error('Account switching failed:', error);

          setAccount(null);
          setIsAdministrator(null);
          setCharityBalance(null);
          setFundBalances(['0', '0', '0', '0', '0']);
          setAdministrators([]);
          setPrimaryAdministrator('');
          setActiveSection('dashboard');

          setMessage(
            error instanceof Error
              ? error.message
              : 'Unable to switch wallet accounts.'
          );
        }
      })();
    };

    ethereum.on('accountsChanged', handleAccountsChanged);

    return () => {
      ethereum.removeListener?.('accountsChanged', handleAccountsChanged);
    };
  }, [applyWallet, handleDisconnect]);

  async function handleConnect() {
    try {
      const wallet = await connectWallet();
      await applyWallet(wallet);
      setMessage('Wallet connected successfully.');
    } catch (error) {
      console.error('Wallet connection failed:', error);

      setMessage(
        error instanceof Error
          ? error.message
          : 'Could not connect wallet.'
      );
    }
  }

  function toggleFundVisibility(index: number) {
    setShowFundBalances(current =>
      current.map((visible, itemIndex) =>
        itemIndex === index ? !visible : visible
      )
    );
  }

  async function handleDonate() {
    if (!account) {
      setMessage('Please connect your wallet first.');
      return;
    }

    let donationValue: bigint;

    try {
      donationValue = parseEther(amount.trim());
    } catch {
      setMessage('Please enter a valid donation amount.');
      return;
    }

    if (donationValue <= 0n) {
      setMessage('Donation amount must be greater than zero.');
      return;
    }

    const narration = donationNarration.trim();

    if (!narration) {
      setMessage('Please provide a donation narration.');
      return;
    }

    if (new TextEncoder().encode(narration).length > 280) {
      setMessage('Donation narration must not exceed 280 bytes.');
      return;
    }

    if (!CONTRACT_ADDRESS) {
      setMessage('Charity contract address is missing.');
      return;
    }

    const causeId = fundCategories.indexOf(selectedCause);

    if (causeId < 0 || causeId > 4) {
      setMessage('Please select a valid charity fund.');
      return;
    }

    setIsDonating(true);
    setMessage('Please approve your donation in MetaMask.');

    try {
      const wallet = await connectWallet();

      if (wallet.address.toLowerCase() !== account.toLowerCase()) {
        await applyWallet(wallet);
        throw new Error(
          'Your wallet account changed. Please review and submit again.'
        );
      }

      const network = await wallet.provider.getNetwork();

      if (Number(network.chainId) !== SEPOLIA_CHAIN_ID) {
        throw new Error('Please switch MetaMask to Sepolia.');
      }

      const contract = getCharityDonationTracker(wallet.signer);

      const transaction = await contract
        .getFunction('donateToCharity')
        .send(causeId, narration, { value: donationValue });

      setMessage('Transaction submitted. Waiting for confirmation...');

      const receipt = await transaction.wait();

      if (!receipt || receipt.status !== 1) {
        throw new Error('Donation transaction failed.');
      }

      const donationEvent = receipt.logs
        .filter(
          log =>
            log.address.toLowerCase() === CONTRACT_ADDRESS.toLowerCase()
        )
        .map(log => {
          try {
            return contract.interface.parseLog(log);
          } catch {
            return null;
          }
        })
        .find(event => event?.name === 'CharityDonationReceived');

      if (!donationEvent) {
        throw new Error('Donation event could not be found.');
      }

      const confirmedAmount = formatEther(donationEvent.args[3]);

      setAmount('');
      setDonationNarration('');

      await Promise.all([
        refreshCharityBalance(wallet.provider),
        refreshFundBalances(wallet),
        loadDonationHistory(),
      ]);

      setMessage('Donation confirmed. Verifying with backend...');

      try {
        const verificationResponse = await fetch(
          '/api/donations/verify',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              transactionHash: transaction.hash,
            }),
          }
        );

        const verification = await verificationResponse.json();

        if (
          !verificationResponse.ok ||
          verification.status !== 'success' ||
          verification.verified !== true ||
          !verification.donations?.length
        ) {
          setMessage(
            `Donation confirmed on Sepolia (${confirmedAmount} ETH), but backend verification failed. Do not donate again. Transaction: ${transaction.hash}`
          );
          return;
        }

        const verifiedAmount = verification.donations[0].amountETH;

        setMessage(
          `Donation successfully verified! ${verifiedAmount} ETH received for ${selectedCause}. Thank you. Transaction: ${transaction.hash}`
        );
      } catch (error) {
        console.error('Backend verification failed:', error);

        setMessage(
          `Donation confirmed on Sepolia (${confirmedAmount} ETH), but backend verification is unavailable. Do not donate again. Transaction: ${transaction.hash}`
        );
      }
    } catch (error) {
      console.error('Donation failed:', error);

      const errorCode = (error as { code?: string | number }).code;

      if (errorCode === 4001 || errorCode === 'ACTION_REJECTED') {
        setMessage('You rejected the transaction in MetaMask.');
      } else {
        setMessage(
          error instanceof Error ? error.message : 'Donation failed.'
        );
      }
    } finally {
      setIsDonating(false);
    }
  }

  async function handleWithdraw(transferAll = false) {
    if (!account || !isAdministrator) {
      setWithdrawMessage(
        'Only registered administrators can transfer charity funds.'
      );
      return;
    }

    const recipient = recipientAddress.trim();

    if (!isAddress(recipient)) {
      setWithdrawMessage('Please enter a valid destination wallet address.');
      return;
    }

    if (
      recipient.toLowerCase() ===
        '0x0000000000000000000000000000000000000000' ||
      recipient.toLowerCase() === CONTRACT_ADDRESS.toLowerCase()
    ) {
      setWithdrawMessage('Invalid transfer destination.');
      return;
    }

    const narration = transferNarration.trim();

    if (!narration) {
      setWithdrawMessage('Please provide a transfer narration.');
      return;
    }

    if (new TextEncoder().encode(narration).length > 280) {
      setWithdrawMessage('Transfer narration must not exceed 280 bytes.');
      return;
    }

    let amountWei = 0n;

    if (!transferAll) {
      try {
        amountWei = parseEther(withdrawAmount.trim());
      } catch {
        setWithdrawMessage('Please enter a valid transfer amount.');
        return;
      }

      if (amountWei <= 0n) {
        setWithdrawMessage('Transfer amount must be greater than zero.');
        return;
      }
    }

    const fundCategory = Number(transferFundCategory);

    if (
      !transferAll &&
      (!Number.isInteger(fundCategory) ||
        fundCategory < 0 ||
        fundCategory > 4)
    ) {
      setWithdrawMessage('Please select a valid charity fund.');
      return;
    }

    setIsWithdrawing(true);
    setWithdrawMessage('Please confirm the transaction in MetaMask.');

    try {
      const wallet = await connectWallet();

      if (wallet.address.toLowerCase() !== account.toLowerCase()) {
        await applyWallet(wallet);
        throw new Error(
          'Your wallet account changed. Review access and try again.'
        );
      }

      const network = await wallet.provider.getNetwork();

      if (Number(network.chainId) !== SEPOLIA_CHAIN_ID) {
        throw new Error('Please switch MetaMask to Sepolia.');
      }

      const contract = getCharityDonationTracker(wallet.signer);

      const administrator = Boolean(
        await contract
          .getFunction('isAdministrator')
          .staticCall(wallet.address)
      );

      if (!administrator) {
        setIsAdministrator(false);
        throw new Error(
          'This wallet is not a registered administrator.'
        );
      }

      let transaction;

      if (transferAll) {
        transaction = await contract
          .getFunction('transferAllFunds')
          .send(recipient, narration);
      } else if (fundCategory === 0) {
        transaction = await contract
          .getFunction('transferGeneralFunds')
          .send(recipient, amountWei, narration);
      } else {
        transaction = await contract
          .getFunction('transferCauseFunds')
          .send(fundCategory, recipient, amountWei, narration);
      }

      setWithdrawMessage(
        'Transaction submitted. Waiting for confirmation...'
      );

      const receipt = await transaction.wait();

      if (!receipt || receipt.status !== 1) {
        throw new Error('Fund transfer transaction failed.');
      }

      await Promise.all([
        refreshCharityBalance(wallet.provider),
        refreshFundBalances(wallet),
        loadWithdrawalHistory(),
      ]);

      setWithdrawAmount('');
      setRecipientAddress('');
      setTransferNarration('');

      setWithdrawMessage(
        `${transferAll ? 'All charity funds transferred' : 'Fund transfer successful'} to ${recipient}. Transaction: ${transaction.hash}`
      );
    } catch (error) {
      console.error('Fund transfer failed:', error);

      const errorCode = (error as { code?: string | number }).code;

      if (errorCode === 4001 || errorCode === 'ACTION_REJECTED') {
        setWithdrawMessage('You rejected the transaction in MetaMask.');
      } else {
        setWithdrawMessage(
          error instanceof Error
            ? error.message
            : 'Fund transfer failed.'
        );
      }
    } finally {
      setIsWithdrawing(false);
    }
  }

  async function handleAddAdministrator() {
    const newAddress = newAdministrator.trim();

    if (!isAddress(newAddress)) {
      setAdminManagementMessage(
        'Enter a valid administrator wallet address.'
      );
      return;
    }

    setIsManagingAdministrators(true);
    setAdminManagementMessage('Please confirm in MetaMask.');

    try {
      const wallet = await connectWallet();

      if (wallet.address.toLowerCase() !== account?.toLowerCase()) {
        await applyWallet(wallet);
        throw new Error('Your wallet changed. Please review and try again.');
      }

      const contract = getCharityDonationTracker(wallet.signer);

      const transaction = await contract
        .getFunction('addAdministrator')
        .send(newAddress);

      setAdminManagementMessage(
        'Adding administrator. Waiting for confirmation...'
      );

      const receipt = await transaction.wait();

      if (!receipt || receipt.status !== 1) {
        throw new Error('Adding administrator failed.');
      }

      await refreshAdministratorInformation(wallet);
      setNewAdministrator('');

      setAdminManagementMessage(
        `Administrator added successfully. Transaction: ${transaction.hash}`
      );
    } catch (error) {
      const errorCode = (error as { code?: string | number }).code;

      setAdminManagementMessage(
        errorCode === 4001 || errorCode === 'ACTION_REJECTED'
          ? 'You rejected the transaction in MetaMask.'
          : error instanceof Error
            ? error.message
            : 'Unable to add administrator.'
      );
    } finally {
      setIsManagingAdministrators(false);
    }
  }

  async function handleRemoveAdministrator() {
    if (!administratorToRemove) {
      setAdminManagementMessage('Select an administrator to remove.');
      return;
    }

    setIsManagingAdministrators(true);
    setAdminManagementMessage('Please confirm in MetaMask.');

    try {
      const wallet = await connectWallet();

      if (wallet.address.toLowerCase() !== account?.toLowerCase()) {
        await applyWallet(wallet);
        throw new Error('Your wallet changed. Please review and try again.');
      }

      const contract = getCharityDonationTracker(wallet.signer);

      const primary = await contract
        .getFunction('primaryAdministrator')
        .staticCall();

      if (primary.toLowerCase() !== wallet.address.toLowerCase()) {
        throw new Error(
          'Only the primary administrator can remove administrators.'
        );
      }

      const transaction = await contract
        .getFunction('removeAdministrator')
        .send(administratorToRemove);

      setAdminManagementMessage(
        'Removing administrator. Waiting for confirmation...'
      );

      const receipt = await transaction.wait();

      if (!receipt || receipt.status !== 1) {
        throw new Error('Removing administrator failed.');
      }

      await refreshAdministratorInformation(wallet);
      setAdministratorToRemove('');

      setAdminManagementMessage(
        `Administrator removed successfully. Transaction: ${transaction.hash}`
      );
    } catch (error) {
      const errorCode = (error as { code?: string | number }).code;

      setAdminManagementMessage(
        errorCode === 4001 || errorCode === 'ACTION_REJECTED'
          ? 'You rejected the transaction in MetaMask.'
          : error instanceof Error
            ? error.message
            : 'Unable to remove administrator.'
      );
    } finally {
      setIsManagingAdministrators(false);
    }
  }

  async function handleTransferPrimaryAdministrator() {
    const newAddress = newPrimaryAdministrator.trim();

    if (!isAddress(newAddress)) {
      setAdminManagementMessage(
        'Enter a valid primary administrator address.'
      );
      return;
    }

    setIsManagingAdministrators(true);
    setAdminManagementMessage('Please confirm in MetaMask.');

    try {
      const wallet = await connectWallet();

      if (wallet.address.toLowerCase() !== account?.toLowerCase()) {
        await applyWallet(wallet);
        throw new Error('Your wallet changed. Please review and try again.');
      }

      const contract = getCharityDonationTracker(wallet.signer);

      const transaction = await contract
        .getFunction('transferPrimaryAdministrator')
        .send(newAddress);

      setAdminManagementMessage(
        'Transferring primary administrator role...'
      );

      const receipt = await transaction.wait();

      if (!receipt || receipt.status !== 1) {
        throw new Error('Primary administrator transfer failed.');
      }

      await refreshAdministratorInformation(wallet);
      setNewPrimaryAdministrator('');

      setAdminManagementMessage(
        `Primary administrator role transferred successfully. Transaction: ${transaction.hash}`
      );
    } catch (error) {
      const errorCode = (error as { code?: string | number }).code;

      setAdminManagementMessage(
        errorCode === 4001 || errorCode === 'ACTION_REJECTED'
          ? 'You rejected the transaction in MetaMask.'
          : error instanceof Error
            ? error.message
            : 'Unable to transfer primary administrator role.'
      );
    } finally {
      setIsManagingAdministrators(false);
    }
  }

  const isPrimaryAdministrator =
    Boolean(account) &&
    Boolean(primaryAdministrator) &&
    account?.toLowerCase() === primaryAdministrator.toLowerCase();

  const displayedAccount = account
    ? `${account.slice(0, 6)}...${account.slice(-4)}`
    : '';

  function formatDate(date: string) {
    return new Date(date).toLocaleString();
  }

  function renderDonationRows() {
    return donations.map(donation => (
      <tr key={`${donation.transactionHash}-history`}>
        <td>
          {donation.donorWallet.slice(0, 6)}...
          {donation.donorWallet.slice(-4)}
        </td>
        <td>
          {donation.causeId !== undefined
            ? fundCategories[donation.causeId] || 'Unknown'
            : 'Unknown'}
        </td>
        <td>{donation.amountETH} ETH</td>
        <td>{donation.narration || '—'}</td>
        <td>{formatDate(donation.donatedAt)}</td>
        <td>
          <a
            className="text-green"
            href={`https://sepolia.etherscan.io/tx/${donation.transactionHash}`}
            target="_blank"
            rel="noreferrer"
          >
            View
          </a>
        </td>
      </tr>
    ));
  }

  function renderWithdrawalRows() {
    return withdrawals.map(item => (
      <tr key={`${item.transactionHash}-${item.logIndex}`}>
        <td>{item.action}</td>
        <td>
          {item.recipientWallet.slice(0, 6)}...
          {item.recipientWallet.slice(-4)}
        </td>
        <td>
          {item.fundCategory !== undefined
            ? fundCategories[item.fundCategory] || 'Unknown'
            : 'All funds'}
        </td>
        <td>{item.amountETH} ETH</td>
        <td>{formatDate(item.donatedAt)}</td>
        <td>
          <a
            className="text-green"
            href={`https://sepolia.etherscan.io/tx/${item.transactionHash}`}
            target="_blank"
            rel="noreferrer"
          >
            View
          </a>
        </td>
      </tr>
    ));
  }

  const sectionTitles: Record<Section, string> = {
    dashboard: 'Dashboard',
    donate: 'Make a Donation',
    donations: 'Donation History',
    transfers: 'Fund Transfers',
    administrators: 'Administrator Management',
  };

  const sectionDescriptions: Record<Section, string> = {
    dashboard: 'Charity fund overview',
    donate: 'Support a meaningful cause',
    donations: 'Transparent donation records',
    transfers: 'Manage outgoing charity funds',
    administrators: 'Manage authorized wallets',
  };

  return (
    <main className="dashboard">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="sidebar-logo">✦</div>
          <h1>CharityChain</h1>
          <p>Charity Donation Tracker</p>
        </div>

        <nav className="sidebar-nav">
          {(
            [
              ['dashboard', '⌂', 'Dashboard'],
              ['donate', '♡', 'Make a Donation'],
              ['donations', '↗', 'Donation History'],
              ['transfers', '⇄', 'Fund Transfers'],
            ] as [Section, string, string][]
          ).map(([section, icon, label]) => (
            <button
              type="button"
              key={section}
              className={`sidebar-link ${activeSection === section ? 'active' : ''}`}
              onClick={() => navigateTo(section)}
            >
              <span className="sidebar-icon">{icon}</span>
              {label}
            </button>
          ))}

          {isAdministrator && (
            <button
              type="button"
              className={`sidebar-link ${activeSection === 'administrators' ? 'active' : ''}`}
              onClick={() => navigateTo('administrators')}
            >
              <span className="sidebar-icon">♙</span>
              Administrators
            </button>
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="network-card">
            <span className="network-status">
              <span className="network-dot" />
              Sepolia Network
            </span>
            <p>Ethereum Test Network</p>
          </div>

          <div className="sidebar-copyright">
            CharityChain © 2026
          </div>
        </div>
      </aside>

      <div className="dashboard-main">
        <div className="dashboard-content">
          <header className="topbar">
            <div>
              <strong>{sectionTitles[activeSection]}</strong>
              <div className="section-subtitle">
                {sectionDescriptions[activeSection]}
              </div>
            </div>

            <div className="topbar-right">
              {account ? (
                <>
                  <span className="connection-status">
                    <span className="network-dot" />
                    Connected
                  </span>

                  <div className="wallet-info">
                    <div className="wallet-avatar">◈</div>
                    <div>
                      <div className="wallet-address">
                        {displayedAccount}
                      </div>
                      <div className="wallet-label">
                        {isAdministrator ? 'Administrator' : 'Wallet connected'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={handleDisconnect}
                  >
                    Disconnect
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleConnect}
                >
                  ◈ Connect Wallet
                </button>
              )}
            </div>
          </header>

          {activeSection !== 'dashboard' && (
            <button
              type="button"
              className="btn btn-secondary back-button"
              onClick={() => navigateTo('dashboard')}
            >
              ← Back to Dashboard
            </button>
          )}

          {activeSection === 'dashboard' && (
            <>
              <section className="hero-banner">
                <div className="hero-content">
                  <span className="hero-eyebrow">
                    TRANSPARENT GIVING. REAL IMPACT.
                  </span>

                  <h2>
                    Giving with purpose.
                    <br />
                    <span>Impact with transparency.</span>
                  </h2>

                  <p>
                    Support meaningful causes through secure, transparent
                    blockchain donations.
                  </p>

                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => navigateTo('donate')}
                  >
                    Make a Donation →
                  </button>
                </div>

                <div className="hero-art">
                  <img
                    src="/charity-dashboard-hero.png"
                    alt="Charity Donation Tracker — giving, supporting and making an impact"
                    className="hero-image"
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'contain',
                      display: 'block',
                    }}
                  />
                </div>
              </section>

              <section className="balance-overview">
                <div className="balance-main">
                  <div className="balance-icon">◈</div>
                  <div>
                    <div className="balance-label">
                      Total Charity Wallet Balance
                    </div>

                    <div className="balance-amount">
                      {showBalance
                        ? charityBalance !== null
                          ? `${Number(charityBalance).toFixed(6)} ETH`
                          : 'Connect wallet to load balance'
                        : '•••••••• ETH'}
                    </div>

                    <div className="balance-converted">
                      Shared charity smart contract balance
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowBalance(value => !value)}
                >
                  {showBalance ? '🙈 Hide balance' : '👁 Show balance'}
                </button>
              </section>

              <section className="fund-section">
                <div className="section-heading">
                  <div>
                    <h2>Fund Allocation</h2>
                    <div className="section-subtitle">
                      Live accounting balances for each charity fund
                    </div>
                  </div>

                  <span className="status-badge status-success">
                    On-chain balances
                  </span>
                </div>

                <div className="fund-grid">
                  {fundCategories.map((category, index) => (
                    <article
                      className={`fund-card ${fundColours[index]}`}
                      key={category}
                    >
                      <div className="fund-card-top">
                        <div className="fund-icon">{fundIcons[index]}</div>
                        <div className="fund-name">{category}</div>
                      </div>

                      <div className="fund-amount">
                        {showFundBalances[index]
                          ? `${Number(fundBalances[index] || '0').toFixed(6)} ETH`
                          : '•••••• ETH'}
                      </div>

                      <button
                        type="button"
                        className="fund-visibility"
                        onClick={() => toggleFundVisibility(index)}
                      >
                        {showFundBalances[index] ? '🙈 Hide' : '👁 Show'}
                      </button>
                    </article>
                  ))}
                </div>

                {!account && (
                  <p className="section-subtitle">
                    Connect your wallet to load the latest fund balances.
                  </p>
                )}
              </section>

              <div className="dashboard-columns">
                <section className="panel">
                  <div className="panel-heading">
                    <h3>Recent Donations</h3>
                    <div className="panel-actions" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <button
                        type="button"
                        className="fund-visibility"
                        onClick={() => setShowRecentDonations(value => !value)}
                        aria-label={showRecentDonations ? 'Hide recent donations' : 'Show recent donations'}
                        title={showRecentDonations ? 'Hide recent donations' : 'Show recent donations'}
                      >
                        {showRecentDonations ? '🙈' : '👁'}
                      </button>
                      <button
                        type="button"
                        className="fund-visibility"
                        onClick={() => void loadDonationHistory()}
                        disabled={historyLoading}
                      >
                        Refresh
                      </button>
                    </div>
                  </div>

                  {!showRecentDonations ? (
                    <div className="empty-state">
                      Donation activity is hidden. Select the eye to reveal it.
                    </div>
                  ) : historyLoading ? (
                    <div className="loading-state">
                      Loading donation history...
                    </div>
                  ) : historyError ? (
                    <div className="error-message">{historyError}</div>
                  ) : donations.length === 0 ? (
                    <div className="empty-state">
                      No donations recorded yet.
                    </div>
                  ) : (
                    <div className="activity-list">
                      {donations.map(donation => (
                        <div
                          className="activity-item"
                          key={`${donation.transactionHash}-${donation.blockNumber}`}
                        >
                          <div className="activity-icon">↙</div>

                          <div className="activity-details">
                            <div className="activity-title">
                              {donation.causeId !== undefined
                                ? fundCategories[donation.causeId] || 'Donation'
                                : 'Charity donation'}
                            </div>

                            <div className="activity-time">
                              {donation.donorWallet.slice(0, 6)}...
                              {donation.donorWallet.slice(-4)}
                              {' · '}
                              {formatDate(donation.donatedAt)}
                            </div>
                          </div>

                          <div className="activity-value text-green">
                            +{donation.amountETH} ETH
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => navigateTo('donations')}
                  >
                    View All Donations →
                  </button>
                </section>

                <section className="panel">
                  <div className="panel-heading">
                    <h3>Recent Withdrawals & Transfers</h3>
                    <div className="panel-actions" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <button
                        type="button"
                        className="fund-visibility"
                        onClick={() => setShowRecentWithdrawals(value => !value)}
                        aria-label={showRecentWithdrawals ? 'Hide recent withdrawals and transfers' : 'Show recent withdrawals and transfers'}
                        title={showRecentWithdrawals ? 'Hide recent withdrawals and transfers' : 'Show recent withdrawals and transfers'}
                      >
                        {showRecentWithdrawals ? '🙈' : '👁'}
                      </button>
                      <button
                        type="button"
                        className="fund-visibility"
                        onClick={() => void loadWithdrawalHistory()}
                        disabled={withdrawalHistoryLoading}
                      >
                        Refresh
                      </button>
                    </div>
                  </div>

                  {!showRecentWithdrawals ? (
                    <div className="empty-state">
                      Withdrawal and transfer activity is hidden. Select the eye to reveal it.
                    </div>
                  ) : withdrawalHistoryLoading ? (
                    <div className="loading-state">
                      Loading transfer history...
                    </div>
                  ) : withdrawalHistoryError ? (
                    <div className="error-message">
                      {withdrawalHistoryError}
                    </div>
                  ) : withdrawals.length === 0 ? (
                    <div className="empty-state">
                      No transfers recorded yet.
                    </div>
                  ) : (
                    <div className="activity-list">
                      {withdrawals.map(item => (
                        <div
                          className="activity-item"
                          key={`${item.transactionHash}-${item.logIndex}`}
                        >
                          <div className="activity-icon">↗</div>

                          <div className="activity-details">
                            <div className="activity-title">
                              {item.narration || item.action}
                            </div>

                            <div className="activity-time">
                              {item.recipientWallet.slice(0, 6)}...
                              {item.recipientWallet.slice(-4)}
                              {' · '}
                              {formatDate(item.donatedAt)}
                            </div>
                          </div>

                          <div className="activity-value text-red">
                            -{item.amountETH} ETH
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => navigateTo('transfers')}
                  >
                    View Transfer History →
                  </button>
                </section>
              </div>

              <section className="panel">
                <div className="panel-heading">
                  <h3>Quick Actions</h3>
                </div>

                <div className="quick-actions">
                  <button
                    type="button"
                    className="quick-action"
                    onClick={() => navigateTo('donate')}
                  >
                    <span className="quick-action-icon">♡</span>
                    <span>
                      <span className="quick-action-title">Donate</span>
                      <br />
                      <span className="quick-action-description">
                        Support a cause
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    className="quick-action"
                    onClick={() => navigateTo('donations')}
                  >
                    <span className="quick-action-icon">↗</span>
                    <span>
                      <span className="quick-action-title">Donations</span>
                      <br />
                      <span className="quick-action-description">
                        View donation activity
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    className="quick-action"
                    onClick={() => navigateTo('transfers')}
                  >
                    <span className="quick-action-icon">⇄</span>
                    <span>
                      <span className="quick-action-title">Transfers</span>
                      <br />
                      <span className="quick-action-description">
                        Charity fund records
                      </span>
                    </span>
                  </button>

                  {isAdministrator && (
                    <button
                      type="button"
                      className="quick-action"
                      onClick={() => navigateTo('administrators')}
                    >
                      <span className="quick-action-icon">♙</span>
                      <span>
                        <span className="quick-action-title">
                          Administrators
                        </span>
                        <br />
                        <span className="quick-action-description">
                          Manage authorized wallets
                        </span>
                      </span>
                    </button>
                  )}
                </div>
              </section>
            </>
          )}

          {activeSection === 'donate' && (
            <section className="form-panel section-page">
              <div className="section-page-heading">
                <span className="section-kicker">SUPPORT A CHARITY FUND</span>
                <h2>Make a Donation</h2>
                <p className="form-description">
                  Select a charity fund, enter your donation amount and include a
                  short narration. Your donation will be recorded on the
                  Sepolia blockchain.
                </p>
              </div>

              <div className="form-group">
                <label htmlFor="donation-cause">Select Charity Fund</label>
                <select
                  id="donation-cause"
                  className="form-control"
                  value={selectedCause}
                  onChange={event => setSelectedCause(event.target.value)}
                >
                  {fundCategories.map(category => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="donation-amount">Donation Amount (ETH)</label>
                <input
                  id="donation-amount"
                  className="form-control"
                  type="number"
                  min="0"
                  step="any"
                  placeholder="Enter amount"
                  value={amount}
                  onChange={event => setAmount(event.target.value)}
                />
              </div>

              <div className="form-group">
                <label htmlFor="donation-narration">Donation Narration</label>
                <textarea
                  id="donation-narration"
                  className="form-control"
                  placeholder="Briefly describe your donation (maximum 280 bytes)"
                  value={donationNarration}
                  onChange={event => setDonationNarration(event.target.value)}
                  maxLength={280}
                  rows={3}
                />
              </div>

              <button
                type="button"
                className="btn btn-primary btn-full"
                onClick={() => void handleDonate()}
                disabled={isDonating}
              >
                {isDonating ? 'Processing donation...' : 'Donate Now'}
              </button>

              {message && (
                <p className="success-message" role="status">
                  {message}
                </p>
              )}
            </section>
          )}

          {activeSection === 'donations' && (
            <section className="panel section-page">
              <div className="panel-heading">
                <div>
                  <span className="section-kicker">TRANSPARENT RECORDS</span>
                  <h2>Donation History</h2>
                  <div className="section-subtitle">
                    Your latest recorded charity donations
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void loadDonationHistory()}
                  disabled={historyLoading}
                >
                  Refresh
                </button>
              </div>

              {historyLoading ? (
                <div className="loading-state">
                  Loading donation history...
                </div>
              ) : historyError ? (
                <div className="error-message">{historyError}</div>
              ) : donations.length === 0 ? (
                <div className="empty-state">
                  No donations recorded yet.
                </div>
              ) : (
                <div className="table-wrapper">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Donor</th>
                        <th>Cause</th>
                        <th>Amount</th>
                        <th>Narration</th>
                        <th>Date</th>
                        <th>Transaction</th>
                      </tr>
                    </thead>
                    <tbody>{renderDonationRows()}</tbody>
                  </table>
                </div>
              )}

              <p className="table-note">
                Showing the latest five donation records.
              </p>
            </section>
          )}

          {activeSection === 'transfers' && (
            <>
              <section className="form-panel section-page">
                <div className="section-page-heading">
                  <span className="section-kicker">ADMINISTRATOR WORKSPACE</span>
                  <div className="panel-heading">
                    <h2>Charity Fund Transfers</h2>
                    <span className="admin-tag">Administrator Only</span>
                  </div>
                  <p className="form-description">
                    Transfer general funds, cause-specific funds or all
                    available charity funds to a destination wallet.
                  </p>
                </div>

                {!account ? (
                  <p className="error-message">
                    Connect your administrator wallet to access fund transfers.
                  </p>
                ) : !isAdministrator ? (
                  <p className="error-message">
                    Your connected wallet is not registered as a charity
                    administrator. Transfer access is restricted.
                  </p>
                ) : (
                  <>
                    <div className="form-group">
                      <label htmlFor="recipient-address">
                        Destination Wallet Address
                      </label>
                      <input
                        id="recipient-address"
                        type="text"
                        className="form-control"
                        placeholder="Enter recipient's Ethereum address"
                        value={recipientAddress}
                        onChange={event =>
                          setRecipientAddress(event.target.value)
                        }
                      />
                    </div>

                    <div className="form-group">
                      <label htmlFor="transfer-category">
                        Select Fund to Transfer
                      </label>
                      <select
                        id="transfer-category"
                        className="form-control"
                        value={transferFundCategory}
                        onChange={event =>
                          setTransferFundCategory(event.target.value)
                        }
                      >
                        {fundCategories.map((category, index) => (
                          <option key={index} value={String(index)}>
                            {category}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="form-group">
                      <label htmlFor="transfer-amount">
                        Transfer Amount (ETH)
                      </label>
                      <input
                        id="transfer-amount"
                        type="number"
                        min="0"
                        step="any"
                        className="form-control"
                        placeholder="Enter transfer amount"
                        value={withdrawAmount}
                        onChange={event =>
                          setWithdrawAmount(event.target.value)
                        }
                      />
                    </div>

                    <div className="form-group">
                      <label htmlFor="transfer-narration">
                        Transfer Narration
                      </label>
                      <textarea
                        id="transfer-narration"
                        className="form-control"
                        placeholder="Explain the purpose of this transfer (maximum 280 bytes)"
                        value={transferNarration}
                        onChange={event =>
                          setTransferNarration(event.target.value)
                        }
                        maxLength={280}
                        rows={3}
                      />
                    </div>

                    <button
                      type="button"
                      className="btn btn-primary btn-full"
                      onClick={() => void handleWithdraw(false)}
                      disabled={isWithdrawing}
                    >
                      {isWithdrawing
                        ? 'Processing transaction...'
                        : 'Transfer Selected Funds'}
                    </button>

                    <button
                      type="button"
                      className="btn btn-danger btn-full transfer-all-button"
                      onClick={() => {
                        const confirmed = window.confirm(
                          'You are about to transfer ALL available charity funds to the destination wallet. Do you want to continue?'
                        );

                        if (confirmed) {
                          void handleWithdraw(true);
                        }
                      }}
                      disabled={isWithdrawing}
                    >
                      {isWithdrawing
                        ? 'Processing transaction...'
                        : 'Transfer ALL Charity Funds'}
                    </button>
                  </>
                )}

                {withdrawMessage && (
                  <p className="success-message" role="status">
                    {withdrawMessage}
                  </p>
                )}
              </section>

              <section className="panel section-page">
                <div className="panel-heading">
                  <div>
                    <h2>Withdrawal & Transfer History</h2>
                    <div className="section-subtitle">
                      Outgoing charity funds recorded on the blockchain
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => void loadWithdrawalHistory()}
                    disabled={withdrawalHistoryLoading}
                  >
                    Refresh
                  </button>
                </div>

                {withdrawalHistoryLoading ? (
                  <div className="loading-state">
                    Loading withdrawal history...
                  </div>
                ) : withdrawalHistoryError ? (
                  <div className="error-message">
                    {withdrawalHistoryError}
                  </div>
                ) : withdrawals.length === 0 ? (
                  <div className="empty-state">
                    No withdrawals or transfers recorded yet.
                  </div>
                ) : (
                  <div className="table-wrapper">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Action</th>
                          <th>Recipient</th>
                          <th>Fund</th>
                          <th>Amount</th>
                          <th>Date</th>
                          <th>Transaction</th>
                        </tr>
                      </thead>
                      <tbody>{renderWithdrawalRows()}</tbody>
                    </table>
                  </div>
                )}

                <p className="table-note">
                  Showing the latest five withdrawal and transfer records.
                </p>
              </section>
            </>
          )}

          {activeSection === 'administrators' && (
            <section className="admin-panel section-page">
              <div className="admin-heading">
                <div>
                  <span className="section-kicker">ACCESS CONTROL</span>
                  <h2>Administrator Management</h2>
                </div>
                <span className="admin-tag">Restricted Access</span>
              </div>

              {!account ? (
                <p className="form-description">
                  Connect an administrator wallet to view administrator
                  management.
                </p>
              ) : !isAdministrator ? (
                <p className="error-message">
                  Only registered administrators can access this section.
                </p>
              ) : (
                <>
                  <div className="admin-summary">
                    <div>
                      <span className="balance-label">
                        Primary Administrator
                      </span>
                      <strong>{primaryAdministrator}</strong>
                    </div>
                    <div>
                      <span className="balance-label">
                        Registered Administrators
                      </span>
                      <strong>{administrators.length} / 4</strong>
                    </div>
                  </div>

                  <h3 className="subsection-title">
                    Authorized Wallets
                  </h3>

                  <div className="admin-list">
                    {administrators.map(admin => (
                      <div className="admin-list-item" key={admin}>
                        <span className="admin-address">{admin}</span>
                        {admin.toLowerCase() ===
                          primaryAdministrator.toLowerCase() && (
                          <span className="admin-tag">Primary</span>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="admin-management-grid">
                    <div className="admin-management-card">
                      <h3>Add Administrator</h3>
                      <div className="form-group">
                        <label htmlFor="new-administrator">
                          Wallet Address
                        </label>
                        <input
                          id="new-administrator"
                          type="text"
                          className="form-control"
                          placeholder="Enter administrator wallet address"
                          value={newAdministrator}
                          onChange={event =>
                            setNewAdministrator(event.target.value)
                          }
                        />
                      </div>

                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => void handleAddAdministrator()}
                        disabled={isManagingAdministrators}
                      >
                        Add Administrator
                      </button>
                    </div>

                    {isPrimaryAdministrator && (
                      <>
                        <div className="admin-management-card">
                          <h3>Remove Administrator</h3>
                          <div className="form-group">
                            <label htmlFor="remove-administrator">
                              Select Administrator
                            </label>
                            <select
                              id="remove-administrator"
                              className="form-control"
                              value={administratorToRemove}
                              onChange={event =>
                                setAdministratorToRemove(event.target.value)
                              }
                            >
                              <option value="">
                                Select administrator to remove
                              </option>
                              {administrators
                                .filter(
                                  admin =>
                                    admin.toLowerCase() !==
                                    primaryAdministrator.toLowerCase()
                                )
                                .map(admin => (
                                  <option key={admin} value={admin}>
                                    {admin}
                                  </option>
                                ))}
                            </select>
                          </div>

                          <button
                            type="button"
                            className="btn btn-danger"
                            onClick={() => void handleRemoveAdministrator()}
                            disabled={isManagingAdministrators}
                          >
                            Remove Administrator
                          </button>
                        </div>

                        <div className="admin-management-card">
                          <h3>Transfer Primary Administrator Role</h3>
                          <div className="form-group">
                            <label htmlFor="new-primary-administrator">
                              Select New Primary Administrator
                            </label>
                            <select
                              id="new-primary-administrator"
                              className="form-control"
                              value={newPrimaryAdministrator}
                              onChange={event =>
                                setNewPrimaryAdministrator(event.target.value)
                              }
                            >
                              <option value="">
                                Select a registered administrator
                              </option>
                              {administrators
                                .filter(
                                  admin =>
                                    admin.toLowerCase() !==
                                    account.toLowerCase()
                                )
                                .map(admin => (
                                  <option key={admin} value={admin}>
                                    {admin}
                                  </option>
                                ))}
                            </select>
                          </div>

                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() =>
                              void handleTransferPrimaryAdministrator()
                            }
                            disabled={isManagingAdministrators}
                          >
                            Transfer Primary Role
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </>
              )}

              {adminManagementMessage && (
                <p className="success-message" role="status">
                  {adminManagementMessage}
                </p>
              )}
            </section>
          )}

          <footer className="dashboard-footer">
            CharityChain © 2026 — Giving with transparency.
            <br />
            Powered by the Ethereum Sepolia Network.
          </footer>
        </div>
      </div>
    </main>
  );
}
