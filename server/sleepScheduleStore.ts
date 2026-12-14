import fs from 'fs';
import path from 'path';
import {
  HolidayEntry,
  SleepScheduleConfig,
  SleepScheduleStatus,
  SleepWindowPhase,
  NetworkDevice,
  AvailabilityProfile
} from '../src/types';

const DATA_DIR = path.join(process.cwd(), 'data');
const SLEEP_CONFIG_FILE = path.join(DATA_DIR, 'sleep_config.json');

const INITIAL_HOLIDAYS: HolidayEntry[] = [
  { id: 'hol-2026-01-01', date: '2026-01-01', name: 'Año Nuevo', type: 'feriado', description: 'Feriado Nacional Inamovible' },
  { id: 'hol-2026-02-16', date: '2026-02-16', name: 'Carnaval (Lunes)', type: 'feriado', description: 'Feriado Nacional de Carnaval' },
  { id: 'hol-2026-02-17', date: '2026-02-17', name: 'Carnaval (Martes)', type: 'feriado', description: 'Feriado Nacional de Carnaval' },
  { id: 'hol-2026-03-24', date: '2026-03-24', name: 'Día de la Memoria por la Verdad y la Justicia', type: 'feriado', description: 'Feriado Nacional Inamovible' },
  { id: 'hol-2026-04-02', date: '2026-04-02', name: 'Día del Veterano y de los Caídos en Malvinas', type: 'feriado', description: 'Feriado Nacional Inamovible' },
  { id: 'hol-2026-04-03', date: '2026-04-03', name: 'Viernes Santo', type: 'feriado', description: 'Feriado Nacional Religioso' },
  { id: 'hol-2026-05-01', date: '2026-05-01', name: 'Día Internacional del Trabajador', type: 'feriado', description: 'Feriado Nacional' },
  { id: 'hol-2026-05-25', date: '2026-05-25', name: 'Día de la Revolución de Mayo', type: 'feriado', description: 'Feriado Nacional Histórico' },
  { id: 'hol-2026-06-20', date: '2026-06-20', name: 'Paso a la Inmortalidad del Gral. Manuel Belgrano', type: 'feriado', description: 'Día de la Bandera' },
  { id: 'hol-2026-07-09', date: '2026-07-09', name: 'Día de la Independencia', type: 'feriado', description: 'Feriado Nacional' },
  { id: 'hol-2026-08-17', date: '2026-08-17', name: 'Paso a la Inmortalidad del Gral. José de San Martín', type: 'feriado', description: 'Feriado Trasladable' },
  { id: 'hol-2026-10-12', date: '2026-10-12', name: 'Día del Respeto a la Diversidad Cultural', type: 'feriado', description: 'Feriado Nacional' },
  { id: 'hol-2026-11-20', date: '2026-11-20', name: 'Día de la Soberanía Nacional', type: 'feriado', description: 'Feriado Nacional' },
  { id: 'hol-2026-12-08', date: '2026-12-08', name: 'Día de la Inmaculada Concepción', type: 'feriado', description: 'Feriado Nacional Religioso' },
  { id: 'hol-2026-12-25', date: '2026-12-25', name: 'Navidad', type: 'feriado', description: 'Feriado Nacional' },
  { id: 'asueto-adm-anual', date: '2026-12-31', name: 'Asueto Administrativo de Fin de Año', type: 'asueto', description: 'Cierre del Ejercicio Administrativo' }
];

const DEFAULT_CONFIG: SleepScheduleConfig = {
  enabled: true,
  transitionStartTime: '13:00',
  strictSleepStartTime: '14:00',
  wakeTime: '07:00',
  wakeToleranceMinutes: 15,
  weekendSleep24h: true,
  unexpectedHolidayActive: false,
  unexpectedHolidayDate: '',
  unexpectedHolidayReason: '',
  holidays: INITIAL_HOLIDAYS,
  simulationEnabled: false,
  simulatedDateTime: ''
};

