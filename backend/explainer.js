function decodeAddress(slot){
    return "0x"+slot.slice(24);   //last 40 chars of [10-64]chunk
}
function decodeUint(slot){
    return "0x"+slot;             //whole [74-138]chunk
}
function shortenaddress(addr){
    return addr.slice(0,5)+"..."+addr.slice(-3);
}
function getTokenInfo(addr){
    const tokenInfo = tokenMap[addr?.toLowerCase()];
    return {
        symbol: tokenInfo?.symbol || `${shortenaddress(addr)} (token)`,
        decimals: tokenInfo?.decimals || 18
    };
}
function getAmount(rawAmount, decimals){
    return Number(rawAmount)/(10**decimals);
}
function decodePathAddresses(input, slotNumber){
    const start = 10 + (slotNumber-1)*64;
    const end = start+64;
    const offsetHex = input.slice(start,end);
    const offsetBytes = Number(BigInt(decodeUint(offsetHex)));
    const offsetIndex = 10 + offsetBytes*2;
    const lengthHex = input.slice(offsetIndex, offsetIndex+64);
    const length = Number(BigInt(decodeUint(lengthHex)));
    let addresses=[];
    for (let i=0; i<length; i++){
        const slotStart = (offsetIndex + 64)+i*64;
        const slotEnd = slotStart + 64;
        const slot = input.slice(slotStart, slotEnd);
        const address = decodeAddress(slot);
        addresses.push(address?.toLowerCase());
    }
    return addresses;
}
function getLabel(address){
    return addressLabels[address?.toLowerCase()] || null;
}
function getDisplay(address){
    return getLabel(address)||shortenaddress(address);
}
function getRiskLevel(warnings){
    if (warnings.length === 0) return "LOW";
    if (warnings.length<=2) return "MEDIUM";
    return "HIGH";
}

const tokenMap = {
    "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48": {
        symbol: "USDC",
        decimals: 6
    },
    "0xdac17f958d2ee523a2206206994597c13d831ec7": {
        symbol: "USDT",
        decimals: 6
    },
    "0x6b175474e89094c44da98b954eedeac495271d0f": {
        symbol: "DAI",
        decimals: 18
    },
    "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2": {
        symbol: "WETH",
        decimals: 18
    },
    "eth": {
        symbol: "ETH",
        decimals: 18
    }
};
const addressLabels = {
    "0x7a250d5630b4cf539739df2c5dacb4c659f2488d": "Uniswap V2 Router",
    "0x5c69bee701ef814a2b6a3edd4b1652cb9cc5aa6f": "Uniswap Factory",
    "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48": "USDC Contract",
    "0xdac17f958d2ee523a2206206994597c13d831ec7": "USDT Contract"
};
const contractLabels = {
    "0x7a250d5630b4cf539739df2c5dacb4c659f2488d": {
        name: "Uniswap V2 Router",
        type: "DEX"
    },
    "0x1111111254fb6c44bac0bed2854e76f90643097d": {
        name: "1inch Router",
        type: "Aggregator"
    }
};

export function explainTransaction(tx,wallet){
    const isSender = tx.from?.toLowerCase() === wallet?.toLowerCase();
    const ethValue = getAmount(tx.value, 18);

    const direction = isSender?"sent":"received";
    const direction1 = isSender?"to":"from";
    
    return {
        hash: tx.hash,
        amountEth: ethValue,
        direction: direction,
        direction1: direction1,
        status: tx.isError==="1"?"failed":"Success",
        gasUsed: tx.gasUsed,
        summary: `This wallet ${direction} ${ethValue} ETH ${direction1} another address.`,
    };
}

