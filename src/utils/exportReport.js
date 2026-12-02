import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import {
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { saveAs } from "file-saver";
import { toJpeg } from "html-to-image";

const fmtIdr = (num) => {
  const val = Number(num);
  if (!Number.isFinite(val)) return "Rp 0";
  return `Rp ${val.toLocaleString("id-ID", { maximumFractionDigits: 0 })}`;
};

const fmtNum = (num, digits = 2) => {
  const val = Number(num);
  if (!Number.isFinite(val)) return "0";
  return val.toLocaleString("id-ID", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
};

const buildBaseFileName = ({ instrumentName = "DIRUI", mode = "Standard" }) => {
  const safeInst = String(instrumentName || "DIRUI")
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "_");
  const safeMode = String(mode || "Standard")
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "_");
  const dateStr = new Date().toISOString().slice(0, 10);
  return `Ruang_Dirui_${safeInst}_${safeMode}_${dateStr}`;
};

export async function exportReport({
  format = "pdf",
  captureElementId = "report-export-area",
  meta = {},
  volumeConfig = {},
  summary = {},
  reagents = [],
  simulationRows = [],
  stockProjection = [],
  competitor = {},
}) {
  const baseName = buildBaseFileName(meta);
  const serviceManager = meta.serviceManager || "Aziz Subarkah (Service Manager - Dirui)";
  const finalCost = Number(summary.finalCostPerSample ?? summary.costPerSample ?? 0);

  if (format === "pdf") {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    let y = 16;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.setTextColor(153, 27, 27);
    doc.text("RUANG DIRUI — IVD Cost per Sample Report", 14, y);

    y += 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`Disiapkan oleh: ${serviceManager} | Tanggal: ${new Date().toLocaleDateString("id-ID")}`, 14, y);

    y += 7;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `Tipe/Model: ${meta.typeModelName || "-"}  |  Instrumen: ${meta.instrumentName || "-"}  |  Mode: ${meta.mode || "-"}`,
      14,
      y
    );

    y += 5.5;
    doc.setFont("helvetica", "normal");
    doc.text(
      `Sampel/Hari: ${volumeConfig.samplesPerDay ?? 0}  |  Hari Kerja/Minggu: ${volumeConfig.workDaysPerWeek ?? 7} (${volumeConfig.workDaysPerYear ?? 365} hari/tahun)  |  Repeat Test: ${volumeConfig.repeatRatePct ?? 0}%`,
      14,
      y
    );

    y += 6.5;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    doc.setTextColor(153, 27, 27);
    doc.text(`Final Cost per 1 Sample Pasien: ${fmtIdr(finalCost)}`, 14, y);

    y += 5;
    autoTable(doc, {
      startY: y,
      head: [["Nama Reagen", "Kemasan", "Satuan", "Harga (Rp)", "Yield (%)", "StartUp", "ShutDown", "Per Sample"]],
      body: (reagents || []).map((r) => [
        r.name || "-",
        r.originalPackSize ?? r.packSize ?? 0,
        r.originalUnit ?? r.unit ?? "mL",
        fmtIdr(r.packPrice || 0),
        `${r.yieldPct ?? 100}%`,
        fmtNum(r.startupVol ?? 0),
        fmtNum(r.shutdownVol ?? 0),
        fmtNum(r.perSampleVol ?? 0, 3),
      ]),
      styles: { fontSize: 8.5 },
      headStyles: { fillColor: [153, 27, 27] },
    });

    const afterReagentY = (doc.lastAutoTable?.finalY || y) + 8;

    if (Array.isArray(simulationRows) && simulationRows.length > 0) {
      autoTable(doc, {
        startY: afterReagentY,
        head: [["Kelipatan / Volume Pasien", "Biaya / Sampel", "Est. Biaya / Bulan", "Est. Biaya / Tahun"]],
        body: simulationRows.map((row) => [
          row.label ?? row.samplesPerDay ?? row.multiple ?? "-",
          fmtIdr(row.costPerSample ?? row.finalCostPerSample ?? finalCost),
          fmtIdr(row.monthlyCost ?? row.costPerMonth ?? 0),
          fmtIdr(row.yearlyCost ?? row.costPerYear ?? 0),
        ]),
        styles: { fontSize: 8.5 },
        headStyles: { fillColor: [185, 28, 28] },
      });
    }

    const afterSimY = (doc.lastAutoTable?.finalY || afterReagentY) + 8;

    if (Array.isArray(stockProjection) && stockProjection.length > 0) {
      autoTable(doc, {
        startY: afterSimY,
        head: [["Item / Reagen", "Kebutuhan 1 Bulan", "Kebutuhan 3 Bulan", "Satuan"]],
        body: stockProjection.map((item) => [
          item.name || item.reagentName || "-",
          fmtNum(item.month1Qty ?? item.qty1Month ?? item.oneMonth ?? 0),
          fmtNum(item.month3Qty ?? item.qty3Month ?? item.threeMonths ?? 0),
          item.unit || "kemasan",
        ]),
        styles: { fontSize: 8.5 },
        headStyles: { fillColor: [127, 29, 29] },
      });
    }

    if (competitor && (competitor.name || competitor.costPerSample !== undefined)) {
      const compY = (doc.lastAutoTable?.finalY || afterSimY) + 8;
      const compCost = Number(competitor.costPerSample || 0);
      const diff = compCost - finalCost;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text(
        `Komparasi Kompetitor (${competitor.name || "Kompetitor"}): ${fmtIdr(compCost)} / sampel | Selisih: ${
          diff >= 0 ? `Hemat ${fmtIdr(diff)} / sampel` : `Lebih tinggi ${fmtIdr(Math.abs(diff))} / sampel`
        }`,
        14,
        compY
      );
    }

    doc.save(`${baseName}.pdf`);
    return;
  }

  if (format === "xlsx") {
    const wb = XLSX.utils.book_new();

    const summaryRows = [
      {
        Platform: "Ruang Dirui",
        ServiceManager: serviceManager,
        TypeModel: meta.typeModelName || "-",
        Instrument: meta.instrumentName || "-",
        Mode: meta.mode || "-",
        SamplesPerDay: volumeConfig.samplesPerDay ?? 0,
        WorkDaysPerWeek: volumeConfig.workDaysPerWeek ?? 7,
        WorkDaysPerYear: volumeConfig.workDaysPerYear ?? 365,
        RepeatRatePct: volumeConfig.repeatRatePct ?? 0,
        FinalCostPerSample: finalCost,
        CompetitorName: competitor?.name || "-",
        CompetitorCostPerSample: Number(competitor?.costPerSample || 0),
        SavingsPerSample: Number(competitor?.costPerSample || 0) - finalCost,
      },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), "Summary");

    const reagentRows = (reagents || []).map((r) => ({
      ReagentName: r.name || "-",
      PackSizeInput: r.originalPackSize ?? r.packSize ?? 0,
      UnitInput: r.originalUnit ?? r.unit ?? "mL",
      PackSizeNormalizedMl:
        (r.originalUnit ?? r.unit) === "L"
          ? Number(r.originalPackSize ?? r.packSize ?? 0) * 1000
          : Number(r.packSize ?? 0),
      PackPrice: Number(r.packPrice || 0),
      YieldPct: Number(r.yieldPct ?? 100),
      StartUp: Number(r.startupVol ?? 0),
      ShutDown: Number(r.shutdownVol ?? 0),
      PerSample: Number(r.perSampleVol ?? 0),
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(reagentRows), "Reagents");

    if (Array.isArray(simulationRows) && simulationRows.length > 0) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(simulationRows), "Simulation");
    }

    if (Array.isArray(stockProjection) && stockProjection.length > 0) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(stockProjection), "Stock_1_3_Months");
    }

    const buffer = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    saveAs(
      new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
      `${baseName}.xlsx`
    );
    return;
  }

  if (format === "docx") {
    const tableHeaders = ["Nama Reagen", "Kemasan", "Satuan", "Harga (Rp)", "Yield (%)", "Per Sample"];
    const headerRow = new TableRow({
      children: tableHeaders.map(
        (title) =>
          new TableCell({
            width: { size: Math.floor(100 / tableHeaders.length), type: WidthType.PERCENTAGE },
            children: [new Paragraph({ children: [new TextRun({ text: title, bold: true })] })],
          })
      ),
    });

    const dataRows = (reagents || []).map(
      (r) =>
        new TableRow({
          children: [
            String(r.name || "-"),
            String(r.originalPackSize ?? r.packSize ?? 0),
            String(r.originalUnit ?? r.unit ?? "mL"),
            fmtIdr(r.packPrice || 0),
            `${r.yieldPct ?? 100}%`,
            String(r.perSampleVol ?? 0),
          ].map(
            (val) =>
              new TableCell({
                width: { size: Math.floor(100 / tableHeaders.length), type: WidthType.PERCENTAGE },
                children: [new Paragraph(val)],
              })
          ),
        })
    );

    const children = [
      new Paragraph({
        children: [new TextRun({ text: "RUANG DIRUI — IVD Cost per Sample Report", bold: true, size: 32 })],
      }),
      new Paragraph(`Service Manager: ${serviceManager}`),
      new Paragraph(
        `Tipe/Model: ${meta.typeModelName || "-"} | Instrumen: ${meta.instrumentName || "-"} | Mode: ${meta.mode || "-"}`
      ),
      new Paragraph(
        `Sampel/Hari: ${volumeConfig.samplesPerDay ?? 0} | Hari Kerja/Minggu: ${volumeConfig.workDaysPerWeek ?? 7} (${volumeConfig.workDaysPerYear ?? 365} hari/tahun) | Final Cost/Sample: ${fmtIdr(finalCost)}`
      ),
      new Paragraph(" "),
      new Table({
        rows: [headerRow, ...dataRows],
      }),
    ];

    if (competitor && (competitor.name || competitor.costPerSample !== undefined)) {
      children.push(new Paragraph(" "));
      children.push(
        new Paragraph({
          children: [
            new TextRun({
              text: `Komparasi Kompetitor (${competitor.name || "Kompetitor"}): ${fmtIdr(competitor.costPerSample || 0)} / sampel`,
              bold: true,
            }),
          ],
        })
      );
    }

    const doc = new Document({
      sections: [{ children }],
    });

    const blob = await Packer.toBlob(doc);
    saveAs(blob, `${baseName}.docx`);
    return;
  }

  if (format === "jpeg") {
    const node = document.getElementById(captureElementId);
    if (!node) return;
    const dataUrl = await toJpeg(node, {
      quality: 0.92,
      backgroundColor: "#ffffff",
    });
    const link = document.createElement("a");
    link.download = `${baseName}.jpg`;
    link.href = dataUrl;
    link.click();
  }
}
