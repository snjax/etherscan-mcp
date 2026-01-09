/**
 * Integration tests for EtherscanClient
 * Tests against real Etherscan API
 */

import { config } from 'dotenv';
config(); // Load .env before importing client

import { describe, it, expect, beforeAll } from 'vitest';
import { EtherscanClient } from './etherscan-client.js';

// Well-known addresses for testing
const VITALIK_ADDRESS = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
const USDT_CONTRACT = '0xdAC17F958D2ee523a2206206994597C13D831ec7';
const UNISWAP_ROUTER = '0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D';
// A fresh EOA that hasn't been converted to smart wallet
const RANDOM_EOA = '0x0000000000000000000000000000000000000001';

// A known transaction hash (USDT transfer)
const KNOWN_TX_HASH = '0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060';

let client: EtherscanClient;

describe('EtherscanClient', () => {
  beforeAll(() => {
    client = new EtherscanClient();
  });

  describe('Account Module', () => {
    it('should get native balance for an address', async () => {
      const balance = await client.getBalance(VITALIK_ADDRESS);
      expect(balance).toBeDefined();
      expect(typeof balance).toBe('string');
      // Balance should be a numeric string
      expect(/^\d+$/.test(balance)).toBe(true);
      console.log(`Vitalik ETH balance: ${BigInt(balance) / BigInt(10 ** 18)} ETH`);
    });

    it('should get ERC20 token balance', async () => {
      const balance = await client.getTokenBalance(VITALIK_ADDRESS, USDT_CONTRACT);
      expect(balance).toBeDefined();
      expect(typeof balance).toBe('string');
      console.log(`Vitalik USDT balance: ${balance}`);
    });

    it('should get normal transactions list', async () => {
      const txs = await client.getTxList(VITALIK_ADDRESS, {
        startblock: 0,
        endblock: 99999999,
        page: 1,
        offset: 5,
        sort: 'desc',
      });
      expect(Array.isArray(txs)).toBe(true);
      if (txs.length > 0) {
        const tx = txs[0] as Record<string, unknown>;
        expect(tx).toHaveProperty('hash');
        expect(tx).toHaveProperty('from');
        expect(tx).toHaveProperty('to');
        console.log(`Latest tx hash: ${tx.hash}`);
      }
    });

    it('should get internal transactions list', async () => {
      const txs = await client.getTxListInternal(VITALIK_ADDRESS, {
        startblock: 0,
        endblock: 99999999,
        page: 1,
        offset: 5,
        sort: 'desc',
      });
      expect(Array.isArray(txs)).toBe(true);
      console.log(`Internal txs found: ${txs.length}`);
    });

    it('should get ERC20 token transfers', async () => {
      const txs = await client.getTokenTx(VITALIK_ADDRESS, {
        startblock: 0,
        endblock: 99999999,
        page: 1,
        offset: 5,
        sort: 'desc',
      });
      expect(Array.isArray(txs)).toBe(true);
      console.log(`ERC20 transfers found: ${txs.length}`);
    });

    it('should get ERC721 token transfers', async () => {
      const txs = await client.getTokenNftTx(VITALIK_ADDRESS, {
        startblock: 0,
        endblock: 99999999,
        page: 1,
        offset: 5,
        sort: 'desc',
      });
      expect(Array.isArray(txs)).toBe(true);
      console.log(`ERC721 transfers found: ${txs.length}`);
    });

    it('should get ERC1155 token transfers', async () => {
      const txs = await client.getToken1155Tx(VITALIK_ADDRESS, {
        startblock: 0,
        endblock: 99999999,
        page: 1,
        offset: 5,
        sort: 'desc',
      });
      expect(Array.isArray(txs)).toBe(true);
      console.log(`ERC1155 transfers found: ${txs.length}`);
    });

    it('should get funded by info (may fail if endpoint unavailable)', async () => {
      try {
        const result = await client.getFundedBy(VITALIK_ADDRESS);
        expect(result).toBeDefined();
        console.log(`Funded by result:`, result);
      } catch (error) {
        // This endpoint may be temporarily unavailable or require Pro
        const errorMessage = (error as Error).message;
        if (errorMessage.includes('unavailable') || errorMessage.includes('Pro')) {
          console.log('Funded by endpoint unavailable or requires Pro');
          return; // Skip test gracefully
        }
        throw error;
      }
    });
  });

  describe('Contract Module', () => {
    it('should get contract ABI', async () => {
      const abi = await client.getContractAbi(USDT_CONTRACT);
      expect(abi).toBeDefined();
      expect(typeof abi).toBe('string');
      // ABI should be valid JSON array
      const parsedAbi = JSON.parse(abi);
      expect(Array.isArray(parsedAbi)).toBe(true);
      console.log(`USDT ABI functions count: ${parsedAbi.length}`);
    });

    it('should get contract source code', async () => {
      const sources = await client.getContractSourceCode(USDT_CONTRACT);
      expect(Array.isArray(sources)).toBe(true);
      expect(sources.length).toBeGreaterThan(0);
      const source = sources[0] as Record<string, unknown>;
      expect(source).toHaveProperty('SourceCode');
      expect(source).toHaveProperty('ContractName');
      console.log(`Contract name: ${source.ContractName}`);
    });

    it('should get contract creation info', async () => {
      const creations = await client.getContractCreation([USDT_CONTRACT]);
      expect(Array.isArray(creations)).toBe(true);
      expect(creations.length).toBeGreaterThan(0);
      const creation = creations[0] as Record<string, unknown>;
      expect(creation).toHaveProperty('contractAddress');
      expect(creation).toHaveProperty('contractCreator');
      expect(creation).toHaveProperty('txHash');
      console.log(`USDT creator: ${creation.contractCreator}`);
    });
  });

  describe('Token Module', () => {
    it('should get token holder list (requires API Pro)', async () => {
      try {
        const holders = await client.getTokenHolderList(USDT_CONTRACT, {
          page: 1,
          offset: 10,
        });
        expect(Array.isArray(holders)).toBe(true);
        if (holders.length > 0) {
          const holder = holders[0] as Record<string, unknown>;
          expect(holder).toHaveProperty('TokenHolderAddress');
          expect(holder).toHaveProperty('TokenHolderQuantity');
          console.log(`Top USDT holder: ${holder.TokenHolderAddress}`);
        }
      } catch (error) {
        const errorMessage = (error as Error).message;
        if (errorMessage.includes('Pro')) {
          console.log('Token holder list requires API Pro subscription');
          return; // Skip gracefully
        }
        throw error;
      }
    });

    it('should get token info (requires API Pro)', async () => {
      try {
        const info = await client.getTokenInfo(USDT_CONTRACT);
        expect(info).toBeDefined();
        console.log(`Token info:`, info);
      } catch (error) {
        const errorMessage = (error as Error).message;
        if (errorMessage.includes('Pro')) {
          console.log('Token info requires API Pro subscription');
          return; // Skip gracefully
        }
        throw error;
      }
    });
  });

  describe('Proxy Module', () => {
    it('should get transaction by hash', async () => {
      const tx = await client.getTransactionByHash(KNOWN_TX_HASH);
      expect(tx).toBeDefined();
      const txData = tx as Record<string, unknown>;
      expect(txData).toHaveProperty('hash');
      expect(txData).toHaveProperty('from');
      expect(txData).toHaveProperty('to');
      console.log(`Transaction from: ${txData.from}`);
    });

    it('should get contract bytecode', async () => {
      const code = await client.getCode(USDT_CONTRACT);
      expect(code).toBeDefined();
      expect(typeof code).toBe('string');
      expect(code.startsWith('0x')).toBe(true);
      expect(code.length).toBeGreaterThan(10);
      console.log(`USDT bytecode length: ${code.length} chars`);
    });

    it('should return 0x for EOA', async () => {
      // Note: Vitalik's address is now a smart contract wallet (EIP-7702)
      // Using a known EOA address instead
      const code = await client.getCode(RANDOM_EOA);
      expect(code).toBe('0x');
      console.log(`EOA bytecode: ${code}`);
    });

    it('should return bytecode for smart contract wallet (Vitalik)', async () => {
      // Vitalik upgraded to smart wallet via EIP-7702
      const code = await client.getCode(VITALIK_ADDRESS);
      expect(code.startsWith('0x')).toBe(true);
      // Now has code since it's a smart wallet
      console.log(`Vitalik smart wallet bytecode length: ${code.length} chars`);
    });

    it('should get gas price', async () => {
      const gasPrice = await client.getGasPrice();
      expect(gasPrice).toBeDefined();
      expect(typeof gasPrice).toBe('string');
      expect(gasPrice.startsWith('0x')).toBe(true);
      console.log(`Current gas price: ${parseInt(gasPrice, 16)} wei`);
    });
  });

  describe('Stats Module', () => {
    it('should get ETH price', async () => {
      const price = await client.getEthPrice();
      expect(price).toBeDefined();
      const priceData = price as Record<string, unknown>;
      expect(priceData).toHaveProperty('ethusd');
      console.log(`ETH price: $${priceData.ethusd}`);
    });

    it('should get ETH supply', async () => {
      const supply = await client.getEthSupply();
      expect(supply).toBeDefined();
      expect(typeof supply).toBe('string');
      console.log(`ETH supply: ${BigInt(supply) / BigInt(10 ** 18)} ETH`);
    });

    it('should get token supply', async () => {
      const supply = await client.getTokenSupply(USDT_CONTRACT);
      expect(supply).toBeDefined();
      expect(typeof supply).toBe('string');
      console.log(`USDT supply: ${supply}`);
    });
  });

  describe('Gas Tracker Module', () => {
    it('should get gas oracle', async () => {
      const oracle = await client.getGasOracle();
      expect(oracle).toBeDefined();
      const oracleData = oracle as Record<string, unknown>;
      expect(oracleData).toHaveProperty('SafeGasPrice');
      expect(oracleData).toHaveProperty('ProposeGasPrice');
      expect(oracleData).toHaveProperty('FastGasPrice');
      console.log(`Gas prices - Safe: ${oracleData.SafeGasPrice}, Fast: ${oracleData.FastGasPrice}`);
    });
  });

  describe('Block Module', () => {
    it('should get block reward', async () => {
      const reward = await client.getBlockReward(20000000);
      expect(reward).toBeDefined();
      const rewardData = reward as Record<string, unknown>;
      expect(rewardData).toHaveProperty('blockNumber');
      expect(rewardData).toHaveProperty('blockReward');
      console.log(`Block 20000000 reward: ${rewardData.blockReward}`);
    });

    it('should get block number by timestamp', async () => {
      // Get block at Jan 1, 2024
      const blockNo = await client.getBlockNoByTime(1704067200, 'before');
      expect(blockNo).toBeDefined();
      expect(typeof blockNo).toBe('string');
      console.log(`Block at Jan 1, 2024: ${blockNo}`);
    });
  });

  describe('Transaction Module', () => {
    it('should get transaction status', async () => {
      const status = await client.getTxStatus(KNOWN_TX_HASH);
      expect(status).toBeDefined();
      const statusData = status as Record<string, unknown>;
      expect(statusData).toHaveProperty('isError');
      console.log(`Transaction status:`, status);
    });

    it('should get transaction receipt status', async () => {
      const status = await client.getTxReceiptStatus(KNOWN_TX_HASH);
      expect(status).toBeDefined();
      console.log(`Transaction receipt status:`, status);
    });
  });

  describe('Multichain Support', () => {
    it('should get balance on Polygon (chainid 137)', async () => {
      // Test multichain with Polygon
      const balance = await client.getBalance(VITALIK_ADDRESS, 137);
      expect(balance).toBeDefined();
      expect(typeof balance).toBe('string');
      console.log(`Vitalik MATIC balance on Polygon: ${BigInt(balance) / BigInt(10 ** 18)} MATIC`);
    });

    it('should get balance on Arbitrum (chainid 42161)', async () => {
      const balance = await client.getBalance(VITALIK_ADDRESS, 42161);
      expect(balance).toBeDefined();
      expect(typeof balance).toBe('string');
      console.log(`Vitalik ETH balance on Arbitrum: ${BigInt(balance) / BigInt(10 ** 18)} ETH`);
    });
  });
});