export function explainSingleTransaction(tx){
    const amountWei = BigInt(tx.value);
    const amountEth = getAmount(amountWei, 18);
    const methodId = tx.input.slice(0,10); //0x and 8 hex chars

    let type, amount, subtype;
    
    //CONTRACT CREATION
    if (tx.to === null){
        type = "Contract Creation";
    }
    //ETH TRANSFER
    else if (tx.input === "0x"){
        type = "ETH Transfer";
    }
    //TOKEN TRANSFER
    else if (methodId === "0xa9059cbb"){
        type = "Token Transfer";
        const receiverSlot = tx.input.slice(10,74);
        const amountSlot = tx.input.slice(74,138);
        
        const receiver = decodeAddress(receiverSlot);
        const rawAmount = decodeUint(amountSlot);
        
        const token = getTokenInfo(tx.to);
        amount = getAmount(rawAmount, token.decimals);
        
        return {
            hash: tx.hash,
            from: tx.from,
            to: receiver,
            amount,
            symbol: token.symbol,
            type,
            summary: `${getDisplay(tx.from)} sent ${amount} ${token.symbol} to ${getDisplay(receiver)}.`
        };
    }
    //TOKEN APPROVAL
    else if (methodId === "0x095ea7b3"){
        type = "Token Approval";
        
        const spenderSlot = tx.input.slice(10,74);
        const amountSlot = tx.input.slice(74,138);
        
        const spender = decodeAddress(spenderSlot);
        const rawAmount = decodeUint(amountSlot);
        
        const token = getTokenInfo(tx.to);

        const MAX_UINT256 = 115792089237316195423570985008687907853269984665640564039457584007913129639935

        if (rawAmount==MAX_UINT256){
            amount = "unlimited";
        }
        else {
            amount = getAmount(rawAmount, token.decimals);
        }
        return {
            hash: tx.hash,
            type,
            amount,
            symbol: token.symbol,
            spender,
            summary: `Granted ${getDisplay(spender)} permission to spend ${amount} ${token.symbol}.`
        };
    }
    //TOKEN TRANSFER FROM (AFTER APPROVAL)
    else if (methodId === "0x23b872dd"){
        type = "Token Transfer From";

        const fromSlot = tx.input.slice(10,74);
        const toSlot = tx.input.slice(74,138);
        const amountSlot = tx.input.slice(138,202);

        const owner = decodeAddress(fromSlot);
        const receiver = decodeAddress(toSlot);
        const rawAmount = decodeUint(amountSlot);

        const token = getTokenInfo(tx.to);
        amount = getAmount(rawAmount,token.decimals);

        return {
            hash: tx.hash,
            type,
            receiver,
            owner,
            amount,
            symbol: token.symbol,
            summary: `${getDisplay(receiver)} received ${amount} ${token.symbol} from ${getDisplay(owner)} via TransferFrom() or
            A previously approved contract moved ${amount} ${token.symbol} from ${getDisplay(owner)} to ${getDisplay(receiver)}.`
        };
    }

    //-- SWAPS --
    // https://etherscan.io/advanced-filter?mtd=0x18cbafe5~0x18cbafe5
    // https://etherscan.io/advanced-filter?mtd=0x38ed1739~0x38ed1739
    //ETH_TO_TOKEN
    else if (methodId === "0x7ff36ab5"){
        const amountOutMinSlot = tx.input.slice(10,74);
        const amountOutMin = Number(decodeUint(amountOutMinSlot));

        const recipientSlot = tx.input.slice(138,202);
        const recipient = decodeAddress(recipientSlot);

        const path = decodePathAddresses(tx.input, 2);
        const input_asset = "ETH";
        const output = getTokenInfo(path[path.length - 1]);
        const output_asset = output.symbol;

        const routerLabel = getLabel(tx.to);
        return {
            hash: tx.hash,
            type: "Swap",
            subtype: "ETH_TO_TOKEN",
            router_contract: tx.to,
            routerLabel,
            input_asset,
            output_asset,
            minTokensExpected: amountOutMin,
            path,
            recipient,
            summary: `Swapped ${amountEth} ${input_asset} for ${output_asset} via ${routerLabel}`
        }
    }
    //TOKEN_TO_ETH
    else if (methodId === "0x18cbafe5"){
        
        const amountOutMinSlot = tx.input.slice(74,138);
        const amountOutMin = Number(decodeUint(amountOutMinSlot));
        
        const recipientSlot = tx.input.slice(202,266);
        const recipient = decodeAddress(recipientSlot);
        
        const path = decodePathAddresses(tx.input, 3);
        const input = getTokenInfo(path[0]);
        const input_asset = input.symbol;
        const output_asset = "ETH";

        const amountInSlot = tx.input.slice(10,74);
        const amountIn = getAmount(decodeUint(amountInSlot),input.decimals);

        const routerLabel = getLabel(tx.to);
        return {
            hash: tx.hash,
            type: "Swap",
            subtype: "TOKEN_TO_ETH",
            router_contract: tx.to,
            routerLabel,
            input_asset,
            output_asset,
            minOutputExpected: amountOutMin,
            amountIn,
            path,
            recipient,
            summary: `Swapped ${amountIn} ${input_asset} for ${output_asset} via ${routerLabel}`
        };
    }
    //TOKEN_TO_TOKEN
    else if (methodId === "0x38ed1739"){
        const path = decodePathAddresses(tx.input,3);
        const input = getTokenInfo(path[0]);
        const input_asset = input.symbol;

        const output = getTokenInfo(path[path.length - 1]);
        const output_asset = output.symbol;

        const amountInSlot = tx.input.slice(10,74);
        const amountIn = getAmount(decodeUint(amountInSlot),input.decimals);

        const amountOutMinSlot = tx.input.slice(74,138);
        const amountOutMin = Number(decodeUint(amountOutMinSlot));

        const recipientSlot = tx.input.slice(202,266);
        const recipient = decodeAddress(recipientSlot);

        const routerLabel = getLabel(tx.to);
        return {
            hash: tx.hash,
            type: "Swap",
            subtype: "TOKEN_TO_TOKEN",
            router_contract: tx.to,
            routerLabel,
            input_asset,
            output_asset,
            minTokensExpected: amountOutMin,
            path,
            recipient,
            summary: `Swapped ${amountIn} ${input_asset} for ${output_asset} via ${routerLabel}`
        };
    }
    
    //-- NTFs --

    //ERC721 SAFE_TRANSFERFROM
    else if (methodId === "0x42842e0e" || methodId === "0xb88d4fde"){
        const fromSlot = tx.input.slice(10,74);
        const toSlot = tx.input.slice(74,138);
        const tokenIdSlot = tx.input.slice(138, 202);

        const from = decodeAddress(fromSlot);
        const to = decodeAddress(toSlot);
        const tokenId = decodeUint(tokenIdSlot).toString();

        return{
            hash: tx.hash,
            type: "NFT",
            standard: "ERC721",
            subtype: "TRANSFER",
            collection: tx.to,
            from,
            to,
            tokenId,
            summary: `Transferred NFT #${tokenId} from ${getDisplay(from)} to ${getDisplay(to)}`
        };
    }

    //ERC721 TRANSFER_FROM
    // Note: ERC721 transferFrom uses the same selector as ERC20 transferFrom,
    // so this behavior is not distinguishable from the raw transaction data alone.

    //SET APPROVAL
    else if(methodId === "0x095ea7b3"){
        const operatorSlot = tx.input.slice(10,74);
        const tokenIdSlot = tx.input.slice(74,138);

        const operator = decodeAddress(operatorSlot);
        const tokenId = decodeUint(tokenIdSlot).toString();

        return{
            hash: tx.hash,
            type: "NFT",
            standard: "ERC721",
            subtype: "APPROVE",
            collection: tx.to,
            operator, 
            tokenId,
            summary: `Approved ${getDisplay(operator)} to manage NFT #${tokenId}.`
        };
    }

    //SET APPROVAL_FOR_ALL
    else if (methodId === "0xa22cb465"){
        const operatorSlot = tx.input.slice(10,74);
        const approvedSlot = tx.input.slice(74,138);

        const operator = decodeAddress(operatorSlot);
        const approved = decodeUint(approvedSlot);

        return {
            hash: tx.hash,
            type: "NFT",
            standard: "ERC721/ERC1155",
            subtype: "APPROVAL_FOR_ALL",
            collection: tx.to,
            operator,
            approved,
            summary: approved
                ? `Granted ${getDisplay(operator)} permission to manage all NFTs.`
                : `Revoked ${getDisplay(operator)} permission to manage all NFTs.`
        };
    }

    //ERC1155 SAFE_TRANSFERFROM
    else if (methodId === "0xf242432a"){
        const fromSlot = tx.input.slice(10,74);
        const toSlot = tx.input.slice(74,138);
        const tokenIdSlot = tx.input.slice(138,202);
        const amountSlot = tx.input.slice(202,266);

        const from = decodeAddress(fromSlot);
        const to = decodeAddress(toSlot);
        const tokenId = decodeUint(tokenIdSlot).toString();
        const amount = decodeUint(amountSlot).toString();
        
        return {
            hash: tx.hash,
            type: "NFT",
            standard: "ERC1155",
            subtype: "TRANSFER",
            collection: tx.to,
            from,
            to,
            tokenId,
            amount,
            summary: `Transferred ${amount} unit(s) of NFT #${tokenId} from ${getDisplay(from)} to ${getDisplay(to)}.`
        };
    }

    //ERC1155 SAFE BATCH TRANSFER FROM
    else if (methodId === "0x2eb2c2d6"){
        const fromSlot = tx.input.slice(10,74);
        const toSlot = tx.input.slice(74,138);
        const from = decodeAddress(fromSlot);
        const to = decodeAddress(toSlot);

        return{
            hash: tx.hash,
            type: "NFT",
            standard: "ERC1155",
            subtype: "BATCH_TRANSFER",
            collection: tx.to,
            from,
            to,
            summary: `Batch transferred ERC1155 NFT assets from ${getDisplay(from)} to ${getDisplay(to)}`
        };
    }

    //CONTRACT INTERACTION
    else {
        type = "Contract Interaction";
        const contract = contractLabels[tx.to?.toLowerCase()];
        if (contract){
            return {
                hash: tx.hash,
                from: tx.from,
                to: tx.to,
                amountEth,
                type,
                protocol: contract.name,
                protocolType: contract.type,
                summary: `Interacted with ${contract.name}` + (amountEth>0?` and sent ${amountEth} ETH `:``)
            };
        }
        return {
            hash: tx.hash,
            from: tx.from,
            to: tx.to,
            amountEth,
            type,
            summary: `Interacted with contract ${getDisplay(tx.to)}`+ (amountEth>0?` and sent ${amountEth} ETH `:``)
        };
    }
    return {
        hash: tx.hash,
        from: tx.from,
        to: tx.to,
        amountEth,
        type,
        summary: `${getDisplay(tx.from)} sent ${amountEth} ETH to ${getDisplay(tx.to)}.`
    };
}

