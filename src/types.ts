// 'calendar' is no longer a tab: the Calendar tab was replaced by Mileage. It stays
// here because the Home tab still reads the calendar sheet for today/tomorrow events.
export type TabName = 'leaves' | 'shopping' | 'calendar' | 'things' | 'mileage' | 'vehicles';

export interface User {
  email: string;
  name: string;
  role: 'admin' | 'user';
}

export type LeaveType = 'leave' | 'partial' | 'present';
export type LeavePerson = 'maid' | 'cook';
export type LeaveShift = 'morning' | 'evening' | 'both' | '-';

export interface LeaveRow {
  id: string;
  person: LeavePerson;
  shift: LeaveShift;
  date: string;
  type: LeaveType;
  notes: string;
  created_by: string;
  created_at: string;
}

export interface ShoppingRow {
  id: string;
  item: string;
  qty: string;
  status: 'open' | 'done';
  added_by: string;
  added_at: string;
  done_by: string;
  done_at: string;
}

export interface CalendarRow {
  id: string;
  title: string;
  start: string;
  end: string;
  all_day: boolean | string;
  location: string;
  notes: string;
  created_by: string;
  created_at: string;
}

export interface MileageRow {
  id: string;
  vehicle: string;
  /** Odometer when reserve was hit. Required for a fill to count. */
  reserve_odo: number | string;
  litres: number | string;
  /** Odometer at the pump. Optional; he logs it, nothing reads it yet. */
  fill_odo: number | string;
  /** Optional yyyy-mm-dd. Blank on imported rows; stamped when a fill is logged in the app. */
  filled_on: string;
  comment: string;
  created_by: string;
  created_at: string;
}

export interface VehicleRow {
  id: string;
  /** Matches the vehicle name in the mileage sheet. */
  vehicle: string;
  /** 'reserve' or 'tankful'. Blank or anything else means reserve. */
  method: string;
}

export interface ThingRow {
  id: string;
  label: string;
  value: string;
  category: string;
  updated_by: string;
  updated_at: string;
}

export interface HomeView {
  today: {
    leaves: LeaveRow[];
    events: CalendarRow[];
    shoppingOpenCount: number;
  };
  tomorrow: {
    leaves: LeaveRow[];
    events: CalendarRow[];
  };
  dayAfter: string;
}

export type RowByTab = {
  leaves: LeaveRow;
  shopping: ShoppingRow;
  calendar: CalendarRow;
  things: ThingRow;
  mileage: MileageRow;
  vehicles: VehicleRow;
};
