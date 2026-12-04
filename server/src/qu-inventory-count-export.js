const ExcelJS = require('exceljs');
const { quantity } = require('./inventory-order-view');

async function makeQuInventoryCountWorkbook(rows) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = '备件管理中心';
  const sheet = workbook.addWorksheet('制曲盘库清单', { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = [
    { header: '序号', width: 8 },
    { header: '物料编码', width: 22, style: { numFmt: '@' } },
    { header: '物料描述', width: 60 },
    { header: '账面数量', width: 14 },
    { header: '实盘数量', width: 14 },
    { header: '差异数', width: 12 },
    { header: '最高储备值', width: 16 },
    { header: '定购值', width: 14 },
    { header: '差异原因', width: 44 }
  ];

  for (const [index, row] of rows.entries()) {
    const book = quantity(row.bookStock);
    const actual = quantity(row.actualStock);
    const difference = book === null || actual === null ? null : Number((actual - book).toFixed(4));
    const line = sheet.addRow([
      index + 1,
      String(row.materialCode ?? ''),
      String(row.materialDesc ?? ''),
      book,
      actual,
      difference,
      quantity(row.maxStock),
      quantity(row.reorderPoint),
      String(row.differenceReason ?? '')
    ]);
    line.alignment = { vertical: 'top', wrapText: true };
  }

  const header = sheet.getRow(1);
  header.height = 24;
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB91C2B' } };
  header.alignment = { vertical: 'middle', horizontal: 'center' };
  sheet.autoFilter = { from: 'A1', to: 'I' + Math.max(1, sheet.rowCount) };
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

module.exports = { makeQuInventoryCountWorkbook };