export function explainInternalTransaction(tx){
    const valueEth = getAmount(BigInt(tx.value),18);
    return {
        from: tx.from,
        to: tx.to,
        amountEth: valueEth,
        type: tx.type,
        summary: `${tx.type} moved ${valueEth} ETH from ${getDisplay(tx.from)} to ${getDisplay(tx.to)}.`
    };
}

export function analyzeRisk(tx){
    const warnings = [];

    //Rules
    // Rule1: Unlimited Approval or Approval to unknown address
    if (tx.type === "Token Approval"){
        if (tx.amount === "unlimited"){
            warnings.push("Unlimited token approval granted");
        }
        if (!getLabel(tx.spender)){
            warnings.push("Approval granted to unknown address");
        }
    }
    // Rule2: Unknown Contract Creation
    if (tx.type === "Contract Creation" && !getLabel(tx.to)){
        warnings.push("Interacted with unknown contract");
    }
    // Rule3: High Value Transfer (Whale alert)
    if (tx.amountEth && tx.amountEth > 5){
        warnings.push("High value transaction. Double check recipient");
    }
    // Rule4: NFT Approval for all
    if (tx.subtype === "APPROVAL_FOR_ALL"){
        warnings.push("Granted full NFT control to a contract");
        if (!getLabel(tx.operator)){
            warnings.push("NFT approved to unknown operator");
        }
    }
    // Rule5: Unknown contract interaction
    if ( tx.type === "Contract Interaction"){

        if (!getLabel(tx.to)){
            warnings.push("Interacted with unknown contract");
        }
        if (tx.amountEth === 0){
            warnings.push("No ETH transferred. Action depends on contract logic");
        }
    }
    //Rule6: Swap via unknown router
    if (tx.type === "Swap"){
        if (!getLabel(tx.router_contract || tx.to)){
            warnings.push("Swap executed via unknown router");
        }
        if (tx.swapDetails) {
            const outputs = tx.swapDetails.outputs;
            if (!outputs || outputs.length === 0){
                warnings.push("Swap produced no output");
            }
        }
    }
    //Rule7: Transfer to/from unknown token
    if (tx.type === "Token Transfer"){
        if (!getTokenInfo(tx.to)?.symbol){
            warnings.push("Interacting with unknown token");
        }
    }
    return {
        warnings,
        riskLevel: getRiskLevel(warnings)
    };
}

