# Accounting & Finance Foundation

Status: implemented operational posting foundation.

Completed POS sales atomically debit cash and/or external-tender clearing according to the payment allocation, then credit revenue plus sales-tax liability. Goods receipts atomically debit inventory and credit goods-received-not-invoiced. Every journal is tenant scoped, balanced in integer minor units, uniquely tied to its source, append-oriented, and audited.

This is not a complete accounting suite. Accounts payable, supplier invoices, cost-of-goods-sold valuation, bank reconciliation, posting periods, close controls, and financial statements remain future work.
