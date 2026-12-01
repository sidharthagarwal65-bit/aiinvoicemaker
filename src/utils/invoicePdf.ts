import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { GstDocument, StoreProfile } from '../types/gst';
import {
  buildTallyDoubleEntryRows,
  buildVoucherNarration,
  computeHsnSummary,
  formatNumberIN,
  numberToIndianWords,
  round2,
} from './gstMath';

function getDocHeading(doc: GstDocument): string {
  if (doc.document_type === 'PURCHASE_BILL') return 'Tax Invoice (Purchase Record)';
  if (doc.document_type === 'COUNTER_ESTIMATE') return 'Counter Estimate / Bill';
  return 'Tax Invoice';
}

export function downloadA4TaxInvoicePdf(doc: GstDocument, store: StoreProfile): void {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 12;
  const contentW = pageWidth - margin * 2;
  const isPurchase = doc.document_type === 'PURCHASE_BILL';
  const isInterState = doc.invoice_meta.tax_type === 'INTER_STATE_IGST';

  // Authentic TallyPrime Header
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.text(getDocHeading(doc), pageWidth / 2, 13, { align: 'center' });

  pdf.setFont('helvetica', 'italic');
  pdf.setFontSize(7.5);
  pdf.setTextColor(70, 70, 70);
  pdf.text('(ORIGINAL FOR RECIPIENT)', pageWidth - margin, 13, { align: 'right' });
  pdf.setTextColor(0, 0, 0);

  // TallyPrime Top 2-Column Structured Box
  const topY = 16;
  const headerH = 54;
  pdf.setDrawColor(30, 30, 30);
  pdf.setLineWidth(0.28);
  pdf.rect(margin, topY, contentW, headerH);
  const midX = margin + contentW / 2;
  pdf.line(midX, topY, midX, topY + headerH);

  // Left Top: Supplier
  const supplierName = isPurchase ? doc.party_details.name : store.business_name;
  const supplierAddress = isPurchase
    ? `${doc.party_details.state} (State Code: ${doc.party_details.state_code})`
    : store.address;
  const supplierGstin = isPurchase ? doc.party_details.gstin || 'Unregistered' : store.gstin || 'Unregistered';
  const supplierState = isPurchase
    ? `${doc.party_details.state}, Code : ${doc.party_details.state_code}`
    : `${store.state}, Code : ${store.state_code}`;

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9.5);
  pdf.text(supplierName, margin + 2.5, topY + 5, { maxWidth: contentW / 2 - 5 });

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.5);
  const addrLines = pdf.splitTextToSize(supplierAddress, contentW / 2 - 5);
  pdf.text(addrLines, margin + 2.5, topY + 9.2);
  pdf.text(`GSTIN/UIN: ${supplierGstin}`, margin + 2.5, topY + 18.5);
  pdf.text(`State Name : ${supplierState}`, margin + 2.5, topY + 22.3);
  if (!isPurchase && (store.phone || store.email)) {
    pdf.text(
      `Contact : ${[store.phone, store.email].filter(Boolean).join(' | ')}`,
      margin + 2.5,
      topY + 26.1
    );
  }

  // Left Bottom: Buyer (Bill to)
  pdf.line(margin, topY + 28.5, midX, topY + 28.5);
  const buyerName = isPurchase ? store.business_name : doc.party_details.name;
  const buyerGstin = isPurchase ? store.gstin || 'Unregistered' : doc.party_details.gstin || 'Unregistered / Cash';
  const buyerState = isPurchase
    ? `${store.state}, Code : ${store.state_code}`
    : `${doc.party_details.state}, Code : ${doc.party_details.state_code}`;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.2);
  pdf.text(isPurchase ? 'Buyer (Your Store)' : 'Buyer (Bill to)', margin + 2.5, topY + 32.5);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.text(buyerName, margin + 2.5, topY + 36.8, { maxWidth: contentW / 2 - 5 });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.5);
  pdf.text(`GSTIN/UIN : ${buyerGstin}`, margin + 2.5, topY + 41.5);
  pdf.text(`State Name : ${buyerState}`, margin + 2.5, topY + 45.3);
  pdf.text(`Place of Supply : ${doc.party_details.state}`, margin + 2.5, topY + 49.1);

  // Right Grid (TallyPrime 2x4 cells)
  const rightMidX = midX + contentW / 4;
  pdf.line(rightMidX, topY, rightMidX, topY + 40.5);
  for (const rowY of [topY + 13.5, topY + 27, topY + 40.5]) {
    pdf.line(midX, rowY, margin + contentW, rowY);
  }

  // Row 1: Invoice No | Dated
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.2);
  pdf.text('Invoice No.', midX + 2.5, topY + 4.5);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.2);
  pdf.text(doc.invoice_meta.invoice_number, midX + 2.5, topY + 9.5);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.2);
  pdf.text('Dated', rightMidX + 2.5, topY + 4.5);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.2);
  pdf.text(doc.invoice_meta.invoice_date, rightMidX + 2.5, topY + 9.5);

  // Row 2: Voucher Type | Mode/Terms of Payment
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.2);
  pdf.text('Voucher Type', midX + 2.5, topY + 18);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.text(doc.tally_prime_mapping.voucher_type, midX + 2.5, topY + 23);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.2);
  pdf.text('Mode/Terms of Payment', rightMidX + 2.5, topY + 18);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.text(doc.party_details.name === 'Cash Customer' ? 'Cash / UPI' : 'Credit / Regular', rightMidX + 2.5, topY + 23);

  // Row 3: Reference No. | Tax Regime
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.2);
  pdf.text('Party Ledger A/c', midX + 2.5, topY + 31.5);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.8);
  pdf.text(doc.tally_prime_mapping.party_ledger_name, midX + 2.5, topY + 36.5, {
    maxWidth: contentW / 4 - 4,
  });

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.2);
  pdf.text('Tax Regime', rightMidX + 2.5, topY + 31.5);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.8);
  pdf.text(isInterState ? 'IGST (Inter-State)' : 'CGST + SGST', rightMidX + 2.5, topY + 36.5);

  // Row 4 (full right width): Accounting Ledger & Dispatch
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.2);
  pdf.text('Accounting Ledger', midX + 2.5, topY + 45);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.text(doc.tally_prime_mapping.accounting_ledger, midX + 2.5, topY + 50);

  // TallyPrime Particulars Table (with inline CGST/SGST/Round Off rows just like Tally!)
  const bodyRows: Array<Array<string | { content: string; styles?: Record<string, unknown> }>> =
    doc.line_items.map((item, idx) => [
      String(idx + 1),
      item.item_name,
      item.hsn_code,
      `${item.gst_rate_percent}%`,
      `${item.quantity} ${item.unit}`,
      formatNumberIN(item.unit_price),
      item.unit,
      item.discount_amount > 0 ? formatNumberIN(item.discount_amount) : '-',
      formatNumberIN(item.taxable_value),
    ]);

  // Inline Tally Tax Ledger Rows
  if (!isInterState) {
    if (doc.totals.total_cgst > 0) {
      bodyRows.push([
        '',
        { content: doc.tally_prime_mapping.cgst_ledger, styles: { fontStyle: 'bolditalic', halign: 'right' } },
        '',
        '',
        '',
        '',
        '',
        '',
        { content: formatNumberIN(doc.totals.total_cgst), styles: { fontStyle: 'bold' } },
      ]);
    }
    if (doc.totals.total_sgst > 0) {
      bodyRows.push([
        '',
        { content: doc.tally_prime_mapping.sgst_ledger, styles: { fontStyle: 'bolditalic', halign: 'right' } },
        '',
        '',
        '',
        '',
        '',
        '',
        { content: formatNumberIN(doc.totals.total_sgst), styles: { fontStyle: 'bold' } },
      ]);
    }
  } else if (doc.totals.total_igst > 0) {
    bodyRows.push([
      '',
      { content: doc.tally_prime_mapping.igst_ledger, styles: { fontStyle: 'bolditalic', halign: 'right' } },
      '',
      '',
      '',
      '',
      '',
      '',
      { content: formatNumberIN(doc.totals.total_igst), styles: { fontStyle: 'bold' } },
    ]);
  }

  if (Math.abs(doc.totals.round_off) > 0) {
    bodyRows.push([
      '',
      { content: 'Round Off', styles: { fontStyle: 'italic', halign: 'right' } },
      '',
      '',
      '',
      '',
      '',
      '',
      `${doc.totals.round_off >= 0 ? '' : '-'}${Math.abs(doc.totals.round_off).toFixed(2)}`,
    ]);
  }

  const totalQty = round2(doc.line_items.reduce((sum, i) => sum + i.quantity, 0));

  autoTable(pdf, {
    startY: topY + headerH,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 1.7,
      lineColor: [30, 30, 30],
      lineWidth: 0.22,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      halign: 'center',
    },
    footStyles: {
      fillColor: [248, 250, 252],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 7 },
      1: { halign: 'left' },
      2: { halign: 'center', cellWidth: 18 },
      3: { halign: 'center', cellWidth: 11 },
      4: { halign: 'right', cellWidth: 18 },
      5: { halign: 'right', cellWidth: 18 },
      6: { halign: 'center', cellWidth: 10 },
      7: { halign: 'right', cellWidth: 14 },
      8: { halign: 'right', cellWidth: 23, fontStyle: 'bold' },
    },
    head: [['Sl', 'Description of Goods', 'HSN/SAC', 'GST', 'Quantity', 'Rate', 'per', 'Disc.', 'Amount (Rs.)']],
    body: bodyRows,
    foot: [
      [
        '',
        { content: 'Total', styles: { halign: 'right' } },
        '',
        '',
        { content: `${totalQty} Nos`, styles: { halign: 'right' } },
        '',
        '',
        '',
        { content: `Rs. ${formatNumberIN(doc.totals.grand_total)}`, styles: { halign: 'right' } },
      ],
    ],
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let curY = ((pdf as any).lastAutoTable?.finalY ?? topY + 95);

  // Amount Chargeable (in words) box
  pdf.rect(margin, curY, contentW, 12);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.2);
  pdf.text('Amount Chargeable (in words)', margin + 2.5, curY + 4);
  pdf.text('E. & O.E', margin + contentW - 2.5, curY + 4, { align: 'right' });
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.2);
  pdf.text(numberToIndianWords(doc.totals.grand_total), margin + 2.5, curY + 9);
  curY += 12;

  // HSN/SAC Tax Analysis Table (TallyPrime style)
  const hsnSummary = computeHsnSummary(doc);
  const totalTax = round2(doc.totals.total_cgst + doc.totals.total_sgst + doc.totals.total_igst);
  if (hsnSummary.length > 0) {
    autoTable(pdf, {
      startY: curY,
      margin: { left: margin, right: margin },
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.2,
        cellPadding: 1.5,
        lineColor: [30, 30, 30],
        lineWidth: 0.22,
        textColor: [15, 23, 42],
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        halign: 'center',
      },
      footStyles: {
        fillColor: [248, 250, 252],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
      },
      head: isInterState
        ? [['HSN/SAC', 'Taxable Value', 'Integrated Tax Rate', 'Integrated Tax Amount', 'Total Tax Amount']]
        : [['HSN/SAC', 'Taxable Value', 'Central Tax %', 'Central Tax Amt', 'State Tax %', 'State Tax Amt', 'Total Tax Amt']],
      body: hsnSummary.map((row) =>
        isInterState
          ? [
              row.hsn_code,
              formatNumberIN(row.taxable_value),
              `${row.igst_rate}%`,
              formatNumberIN(row.igst_amount),
              formatNumberIN(row.total_tax),
            ]
          : [
              row.hsn_code,
              formatNumberIN(row.taxable_value),
              `${row.cgst_rate}%`,
              formatNumberIN(row.cgst_amount),
              `${row.sgst_rate}%`,
              formatNumberIN(row.sgst_amount),
              formatNumberIN(row.total_tax),
            ]
      ),
      foot: [
        isInterState
          ? [
              'Total',
              formatNumberIN(doc.totals.total_taxable_value),
              '',
              formatNumberIN(doc.totals.total_igst),
              formatNumberIN(totalTax),
            ]
          : [
              'Total',
              formatNumberIN(doc.totals.total_taxable_value),
              '',
              formatNumberIN(doc.totals.total_cgst),
              '',
              formatNumberIN(doc.totals.total_sgst),
              formatNumberIN(totalTax),
            ],
      ],
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    curY = ((pdf as any).lastAutoTable?.finalY ?? curY + 24);
  }

  // Tax Amount in words + Bank Details + Declaration + Authorised Signatory
  const footerBoxH = 38;
  pdf.rect(margin, curY, contentW, footerBoxH);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.2);
  pdf.text('Tax Amount (in words) : ', margin + 2.5, curY + 4.5);
  pdf.setFont('helvetica', 'bold');
  pdf.text(numberToIndianWords(totalTax), margin + 33, curY + 4.5, { maxWidth: contentW - 36 });

  pdf.line(margin, curY + 8, margin + contentW, curY + 8);
  pdf.line(midX, curY + 8, midX, curY + footerBoxH);

  // Left: Bank & Declaration
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.2);
  pdf.text("Company's Bank Details", margin + 2.5, curY + 12.5);
  pdf.setFont('helvetica', 'normal');
  pdf.text(`Bank Name : ${store.bank_name || '-'}`, margin + 2.5, curY + 16.5);
  pdf.text(`A/c No. : ${store.account_number || '-'}`, margin + 2.5, curY + 20.2);
  pdf.text(
    `Branch & IFS Code : ${store.ifsc_code || '-'}${store.upi_id ? ` | UPI: ${store.upi_id}` : ''}`,
    margin + 2.5,
    curY + 23.9
  );

  pdf.setFont('helvetica', 'bold');
  pdf.text('Declaration', margin + 2.5, curY + 28.5);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(6.7);
  pdf.text(
    'We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.',
    margin + 2.5,
    curY + 32,
    { maxWidth: contentW / 2 - 5 }
  );

  // Right: Signatory
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.text(`for ${supplierName}`, margin + contentW - 2.5, curY + 13, { align: 'right' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.5);
  pdf.text('Authorised Signatory', margin + contentW - 2.5, curY + 34, { align: 'right' });

  // Bottom Tally Footer
  pdf.setFontSize(7);
  pdf.setTextColor(70, 70, 70);
  pdf.text(
    `SUBJECT TO ${(isPurchase ? doc.party_details.state : store.state).toUpperCase()} JURISDICTION`,
    pageWidth / 2,
    curY + footerBoxH + 5,
    { align: 'center' }
  );
  pdf.text('This is a Computer Generated Invoice', pageWidth / 2, curY + footerBoxH + 9, {
    align: 'center',
  });

  const safeName = doc.invoice_meta.invoice_number.replace(/[^a-zA-Z0-9_-]/g, '_');
  pdf.save(`${safeName}_Tally_Tax_Invoice.pdf`);
}

