import sampleCounterItemsImg from '../assets/images/sample_counter_items_1796106448346.jpg';
import sampleHandwrittenSlipImg from '../assets/images/sample_handwritten_slip_1796106448816.jpg';
import sampleSupplierBillImg from '../assets/images/sample_supplier_bill_1796106449077.jpg';

export type DocumentType = 'SALES_INVOICE' | 'PURCHASE_BILL' | 'COUNTER_ESTIMATE';

export type TaxType = 'INTRA_STATE_CGST_SGST' | 'INTER_STATE_IGST';

export type RetailUnit = 'PCS' | 'KG' | 'PKT' | 'BOX' | 'LTR';

export interface PartyDetails {
  name: string;
  gstin: string | null;
  state: string;
  state_code: string;
}

export interface InvoiceMeta {
  invoice_number: string;
  invoice_date: string;
  tax_type: TaxType;
}

export interface LineItem {
  item_name: string;
  hsn_code: string;
  quantity: number;
  unit: RetailUnit;
  unit_price: number;
  price_estimated: boolean;
  discount_amount: number;
  taxable_value: number;
  gst_rate_percent: number;
  cgst_rate: number;
  cgst_amount: number;
  sgst_rate: number;
  sgst_amount: number;
  igst_rate: number;
  igst_amount: number;
  line_total: number;
}

export interface InvoiceTotals {
  total_taxable_value: number;
  total_cgst: number;
  total_sgst: number;
  total_igst: number;
  round_off: number;
  grand_total: number;
}

export interface TallyPrimeMapping {
  voucher_type: 'Sales' | 'Purchase';
  party_ledger_name: string;
  accounting_ledger: string;
  cgst_ledger: string;
  sgst_ledger: string;
  igst_ledger: string;
}

export type DetectedImageCategory =
  | 'SUPPLIER_BILL'
  | 'HANDWRITTEN_SLIP'
  | 'PHYSICAL_ITEMS'
  | 'NOT_A_BILL';

export interface BillDetectionResult {
  is_bill_or_retail_image: boolean;
  detected_category: DetectedImageCategory;
  confidence: number;
  detected_summary: string;
  rejection_reason: string;
}

export interface GstDocument {
  document_type: DocumentType;
  confidence_score: number;
  needs_manual_review: boolean;
  review_notes: string;
  party_details: PartyDetails;
  invoice_meta: InvoiceMeta;
  line_items: LineItem[];
  totals: InvoiceTotals;
  tally_prime_mapping: TallyPrimeMapping;
}

export interface HsnTaxSummaryRow {
  hsn_code: string;
  gst_rate_percent: number;
  taxable_value: number;
  cgst_rate: number;
  cgst_amount: number;
  sgst_rate: number;
  sgst_amount: number;
  igst_rate: number;
  igst_amount: number;
  total_tax: number;
}

export interface StoreProfile {
  business_name: string;
  gstin: string;
  address: string;
  state: string;
  state_code: string;
  default_invoice_prefix: string;
  phone?: string;
  email?: string;
  bank_name?: string;
  account_number?: string;
  ifsc_code?: string;
  upi_id?: string;
}

export interface SavedVoucher {
  id: string;
  saved_at: string;
  source_preview?: string;
  document: GstDocument;
}

export interface IndianStateCode {
  code: string;
  name: string;
}

