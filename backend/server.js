import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import { fetchInternalTransactionsByHash, fetchTransactionByHash, fetchTransactionReceipt, fetchTransactions, fetchBlockByNumber } from "./etherscan.js";
import { analyzeRisk, explainInternalTransaction, explainSingleTransaction, explainTransaction, decodeSwapFromLogs, buildFinalSummary } from "./explainer.js";

dotenv.config();

const app = express();
app.use(cors());
const PORT = process.env.PORT || 5000;
const addr = process.env.address;
const hash = process.env.txhash;

const cache = new Map();

app.get("/health",(req,res)=>{
    res.json({status: "ok"});
});
app.get("/transactions/:address",async (req,res)=>{
    try{
        const txs = await fetchTransactions(
            req.params.address,
            process.env.ETHERSCAN_API_KEY
        );
        res.json(txs.slice(0,10));
    }
    catch(err){
        res.status(500).json({"error in transactions/address route": err.message});
    }
});
app.get("/explain/:address",async (req,res)=>{
    try{
        const txs = await fetchTransactions(
            req.params.address,
            process.env.ETHERSCAN_API_KEY
        );
        const explained = txs.slice(0,10).map((tx)=>explainTransaction(tx,req.params.address));

        res.json(explained);
    }
    catch(err){
        res.status(500).json({"error in explain/address route": err.message});
    }
});

app.get("/transaction/:hash",async (req,res)=>{
    try{
        const tx = await fetchTransactionByHash(
            req.params.hash,
            process.env.ETHERSCAN_API_KEY
        );
        res.json(tx);
    }
    catch(err){
        res.status(500).json({"error in transaction/hash route": err.message});
    }
});

app.get("/explain_tx/:hash",async (req,res)=>{
    try{
        const tx = await fetchTransactionByHash(
            req.params.hash,
            process.env.ETHERSCAN_API_KEY
        );
        const explained = explainSingleTransaction(tx);
        res.json(explained);
    }
    catch(err){
        res.status(500).json({"error in explain_transaction/hash route": err.message});
    }
});

app.get("/internal/:hash",async (req,res)=>{
    try{
        const tx = await fetchInternalTransactionsByHash(
            req.params.hash,
            process.env.ETHERSCAN_API_KEY
        );
        res.json(tx);
    }
    catch(err){
        res.status(500).json({"error in internal/hash route": err.message});
    }
});

app.get("/explain_internaltx/:hash", async (req,res)=>{
    try{
        const txs = await fetchInternalTransactionsByHash(
            req.params.hash,
            process.env.ETHERSCAN_API_KEY
        );
        const explained = txs.map((tx)=>explainInternalTransaction(tx));
        res.json(explained);
    }
    catch(err){
        res.status(500).json({"error in explain_internal_transaction/hash route": err.message});
    }
});

app.get("/analyze/:hash", async (req,res)=>{
    try{
        const hash = req.params.hash;

        const cached = cache.get(hash);
        if (cached && cached.expiresAt > Date.now()){
            return res.json(cached.data);
        }

        const tx =await fetchTransactionByHash(
            hash,
            process.env.ETHERSCAN_API_KEY
        );
        const internaltxs = (await fetchInternalTransactionsByHash(
            hash,
            process.env.ETHERSCAN_API_KEY
        ))||[];
        
        const explainedMain = explainSingleTransaction(tx);
        const explainedInternal = internaltxs.map(itx => explainInternalTransaction(itx));
        const risk = analyzeRisk(explainedMain) || {warnings:[], riskLevel: "LOW", analyzed: false}

        let swapDetails = null;
        const shouldAnalyzeDeep = explainedMain.type === "Swap" || explainedMain.type === "Contract Interaction"
        try {
            if (shouldAnalyzeDeep) {
                const receipt = await fetchTransactionReceipt(
                    hash,
                    process.env.ETHERSCAN_API_KEY
                );
                swapDetails = decodeSwapFromLogs(tx, receipt, internaltxs);
            }
        }
        catch(err){
            swapDetails = null;
        }
        if (swapDetails && swapDetails.inputs.length>0 && swapDetails.outputs.length>0){
            explainedMain.type = "Swap";
            explainedMain.swapDetails = swapDetails;
        }
        
        explainedMain.timestamp = tx.blockTimestamp || null;

        const finalSummary = buildFinalSummary(explainedMain);
        
        const data={
            hash,
            summary: finalSummary,
            main: explainedMain,
            internal: explainedInternal,
            risk,
        };
        res.json(data);
        data.cache = true;
        cache.set(hash, {
            data,
            expiresAt: Date.now()+120000
        });
    }
    catch(err){
        res.status(500).json({"error in analyze route": err.message});
    }
});
app.listen(PORT, ()=>{
    console.log(`Server running on port ${PORT}.
        Click here to go to 
        1. http://localhost:${PORT}/health
        2. http://localhost:${PORT}/transactions/${addr}
        3. http://localhost:${PORT}/explain/${addr}
        4. http://localhost:${PORT}/transaction/${hash}
        5. http://localhost:${PORT}/explain_tx/${hash}
        6. http://localhost:${PORT}/internal/${hash}
        7. http://localhost:${PORT}/explain_internaltx/${hash}
        8. http://localhost:${PORT}/analyze/${hash}
        `);
})