export function decodeSwapFromLogs(tx,receipt,internaltxs){
    const logs = receipt?.logs || receipt?.result?.logs || [];
    if (!Array.isArray(logs)||logs.length === 0){
        return null;
    }

    const Transfer_topic = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

    //filtering transfer logs
    const transferLogs = logs.filter(
        log => log.topics[0]?.toLowerCase() === Transfer_topic
    );

    //parsing transfer logs
    const transfers = transferLogs.map(log => {
        const from = decodeUint(log.topics[1].slice(26));
        const to = decodeUint(log.topics[2].slice(26));
        const amount = BigInt(log.data);
        return {
            token: log.address,
            from,
            to,
            amount
        };
    });
    if (!transfers || transfers.length === 0){
        return null;
    }
    const user = tx.from?.toLowerCase();

    const balanceMap = {};
    
    for (const t of transfers){
        const token = t.token?.toLowerCase();
        
        if (!balanceMap[token]){
            balanceMap[token] = 0n;
        }
        
        //user sent
        if (t.from?.toLowerCase() === user){
            balanceMap[token] -= t.amount;    
        }
        
        //user received
        if (t.to?.toLowerCase() === user){
            balanceMap[token] += t.amount;
        }
    }
    const ethValue = BigInt(tx.value || "0x");

    if (ethValue > 0n){
        balanceMap["ETH"] = (balanceMap["ETH"] || 0n) - ethValue;
    }
    
    for (const itx of internaltxs){
        if (itx.to?.toLowerCase() === user){
            const value = BigInt(itx.value);
            if (value>0n){
                balanceMap["ETH"] = (balanceMap["ETH"] || 0n) + value;
            }
        }

        if (itx.from?.toLowerCase() === user){
            const value = BigInt(itx.value);

            if (value>0n){
                balanceMap["ETH"] = (balanceMap["ETH"] || 0n)-value;
            }
        }
    }
    const inputs = [];
    const outputs = [];
    for (const [token,amount] of Object.entries(balanceMap)){
        if (amount < 0n){
            inputs.push({ token, amount: (-amount).toString() });
        }
        else if (amount > 0n){
            outputs.push({ token, amount: amount.toString() });
        }
    }

    if (!inputs.length && !outputs.length){
        return null;
    }

    const inputStr = inputs.map(i=>{
        const iInfo = getTokenInfo(i.token);
        return `${getAmount(BigInt(i.amount), iInfo.decimals)} ${iInfo.symbol}`
    })
    .join(" + ");
    const outputStr = outputs.map(o=>{
        const oInfo = getTokenInfo(o.token);
        return `${getAmount(BigInt(o.amount),oInfo.decimals)} ${oInfo.symbol}`
    })
    .join(" + ");
    
    return {
        inputs,
        outputs,
        summary: `Swapped ${inputStr} for ${outputStr}`
    };
}

