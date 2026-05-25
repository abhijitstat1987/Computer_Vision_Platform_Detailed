import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { prisma } from '../index';

export interface ReportFilters {
  from?: string;
  to?: string;
  zoneId?: string;
  cameraId?: string;
  usecaseType?: string;
  severity?: string;
  status?: string;
}

function buildWhere(filters: ReportFilters) {
  const where: any = {};
  if (filters.zoneId) where.zoneId = filters.zoneId;
  if (filters.cameraId) where.cameraId = filters.cameraId;
  if (filters.usecaseType) where.usecaseType = filters.usecaseType;
  if (filters.severity) where.severity = filters.severity;
  if (filters.status) where.status = filters.status;
  if (filters.from || filters.to) {
    where.detectedAt = {};
    if (filters.from) where.detectedAt.gte = new Date(filters.from);
    if (filters.to) where.detectedAt.lte = new Date(filters.to);
  }
  return where;
}

const SEVERITY_COLORS: Record<string, string> = {
  CRITICAL: 'FFC7CE',
  HIGH: 'FFEB9C',
  MEDIUM: 'C6EFCE',
  LOW: 'DDEBF7',
};

export async function buildViolationReport(filters: ReportFilters, format = 'excel'): Promise<Buffer> {
  const violations = await prisma.violation.findMany({
    where: buildWhere(filters),
    include: { camera: { include: { zone: true, area: true } }, contractorAction: true },
    orderBy: { detectedAt: 'desc' },
    take: 10000,
  });

  if (format === 'pdf') return buildViolationPDF(violations);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'VisionNxt DSMS';

  // Sheet 1: Summary
  const ws1 = wb.addWorksheet('Summary');
  ws1.addRow(['VisionNxt DSMS — Violation Summary Report']);
  ws1.getRow(1).font = { bold: true, size: 14 };
  ws1.addRow(['Generated:', new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })]);
  ws1.addRow([]);

  const bySev = violations.reduce((acc, v) => {
    acc[v.severity] = (acc[v.severity] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  ws1.addRow(['Total Violations', violations.length]);
  ws1.addRow(['CRITICAL', bySev.CRITICAL || 0]);
  ws1.addRow(['HIGH', bySev.HIGH || 0]);
  ws1.addRow(['MEDIUM', bySev.MEDIUM || 0]);
  ws1.addRow(['LOW', bySev.LOW || 0]);

  // Sheet 2: Detail
  const ws2 = wb.addWorksheet('Violation Detail');
  const headers = ['ID', 'Date/Time', 'Camera', 'Zone', 'Area', 'Usecase', 'Sub-Type', 'Severity', 'Confidence', 'Status', 'Acknowledged By', 'Response Time (min)'];
  const headerRow = ws2.addRow(headers);
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '1F4E79' } };
    cell.font = { bold: true, color: { argb: 'FFFFFF' } };
  });

  for (const v of violations) {
    const ackTime = v.acknowledgedAt && v.detectedAt
      ? Math.round((v.acknowledgedAt.getTime() - v.detectedAt.getTime()) / 60000)
      : null;

    const row = ws2.addRow([
      v.id.slice(0, 8),
      v.detectedAt.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
      v.camera.name,
      v.camera.zone.name,
      v.camera.area?.name || '',
      v.usecaseType,
      v.subType || '',
      v.severity,
      `${(v.confidence * 100).toFixed(1)}%`,
      v.status,
      v.acknowledgedBy || '',
      ackTime !== null ? ackTime : '',
    ]);

    const sevCell = row.getCell(8);
    sevCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SEVERITY_COLORS[v.severity] || 'FFFFFF' } };
  }

  ws2.columns.forEach((col) => { col.width = 18; });

  // Sheet 3: By Usecase
  const ws3 = wb.addWorksheet('By Usecase');
  ws3.addRow(['Usecase', 'Total', 'Critical', 'High', 'Medium', 'Low', 'False Positive']);
  const ucMap = violations.reduce((acc, v) => {
    if (!acc[v.usecaseType]) acc[v.usecaseType] = { total: 0, CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, FALSE_POSITIVE: 0 };
    acc[v.usecaseType].total++;
    acc[v.usecaseType][v.severity]++;
    if (v.status === 'FALSE_POSITIVE') acc[v.usecaseType].FALSE_POSITIVE++;
    return acc;
  }, {} as Record<string, any>);

  for (const [uc, stats] of Object.entries(ucMap)) {
    ws3.addRow([uc, stats.total, stats.CRITICAL, stats.HIGH, stats.MEDIUM, stats.LOW, stats.FALSE_POSITIVE]);
  }

  return await wb.xlsx.writeBuffer() as Buffer;
}

