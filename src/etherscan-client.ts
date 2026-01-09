/**
 * Etherscan API v2 Client with retry logic
 * Supports multichain access via chainid parameter
 */

const BASE_URL = 'https://api.etherscan.io/v2/api';

interface EtherscanResponse<T = unknown> {
  status: string;
  message: string;
  result: T;
}

interface RequestParams {
  module: string;
  action: string;
  chainid?: number;
  [key: string]: string | number | boolean | undefined;
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export class EtherscanClient {
  private apiKey: string;
  private defaultChainId: number;
  private maxRetries: number;
  private retryDelays: number[];

  constructor(options?: { chainId?: number; maxRetries?: number }) {
    const apiKey = process.env.ETHERSCAN_API_KEY;
    if (!apiKey) {
      throw new Error('ETHERSCAN_API_KEY environment variable is required');
    }
    this.apiKey = apiKey;
    this.defaultChainId = options?.chainId ?? 1;
    this.maxRetries = options?.maxRetries ?? 3;
    this.retryDelays = [1000, 2000, 4000]; // 1s, 2s, 4s
  }

  /**
   * Make a request to Etherscan API with retry logic
   */
  async request<T = unknown>(params: RequestParams): Promise<T> {
    const chainid = params.chainid ?? this.defaultChainId;
    
    const queryParams = new URLSearchParams();
    queryParams.set('chainid', chainid.toString());
    queryParams.set('apikey', this.apiKey);
    
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && key !== 'chainid') {
        queryParams.set(key, String(value));
      }
    }

    const url = `${BASE_URL}?${queryParams.toString()}`;
    
    let lastError: Error | null = null;
    
    for (let attempt = 0; attempt < this.maxRetries; attempt++) {
      try {
        const response = await fetch(url);
        
        // Retry on server errors or rate limiting
        if (response.status >= 500 || response.status === 429) {
          if (attempt < this.maxRetries - 1) {
            await sleep(this.retryDelays[attempt]);
            continue;
          }
        }
        
        if (!response.ok) {
          throw new Error(`HTTP error: ${response.status} ${response.statusText}`);
        }
        
        const data = await response.json() as EtherscanResponse<T>;
        
        // Check for API-level errors
        if (data.status === '0' && data.message !== 'No transactions found' && data.message !== 'No records found') {
          // Some errors should trigger retry
          const errorMsg = String(data.result);
          const isRateLimitError = 
            errorMsg.includes('Max rate limit reached') || 
            errorMsg.includes('rate limit') ||
            errorMsg.includes('Max calls per sec');
          
          if (isRateLimitError) {
            if (attempt < this.maxRetries - 1) {
              await sleep(this.retryDelays[attempt]);
              continue;
            }
          }
          throw new Error(`Etherscan API error: ${data.message} - ${data.result}`);
        }
        
        return data.result;
      } catch (error) {
        lastError = error as Error;
        
        // Network errors should trigger retry
        if (error instanceof TypeError && error.message.includes('fetch')) {
          if (attempt < this.maxRetries - 1) {
            await sleep(this.retryDelays[attempt]);
            continue;
          }
        }
        
        // Don't retry on non-retryable errors
        if (attempt === this.maxRetries - 1 || 
            (error instanceof Error && !error.message.includes('rate limit'))) {
          throw error;
        }
        
        await sleep(this.retryDelays[attempt]);
      }
    }
    
