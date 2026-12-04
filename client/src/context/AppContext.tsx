import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../services/api';

export interface Scenario {
  date: string; zone: string; clock: string;
  stations: [string, string, number, number][];
  minimumInterchangeMinutes: number;
  services: any[];
  defaultService: string; formation: string[]; initialPlatform: number;
  platformZoneOrder: Record<string, string[]>;
  seatLayout: { rows: number[]; letters: string[]; aisleBetween: string[]; windows: string[] };
  defaultSeat: string; boardingOpens: string; boardingCloses: string;
  access: any; stationMap: any; events: any[]; splitSeatVariant: any; arrival: any;
  provenance: string;
}
interface AppCtx {
  scenario: Scenario | null;
  sessionId: string;
  ready: boolean;
  refreshTrip: (id: string) => Promise<any>;
}
const Ctx = createContext<AppCtx | null>(null);
export function AppProvider({ children }: { children: React.ReactNode }) {
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [ready, setReady] = useState(false);
  const sessionId = 'sess_' + Math.random().toString(36).slice(2);
  useEffect(() => {
    api.scenario().then(setScenario).finally(() => setReady(true));
  }, []);
  const refreshTrip = useCallback(async (id: string) => api.trip(id), []);
  return (
    <Ctx.Provider value={{ scenario, sessionId, ready, refreshTrip }}>
      {children}
    </Ctx.Provider>
  );
}
export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp used outside AppProvider');
  return c;
}
