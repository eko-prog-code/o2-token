import React, { useState, useEffect, useCallback } from 'react';
import { ethers } from 'ethers';
import logo from './assets/logo.png'; 
import './App.css';
import { CopyToClipboard } from 'react-copy-to-clipboard';

// Icons
import { 
  Copy, Search, RefreshCw, ExternalLink, ArrowUp, ArrowDown, 
  Wallet, Users, BarChart3, Send, History, Eye, EyeOff,
  AlertCircle, CheckCircle, XCircle, Loader, Clock, X, TrendingUp
} from 'lucide-react';

// Contract ABI
const contractABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function transferFrom(address from, address to, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "event Transfer(address indexed from, address indexed to, uint256 value)",
  "event Approval(address indexed owner, address indexed spender, uint256 value)",
  "function owner() view returns (address)",
  "function getTokenInfo() view returns (string, string, uint8, uint256, uint256, uint256, string, address, uint256, uint256, bool)",
  "function getAllHoldersData() view returns (address[], uint256[])",
  "function getHoldersCount() view returns (uint256)",
  "function getUserTransactions(address user, uint256 limit) view returns (tuple(address from, address to, uint256 value, uint256 timestamp, uint256 blockNumber, uint8 txType, bytes32 txHash)[])",
  "function getUserTransactionCount(address user) view returns (uint256)",
  "function getLatestTransactions() view returns (tuple(address from, address to, uint256 value, uint256 timestamp, uint256 blockNumber, uint8 txType, bytes32 txHash)[])",
  "function getTotalTransactionCount() view returns (uint256)",
  "function taxFee() view returns (uint256)",
  "function tagline() view returns (string)",
  "function paused() view returns (bool)",
  "function MAX_SUPPLY() view returns (uint256)"
];

// Configuration
const PLASMA_MAINNET_RPC = "https://rpc.plasma.to";
const PLASMA_CHAIN_ID = 9745;
const CONTRACT_ADDRESS = "0xBf8B9094981a4dA210528623cB400f49Da9E6bB3"; // GANTI dengan address contract setelah deploy
const TOKEN_DECIMALS = 18;
const TOKEN_SYMBOL = "O2";
const TOKEN_NAME = "O2 Token";

// Helper functions
const formatNumber = (num) => {
  try {
    if (num === null || num === undefined || num === '') return '0';
    const number = typeof num === 'string' ? parseFloat(num) : num;
    if (isNaN(number)) return '0';
    return number.toLocaleString('id-ID', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 6
    });
  } catch {
    return '0';
  }
};

const formatBalance = (balance) => {
  try {
    if (!balance || balance === '0') return '0';
    const balanceNumber = parseFloat(balance);
    if (isNaN(balanceNumber)) return '0';
    if (balanceNumber < 0.000001 && balanceNumber > 0) {
      return balanceNumber.toExponential(4);
    }
    return balanceNumber.toLocaleString('id-ID', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 6
    });
  } catch {
    return balance || '0';
  }
};

const formatTimestamp = (timestamp) => {
  try {
    if (!timestamp || timestamp === 0) {
      return { date: '-', time: '-', full: '-' };
    }
    
    const date = new Date(Number(timestamp) * 1000);
    
    if (isNaN(date.getTime())) {
      return { date: '-', time: '-', full: '-' };
    }
    
    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const year = date.getFullYear();
    const hours = date.getHours().toString().padStart(2, '0');
    const minutes = date.getMinutes().toString().padStart(2, '0');
    const seconds = date.getSeconds().toString().padStart(2, '0');
    
    return {
      date: `${day}/${month}/${year}`,
      time: `${hours}:${minutes}:${seconds}`,
      full: `${day}/${month}/${year} ${hours}:${minutes}:${seconds}`
    };
  } catch {
    return { date: '-', time: '-', full: '-' };
  }
};

const getTxTypeLabel = (txType) => {
  const types = {
    0: 'Transfer',
    1: 'Mint',
    2: 'Burn',
    3: 'Tax',
    4: 'Batch'
  };
  return types[txType] || 'Unknown';
};

const getTxTypeClass = (txType) => {
  const classes = {
    0: 'tx-transfer',
    1: 'tx-mint',
    2: 'tx-burn',
    3: 'tx-tax',
    4: 'tx-batch'
  };
  return classes[txType] || 'tx-unknown';
};

const safeContractCall = async (func, ...args) => {
  try {
    const result = await func(...args);
    return result;
  } catch (error) {
    console.error(`Contract call error:`, error.message);
    return null;
  }
};

