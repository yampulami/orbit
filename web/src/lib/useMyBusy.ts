import { useMemo } from "react";
import { classesSnapshot, useClasses } from "./classes";
import { hangSnapshot, useHang, isVisible } from "./hangouts";
import { YOU, type Group, type Hangout } from "./hangTypes";
import { eventsSnapshot, useCampusEvents } from "./campusEvents";
import { remindersSnapshot, useReminders } from "./reminders";
import { myMeetupsSnapshot, useMyMeetups } from "./clubPods";
import { buildMyBusy, busyOn, type BusyInput, type BusyItem } from "./myBusy";
import type { Person } from "./freeTime";

const hangoutBusy = (hangouts: Hangout[], groups: Group[]): BusyInput["hangouts"] => hangouts.map((h) => ({
  title: h.title, when: h.when, canceled: h.canceled, len: h.len, rsvp: h.rsvps[YOU] ?? null, mine: h.by === YOU,
  visible: isVisible(h, groups), open: !groups.some((g) => g.id === h.groupId),
}));

/** Everything that makes you busy, as it is right now (for code that is not a screen). */
export function busyInputNow(): BusyInput {
  const { groups, hangouts } = hangSnapshot();
  return { classes: classesSnapshot(), hangouts: hangoutBusy(hangouts, groups), events: eventsSnapshot(), reminders: remindersSnapshot(), meetups: myMeetupsSnapshot() };
}

/** The same, kept in step on a screen. */
export function useBusyInput(): BusyInput {
  const classes = useClasses();
  const { groups, hangouts } = useHang();
  const { events } = useCampusEvents();
  const reminders = useReminders();
  const meetups = useMyMeetups();
  return useMemo(() => ({ classes, hangouts: hangoutBusy(hangouts, groups), events, reminders, meetups }), [classes, hangouts, groups, events, reminders, meetups]);
}

/** The student's own busy time, kept in step with their classes, plans, events, meetups and reminders. */
export function useMyBusy(now: Date): { me: Person; input: BusyInput; today: BusyItem[] } {
  const input = useBusyInput();
  const minute = Math.floor(now.getTime() / 60000);
  const me = useMemo(() => buildMyBusy(input, now), [input, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const today = useMemo(() => busyOn(input, now), [input, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  return { me, input, today };
}