export function downloadTallyVoucherPdf(doc: GstDocument, store: StoreProfile): void {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 14;
  const contentW = pageWidth - margin * 2;

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.text(store.business_name, pageWidth / 2, 15, { align: 'center' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.text(`GSTIN: ${store.gstin || 'Unregistered'} | ${store.state} (${store.state_code})`, pageWidth / 2, 20, {
    align: 'center',
  });

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10.5);
  pdf.text(
    `${doc.tally_prime_mapping.voucher_type.toUpperCase()} VOUCHER — No. ${doc.invoice_meta.invoice_number}`,
    margin,
    30
  );
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.text(`Date: ${doc.invoice_meta.invoice_date}`, pageWidth - margin, 30, { align: 'right' });

  const ledgerRows = buildTallyDoubleEntryRows(doc);
  const totalDr = round2(ledgerRows.reduce((s, r) => s + r.debit, 0));
  const totalCr = round2(ledgerRows.reduce((s, r) => s + r.credit, 0));

  autoTable(pdf, {
    startY: 35,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 2.5,
      lineColor: [40, 40, 40],
      lineWidth: 0.25,
    },
    headStyles: {
      fillColor: [15, 118, 110],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { halign: 'left' },
      1: { halign: 'left' },
      2: { halign: 'right', cellWidth: 32 },
      3: { halign: 'right', cellWidth: 32 },
    },
    head: [['Particulars (Ledger Account)', 'Accounting Group', 'Debit (Rs.)', 'Credit (Rs.)']],
    body: ledgerRows.map((r) => [
      r.particulars,
      r.subtext || '-',
      r.debit > 0 ? formatNumberIN(r.debit) : '',
      r.credit > 0 ? formatNumberIN(r.credit) : '',
    ]),
    foot: [['Total (Dr = Cr)', '', formatNumberIN(totalDr), formatNumberIN(totalCr)]],
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const curY = ((pdf as any).lastAutoTable?.finalY ?? 95) + 6;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.text('Narration:', margin, curY);
  pdf.setFont('helvetica', 'normal');
  pdf.text(buildVoucherNarration(doc), margin, curY + 5, { maxWidth: contentW });

  const safeName = doc.invoice_meta.invoice_number.replace(/[^a-zA-Z0-9_-]/g, '_');
  pdf.save(`${safeName}_Tally_Voucher.pdf`);
}

export function downloadThermalPosPdf(doc: GstDocument, store: StoreProfile): void {
  const heightMm = Math.max(135, 92 + doc.line_items.length * 10);
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [80, heightMm] });
  const w = 80;
  const margin = 4;
  let y = 7;

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.text(store.business_name, w / 2, y, { align: 'center', maxWidth: w - 8 });
  y += 4.5;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7);
  const addrLines = pdf.splitTextToSize(store.address, w - 10);
  pdf.text(addrLines, w / 2, y, { align: 'center' });
  y += addrLines.length * 3.2;

  pdf.text(`GSTIN: ${store.gstin || 'Unregistered'}`, w / 2, y, { align: 'center' });
  y += 4;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.text(getDocHeading(doc).toUpperCase(), w / 2, y, { align: 'center' });
  y += 3;
  pdf.line(margin, y, w - margin, y);
  y += 4;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.2);
  pdf.text(`Bill No: ${doc.invoice_meta.invoice_number}`, margin, y);
  pdf.text(`Date: ${doc.invoice_meta.invoice_date}`, w - margin, y, { align: 'right' });
  y += 3.8;
  pdf.text(`Party: ${doc.party_details.name}`, margin, y, { maxWidth: w - 8 });
  y += 3.5;
  pdf.line(margin, y, w - margin, y);
  y += 3.5;

  pdf.setFont('helvetica', 'bold');
  pdf.text('Item', margin, y);
  pdf.text('Qty', 43, y, { align: 'right' });
  pdf.text('Rate', 57, y, { align: 'right' });
  pdf.text('Amt', w - margin, y, { align: 'right' });
  y += 2;
  pdf.line(margin, y, w - margin, y);
  y += 3.5;

  pdf.setFont('helvetica', 'normal');
  for (const item of doc.line_items) {
    const nameLines = pdf.splitTextToSize(`${item.item_name} (${item.gst_rate_percent}%)`, 34);
    pdf.text(nameLines, margin, y);
    pdf.text(`${item.quantity}${item.unit}`, 43, y, { align: 'right' });
    pdf.text(item.unit_price.toFixed(2), 57, y, { align: 'right' });
    pdf.text(item.line_total.toFixed(2), w - margin, y, { align: 'right' });
    y += Math.max(4.5, nameLines.length * 3.4);
  }

  pdf.line(margin, y, w - margin, y);
  y += 4;
  pdf.text('Taxable Value:', margin, y);
  pdf.text(`Rs. ${formatNumberIN(doc.totals.total_taxable_value)}`, w - margin, y, { align: 'right' });
  y += 3.8;

  if (doc.invoice_meta.tax_type === 'INTRA_STATE_CGST_SGST') {
    pdf.text('CGST + SGST:', margin, y);
    pdf.text(
      `Rs. ${formatNumberIN(round2(doc.totals.total_cgst + doc.totals.total_sgst))}`,
      w - margin,
      y,
      { align: 'right' }
    );
  } else {
    pdf.text('IGST:', margin, y);
    pdf.text(`Rs. ${formatNumberIN(doc.totals.total_igst)}`, w - margin, y, { align: 'right' });
  }
  y += 3.8;

  if (Math.abs(doc.totals.round_off) > 0) {
    pdf.text('Round Off:', margin, y);
    pdf.text(doc.totals.round_off.toFixed(2), w - margin, y, { align: 'right' });
    y += 3.8;
  }

  pdf.line(margin, y, w - margin, y);
  y += 4.5;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9.5);
  pdf.text('NET PAYABLE:', margin, y);
  pdf.text(`Rs. ${formatNumberIN(doc.totals.grand_total)}`, w - margin, y, { align: 'right' });
  y += 6;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7);
  pdf.text('Thank you for shopping with us!', w / 2, y, { align: 'center' });

  const safeName = doc.invoice_meta.invoice_number.replace(/[^a-zA-Z0-9_-]/g, '_');
  pdf.save(`${safeName}_Thermal_POS.pdf`);
}

