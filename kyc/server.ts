import express from "express";
import { createHash } from "node:crypto";

const app = express();
const PORT = 3001;

const submissions: Array<{
  wallet: string;
  hash: string;
  status: "pending";
}> = [];

app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "t-sukuk-kyc" });
});

app.get("/main", (_req, res) => {
	res.json("WIP");
})

app.post("/submit", (req, res) => {
	
	if(!req.body.wallet || !req.body.document){
		res.status(400).json({ error: "wallet and document required" })
		return;
	}
	
	const wallet = req.body.wallet;
	const document = req.body.document;
	
	const hash = createHash("sha256").update(document).digest("hex");
	
	submissions.push({ wallet, hash, status: "pending" });
	
	res.json({ wallet, hash, status: "pending" });
	// hash and store here
})

app.get("/pending", (_req, res) => {
  res.json({ pending: submissions });
});

app.listen(PORT, () => {
  console.log(`KYC mock API listening on http://127.0.0.1:${PORT}`);
});
