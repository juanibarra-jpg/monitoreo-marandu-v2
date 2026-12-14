import fs from 'fs';
import path from 'path';
import type { LocationGroupType, NetworkLocation } from '../src/types';

const DATA_DIR = path.join(process.cwd(), 'data');
const LOCATIONS_FILE = path.join(DATA_DIR, 'locations.json');

export const DEFAULT_CENTRAL_NODE: NetworkLocation = {
  id: 'loc-edificio-central',
  name: 'Edificio Central',
  groupType: 'nodo',
  description: 'Nodo principal - Sede Central',
  createdAt: new Date().toISOString()
};

if (!fs.existsSync(DATA_DIR)) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch (err) {
    console.error('Failed to create data directory for locations:', err);
  }
}

export class LocationStore {
  private locations: NetworkLocation[] = [];

  constructor() {
    this.loadLocations();
  }

  private loadLocations() {
    try {
      if (fs.existsSync(LOCATIONS_FILE)) {
        const raw = fs.readFileSync(LOCATIONS_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        this.locations = Array.isArray(parsed) ? parsed : [];
      } else {
        this.locations = [DEFAULT_CENTRAL_NODE];
        this.saveLocations();
      }
    } catch (err) {
      console.warn('Error reading locations.json, initializing with Edificio Central:', err);
      this.locations = [DEFAULT_CENTRAL_NODE];
      this.saveLocations();
    }

    // Always ensure Edificio Central exists
    const hasCentral = this.locations.some(
      l => l.id === DEFAULT_CENTRAL_NODE.id || l.name.toLowerCase() === 'edificio central'
    );
    if (!hasCentral) {
      this.locations.unshift(DEFAULT_CENTRAL_NODE);
      this.saveLocations();
    }
  }

  private saveLocations() {
    try {
      fs.writeFileSync(LOCATIONS_FILE, JSON.stringify(this.locations, null, 2), 'utf-8');
    } catch (err) {
      console.error('Error saving locations.json:', err);
    }
  }

  public getLocations(): NetworkLocation[] {
    return this.locations;
  }

  public getLocationById(id?: string): NetworkLocation | undefined {
    if (!id) return undefined;
    return this.locations.find(l => l.id === id);
  }

  public getDefaultCentralNode(): NetworkLocation {
    return (
      this.locations.find(l => l.id === DEFAULT_CENTRAL_NODE.id) ||
      this.locations.find(l => l.name.toLowerCase() === 'edificio central') ||
      DEFAULT_CENTRAL_NODE
    );
  }

  public addLocation(input: {
    name: string;
    groupType: LocationGroupType;
    description?: string;
  }): NetworkLocation {
    const cleanName = input.name.trim();
    const existing = this.locations.find(
      l => l.name.toLowerCase() === cleanName.toLowerCase() && l.groupType === input.groupType
    );
    if (existing) {
      return existing;
    }

    const slug = cleanName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);

    const newLoc: NetworkLocation = {
      id: `loc-${input.groupType}-${slug || Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: cleanName,
      groupType: input.groupType,
      description: input.description?.trim() || undefined,
      createdAt: new Date().toISOString()
    };

    this.locations.push(newLoc);
    this.saveLocations();
    return newLoc;
  }

  public updateLocation(id: string, updates: Partial<NetworkLocation>): NetworkLocation | null {
    const loc = this.locations.find(l => l.id === id);
    if (!loc) return null;

    if (updates.name && updates.name.trim()) {
      loc.name = updates.name.trim();
    }
    if (updates.groupType === 'nodo' || updates.groupType === 'zona') {
      loc.groupType = updates.groupType;
    }
    if (updates.description !== undefined) {
      loc.description = updates.description?.trim() || undefined;
    }

    this.saveLocations();
    return loc;
  }

  public removeLocation(id: string): boolean {
    if (id === DEFAULT_CENTRAL_NODE.id) {
      return false;
    }
    const idx = this.locations.findIndex(l => l.id === id);
    if (idx === -1) return false;
    this.locations.splice(idx, 1);
    this.saveLocations();
    return true;
  }
}

export const locationStore = new LocationStore();