export function buildFinalSummary(main){
    if (main.type === "Swap" && main.swapDetails){
        const inputs = main.swapDetails.inputs
        .map(i=> {
            const tokenInfo = getTokenInfo(i.token);
            const formatted = getAmount(BigInt(i.amount), tokenInfo.decimals).toFixed(4);
            return `${formatted} ${tokenInfo.symbol}`;
        })
        .join(" + ");

        const outputs = main.swapDetails.outputs
        .map(o=> {
            const tokenInfo = getTokenInfo(o.token);
            const formatted = getAmount(BigInt(o.amount), tokenInfo.decimals).toFixed(4);
            return `${formatted} ${tokenInfo.symbol}`;
        })
        .join(" + ");

        const protocol = main.routerLabel || "";

        return `Swapped ${inputs} for ${outputs}` + 
            (protocol ? ` via ${protocol}` : "");
    }

    if (main.type === "Token Transfer"){
        return `${getDisplay(main.from)} sent ${main.amount} ${main.symbol} to ${getDisplay(main.to)}`;
    }

    if (main.type === "NFT"){
        return main.summary;
    }

    return main.summary;
}

const tx = {
  "blockHash": "0xa5e23ba1249db879a1366d2c29ad40703d1bfd03361b039baa050d6777da2305",
  "blockNumber": "0x17d9589",
  "blockTimestamp": "0x69f5f7ef",
  "from": "0xad4efbb1f7951477f1e15869e59b3061d21af1ff",
  "gas": "0x35b60",
  "gasPrice": "0x125f9e18",
  "maxFeePerGas": "0x170f7324",
  "maxPriorityFeePerGas": "0x71",
  "hash": "0xfbe584755dc4f62493527fdb449c48d8b8f138c89677c2fb13f182f850c3d61b",
  "input": "0x18cbafe500000000000000000000000000000000000000019b7e50e4af83b0000000000000000000000000000000000000000000000000000000000005339a0f1d0d4b6b00000000000000000000000000000000000000000000000000000000000000a0000000000000000000000000ad4efbb1f7951477f1e15869e59b3061d21af1ff0000000000000000000000000000000000000000000000000000000069f5f8fa000000000000000000000000000000000000000000000000000000000000000200000000000000000000000045547ab0100f5e8b158258b6d94d7586de69fc21000000000000000000000000c02aaa39b223fe8d0a0e5c4f27ead9083c756cc2",
  "nonce": "0xb",
  "to": "0x7a250d5630b4cf539739df2c5dacb4c659f2488d",
  "transactionIndex": "0x1c2",
  "value": "0x0",
  "type": "0x2",
  "accessList": [],
  "chainId": "0x1",
  "v": "0x1",
  "r": "0xb8efe7f033c6d84f98f0cfefbfc0d6042161ab4fa3a1005015b3a9f0b6451007",
  "s": "0x1737e00ccf32c9b684d8dc24d1056e7b3e032e5476ffa0821889ca6624f9c199",
  "yParity": "0x1"
};
const internaltxs = [
  {
    "blockNumber": "25007497",
    "timeStamp": "1777727471",
    "from": "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2",
    "to": "0x7a250d5630b4cf539739df2c5dacb4c659f2488d",
    "value": "395198897427125097",
    "contractAddress": "",
    "input": "",
    "type": "call",
    "gas": "2300",
    "gasUsed": "83",
    "isError": "0",
    "errCode": ""
  },
  {
    "blockNumber": "25007497",
    "timeStamp": "1777727471",
    "from": "0x7a250d5630b4cf539739df2c5dacb4c659f2488d",
    "to": "0xad4efbb1f7951477f1e15869e59b3061d21af1ff",
    "value": "395198897427125097",
    "contractAddress": "",
    "input": "",
    "type": "call",
    "gas": "69385",
    "gasUsed": "0",
    "isError": "0",
    "errCode": ""
  }
];
const receipt = {"jsonrpc":"2.0","id":1,"result":{"blockHash":"0xa5e23ba1249db879a1366d2c29ad40703d1bfd03361b039baa050d6777da2305","blockNumber":"0x17d9589","contractAddress":null,"cumulativeGasUsed":"0x25b09a7","effectiveGasPrice":"0x125f9e18","from":"0xad4efbb1f7951477f1e15869e59b3061d21af1ff","gasUsed":"0x1f125","logs":[{"address":"0x45547ab0100f5e8b158258b6d94d7586de69fc21","topics":["0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef","0x000000000000000000000000ad4efbb1f7951477f1e15869e59b3061d21af1ff","0x000000000000000000000000d8162fd2ee09b2f7fcd4a86e81029be02644606b"],"data":"0x00000000000000000000000000000000000000019b7e50e4af83b00000000000","blockNumber":"0x17d9589","transactionHash":"0xfbe584755dc4f62493527fdb449c48d8b8f138c89677c2fb13f182f850c3d61b","transactionIndex":"0x1c2","blockHash":"0xa5e23ba1249db879a1366d2c29ad40703d1bfd03361b039baa050d6777da2305","blockTimestamp":"0x69f5f7ef","logIndex":"0x46b","removed":false},{"address":"0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2","topics":["0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef","0x000000000000000000000000d8162fd2ee09b2f7fcd4a86e81029be02644606b","0x0000000000000000000000007a250d5630b4cf539739df2c5dacb4c659f2488d"],"data":"0x000000000000000000000000000000000000000000000000057c074da8c51369","blockNumber":"0x17d9589","transactionHash":"0xfbe584755dc4f62493527fdb449c48d8b8f138c89677c2fb13f182f850c3d61b","transactionIndex":"0x1c2","blockHash":"0xa5e23ba1249db879a1366d2c29ad40703d1bfd03361b039baa050d6777da2305","blockTimestamp":"0x69f5f7ef","logIndex":"0x46c","removed":false},{"address":"0xd8162fd2ee09b2f7fcd4a86e81029be02644606b","topics":["0x1c411e9a96e071241c2f21f7726b17ae89e3cab4c78be50e062b03a9fffbbad1"],"data":"0x00000000000000000000000000000000000000d12f8c58932b470158904ee7dd000000000000000000000000000000000000000000000002c665203170736c3f","blockNumber":"0x17d9589","transactionHash":"0xfbe584755dc4f62493527fdb449c48d8b8f138c89677c2fb13f182f850c3d61b","transactionIndex":"0x1c2","blockHash":"0xa5e23ba1249db879a1366d2c29ad40703d1bfd03361b039baa050d6777da2305","blockTimestamp":"0x69f5f7ef","logIndex":"0x46d","removed":false},{"address":"0xd8162fd2ee09b2f7fcd4a86e81029be02644606b","topics":["0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822","0x0000000000000000000000007a250d5630b4cf539739df2c5dacb4c659f2488d","0x0000000000000000000000007a250d5630b4cf539739df2c5dacb4c659f2488d"],"data":"0x00000000000000000000000000000000000000019b7e50e4af83b0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000057c074da8c51369","blockNumber":"0x17d9589","transactionHash":"0xfbe584755dc4f62493527fdb449c48d8b8f138c89677c2fb13f182f850c3d61b","transactionIndex":"0x1c2","blockHash":"0xa5e23ba1249db879a1366d2c29ad40703d1bfd03361b039baa050d6777da2305","blockTimestamp":"0x69f5f7ef","logIndex":"0x46e","removed":false},{"address":"0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2","topics":["0x7fcf532c15f0a6db0bd6d0e038bea71d30d808c7d98cb3bf7268a95bf5081b65","0x0000000000000000000000007a250d5630b4cf539739df2c5dacb4c659f2488d"],"data":"0x000000000000000000000000000000000000000000000000057c074da8c51369","blockNumber":"0x17d9589","transactionHash":"0xfbe584755dc4f62493527fdb449c48d8b8f138c89677c2fb13f182f850c3d61b","transactionIndex":"0x1c2","blockHash":"0xa5e23ba1249db879a1366d2c29ad40703d1bfd03361b039baa050d6777da2305","blockTimestamp":"0x69f5f7ef","logIndex":"0x46f","removed":false}],"logsBloom":"0x00200000020000000000000084000000000000000000000000010000000000000000000000000000000000000000000002000000080000000000000400000000000400000000000000000008000000200000000000600110000000000400000000000000000000000000000000000000000000000000048000000010000000000000000000000000004000000000000000000000000000080000004000000000000000000000000000000000000000000000000000000000000000000000000000000002000000000000000008000000000000000000001000080002000020000000200004000000000000000000000000000000000000000000000000000000","status":"0x1","to":"0x7a250d5630b4cf539739df2c5dacb4c659f2488d","transactionHash":"0xfbe584755dc4f62493527fdb449c48d8b8f138c89677c2fb13f182f850c3d61b","transactionIndex":"0x1c2","type":"0x2"}};
const enrich = decodeSwapFromLogs(tx,receipt,internaltxs);
console.log(enrich);

