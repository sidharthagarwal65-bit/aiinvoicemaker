import { GstDocument, INDIAN_STATE_CODES, LineItem, StoreProfile, TaxType } from '../types/gst';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function validateGSTIN(gstin: string | null | undefined): {
  valid: boolean;
  stateCode?: string;
  stateName?: string;
} {
  if (!gstin || !gstin.trim()) {
    return { valid: false };
  }
  const normalized = gstin.trim().toUpperCase();
  const regex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
  if (!regex.test(normalized)) {
    return { valid: false };
  }
  const stateCode = normalized.slice(0, 2);
  const stateMatch = INDIAN_STATE_CODES.find((s) => s.code === stateCode);
  return {
    valid: true,
    stateCode,
    stateName: stateMatch?.name,
  };
}

export function recalculateLineItem(item: LineItem, taxType: TaxType): LineItem {
  const qty = Math.max(0, Number(item.quantity) || 0);
  const unitPrice = Math.max(0, Number(item.unit_price) || 0);
  const discount = Math.max(0, Number(item.discount_amount) || 0);
  const gstRate = Math.max(0, Number(item.gst_rate_percent) || 0);

  const gross = round2(unitPrice * qty);
  const taxableValue = round2(Math.max(0, gross - discount));

  if (taxType === 'INTER_STATE_IGST') {
    const igstRate = gstRate;
    const igstAmount = round2(taxableValue * (igstRate / 100));
    const lineTotal = round2(taxableValue + igstAmount);
    return {
      ...item,
      quantity: qty,
      unit_price: round2(unitPrice),
      discount_amount: round2(discount),
      taxable_value: taxableValue,
      gst_rate_percent: gstRate,
      cgst_rate: 0,
      cgst_amount: 0,
      sgst_rate: 0,
      sgst_amount: 0,
      igst_rate: igstRate,
      igst_amount: igstAmount,
      line_total: lineTotal,
    };
  }

  const halfRate = round2(gstRate / 2);
  const cgstAmount = round2(taxableValue * (halfRate / 100));
  const sgstAmount = round2(taxableValue * (halfRate / 100));
  const lineTotal = round2(taxableValue + cgstAmount + sgstAmount);

  return {
    ...item,
    quantity: qty,
    unit_price: round2(unitPrice),
    discount_amount: round2(discount),
    taxable_value: taxableValue,
    gst_rate_percent: gstRate,
    cgst_rate: halfRate,
    cgst_amount: cgstAmount,
    sgst_rate: halfRate,
    sgst_amount: sgstAmount,
    igst_rate: 0,
    igst_amount: 0,
    line_total: lineTotal,
  };
}

export function recalculateInvoice(doc: GstDocument, applyNearestRupeeRoundOff = true): GstDocument {
  const taxType = doc.invoice_meta.tax_type;
  const recalculatedItems = doc.line_items.map((item) => recalculateLineItem(item, taxType));

  const totalTaxable = round2(recalculatedItems.reduce((sum, i) => sum + i.taxable_value, 0));
  const totalCgst = round2(recalculatedItems.reduce((sum, i) => sum + i.cgst_amount, 0));
  const totalSgst = round2(recalculatedItems.reduce((sum, i) => sum + i.sgst_amount, 0));
  const totalIgst = round2(recalculatedItems.reduce((sum, i) => sum + i.igst_amount, 0));

  const exactGrand = round2(totalTaxable + totalCgst + totalSgst + totalIgst);
  let roundOff = 0;
  let grandTotal = exactGrand;

  if (applyNearestRupeeRoundOff) {
    const roundedRupee = Math.round(exactGrand);
    const diff = round2(roundedRupee - exactGrand);
    if (Math.abs(diff) <= 0.5 && Math.abs(diff) > 0) {
      roundOff = diff;
      grandTotal = roundedRupee;
    }
  }

  const isPurchase = doc.document_type === 'PURCHASE_BILL';
  const dominantRate =
    recalculatedItems.length > 0
      ? recalculatedItems.reduce((prev, cur) => (cur.taxable_value > prev.taxable_value ? cur : prev), recalculatedItems[0])
          .gst_rate_percent
      : 18;

  const updatedTally = {
    ...doc.tally_prime_mapping,
    voucher_type: isPurchase ? ('Purchase' as const) : ('Sales' as const),
    party_ledger_name:
      doc.tally_prime_mapping.party_ledger_name ||
      (doc.party_details.name && doc.party_details.name !== 'Cash Customer' ? doc.party_details.name : 'Cash'),
    accounting_ledger:
      doc.tally_prime_mapping.accounting_ledger ||
      `${isPurchase ? 'GST Purchase' : 'GST Sales'} @ ${dominantRate}%`,
    cgst_ledger: isPurchase ? 'Input CGST' : 'Output CGST',
    sgst_ledger: isPurchase ? 'Input SGST' : 'Output SGST',
    igst_ledger: isPurchase ? 'Input IGST' : 'Output IGST',
  };

  return {
    ...doc,
    line_items: recalculatedItems,
    totals: {
      total_taxable_value: totalTaxable,
      total_cgst: totalCgst,
      total_sgst: totalSgst,
      total_igst: totalIgst,
      round_off: roundOff,
      grand_total: grandTotal,
    },
    tally_prime_mapping: updatedTally,
  };
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return TENS[tens] + (ones ? ` ${ONES[ones]}` : '');
}

