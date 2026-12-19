-- Add to an inspected generated migration AFTER CREATE TABLE statements.
-- PostgreSQL defaults from the proposed schema, no existing table modifications.
ALTER TABLE "CollectionPurchase" ADD CONSTRAINT "purchase_invoice_nonnegative" CHECK ("invoiceTotal" >= 0);
ALTER TABLE "CollectionPurchaseLine" ADD CONSTRAINT "purchase_line_valid" CHECK ("quantity" > 0 AND ("grossAmount" IS NULL OR "grossAmount" >= 0));
ALTER TABLE "CollectionPurchaseAdjustment" ADD CONSTRAINT "purchase_adjustment_positive" CHECK ("amount" > 0);
ALTER TABLE "CollectionPurchaseAllocation" ADD CONSTRAINT "purchase_allocation_positive" CHECK ("amount" > 0);
ALTER TABLE "CollectionPurchasePayment" ADD CONSTRAINT "purchase_payment_valid" CHECK ("amount" > 0 AND ("economicCost" IS NULL OR "economicCost" >= 0));
ALTER TABLE "CollectionItem" ADD CONSTRAINT "collection_item_valid" CHECK ("quantity" > 0 AND ("costBasisAmount" IS NULL OR "costBasisAmount" >= 0) AND (("costBasisAmount" IS NULL) = ("costBasisCurrency" IS NULL)));
ALTER TABLE "CollectionSaleLine" ADD CONSTRAINT "sale_line_valid" CHECK ("quantity" > 0 AND "proceeds" >= 0 AND "fees" >= 0 AND "shippingCost" >= 0 AND ("costBasisAmount" IS NULL OR "costBasisAmount" >= 0) AND (("costBasisAmount" IS NULL) = ("costBasisCurrency" IS NULL)));
ALTER TABLE "CollectionPurchaseRefund" ADD CONSTRAINT "refund_valid" CHECK ("amount" >= 0 AND ("economicAmount" IS NULL OR "economicAmount" >= 0));
-- The aggregate, quantity, authorization and lifecycle rules in README
-- must be enforced by transactional services or database triggers before launch.
