import { and, asc, eq, gt, inArray, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { bookings, halls, seatHolds, seats, showtimes, tickets } from '../db/schema';
import { conflict, isForeignKeyViolation, notFound } from '../lib/errors';
import type { SeatHub } from '../lib/seat-hub';
import type {
  AdminHall,
  AdminHallDetail,
  AdminSeat,
  HallGenParams,
  HallTemplate,
  SeatKind,
} from '../shared';
import { generateSeats, templateKinds } from '../shared';
import type { Tx } from './holds';
import { nonFreeSeats } from './seat-state';

const INSERT_CHUNK = 1000;

const hallColumns = {
  id: halls.id,
  branchId: halls.branchId,
  name: halls.name,
  screenWidthM: halls.screenWidthM,
  screenHeightM: halls.screenHeightM,
  screenXM: halls.screenXM,
  imageUrl: halls.imageUrl,
  // Literal names: Drizzle drops table qualifiers when a query has no join, which would make
  // the correlated `id` ambiguous.
  seatCount: sql<number>`(select count(*)::int from seats s where s.hall_id = halls.id)`,
  locked: sql<boolean>`exists (select 1 from tickets t inner join seats s on s.id = t.seat_id where s.hall_id = halls.id)`,
  retiredAt: halls.retiredAt,
};

type HallRow = {
  id: string;
  branchId: string;
  name: string;
  screenWidthM: number;
  screenHeightM: number;
  screenXM: number;
  imageUrl: string | null;
  seatCount: number;
  locked: boolean;
  retiredAt: Date | null;
};

const toHall = (h: HallRow): AdminHall => ({
  id: h.id,
  branchId: h.branchId,
  name: h.name,
  screen_width_m: h.screenWidthM,
  screen_height_m: h.screenHeightM,
  screen_x_m: h.screenXM,
  imageUrl: h.imageUrl,
  seatCount: h.seatCount,
  locked: h.locked,
  retired: h.retiredAt !== null,
});

async function insertSeats(
  tx: Tx,
  hallId: string,
  gen: HallGenParams,
  kinds?: Map<string, SeatKind>,
): Promise<void> {
  const rows = generateSeats(gen).map((s) => ({
    hallId,
    rowLabel: s.rowLabel,
    number: s.number,
    xM: s.x_m,
    yM: s.y_m,
    zM: s.z_m,
    kind: kinds?.get(`${s.rowLabel}-${s.number}`) ?? s.kind,
  }));
  for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
    await tx.insert(seats).values(rows.slice(i, i + INSERT_CHUNK));
  }
}

export async function listHalls(db: Db, branchId?: string): Promise<AdminHall[]> {
  const rows = await db
    .select(hallColumns)
    .from(halls)
    .where(branchId ? eq(halls.branchId, branchId) : undefined)
    .orderBy(asc(halls.name));
  return rows.map(toHall);
}

export async function hallDetail(db: Db, id: string): Promise<AdminHallDetail> {
  const [hall] = await db.select(hallColumns).from(halls).where(eq(halls.id, id)).limit(1);
  if (!hall) throw notFound();
  const rows = await db
    .select()
    .from(seats)
    .where(eq(seats.hallId, id))
    .orderBy(asc(seats.yM), asc(seats.number));
  const list: AdminSeat[] = rows.map((s) => ({
    id: s.id,
    rowLabel: s.rowLabel,
    number: s.number,
    x_m: s.xM,
    y_m: s.yM,
    z_m: s.zM,
    kind: s.kind,
  }));
  return { ...toHall(hall), seats: list };
}

export async function createHall(
  db: Db,
  b: {
    branchId: string;
    name: string;
    screen_width_m: number;
    screen_height_m: number;
    imageUrl?: string | null;
    gen: HallGenParams;
    /** Seat kinds keyed `row-number`; the rest stay standard. */
    kinds?: Map<string, SeatKind>;
  },
): Promise<string> {
  return db.transaction(async (tx) => {
    // Seats are centred on x = 0, so the screen centre is 0 too.
    const [hall] = await tx
      .insert(halls)
      .values({
        branchId: b.branchId,
        name: b.name,
        screenWidthM: b.screen_width_m,
        screenHeightM: b.screen_height_m,
        screenXM: 0,
        imageUrl: b.imageUrl ?? null,
      })
      .returning({ id: halls.id });
    const id = (hall as { id: string }).id;
    await insertSeats(tx, id, b.gen, b.kinds);
    return id;
  });
}

/**
 * Creates the given hall templates in a branch, painted. A hall with the template's name already
 * in the branch is left alone, so running it again only adds what is missing.
 */
export async function createTemplateHalls(
  db: Db,
  branchId: string,
  templates: HallTemplate[],
): Promise<{ name: string; seats: number; created: boolean }[]> {
  const existing = new Set(
    (await db.select({ name: halls.name }).from(halls).where(eq(halls.branchId, branchId))).map(
      (h) => h.name,
    ),
  );
  const out: { name: string; seats: number; created: boolean }[] = [];
  for (const t of templates) {
    const seats = t.gen.rows * t.gen.seatsPerRow;
    if (existing.has(t.name)) {
      out.push({ name: t.name, seats, created: false });
      continue;
    }
    await createHall(db, {
      branchId,
      name: t.name,
      screen_width_m: t.screenW,
      screen_height_m: t.screenH,
      gen: t.gen,
      kinds: templateKinds(t),
    });
    out.push({ name: t.name, seats, created: true });
  }
  return out;
}