export function downloadSimpleBillPdf(doc: GstDocument, store: StoreProfile): void {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 14;
  const contentW = pageWidth - margin * 2;
  const isPurchase = doc.document_type === 'PURCHASE_BILL';
  const totalTax = round2(doc.totals.total_cgst + doc.totals.total_sgst + doc.totals.total_igst);

  // Clean Simple Retail Bill Header
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.text(isPurchase ? doc.party_details.name : store.business_name, pageWidth / 2, 16, {
    align: 'center',
  });

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(71, 85, 105);
  const subLine = isPurchase
    ? `${doc.party_details.state} (${doc.party_details.state_code})`
    : [store.address, store.phone ? `Ph: ${store.phone}` : ''].filter(Boolean).join(' · ');
  pdf.text(subLine, pageWidth / 2, 21.5, { align: 'center', maxWidth: contentW });

  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10.5);
  pdf.text('RETAIL BILL / CASH MEMO', pageWidth / 2, 29, { align: 'center' });

  pdf.setDrawColor(203, 213, 225);
  pdf.setLineWidth(0.3);
  pdf.line(margin, 32, margin + contentW, 32);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.text(`Bill To: ${isPurchase ? store.business_name : doc.party_details.name}`, margin, 38);
  pdf.text(`Bill No: ${doc.invoice_meta.invoice_number}`, margin + contentW, 38, {
    align: 'right',
  });
  pdf.text(
    `Date: ${doc.invoice_meta.invoice_date}`,
    margin + contentW,
    43,
    { align: 'right' }
  );

  autoTable(pdf, {
    startY: 48,
    margin: { left: margin, right: margin },
    theme: 'striped',
    styles: {
      font: 'helvetica',
      fontSize: 9,
      cellPadding: 2.5,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [15, 118, 110],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { halign: 'left' },
      2: { halign: 'right', cellWidth: 24 },
      3: { halign: 'right', cellWidth: 24 },
      4: { halign: 'right', cellWidth: 28, fontStyle: 'bold' },
    },
    head: [['#', 'Item Description', 'Qty', 'Rate (Rs.)', 'Amount (Rs.)']],
    body: doc.line_items.map((item, idx) => [
      String(idx + 1),
      item.item_name,
      `${item.quantity} ${item.unit}`,
      formatNumberIN(item.unit_price),
      formatNumberIN(item.line_total),
    ]),
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let curY = ((pdf as any).lastAutoTable?.finalY ?? 95) + 6;
  const summaryX = margin + contentW - 68;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  if (totalTax > 0) {
    pdf.text('Subtotal (Taxable):', summaryX, curY);
    pdf.text(`Rs. ${formatNumberIN(doc.totals.total_taxable_value)}`, margin + contentW, curY, {
      align: 'right',
    });
    curY += 5;
    pdf.text('GST Total:', summaryX, curY);
    pdf.text(`Rs. ${formatNumberIN(totalTax)}`, margin + contentW, curY, { align: 'right' });
    curY += 5;
  }

  if (Math.abs(doc.totals.round_off) > 0) {
    pdf.text('Round Off:', summaryX, curY);
    pdf.text(doc.totals.round_off.toFixed(2), margin + contentW, curY, { align: 'right' });
    curY += 5;
  }

  pdf.setDrawColor(15, 23, 42);
  pdf.line(summaryX, curY, margin + contentW, curY);
  curY += 5.5;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.text('Grand Total:', summaryX, curY);
  pdf.text(`Rs. ${formatNumberIN(doc.totals.grand_total)}`, margin + contentW, curY, {
    align: 'right',
  });

  curY += 9;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.text(`In Words: ${numberToIndianWords(doc.totals.grand_total)}`, margin, curY, {
    maxWidth: contentW,
  });

  curY += 12;
  pdf.setTextColor(100, 116, 139);
  pdf.setFontSize(8);
  if (store.upi_id) {
    pdf.text(`UPI Payment ID: ${store.upi_id}`, margin, curY);
  }
  pdf.text('Thank you for your business!', margin + contentW, curY, { align: 'right' });

  const safeName = doc.invoice_meta.invoice_number.replace(/[^a-zA-Z0-9_-]/g, '_');
  pdf.save(`${safeName}_Simple_Bill.pdf`);
}

