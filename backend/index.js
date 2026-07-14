import axios from "axios";
const API_KEY = "8129Q45KV92IQU66FGHJTP13Y37B4NN66G";
const address = "0x4838B106FCe9647Bdf1E7877BF73cE8B0BAD5f97";

function explainTransaction(tx,wallet){
    const isSender = tx.from.toLowerCase()===wallet.toLowerCase();
    const ethValue = Number(tx.value)/1e18;
    let action;
    if (isSender){
        action = `sent ${ethValue.toFixed(6)} ETH`;
    } else {
        action = `received ${ethValue.toFixed(6)} ETH`;
    }

    const status = tx.isError === "1"?"failed":"succeeded";

    return {
        summary: `This wallet ${action} ${isSender?"to":"from"} another address.`,
        status, 
        gasUsed: tx.gasUsed,
        hash: tx.hash,
    };
}

async function main(){
    const url = "https://api.etherscan.io/v2/api"+
    `?apikey=${API_KEY}`+
    `&chainid=1`+
    `&module=account`+
    `&action=txlist`+
    `&address=${address}`+
    `&startblock=0`+
    `&endblock=99999999`+
    `&sort=desc`;

  
    const response = await axios.get(url);
    if (response.data.status!=="1"){
        console.error("Etherscan error: ",response.data.message);
        return;
    }
    const txs = response.data.result.slice(0,5);

    console.log("Latest transactions: \n");
    for (const tx of txs){
        const explanation = explainTransaction(tx, address);
        console.log(explanation);
    };
}
main().catch(console.error);