async function buildViolationPDF(violations: any[]): Promise<Buffer> {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ margin: 50 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));

    doc.fontSize(20).text('VisionNxt DSMS — Violation Report', { align: 'center' });
    doc.fontSize(10).text(`Generated: ${new Date().toLocaleString('en-IN')}`, { align: 'center' });
    doc.moveDown(2);

    doc.fontSize(12).text(`Total Violations: ${violations.length}`);
    doc.moveDown();

    for (const v of violations.slice(0, 100)) {
      doc.fontSize(9)
        .text(`[${v.severity}] ${v.detectedAt.toLocaleString('en-IN')} — ${v.camera.name} — ${v.usecaseType}/${v.subType || ''} — ${(v.confidence * 100).toFixed(0)}% conf — ${v.status}`)
        .moveDown(0.3);
    }

    if (violations.length > 100) {
      doc.text(`... and ${violations.length - 100} more violations (use Excel export for full data)`);
    }

    doc.end();
  });
}

export async function buildCameraUptimeReport(filters: ReportFilters, format = 'excel'): Promise<Buffer> {
  const cameras = await prisma.camera.findMany({
    include: {
      streamHealth: {
        where: {
          recordedAt: {
            gte: filters.from ? new Date(filters.from) : new Date(Date.now() - 7 * 86400000),
            lte: filters.to ? new Date(filters.to) : new Date(),
          },
        },
        orderBy: { recordedAt: 'desc' },
      },
      zone: true,
      area: true,
    },
  });

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Camera Uptime');
  const hRow = ws.addRow(['Camera', 'Zone', 'Area', 'Avg FPS', 'Avg Latency (ms)', 'Uptime %', 'Dropped Frames', 'Status']);
  hRow.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '1F4E79' } }; c.font = { bold: true, color: { argb: 'FFFFFF' } }; });

  for (const cam of cameras) {
    const h = cam.streamHealth;
    if (h.length === 0) {
      ws.addRow([cam.name, cam.zone.name, cam.area?.name || '', 'N/A', 'N/A', 'N/A', 'N/A', cam.status]);
      continue;
    }
    const avgFps = h.reduce((s, r) => s + r.fps, 0) / h.length;
    const avgLatency = h.reduce((s, r) => s + r.latencyMs, 0) / h.length;
    const uptime = (h.filter((r) => r.isConnected).length / h.length) * 100;
    const dropped = h.reduce((s, r) => s + r.droppedFrames, 0);
    ws.addRow([cam.name, cam.zone.name, cam.area?.name || '', avgFps.toFixed(1), avgLatency.toFixed(0), `${uptime.toFixed(1)}%`, dropped, cam.status]);
  }
  ws.columns.forEach((c) => { c.width = 20; });
  return await wb.xlsx.writeBuffer() as Buffer;
}

export async function buildKPIReport(filters: ReportFilters, format = 'excel'): Promise<Buffer> {
  const usecases = ['ppe', 'tamper', 'fire', 'intrusion', 'barricade', 'height', 'fall', 'nomotion', 'lifting'];
  const where = buildWhere(filters);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('KPI');
  const hRow = ws.addRow(['Usecase', 'Detections', 'False Positives', 'FA Rate %', 'Avg Confidence %', 'Model Version', 'mAP@50']);
  hRow.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '1F4E79' } }; c.font = { bold: true, color: { argb: 'FFFFFF' } }; });

  for (const uc of usecases) {
    const ucWhere = { ...where, usecaseType: uc };
    const [total, fp, conf] = await Promise.all([
      prisma.violation.count({ where: ucWhere }),
      prisma.violation.count({ where: { ...ucWhere, status: 'FALSE_POSITIVE' } }),
      prisma.violation.aggregate({ where: ucWhere, _avg: { confidence: true } }),
    ]);
    const model = await prisma.aIModel.findFirst({ where: { usecaseType: uc, status: 'DEPLOYED' } });
    ws.addRow([
      uc, total, fp,
      total > 0 ? ((fp / total) * 100).toFixed(1) : '0',
      conf._avg.confidence ? (conf._avg.confidence * 100).toFixed(1) : 'N/A',
      model?.version || 'N/A',
      model?.mapAt50 ? (model.mapAt50 * 100).toFixed(1) : 'N/A',
    ]);
  }
  ws.columns.forEach((c) => { c.width = 20; });
  return await wb.xlsx.writeBuffer() as Buffer;
}
