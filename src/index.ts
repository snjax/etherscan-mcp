#!/usr/bin/env node

/**
 * @snjax/etherscan-mcp
 * MCP Server for Etherscan API v2
 * Provides blockchain data tools for AI models with multichain support
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
  CallToolResult,
} from '@modelcontextprotocol/sdk/types.js';
import { EtherscanClient } from './etherscan-client.js';

// Initialize Etherscan client
let client: EtherscanClient;

try {
  client = new EtherscanClient();
} catch (error) {
  console.error('Failed to initialize Etherscan client:', error);
  process.exit(1);
}

// Create MCP server
const server = new Server(
  {
    name: 'etherscan-mcp',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// ============================================
// Tool Definitions
// ============================================

const tools = [
  {
    name: 'balanceNative',
    description: `Retrieves the native token balance held by a specific address.

**Parameters:**
- \`address\` (required): The Ethereum/EVM address to check balance for (0x-prefixed)
- \`chainid\` (optional): Chain ID for multichain support (default: 1 for Ethereum mainnet)

**Returns:** Balance in wei (smallest unit). Divide by 10^18 to get ETH/native token amount.

**Supported chains:** Ethereum (1), BSC (56), Polygon (137), Arbitrum (42161), Optimism (10), Base (8453), and 50+ more.`,
    inputSchema: {
      type: 'object',
      properties: {
        address: {
          type: 'string',
          description: 'The address to check balance for (0x-prefixed)',
        },
        chainid: {
          type: 'number',
          description: 'Chain ID (default: 1 for Ethereum mainnet)',
        },
      },
      required: ['address'],
    },
  },
  {
    name: 'balanceERC20',
    description: `Get ERC20 tokens held by an address

**Parameters:**
- \`address\` (required): The wallet address to check (0x-prefixed)
- \`contractaddress\` (required): The ERC20 token contract address
- \`chainid\` (optional): Chain ID for multichain support (default: 1)

**Returns:** Token balance in the token's smallest unit. Divide by 10^decimals to get readable amount.`,
    inputSchema: {
      type: 'object',
      properties: {
        address: {
          type: 'string',
          description: 'The wallet address to check',
        },
        contractaddress: {
          type: 'string',
          description: 'The ERC20 token contract address',
        },
        chainid: {
          type: 'number',
          description: 'Chain ID (default: 1 for Ethereum mainnet)',
        },
      },
      required: ['address', 'contractaddress'],
    },
  },
  {
    name: 'tokenTopHolders',
    description: `Get top token holders for a contract address

**Note:** This endpoint requires Etherscan API Pro subscription.

**Parameters:**
- \`contractaddress\` (required): The token contract address
- \`limit\` (optional): Number of top holders to return (default: 10)
- \`sortorder\` (optional): Sort order - 'asc' or 'desc' (default: desc)
- \`chainid\` (optional): Chain ID for multichain support (default: 1)

**Returns:** List of top holders with their addresses and balances, sorted by holdings descending.`,
    inputSchema: {
      type: 'object',
      properties: {
        contractaddress: {
          type: 'string',
          description: 'The token contract address',
        },
        limit: {
          type: 'number',
          description: 'Number of top holders to return (default: 10)',
        },
        sortorder: {
          type: 'string',
          enum: ['asc', 'desc'],
          description: 'Sort order (default: desc)',
        },
        chainid: {
          type: 'number',
          description: 'Chain ID (default: 1 for Ethereum mainnet)',
        },
      },
      required: ['contractaddress'],
    },
  },
  {
    name: 'transaction',
    description: `Get details for a single Ethereum transaction hash using Blockscan multi-test endpoint (hash may include or exclude 0x).

**Parameters:**
- \`txhash\` (required): The transaction hash (with or without 0x prefix)
- \`chainid\` (optional): Chain ID for multichain support (default: 1)

**Returns:** Full transaction details including from, to, value, gas, input data, block info, and more.`,
    inputSchema: {
      type: 'object',
      properties: {
        txhash: {
          type: 'string',
          description: 'The transaction hash',
        },
        chainid: {
          type: 'number',
          description: 'Chain ID (default: 1 for Ethereum mainnet)',
        },
      },
      required: ['txhash'],
    },
  },
  {
    name: 'normalTxsByAddress',
    description: `Get list of normal transactions by address, up to the last 5 transactions.

**Parameters:**
- \`address\` (required): The address to get transactions for
- \`startblock\` (required): Starting block number
- \`endblock\` (required): Ending block number (use 99999999 for latest)
- \`page\` (required): Page number for pagination
- \`offset\` (required): Number of transactions per page (max: 10000)
- \`sort\` (required): Sort order - 'asc' or 'desc'
- \`chainid\` (optional): Chain ID for multichain support (default: 1)

**Returns:** List of transactions with hash, block, timestamp, from, to, value, gas details, and status.`,
    inputSchema: {
      type: 'object',
      properties: {
        address: {
          type: 'string',
          description: 'The address to get transactions for',
        },
        startblock: {
          type: 'number',
          description: 'Starting block number',
        },
        endblock: {
          type: 'number',
          description: 'Ending block number (use 99999999 for latest)',
        },
        page: {
          type: 'number',
          description: 'Page number',
        },
        offset: {
          type: 'number',
          description: 'Number of transactions per page',
        },
        sort: {
          type: 'string',
          enum: ['asc', 'desc'],
          description: 'Sort order',
        },
        chainid: {
          type: 'number',
          description: 'Chain ID (default: 1 for Ethereum mainnet)',
        },
      },
      required: ['address', 'startblock', 'endblock', 'page', 'offset', 'sort'],
    },
  },
  {
    name: 'internalTxsByAddress',
    description: `Get internal transactions for an address, up to the last 5 transactions.

**Parameters:**
- \`address\` (required): The address to get internal transactions for
- \`startblock\` (required): Starting block number
- \`endblock\` (required): Ending block number (use 99999999 for latest)
- \`page\` (required): Page number for pagination
- \`offset\` (required): Number of transactions per page (max: 10000)
- \`sort\` (required): Sort order - 'asc' or 'desc'
- \`chainid\` (optional): Chain ID for multichain support (default: 1)

**Returns:** List of internal transactions (contract calls, ETH transfers within contracts).`,
    inputSchema: {
      type: 'object',
      properties: {
        address: {
          type: 'string',
          description: 'The address to get internal transactions for',
        },
        startblock: {
          type: 'number',
          description: 'Starting block number',
        },
        endblock: {
          type: 'number',
          description: 'Ending block number',
        },
        page: {
          type: 'number',
          description: 'Page number',
        },
        offset: {
          type: 'number',
          description: 'Number of transactions per page',
        },
        sort: {
          type: 'string',
          enum: ['asc', 'desc'],
          description: 'Sort order',
        },
        chainid: {
          type: 'number',
          description: 'Chain ID (default: 1 for Ethereum mainnet)',
        },
      },
      required: ['address', 'startblock', 'endblock', 'page', 'offset', 'sort'],
    },
  },
  {
    name: 'erc20TxsByAddress',
    description: `Get ERC20 token transfers for an address, up to the last 5 transactions.

**Parameters:**
- \`address\` (optional): The address to filter by (sender or receiver)
- \`contractaddress\` (optional): Filter by specific ERC20 token contract
- \`startblock\` (required): Starting block number
- \`endblock\` (required): Ending block number
- \`page\` (required): Page number for pagination
- \`offset\` (required): Number of results per page
- \`sort\` (required): Sort order - 'asc' or 'desc'
- \`chainid\` (optional): Chain ID for multichain support (default: 1)

**Note:** At least one of \`address\` or \`contractaddress\` should be provided.

**Returns:** List of ERC20 token transfers with token details, amounts, and transaction info.`,
    inputSchema: {
      type: 'object',
      properties: {
        address: {
          type: 'string',
          description: 'The address to filter by',
        },
        contractaddress: {
          type: 'string',
          description: 'Filter by specific ERC20 token contract',
        },
        startblock: {
          type: 'number',
          description: 'Starting block number',
        },
        endblock: {
          type: 'number',
          description: 'Ending block number',
        },
        page: {
          type: 'number',
          description: 'Page number',
        },
        offset: {
          type: 'number',
          description: 'Number of results per page',
        },
        sort: {
          type: 'string',
          enum: ['asc', 'desc'],
          description: 'Sort order',
        },
        chainid: {
          type: 'number',
          description: 'Chain ID (default: 1 for Ethereum mainnet)',
        },
      },
      required: ['page', 'offset', 'startblock', 'endblock', 'sort'],
    },
  },
  {
    name: 'erc721TxsByAddress',
    description: `Get ERC721 token transfers for an address, up to the last 5 transactions.

**Parameters:**
- \`address\` (optional): The address to filter by
- \`contractaddress\` (optional): Filter by specific NFT contract
- \`startblock\` (required): Starting block number
- \`endblock\` (required): Ending block number
- \`page\` (required): Page number for pagination
- \`offset\` (required): Number of results per page
- \`sort\` (required): Sort order - 'asc' or 'desc'
- \`chainid\` (optional): Chain ID for multichain support (default: 1)

**Returns:** List of ERC721 (NFT) transfers with token IDs and transaction info.`,
    inputSchema: {
      type: 'object',
      properties: {
        address: {
          type: 'string',
          description: 'The address to filter by',
        },
        contractaddress: {
          type: 'string',
          description: 'Filter by specific NFT contract',
        },
        startblock: {
          type: 'number',
          description: 'Starting block number',
        },
        endblock: {
          type: 'number',
          description: 'Ending block number',
        },
        page: {
          type: 'number',
          description: 'Page number',
        },
        offset: {
          type: 'number',
          description: 'Number of results per page',
        },
        sort: {
          type: 'string',
          enum: ['asc', 'desc'],
          description: 'Sort order',
        },
        chainid: {
          type: 'number',
          description: 'Chain ID (default: 1 for Ethereum mainnet)',
        },
      },
      required: ['page', 'offset', 'startblock', 'endblock', 'sort'],
    },
  },
  {
    name: 'erc1155TxsByAddress',
    description: `Get ERC1155 token transfers for an address, up to the last 5 transactions.

**Parameters:**
- \`address\` (optional): The address to filter by
- \`contractaddress\` (optional): Filter by specific ERC1155 contract
- \`startblock\` (required): Starting block number
- \`endblock\` (required): Ending block number
- \`page\` (required): Page number for pagination
- \`offset\` (required): Number of results per page
- \`sort\` (required): Sort order - 'asc' or 'desc'
- \`chainid\` (optional): Chain ID for multichain support (default: 1)

**Returns:** List of ERC1155 token transfers with token IDs, amounts, and transaction info.`,
    inputSchema: {
      type: 'object',
      properties: {
        address: {
          type: 'string',
          description: 'The address to filter by',
        },
        contractaddress: {
          type: 'string',
          description: 'Filter by specific ERC1155 contract',
        },
        startblock: {
          type: 'number',
          description: 'Starting block number',
        },
        endblock: {
          type: 'number',
          description: 'Ending block number',
        },
        page: {
          type: 'number',
          description: 'Page number',
        },
        offset: {
          type: 'number',
          description: 'Number of results per page',
        },
        sort: {
          type: 'string',
          enum: ['asc', 'desc'],
          description: 'Sort order',
        },
        chainid: {
          type: 'number',
          description: 'Chain ID (default: 1 for Ethereum mainnet)',
        },
      },
      required: ['page', 'offset', 'startblock', 'endblock', 'sort'],
    },
  },
  {
    name: 'fundedBy',
    description: `Get address that funded a given address

**Parameters:**
- \`address\` (required): The address to check funding source for
- \`chainid\` (optional): Chain ID for multichain support (default: 1)

**Returns:** The address and transaction hash of the first funding transaction to this address.

**Use case:** Useful for tracing the origin of funds to an address, identifying wallet creators, or investigating fund flows.`,
    inputSchema: {
      type: 'object',
      properties: {
        address: {
          type: 'string',
          description: 'The address to check funding source for',
        },
        chainid: {
          type: 'number',
          description: 'Chain ID (default: 1 for Ethereum mainnet)',
        },
      },
      required: ['address'],
    },
  },
  {
    name: 'getAddressMetadata',
    description: `Retrieve the public nametag, labels, and other attributes for an address including token type, trust rating, contract name, and source code status

**Parameters:**
- \`address\` (required): The address to get metadata for
- \`chainid\` (optional): Chain ID for multichain support (default: 1)

**Returns:** Address labels, name tags, contract info, trust indicators, and other metadata.

**Use case:** Identify known addresses (exchanges, protocols, scams), check contract verification status, get human-readable names for addresses.`,
    inputSchema: {
      type: 'object',
      properties: {
        address: {
          type: 'string',
          description: 'The address to get metadata for',
        },
        chainid: {
          type: 'number',
          description: 'Chain ID (default: 1 for Ethereum mainnet)',
        },
      },
      required: ['address'],
    },
  },
  {
    name: 'getContractAbi',
    description: `Retrieve ABI for a verified contract address

**Parameters:**
- \`address\` (required): The verified contract address
- \`chainid\` (optional): Chain ID for multichain support (default: 1)

**Returns:** JSON ABI (Application Binary Interface) string for the contract.

**Note:** Only works for verified contracts. The ABI defines all functions, events, their parameters and return types.

**Use case:** Needed to interact with or decode transactions to a smart contract.`,
    inputSchema: {
      type: 'object',
      properties: {
        address: {
          type: 'string',
          description: 'The verified contract address',
        },
        chainid: {
          type: 'number',
          description: 'Chain ID (default: 1 for Ethereum mainnet)',
        },
      },
      required: ['address'],
    },
  },
  {
    name: 'getContractSourceCode',
    description: `Retrieve Solidity source code for a verified contract

**Parameters:**
- \`address\` (required): The verified contract address
- \`chainid\` (optional): Chain ID for multichain support (default: 1)

**Returns:** Source code, compiler version, optimization settings, constructor arguments, and other compilation details.

**Note:** Only works for verified contracts.

**Use case:** Review contract logic, audit security, understand contract behavior.`,
    inputSchema: {
      type: 'object',
      properties: {
        address: {
          type: 'string',
          description: 'The verified contract address',
        },
        chainid: {
          type: 'number',
          description: 'Chain ID (default: 1 for Ethereum mainnet)',
        },
      },
      required: ['address'],
    },
  },
  {
    name: 'getContractCreation',
    description: `Retrieve contract deployer and creation transaction hash

**Parameters:**
- \`contractaddresses\` (required): Array of contract addresses (up to 5)
- \`chainid\` (optional): Chain ID for multichain support (default: 1)

**Returns:** For each contract: deployer address and creation transaction hash.

**Use case:** Identify who deployed a contract, trace contract origins, investigate contract history.`,
    inputSchema: {
      type: 'object',
      properties: {
        contractaddresses: {
          type: 'array',
          items: { type: 'string' },
          description: 'Array of contract addresses (up to 5)',
        },
        chainid: {
          type: 'number',
          description: 'Chain ID (default: 1 for Ethereum mainnet)',
        },
      },
      required: ['contractaddresses'],
    },
  },
  {
    name: 'getTokenInfo',
    description: `Retrieve token project details and social links, returning fields like contractAddress, tokenName, symbol, divisor, tokenType, totalSupply, blueCheckmark, description, website, email, blog, reddit, slack, facebook, twitter, bitcointalk, github, telegram, wechat, linkedin, discord, whitepaper and tokenPriceUSD.

**Note:** This endpoint requires Etherscan API Pro subscription.

**Parameters:**
- \`contractaddress\` (required): The token contract address
- \`chainid\` (optional): Chain ID for multichain support (default: 1)

**Returns:** Comprehensive token information including name, symbol, decimals, total supply, and social/project links.`,
    inputSchema: {
      type: 'object',
      properties: {
        contractaddress: {
          type: 'string',
          description: 'The token contract address',
        },
        chainid: {
          type: 'number',
          description: 'Chain ID (default: 1 for Ethereum mainnet)',
        },
      },
      required: ['contractaddress'],
    },
  },
  {
    name: 'getContractBytecode',
    description: `Get the bytecode of a contract at a given address

**Parameters:**
- \`address\` (required): The contract address to get bytecode for
- \`chainid\` (optional): Chain ID for multichain support (default: 1)

**Returns:** The contract bytecode as a hex string.

**Note:** Returns '0x' for EOA (externally owned accounts) that are not contracts.

**Use case:** Verify deployed bytecode, analyze contract code at low level, check if address is a contract.`,
    inputSchema: {
      type: 'object',
      properties: {
        address: {
          type: 'string',
          description: 'The contract address to get bytecode for',
        },
        chainid: {
          type: 'number',
          description: 'Chain ID (default: 1 for Ethereum mainnet)',
        },
      },
      required: ['address'],
    },
  },
];

// ============================================
// Request Handlers
// ============================================

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return { tools };
});

server.setRequestHandler(CallToolRequestSchema, async (request): Promise<CallToolResult> => {
  const { name, arguments: args } = request.params;

  try {
    let result: unknown;

    switch (name) {
      case 'balanceNative': {
        const { address, chainid } = args as { address: string; chainid?: number };
        result = await client.getBalance(address, chainid);
        break;
      }

      case 'balanceERC20': {
        const { address, contractaddress, chainid } = args as {
          address: string;
          contractaddress: string;
          chainid?: number;
        };
        result = await client.getTokenBalance(address, contractaddress, chainid);
        break;
      }

      case 'tokenTopHolders': {
        const { contractaddress, limit, chainid } = args as {
          contractaddress: string;
          limit?: number;
          sortorder?: 'asc' | 'desc';
          chainid?: number;
        };
        result = await client.getTokenHolderList(contractaddress, {
          offset: limit ?? 10,
          chainid,
        });
        break;
      }

      case 'transaction': {
        const { txhash, chainid } = args as { txhash: string; chainid?: number };
        result = await client.getTransactionByHash(txhash, chainid);
        break;
      }

      case 'normalTxsByAddress': {
        const { address, startblock, endblock, page, offset, sort, chainid } = args as {
          address: string;
          startblock: number;
          endblock: number;
          page: number;
          offset: number;
          sort: 'asc' | 'desc';
          chainid?: number;
        };
        result = await client.getTxList(address, {
          startblock,
          endblock,
          page,
          offset,
          sort,
          chainid,
        });
        break;
      }

      case 'internalTxsByAddress': {
        const { address, startblock, endblock, page, offset, sort, chainid } = args as {
          address: string;
          startblock: number;
          endblock: number;
          page: number;
          offset: number;
          sort: 'asc' | 'desc';
          chainid?: number;
        };
        result = await client.getTxListInternal(address, {
          startblock,
          endblock,
          page,
          offset,
          sort,
          chainid,
        });
        break;
      }

      case 'erc20TxsByAddress': {
        const { address, contractaddress, startblock, endblock, page, offset, sort, chainid } = args as {
          address?: string;
          contractaddress?: string;
          startblock: number;
          endblock: number;
          page: number;
          offset: number;
          sort: 'asc' | 'desc';
          chainid?: number;
        };
        result = await client.getTokenTx(address ?? '', {
          contractaddress,
          startblock,
          endblock,
          page,
          offset,
          sort,
          chainid,
        });
        break;
      }

      case 'erc721TxsByAddress': {
        const { address, contractaddress, startblock, endblock, page, offset, sort, chainid } = args as {
          address?: string;
          contractaddress?: string;
          startblock: number;
          endblock: number;
          page: number;
          offset: number;
          sort: 'asc' | 'desc';
          chainid?: number;
        };
        result = await client.getTokenNftTx(address ?? '', {
          contractaddress,
          startblock,
          endblock,
          page,
          offset,
          sort,
          chainid,
        });
        break;
      }

      case 'erc1155TxsByAddress': {
        const { address, contractaddress, startblock, endblock, page, offset, sort, chainid } = args as {
          address?: string;
          contractaddress?: string;
          startblock: number;
          endblock: number;
          page: number;
          offset: number;
          sort: 'asc' | 'desc';
          chainid?: number;
        };
        result = await client.getToken1155Tx(address ?? '', {
          contractaddress,
          startblock,
          endblock,
          page,
          offset,
          sort,
          chainid,
        });
        break;
      }

      case 'fundedBy': {
        const { address, chainid } = args as { address: string; chainid?: number };
        result = await client.getFundedBy(address, chainid);
        break;
      }

      case 'getAddressMetadata': {
        const { address, chainid } = args as { address: string; chainid?: number };
        // Use account module with action to get labels/tags
        result = await client.request({
          module: 'account',
          action: 'getaddressinfo',
          address,
          chainid,
        });
        break;
      }

      case 'getContractAbi': {
        const { address, chainid } = args as { address: string; chainid?: number };
        result = await client.getContractAbi(address, chainid);
        break;
      }

      case 'getContractSourceCode': {
        const { address, chainid } = args as { address: string; chainid?: number };
        result = await client.getContractSourceCode(address, chainid);
        break;
      }

      case 'getContractCreation': {
        const { contractaddresses, chainid } = args as {
          contractaddresses: string[];
          chainid?: number;
        };
        result = await client.getContractCreation(contractaddresses, chainid);
        break;
      }

      case 'getTokenInfo': {
        const { contractaddress, chainid } = args as { contractaddress: string; chainid?: number };
        result = await client.getTokenInfo(contractaddress, chainid);
        break;
      }

      case 'getContractBytecode': {
        const { address, chainid } = args as { address: string; chainid?: number };
        result = await client.getCode(address, chainid);
        break;
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }

    return {
      content: [
        {
          type: 'text',
          text: typeof result === 'string' ? result : JSON.stringify(result, null, 2),
        },
      ],
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    return {
      content: [
        {
          type: 'text',
          text: `Error: ${errorMessage}`,
        },
      ],
      isError: true,
    };
  }
});

// ============================================
// Start Server
// ============================================

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Etherscan MCP server started');
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
