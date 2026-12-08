/** What a student still has to do before Orbit can find a time with friends. Pure, so it can be tested. */
export type StepId = "classes" | "friend" | "share";
export type Step = { id: StepId; done: boolean };

export function findSteps(i: { classes: number; friends: number; sharing: boolean; /** false without a server, where there is nothing to share with */ canShare: boolean }): Step[] {
  return [
    { id: "classes", done: i.classes > 0 },
    { id: "friend", done: i.friends > 0 },
    ...(i.canShare ? [{ id: "share" as const, done: i.sharing }] : []),
  ];
}