export const INDIAN_STATE_CODES: IndianStateCode[] = [
  { code: '01', name: 'Jammu & Kashmir' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' },
  { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' },
  { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' },
  { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '24', name: 'Gujarat' },
  { code: '26', name: 'Dadra & Nagar Haveli and Daman & Diu' },
  { code: '27', name: 'Maharashtra' },
  { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' },
  { code: '31', name: 'Lakshadweep' },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry' },
  { code: '35', name: 'Andaman & Nicobar Islands' },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '38', name: 'Ladakh' },
];

export interface HsnReferenceItem {
  hsn: string;
  description: string;
  category: string;
  gstRate: number;
  typicalUnit: RetailUnit;
}

export const RETAIL_HSN_DIRECTORY: HsnReferenceItem[] = [
  { hsn: '25010010', description: 'Common Salt / Iodised Table Salt (Tata Salt)', category: 'Staples', gstRate: 0, typicalUnit: 'PKT' },
  { hsn: '10063020', description: 'Basmati Rice (Packaged / Branded)', category: 'Grains & Pulses', gstRate: 5, typicalUnit: 'KG' },
  { hsn: '11010000', description: 'Wheat Flour / Atta (Branded Packaged)', category: 'Grains & Pulses', gstRate: 5, typicalUnit: 'KG' },
  { hsn: '07134000', description: 'Toor Dal / Lentils (Packaged)', category: 'Grains & Pulses', gstRate: 5, typicalUnit: 'KG' },
  { hsn: '17019990', description: 'Refined Cane Sugar', category: 'Staples', gstRate: 5, typicalUnit: 'KG' },
  { hsn: '15121910', description: 'Edible Mustard / Sunflower Oil', category: 'Cooking Oils', gstRate: 5, typicalUnit: 'LTR' },
  { hsn: '04051000', description: 'Pasteurised Table Butter (Amul)', category: 'Dairy', gstRate: 12, typicalUnit: 'PKT' },
  { hsn: '04069000', description: 'Processed Cheese / Paneer', category: 'Dairy', gstRate: 12, typicalUnit: 'PKT' },
  { hsn: '19023010', description: 'Instant Noodles & Vermicelli (Maggi)', category: 'Packaged Foods', gstRate: 18, typicalUnit: 'PKT' },
  { hsn: '19053100', description: 'Sweet Biscuits & Cookies (Parle-G)', category: 'Snacks & Bakery', gstRate: 18, typicalUnit: 'PKT' },
  { hsn: '21069099', description: 'Namkeen, Bhujia & Ready Mixes', category: 'Snacks & Bakery', gstRate: 12, typicalUnit: 'PKT' },
  { hsn: '09023020', description: 'Black Tea / Packaged Tea Leaves', category: 'Beverages', gstRate: 5, typicalUnit: 'PKT' },
  { hsn: '21011110', description: 'Instant Coffee Powder', category: 'Beverages', gstRate: 18, typicalUnit: 'PKT' },
  { hsn: '22021010', description: 'Aerated Soft Drinks & Soda', category: 'Beverages', gstRate: 28, typicalUnit: 'PCS' },
  { hsn: '33061020', description: 'Toothpaste & Oral Care (Colgate)', category: 'Personal Care', gstRate: 18, typicalUnit: 'PCS' },
  { hsn: '34011190', description: 'Bath Soaps & Toilet Soaps (Lux)', category: 'Personal Care', gstRate: 18, typicalUnit: 'PCS' },
  { hsn: '34022010', description: 'Washing Powder & Detergent Bars', category: 'Home Care', gstRate: 18, typicalUnit: 'PKT' },
  { hsn: '33051090', description: 'Hair Shampoos & Conditioners', category: 'Personal Care', gstRate: 18, typicalUnit: 'PCS' },
  { hsn: '48202000', description: 'Exercise Books & Notebooks', category: 'Stationery', gstRate: 12, typicalUnit: 'PCS' },
  { hsn: '85044090', description: 'Mobile Chargers & Power Adapters', category: 'Electronics', gstRate: 18, typicalUnit: 'PCS' },
];

export interface SampleDocumentPreset {
  id: string;
  label: string;
  subtitle: string;
  imageUrl: string;
  hint: 'PHYSICAL_ITEMS' | 'HANDWRITTEN_SLIP' | 'SUPPLIER_BILL';
}

export const SAMPLE_PRESETS: SampleDocumentPreset[] = [
  {
    id: 'counter-items',
    label: 'Physical Counter Items',
    subtitle: 'Groceries & FMCG packs on counter',
    imageUrl: sampleCounterItemsImg,
    hint: 'PHYSICAL_ITEMS',
  },
  {
    id: 'handwritten-slip',
    label: 'Handwritten Order Slip',
    subtitle: 'Kirana counter note with shorthand',
    imageUrl: sampleHandwrittenSlipImg,
    hint: 'HANDWRITTEN_SLIP',
  },
  {
    id: 'supplier-bill',
    label: 'Supplier Tax Invoice',
    subtitle: 'Printed B2B GST purchase bill',
    imageUrl: sampleSupplierBillImg,
    hint: 'SUPPLIER_BILL',
  },
];

export const DEFAULT_STORE_PROFILE: StoreProfile = {
  business_name: 'Ramesh Retail & Kirana Mart',
  gstin: '07ABCDE1234K1Z2',
  address: '123 Main Bazaar, Paharganj, New Delhi - 110005',
  state: 'Delhi',
  state_code: '07',
  default_invoice_prefix: 'INV-2026',
  phone: '+91 98110 12345',
  email: 'accounts@rameshmart.in',
  bank_name: 'State Bank of India',
  account_number: '30912456789',
  ifsc_code: 'SBIN0001234',
  upi_id: 'rameshmart@sbi',
};