export class SleepScheduleStore {
  private config: SleepScheduleConfig = { ...DEFAULT_CONFIG };
  private suppressedAlertsCount = 0;

  constructor() {
    this.loadConfig();
  }

  private loadConfig() {
    try {
      if (fs.existsSync(SLEEP_CONFIG_FILE)) {
        const raw = fs.readFileSync(SLEEP_CONFIG_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        this.config = {
          ...DEFAULT_CONFIG,
          ...parsed,
          holidays: Array.isArray(parsed.holidays) && parsed.holidays.length > 0 ? parsed.holidays : INITIAL_HOLIDAYS
        };
      } else {
        this.saveConfig();
      }
    } catch (err) {
      console.warn('Error loading sleep config, using defaults:', err);
      this.config = { ...DEFAULT_CONFIG };
    }
  }

  public saveConfig() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(SLEEP_CONFIG_FILE, JSON.stringify(this.config, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to save sleep config to disk:', err);
    }
  }

  public getConfig(): SleepScheduleConfig {
    return this.config;
  }

  public updateConfig(updates: Partial<SleepScheduleConfig>): SleepScheduleConfig {
    this.config = { ...this.config, ...updates };
    this.saveConfig();
    return this.config;
  }

  public toggleUnexpectedAsueto(
    active: boolean,
    reason = 'Asueto imprevisto / Contingencia operativa',
    activatedBy = 'Operador NOC'
  ): SleepScheduleConfig {
    const effectiveDate = this.getEffectiveDate();
    const dateStr = effectiveDate.toISOString().slice(0, 10);

    this.config.unexpectedHolidayActive = active;
    this.config.unexpectedHolidayDate = active ? dateStr : '';
    this.config.unexpectedHolidayReason = active ? reason : '';
    this.config.unexpectedHolidayActivatedAt = active ? new Date().toLocaleTimeString() : undefined;
    this.config.unexpectedHolidayActivatedBy = active ? activatedBy : undefined;
    this.saveConfig();
    return this.config;
  }

  public addHoliday(entry: Omit<HolidayEntry, 'id'>): HolidayEntry {
    const newEntry: HolidayEntry = {
      ...entry,
      id: `hol-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      createdAt: new Date().toISOString()
    };
    this.config.holidays.push(newEntry);
    // Sort holidays by date
    this.config.holidays.sort((a, b) => a.date.localeCompare(b.date));
    this.saveConfig();
    return newEntry;
  }

  public deleteHoliday(id: string): boolean {
    const idx = this.config.holidays.findIndex(h => h.id === id);
    if (idx !== -1) {
      this.config.holidays.splice(idx, 1);
      this.saveConfig();
      return true;
    }
    return false;
  }

  public incrementSuppressedAlerts() {
    this.suppressedAlertsCount++;
  }

  /**
   * Returns current effective date/time (either real wall-clock time or simulated for testing)
   */
  public getEffectiveDate(): Date {
    if (this.config.simulationEnabled && this.config.simulatedDateTime) {
      const parsed = new Date(this.config.simulatedDateTime);
      if (!isNaN(parsed.getTime())) {
        return parsed;
      }
    }
    return new Date();
  }

  private timeToMinutes(timeStr: string): number {
    const [h, m] = timeStr.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  }

  /**
   * Evaluates the active phase for the effective moment
   */
  public evaluatePhase(targetDate?: Date): {
    phase: SleepWindowPhase;
    phaseLabel: string;
    isSleep: boolean;
    isProbable: boolean;
    isWakeTolerance: boolean;
    isWeekend: boolean;
    isHoliday: boolean;
    isUnexpected: boolean;
    activeHoliday?: HolidayEntry;
    dayName: string;
    timeStr: string;
    dateStr: string;
  } {
    const d = targetDate || this.getEffectiveDate();
    const dayOfWeek = d.getDay(); // 0 = Sunday, 6 = Saturday
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

    const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    const dayName = dayNames[dayOfWeek];

    const dateStr = d.toISOString().slice(0, 10);
    const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
    const currentMins = d.getHours() * 60 + d.getMinutes();

    // Check if master rule is disabled
    if (!this.config.enabled) {
      return {
        phase: 'jornada_laboral',
        phaseLabel: 'Jornada Continua (Reglas de Descanso Desactivadas)',
        isSleep: false,
        isProbable: false,
        isWakeTolerance: false,
        isWeekend,
        isHoliday: false,
        isUnexpected: false,
        dayName,
        timeStr,
        dateStr
      };
    }

    // 1. Check for Unexpected Holiday / Asueto Inesperado (Manual flag for today)
    const isUnexpected = Boolean(
      this.config.unexpectedHolidayActive &&
      (!this.config.unexpectedHolidayDate || this.config.unexpectedHolidayDate === dateStr)
    );

    if (isUnexpected) {
      return {
        phase: 'modo_descanso',
        phaseLabel: `Asueto Inesperado Activo (${this.config.unexpectedHolidayReason || 'Alerta Manual Congelada'})`,
        isSleep: true,
        isProbable: false,
        isWakeTolerance: false,
        isWeekend,
        isHoliday: false,
        isUnexpected: true,
        dayName,
        timeStr,
        dateStr
      };
    }

    // 2. Check for Scheduled Holiday in Calendar (24hs sleep)
    const activeHoliday = this.config.holidays.find(h => h.date === dateStr);
    const isHoliday = Boolean(activeHoliday);

    if (isHoliday) {
      return {
        phase: 'modo_descanso',
        phaseLabel: `Feriado / Asueto Registrado (${activeHoliday?.name})`,
        isSleep: true,
        isProbable: false,
        isWakeTolerance: false,
        isWeekend,
        isHoliday: true,
        isUnexpected: false,
        activeHoliday,
        dayName,
        timeStr,
        dateStr
      };
    }

    // 3. Check for Weekend (24hs sleep if enabled)
    if (isWeekend && this.config.weekendSleep24h) {
      return {
        phase: 'modo_descanso',
        phaseLabel: `Fin de Semana (${dayName} - Descanso Continuo 24hs)`,
        isSleep: true,
        isProbable: false,
        isWakeTolerance: false,
        isWeekend: true,
        isHoliday: false,
        isUnexpected: false,
        dayName,
        timeStr,
        dateStr
      };
    }

    // 4. Weekday Regular Hours Analysis (Lunes a Viernes)
    const wakeMins = this.timeToMinutes(this.config.wakeTime || '07:00');
    const wakeToleranceMins = wakeMins + (this.config.wakeToleranceMinutes || 15);
    const transMins = this.timeToMinutes(this.config.transitionStartTime || '13:00');
    const strictSleepMins = this.timeToMinutes(this.config.strictSleepStartTime || '14:00');

    // Morning Tolerance Window: 07:00 to 07:15
    if (currentMins >= wakeMins && currentMins < wakeToleranceMins) {
      return {
        phase: 'esperando_encendido',
        phaseLabel: `Ventana de Despertar (${this.config.wakeTime} a ${this.formatMinutes(wakeToleranceMins)} hs - Margen de Tolerancia)`,
        isSleep: false,
        isProbable: false,
        isWakeTolerance: true,
        isWeekend: false,
        isHoliday: false,
        isUnexpected: false,
        dayName,
        timeStr,
        dateStr
      };
    }

    // Regular Working Hours: 07:15 to 13:00
    if (currentMins >= wakeToleranceMins && currentMins < transMins) {
      return {
        phase: 'jornada_laboral',
        phaseLabel: `Jornada Laboral Activa (${this.formatMinutes(wakeToleranceMins)} a ${this.config.transitionStartTime} hs - Monitoreo Estricto)`,
        isSleep: false,
        isProbable: false,
        isWakeTolerance: false,
        isWeekend: false,
        isHoliday: false,
        isUnexpected: false,
        dayName,
        timeStr,
        dateStr
      };
    }

    // Afternoon Transition Zone: 13:00 to 14:00 (Descanso Probable)
    if (currentMins >= transMins && currentMins < strictSleepMins) {
      return {
        phase: 'descanso_probable',
        phaseLabel: `Zona de Transición (${this.config.transitionStartTime} a ${this.config.strictSleepStartTime} hs - Descanso Probable)`,
        isSleep: false,
        isProbable: true,
        isWakeTolerance: false,
        isWeekend: false,
        isHoliday: false,
        isUnexpected: false,
        dayName,
        timeStr,
        dateStr
      };
    }

    // Strict Sleep Window: 14:00 onwards until 07:00 next day
    return {
      phase: 'modo_descanso',
      phaseLabel: `Modo Descanso Nocturno (${this.config.strictSleepStartTime} a ${this.config.wakeTime} hs)`,
      isSleep: true,
      isProbable: false,
      isWakeTolerance: false,
      isWeekend: false,
      isHoliday: false,
      isUnexpected: false,
      dayName,
      timeStr,
      dateStr
    };
  }

  private formatMinutes(totalMins: number): string {
    const h = Math.floor(totalMins / 60) % 24;
    const m = totalMins % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  /**
   * Evaluates the device's operational state given its availability profile, ping result & maintenance mode
   */
  public evaluateDeviceState(
    device: NetworkDevice,
    isPingOnline: boolean,
    prevStatus: NetworkDevice['status']
  ): {
    newStatus: NetworkDevice['status'];
    suppressAlert: boolean;
    isWakeUpFailure: boolean;
    statusNote: string;
    logMessage?: string;
  } {
    // 0. CHECK INDIVIDUAL MAINTENANCE MODE
    // Safety timeout check: if expiration timestamp has passed, auto-expire maintenance
    if (device.isMaintenance) {
      if (device.maintenanceExpiresAt) {
        const expiresTime = new Date(device.maintenanceExpiresAt).getTime();
        if (!isNaN(expiresTime) && Date.now() >= expiresTime) {
          device.isMaintenance = false;
          device.maintenanceExpiresAt = undefined;
        }
      }
    }

    if (device.isMaintenance) {
      this.incrementSuppressedAlerts();
      const expiresText = device.maintenanceExpiresAt
        ? ` (Expira a las ${new Date(device.maintenanceExpiresAt).toLocaleTimeString()})`
        : ' (Indefinido - Manual)';
      const reasonText = device.maintenanceReason ? `: ${device.maintenanceReason}` : '';

      return {
        newStatus: 'maintenance',
        suppressAlert: true,
        isWakeUpFailure: false,
        statusNote: `Modo Mantenimiento Individual Activo${reasonText}${expiresText} - Alertas Suprimidas`,
        logMessage: `[Modo Mantenimiento] ${device.name} en mantenimiento individual. ${isPingOnline ? 'Equipo respondiendo pero alertas pausadas.' : 'Sin respuesta ICMP, alerta suprimida silenciosamente.'}`
      };
    }

    // Determine effective profile (supports backwards-compatibility with sleepScheduleEnabled)
    let profile: AvailabilityProfile = device.availabilityProfile || (device.sleepScheduleEnabled === false ? 'always_active_24_7' : 'scheduled_sleep');

    // =========================================================================
    // PROFILE 2: SIEMPRE ACTIVO (24/7 - CRÍTICO)
    // Equipos que NUNCA deben apagarse (servidores, routers, switches, enlaces troncales, UPS).
    // Si dejan de responder, se dispara una alerta inmediata.
    // =========================================================================
    if (profile === 'always_active_24_7') {
      if (isPingOnline) {
        return {
          newStatus: 'online',
          suppressAlert: true,
          isWakeUpFailure: false,
          statusNote: 'Monitoreo 24/7 Crítico (Operativo en línea)'
        };
      }
      return {
        newStatus: 'offline',
        suppressAlert: false,
        isWakeUpFailure: false,
        statusNote: '¡FALLA CRÍTICA 24/7! Equipo de Infraestructura Fuera de Línea',
        logMessage: `[Alerta Inmediata 24/7] ${device.name} (${device.ipAddress}) no responde a ping. Notificación crítica disparada.`
      };
    }

    // =========================================================================
    // PROFILE 3: APAGADO OCASIONAL / VARIABLE
    // Equipos sin horario fijo de apagado pero que no son críticos (tolerancia flexible).
    // =========================================================================
    if (profile === 'occasional_variable') {
      if (isPingOnline) {
        return {
          newStatus: 'online',
          suppressAlert: true,
          isWakeUpFailure: false,
          statusNote: 'En Línea (Perfil Variable - No Crítico)'
        };
      }

      this.incrementSuppressedAlerts();
      return {
        newStatus: 'offline',
        suppressAlert: true,
        isWakeUpFailure: false,
        statusNote: 'Apagado Ocasional / Variable (Tolerancia flexible - Alerta crítica suprimida)',
        logMessage: `[Perfil Variable] ${device.name} (${device.ipAddress}) sin respuesta ICMP. Tolerancia flexible aplicada, no se emite alerta crítica.`
      };
    }

    // =========================================================================
    // PROFILE 1: MODO DESCANSO PROGRAMADO (DEFAULT PARA PCs DE OFICINA)
    // Equipos que siguen el cronograma de apagado habitual (13-14hs transición, 14-07hs descanso, fines de semana y feriados)
    // =========================================================================
    const phaseInfo = this.evaluatePhase();

    // Case 1: Device is responding to ping
    if (isPingOnline) {
      if (phaseInfo.isSleep || phaseInfo.isWeekend || phaseInfo.isHoliday || phaseInfo.isUnexpected) {
        return {
          newStatus: 'online',
          suppressAlert: true,
          isWakeUpFailure: false,
          statusNote: 'En Línea (Operativo en horario no laboral)'
        };
      }
      return {
        newStatus: 'online',
        suppressAlert: true,
        isWakeUpFailure: false,
        statusNote: 'En Línea (Operativo normal)'
      };
    }

    // Case 2: Device is NOT responding to ping:
    // 2a. Full Sleep Mode (Nighttime 14:00-07:00, Weekends, Holidays, or Asueto Inesperado)
    if (phaseInfo.isSleep || phaseInfo.isWeekend || phaseInfo.isHoliday || phaseInfo.isUnexpected) {
      let note = 'Modo Descanso Programado (Apagado legítimo nocturno)';
      if (phaseInfo.isUnexpected) {
        note = `Modo Descanso (Asueto Inesperado: ${this.config.unexpectedHolidayReason || 'Contingencia'})`;
      } else if (phaseInfo.isHoliday && phaseInfo.activeHoliday) {
        note = `Modo Descanso (Feriado: ${phaseInfo.activeHoliday.name})`;
      } else if (phaseInfo.isWeekend) {
        note = `Modo Descanso (Fin de Semana - ${phaseInfo.dayName})`;
      }

      this.incrementSuppressedAlerts();
      return {
        newStatus: 'modo_descanso',
        suppressAlert: true,
        isWakeUpFailure: false,
        statusNote: note,
        logMessage: `[Supresión de Alerta] ${device.name} en ${note}. Estado establecido en MODO_DESCANSO.`
      };
    }

    // 2b. Transition Window (13:00 to 14:00 hs de lunes a viernes)
    if (phaseInfo.isProbable) {
      const note = 'Descanso Probable (Apagado en zona de transición 13:00 - 14:00 hs)';
      this.incrementSuppressedAlerts();
      return {
        newStatus: 'descanso_probable',
        suppressAlert: true,
        isWakeUpFailure: false,
        statusNote: note,
        logMessage: `[Supresión de Alerta] ${device.name} dejó de responder en ventana de transición (13:00 a 14:00 hs). Clasificado como DESCANSO_PROBABLE.`
      };
    }

    // 2c. Morning Wake-up Tolerance Window (07:00 to 07:15 hs)
    if (phaseInfo.isWakeTolerance) {
      const note = `Esperando Encendido (Tolerancia matutina de 15 min hasta las ${this.config.wakeTime} + 15m)`;
      this.incrementSuppressedAlerts();
      return {
        newStatus: 'esperando_encendido',
        suppressAlert: true,
        isWakeUpFailure: false,
        statusNote: note,
        logMessage: `[Tolerancia de Despertar] ${device.name} aún no responde a las ${phaseInfo.timeStr}. En espera de telemetría sin alerta crítica.`
      };
    }

    // 2d. Active Business Hours (07:15 to 13:00 hs)
    // Check if coming from sleep or wake tolerance:
    const wasSleeping = prevStatus === 'modo_descanso' || prevStatus === 'descanso_probable' || prevStatus === 'esperando_encendido';

    if (wasSleeping) {
      return {
        newStatus: 'offline',
        suppressAlert: false,
        isWakeUpFailure: true,
        statusNote: 'Falla de Encendido Matutino (No respondió tras expirar tolerancia de 15 min)',
        logMessage: `[Falla de Encendido] ${device.name} no respondió tras finalizar la tolerancia de las 07:15 hs en jornada laboral.`
      };
    }

    // Regular daytime failure
    return {
      newStatus: 'offline',
      suppressAlert: false,
      isWakeUpFailure: false,
      statusNote: 'Dispositivo Fuera de Línea en Jornada Laboral',
      logMessage: `[Alerta Crítica] ${device.name} fuera de línea en horario de trabajo regular.`
    };
  }

  public getStatus(devices: NetworkDevice[]): SleepScheduleStatus {
    const phaseInfo = this.evaluatePhase();
    
    // Profiles breakdown
    const profile1Devices = devices.filter(d => (d.availabilityProfile || (d.sleepScheduleEnabled !== false ? 'scheduled_sleep' : 'always_active_24_7')) === 'scheduled_sleep');
    const profile2Devices = devices.filter(d => (d.availabilityProfile || (d.sleepScheduleEnabled === false ? 'always_active_24_7' : 'scheduled_sleep')) === 'always_active_24_7');
    const profile3Devices = devices.filter(d => d.availabilityProfile === 'occasional_variable');
    
    const inSleep = devices.filter(d => d.status === 'modo_descanso');
    const inProbable = devices.filter(d => d.status === 'descanso_probable');
    const inWaking = devices.filter(d => d.status === 'esperando_encendido');
    const inMaintenance = devices.filter(d => d.status === 'maintenance' || Boolean(d.isMaintenance));

    return {
      currentPhase: phaseInfo.phase,
      phaseLabel: phaseInfo.phaseLabel,
      isSleepActive: phaseInfo.isSleep,
      isTransitionActive: phaseInfo.isProbable,
      isWakeToleranceActive: phaseInfo.isWakeTolerance,
      isWeekend: phaseInfo.isWeekend,
      isHoliday: phaseInfo.isHoliday,
      isUnexpectedHoliday: phaseInfo.isUnexpected,
      activeHoliday: phaseInfo.activeHoliday,
      currentEvaluatedTime: phaseInfo.timeStr,
      currentEvaluatedDate: phaseInfo.dateStr,
      dayOfWeekName: phaseInfo.dayName,
      sleepEnabledDevicesCount: profile1Devices.length,
      devicesInSleepCount: inSleep.length,
      devicesInProbableSleepCount: inProbable.length,
      devicesWakingCount: inWaking.length,
      devicesInMaintenanceCount: inMaintenance.length,
      profile1Count: profile1Devices.length,
      profile2Count: profile2Devices.length,
      profile3Count: profile3Devices.length,
      suppressedAlertsCount: this.suppressedAlertsCount
    };
  }
}

export const sleepScheduleStore = new SleepScheduleStore();