/**
 * Applies a new layout to a hall. When it has exactly the seats the hall already has (same row
 * label and number), the seats are only moved: ids and painted kinds stay, so this is allowed
 * even with tickets, holds or pending bookings, which point at seat ids. Otherwise all seats are
 * replaced, which is refused once any ticket (of any status) ever referenced one of them
 * (`tickets.seat_id` is a restrict foreign key, and old tickets must keep their seat), and while
 * a customer is mid-purchase: an unexpired hold or a pending booking in the hall.
 */
export async function regenerateHall(
  db: Db,
  id: string,
  gen: HallGenParams,
  now: Date,
): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      const [hall] = await tx
        .select({ id: halls.id })
        .from(halls)
        .where(eq(halls.id, id))
        .for('update');
      if (!hall) throw notFound();
      const stored = await tx
        .select({ id: seats.id, rowLabel: seats.rowLabel, number: seats.number })
        .from(seats)
        .where(eq(seats.hallId, id));
      const next = generateSeats(gen);
      const idOf = new Map(stored.map((s) => [`${s.rowLabel}-${s.number}`, s.id]));
      if (
        next.length === stored.length &&
        next.every((s) => idOf.has(`${s.rowLabel}-${s.number}`))
      ) {
        await moveSeats(
          tx,
          next.map((s) => ({ ...s, id: idOf.get(`${s.rowLabel}-${s.number}`) as string })),
        );
        return;
      }
      const [used] = await tx
        .select({ id: tickets.id })
        .from(tickets)
        .innerJoin(seats, eq(seats.id, tickets.seatId))
        .where(eq(seats.hallId, id))
        .limit(1);
      if (used) throw conflict('hall_locked');
      const [held] = await tx
        .select({ id: seatHolds.id })
        .from(seatHolds)
        .innerJoin(seats, eq(seats.id, seatHolds.seatId))
        .where(and(eq(seats.hallId, id), gt(seatHolds.expiresAt, now)))
        .limit(1);
      const [pending] = await tx
        .select({ id: bookings.id })
        .from(bookings)
        .innerJoin(showtimes, eq(showtimes.id, bookings.showtimeId))
        .where(and(eq(showtimes.hallId, id), eq(bookings.status, 'pending')))
        .limit(1);
      if (held || pending) throw conflict('hall_locked');
      await tx.delete(seats).where(eq(seats.hallId, id));
      await insertSeats(tx, id, gen);
    });
  } catch (err) {
    // A ticket issued between the check and the delete trips the restrict key.
    if (isForeignKeyViolation(err)) throw conflict('hall_locked');
    throw err;
  }
}

/** Sets the position of existing seats; ids and kinds are left alone. */
async function moveSeats(
  tx: Tx,
  moved: { id: string; x_m: number; y_m: number; z_m: number }[],
): Promise<void> {
  for (let i = 0; i < moved.length; i += INSERT_CHUNK) {
    const values = moved
      .slice(i, i + INSERT_CHUNK)
      .map((s) => sql`(${s.id}::uuid, ${s.x_m}::float8, ${s.y_m}::float8, ${s.z_m}::float8)`);
    await tx.execute(sql`
      update seats set x_m = v.x, y_m = v.y, z_m = v.z
      from (values ${sql.join(values, sql`, `)}) as v(id, x, y, z)
      where seats.id = v.id`);
  }
}

/**
 * Sets seat kinds in a hall. A seat with a live ticket on an upcoming showing, or an unexpired
 * hold, cannot be blocked. Afterwards the changed seats' real state is pushed to open seat maps
 * of the hall's upcoming showings so clients refresh them.
 */
export async function changeSeatKinds(
  db: Db,
  seatHub: SeatHub,
  hallId: string,
  changes: { seatId: string; kind: SeatKind }[],
  now: Date,
): Promise<void> {
  const final = new Map(changes.map((c) => [c.seatId, c.kind]));
  const ids = [...final.keys()];
  await db.transaction(async (tx) => {
    const [hall] = await tx.select({ id: halls.id }).from(halls).where(eq(halls.id, hallId));
    if (!hall) throw notFound();
    const owned = await tx
      .select({ id: seats.id })
      .from(seats)
      .where(and(eq(seats.hallId, hallId), inArray(seats.id, ids)));
    if (owned.length !== ids.length) throw notFound('seat_not_found');

    const blocking = ids.filter((i) => final.get(i) === 'blocked');
    if (blocking.length > 0) {
      const sold = await tx
        .select({ id: tickets.id })
        .from(tickets)
        .innerJoin(showtimes, eq(showtimes.id, tickets.showtimeId))
        .where(
          and(
            inArray(tickets.seatId, blocking),
            eq(tickets.status, 'valid'),
            eq(showtimes.status, 'scheduled'),
            gt(showtimes.startsAt, now),
          ),
        )
        .limit(1);
      if (sold.length > 0) throw conflict('seat_sold');
      const held = await tx
        .select({ id: seatHolds.id })
        .from(seatHolds)
        .where(and(inArray(seatHolds.seatId, blocking), gt(seatHolds.expiresAt, now)))
        .limit(1);
      if (held.length > 0) throw conflict('seat_held');
    }
    for (const kind of new Set(final.values())) {
      const group = ids.filter((i) => final.get(i) === kind);
      await tx.update(seats).set({ kind }).where(inArray(seats.id, group));
    }
  });

  const upcoming = await db
    .select({ id: showtimes.id })
    .from(showtimes)
    .where(
      and(
        eq(showtimes.hallId, hallId),
        eq(showtimes.status, 'scheduled'),
        gt(showtimes.startsAt, now),
      ),
    );
  for (const show of upcoming) {
    const taken = await nonFreeSeats(db, show.id, now);
    seatHub.publish(
      show.id,
      ids.map((seatId) => ({ seatId, state: taken.get(seatId) ?? ('free' as const) })),
    );
  }
}