// export function decodeSwapFromLogs(tx, receipt){
//     let name;
//     const enriched = [];
//     const logs = receipt.logs || receipt.result.logs;
//     for (const log in logs){

        
//         const LogIndex = Number(logs.LogIndex);

//         const topics = logs.topics;
//         const func = topics[0];

//         let enriched = {
//             name: name,
//             LogIndex: LogIndex
//         };
//         //Transfer
//         if (func === "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"){
//             name = "Transfer";
//             enriched.src = topics[1];
//             enriched.dst = topics[2];
//             enriched.data = Number(logs.data);
//         }
//         //Sync
//         else if (func === "0x1c411e9a96e071241c2f21f7726b17ae89e3cab4c78be50e062b03a9fffbbad1"){
//             name = "Sync";
//             enriched.reserve0 = Number(logs.data.slice(2,66));
//             enriched.reserve1 = Number(decodeUint(logs.data.slice(66)));
            
//         }
//         //Swap
//         else if (func === "0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822"){
//             name = "Swap";
//             enriched.sender = topics[1];
//             enriched.to = topics[2];
//             const data = logs.data.slice(2)
//             enriched.amount0in = decodeUint(data.slice(0,64));
//             enriched.amount1in = decodeUint(data.slice(64,128));
//             enriched.amount0out = decodeUint(data.slice(128,192));
//             enriched.amount1out = decodeUint(data.slice(192));

//         }
//         //Withdrawal
//         else if (func === "0x7fcf532c15f0a6db0bd6d0e038bea71d30d808c7d98cb3bf7268a95bf5081b65"){
//             name = "Withdrawal";
//             enriched.src = topics[1];
//             enriched.data = logs.data;
//         }
//         enriched_data.a
//     }
//     return enriched_data;
// }