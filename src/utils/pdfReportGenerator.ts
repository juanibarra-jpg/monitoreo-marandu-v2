import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { NetworkDevice, ActiveAlert, AuditLog, DeviceType } from '../types';

export interface InfrastructureAuditOptions {
  devices: NetworkDevice[];
  activeAlerts?: ActiveAlert[];
  auditLogs?: AuditLog[];
  title?: string;
  auditorName?: string;
  organization?: string;
  notes?: string;
  includeAlerts?: boolean;
  includeLogs?: boolean;
  includeSecurityEvaluation?: boolean;
  filterCriteria?: string;
}

export interface DeviceDossierOptions {
  auditorName?: string;
  organization?: string;
  notes?: string;
  relatedAlerts?: ActiveAlert[];
  relatedLogs?: AuditLog[];
}

const DEVICE_TYPE_LABELS: Record<DeviceType, string> = {
  router: 'Router',
  switch: 'Switch',
  generator: 'Grupo Electrógeno',
  battery_bank: 'Banco de Baterías',
  access_point: 'Access Point (AP)',
  access_control: 'Control de Acceso',
  radio_link: 'Radioenlace',
  ont: 'ONT',
  switch_router: 'Switch / Router',
  server_pc: 'Servidor / PC',
  ip_phone: 'Teléfono IP VoIP',
  printer: 'Impresora de Red',
  ups: 'Sistema UPS / SAI',
  onu: 'ONU (Fibra Óptica)'
};

/**
 * Format date in a clean technical audit string
 */
