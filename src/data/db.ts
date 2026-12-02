import Dexie, { type Table } from 'dexie';
import type { Hotel, Note, PhotoData, PhotoMeta, Settings, Stay, Trip } from './types';

export class ZhuguoDB extends Dexie {
  hotels!: Table<Hotel, string>;
  trips!: Table<Trip, string>;
  stays!: Table<Stay, string>;
  notes!: Table<Note, string>;
  photos!: Table<PhotoMeta, string>;
  photoData!: Table<PhotoData, string>;
  settings!: Table<Settings, string>;

  constructor() {
    super('zhuguo');
    // Schema version 1. Future schema changes add `this.version(2).stores(...).upgrade(...)`;
    // app-level data migrations live in store.ts (migrate()) keyed by settings.dataVersion.
    this.version(1).stores({
      hotels: 'id, cityId, updatedAt',
      trips: 'id, updatedAt',
      stays: 'id, hotelId, tripId, checkIn, updatedAt',
      notes: 'id, stayId, updatedAt',
      photos: 'id, stayId, updatedAt',
      photoData: 'id',
      settings: 'id',
    });
  }
}

export const db = new ZhuguoDB();
