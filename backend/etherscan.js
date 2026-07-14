import axios from "axios";
const BASE_URL = "https://api.etherscan.io/v2/api";

async function RequestWithRetry(params){
    let lastError;
    for (let i=0; i<3; i++){
        try{
            const response = await axios.get(BASE_URL, {params});
            if(params.module==="account"){

                if (response.data.status ==="0" && response.data.message === "No transactions found"){
                    return [];
                }
                if (response.data.status === "1"){
                    return response.data.result;
                }
            }
            else if (params.module === "proxy"){
                if (response.data.result !== null && response.data.result !== undefined){
                    return response.data.result;
                }
            }
            lastError = new Error(response.data.result || "API failed");
        }
        catch(err){
            lastError = err;
        }
        await new Promise(r => setTimeout(r, 500));
    }
    throw lastError;
}
export async function fetchTransactions(address, apikey){
    const params = {
        apikey: apikey,
        chainid: 1,
        module: "account",
        action: "txlist",
        address,
        startblock: 0,
        endblock: 99999999,
        sort: "desc",
    };

    return await RequestWithRetry(params);
};

export async function fetchTransactionByHash(hash, apikey){
    const params = {
        apikey: apikey,
        chainid: 1,
        module: "proxy",
        action: "eth_getTransactionByHash",
        txhash: hash,
    };
    return await RequestWithRetry(params);
};

export async function fetchInternalTransactionsByHash(hash, apikey){
    const params = {
        apikey: apikey,
        chainid: 1,
        module: "account",
        action: "txlistinternal",
        txhash: hash,
    };
    return await RequestWithRetry(params);
}

export async function fetchTransactionReceipt(hash, apikey){
    const params = {
        apikey: apikey,
        chainid: 1,
        module: "proxy",
        action: "eth_getTransactionReceipt",
        txhash: hash,
    };
    return await RequestWithRetry(params);
}

export async function fetchBlockByNumber(blockNumber, apikey){
    const params = {
        apikey: apikey,
        chainid: 1,
        module: "proxy",
        action: "eth_getBlockByNumber",
        tag: blockNumber,
        boolean: "true",
    };
    return await RequestWithRetry(params);
}