    throw lastError ?? new Error('Request failed after retries');
  }

  // ============================================
  // Account Module
  // ============================================

  /**
   * Get native token balance for a single address
   */
  async getBalance(address: string, chainid?: number): Promise<string> {
    return this.request<string>({
      module: 'account',
      action: 'balance',
      address,
      tag: 'latest',
      chainid
    });
  }

  /**
   * Get native token balances for multiple addresses (up to 20)
   */
  async getBalanceMulti(addresses: string[], chainid?: number): Promise<Array<{ account: string; balance: string }>> {
    return this.request({
      module: 'account',
      action: 'balancemulti',
      address: addresses.join(','),
      tag: 'latest',
      chainid
    });
  }

  /**
   * Get ERC20 token balance for an address
   */
  async getTokenBalance(address: string, contractaddress: string, chainid?: number): Promise<string> {
    return this.request<string>({
      module: 'account',
      action: 'tokenbalance',
      address,
      contractaddress,
      tag: 'latest',
      chainid
    });
  }

  /**
   * Get list of normal transactions for an address
   */
  async getTxList(
    address: string,
    options?: {
      startblock?: number;
      endblock?: number;
      page?: number;
      offset?: number;
      sort?: 'asc' | 'desc';
      chainid?: number;
    }
  ): Promise<unknown[]> {
    return this.request({
      module: 'account',
      action: 'txlist',
      address,
      startblock: options?.startblock ?? 0,
      endblock: options?.endblock ?? 99999999,
      page: options?.page ?? 1,
      offset: options?.offset ?? 10,
      sort: options?.sort ?? 'desc',
      chainid: options?.chainid
    });
  }

  /**
   * Get list of internal transactions for an address
   */
  async getTxListInternal(
    address: string,
    options?: {
      startblock?: number;
      endblock?: number;
      page?: number;
      offset?: number;
      sort?: 'asc' | 'desc';
      chainid?: number;
    }
  ): Promise<unknown[]> {
    return this.request({
      module: 'account',
      action: 'txlistinternal',
      address,
      startblock: options?.startblock ?? 0,
      endblock: options?.endblock ?? 99999999,
      page: options?.page ?? 1,
      offset: options?.offset ?? 10,
      sort: options?.sort ?? 'desc',
      chainid: options?.chainid
    });
  }

  /**
   * Get ERC20 token transfer events for an address
   */
  async getTokenTx(
    address: string,
    options?: {
      contractaddress?: string;
      startblock?: number;
      endblock?: number;
      page?: number;
      offset?: number;
      sort?: 'asc' | 'desc';
      chainid?: number;
    }
  ): Promise<unknown[]> {
    return this.request({
      module: 'account',
      action: 'tokentx',
      address,
      contractaddress: options?.contractaddress,
      startblock: options?.startblock ?? 0,
      endblock: options?.endblock ?? 99999999,
      page: options?.page ?? 1,
      offset: options?.offset ?? 10,
      sort: options?.sort ?? 'desc',
      chainid: options?.chainid
    });
  }

  /**
   * Get ERC721 (NFT) token transfer events for an address
   */
  async getTokenNftTx(
    address: string,
    options?: {
      contractaddress?: string;
      startblock?: number;
      endblock?: number;
      page?: number;
      offset?: number;
      sort?: 'asc' | 'desc';
      chainid?: number;
    }
  ): Promise<unknown[]> {
    return this.request({
      module: 'account',
      action: 'tokennfttx',
      address,
      contractaddress: options?.contractaddress,
      startblock: options?.startblock ?? 0,
      endblock: options?.endblock ?? 99999999,
      page: options?.page ?? 1,
      offset: options?.offset ?? 10,
      sort: options?.sort ?? 'desc',
      chainid: options?.chainid
    });
  }

  /**
   * Get ERC1155 token transfer events for an address
   */
  async getToken1155Tx(
    address: string,
    options?: {
      contractaddress?: string;
      startblock?: number;
      endblock?: number;
      page?: number;
      offset?: number;
      sort?: 'asc' | 'desc';
      chainid?: number;
    }
  ): Promise<unknown[]> {
    return this.request({
      module: 'account',
      action: 'token1155tx',
      address,
      contractaddress: options?.contractaddress,
      startblock: options?.startblock ?? 0,
      endblock: options?.endblock ?? 99999999,
      page: options?.page ?? 1,
      offset: options?.offset ?? 10,
      sort: options?.sort ?? 'desc',
      chainid: options?.chainid
    });
  }

  /**
   * Get address that funded a given address
   */
  async getFundedBy(address: string, chainid?: number): Promise<unknown> {
    return this.request({
      module: 'account',
      action: 'fundedby',
      address,
      chainid
    });
  }

  // ============================================
  // Contract Module
  // ============================================

  /**
   * Get contract ABI for verified contracts
   */
  async getContractAbi(address: string, chainid?: number): Promise<string> {
    return this.request<string>({
      module: 'contract',
      action: 'getabi',
      address,
      chainid
    });
  }

  /**
   * Get contract source code for verified contracts
   */
  async getContractSourceCode(address: string, chainid?: number): Promise<unknown[]> {
    return this.request({
      module: 'contract',
      action: 'getsourcecode',
      address,
      chainid
    });
  }

  /**
   * Get contract creation info (deployer address and creation tx hash)
   */
  async getContractCreation(contractaddresses: string[], chainid?: number): Promise<unknown[]> {
    return this.request({
      module: 'contract',
      action: 'getcontractcreation',
      contractaddresses: contractaddresses.join(','),
      chainid
    });
  }

  // ============================================
  // Token Module
  // ============================================

  /**
   * Get top token holders for a contract
   */
  async getTokenHolderList(
    contractaddress: string,
    options?: {
      page?: number;
      offset?: number;
      chainid?: number;
    }
  ): Promise<unknown[]> {
    return this.request({
      module: 'token',
      action: 'tokenholderlist',
      contractaddress,
      page: options?.page ?? 1,
      offset: options?.offset ?? 10,
      chainid: options?.chainid
    });
  }

  /**
   * Get token info (name, symbol, decimals, total supply)
   */
  async getTokenInfo(contractaddress: string, chainid?: number): Promise<unknown> {
    return this.request({
      module: 'token',
      action: 'tokeninfo',
      contractaddress,
      chainid
    });
  }

  // ============================================
  // Proxy Module (JSON-RPC)
  // ============================================

  /**
   * Get transaction by hash
   */
  async getTransactionByHash(txhash: string, chainid?: number): Promise<unknown> {
    return this.request({
      module: 'proxy',
      action: 'eth_getTransactionByHash',
      txhash,
      chainid
    });
  }

  /**
   * Get contract bytecode
   */
  async getCode(address: string, chainid?: number): Promise<string> {
    return this.request<string>({
      module: 'proxy',
      action: 'eth_getCode',
      address,
      tag: 'latest',
      chainid
    });
  }

  /**
   * Get block by number
   */
  async getBlockByNumber(
    tag: string | number,
    boolean: boolean = true,
    chainid?: number
  ): Promise<unknown> {
    const blockTag = typeof tag === 'number' ? `0x${tag.toString(16)}` : tag;
    return this.request({
      module: 'proxy',
      action: 'eth_getBlockByNumber',
      tag: blockTag,
      boolean,
      chainid
    });
  }

  /**
   * Get transaction receipt
   */
  async getTransactionReceipt(txhash: string, chainid?: number): Promise<unknown> {
    return this.request({
      module: 'proxy',
      action: 'eth_getTransactionReceipt',
      txhash,
      chainid
    });
  }

  /**
   * Get current gas price
   */
  async getGasPrice(chainid?: number): Promise<string> {
    return this.request<string>({
      module: 'proxy',
      action: 'eth_gasPrice',
      chainid
    });
  }

  // ============================================
  // Stats Module
  // ============================================

  /**
   * Get ETH/native token price
   */
  async getEthPrice(chainid?: number): Promise<unknown> {
    return this.request({
      module: 'stats',
      action: 'ethprice',
      chainid
    });
  }

  /**
   * Get total supply of native token
   */
  async getEthSupply(chainid?: number): Promise<string> {
    return this.request<string>({
      module: 'stats',
      action: 'ethsupply',
      chainid
    });
  }

  /**
   * Get ERC20 token total supply
   */
  async getTokenSupply(contractaddress: string, chainid?: number): Promise<string> {
    return this.request<string>({
      module: 'stats',
      action: 'tokensupply',
      contractaddress,
      chainid
    });
  }

  // ============================================
  // Gas Tracker Module
  // ============================================

  /**
   * Get gas oracle (safe, propose, fast gas prices)
   */
  async getGasOracle(chainid?: number): Promise<unknown> {
    return this.request({
      module: 'gastracker',
      action: 'gasoracle',
      chainid
    });
  }

  /**
   * Get gas estimate for confirmation time
   */
  async getGasEstimate(gasprice: number, chainid?: number): Promise<string> {
    return this.request<string>({
      module: 'gastracker',
      action: 'gasestimate',
      gasprice,
      chainid
    });
  }

  // ============================================
  // Block Module
  // ============================================

  /**
   * Get block reward by block number
   */
  async getBlockReward(blockno: number, chainid?: number): Promise<unknown> {
    return this.request({
      module: 'block',
      action: 'getblockreward',
      blockno,
      chainid
    });
  }

  /**
   * Get block countdown
   */
  async getBlockCountdown(blockno: number, chainid?: number): Promise<unknown> {
    return this.request({
      module: 'block',
      action: 'getblockcountdown',
      blockno,
      chainid
    });
  }

  /**
   * Get block number by timestamp
   */
  async getBlockNoByTime(
    timestamp: number,
    closest: 'before' | 'after' = 'before',
    chainid?: number
  ): Promise<string> {
    return this.request<string>({
      module: 'block',
      action: 'getblocknobytime',
      timestamp,
      closest,
      chainid
    });
  }

  // ============================================
  // Transaction Module
  // ============================================

  /**
   * Get transaction execution status
   */
  async getTxStatus(txhash: string, chainid?: number): Promise<unknown> {
    return this.request({
      module: 'transaction',
      action: 'getstatus',
      txhash,
      chainid
    });
  }

  /**
   * Get transaction receipt status
   */
  async getTxReceiptStatus(txhash: string, chainid?: number): Promise<unknown> {
    return this.request({
      module: 'transaction',
      action: 'gettxreceiptstatus',
      txhash,
      chainid
    });
  }

  // ============================================
  // Logs Module
  // ============================================

  /**
   * Get event logs
   */
  async getLogs(
    options: {
      address?: string;
      fromBlock?: number;
      toBlock?: number;
      topic0?: string;
      topic1?: string;
      topic2?: string;
      topic3?: string;
      topic0_1_opr?: 'and' | 'or';
      topic1_2_opr?: 'and' | 'or';
      topic2_3_opr?: 'and' | 'or';
      page?: number;
      offset?: number;
      chainid?: number;
    }
  ): Promise<unknown[]> {
    return this.request({
      module: 'logs',
      action: 'getLogs',
      address: options.address,
      fromBlock: options.fromBlock ?? 0,
      toBlock: options.toBlock ?? 99999999,
      topic0: options.topic0,
      topic1: options.topic1,
      topic2: options.topic2,
      topic3: options.topic3,
      topic0_1_opr: options.topic0_1_opr,
      topic1_2_opr: options.topic1_2_opr,
      topic2_3_opr: options.topic2_3_opr,
      page: options.page ?? 1,
      offset: options.offset ?? 1000,
      chainid: options.chainid
    });
  }
}

export const etherscanClient = new EtherscanClient();