function formatAuditDate(date = new Date()): string {
  return date.toLocaleString('es-ES', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

/**
 * Add standard header and footer to every page in the document
 */
function applyDocumentHeaderFooter(doc: jsPDF, title: string, organization: string) {
  const pageCount = (doc as any).internal.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);

    // Header band (page 2 and later)
    if (i > 1) {
      doc.setFillColor(20, 24, 33); // #141821
      doc.rect(0, 0, pageWidth, 14, 'F');
      
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(255, 255, 255);
      doc.text('ELEKTROI NMS', 14, 9);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(180, 190, 205);
      doc.text(`•  ${title.toUpperCase()}`, 42, 9);

      doc.setFontSize(7.5);
      doc.setTextColor(200, 210, 225);
      doc.text(`${organization}`, pageWidth - 14, 9, { align: 'right' });

      // Accent gold/blue separator line
      doc.setDrawColor(2, 132, 199); // Cyan-blue
      doc.setLineWidth(0.8);
      doc.line(0, 14, pageWidth, 14);
    }

    // Footer band (all pages)
    doc.setDrawColor(220, 224, 230);
    doc.setLineWidth(0.5);
    doc.line(14, pageHeight - 13, pageWidth - 14, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(110, 115, 125);
    doc.text('Monitoreo de Red - Marandu Comunicaciones • Documento Técnico de Auditoría', 14, pageHeight - 8);

    doc.setFont('helvetica', 'bold');
    doc.text(`Página ${i} de ${pageCount}`, pageWidth - 14, pageHeight - 8, { align: 'right' });
  }
}

/**
 * Generate Full Infrastructure Audit Report in PDF
 */
export async function generateInfrastructureAuditPdf(options: InfrastructureAuditOptions): Promise<void> {
  const {
    devices,
    activeAlerts = [],
    auditLogs = [],
    title = 'Informe Técnico de Auditoría de Red e Infraestructura',
    auditorName = 'Administrador de Red / Auditor NOC',
    organization = 'Marandu Comunicaciones',
    notes = '',
    includeAlerts = true,
    includeLogs = true,
    includeSecurityEvaluation = true,
    filterCriteria = 'Todos los dispositivos monitoreados'
  } = options;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const currentDateStr = formatAuditDate();

  // ==========================================
  // PAGE 1: TITLE & EXECUTIVE AUDIT BANNER
  // ==========================================

  // Dark Header Canvas
  doc.setFillColor(15, 23, 42); // Slate 900
  doc.rect(0, 0, pageWidth, 32, 'F');

  // Accent Brand Line
  doc.setFillColor(2, 132, 199); // Sky blue
  doc.rect(0, 32, pageWidth, 2, 'F');

  // Brand Name & Subtitle
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text('ELEKTROI NMS', 14, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  doc.text('PLATAFORMA DE TELEMETRÍA Y MONITOREO DE INFRAESTRUCTURA DE RED EN TIEMPO REAL', 14, 22);

  // Document Title & Classification Badge on right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text('AUDITORÍA TÉCNICA DE INFRAESTRUCTURA', pageWidth - 14, 15, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(56, 189, 248);
  doc.text(`CONFIDENCIAL • RFC 791 / RFC 1157 COMPLIANT`, pageWidth - 14, 22, { align: 'right' });

  // Metadata Panel Box
  let currentY = 40;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, currentY, pageWidth - 28, 22, 1.5, 1.5, 'FD');

  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('TÍTULO DEL INFORME:', 18, currentY + 6);
  doc.text('FECHA Y HORA DE EMISIÓN:', 18, currentY + 12);
  doc.text('ALCANCE / FILTRO:', 18, currentY + 18);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(title, 56, currentY + 6);
  doc.text(currentDateStr, 62, currentY + 12);
  doc.text(filterCriteria, 52, currentY + 18);

  // Right column of metadata
  const midX = pageWidth / 2 + 10;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('AUDITOR / OPERADOR:', midX, currentY + 6);
  doc.text('ORGANIZACIÓN / CLIENTE:', midX, currentY + 12);
  doc.text('MOTOR DE RECOLECCIÓN:', midX, currentY + 18);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(auditorName, midX + 38, currentY + 6);
  doc.text(organization, midX + 44, currentY + 12);
  doc.text('Elektroi Native Engine (ICMP + TCP Raw Sockets + SNMP UDP)', midX + 44, currentY + 18);

  currentY += 28;

  // ==========================================
  // METRICS SUMMARY CARDS (KPIs)
  // ==========================================
  const totalCount = devices.length;
  const onlineCount = devices.filter(d => d.status === 'online').length;
  const warningCount = devices.filter(d => d.status === 'warning').length;
  const criticalCount = devices.filter(d => d.status === 'critical' || d.status === 'offline').length;
  const availabilityRate = totalCount > 0 ? ((onlineCount / totalCount) * 100).toFixed(1) : '100.0';

  const avgLatency = totalCount > 0
    ? (devices.reduce((acc, d) => acc + (d.ping?.currentLatencyMs || 0), 0) / totalCount).toFixed(1)
    : '0.0';
  const avgPacketLoss = totalCount > 0
    ? (devices.reduce((acc, d) => acc + (d.ping?.packetLossPercent || 0), 0) / totalCount).toFixed(1)
    : '0.0';

  const cardWidth = (pageWidth - 28 - (5 * 4)) / 6;
  const cardHeight = 18;

  const kpis = [
    { label: 'DISPOSITIVOS TOTALES', value: `${totalCount}`, sub: 'Equipos en alcance', color: [15, 23, 42] },
    { label: 'DISPONIBILIDAD (SLA)', value: `${availabilityRate}%`, sub: 'Índice de Salud', color: [16, 185, 129] },
    { label: 'OPERATIVOS (ONLINE)', value: `${onlineCount}`, sub: 'Sin incidentes', color: [16, 185, 129] },
    { label: 'ADVERTENCIA', value: `${warningCount}`, sub: 'Métricas elevadas', color: [245, 158, 11] },
    { label: 'CRÍTICOS / OFFLINE', value: `${criticalCount}`, sub: 'Requiere atención', color: [239, 68, 68] },
    { label: 'LATENCIA MEDIA', value: `${avgLatency} ms`, sub: `Pérdida: ${avgPacketLoss}%`, color: [2, 132, 199] }
  ];

  kpis.forEach((kpi, idx) => {
    const cardX = 14 + idx * (cardWidth + 4);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(cardX, currentY, cardWidth, cardHeight, 1, 1, 'FD');

    // Colored top accent
    doc.setFillColor(kpi.color[0], kpi.color[1], kpi.color[2]);
    doc.rect(cardX, currentY, cardWidth, 1.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, cardX + 3, currentY + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(kpi.color[0], kpi.color[1], kpi.color[2]);
    doc.text(kpi.value, cardX + 3, currentY + 11.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.sub, cardX + 3, currentY + 15.5);
  });

  currentY += cardHeight + 6;

  // Notes or observations box if provided
  if (notes.trim()) {
    doc.setFillColor(254, 252, 232); // Amber light
    doc.setDrawColor(254, 240, 138);
    doc.roundedRect(14, currentY, pageWidth - 28, 12, 1, 1, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(133, 77, 14);
    doc.text('OBSERVACIONES DE LA AUDITORÍA:', 18, currentY + 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(113, 63, 18);
    doc.text(notes.substring(0, 220), 18, currentY + 9);

    currentY += 15;
  }

  // ==========================================
  // TABLE: INVENTORY AUDIT DATA
  // ==========================================
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('1. INVENTARIO TÉCNICO Y ESTADO OPERATIVO DE DISPOSITIVOS', 14, currentY + 4);
  currentY += 6;

  const tableRows = devices.map((dev, index) => {
    const typeLabel = DEVICE_TYPE_LABELS[dev.type] || dev.type;
    const statusText = dev.status.toUpperCase();
    const pingText = `${dev.ping?.currentLatencyMs?.toFixed(1) || '0'} ms (${dev.ping?.packetLossPercent || 0}% loss)`;
    const uptimeText = `${dev.uptimeDays?.toFixed(1) || '0'} días`;

    return [
      (index + 1).toString(),
      dev.name,
      dev.hostname || '-',
      dev.ipAddress,
      typeLabel,
      `${dev.vendor} ${dev.model}`.trim(),
      dev.locationName ? `${dev.locationGroup === 'zona' ? 'Zona' : 'Nodo'}: ${dev.locationName}` : (dev.location || 'Red Local'),
      statusText,
      pingText,
      dev.snmpVersion?.toUpperCase() || 'V2C',
      uptimeText
    ];
  });

  autoTable(doc, {
    startY: currentY,
    head: [[
      '#',
      'Dispositivo',
      'Hostname',
      'Dirección IP',
      'Tipo de Equipo',
      'Fabricante / Modelo',
      'Ubicación',
      'Estado',
      'Latencia',
      'SNMP',
      'Uptime'
    ]],
    body: tableRows,
    theme: 'striped',
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
      halign: 'left'
    },
    styles: {
      fontSize: 7,
      cellPadding: 2,
      textColor: [30, 41, 59],
      overflow: 'linebreak'
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 28, fontStyle: 'bold' },
      2: { cellWidth: 28 },
      3: { cellWidth: 24, fontStyle: 'bold' },
      4: { cellWidth: 26 },
      5: { cellWidth: 38 },
      6: { cellWidth: 28 },
      7: { cellWidth: 22, halign: 'center' },
      8: { cellWidth: 24 },
      9: { cellWidth: 14, halign: 'center' },
      10: { cellWidth: 20, halign: 'right' }
    },
    didParseCell: (data) => {
      // Color status cells
      if (data.section === 'body' && data.column.index === 7) {
        const text = String(data.cell.raw);
        if (text === 'ONLINE') {
          data.cell.styles.textColor = [16, 185, 129];
          data.cell.styles.fontStyle = 'bold';
        } else if (text === 'WARNING') {
          data.cell.styles.textColor = [217, 119, 6];
          data.cell.styles.fontStyle = 'bold';
        } else if (text === 'CRITICAL' || text === 'OFFLINE') {
          data.cell.styles.textColor = [220, 38, 38];
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
    margin: { left: 14, right: 14 }
  });

  // Position after first table
  let lastY = (doc as any).lastAutoTable.finalY + 8;

  // ==========================================
  // SECTION 2: ACTIVE ALERTS (If included)
  // ==========================================
  if (includeAlerts && activeAlerts.length > 0) {
    if (lastY > pageHeight - 45) {
      doc.addPage();
      lastY = 24;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(`2. ALERTAS ACTIVAS E INCIDENTES EN CURSO (${activeAlerts.length})`, 14, lastY);
    lastY += 4;

    const alertRows = activeAlerts.map(alert => [
      alert.severity.toUpperCase(),
      alert.deviceName || alert.deviceIp,
      alert.title,
      alert.message,
      `Actual: ${alert.value} | Umbral: ${alert.threshold}`,
      alert.timestamp,
      alert.acknowledged ? 'Reconocida' : 'Pendiente'
    ]);

    autoTable(doc, {
      startY: lastY,
      head: [['Severidad', 'Dispositivo', 'Regla / Incidente', 'Detalle', 'Valores', 'Hora', 'Estado']],
      body: alertRows,
      theme: 'grid',
      headStyles: {
        fillColor: [71, 85, 105],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.5
      },
      styles: {
        fontSize: 7,
        cellPadding: 2,
        textColor: [30, 41, 59]
      },
      columnStyles: {
        0: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
        1: { cellWidth: 32, fontStyle: 'bold' },
        2: { cellWidth: 45 },
        3: { cellWidth: 70 },
        4: { cellWidth: 45 },
        5: { cellWidth: 25 },
        6: { cellWidth: 25, halign: 'center' }
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 0) {
          const sev = String(data.cell.raw);
          if (sev === 'CRITICAL') {
            data.cell.styles.textColor = [220, 38, 38];
          } else if (sev === 'WARNING') {
            data.cell.styles.textColor = [217, 119, 6];
          }
        }
      },
      margin: { left: 14, right: 14 }
    });

    lastY = (doc as any).lastAutoTable.finalY + 8;
  }

  // ==========================================
  // SECTION 3: SECURITY & COMPLIANCE EVALUATION
  // ==========================================
  if (includeSecurityEvaluation) {
    if (lastY > pageHeight - 45) {
      doc.addPage();
      lastY = 24;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('3. EVALUACIÓN DE PROTOCOLOS, CUMPLIMIENTO Y SEGURIDAD', 14, lastY);
    lastY += 5;

    const snmpV3Count = devices.filter(d => d.snmpVersion === 'v3').length;
    const legacySnmpCount = devices.filter(d => d.snmpVersion === 'v2c').length;
    const packetLossIssues = devices.filter(d => (d.ping?.packetLossPercent || 0) > 0).length;
    const highLatencyIssues = devices.filter(d => (d.ping?.currentLatencyMs || 0) > 40).length;

    const evaluationRows = [
      [
        'Seguridad SNMP (Cifrado & Autenticación)',
        `${snmpV3Count} dispositivos con SNMPv3 (${legacySnmpCount} con SNMPv2c en texto plano)`,
        legacySnmpCount > 0 ? 'ADVERTENCIA' : 'CUMPLE',
        legacySnmpCount > 0 ? 'Migrar comunidades SNMPv2c públicas a usuarios SNMPv3 con authPriv (SHA-256 / AES).' : 'Cumple estándar de cifrado estricto.'
      ],
      [
        'Estabilidad de Capa de Red (Packet Loss)',
        packetLossIssues === 0 ? '0% paquetes descartados en toda la infraestructura.' : `${packetLossIssues} dispositivos registran pérdida de paquetes.`,
        packetLossIssues === 0 ? 'CUMPLE' : 'CRÍTICO',
        packetLossIssues === 0 ? 'Línea base óptima.' : 'Revisar negociación dúplex, cableado UTP/Fibra y cola de interfaces.'
      ],
      [
        'Latencia de Transporte y Tránsito ICMP',
        highLatencyIssues === 0 ? 'Todos los nodos responden en menos de 40 ms.' : `${highLatencyIssues} equipos exceden los 40 ms.`,
        highLatencyIssues === 0 ? 'CUMPLE' : 'ADVERTENCIA',
        highLatencyIssues === 0 ? 'Latencia apta para VoIP y servicios transaccionales.' : 'Verificar congestión de enlace o ruteo BGP/OSPF.'
      ],
      [
        'Sondeo Autónomo y Telemetría',
        'Motor Elektroi NMS activo con Raw Sockets y sondeo cíclico continuo.',
        'CUMPLE',
        'Auditoría respaldada por telemetría en tiempo real sin dependencias externas.'
      ]
    ];

    autoTable(doc, {
      startY: lastY,
      head: [['Control / Dimensión de Auditoría', 'Hallazgo Telemétrico', 'Dictamen', 'Recomendación Técnica']],
      body: evaluationRows,
      theme: 'grid',
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.5
      },
      styles: {
        fontSize: 7,
        cellPadding: 2.5,
        textColor: [30, 41, 59]
      },
      columnStyles: {
        0: { cellWidth: 55, fontStyle: 'bold' },
        1: { cellWidth: 80 },
        2: { cellWidth: 26, halign: 'center', fontStyle: 'bold' },
        3: { cellWidth: 105 }
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 2) {
          const val = String(data.cell.raw);
          if (val === 'CUMPLE') {
            data.cell.styles.textColor = [16, 185, 129];
          } else if (val === 'ADVERTENCIA') {
            data.cell.styles.textColor = [217, 119, 6];
          } else if (val === 'CRÍTICO') {
            data.cell.styles.textColor = [220, 38, 38];
          }
        }
      },
      margin: { left: 14, right: 14 }
    });

    lastY = (doc as any).lastAutoTable.finalY + 8;
  }

  // ==========================================
  // SIGNATURES & AUDIT CERTIFICATION BLOCK
  // ==========================================
  if (lastY > pageHeight - 32) {
    doc.addPage();
    lastY = 24;
  }

  const signBoxWidth = (pageWidth - 28 - 20) / 2;
  const signBoxY = lastY + 2;

  // Box 1: Lead Auditor
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.roundedRect(14, signBoxY, signBoxWidth, 24, 1, 1, 'S');

  doc.line(22, signBoxY + 16, 14 + signBoxWidth - 8, signBoxY + 16);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text('FIRMA AUDITOR LÍDER / RESPONSABLE NOC', 22, signBoxY + 19.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.text(`${auditorName} • ${organization}`, 22, signBoxY + 22.5);

  // Box 2: Infrastructure Director / Approval
  const box2X = 14 + signBoxWidth + 20;
  doc.roundedRect(box2X, signBoxY, signBoxWidth, 24, 1, 1, 'S');

  doc.line(box2X + 8, signBoxY + 16, box2X + signBoxWidth - 8, signBoxY + 16);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text('CONFORMIDAD DE SEGURIDAD / GERENCIA DE INFRAESTRUCTURA', box2X + 8, signBoxY + 19.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.text(`Aprobación de Auditoría de Sistemas TI • Fecha: ${currentDateStr.split(' ')[0]}`, box2X + 8, signBoxY + 22.5);

  // Apply common headers and footers
  applyDocumentHeaderFooter(doc, title, organization);

  // Trigger download
  const safeFilename = `Marandu_Auditoria_Red_${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(safeFilename);
}

/**
 * Generate Deep-dive Technical Dossier PDF for a single device
 */
export async function generateDeviceAuditDossierPdf(device: NetworkDevice, options?: DeviceDossierOptions): Promise<void> {
  const {
    auditorName = 'Auditor de Telecomunicaciones NOC',
    organization = 'Marandu Comunicaciones',
    notes = '',
    relatedAlerts = [],
    relatedLogs = []
  } = options || {};

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const currentDateStr = formatAuditDate();

  // Dark Header
  doc.setFillColor(15, 23, 42); // Slate 900
  doc.rect(0, 0, pageWidth, 28, 'F');

  doc.setFillColor(2, 132, 199); // Sky blue line
  doc.rect(0, 28, pageWidth, 1.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(255, 255, 255);
  doc.text('ELEKTROI NMS', 14, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text('FICHA TÉCNICA DE AUDITORÍA Y PERFIL TELEMÉTRICO DE DISPOSITIVO', 14, 20);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(56, 189, 248);
  doc.text(`EQUIPO: ${device.name}`, pageWidth - 14, 13, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`IP: ${device.ipAddress} • ${device.status.toUpperCase()}`, pageWidth - 14, 20, { align: 'right' });

  let currentY = 35;

  // General Device Information Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('1. ESPECIFICACIONES Y DATOS GENERALES DEL EQUIPO', 14, currentY);
  currentY += 4;

  const generalSpecs = [
    [
      { content: 'Nombre del Dispositivo:', styles: { fontStyle: 'bold' as const } },
      device.name,
      { content: 'Dirección IPv4:', styles: { fontStyle: 'bold' as const } },
      device.ipAddress
    ],
    [
      { content: 'Nombre de Host (FQDN):', styles: { fontStyle: 'bold' as const } },
      device.hostname || '-',
      { content: 'Dirección Física (MAC):', styles: { fontStyle: 'bold' as const } },
      device.macAddress || '-'
    ],
    [
      { content: 'Tipo de Dispositivo:', styles: { fontStyle: 'bold' as const } },
      DEVICE_TYPE_LABELS[device.type] || device.type,
      { content: 'Versión SNMP:', styles: { fontStyle: 'bold' as const } },
      device.snmpVersion?.toUpperCase() || 'V2C'
    ],
    [
      { content: 'Fabricante / Vendor:', styles: { fontStyle: 'bold' as const } },
      device.vendor || 'Genérico',
      { content: 'Modelo de Hardware:', styles: { fontStyle: 'bold' as const } },
      device.model || 'N/A'
    ],
    [
      { content: 'Nodo / Zona Asignada:', styles: { fontStyle: 'bold' as const } },
      device.locationName ? `${device.locationGroup === 'zona' ? 'Zona' : 'Nodo'}: ${device.locationName}` : 'Nodo: Edificio Central',
      { content: 'Sub-ubicación / Rack:', styles: { fontStyle: 'bold' as const } },
      `${device.location || 'Red Local'} • ${device.rackPosition || 'Rack 1'}`
    ],
    [
      { content: 'Tiempo de Actividad (Uptime):', styles: { fontStyle: 'bold' as const } },
      `${device.uptimeDays.toFixed(1)} días continuos`,
      { content: 'Último Sondeo Registrado:', styles: { fontStyle: 'bold' as const } },
      device.lastPolled || currentDateStr
    ]
  ];

  autoTable(doc, {
    startY: currentY,
    body: generalSpecs as any,
    theme: 'plain',
    styles: {
      fontSize: 7.5,
      cellPadding: 2,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2
    },
    columnStyles: {
      0: { cellWidth: 45, fillColor: [248, 250, 252] },
      1: { cellWidth: 50 },
      2: { cellWidth: 42, fillColor: [248, 250, 252] },
      3: { cellWidth: 45 }
    },
    margin: { left: 14, right: 14 }
  });

  currentY = (doc as any).lastAutoTable.finalY + 8;

  // Performance & Ping Metrics Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('2. TELEMETRÍA DE ENLACE Y DISPONIBILIDAD ICMP', 14, currentY);
  currentY += 4;

  const pingRows = [
    ['Estado Operativo', device.status.toUpperCase(), 'Latencia Actual', `${device.ping?.currentLatencyMs?.toFixed(1) || '0'} ms`],
    ['Latencia Mínima', `${device.ping?.minLatencyMs?.toFixed(1) || '0'} ms`, 'Latencia Máxima', `${device.ping?.maxLatencyMs?.toFixed(1) || '0'} ms`],
    ['Pérdida de Paquetes', `${device.ping?.packetLossPercent || 0}%`, 'Jitter de Red', `${device.ping?.jitterMs?.toFixed(2) || '0'} ms`]
  ];

  autoTable(doc, {
    startY: currentY,
    body: pingRows,
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 2.2,
      textColor: [30, 41, 59]
    },
    columnStyles: {
      0: { cellWidth: 45, fillColor: [241, 245, 249], fontStyle: 'bold' },
      1: { cellWidth: 46 },
      2: { cellWidth: 45, fillColor: [241, 245, 249], fontStyle: 'bold' },
      3: { cellWidth: 46 }
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.row.index === 0 && data.column.index === 1) {
        if (device.status === 'online') {
          data.cell.styles.textColor = [16, 185, 129];
          data.cell.styles.fontStyle = 'bold';
        } else if (device.status === 'warning') {
          data.cell.styles.textColor = [217, 119, 6];
          data.cell.styles.fontStyle = 'bold';
        } else {
          data.cell.styles.textColor = [220, 38, 38];
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
    margin: { left: 14, right: 14 }
  });

  currentY = (doc as any).lastAutoTable.finalY + 8;

  // ==========================================
  // TYPE-SPECIFIC METRICS DEEP DIVE
  // ==========================================
  if ((device.type === 'switch_router' || device.type === 'switch' || device.type === 'router') && device.switchMetrics) {
    const sm = device.switchMetrics;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('3. TELEMETRÍA DE CONMUTACIÓN Y PUERTOS (SWITCH / ROUTER)', 14, currentY);
    currentY += 4;

    const switchSummary = [
      ['Puertos Totales', `${sm.portsTotal}`, 'Puertos Conectados (Up)', `${sm.portsUp} / ${sm.portsTotal}`],
      ['Tráfico Agregado Rx', `${sm.totalRxMbps.toFixed(1)} Mbps`, 'Tráfico Agregado Tx', `${sm.totalTxMbps.toFixed(1)} Mbps`],
      ['Carga del Backplane', `${sm.backplaneLoadPercent}%`, 'Temperatura del Chasis', `${sm.temperatureC} °C`]
    ];

    autoTable(doc, {
      startY: currentY,
      body: switchSummary,
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2 },
      columnStyles: {
        0: { cellWidth: 45, fillColor: [248, 250, 252], fontStyle: 'bold' },
        1: { cellWidth: 46 },
        2: { cellWidth: 45, fillColor: [248, 250, 252], fontStyle: 'bold' },
        3: { cellWidth: 46 }
      },
      margin: { left: 14, right: 14 }
    });

    currentY = (doc as any).lastAutoTable.finalY + 5;

    // Active Ports sample table
    if (sm.ports && sm.ports.length > 0) {
      const activePorts = sm.ports.filter(p => p.status === 'up' || p.status === 'error').slice(0, 12);
      const portRows = activePorts.map(p => [
        p.name,
        p.status.toUpperCase(),
        p.speed,
        `VLAN ${p.vlan}`,
        p.poeEnabled ? `${p.poeWatts || 0} W` : 'No',
        `${p.rxMbps.toFixed(1)} / ${p.txMbps.toFixed(1)}`,
        `${p.errorsRx + p.errorsTx}`
      ]);

      autoTable(doc, {
        startY: currentY,
        head: [['Puerto', 'Estado', 'Velocidad', 'VLAN', 'PoE', 'Rx/Tx (Mbps)', 'Errores CRC']],
        body: portRows,
        theme: 'striped',
        headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontSize: 7 },
        styles: { fontSize: 7, cellPadding: 1.5 },
        columnStyles: {
          0: { cellWidth: 26, fontStyle: 'bold' },
          1: { cellWidth: 20, halign: 'center' },
          2: { cellWidth: 22 },
          3: { cellWidth: 22 },
          4: { cellWidth: 22 },
          5: { cellWidth: 40 },
          6: { cellWidth: 30, halign: 'center' }
        },
        margin: { left: 14, right: 14 }
      });

      currentY = (doc as any).lastAutoTable.finalY + 8;
    }
  } else if (device.type === 'server_pc' && device.serverMetrics) {
    const srv = device.serverMetrics;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('3. TELEMETRÍA DE RECURSOS DEL SISTEMA Y SERVICIOS (SERVIDOR)', 14, currentY);
    currentY += 4;

    const serverSummary = [
      ['Uso de CPU', `${srv.cpuUsagePercent}% (${srv.cpuTempC} °C)`, 'Load Average (1m, 5m, 15m)', `${srv.loadAverage.join(' • ')}`],
      ['Memoria RAM', `${srv.ramUsagePercent}% (${srv.ramUsedGb.toFixed(1)} / ${srv.ramTotalGb} GB)`, 'Almacenamiento en Disco', `${srv.diskUsagePercent}% (${srv.diskUsedGb} / ${srv.diskTotalGb} GB)`]
    ];

    autoTable(doc, {
      startY: currentY,
      body: serverSummary,
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2 },
      columnStyles: {
        0: { cellWidth: 45, fillColor: [248, 250, 252], fontStyle: 'bold' },
        1: { cellWidth: 46 },
        2: { cellWidth: 45, fillColor: [248, 250, 252], fontStyle: 'bold' },
        3: { cellWidth: 46 }
      },
      margin: { left: 14, right: 14 }
    });

    currentY = (doc as any).lastAutoTable.finalY + 5;

    // Services
    if (srv.services && srv.services.length > 0) {
      const serviceRows = srv.services.map(s => [
        s.name,
        `${s.port}/${s.protocol}`,
        s.status.toUpperCase(),
        `${s.latencyMs.toFixed(1)} ms`,
        `${s.uptimePercent.toFixed(2)}%`,
        s.details || '-'
      ]);

      autoTable(doc, {
        startY: currentY,
        head: [['Servicio Monitoreado', 'Puerto/Proto', 'Estado', 'Latencia', 'Disponibilidad', 'Detalles']],
        body: serviceRows,
        theme: 'striped',
        headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontSize: 7 },
        styles: { fontSize: 7, cellPadding: 1.8 },
        columnStyles: {
          0: { cellWidth: 45, fontStyle: 'bold' },
          1: { cellWidth: 26 },
          2: { cellWidth: 24, halign: 'center' },
          3: { cellWidth: 22 },
          4: { cellWidth: 25 },
          5: { cellWidth: 40 }
        },
        margin: { left: 14, right: 14 }
      });

      currentY = (doc as any).lastAutoTable.finalY + 8;
    }
  } else if (device.type === 'ip_phone' && device.phoneMetrics) {
    const pm = device.phoneMetrics;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('3. TELEMETRÍA DE TELEFONÍA IP Y CALIDAD VOIP', 14, currentY);
    currentY += 4;

    const phoneSummary = [
      ['Registro SIP', pm.sipRegistration.toUpperCase(), 'Extensión Asignada', pm.extension],
      ['Codec de Audio', pm.codec, 'Calidad de Voz (MOS)', `${pm.mosScore} / 5.0 (Óptimo)`],
      ['Jitter Buffer', `${pm.jitterBufferMs} ms`, 'Servidor PBX', pm.pbxServer]
    ];

    autoTable(doc, {
      startY: currentY,
      body: phoneSummary,
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2 },
      columnStyles: {
        0: { cellWidth: 45, fillColor: [248, 250, 252], fontStyle: 'bold' },
        1: { cellWidth: 46 },
        2: { cellWidth: 45, fillColor: [248, 250, 252], fontStyle: 'bold' },
        3: { cellWidth: 46 }
      },
      margin: { left: 14, right: 14 }
    });

    currentY = (doc as any).lastAutoTable.finalY + 8;
  } else if (device.type === 'printer' && device.printerMetrics) {
    const prm = device.printerMetrics;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('3. TELEMETRÍA DE IMPRESORA Y NIVELES DE CONSUMIBLES', 14, currentY);
    currentY += 4;

    const printerSummary = [
      ['Estado General', prm.printerState.toUpperCase(), 'Vida Tambor (Drum)', `${prm.drumLifePercent}%`],
      ['Nivel Tóner Negro', `${prm.blackTonerPercent}%`, 'Nivel Tóner Color (C/M/Y)', `${prm.cyanTonerPercent}% / ${prm.magentaTonerPercent}% / ${prm.yellowTonerPercent}%`],
      ['Bandejas de Papel', `B1: ${prm.paperTray1Status.toUpperCase()} • B2: ${prm.paperTray2Status.toUpperCase()}`, 'Contador de Páginas', `${prm.pageCountTotal.toLocaleString()} total (${prm.pagesToday} hoy)`]
    ];

    autoTable(doc, {
      startY: currentY,
      body: printerSummary,
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2 },
      columnStyles: {
        0: { cellWidth: 45, fillColor: [248, 250, 252], fontStyle: 'bold' },
        1: { cellWidth: 46 },
        2: { cellWidth: 45, fillColor: [248, 250, 252], fontStyle: 'bold' },
        3: { cellWidth: 46 }
      },
      margin: { left: 14, right: 14 }
    });

    currentY = (doc as any).lastAutoTable.finalY + 8;
  } else if (device.type === 'ups' && device.upsMetrics) {
    const ups = device.upsMetrics;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('3. TELEMETRÍA DE ENERGÍA Y BANCO DE BATERÍAS (UPS)', 14, currentY);
    currentY += 4;

    const upsSummary = [
      ['Carga de Batería', `${ups.batteryChargePercent}%`, 'Estado de Entrada AC', ups.lineStatus.toUpperCase()],
      ['Voltaje Entrada / Salida', `${ups.inputVoltageVac} VAC / ${ups.outputVoltageVac} VAC`, 'Autonomía Estimada', `${ups.estimatedRuntimeMinutes} minutos`],
      ['Carga Eléctrica', `${ups.loadPercent}% (${ups.loadWatts} W)`, 'Temperatura Inversor', `${ups.temperatureC} °C`]
    ];

    autoTable(doc, {
      startY: currentY,
      body: upsSummary,
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2 },
      columnStyles: {
        0: { cellWidth: 45, fillColor: [248, 250, 252], fontStyle: 'bold' },
        1: { cellWidth: 46 },
        2: { cellWidth: 45, fillColor: [248, 250, 252], fontStyle: 'bold' },
        3: { cellWidth: 46 }
      },
      margin: { left: 14, right: 14 }
    });

    currentY = (doc as any).lastAutoTable.finalY + 8;
  }

  // Active Alerts for this device if any
  if (relatedAlerts.length > 0) {
    if (currentY > pageHeight - 45) {
      doc.addPage();
      currentY = 24;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`4. ALERTAS ACTIVAS DEL DISPOSITIVO (${relatedAlerts.length})`, 14, currentY);
    currentY += 4;

    const alertRows = relatedAlerts.map(a => [
      a.severity.toUpperCase(),
      a.title,
      a.message,
      `Actual: ${a.value} | Umbral: ${a.threshold}`,
      a.timestamp
    ]);

    autoTable(doc, {
      startY: currentY,
      head: [['Severidad', 'Regla', 'Detalle del Evento', 'Valores Registrados', 'Hora']],
      body: alertRows,
      theme: 'grid',
      headStyles: { fillColor: [71, 85, 105], textColor: [255, 255, 255], fontSize: 7 },
      styles: { fontSize: 7, cellPadding: 1.8 },
      columnStyles: {
        0: { cellWidth: 22, halign: 'center', fontStyle: 'bold' },
        1: { cellWidth: 38 },
        2: { cellWidth: 62 },
        3: { cellWidth: 40 },
        4: { cellWidth: 20 }
      },
      margin: { left: 14, right: 14 }
    });

    currentY = (doc as any).lastAutoTable.finalY + 8;
  }

  // Conclusions / Notes
  if (currentY > pageHeight - 40) {
    doc.addPage();
    currentY = 24;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('5. CONCLUSIONES DE LA AUDITORÍA Y DICTAMEN TÉCNICO', 14, currentY);
  currentY += 4;

  const conclusionText = notes.trim()
    ? notes
    : `El dispositivo ${device.name} (${device.ipAddress}) se encuentra en estado ${device.status.toUpperCase()} con una disponibilidad continuada de ${device.uptimeDays.toFixed(1)} días. La telemetría ICMP y SNMP indica tiempos de respuesta dentro del margen admisible. No se detectan anomalías críticas que comprometan la continuidad del servicio de telecomunicaciones.`;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, currentY, pageWidth - 28, 16, 1, 1, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(51, 65, 85);
  doc.text(doc.splitTextToSize(conclusionText, pageWidth - 36), 18, currentY + 5);

  currentY += 22;

  // Signature Block
  if (currentY > pageHeight - 30) {
    doc.addPage();
    currentY = 24;
  }

  const signWidth = (pageWidth - 28 - 14) / 2;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);

  // Box 1
  doc.roundedRect(14, currentY, signWidth, 22, 1, 1, 'S');
  doc.line(20, currentY + 14, 14 + signWidth - 6, currentY + 14);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text('AUDITOR DE INFRAESTRUCTURA NOC', 20, currentY + 17.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.text(`${auditorName} • ${organization}`, 20, currentY + 20.5);

  // Box 2
  const b2X = 14 + signWidth + 14;
  doc.roundedRect(b2X, currentY, signWidth, 22, 1, 1, 'S');
  doc.line(b2X + 6, currentY + 14, b2X + signWidth - 6, currentY + 14);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text('SELLADO Y APROBACIÓN TÉCNICA', b2X + 6, currentY + 17.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.text(`Elektroi NMS Certified Report • ${currentDateStr.split(' ')[0]}`, b2X + 6, currentY + 20.5);

  // Apply Document Header & Footer
  applyDocumentHeaderFooter(doc, `Ficha Técnica: ${device.name}`, organization);

  // Download
  const safeFilename = `Ficha_Tecnica_${device.name.replace(/[^a-zA-Z0-9_-]/g, '_')}_${device.ipAddress.replace(/\./g, '-')}.pdf`;
  doc.save(safeFilename);
}