function integerToIndianWords(num: number): string {
  if (num === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const hundred = Math.floor((num % 1000) / 100);
  const rest = num % 100;

  if (crore > 0) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundred > 0) parts.push(`${ONES[hundred]} Hundred`);
  if (rest > 0) parts.push(twoDigitsToWords(rest));

  return parts.join(' ').trim();
}

export function numberToIndianWords(amount: number): string {
  const safe = Math.max(0, round2(amount));
  const rupees = Math.floor(safe);
  const paise = Math.round((safe - rupees) * 100);
  const rupeeText = `${integerToIndianWords(rupees)} Rupees`;
  if (paise > 0) {
    return `INR ${rupeeText} and ${twoDigitsToWords(paise)} Paise Only`;
  }
  return `INR ${rupeeText} Only`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toTallyDate(isoDate: string): string {
  const cleaned = isoDate.replace(/[^0-9]/g, '');
  if (cleaned.length === 8) return cleaned;
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

export function generateTallyPrimeXML(doc: GstDocument, store: StoreProfile): string {
  const voucherType = doc.tally_prime_mapping.voucher_type;
  const isPurchase = voucherType === 'Purchase';
  const tallyDate = toTallyDate(doc.invoice_meta.invoice_date);
  const partyLedger = escapeXml(doc.tally_prime_mapping.party_ledger_name || 'Cash');
  const accountingLedger = escapeXml(doc.tally_prime_mapping.accounting_ledger);
  const partyState = escapeXml(doc.party_details.state || store.state);
  const partyGstin = escapeXml(doc.party_details.gstin || '');
  const invNo = escapeXml(doc.invoice_meta.invoice_number);

  // In Tally XML, positive amounts are Debit, negative amounts are Credit (or vice versa depending on ISDEEMEDPOSITIVE)
  // For Sales: Party Dr (-grandTotal with ISDEEMEDPOSITIVE=Yes or standard positive), Sales Cr (+taxable), Tax Cr (+tax)
  // Using TallyPrime standard convention: ISDEEMEDPOSITIVE=Yes => negative amount; ISDEEMEDPOSITIVE=No => positive amount.
  const partySign = isPurchase ? '' : '-';
  const partyDeemedPositive = isPurchase ? 'No' : 'Yes';
  const ledgerSign = isPurchase ? '-' : '';
  const ledgerDeemedPositive = isPurchase ? 'Yes' : 'No';

  const taxEntries: string[] = [];
  if (doc.invoice_meta.tax_type === 'INTRA_STATE_CGST_SGST') {
    if (doc.totals.total_cgst > 0) {
      taxEntries.push(`          <LEDGERENTRIES.LIST>
            <LEDGERNAME>${escapeXml(doc.tally_prime_mapping.cgst_ledger)}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>${ledgerDeemedPositive}</ISDEEMEDPOSITIVE>
            <AMOUNT>${ledgerSign}${doc.totals.total_cgst.toFixed(2)}</AMOUNT>
          </LEDGERENTRIES.LIST>`);
    }
    if (doc.totals.total_sgst > 0) {
      taxEntries.push(`          <LEDGERENTRIES.LIST>
            <LEDGERNAME>${escapeXml(doc.tally_prime_mapping.sgst_ledger)}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>${ledgerDeemedPositive}</ISDEEMEDPOSITIVE>
            <AMOUNT>${ledgerSign}${doc.totals.total_sgst.toFixed(2)}</AMOUNT>
          </LEDGERENTRIES.LIST>`);
    }
  } else if (doc.totals.total_igst > 0) {
    taxEntries.push(`          <LEDGERENTRIES.LIST>
            <LEDGERNAME>${escapeXml(doc.tally_prime_mapping.igst_ledger)}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>${ledgerDeemedPositive}</ISDEEMEDPOSITIVE>
            <AMOUNT>${ledgerSign}${doc.totals.total_igst.toFixed(2)}</AMOUNT>
          </LEDGERENTRIES.LIST>`);
  }

  if (Math.abs(doc.totals.round_off) > 0) {
    const rOff = doc.totals.round_off;
    const roundSign = isPurchase ? (rOff >= 0 ? '-' : '') : rOff >= 0 ? '' : '-';
    const roundDeemed = roundSign === '-' ? 'Yes' : 'No';
    taxEntries.push(`          <LEDGERENTRIES.LIST>
            <LEDGERNAME>Round Off</LEDGERNAME>
            <ISDEEMEDPOSITIVE>${roundDeemed}</ISDEEMEDPOSITIVE>
            <AMOUNT>${roundSign}${Math.abs(rOff).toFixed(2)}</AMOUNT>
          </LEDGERENTRIES.LIST>`);
  }

  const inventoryEntries = doc.line_items
    .map(
      (item) => `          <ALLINVENTORYENTRIES.LIST>
            <STOCKITEMNAME>${escapeXml(item.item_name)}</STOCKITEMNAME>
            <ISDEEMEDPOSITIVE>${ledgerDeemedPositive}</ISDEEMEDPOSITIVE>
            <RATE>${item.unit_price.toFixed(2)}/${escapeXml(item.unit)}</RATE>
            <AMOUNT>${ledgerSign}${item.taxable_value.toFixed(2)}</AMOUNT>
            <ACTUALQTY>${item.quantity} ${escapeXml(item.unit)}</ACTUALQTY>
            <BILLEDQTY>${item.quantity} ${escapeXml(item.unit)}</BILLEDQTY>
            <ACCOUNTINGALLOCATIONS.LIST>
              <LEDGERNAME>${accountingLedger}</LEDGERNAME>
              <ISDEEMEDPOSITIVE>${ledgerDeemedPositive}</ISDEEMEDPOSITIVE>
              <AMOUNT>${ledgerSign}${item.taxable_value.toFixed(2)}</AMOUNT>
            </ACCOUNTINGALLOCATIONS.LIST>
          </ALLINVENTORYENTRIES.LIST>`
    )
    .join('\n');

  return `<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${escapeXml(store.business_name)}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <VOUCHER VCHTYPE="${voucherType}" ACTION="Create" OBJVIEW="Invoice Voucher View">
            <DATE>${tallyDate}</DATE>
            <VOUCHERTYPENAME>${voucherType}</VOUCHERTYPENAME>
            <VOUCHERNUMBER>${invNo}</VOUCHERNUMBER>
            <PARTYLEDGERNAME>${partyLedger}</PARTYLEDGERNAME>
            <STATENAME>${partyState}</STATENAME>
            <PLACEOFSUPPLY>${partyState}</PLACEOFSUPPLY>
            ${partyGstin ? `<PARTYGSTIN>${partyGstin}</PARTYGSTIN>` : ''}
            <ISINVOICE>Yes</ISINVOICE>
            <LEDGERENTRIES.LIST>
              <LEDGERNAME>${partyLedger}</LEDGERNAME>
              <ISDEEMEDPOSITIVE>${partyDeemedPositive}</ISDEEMEDPOSITIVE>
              <ISPARTYLEDGER>Yes</ISPARTYLEDGER>
              <AMOUNT>${partySign}${doc.totals.grand_total.toFixed(2)}</AMOUNT>
            </LEDGERENTRIES.LIST>
${taxEntries.join('\n')}
${inventoryEntries}
          </VOUCHER>
        </TALLYMESSAGE>
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
}