const App = () => {
  // State
  const [account, setAccount] = useState('');
  const [provider, setProvider] = useState(null);
  const [contract, setContract] = useState(null);
  const [balance, setBalance] = useState('0');
  const [isOwner, setIsOwner] = useState(false);
  const [networkName, setNetworkName] = useState('Plasma Mainnet');
  
  // Token Info
  const [tokenInfo, setTokenInfo] = useState({
    name: TOKEN_NAME,
    symbol: TOKEN_SYMBOL,
    decimals: TOKEN_DECIMALS,
    totalSupply: '0',
    maxSupply: '7000000',
    taxFee: '10%',
    owner: '',
    holdersCount: 0,
    totalTransactions: 0,
    isPaused: false,
    tagline: ''
  });
  
  // Transfer State
  const [recipient, setRecipient] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  
  // Holders State
  const [holders, setHolders] = useState([]);
  const [loadingHolders, setLoadingHolders] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  
  // Transactions State
  const [userTransactions, setUserTransactions] = useState([]);
  const [latestTransactions, setLatestTransactions] = useState([]);
  const [loadingTransactions, setLoadingTransactions] = useState(false);
  const [selectedHolderTx, setSelectedHolderTx] = useState(null);
  const [showTxModal, setShowTxModal] = useState(false);
  
  // UI State
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isLoading, setIsLoading] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [splashOpacity, setSplashOpacity] = useState(1);
  const [notification, setNotification] = useState({ message: '', type: '' });
  const [connectionStatus, setConnectionStatus] = useState('disconnected');
  const [showBalance, setShowBalance] = useState(true);
  const [showNetworkAlert, setShowNetworkAlert] = useState(false);

  // Initialize
  useEffect(() => {
    const init = async () => {
      try {
        if (window.ethereum) {
          const web3Provider = new ethers.BrowserProvider(window.ethereum);
          setProvider(web3Provider);
          
          try {
            const network = await web3Provider.getNetwork();
            if (Number(network.chainId) !== PLASMA_CHAIN_ID) {
              setShowNetworkAlert(true);
              showNotification(`Please switch to Plasma Mainnet (Chain ID: ${PLASMA_CHAIN_ID})`, 'warning');
            } else {
              setNetworkName('Plasma Mainnet');
            }
          } catch (networkError) {
            console.log("Network check error:", networkError);
          }
          
          const tokenContract = new ethers.Contract(
            CONTRACT_ADDRESS,
            contractABI,
            web3Provider
          );
          setContract(tokenContract);
          
          await loadTokenInfo(tokenContract);
          
          const accounts = await web3Provider.listAccounts();
          if (accounts.length > 0) {
            const userAccount = accounts[0].address;
            setAccount(userAccount);
            await loadUserData(userAccount, tokenContract);
          }
          
          setConnectionStatus('connected');
          
        } else {
          console.log("No MetaMask, using JsonRpcProvider");
          const jsonProvider = new ethers.JsonRpcProvider(PLASMA_MAINNET_RPC);
          setProvider(jsonProvider);
          
          const tokenContract = new ethers.Contract(
            CONTRACT_ADDRESS,
            contractABI,
            jsonProvider
          );
          setContract(tokenContract);
          
          await loadTokenInfo(tokenContract);
          setConnectionStatus('connected_readonly');
        }
        
      } catch (error) {
        console.error("Initialization error:", error);
        showNotification('Failed to initialize app', 'error');
        setConnectionStatus('error');
      }
    };
    
    init();
    
    const timer = setTimeout(() => {
      setSplashOpacity(0);
      setTimeout(() => setShowSplash(false), 500);
    }, 2000);
    
    return () => clearTimeout(timer);
  }, []);

  // Load token info
  const loadTokenInfo = async (contractInstance) => {
    try {
      const [name, symbol, decimals, totalSupply, maxSupply, taxFee, tagline, owner, holdersCount] = await Promise.all([
        safeContractCall(contractInstance.name),
        safeContractCall(contractInstance.symbol),
        safeContractCall(contractInstance.decimals),
        safeContractCall(contractInstance.totalSupply),
        safeContractCall(contractInstance.MAX_SUPPLY),
        safeContractCall(contractInstance.taxFee),
        safeContractCall(contractInstance.tagline),
        safeContractCall(contractInstance.owner),
        safeContractCall(contractInstance.getHoldersCount)
      ]);
      
      setTokenInfo(prev => ({
        ...prev,
        name: name || TOKEN_NAME,
        symbol: symbol || TOKEN_SYMBOL,
        decimals: decimals ? Number(decimals) : TOKEN_DECIMALS,
        totalSupply: totalSupply ? ethers.formatUnits(totalSupply, TOKEN_DECIMALS) : '0',
        maxSupply: maxSupply ? ethers.formatUnits(maxSupply, TOKEN_DECIMALS) : '7000000',
        taxFee: taxFee ? `${(Number(taxFee) / 100).toFixed(1)}%` : '10%',
        tagline: tagline || "Oxygen is Vital. Never Sell. It's Not About Riches, It's About Wealth",
        owner: owner || '',
        holdersCount: holdersCount ? Number(holdersCount) : 0
      }));
      
      await loadHoldersData(contractInstance);
      await loadLatestTransactions(contractInstance);
      
    } catch (error) {
      console.error("Error loading token info:", error);
    }
  };

  // Load holders data
  const loadHoldersData = async (contractInstance) => {
    try {
      setLoadingHolders(true);
      
      const result = await safeContractCall(contractInstance.getAllHoldersData);
      
      if (result) {
        const [addresses, balances] = result;
        const holdersList = [];
        
        for (let i = 0; i < addresses.length; i++) {
          const address = addresses[i];
          const balanceWei = balances[i];
          const balanceFormatted = ethers.formatUnits(balanceWei, TOKEN_DECIMALS);
          const balanceNum = parseFloat(balanceFormatted);
          
          if (!isNaN(balanceNum)) {
            holdersList.push({
              address,
              formattedAddress: `${address.substring(0, 6)}...${address.substring(address.length - 4)}`,
              balance: balanceFormatted,
              balanceNum,
              isOwner: address.toLowerCase() === tokenInfo.owner?.toLowerCase(),
              isCurrentUser: account && address.toLowerCase() === account.toLowerCase()
            });
          }
        }
        
        holdersList.sort((a, b) => b.balanceNum - a.balanceNum);
        
        const totalBalance = holdersList.reduce((sum, holder) => sum + holder.balanceNum, 0);
        holdersList.forEach(holder => {
          holder.percentage = totalBalance > 0 ? (holder.balanceNum / totalBalance * 100).toFixed(2) : '0.00';
        });
        
        setHolders(holdersList);
      }
      
    } catch (error) {
      console.error("Error loading holders:", error);
    } finally {
      setLoadingHolders(false);
    }
  };

  // Load latest transactions
  const loadLatestTransactions = async (contractInstance) => {
    try {
      const transactions = await safeContractCall(contractInstance.getLatestTransactions);
      
      if (transactions) {
        const formattedTx = transactions.map(tx => ({
          from: tx.from,
          to: tx.to,
          value: ethers.formatUnits(tx.value, TOKEN_DECIMALS),
          timestamp: Number(tx.timestamp),
          blockNumber: Number(tx.blockNumber),
          txType: Number(tx.txType),
          txHash: tx.txHash,
          formattedFrom: `${tx.from.substring(0, 6)}...${tx.from.substring(38)}`,
          formattedTo: `${tx.to.substring(0, 6)}...${tx.to.substring(38)}`
        }));
        
        setLatestTransactions(formattedTx);
      }
      
    } catch (error) {
      console.error("Error loading latest transactions:", error);
    }
  };

  // Load user data
  const loadUserData = async (userAccount, contractInstance) => {
    try {
      const userBalance = await safeContractCall(contractInstance.balanceOf, userAccount);
      if (userBalance) {
        setBalance(ethers.formatUnits(userBalance, TOKEN_DECIMALS));
      }
      
      const ownerAddress = await safeContractCall(contractInstance.owner);
      if (ownerAddress && userAccount) {
        setIsOwner(ownerAddress.toLowerCase() === userAccount.toLowerCase());
      }
      
      await loadUserTransactions(userAccount, contractInstance);
      
    } catch (error) {
      console.error("Error loading user data:", error);
    }
  };

  // Load user transactions
  const loadUserTransactions = async (userAccount, contractInstance) => {
    try {
      setLoadingTransactions(true);
      
      const transactions = await safeContractCall(
        contractInstance.getUserTransactions, 
        userAccount, 
        3
      );
      
      if (transactions) {
        const formattedTx = transactions.map(tx => ({
          from: tx.from,
          to: tx.to,
          value: ethers.formatUnits(tx.value, TOKEN_DECIMALS),
          timestamp: Number(tx.timestamp),
          blockNumber: Number(tx.blockNumber),
          txType: Number(tx.txType),
          txHash: tx.txHash,
          formattedFrom: `${tx.from.substring(0, 6)}...${tx.from.substring(38)}`,
          formattedTo: `${tx.to.substring(0, 6)}...${tx.to.substring(38)}`
        }));
        
        setUserTransactions(formattedTx);
      }
      
    } catch (error) {
      console.error("Error loading user transactions:", error);
    } finally {
      setLoadingTransactions(false);
    }
  };

  // Load holder transactions
  const loadHolderTransactions = async (holderAddress) => {
    try {
      if (!contract) return;
      
      const transactions = await safeContractCall(
        contract.getUserTransactions, 
        holderAddress, 
        3
      );
      
      if (transactions) {
        const formattedTx = transactions.map(tx => ({
          from: tx.from,
          to: tx.to,
          value: ethers.formatUnits(tx.value, TOKEN_DECIMALS),
          timestamp: Number(tx.timestamp),
          blockNumber: Number(tx.blockNumber),
          txType: Number(tx.txType),
          txHash: tx.txHash,
          formattedFrom: `${tx.from.substring(0, 6)}...${tx.from.substring(38)}`,
          formattedTo: `${tx.to.substring(0, 6)}...${tx.to.substring(38)}`
        }));
        
        setSelectedHolderTx({
          address: holderAddress,
          transactions: formattedTx
        });
        setShowTxModal(true);
      }
      
    } catch (error) {
      console.error("Error loading holder transactions:", error);
      showNotification('Failed to load transactions', 'error');
    }
  };

  // Connect wallet
  const connectWallet = async () => {
    try {
      if (!window.ethereum) {
        showNotification('Please install MetaMask!', 'error');
        return;
      }
      
      setIsLoading(true);
      setConnectionStatus('connecting');
      
      if (showNetworkAlert) {
        try {
          await window.ethereum.request({
            method: 'wallet_switchEthereumChain',
            params: [{ chainId: `0x${PLASMA_CHAIN_ID.toString(16)}` }],
          });
          setShowNetworkAlert(false);
          showNotification('Switched to Plasma Network', 'success');
        } catch (error) {
          if (error.code === 4902) {
            await window.ethereum.request({
              method: 'wallet_addEthereumChain',
              params: [{
                chainId: `0x${PLASMA_CHAIN_ID.toString(16)}`,
                chainName: 'Plasma Mainnet Beta',
                nativeCurrency: { name: 'XPL', symbol: 'XPL', decimals: 18 },
                rpcUrls: [PLASMA_MAINNET_RPC],
                blockExplorerUrls: ['https://plasmascan.to/']
              }]
            });
            setShowNetworkAlert(false);
            showNotification('Plasma Network added', 'success');
          } else {
            showNotification('Failed to switch network: ' + error.message, 'error');
          }
        }
      }
      
      const accounts = await window.ethereum.request({
        method: 'eth_requestAccounts'
      });
      
      const userAccount = accounts[0];
      setAccount(userAccount);
      
      const web3Provider = new ethers.BrowserProvider(window.ethereum);
      const tokenContract = new ethers.Contract(
        CONTRACT_ADDRESS,
        contractABI,
        web3Provider
      );
      
      setProvider(web3Provider);
      setContract(tokenContract);
      
      await loadUserData(userAccount, tokenContract);
      await loadTokenInfo(tokenContract);
      
      setConnectionStatus('connected');
      showNotification('Wallet connected successfully', 'success');
      
    } catch (error) {
      console.error("Error connecting wallet:", error);
      showNotification('Failed to connect: ' + error.message, 'error');
      setConnectionStatus('error');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle transfer
  const handleTransfer = async () => {
    if (!account || !contract) {
      showNotification('Please connect wallet first', 'error');
      return;
    }
    
    if (!recipient || !ethers.isAddress(recipient)) {
      showNotification('Invalid recipient address', 'error');
      return;
    }
    
    if (!transferAmount || parseFloat(transferAmount) <= 0) {
      showNotification('Please enter a valid amount', 'error');
      return;
    }
    
    if (parseFloat(transferAmount) > parseFloat(balance)) {
      showNotification('Insufficient balance', 'error');
      return;
    }
    
    try {
      setIsLoading(true);
      showNotification('Processing transfer...', 'info');
      
      const signer = await provider.getSigner();
      const contractWithSigner = contract.connect(signer);
      
      const amount = ethers.parseUnits(transferAmount, TOKEN_DECIMALS);
      const tx = await contractWithSigner.transfer(recipient, amount);
      
      showNotification('Transaction sent. Waiting for confirmation...', 'info');
      
      await tx.wait();
      
      showNotification('Transfer successful!', 'success');
      
      setRecipient('');
      setTransferAmount('');
      
      await loadUserData(account, contract);
      await loadHoldersData(contract);
      await loadLatestTransactions(contract);
      
    } catch (error) {
      console.error("Transfer error:", error);
      showNotification('Transfer failed: ' + error.message, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // Show notification
  const showNotification = (message, type = 'info', duration = 3000) => {
    setNotification({ message, type });
    setTimeout(() => setNotification({ message: '', type: '' }), duration);
  };

  // Refresh all data
  const refreshAllData = async () => {
    try {
      setIsLoading(true);
      showNotification('Refreshing data...', 'info');
      
      if (contract) {
        await loadTokenInfo(contract);
        if (account) {
          await loadUserData(account, contract);
        }
      }
      
      showNotification('Data refreshed successfully', 'success');
      
    } catch (error) {
      console.error("Refresh error:", error);
      showNotification('Failed to refresh data', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // Open Plasma Scan
  const openPlasmaScan = (address) => {
    if (!address) return;
    window.open(`https://plasmascan.to/address/${address}`, '_blank');
  };

  // Filter holders
  const filteredHolders = searchTerm 
    ? holders.filter(holder =>
        holder.address.toLowerCase().includes(searchTerm.toLowerCase()) ||
        holder.formattedAddress.toLowerCase().includes(searchTerm.toLowerCase())
      )
    : holders.slice(0, 10);

  // Render
  return (
    <>
      {/* Splash Screen */}
      {showSplash && (
        <div className="splash-screen" style={{ opacity: splashOpacity }}>
          <div className="splash-content">
            <img src={logo} alt="O2 Logo" className="splash-logo" />
            <div className="splash-tagline">
              <p>Oxygen is Vital. Never Sell.</p>
              <p>It's Not About Riches, It's About Wealth</p>
            </div>
            <div className="splash-loading">
              <Loader className="spinner" size={24} />
              <p>Loading O2 Token Dashboard...</p>
            </div>
          </div>
        </div>
      )}
      
      {/* Main App */}
      <div className="App" style={{ display: showSplash ? 'none' : 'block' }}>
        
        {/* Notification */}
        {notification.message && (
          <div className={`notification ${notification.type}`}>
            <div className="notification-content">
              {notification.type === 'success' && <CheckCircle size={16} />}
              {notification.type === 'error' && <XCircle size={16} />}
              {notification.type === 'info' && <AlertCircle size={16} />}
              {notification.type === 'warning' && <AlertCircle size={16} />}
              <span>{notification.message}</span>
            </div>
            <button 
              className="notification-close"
              onClick={() => setNotification({ message: '', type: '' })}
            >
              ×
            </button>
          </div>
        )}

        {/* Transaction Modal */}
        {showTxModal && selectedHolderTx && (
          <div className="modal-overlay" onClick={() => setShowTxModal(false)}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3>Recent Transactions</h3>
                <button className="modal-close" onClick={() => setShowTxModal(false)}>
                  <X size={20} />
                </button>
              </div>
              <div className="modal-body">
                <div className="modal-address">
                  Address: {selectedHolderTx.address.substring(0, 10)}...{selectedHolderTx.address.substring(34)}
                </div>
                {selectedHolderTx.transactions.length > 0 ? (
                  <div className="transactions-list">
                    {selectedHolderTx.transactions.map((tx, idx) => (
                      <div key={idx} className="transaction-item">
                        <div className="tx-header">
                          <span className={`tx-type ${getTxTypeClass(tx.txType)}`}>
                            {getTxTypeLabel(tx.txType)}
                          </span>
                          <span className="tx-time">{formatTimestamp(tx.timestamp).full}</span>
                        </div>
                        <div className="tx-details">
                          <div className="tx-from-to">
                            <span>From: {tx.formattedFrom}</span>
                            <span>To: {tx.formattedTo}</span>
                          </div>
                          <div className="tx-amount">
                            {formatBalance(tx.value)} {TOKEN_SYMBOL}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="no-transactions">
                    <p>No transactions found</p>
                  </div>
                )}
                <button 
                  className="view-all-btn"
                  onClick={() => openPlasmaScan(selectedHolderTx.address)}
                >
                  View All on Plasma Scan
                </button>
              </div>
            </div>
          </div>
        )}
        
        {/* Header */}
        <header className="App-header">
          <div className="header-left">
            <div className="logo-title">
              <img src={logo} alt="O2 Logo" className="logo" />
              <div>
                <h1>{tokenInfo.name}</h1>
                <div className="network-info">
                  <p className="network">{networkName}</p>
                  <div className={`connection-status ${connectionStatus}`}>
                    {connectionStatus === 'connected' && '✓ Connected'}
                    {connectionStatus === 'connected_readonly' && '👁 Read Only'}
                    {connectionStatus === 'connecting' && '↻ Connecting...'}
                    {connectionStatus === 'disconnected' && '✗ Disconnected'}
                    {connectionStatus === 'error' && '⚠ Error'}
                  </div>
                </div>
              </div>
            </div>
            
            <div className="tagline">
              <p>"{tokenInfo.tagline}"</p>
            </div>
            
            <div className="contract-info">
              <span>Contract: {CONTRACT_ADDRESS.substring(0, 10)}...{CONTRACT_ADDRESS.substring(34)}</span>
              <CopyToClipboard text={CONTRACT_ADDRESS}>
                <button 
                  className="copy-btn"
                  onClick={() => showNotification('Contract address copied', 'success')}
                >
                  <Copy size={12} />
                </button>
              </CopyToClipboard>
            </div>
          </div>
          
          <div className="wallet-section">
            {!account ? (
              <button onClick={connectWallet} className="connect-btn" disabled={isLoading}>
                {isLoading ? 'Connecting...' : '🌬️ Connect Wallet'}
              </button>
            ) : (
              <div className="account-info">
                <div className="account-badge">
                  {isOwner ? '👑 Owner' : '👤 Holder'}
                </div>
                <p className="address">
                  {account.substring(0, 6)}...{account.substring(38)}
                  <CopyToClipboard text={account}>
                    <button className="copy-small" onClick={() => showNotification('Address copied', 'success')}>
                      <Copy size={10} />
                    </button>
                  </CopyToClipboard>
                </p>
                <p className="balance">
                  <button 
                    className="balance-toggle"
                    onClick={() => setShowBalance(!showBalance)}
                    title={showBalance ? "Hide balance" : "Show balance"}
                  >
                    {showBalance ? <Eye size={12} /> : <EyeOff size={12} />}
                  </button>
                  {showBalance ? `${formatBalance(balance)} ${tokenInfo.symbol}` : '****'}
                </p>
              </div>
            )}
            
            <button 
              className="refresh-btn"
              onClick={refreshAllData}
              disabled={isLoading}
              title="Refresh all data"
            >
              <RefreshCw size={16} className={isLoading ? 'spinning' : ''} />
            </button>
          </div>
        </header>

        {/* Navigation */}
        <nav className="main-nav">
          <button 
            className={`nav-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            <BarChart3 size={16} /> Dashboard
          </button>
          <button 
            className={`nav-btn ${activeTab === 'transfer' ? 'active' : ''}`}
            onClick={() => setActiveTab('transfer')}
          >
            <Send size={16} /> Transfer
          </button>
          <button 
            className={`nav-btn ${activeTab === 'holders' ? 'active' : ''}`}
            onClick={() => setActiveTab('holders')}
          >
            <Users size={16} /> Holders ({tokenInfo.holdersCount})
          </button>
          <button 
            className={`nav-btn ${activeTab === 'transactions' ? 'active' : ''}`}
            onClick={() => setActiveTab('transactions')}
          >
            <History size={16} /> Transactions
          </button>
        </nav>

        {/* Main Content */}
        <main className="App-main">
          
          {/* Dashboard Tab */}
          {activeTab === 'dashboard' && (
            <div className="dashboard-grid">
              
              {/* Token Stats */}
              <div className="stats-grid">
                <div className="stat-card">
                  <h3>Total Supply</h3>
                  <p className="stat-value">{formatNumber(tokenInfo.totalSupply)} {tokenInfo.symbol}</p>
                  <p className="stat-label">Max: {formatNumber(tokenInfo.maxSupply)} {tokenInfo.symbol}</p>
                </div>
                
                <div className="stat-card">
                  <h3>Holders</h3>
                  <p className="stat-value">{tokenInfo.holdersCount}</p>
                  <p className="stat-label">Total Addresses</p>
                </div>
                
                <div className="stat-card">
                  <h3>Tax Rate</h3>
                  <p className="stat-value">{tokenInfo.taxFee}</p>
                  <p className="stat-label">On All Transfers</p>
                </div>
                
                <div className="stat-card">
                  <h3>Decimals</h3>
                  <p className="stat-value">{tokenInfo.decimals}</p>
                  <p className="stat-label">Token Precision</p>
                </div>
              </div>
              
              {/* Top Holders */}
              <div className="top-holders">
                <div className="section-header">
                  <h3>Top 10 Holders</h3>
                  <div className="section-actions">
                    <div className="search-box-inline">
                      <Search size={14} />
                      <input
                        type="text"
                        placeholder="Search address..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                      />
                    </div>
                    <button 
                      className="refresh-small"
                      onClick={() => loadHoldersData(contract)}
                      disabled={loadingHolders}
                    >
                      <RefreshCw size={12} />
                    </button>
                  </div>
                </div>
                
                {loadingHolders ? (
                  <div className="loading">Loading holders...</div>
                ) : filteredHolders.length > 0 ? (
                  <div className="holders-list">
                    {filteredHolders.map((holder, idx) => (
                      <div key={holder.address} className="holder-item">
                        <div className="holder-rank">#{idx + 1}</div>
                        <div className="holder-info">
                          <div className="holder-address-row">
                            <span className="holder-address">{holder.formattedAddress}</span>
                            {holder.isCurrentUser && <span className="you-badge">You</span>}
                            {holder.isOwner && <span className="owner-badge">Owner</span>}
                          </div>
                          <div className="holder-balance-row">
                            <span className="holder-balance">{formatBalance(holder.balance)} {tokenInfo.symbol}</span>
                            <span className="holder-percentage">{holder.percentage}%</span>
                          </div>
                        </div>
                        <div className="holder-actions">
                          <button 
                            className="action-btn"
                            onClick={() => loadHolderTransactions(holder.address)}
                            title="View transactions"
                          >
                            <Search size={14} />
                          </button>
                          <CopyToClipboard text={holder.address}>
                            <button 
                              className="action-btn"
                              onClick={() => showNotification('Address copied', 'success')}
                              title="Copy address"
                            >
                              <Copy size={14} />
                            </button>
                          </CopyToClipboard>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="no-data">
                    <p>No holders found</p>
                  </div>
                )}
              </div>
              
              {/* Latest Transactions */}
              <div className="latest-transactions">
                <div className="section-header">
                  <h3>Latest 10 Transactions</h3>
                  <button 
                    className="refresh-small"
                    onClick={() => loadLatestTransactions(contract)}
                  >
                    <RefreshCw size={12} />
                  </button>
                </div>
                
                {latestTransactions.length > 0 ? (
                  <div className="transactions-list">
                    {latestTransactions.map((tx, idx) => (
                      <div key={idx} className="transaction-item">
                        <div className="tx-header">
                          <span className={`tx-type ${getTxTypeClass(tx.txType)}`}>
                            {getTxTypeLabel(tx.txType)}
                          </span>
                          <span className="tx-time">
                            <Clock size={12} />
                            {formatTimestamp(tx.timestamp).full}
                          </span>
                        </div>
                        <div className="tx-body">
                          <div className="tx-addresses">
                            <div className="tx-address">
                              <span className="label">From:</span>
                              <span className="address">{tx.formattedFrom}</span>
                            </div>
                            <ArrowDown size={14} className="arrow" />
                            <div className="tx-address">
                              <span className="label">To:</span>
                              <span className="address">{tx.formattedTo}</span>
                            </div>
                          </div>
                          <div className="tx-amount">
                            {formatBalance(tx.value)} {TOKEN_SYMBOL}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="no-data">
                    <p>No transactions yet</p>
                  </div>
                )}
              </div>
              
              {/* Wallet Connection Prompt */}
              {!account && (
                <div className="connect-prompt">
                  <div className="connect-prompt-content">
                    <Wallet size={32} />
                    <h3>Connect Your Wallet</h3>
                    <p>Connect to view your balance and make transfers</p>
                    <button onClick={connectWallet} className="connect-btn-large">
                      Connect Wallet
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
          
          {/* Transfer Tab */}
          {activeTab === 'transfer' && (
            <>
              {account ? (
                <div className="transfer-container">
                  <div className="transfer-card">
                    <h2>Transfer {tokenInfo.symbol} Tokens</h2>
                    
                    <div className="transfer-form">
                      <div className="form-group">
                        <label>Recipient Address</label>
                        <input
                          type="text"
                          placeholder="0x..."
                          value={recipient}
                          onChange={(e) => setRecipient(e.target.value)}
                          disabled={isLoading}
                        />
                      </div>
                      
                      <div className="form-group">
                        <label>Amount ({tokenInfo.symbol})</label>
                        <input
                          type="number"
                          placeholder="0.000000"
                          value={transferAmount}
                          onChange={(e) => setTransferAmount(e.target.value)}
                          step="0.000001"
                          min="0"
                          disabled={isLoading}
                        />
                        <div className="balance-info">
                          Your balance: {formatBalance(balance)} {tokenInfo.symbol}
                          {transferAmount && parseFloat(transferAmount) > 0 && (
                            <span className="tax-warning">
                              Tax ({tokenInfo.taxFee}): {formatBalance((parseFloat(transferAmount) * 0.1).toString())} {tokenInfo.symbol}
                            </span>
                          )}
                        </div>
                      </div>
                      
                      <button 
                        className="transfer-btn"
                        onClick={handleTransfer}
                        disabled={isLoading || !recipient || !transferAmount}
                      >
                        {isLoading ? 'Processing...' : 'Transfer Now'}
                      </button>
                    </div>
                    
                    {/* User's Recent Transactions */}
                    {userTransactions.length > 0 && (
                      <div className="user-recent-tx">
                        <h3>Your Recent Transactions</h3>
                        <div className="transactions-list">
                          {userTransactions.map((tx, idx) => (
                            <div key={idx} className="transaction-item small">
                              <div className="tx-header">
                                <span className={`tx-type ${getTxTypeClass(tx.txType)}`}>
                                  {getTxTypeLabel(tx.txType)}
                                </span>
                                <span className="tx-time">{formatTimestamp(tx.timestamp).time}</span>
                              </div>
                              <div className="tx-details-small">
                                <span>{tx.formattedFrom} → {tx.formattedTo}</span>
                                <span className="amount">{formatBalance(tx.value)} {TOKEN_SYMBOL}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                        <button 
                          className="view-all-btn-small"
                          onClick={() => openPlasmaScan(account)}
                        >
                          View All on Plasma Scan
                        </button>
                      </div>
                    )}
                  </div>
                  
                  <div className="transfer-guide">
                    <h3>Important Notes</h3>
                    <ul>
                      <li>✓ Ensure recipient address is correct</li>
                      <li>✓ {tokenInfo.taxFee} tax applies to all transfers</li>
                      <li>✓ Tax is sent to contract owner</li>
                      <li>✓ You need XPL for gas fees</li>
                      <li>✓ Token will appear in wallet after confirmation</li>
                    </ul>
                    <div className="add-token-info">
                      <h4>Add Token to Wallet</h4>
                      <p>Address: {CONTRACT_ADDRESS}</p>
                      <p>Symbol: {tokenInfo.symbol}</p>
                      <p>Decimals: {tokenInfo.decimals}</p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="connect-prompt">
                  <div className="connect-prompt-content">
                    <Wallet size={48} />
                    <h3>Wallet Not Connected</h3>
                    <p>Please connect your wallet to use transfer feature</p>
                    <button onClick={connectWallet} className="connect-btn-large">
                      Connect Wallet
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
          
          {/* Holders Tab */}
          {activeTab === 'holders' && (
            <div className="holders-container">
              <div className="holders-header">
                <h2>Token Holders ({tokenInfo.holdersCount})</h2>
                <div className="holders-controls">
                  <div className="search-box">
                    <Search size={16} />
                    <input
                      type="text"
                      placeholder="Search address..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                    />
                    {searchTerm && (
                      <button 
                        className="clear-search"
                        onClick={() => setSearchTerm('')}
                      >
                        ×
                      </button>
                    )}
                  </div>
                  <button 
                    className="refresh-btn"
                    onClick={() => loadHoldersData(contract)}
                    disabled={loadingHolders}
                  >
                    <RefreshCw size={14} />
                  </button>
                </div>
              </div>
              
              {loadingHolders ? (
                <div className="loading">Loading holders...</div>
              ) : filteredHolders.length > 0 ? (
                <div className="holders-table-container">
                  <table className="holders-table">
                    <thead>
                      <tr>
                        <th>Rank</th>
                        <th>Address</th>
                        <th>Balance</th>
                        <th>%</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredHolders.map((holder, idx) => (
                        <tr key={holder.address}>
                          <td className="rank">#{searchTerm ? '-' : idx + 1}</td>
                          <td className="address-cell">
                            <div className="address-info">
                              <span>{holder.formattedAddress}</span>
                              <div className="address-badges">
                                {holder.isCurrentUser && <span className="badge you">You</span>}
                                {holder.isOwner && <span className="badge owner">Owner</span>}
                              </div>
                            </div>
                          </td>
                          <td className="balance-cell">{formatBalance(holder.balance)} {TOKEN_SYMBOL}</td>
                          <td className="percentage-cell">{holder.percentage}%</td>
                          <td className="actions-cell">
                            <button 
                              className="action-btn"
                              onClick={() => loadHolderTransactions(holder.address)}
                              title="View transactions"
                            >
                              <Search size={14} />
                            </button>
                            <CopyToClipboard text={holder.address}>
                              <button 
                                className="action-btn"
                                onClick={() => showNotification('Address copied', 'success')}
                                title="Copy address"
                              >
                                <Copy size={14} />
                              </button>
                            </CopyToClipboard>
                            <button 
                              className="action-btn"
                              onClick={() => openPlasmaScan(holder.address)}
                              title="View on explorer"
                            >
                              <ExternalLink size={14} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="no-holders">
                  <p>No holders found</p>
                </div>
              )}
            </div>
          )}
          
          {/* Transactions Tab */}
          {activeTab === 'transactions' && (
            <div className="transactions-container">
              <div className="transactions-header">
                <h2>Recent Transactions</h2>
                <button 
                  className="refresh-btn"
                  onClick={() => loadLatestTransactions(contract)}
                >
                  <RefreshCw size={14} />
                </button>
              </div>
              
              {latestTransactions.length > 0 ? (
                <div className="transactions-grid">
                  {latestTransactions.map((tx, idx) => (
                    <div key={idx} className="transaction-card">
                      <div className="tx-card-header">
                        <span className={`tx-type ${getTxTypeClass(tx.txType)}`}>
                          {getTxTypeLabel(tx.txType)}
                        </span>
                        <span className="tx-time">
                          <Clock size={12} />
                          {formatTimestamp(tx.timestamp).full}
                        </span>
                      </div>
                      <div className="tx-card-body">
                        <div className="tx-flow">
                          <div className="tx-party">
                            <span className="label">From</span>
                            <span className="address">{tx.formattedFrom}</span>
                          </div>
                          <div className="tx-arrow">
                            <ArrowDown size={20} />
                          </div>
                          <div className="tx-party">
                            <span className="label">To</span>
                            <span className="address">{tx.formattedTo}</span>
                          </div>
                        </div>
                        <div className="tx-amount-large">
                          {formatBalance(tx.value)} {TOKEN_SYMBOL}
                        </div>
                        <div className="tx-block">
                          Block: {tx.blockNumber}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="no-data">
                  <p>No transactions yet</p>
                </div>
              )}
              
              <div className="view-more">
                <button 
                  className="view-all-btn"
                  onClick={() => window.open(`https://plasmascan.to/token/${CONTRACT_ADDRESS}`, '_blank')}
                >
                  View All Transactions on Plasma Scan
                </button>
              </div>
            </div>
          )}
        </main>

        {/* Footer */}
        <footer className="App-footer">
          <div className="footer-content">
            <p>{tokenInfo.name} - Plasma Mainnet - Tax: {tokenInfo.taxFee} - Decimals: {tokenInfo.decimals}</p>
            <p className="tagline">"{tokenInfo.tagline}"</p>
            <div className="footer-links">
              <a href={`https://plasmascan.to/address/${CONTRACT_ADDRESS}`} target="_blank" rel="noopener noreferrer">
                Contract
              </a>
              <a href="https://plasma.to" target="_blank" rel="noopener noreferrer">
                Plasma Network
              </a>
            </div>
          </div>
        </footer>
      </div>
    </>
  );
};

export default App;
